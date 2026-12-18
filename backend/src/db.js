const { Pool } = require('pg')
const path = require('node:path')
require('dotenv').config({ path: path.join(__dirname, '../.env'), quiet: true })

const connection = process.env.DATABASE_URL
  ? { connectionString: process.env.DATABASE_URL }
  : {
      user: process.env.DB_USER || 'nexusdeploy',
      host: process.env.DB_HOST || '127.0.0.1',
      database: process.env.DB_NAME || 'nexusdeploy',
      password: process.env.DB_PASSWORD,
      port: process.env.DB_PORT || 54329,
    }
const pool = new Pool({ ...connection, connectionTimeoutMillis: 5000 })
pool.on('error', (err) => console.error('[DB] Connexion inactive perdue :', err.code || err.name))

// Auto-ensure required tables and columns exist
pool.initDb = async () => {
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
      ALTER TABLE apps ADD COLUMN IF NOT EXISTS git_repo VARCHAR(500);
      ALTER TABLE apps ADD COLUMN IF NOT EXISTS last_build_id UUID;
      ALTER TABLE apps ADD COLUMN IF NOT EXISTS deployment_config JSONB DEFAULT '{}'::jsonb;
      ALTER TABLE apps ADD COLUMN IF NOT EXISTS health_status VARCHAR(50) DEFAULT 'unknown';
      ALTER TABLE apps DROP CONSTRAINT IF EXISTS apps_name_key;

      ALTER TABLE deployments ADD COLUMN IF NOT EXISTS build_id UUID;
      ALTER TABLE deployments ADD COLUMN IF NOT EXISTS build_type VARCHAR(50) DEFAULT 'zip';
      ALTER TABLE deployments ADD COLUMN IF NOT EXISTS source TEXT;
      ALTER TABLE deployments ADD COLUMN IF NOT EXISTS metadata JSONB;
      ALTER TABLE deployments ADD COLUMN IF NOT EXISTS error TEXT;
      ALTER TABLE deployments ADD COLUMN IF NOT EXISTS logs TEXT;
    `)
}

module.exports = pool
