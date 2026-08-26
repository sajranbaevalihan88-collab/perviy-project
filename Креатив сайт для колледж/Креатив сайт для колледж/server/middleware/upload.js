/**
 * CreativeEdu — загрузка файлов.
 * С проверкой «магических байтов» — реального типа содержимого.
 */
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const { v4: uuidv4 } = require('uuid');
const config = require('../config/env');

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, config.upload.dir);
  },
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    cb(null, `${uuidv4()}${ext}`);
  },
});

const fileFilter = (req, file, cb) => {
  if (config.upload.allowedTypes.includes(file.mimetype)) {
    cb(null, true);
  } else {
    cb(new Error(`File type ${file.mimetype} not allowed`), false);
  }
};

const upload = multer({
  storage,
  fileFilter,
  limits: { fileSize: config.upload.maxSize },
});

/**
 * Подписи «магических байтов» распространённых типов файлов.
 * Второй рубеж защиты после проверки MIME-типа.
 */
const MAGIC_BYTES = {
  'image/jpeg':    [Buffer.from([0xFF, 0xD8, 0xFF])],
  'image/png':     [Buffer.from([0x89, 0x50, 0x4E, 0x47])],
  'image/gif':     [Buffer.from([0x47, 0x49, 0x46, 0x38])],
  'image/webp':    [Buffer.from([0x52, 0x49, 0x46, 0x46])], // заголовок RIFF
  'application/pdf': [Buffer.from([0x25, 0x50, 0x44, 0x46])], // %PDF
  'video/mp4':     [
    Buffer.from([0x00, 0x00, 0x00, 0x18, 0x66, 0x74, 0x79, 0x70]),
    Buffer.from([0x00, 0x00, 0x00, 0x1C, 0x66, 0x74, 0x79, 0x70]),
    Buffer.from([0x00, 0x00, 0x00, 0x20, 0x66, 0x74, 0x79, 0x70]),
  ],
};

/**
 * Проверка «магических байтов» загруженного файла.
 * Вызывается ПОСЛЕ multer в цепочке обработчиков маршрута.
 */
function validateMagicBytes(req, res, next) {
  if (!req.file) return next();

  const filePath = req.file.path;
  const mimeType = req.file.mimetype;

  try {
    const buffer = Buffer.alloc(8);
    const fd = fs.openSync(filePath, 'r');
    fs.readSync(fd, buffer, 0, 8, 0);
    fs.closeSync(fd);

    const signatures = MAGIC_BYTES[mimeType];
    if (signatures) {
      const isValid = signatures.some(sig => {
        const slice = buffer.slice(0, sig.length);
        return sig.equals(slice);
      });

      if (!isValid) {
        // Удаляем подозрительный файл
        fs.unlinkSync(filePath);
        return res.status(400).json({
          error: 'Содержимое файла не соответствует заявленному типу. Загрузка отклонена.'
        });
      }
    }
  } catch (err) {
    console.error('[ЗАГРУЗКА] Ошибка проверки магических байтов:', err.message);
    // При ошибке проверки не блокируем файл, только логируем
  }

  next();
}

module.exports = { upload, validateMagicBytes };
