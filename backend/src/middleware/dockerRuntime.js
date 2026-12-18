const dockerEnabled = () => process.env.DEPLOYMENT_MODE !== 'cloud' && !process.env.RAILWAY_ENVIRONMENT_ID

function requireDocker(req, res, next) {
  if (!dockerEnabled()) {
    return res.status(503).json({ error: 'Ce déploiement Railway n’a pas de moteur Docker. Utilisez l’installation Docker pour déployer un ZIP ou un dépôt.' })
  }
  next()
}

module.exports = { dockerEnabled, requireDocker }
