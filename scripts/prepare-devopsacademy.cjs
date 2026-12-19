const { execFileSync } = require('node:child_process')
const { randomBytes } = require('node:crypto')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')

const repository = 'https://github.com/Azizkh07/DevOps-Academy.git'
const revision = '52416095a1a534f2d518496c77e9237e4ed403ff'
const output = path.resolve(__dirname, '../samples/DevopsAcademy-Fresh-Demo.zip')

function main() {
  if (fs.existsSync(output)) {
    console.log(`Archive déjà disponible : ${output}`)
    return
  }
  const AdmZip = require('../backend/node_modules/adm-zip')
  const yaml = require('../backend/node_modules/js-yaml')
  const checkout = fs.mkdtempSync(path.join(os.tmpdir(), 'nexusdeploy-academy-'))
  try {
    const git = (args, options) => execFileSync('git', ['-C', checkout, ...args], options)
    git(['init', '--quiet'])
    git(['fetch', '--quiet', '--depth=1', repository, revision], { timeout: 120000 })
    const source = git(['archive', '--format=zip', revision, 'backend', 'frontend', 'docker-compose.yml'], {
      maxBuffer: 25 * 1024 * 1024,
    })
    const archive = new AdmZip(source)
    const compose = yaml.load(archive.readAsText('docker-compose.yml'))
    for (const service of Object.values(compose.services)) delete service.container_name

    const { mysql, backend, frontend } = compose.services
    delete mysql.ports
    for (const key of ['MYSQL_ROOT_PASSWORD', 'MYSQL_DATABASE', 'MYSQL_USER', 'MYSQL_PASSWORD']) {
      mysql.environment[key] = '${' + key + ':?Set ' + key + ' in the project .env}'
    }
    mysql.healthcheck.test = ['CMD-SHELL', 'mysqladmin ping -h 127.0.0.1 --silent']
    backend.ports = ['127.0.0.1:5003:5001']
    backend.environment.DATABASE_URL = '${DATABASE_URL:?Set DATABASE_URL in the project .env}'
    backend.environment.FRONTEND_URL = 'http://localhost:8086'
    backend.environment.API_URL = 'http://localhost:5003'
    frontend.ports = ['127.0.0.1:8086:80']
    frontend.build.args.REACT_APP_API_URL = 'http://localhost:5003'

    const secret = () => randomBytes(32).toString('hex')
    const env = {
      JWT_SECRET: secret(),
      VIDEO_SECRET: secret(),
      ADMIN_PASSWORD: secret(),
      MYSQL_ROOT_PASSWORD: secret(),
      MYSQL_DATABASE: 'devops_academy_db',
      MYSQL_USER: 'devops_user',
      MYSQL_PASSWORD: secret(),
    }
    env.DATABASE_URL = `mysql://${env.MYSQL_USER}:${env.MYSQL_PASSWORD}@mysql:3306/${env.MYSQL_DATABASE}`
    archive.updateFile('docker-compose.yml', Buffer.from(yaml.dump(compose, { lineWidth: -1 })))
    archive.addFile('.env', Buffer.from(Object.entries(env).map(([key, value]) => `${key}=${value}\n`).join('')))

    const bytes = archive.toBuffer()
    if (bytes.length > 25 * 1024 * 1024) throw new Error('L’archive dépasse la limite de 25 Mo.')
    fs.writeFileSync(output, bytes, { flag: 'wx', mode: 0o600 })
    console.log(`Archive prête : ${output}`)
  } finally {
    fs.rmSync(checkout, { recursive: true, force: true })
  }
}

try {
  main()
} catch (error) {
  console.error(`Impossible de préparer DevopsAcademy : ${error.message}`)
  process.exitCode = 1
}
