const assert = require('node:assert/strict')

async function main() {
  const [apiUrl, frontendUrl] = process.argv.slice(2)
  const origin = new URL(frontendUrl).origin
  const api = new URL(apiUrl).origin
  const headers = { Origin: origin }
  const health = await fetch(`${api}/health`, { signal: AbortSignal.timeout(15000) })
  assert.equal(health.status, 200)
  assert.equal((await health.json()).database, 'connected')
  const capabilities = await fetch(`${api}/api/capabilities`, { headers, signal: AbortSignal.timeout(15000) })
  assert.equal(capabilities.headers.get('access-control-allow-origin'), origin)
  assert.deepEqual(await capabilities.json(), { docker: false })
  const preflight = await fetch(`${api}/api/apps`, {
    method: 'OPTIONS',
    headers: { ...headers, 'Access-Control-Request-Method': 'GET', 'Access-Control-Request-Headers': 'authorization' },
    signal: AbortSignal.timeout(15000),
  })
  assert.equal(preflight.status, 204)
  assert.equal(preflight.headers.get('access-control-allow-origin'), origin)
  assert.match(preflight.headers.get('access-control-allow-headers'), /authorization/i)
  console.log('API reachable, PostgreSQL connected, Railway mode and CORS verified.')
}

main().catch(error => { console.error(error); process.exitCode = 1 })
