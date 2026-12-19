const { execFile } = require('node:child_process')
const { promisify } = require('node:util')
const run = promisify(execFile)
const path = require('path')
const fs = require('fs')
const crypto = require('crypto')

const cloneRepo = async (repoUrl) => {
  const cloneId = crypto.randomUUID()
  const cloneDir = path.join(__dirname, '../../builds', cloneId)

  console.log(`[GIT] Clonage de ${repoUrl}`)
  fs.mkdirSync(cloneDir, { recursive: true })

  try {
    await run('git', ['-c', 'credential.helper=', 'clone', '--depth=1', '--', repoUrl, cloneDir], {
      timeout: 120000,
      env: { ...process.env, GIT_TERMINAL_PROMPT: '0' },
    })
  } catch (err) {
    // Nettoyer le dossier
    fs.rmSync(cloneDir, { recursive: true, force: true })
    
    if (err.message.includes('Authentication') || 
        err.message.includes('Username') ||
        err.message.includes('could not read Username')) {
      throw new Error('REPO_PRIVATE: Ce repository est privé. Utilisez un repository public.')
    }
    if (err.message.includes('not found') || 
        err.message.includes('Repository not found')) {
      throw new Error('REPO_NOT_FOUND: Repository introuvable. Vérifiez l URL.')
    }
    throw new Error(err.killed ? 'Le clone Git a dépassé le délai maximal.' : 'Le clone Git a échoué. Vérifiez le dépôt et la disponibilité de GitHub.')
  }

  console.log(`[GIT] Clone termine dans ${cloneDir}`)
  return { cloneDir, cloneId }
}

module.exports = { cloneRepo }
