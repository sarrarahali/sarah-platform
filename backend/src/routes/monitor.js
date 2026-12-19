const express = require('express')
const router = express.Router()
const { spawn, execFile } = require('child_process')
const { promisify } = require('node:util')
const run = promisify(execFile)
const protect = require('../middleware/authMiddleware')
const ownApp = require('../middleware/ownApp')
const { requireDocker } = require('../middleware/dockerRuntime')
const { getRuntime } = require('../services/composeRuntime')
const { createInterface } = require('node:readline')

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
  const { container, logContainers } = await getRuntime(req.ownedApp)
  const targets = logContainers || (container ? [{ id: container }] : [])
  if (!targets.length) return res.sendStatus(204)
  try {
    if (!logContainers) await run('docker', ['inspect', '--type', 'container', container], { timeout: 5000 })
  } catch {
    return res.sendStatus(204)
  }

  res.setHeader('Content-Type', 'text/event-stream')
  res.setHeader('Cache-Control', 'no-cache')
  res.setHeader('Connection', 'keep-alive')

  res.flushHeaders()
  const heartbeat = setInterval(() => res.write(': keepalive\n\n'), 15000)
  let active = targets.length
  const children = targets.map(({ id, service }) => {
    const logs = spawn('docker', ['logs', '-f', '--tail', '50', id])
    const send = line => {
      if (!res.destroyed && !res.writableEnded) res.write(`data: ${service ? `${service} | ` : ''}${line}\n\n`)
    }
    for (const input of [logs.stdout, logs.stderr]) createInterface({ input }).on('line', send)
    logs.on('error', () => send('Docker est indisponible.'))
    logs.on('close', () => {
      if (--active === 0 && !res.destroyed) res.end()
    })
    return logs
  })

  res.on('close', () => {
    clearInterval(heartbeat)
    for (const child of children) child.kill()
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
