const assert = require('node:assert/strict')
const { randomUUID } = require('node:crypto')
const { setTimeout: delay } = require('node:timers/promises')

const api = process.env.SMOKE_API || 'http://127.0.0.1:3000'
const repoUrl = 'https://github.com/docker/welcome-to-docker'
const credentials = { email: `git-${randomUUID()}@example.test`, password: randomUUID() }
let token

async function request(path, status, method = 'GET', body) {
  const headers = token ? { Authorization: `Bearer ${token}` } : {}
  if (body) headers['Content-Type'] = 'application/json'
  const response = await fetch(`${api}${path}`, {
    headers, method, body: body && JSON.stringify(body), signal: AbortSignal.timeout(12000),
  })
  const payload = await response.json()
  assert.equal(response.status, status, `${method} ${path}: ${JSON.stringify(payload)}`)
  return payload
}

async function main() {
  await request('/api/auth/register', 201, 'POST', credentials)
  ;({ token } = await request('/api/auth/login', 200, 'POST', credentials))
  const { app } = await request('/api/apps', 201, 'POST', { name: 'Git deployment smoke test' })
  const route = `/api/apps/${app.id}`
  try {
    const { deploymentId } = await request(`${route}/git`, 202, 'POST', { repoUrl })
    const deadline = Date.now() + 240000
    let deployment
    while (Date.now() < deadline) {
      const { deployments } = await request(`/api/deployments/${app.id}/history`, 200)
      deployment = deployments.find(item => item.id === deploymentId)
      if (deployment && deployment.status !== 'building') break
      await delay(1000)
    }
    assert.equal(deployment?.status, 'success', deployment?.logs)
    assert.equal(deployment.build_type, 'git')
    assert.match(deployment.logs, /Clonage du dépôt GitHub/)
    const { app: running } = await request(route, 200)
    assert.equal(running.status, 'running')
    const page = await fetch(running.url, { signal: AbortSignal.timeout(10000) })
    assert.equal(page.status, 200)
    assert.match(await page.text(), /<html/i)
  } finally {
    const current = await request(route, 200)
    if (current.app.status !== 'building') await request(route, 200, 'DELETE')
  }
  console.log('Public GitHub repository cloned, built, deployed, served over HTTP, and removed.')
}

main().catch(error => { console.error(error); process.exitCode = 1 })
