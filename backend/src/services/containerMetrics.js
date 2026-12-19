const { execFile } = require('node:child_process')
const { promisify } = require('node:util')
const run = promisify(execFile)

function bytes(value) {
  const match = value.trim().match(/^([\d.]+)\s*([KMGT]?i?B)$/i)
  if (!match) return NaN
  const unit = match[2].toUpperCase()
  const exponent = 'BKMGT'.indexOf(unit[0])
  return Number(match[1]) * (unit.includes('I') ? 1024 : 1000) ** exponent
}

async function collect() {
  const format = '{{.ID}}\t{{.Names}}\t{{.Label "com.docker.compose.project"}}\t{{.Label "com.docker.compose.service"}}'
  const { stdout } = await run('docker', ['ps', '--format', format], { timeout: 2000 })
  const containers = new Map()
  for (const line of stdout.trimEnd().split(/\r?\n/)) {
    const [id, name, project, service] = line.split('\t')
    const app = project?.match(/^sarah-app-(\d+)$/) || name?.match(/^sarah-(?:container|db)-(\d+)$/)
    if (app) containers.set(id, `app_id="${app[1]}",service=${JSON.stringify(service || (name.startsWith('sarah-db-') ? 'database' : 'app'))},container=${JSON.stringify(name)}`)
  }
  if (!containers.size) return '# TYPE paas_docker_available gauge\npaas_docker_available 1\n'

  const stats = await run('docker', ['stats', '--no-stream', '--format', '{{json .}}', ...containers.keys()], { timeout: 6500 })
  const metrics = { paas_container_cpu_percent: [], paas_container_memory_bytes: [] }
  for (const line of stats.stdout.trim().split(/\r?\n/).filter(Boolean)) {
    const item = JSON.parse(line)
    const labels = containers.get(item.ID)
    if (!labels) continue
    const cpu = parseFloat(item.CPUPerc)
    const memory = bytes(item.MemUsage.split('/')[0])
    if (Number.isFinite(cpu)) metrics.paas_container_cpu_percent.push(`${labels}} ${cpu}`)
    if (Number.isFinite(memory)) metrics.paas_container_memory_bytes.push(`${labels}} ${memory}`)
  }
  return '# TYPE paas_docker_available gauge\npaas_docker_available 1\n' + Object.entries(metrics)
    .map(([name, samples]) => [`# TYPE ${name} gauge`, ...samples.map(sample => `${name}{${sample}`)].join('\n') + '\n').join('')
}

let inFlight
function containerMetrics() {
  if (!inFlight) {
    inFlight = collect().catch(err => {
      console.warn('[METRICS] Docker stats indisponibles :', err.killed ? 'délai dépassé' : err.code || err.message)
      return '# TYPE paas_docker_available gauge\npaas_docker_available 0\n'
    })
      .finally(() => { inFlight = null })
  }
  return inFlight
}

module.exports = { containerMetrics }
