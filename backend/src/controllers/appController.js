const pool = require('../db')
const { execFile } = require('node:child_process')
const { promisify } = require('node:util')
const { getRuntime, composeEnvironment } = require('../services/composeRuntime')
const { dockerEnabled } = require('../middleware/dockerRuntime')
const { removeBuildDirectory } = require('../services/buildDirectory')
const { syncGrafanaDashboards } = require('../services/grafanaDashboards')
const run = promisify(execFile)

const createApp = async (req, res) => {
  const name = req.body?.name ? String(req.body.name).trim() : ''
  const userId = req.user.id
  if (!name) {
    return res.status(400).json({ error: "Le nom de l'application est requis." })
  }
  try {
    const result = await pool.query(
      'INSERT INTO apps (name, user_id) VALUES ($1, $2) RETURNING *',
      [name, userId]
    )
    res.status(201).json({ app: result.rows[0] })
  } catch (err) {
    console.error('[CREATE APP ERROR]', err.code, err.message)
    if (err.code === '23503') {
      return res.status(401).json({ error: 'Session expirée : utilisateur introuvable en base. Veuillez vous reconnecter.' })
    }
    if (err.code === '23505') {
      return res.status(400).json({ error: 'Une application avec ce nom existe déjà.' })
    }
    res.status(400).json({ error: `Erreur création application : ${err.message}` })
  }
}

const getApps = async (req, res) => {
  const userId = req.user.id
  try {
    const result = await pool.query(
      'SELECT * FROM apps WHERE user_id = $1 ORDER BY created_at DESC',
      [userId]
    )
    res.json({ apps: result.rows })
  } catch (err) {
    res.status(500).json({ error: 'Erreur serveur' })
  }
}

const getAppById = async (req, res) => {
  const { id } = req.params
  const userId = req.user.id
  try {
    const result = await pool.query(
      'SELECT * FROM apps WHERE id = $1 AND user_id = $2',
      [id, userId]
    )
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Application introuvable' })
    }
    res.json({ app: result.rows[0] })
  } catch (err) {
    res.status(500).json({ error: 'Erreur serveur' })
  }
}

const deleteApp = async (req, res) => {
  const { id } = req.params
  const userId = req.user.id
  try {
    // 1. Verify app exists and belongs to user
    const appResult = await pool.query(
      'SELECT * FROM apps WHERE id = $1 AND user_id = $2',
      [id, userId]
    )
    if (appResult.rows.length === 0) {
      return res.status(404).json({ error: 'Application introuvable' })
    }
    if (appResult.rows[0].status === 'building') {
      return res.status(409).json({ error: 'Attendez la fin du déploiement avant de supprimer l’application.' })
    }

    if (dockerEnabled()) {
      const runtime = await getRuntime(req.ownedApp)
      if (runtime.args) {
        await run('docker', [...runtime.args, 'down'], { timeout: 60000, env: composeEnvironment(), cwd: runtime.cwd })
        await removeBuildDirectory(runtime.args[4]).catch(err => console.warn('[DEPLOY] Nettoyage :', err.code))
      } else {
        for (const name of [`sarah-container-${id}`, `sarah-db-${id}`]) {
          await run('docker', ['rm', '-f', name], { timeout: 15000 }).catch(err => {
            if (!err.stderr?.includes('No such container')) throw err
          })
        }
      }
    }

    // 3. Delete database records
    await pool.query('DELETE FROM deployments WHERE app_id = $1', [id])
    await pool.query('DELETE FROM apps WHERE id = $1 AND user_id = $2', [id, userId])
    void syncGrafanaDashboards()

    res.json({ message: 'Application et conteneurs supprimés avec succès' })
  } catch (err) {
    console.error('[DELETE APP ERROR]', err.message)
    res.status(500).json({ error: 'Erreur serveur lors de la suppression' })
  }
}

const lifecycle = (action, status, message) => async (req, res) => {
  const app = req.ownedApp
  if (app.status === 'building') return res.status(409).json({ error: 'Un déploiement est en cours.' })
  try {
    const runtime = await getRuntime(app)
    const args = runtime.args ? [...runtime.args, action] : [action, runtime.container]
    await run('docker', args, { timeout: 60000, env: runtime.args ? composeEnvironment() : process.env, cwd: runtime.cwd })
    await pool.query('UPDATE apps SET status = $1 WHERE id = $2', [status, app.id])
    res.json({ message, status })
  } catch (err) {
    console.error('[DOCKER]', err.message)
    res.status(409).json({ error: 'Action Docker impossible. Vérifiez le moteur Docker ou redéployez l’application.' })
  }
}

const stopApp = lifecycle('stop', 'stopped', 'Application arrêtée')
const startApp = lifecycle('start', 'running', 'Application démarrée')
const restartApp = lifecycle('restart', 'running', 'Application redémarrée')

const getAppEnv = async (req, res) => {
  const { id } = req.params
  const userId = req.user.id
  try {
    const result = await pool.query(
      'SELECT env_vars FROM apps WHERE id = $1 AND user_id = $2',
      [id, userId]
    )
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Application introuvable' })
    }
    const envVars = result.rows[0].env_vars || {}
    res.json({ env: envVars })
  } catch (err) {
    console.error('[GET APP ENV ERROR]', err.message)
    res.status(500).json({ error: 'Erreur lors de la récupération des variables d environnement' })
  }
}

const updateAppEnv = async (req, res) => {
  const { id } = req.params
  const { env } = req.body
  const userId = req.user.id
  try {
    const result = await pool.query(
      'UPDATE apps SET env_vars = $1 WHERE id = $2 AND user_id = $3 RETURNING env_vars',
      [JSON.stringify(env || {}), id, userId]
    )
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Application introuvable' })
    }
    res.json({ message: 'Variables d environnement enregistrées', env: result.rows[0].env_vars })
  } catch (err) {
    console.error('[UPDATE APP ENV ERROR]', err.message)
    res.status(500).json({ error: 'Erreur lors de l enregistrement des variables d environnement' })
  }
}

module.exports = {
  createApp,
  getApps,
  getAppById,
  deleteApp,
  stopApp,
  startApp,
  restartApp,
  getAppEnv,
  updateAppEnv
}
