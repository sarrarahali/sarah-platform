const express = require('express')
const router = express.Router()
const { spawn, execFile } = require('child_process')
const { promisify } = require('node:util')
const run = promisify(execFile)
const protect = require('../middleware/authMiddleware')
const ownApp = require('../middleware/ownApp')
const { requireDocker } = require('../middleware/dockerRuntime')
const { getRuntime, composeEnvironment } = require('../services/composeRuntime')

// Recent alerts cache
const receivedAlerts = []

// Webhook endpoint for Prometheus Alertmanager (no auth needed so Alertmanager can POST)
router.post('/alerts', (req, res) => {
  const alertData = req.body
  const timestamp = new Date().toISOString()
  
  if (alertData.alerts && Array.isArray(alertData.alerts)) {
    alertData.alerts.forEach(a => {
      receivedAlerts.unshift({
        receivedAt: timestamp,
        status: a.status,
        alertname: a.labels?.alertname,
        severity: a.labels?.severity,
        summary: a.annotations?.summary,
        description: a.annotations?.description
      })
    })
  } else {
    receivedAlerts.unshift({ receivedAt: timestamp, raw: alertData })
  }

  // Keep last 50 alerts
  if (receivedAlerts.length > 50) receivedAlerts.length = 50

  console.log(`[ALERTMANAGER WEBHOOK] Received ${alertData.alerts?.length || 1} alert(s)`)
  res.status(200).json({ status: 'ok', received: receivedAlerts.length })
})

// Public or dashboard route to read alerts
router.get('/alerts', (req, res) => {
  res.json({
    count: receivedAlerts.length,
    alerts: receivedAlerts
  })
})

// Protected container logs and stats
router.get('/:id/logs', protect, requireDocker, ownApp, async (req, res) => {
  const { container: containerName, args, cwd } = await getRuntime(req.ownedApp)
  if (!args && !containerName) return res.sendStatus(204)
  try {
    if (!args) await run('docker', ['inspect', '--type', 'container', containerName], { timeout: 5000 })
  } catch {
    return res.sendStatus(204)
  }

  res.setHeader('Content-Type', 'text/event-stream')
  res.setHeader('Cache-Control', 'no-cache')
  res.setHeader('Connection', 'keep-alive')

  res.flushHeaders()
  const command = args ? [...args, 'logs', '--no-color', '-f', '--tail', '50'] : ['logs', '-f', '--tail', '50', containerName]
  const logs = spawn('docker', command, { cwd, env: args ? composeEnvironment() : process.env })
  const heartbeat = setInterval(() => res.write(': keepalive\n\n'), 15000)

  const send = (data) => {
    const lines = data.toString().trimEnd().split(/\r?\n/)
    res.write(lines.map(line => `data: ${line}\n`).join('') + '\n')
  }
  logs.stdout.on('data', send)
  logs.stderr.on('data', send)
  logs.on('error', () => res.end('data: Docker est indisponible.\n\n'))
  logs.on('close', () => res.end())

  res.on('close', () => {
    clearInterval(heartbeat)
    logs.kill()
  })
})

router.get('/:id/stats', protect, requireDocker, ownApp, async (req, res) => {
  try {
    const { container: containerName } = await getRuntime(req.ownedApp)
    if (!containerName) return res.status(404).json({ error: 'Conteneur indisponible' })
    const { stdout } = await run('docker', ['stats', '--no-stream', '--format', '{{json .}}', containerName], { timeout: 8000 })
    const stats = JSON.parse(stdout)
    res.json({ cpu: stats.CPUPerc, memory: stats.MemUsage })
  } catch (err) {
    res.status(500).json({ error: 'Conteneur non trouvé' })
  }
})

module.exports = router
