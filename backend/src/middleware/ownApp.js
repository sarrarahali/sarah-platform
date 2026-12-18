const pool = require('../db')

async function ownApp(req, res, next) {
  const id = Number(req.params.id)
  if (!/^\d+$/.test(req.params.id) || id < 1 || id > 2147483647) {
    return res.status(404).json({ error: 'Application introuvable' })
  }
  const result = await pool.query(`SELECT apps.*, EXISTS (
    SELECT 1 FROM (SELECT image_name FROM deployments WHERE app_id = apps.id AND status = 'success'
      ORDER BY id DESC LIMIT 1) AS latest WHERE image_name = 'compose-app-' || apps.id
  ) AS legacy_compose FROM apps WHERE id = $1 AND user_id = $2`, [id, req.user.id])
  if (!result.rowCount) return res.status(404).json({ error: 'Application introuvable' })
  req.appId = id
  req.ownedApp = result.rows[0]
  next()
}

module.exports = ownApp
