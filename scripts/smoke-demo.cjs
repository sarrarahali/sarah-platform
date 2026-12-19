const assert = require('node:assert/strict')
const { randomUUID } = require('node:crypto')
const fs = require('node:fs/promises')
const path = require('node:path')
const { setTimeout: delay } = require('node:timers/promises')
const checkLog = require('./check-log.cjs')
const AdmZip = require('../backend/node_modules/adm-zip')

const base = process.env.SMOKE_API || 'http://127.0.0.1:3000'
const archive = path.join(__dirname, '../samples/sample-02-node.zip')
const email = `demo-check-${randomUUID()}@example.test`
const password = randomUUID()

async function request(route, { method = 'GET', body, token, status = 200 } = {}) {
  const headers = token ? { Authorization: `Bearer ${token}` } : {}
  if (body && !(body instanceof FormData)) {
    headers['Content-Type'] = 'application/json'
    body = JSON.stringify(body)
  }
  const res = await fetch(`${base}${route}`, { method, body, headers, signal: AbortSignal.timeout(12000) })
  const data = await res.json()
  assert.equal(res.status, status, `${method} ${route}: ${JSON.stringify(data)}`)
  return data
}

async function deploy(id, token, data, expectedMessage) {
  const form = new FormData()
  form.append('file', new Blob([data], { type: 'application/zip' }), 'sample-02-node.zip')
  const { deploymentId } = await request(`/api/apps/${id}/upload`, { method: 'POST', body: form, token, status: 202 })
  const deadline = Date.now() + 180000
  while (Date.now() < deadline) {
    const { deployments } = await request(`/api/deployments/${id}/history`, { token })
    const deployment = deployments.find(item => item.id === deploymentId)
    assert.notEqual(deployment?.status, 'failed', deployment?.logs)
    if (deployment?.status === 'success') {
      assert.match(deployment.logs, /\[Prêt\]/)
      const { app } = await request(`/api/apps/${id}`, { token })
      assert.equal(app.status, 'running')
      assert.match(app.structure?.backend?.framework || '', /express/i)
      const response = await fetch(`${app.url}/`, { signal: AbortSignal.timeout(3000) }).catch(() => null)
      if (response?.ok) {
        const sample = await response.json()
        assert.equal(sample.status, 'online')
        if (expectedMessage) assert.equal(sample.message, expectedMessage)
        return app.url
      }
    }
    await delay(750)
  }
  throw new Error('Le déploiement n’a pas abouti dans le délai imparti.')
}

async function main() {
  const data = await fs.readFile(archive)
  assert.equal((await request('/health')).database, 'connected')
  await request('/api/auth/register', { method: 'POST', body: { email, password }, status: 201 })
  const { token } = await request('/api/auth/login', { method: 'POST', body: { email, password } })
  const { app } = await request('/api/apps', { method: 'POST', body: { name: 'Smoke test – Node.js' }, token, status: 201 })
  const route = `/api/apps/${app.id}`
  try {
    await request(route, { status: 401 })
    const otherEmail = `demo-check-${randomUUID()}@example.test`
    await request('/api/auth/register', { method: 'POST', body: { email: otherEmail, password }, status: 201 })
    const other = await request('/api/auth/login', { method: 'POST', body: { email: otherEmail, password } })
    await request(`/api/deployments/${app.id}/history`, { token: other.token, status: 404 })
    await request(`/api/monitor/${app.id}/stats`, { token: other.token, status: 404 })
    const url = await deploy(app.id, token, data)
    assert.equal((await (await fetch(`${url}/health`)).json()).status, 'healthy')
    const broken = new AdmZip()
    broken.addFile('package.json', Buffer.from('{invalid json'))
    const form = new FormData()
    form.append('file', new Blob([broken.toBuffer()], { type: 'application/zip' }), 'broken.zip')
    const { deploymentId } = await request(`${route}/upload`, { method: 'POST', body: form, token, status: 202 })
    let rejected
    for (let attempt = 0; attempt < 20; attempt++) {
      const { deployments } = await request(`/api/deployments/${app.id}/history`, { token })
      rejected = deployments.find(item => item.id === deploymentId)
      if (rejected?.status === 'failed') break
      await delay(500)
    }
    assert.equal(rejected?.status, 'failed')
    assert.match(rejected.logs, /package\.json est invalide/)
    assert.equal((await request(route, { token })).app.url, url)
    assert.equal((await fetch(url)).status, 200)
    const stats = await request(`/api/monitor/${app.id}/stats`, { token })
    assert.match(stats.cpu, /%$/)
    assert.match(stats.memory, /\//)
    const logs = await fetch(`${base}/api/monitor/${app.id}/logs`, {
      headers: { Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(6000),
    })
    assert.equal(logs.status, 200)
    await checkLog(logs, /SAMPLE API/)

    const message = 'Démo NexusDeploy : configuration mise à jour'
    await request(`${route}/env`, { method: 'POST', body: { env: { CUSTOM_MESSAGE: message } }, token })
    await deploy(app.id, token, data, message)
    assert.equal((await request(`${route}/stop`, { method: 'POST', token })).status, 'stopped')
    assert.equal((await request(`${route}/start`, { method: 'POST', token })).status, 'running')
  } finally {
    const result = await request(route, { token })
    if (result.app.status !== 'building') await request(route, { method: 'DELETE', token })
  }
  await request(route, { token, status: 404 })
  console.log('OK : PostgreSQL, inscription, isolation des comptes, ZIP Express, URL, historique, logs SSE, CPU/RAM, redéploiement et cycle de vie.')
}

main().catch(err => { console.error(err); process.exitCode = 1 })
