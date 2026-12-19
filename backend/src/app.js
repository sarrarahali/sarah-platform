const express = require('express')
const cors = require('cors')
const pool = require('./db')
const { getJwtSecret } = require('./jwtSecret')
const { MulterError } = require('multer')
const { dockerEnabled, dockerAvailable } = require('./middleware/dockerRuntime')
const { syncGrafanaDashboards } = require('./services/grafanaDashboards')
const { setTimeout: delay } = require('node:timers/promises')

const authRoutes = require('./routes/auth')
const appRoutes = require('./routes/apps')
const monitorRoutes = require('./routes/monitor')
const deploymentRoutes = require('./routes/deployments')
const { router: metricsRoutes, metricsMiddleware } = require('./routes/metrics')

const app = express()
app.use(cors({ origin: process.env.FRONTEND_ORIGIN || 'http://localhost:5173' }))
app.use(express.json())
app.use(metricsMiddleware)

app.use('/api/auth', authRoutes)
app.use('/api/apps', appRoutes)
app.use('/api/monitor', monitorRoutes)
app.use('/api/deployments', deploymentRoutes)
app.get('/api/capabilities', async (req, res) => {
  res.set('Cache-Control', 'no-store')
  res.json({ docker: await dockerAvailable() })
})
app.use('/metrics', metricsRoutes)

app.get('/', (req, res) => {
  res.json({ message: 'NexusDeploy API is running', platform: 'NexusDeploy', version: '2.0.0' })
})

app.get('/health', async (req, res) => {
  try {
    await pool.query('SELECT 1')
    res.json({ status: 'ready', database: 'connected' })
  } catch {
    res.status(503).json({ status: 'unavailable', database: 'disconnected' })
  }
})

app.use((err, req, res, next) => {
  if (res.headersSent) return next(err)
  if (err instanceof MulterError) {
    const tooLarge = err.code === 'LIMIT_FILE_SIZE'
    return res.status(tooLarge ? 413 : 400).json({ error: tooLarge ? 'L’archive dépasse 25 Mo.' : 'Envoi de fichier invalide.' })
  }
  if (err.code === 'ZIP_ONLY') return res.status(400).json({ error: err.message })
  if (err.status === 400) return res.status(400).json({ error: 'Requête invalide.' })
  console.error('[API]', err.code || err.message)
  res.status(500).json({ error: 'Erreur serveur.' })
})

async function start() {
  getJwtSecret()
  for (let attempt = 1; ; attempt++) {
    try {
      await pool.initDb()
      break
    } catch (error) {
      if (attempt === 5 || !['ECONNREFUSED', 'ECONNRESET', 'ETIMEDOUT', 'EAI_AGAIN', '57P03'].includes(error.code)) throw error
      await delay(1500)
    }
  }
  if (dockerEnabled()) {
    // The local engine is single-process; builds from a previous process cannot resume.
    await pool.query(`WITH interrupted AS (
      UPDATE deployments SET status = 'failed', logs = concat(logs, E'\n', 'Build interrompu par le redémarrage de NexusDeploy. Relancez le déploiement.')
      WHERE status = 'building' RETURNING app_id
    ) UPDATE apps SET status = 'failed' WHERE status = 'building' AND id IN (SELECT app_id FROM interrupted)`)
  }
  const port = Number(process.env.PORT || 3000)
  const host = process.env.API_BIND_HOST || '127.0.0.1'
  const server = app.listen(port, host)
  await new Promise((resolve, reject) => {
    server.once('listening', resolve)
    server.once('error', reject)
  })
  console.log(`NexusDeploy API: http://${host}:${port} (PostgreSQL prêt)`)
  void syncGrafanaDashboards()
}

if (require.main === module) {
  start().catch(async (err) => {
    console.error('[START]', err.message)
    await pool.end()
    process.exitCode = 1
  })
}

module.exports = app
