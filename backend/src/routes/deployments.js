const express = require('express')
const router = express.Router()
const { getDeployments } = require('../controllers/deploymentController')
const protect = require('../middleware/authMiddleware')
const ownApp = require('../middleware/ownApp')

router.use(protect)
router.get('/:id/history', ownApp, getDeployments)

module.exports = router
