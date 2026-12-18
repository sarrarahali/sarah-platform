function getJwtSecret() {
  const secret = process.env.JWT_SECRET
  if (!secret || secret.length < 32 || secret === 'super_secret_jwt_key_sarah_platform_2026') {
    throw new Error('Configurez JWT_SECRET avec un secret aléatoire d’au moins 32 caractères dans backend/.env.')
  }
  return secret
}

module.exports = { getJwtSecret }
