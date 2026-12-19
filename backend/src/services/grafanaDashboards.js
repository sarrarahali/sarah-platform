const { mkdir, readFile, readdir, rename, rm, writeFile } = require('node:fs/promises')
const { join } = require('node:path')
const { randomUUID } = require('node:crypto')
const pool = require('../db')
const { dockerEnabled } = require('../middleware/dockerRuntime')

const directory = join(__dirname, '../../../monitoring/grafana/app-dashboards')
const datasource = { type: 'prometheus', uid: 'prometheus' }
let pending = Promise.resolve()

function buildDashboard({ id, name }) {
  const panel = (panelId, title, metric, unit) => ({
    id: panelId,
    title,
    type: 'timeseries',
    datasource,
    gridPos: { x: (panelId - 1) * 12, y: 0, w: 12, h: 10 },
    fieldConfig: { defaults: { unit }, overrides: [] },
    targets: [{
      refId: 'A',
      expr: `${metric}{app_id="${id}"}`,
      legendFormat: '{{service}} ({{container}})',
    }],
  })

  return {
    uid: `nexusdeploy-app-${id}`,
    title: `${name} (#${id})`,
    tags: ['nexusdeploy', 'application'],
    schemaVersion: 39,
    time: { from: 'now-15m', to: 'now' },
    refresh: '10s',
    panels: [
      panel(1, 'CPU par conteneur', 'paas_container_cpu_percent', 'percent'),
      panel(2, 'Mémoire par conteneur', 'paas_container_memory_bytes', 'bytes'),
    ],
  }
}

async function reconcile() {
  const { rows } = await pool.query(`SELECT id, name FROM apps
    WHERE port IS NOT NULL OR EXISTS (
      SELECT 1 FROM deployments WHERE app_id = apps.id AND status = 'success'
    )`)
  await mkdir(directory, { recursive: true })
  const expected = new Set()
  const existing = new Set(await readdir(directory))

  for (const app of rows) {
    const dashboard = buildDashboard(app)
    const filename = `${dashboard.uid}.json`
    expected.add(filename)
    const path = join(directory, filename)
    const contents = JSON.stringify(dashboard, null, 2) + '\n'
    if (existing.has(filename) && await readFile(path, 'utf8') === contents) continue

    // Grafana must never see a partially written JSON file.
    const temporary = join(directory, `.${randomUUID()}.tmp`)
    try {
      await writeFile(temporary, contents, { flag: 'wx' })
      await rename(temporary, path)
    } finally {
      await rm(temporary, { force: true })
    }
  }

  for (const filename of existing) {
    if (/^nexusdeploy-app-\d+\.json$/.test(filename) && !expected.has(filename)) {
      await rm(join(directory, filename), { force: true })
    }
  }
}

function syncGrafanaDashboards() {
  if (!dockerEnabled()) return
  // Serialize snapshots so simultaneous deployments/deletions cannot publish stale files.
  pending = pending.then(reconcile).catch(error => {
    console.warn('[GRAFANA] Synchronisation des tableaux de bord :', error.code || error.message)
  })
  return pending
}

module.exports = { syncGrafanaDashboards }
