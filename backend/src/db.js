const { Pool } = require('pg')
require('dotenv').config()

const pool = new Pool({
  user: process.env.DB_USER || 'postgres',
  host: process.env.DB_HOST || 'localhost',
  database: process.env.DB_NAME || 'sarah_platform',
  password: process.env.DB_PASSWORD || 'postgres',
  port: process.env.DB_PORT || 5432,
})

// Auto-ensure required tables and columns exist
const initDb = async () => {
  try {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS users (
        id SERIAL PRIMARY KEY,
        email VARCHAR(255) UNIQUE NOT NULL,
        password VARCHAR(255) NOT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );

      CREATE TABLE IF NOT EXISTS apps (
        id SERIAL PRIMARY KEY,
        name VARCHAR(255) NOT NULL,
        user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
        status VARCHAR(50) DEFAULT 'created',
        url VARCHAR(255),
        port INTEGER,
        structure JSONB,
        env_vars JSONB DEFAULT '{}'::jsonb,
        git_repo VARCHAR(500),
        last_build_id UUID,
        deployment_config JSONB DEFAULT '{}'::jsonb,
        health_status VARCHAR(50) DEFAULT 'unknown',
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );

      CREATE TABLE IF NOT EXISTS deployments (
        id SERIAL PRIMARY KEY,
        app_id INTEGER REFERENCES apps(id) ON DELETE CASCADE,
        status VARCHAR(50) DEFAULT 'building',
        image_name VARCHAR(255),
        build_id UUID,
        build_type VARCHAR(50) DEFAULT 'zip',
        source TEXT,
        metadata JSONB,
        error TEXT,
        logs TEXT,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );

      ALTER TABLE apps ADD COLUMN IF NOT EXISTS env_vars JSONB DEFAULT '{}'::jsonb;
      ALTER TABLE apps ADD COLUMN IF NOT EXISTS structure JSONB;
      ALTER TABLE apps DROP CONSTRAINT IF EXISTS apps_name_key;
    `)

    // Ensure default user exists when database is empty
    const countRes = await pool.query('SELECT COUNT(*) FROM users')
    if (parseInt(countRes.rows[0].count, 10) === 0) {
      const bcrypt = require('bcryptjs')
      const hashed = await bcrypt.hash('admin123', 10)
      await pool.query(
        'INSERT INTO users (email, password) VALUES ($1, $2) ON CONFLICT (email) DO NOTHING',
        ['sarrarahali816@gmail.com', hashed]
      )
      console.log('[DB] Compte par défaut initialisé : sarrarahali816@gmail.com')
    }

    console.log('[DB] Schéma PostgreSQL initialisé avec succès.')
  } catch (e) {
    console.warn('[DB] Init Warning:', e.message)
  }
}
initDb()

module.exports = pool
