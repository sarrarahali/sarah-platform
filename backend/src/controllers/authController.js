const bcrypt = require('bcryptjs')
const jwt = require('jsonwebtoken')
const pool = require('../db')

const { getJwtSecret } = require('../jwtSecret')

const register = async (req, res) => {
  const email = req.body?.email ? String(req.body.email).trim().toLowerCase() : ''
  const password = req.body?.password ? String(req.body.password) : ''
  if (!email || !password) {
    return res.status(400).json({ error: 'Email et mot de passe requis' })
  }
  try {
    const hashed = await bcrypt.hash(password, 10)
    const result = await pool.query(
      'INSERT INTO users (email, password) VALUES ($1, $2) RETURNING id, email',
      [email, hashed]
    )
    res.status(201).json({ user: result.rows[0] })
  } catch (err) {
    if (err.code === '23505') return res.status(400).json({ error: 'Email déjà utilisé' })
    res.status(500).json({ error: 'Inscription indisponible' })
  }
}

const login = async (req, res) => {
  const email = req.body?.email ? String(req.body.email).trim().toLowerCase() : ''
  const password = req.body?.password ? String(req.body.password) : ''
  try {
    const result = await pool.query('SELECT * FROM users WHERE LOWER(email) = LOWER($1)', [email])
    const user = result.rows[0]
    if (!user) return res.status(401).json({ error: "Compte introuvable. Cliquez sur S'inscrire pour créer ce compte." })

    const valid = await bcrypt.compare(password, user.password)
    if (!valid) return res.status(401).json({ error: 'Mot de passe incorrect' })

    const token = jwt.sign({ id: user.id, email: user.email }, getJwtSecret(), { expiresIn: '7d', algorithm: 'HS256' })
    res.json({ token })
  } catch (err) {
    res.status(500).json({ error: 'Erreur serveur' })
  }
}

module.exports = { register, login }
