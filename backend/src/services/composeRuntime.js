const { execFile } = require('node:child_process')
const { dirname } = require('node:path')
const { promisify } = require('node:util')
const { setTimeout: delay } = require('node:timers/promises')
const run = promisify(execFile)

const composeFiles = ['compose.yaml', 'compose.yml', 'docker-compose.yml', 'docker-compose.yaml']
const projectName = (id) => `sarah-app-${id}`

function composeArgs(project, file) {
  return ['compose', '-p', project, '-f', file]
}

function composeEnvironment() {
  const keys = ['PATH', 'PATHEXT', 'SYSTEMROOT', 'WINDIR', 'USERPROFILE', 'APPDATA', 'LOCALAPPDATA', 'PROGRAMFILES', 'PROGRAMFILES(X86)', 'PROGRAMW6432', 'PROGRAMDATA', 'HOMEDRIVE', 'HOMEPATH', 'HOME', 'TEMP', 'TMP', 'TMPDIR', 'DOCKER_CONFIG', 'LANG']
  return Object.fromEntries(Object.entries(process.env).filter(([key]) => keys.includes(key.toUpperCase())))
}

async function composeContainers(project) {
  const { stdout } = await run('docker', ['ps', '-aq', '--filter', `label=com.docker.compose.project=${project}`,
    '--filter', 'label=com.docker.compose.oneoff=False'], { timeout: 8000 })
  const ids = stdout.trim().split(/\s+/).filter(Boolean)
  if (!ids.length) return []
  const inspection = await run('docker', ['inspect', ...ids], { timeout: 8000 })
  return JSON.parse(inspection.stdout)
}

function httpCandidates(containers, { excludeApiPort = true } = {}) {
  const candidates = []
  for (const container of containers) {
    const service = container.Config.Labels['com.docker.compose.service']
    const image = container.Config.Image
    if (/(^|[-_/.:])(mysql|mariadb|postgres(?:ql)?|mongo(?:db)?|redis|db|database)(?=$|[-_/.:])/i.test(`${service}/${image}`)) continue
    for (const [mapping, bindings] of Object.entries(container.NetworkSettings.Ports || {})) {
      const [target, protocol] = mapping.split('/')
      if (protocol !== 'tcp' || [3306, 5432, 6379, 27017].includes(Number(target))) continue
      for (const binding of bindings || []) {
        if (excludeApiPort && Number(binding.HostPort) === Number(process.env.PORT || 3000)) continue
        const host = binding.HostIp === '0.0.0.0' ? '127.0.0.1' : binding.HostIp === '::' ? '[::1]' : binding.HostIp.includes(':') ? `[${binding.HostIp}]` : binding.HostIp
        const priority = /(^|[-_])(frontend|web|client|ui|nginx)([-_]|$)/i.test(service) ? 0 : 1
        candidates.push({ id: container.Id, service, port: Number(binding.HostPort), host, priority })
      }
    }
  }
  return candidates.sort((a, b) => a.priority - b.priority || a.service.localeCompare(b.service) || a.port - b.port)
}

async function findHttpService(project, timeout = 30000) {
  const deadline = Date.now() + timeout
  while (true) {
    const candidates = httpCandidates(await composeContainers(project))
    // A fast API must not win while the browser-facing service is still starting.
    const hasFrontend = candidates.some(item => item.priority === 0)
    const priorities = hasFrontend && Date.now() < deadline ? [0] : [0, 1]
    for (const priority of priorities) {
      const checked = await Promise.all(candidates.filter(item => item.priority === priority).map(async (item) => {
        return await respondsToHttp(item.host, item.port, { requirePage: true }) ? item : null
      }))
      const match = checked.find(Boolean)
      if (match) return match
    }
    if (priorities.includes(1) && Date.now() >= deadline) break
    await delay(Math.max(0, Math.min(750, deadline - Date.now())))
  }
  throw new Error('Aucune page HTTP Compose n’est accessible à la racine (/). Vérifiez les ports publiés et la route d’accueil du frontend ou de l’API.')
}

async function respondsToHttp(host, port, { requirePage = false } = {}) {
  const response = await fetch(`http://${host}:${port}/`, {
    redirect: 'manual', signal: AbortSignal.timeout(1500),
  }).catch(() => null)
  if (!response) return false
  if (response.body) await response.body.cancel().catch(() => {})
  return requirePage
    ? response.status < 400 || response.status === 401 || response.status === 403
    : response.status < 500
}

async function getRuntime(app) {
  const config = app.deployment_config || {}
  if (!config.compose && !app.legacy_compose && app.status !== 'failed') return { container: `sarah-container-${app.id}` }
  const project = projectName(app.id)
  const containers = await composeContainers(project)
  if (!containers.length && !config.compose) return { container: `sarah-container-${app.id}` }
  const selected = config.service
    ? containers.find(item => item.Config.Labels['com.docker.compose.service'] === config.service)
    : httpCandidates(containers, { excludeApiPort: false })[0]
  const file = config.compose || containers[0]?.Config.Labels['com.docker.compose.project.config_files']?.split(',')[0]
  return {
    container: selected?.Id || selected?.id,
    logContainers: containers.map(item => ({ id: item.Id, service: item.Config.Labels['com.docker.compose.service'] })),
    args: file && composeArgs(project, file),
    cwd: file && dirname(file),
  }
}

module.exports = { composeFiles, composeArgs, composeEnvironment, findHttpService, getRuntime, httpCandidates, respondsToHttp }
