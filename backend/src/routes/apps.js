const express = require('express')
const { rm } = require('node:fs/promises')
const {
  createApp, getApps, getAppById, deleteApp, stopApp, startApp, restartApp, getAppEnv, updateAppEnv,
} = require('../controllers/appController')
const protect = require('../middleware/authMiddleware')
const ownApp = require('../middleware/ownApp')
const { requireDocker } = require('../middleware/dockerRuntime')
const upload = require('../middleware/upload')
const { runDeployment } = require('../services/deploymentJob')
const pool = require('../db')
const router = express.Router()

router.use(protect)
router.post('/', createApp)
router.get('/', getApps)
router.get('/:id', getAppById)
router.delete('/:id', ownApp, deleteApp)
router.post('/:id/stop', requireDocker, ownApp, stopApp)
router.post('/:id/start', requireDocker, ownApp, startApp)
router.post('/:id/restart', requireDocker, ownApp, restartApp)
router.get('/:id/env', getAppEnv)
router.post('/:id/env', updateAppEnv)
router.get('/:id/structure', ownApp, (req, res) => res.json({ structure: req.ownedApp.structure || null }))

async function queueDeployment(req, res, source) {
  let started = false
  try {
    const result = await pool.query(`
      WITH previous AS (
        SELECT * FROM apps WHERE id = $1 AND user_id = $2 AND status IS DISTINCT FROM 'building' FOR UPDATE
      ), updated AS (
        UPDATE apps SET status = 'building' FROM previous WHERE apps.id = previous.id RETURNING previous.*
      ), queued AS (
        INSERT INTO deployments (app_id, status, build_type)
        SELECT id, 'building', $3 FROM updated RETURNING id
      ) SELECT updated.*, queued.id AS deployment_id FROM updated CROSS JOIN queued
    `, [req.appId, req.user.id, source.repoUrl ? 'git' : 'zip'])
    const app = result.rows[0]
    if (!app) return res.status(409).json({ error: 'Un déploiement est déjà en cours ou l’application a été supprimée.' })
    const deploymentId = app.deployment_id
    started = true
    res.status(202).json({ deploymentId, message: 'Déploiement lancé. Suivez les diagnostics dans l’historique.' })
    runDeployment({ ...app, legacy_compose: req.ownedApp.legacy_compose }, deploymentId, source)
      .catch(err => console.error(`[DEPLOY ${deploymentId}]`, err.code || err.message))
  } finally {
    if (!started && source.zipPath) await rm(source.zipPath, { force: true }).catch(err => console.warn('[UPLOAD] Nettoyage :', err.code))
  }
}

router.post('/:id/upload', requireDocker, ownApp, upload.single('file'), (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'Aucun fichier reçu.' })
  return queueDeployment(req, res, { zipPath: req.file.path })
})

router.post('/:id/git', requireDocker, ownApp, (req, res) => {
  const repoUrl = typeof req.body?.repoUrl === 'string' ? req.body.repoUrl.trim() : ''
  if (!/^https:\/\/github\.com\/[\w-]+\/[\w.-]+\/?$/i.test(repoUrl)) {
    return res.status(400).json({ error: 'Utilisez une URL GitHub HTTPS publique (ex. https://github.com/utilisateur/depot).' })
  }
  const repo = new URL(repoUrl)
  if (repo.pathname.split('/').filter(Boolean).length !== 2) return res.status(400).json({ error: 'Dépôt GitHub invalide.' })
  return queueDeployment(req, res, { repoUrl })
})

module.exports = router
