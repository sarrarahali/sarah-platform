const { execFile } = require('node:child_process')
const { promisify } = require('node:util')
const pool = require('../db')
const { setTimeout: delay } = require('node:timers/promises')
const { respondsToHttp } = require('./composeRuntime')
const run = promisify(execFile)

const deployApp = async (imageName, appId, exposePort = 3000, dbEnv = {}, networkName = null, log) => {
  const containerName = `sarah-container-${appId}`

  console.log(`[DEPLOY] Lancement conteneur ${containerName}`)

  try {
    await run('docker', ['rm', '-f', containerName])
  } catch (e) {}

  // Fetch custom env vars for this app
  let customEnv = {}
  try {
    const res = await pool.query('SELECT env_vars FROM apps WHERE id = $1', [appId])
    if (res.rows[0] && res.rows[0].env_vars) {
      customEnv = typeof res.rows[0].env_vars === 'string'
        ? JSON.parse(res.rows[0].env_vars)
        : res.rows[0].env_vars
    }
  } catch (err) {
    console.warn(`[DEPLOY] Could not fetch custom env vars: ${err.message}`)
  }

  const mergedEnv = { PORT: exposePort, ...dbEnv, ...customEnv }

  const envVars = Object.entries(mergedEnv)
    .filter(([k]) => /^[a-zA-Z_][a-zA-Z0-9_]*$/.test(k))
    .flatMap(([key, value]) => ['-e', `${key}=${String(value)}`])

  const networkArgs = networkName ? ['--network', networkName] : []
  const bind = process.env.DEPLOY_BIND_HOST || '127.0.0.1'
  try {
    await run('docker', ['run', '-d', '--name', containerName, '-p', `${bind}::${exposePort}`,
      '--restart', 'unless-stopped', ...networkArgs, ...envVars, imageName], { timeout: 30000 })
  } catch (err) {
    if (err.stderr) log(`${err.stderr}\n`)
    throw new Error('Docker n’a pas pu lancer le conteneur.')
  }
  const { stdout } = await run('docker', ['port', containerName, `${exposePort}/tcp`])
  const port = Number(stdout.trim().match(/:(\d+)$/)?.[1])
  if (!port) throw new Error('Docker n’a pas retourné de port publié')
  const probeHost = bind === '0.0.0.0' ? '127.0.0.1' : bind.includes(':') ? `[${bind === '::' ? '::1' : bind}]` : bind
  const deadline = Date.now() + 30000
  while (!(await respondsToHttp(probeHost, port))) {
    if (Date.now() >= deadline) {
      const output = await run('docker', ['logs', '--tail', '100', containerName], { timeout: 5000 }).catch(() => null)
      if (output) log(`${output.stdout}${output.stderr}\n`)
      throw new Error(`Aucune réponse HTTP valide. Vérifiez que l’application écoute sur 0.0.0.0:${exposePort}.`)
    }
    await delay(750)
  }

  const host = process.env.PUBLIC_HOST || 'localhost'
  const url = `http://${host}:${port}`
  console.log(`[DEPLOY] Application disponible sur ${url}`)

  return { url, port, containerName }
}

module.exports = { deployApp }
