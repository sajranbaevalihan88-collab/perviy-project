const express = require('express');
const router = express.Router();
const multer = require('multer');
const path = require('path');
const { v4: uuidv4 } = require('uuid');
const { authenticate } = require('../middleware/auth');
const { convertFile } = require('../controllers/fileController');

// Отдельная настройка multer для офисных документов
const officeStorage = multer.diskStorage({
  destination: (req, file, cb) => {
    const uploadDir = path.join(__dirname, '../../server/uploads/temp');
    const fs = require('fs');
    if (!fs.existsSync(uploadDir)) fs.mkdirSync(uploadDir, { recursive: true });
    cb(null, uploadDir);
  },
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    cb(null, `${uuidv4()}${ext}`);
  },
});

const officeUpload = multer({
  storage: officeStorage,
  limits: { fileSize: 50 * 1024 * 1024 }, // максимум 50 МБ
  fileFilter: (req, file, cb) => {
    const allowed = [
      'application/vnd.openxmlformats-officedocument.presentationml.presentation', // pptx
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',   // docx
      'application/pdf',
    ];
    if (allowed.includes(file.mimetype) || /\.(pptx|docx|pdf)$/i.test(file.originalname)) {
      cb(null, true);
    } else {
      cb(new Error(`File type not allowed: ${file.mimetype}`), false);
    }
  },
});

router.post('/convert', authenticate, officeUpload.single('file'), convertFile);

// Загрузка картинки для блоков урока (изображения, загруженные с компьютера)
const imageUpload = multer({
  storage: officeStorage,
  limits: { fileSize: 10 * 1024 * 1024 }, // максимум 10 МБ
  fileFilter: (req, file, cb) => {
    if (/^image\/(png|jpe?g|gif|webp)$/.test(file.mimetype)) cb(null, true);
    else cb(new Error('Можно загружать только изображения (PNG, JPG, GIF, WebP)'), false);
  },
});

router.post('/image', authenticate, imageUpload.single('file'), (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'Файл не выбран' });
  res.status(201).json({ url: `/uploads/temp/${req.file.filename}` });
});

module.exports = router;
