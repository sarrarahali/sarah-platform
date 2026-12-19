const assert = require('node:assert/strict')
const { randomUUID } = require('node:crypto')
const { setTimeout: delay } = require('node:timers/promises')
const { rename } = require('node:fs/promises')
const { dirname, join } = require('node:path')
const AdmZip = require('../backend/node_modules/adm-zip')
const checkLog = require('./check-log.cjs')

const api = process.env.SMOKE_API || 'http://127.0.0.1:3000'

async function request(path, status, options) {
  const response = await fetch(`${api}${path}`, { ...options, signal: AbortSignal.timeout(12000) })
  assert.equal(response.status, status, `${path}: ${response.status}`)
  return response.json()
}

async function main() {
  const credentials = {
    headers: { 'Content-Type': 'application/json' }, method: 'POST',
    body: JSON.stringify({ email: `compose-${randomUUID()}@example.test`, password: randomUUID() }),
  }
  await request('/api/auth/register', 201, credentials)
  const { token } = await request('/api/auth/login', 200, credentials)
  const headers = { Authorization: `Bearer ${token}` }
  const { app } = await request('/api/apps', 201, { method: 'POST',
    headers: { ...headers, 'Content-Type': 'application/json' }, body: JSON.stringify({ name: 'Compose smoke test' }) })
  const route = `/api/apps/${app.id}`

  const zip = new AdmZip()
  // Database first, like the DevopsAcademy stack. nginx serves the browser URL.
  zip.addFile('.env', Buffer.from(`SAMPLE_DB_PASSWORD=${randomUUID()}\n`))
  zip.addFile('compose.yaml', Buffer.from(`services:
  postgres:
    image: postgres:15-alpine
    environment:
      POSTGRES_PASSWORD: \${SAMPLE_DB_PASSWORD:?Set SAMPLE_DB_PASSWORD in the sample dotenv file}
    ports: ["127.0.0.1::5432"]
  backend:
    image: nginx:alpine
    ports: ["127.0.0.1::80"]
  frontend:
    image: nginx:alpine
    command: ["sh", "-c", "sleep 6; exec nginx -g 'daemon off;'"]
    ports: ["127.0.0.1::80"]
`))
  const form = new FormData()
  form.append('file', new Blob([zip.toBuffer()], { type: 'application/zip' }), 'compose.zip')
  try {
    const { deploymentId } = await request(`${route}/upload`, 202, { method: 'POST', headers, body: form })
    let deployment
    for (let tries = 0; tries < 120; tries++) {
      const { deployments } = await request(`/api/deployments/${app.id}/history`, 200, { headers })
      deployment = deployments.find(item => item.id === deploymentId)
      if (deployment?.status !== 'building') break
      await delay(1000)
    }
    assert.equal(deployment?.status, 'success', deployment?.logs)
    assert.match(deployment.logs, /Validation Docker Compose/)
    const { app: running } = await request(route, 200, { headers })
    assert.equal(running.deployment_config.service, 'frontend')
    const site = await fetch(running.url, { signal: AbortSignal.timeout(10000) })
    assert.equal(site.status, 200)
    assert.match(await site.text(), /Welcome to nginx/)
    const stats = await request(`/api/monitor/${app.id}/stats`, 200, { headers })
    assert.match(stats.cpu, /%$/)
    let samples = ''
    for (let attempt = 0; attempt < 3; attempt++) {
      const metrics = await fetch(`${api}/metrics`, { signal: AbortSignal.timeout(12000) })
      assert.equal(metrics.status, 200)
      samples = await metrics.text()
      if (samples.includes(`paas_container_memory_bytes{app_id="${app.id}"`)) break
      await delay(1000)
    }
    for (const service of ['frontend', 'postgres']) {
      assert.match(samples, new RegExp(`paas_container_memory_bytes\\{app_id="${app.id}",service="${service}"`))
    }
    // An existing stack must still expose its logs if Compose can no longer interpolate its variables.
    const envFile = join(dirname(running.deployment_config.compose), '.env')
    const backup = `${envFile}.smoke-backup`
    await rename(envFile, backup)
    try {
      const logs = await fetch(`${api}/api/monitor/${app.id}/logs`, { headers, signal: AbortSignal.timeout(6000) })
      assert.equal(logs.status, 200)
      await checkLog(logs, /frontend \| .*nginx/i)
    } finally {
      await rename(backup, envFile)
    }
    assert.equal((await request(`${route}/stop`, 200, { method: 'POST', headers })).status, 'stopped')
    assert.equal((await request(`${route}/start`, 200, { method: 'POST', headers })).status, 'running')
  } finally {
    await request(route, 200, { method: 'DELETE', headers })
  }
  console.log('Compose: frontend HTTP, logs SSE, metrics, stop/start and cleanup verified.')
}

main().catch(error => { console.error(error); process.exitCode = 1 })
