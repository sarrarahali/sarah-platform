const jwt = require('jsonwebtoken')
const pool = require('../db')

const { getJwtSecret } = require('../jwtSecret')

const protect = async (req, res, next) => {
  const authHeader = req.headers.authorization
  let token = null

  if (authHeader && authHeader.startsWith('Bearer ')) {
    token = authHeader.split(' ')[1]
  } else if (req.query && req.query.token) {
    token = req.query.token
  }

  if (!token) {
    return res.status(401).json({ error: 'Token manquant' })
  }

  try {
    const decoded = jwt.verify(token, getJwtSecret(), { algorithms: ['HS256'] })
    const userRes = await pool.query('SELECT id, email FROM users WHERE id = $1 AND email = $2', [decoded.id, decoded.email])
    if (userRes.rows.length === 0) {
      return res.status(401).json({ error: 'Session expirée : utilisateur introuvable, veuillez vous reconnecter.' })
    }
    req.user = userRes.rows[0]
    next()
  } catch (err) {
    res.status(401).json({ error: 'Token invalide' })
  }
}

module.exports = protect
