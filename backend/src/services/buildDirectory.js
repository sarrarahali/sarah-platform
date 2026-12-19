const { rm } = require('node:fs/promises')
const path = require('node:path')

async function removeBuildDirectory(composeFile) {
  const directory = path.dirname(composeFile)
  const builds = path.resolve(__dirname, '../../builds')
  if (path.dirname(directory) === builds && /^[0-9a-f-]{36}$/.test(path.basename(directory))) {
    await rm(directory, { recursive: true, force: true })
  }
}

module.exports = { removeBuildDirectory }
