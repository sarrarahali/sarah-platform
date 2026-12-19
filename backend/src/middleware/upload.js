const multer = require('multer')
const path = require('path')
const fs = require('node:fs')
const uploadDir = path.resolve(__dirname, '../../uploads')

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    fs.mkdir(uploadDir, { recursive: true }, (err) => cb(err, uploadDir))
  },
  filename: (req, file, cb) => {
    const unique = Date.now() + '-' + Math.round(Math.random() * 1e9)
    cb(null, unique + path.extname(file.originalname))
  }
})

const fileFilter = (req, file, cb) => {
  if (file.mimetype === 'application/zip' || 
      /\.zip$/i.test(file.originalname)) {
    cb(null, true)
  } else {
    cb(Object.assign(new Error('Seuls les fichiers ZIP sont acceptés.'), { code: 'ZIP_ONLY' }), false)
  }
}

const upload = multer({ storage, fileFilter, limits: { fileSize: 25 * 1024 * 1024 } })

module.exports = upload
