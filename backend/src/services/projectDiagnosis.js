const fs = require('node:fs/promises')
const path = require('node:path')
const { execFile } = require('node:child_process')
const { promisify } = require('node:util')
const ProjectDetector = require('./projectDetector')
const { composeFiles } = require('./composeRuntime')
const run = promisify(execFile)

async function diagnoseProject(directory, files, log) {
  if (!files.some(file => file !== '.git')) throw new Error('[Diagnostic] L’archive ou le dépôt est vide.')
  const structure = new ProjectDetector(directory).scan()
  log(`[Diagnostic] Stack : ${structure.frontend?.framework || 'pas de frontend détecté'} / ${structure.backend?.framework || 'pas de backend détecté'}`)
  if (files.some(file => composeFiles.includes(file)) || files.includes('Dockerfile')) return structure

  for (const folder of ['.', 'frontend', 'backend']) {
    const manifest = path.join(directory, folder, 'package.json')
    const source = await fs.readFile(manifest, 'utf8').catch(err => {
      if (err.code !== 'ENOENT') throw err
      return null
    })
    if (source === null) continue
    let pkg
    try {
      pkg = JSON.parse(source)
      if (!pkg || typeof pkg !== 'object' || Array.isArray(pkg)) throw new Error('object required')
    } catch {
      throw new Error(`[Diagnostic] ${folder}/package.json est invalide. Corrigez le JSON avant de redéployer.`)
    }
    const deps = { ...pkg.dependencies, ...pkg.devDependencies }
    const frontend = folder === 'frontend' || (folder === '.' && (deps.next || deps.vite || deps['react-scripts']))
    if (frontend && !pkg.scripts?.build) throw new Error(`[Diagnostic] Ajoutez un script build dans ${folder}/package.json.`)
    if (frontend) continue
    const startEntry = typeof pkg.scripts?.start === 'string' && pkg.scripts.start.match(/^node\s+([\w./-]+\.[cm]?js)(?:\s|$)/)?.[1]
    const candidates = await fs.readdir(path.join(directory, folder))
    const script = startEntry || pkg.main || ['index.js', 'server.js', 'app.js'].find(name => candidates.includes(name))
    if (!pkg.scripts?.start && !script && (folder !== '.' || !files.includes('backend'))) {
      throw new Error('[Diagnostic] Ajoutez un script npm start ou un point d’entrée Node.js.')
    }
    if (script && typeof script !== 'string') throw new Error(`[Diagnostic] Le champ main de ${folder}/package.json doit être une chaîne.`)
    if (!script || !/\.[cm]?js$/.test(script)) continue
    const root = path.resolve(directory, folder)
    const entry = path.resolve(root, script)
    if (!entry.startsWith(root + path.sep)) throw new Error('[Diagnostic] Le point d’entrée doit être dans le projet.')
    const stat = await fs.stat(entry).catch(() => null)
    if (!stat?.isFile()) {
      if (!pkg.scripts?.start) throw new Error(`[Diagnostic] Point d’entrée introuvable : ${folder}/${script}.`)
      continue
    }
    try {
      await run(process.execPath, ['--check', entry], { timeout: 5000, env: {} })
    } catch (err) {
      throw new Error(`[Diagnostic] Syntaxe Node.js invalide dans ${folder}/${script}.\n${err.stderr || ''}`)
    }
    log(`[Diagnostic] Syntaxe OK : ${folder}/${script}`)
  }
  return structure
}

module.exports = { diagnoseProject }
