const { execFile } = require('node:child_process')
const { promisify } = require('node:util')
const run = promisify(execFile)

const dockerEnabled = () => process.env.DEPLOYMENT_MODE !== 'cloud' && !process.env.RAILWAY_ENVIRONMENT_ID

let availability
let checkedAt = 0
let checking

async function dockerAvailable() {
  if (!dockerEnabled()) return false
  if (Date.now() - checkedAt < 3000) return availability
  if (!checking) {
    checking = run('docker', ['info', '--format', '{{.ServerVersion}}'], { timeout: 2500 })
      .then(({ stdout }) => Boolean(stdout.trim()), () => false)
      .then(available => {
        availability = available
        checkedAt = Date.now()
        return available
      })
      .finally(() => { checking = null })
  }
  return checking
}

async function requireDocker(req, res, next) {
  if (!dockerEnabled()) {
    return res.status(503).json({ error: 'Ce déploiement Railway n’a pas de moteur Docker. Utilisez l’installation Docker pour déployer un ZIP ou un dépôt.' })
  }
  if (!await dockerAvailable()) {
    return res.status(503).json({ error: 'Le moteur Docker est indisponible. Démarrez Docker puis réessayez.' })
  }
  next()
}

module.exports = { dockerEnabled, dockerAvailable, requireDocker }
