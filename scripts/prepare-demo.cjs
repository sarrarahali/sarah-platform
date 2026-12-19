const fs = require('node:fs')
const path = require('node:path')
const { randomBytes } = require('node:crypto')
const { spawnSync } = require('node:child_process')
const dotenv = require('../backend/node_modules/dotenv')
const AdmZip = require('../backend/node_modules/adm-zip')

const root = path.resolve(__dirname, '..')
const envFile = path.join(root, 'backend', '.env')

function prepare() {
  if (!fs.existsSync(envFile)) {
    const template = fs.readFileSync(path.join(root, 'backend', '.env.example'), 'utf8')
    const config = template.replace(/^(DB_PASSWORD|JWT_SECRET)=$/gm, (_, key) => {
      return `${key}=${randomBytes(32).toString('hex')}`
    })
    fs.writeFileSync(envFile, config, { flag: 'wx', mode: 0o600 })
  }

  const config = { ...dotenv.parse(fs.readFileSync(envFile)), ...process.env }
  require('../backend/src/db') // Load backend/.env with the same precedence as the API.
  require('../backend/src/jwtSecret').getJwtSecret()

  if (!config.DATABASE_URL) {
    if (config.DB_HOST !== '127.0.0.1' || !config.DB_PASSWORD || config.DB_PASSWORD === 'postgres') {
      throw new Error('Configuration locale invalide. Consultez la section « Ancienne configuration AWS » du README.')
    }
    const result = spawnSync('docker', ['compose', '--env-file', envFile, 'up', '-d', '--wait', '--wait-timeout', '90', 'db'], {
      cwd: root,
      stdio: 'inherit',
      env: { ...process.env, DB_USER: config.DB_USER, DB_NAME: config.DB_NAME, DB_PORT: config.DB_PORT, DB_PASSWORD: config.DB_PASSWORD },
    })
    if (result.error) throw result.error
    if (result.status !== 0) throw new Error('PostgreSQL Docker n’est pas prêt.')
  } else {
    console.log('PostgreSQL externe configuré : la base Docker ne sera pas démarrée.')
  }

  const samples = [
    ['01-static-landing', 'sample-01-static.zip'],
    ['02-node-express-api', 'sample-02-node.zip'],
    ['03-python-flask', 'sample-03-python.zip'],
    ['04-offline-compose', 'sample-04-offline-compose.zip'],
  ]
  for (const [directory, archive] of samples) {
    const zip = new AdmZip()
    zip.addLocalFolder(path.join(root, 'samples', directory))
    zip.writeZip(path.join(root, 'samples', archive))
  }
  const broken = new AdmZip()
  broken.addFile('package.json', Buffer.from('{ "name": "demo", "version": }\n'))
  broken.writeZip(path.join(root, 'samples', 'sample-05-broken.zip'))
  console.log('Archives de démo disponibles dans samples/.')
}

try {
  prepare()
} catch (err) {
  console.error(err.message)
  process.exitCode = 1
}
