const { rm } = require('node:fs/promises')
const { dirname } = require('node:path')
const pool = require('../db')
const { buildApp } = require('./builder')
const { cloneRepo } = require('./gitCloner')
const { deployApp } = require('./deployer')
const { detectDatabase, startDatabase } = require('./dbManager')
const { removeBuildDirectory } = require('./buildDirectory')
const { syncGrafanaDashboards } = require('./grafanaDashboards')

async function runDeployment(app, deploymentId, { zipPath, repoUrl }) {
  const { id } = app
  let buildDir
  let runtimeChanged = false
  let runtimeConfig = app.deployment_config || {}
  const previousCompose = runtimeConfig.compose
  let logs = ''
  let savedLogs = ''
  let pending = Promise.resolve()
  let writing = false
  const secrets = Object.values(app.env_vars || {}).filter(value => typeof value === 'string' && value.length >= 4)
  const log = (text) => { logs = (logs + text.replaceAll('\0', '')).slice(-64000) }
  const snapshot = () => secrets.reduce((text, secret) => text.replaceAll(secret, '[masqué]'), logs)
  const flush = () => {
    if (writing) return
    writing = true
    pending = pending.then(async () => {
      const current = snapshot()
      if (current === savedLogs) return
      await pool.query('UPDATE deployments SET logs = $1 WHERE id = $2', [current, deploymentId])
      savedLogs = current
    }).catch(err => console.error(`[DEPLOY ${deploymentId}] Impossible de sauvegarder les logs :`, err.code))
      .finally(() => { writing = false })
  }
  const timer = setInterval(flush, 1500)
  let result
  let failure
  let url
  let port
  try {
    log(repoUrl ? '[Source] Clonage du dépôt GitHub.\n' : '[Source] Lecture de l’archive ZIP.\n')
    const source = repoUrl ? (await cloneRepo(repoUrl)).cloneDir : zipPath
    result = await buildApp(source, `app-${id}`, {
      isDir: Boolean(repoUrl), log,
      setBuildDir: (dir) => { buildDir = dir },
      startRuntime: (compose) => {
        if (app.port && !runtimeConfig.compose && !app.legacy_compose) throw new Error('Pour passer d’un conteneur simple à Compose, créez une nouvelle application.')
        runtimeChanged = true
        runtimeConfig = { compose }
      },
    })
    if (result.isCompose) {
      port = result.exposePort
      url = `http://${process.env.PUBLIC_HOST || 'localhost'}:${port}`
      runtimeConfig.service = result.service
    } else {
      if (runtimeConfig.compose || app.legacy_compose) throw new Error('Pour passer de Compose à un conteneur simple, créez une nouvelle application.')
      runtimeChanged = true
      const dbType = detectDatabase(buildDir)
      if (dbType) log(`[Démarrage] Base de données détectée : ${dbType}.\n`)
      const { dbEnv, networkName } = dbType ? await startDatabase(dbType, id) : {}
      log('[Démarrage] Lancement du conteneur et vérification HTTP.\n')
      const deployed = await deployApp(result.imageName, id, result.exposePort, dbEnv, networkName, log)
      url = deployed.url
      port = deployed.port
      runtimeConfig = {}
    }
    log(`[Prêt] Application accessible sur ${url}.\n`)
  } catch (err) {
    failure = err.message.startsWith('Command failed') ? 'Une commande Docker ou Git a échoué.' : err.message
    log(`\n[Échec] ${failure}\n`)
  } finally {
    clearInterval(timer)
    await pending
    const status = failure ? (runtimeChanged ? 'failed' : app.status) : 'running'
    try {
      await pool.query(`WITH updated AS (
        UPDATE apps SET status = $1, url = $2, port = $3, deployment_config = $4,
          structure = COALESCE($5, structure) WHERE id = $6 RETURNING id
      ) UPDATE deployments SET status = $7, logs = $8, error = $9, image_name = $10, build_id = $11
        FROM updated WHERE deployments.id = $12`, [
        status, failure ? (runtimeChanged ? null : app.url) : url, failure ? (runtimeChanged ? null : app.port) : port,
        runtimeConfig, failure ? null : result.structure, id,
        failure ? 'failed' : 'success', snapshot(), failure ? 'Consultez les logs du déploiement.' : null,
        result?.imageName || null, result?.buildId || null, deploymentId,
      ])
      if (!failure) void syncGrafanaDashboards()
    } finally {
      // Compose needs the source directory for future stop/start/delete operations.
      const retainedDir = runtimeConfig.compose && dirname(runtimeConfig.compose)
      for (const target of [zipPath, buildDir !== retainedDir ? buildDir : null]) {
        if (target) await rm(target, { recursive: target === buildDir, force: true }).catch(err => console.warn('[DEPLOY] Nettoyage :', err.code))
      }
      if (!failure && previousCompose && previousCompose !== runtimeConfig.compose) {
        await removeBuildDirectory(previousCompose).catch(err => console.warn('[DEPLOY] Nettoyage :', err.code))
      }
    }
  }
}

module.exports = { runDeployment }
