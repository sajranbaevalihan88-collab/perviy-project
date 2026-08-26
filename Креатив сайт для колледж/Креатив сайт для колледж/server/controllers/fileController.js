/**
 * CreativeEdu — контроллер конвертации файлов
 * Принимает PPTX и DOCX и запускает конвертацию через Python
 */
const { exec } = require('child_process');
const path = require('path');
const fs = require('fs');
const { v4: uuidv4 } = require('uuid');
const { upload } = require('../middleware/upload');

const CONVERTED_DIR = path.join(__dirname, '../../server/uploads/converted');
const SCRIPT_PATH = path.join(__dirname, '../scripts/convert.py');

// Создаём папку для сконвертированных файлов, если её нет
if (!fs.existsSync(CONVERTED_DIR)) {
  fs.mkdirSync(CONVERTED_DIR, { recursive: true });
}

/**
 * Конвертация загруженного файла (PPTX/DOCX) через Python
 */
async function convertFile(req, res) {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'No file uploaded' });
    }

    const ext = path.extname(req.file.originalname).toLowerCase();
    const allowedTypes = ['.pptx', '.docx', '.pdf'];

    if (!allowedTypes.includes(ext)) {
      fs.unlinkSync(req.file.path);
      return res.status(400).json({ error: `Unsupported file type: ${ext}. Allowed: ${allowedTypes.join(', ')}` });
    }

    const fileType = ext.replace('.', '');
    const jobId = uuidv4();
    const outputDir = path.join(CONVERTED_DIR, jobId);
    
    fs.mkdirSync(outputDir, { recursive: true });

    if (fileType === 'pdf') {
      // PDF просто копируем в папку результатов и отдаём ссылку
      const destPath = path.join(outputDir, 'document.pdf');
      fs.copyFileSync(req.file.path, destPath);
      fs.unlinkSync(req.file.path);
      return res.json({
        type: 'pdf',
        url: `/uploads/converted/${jobId}/document.pdf`,
        filename: req.file.originalname,
      });
    }

    if (fileType === 'docx') {
      try {
        if (req.file.size === 0) {
           throw new Error("Файл пуст. Если вы создали его через 'Новый документ', откройте его в Word, добавьте текст и сохраните.");
        }
        const mammoth = require('mammoth');
        const result = await mammoth.extractRawText({ path: req.file.path });
        const text = result.value;
        try { fs.unlinkSync(req.file.path); } catch {}
        return res.json({
          type: 'docx',
          html: text, // отдаём в поле html — так ждёт фронтенд
          jobId: jobId,
          filename: req.file.originalname
        });
      } catch (err) {
        try { fs.unlinkSync(req.file.path); } catch {}
        return res.status(500).json({ error: `Ошибка конвертации Word документа: ${err.message}`, details: err.message });
      }
    }

    // Запускаем Python-конвертер для PPTX
    const pythonCmd = process.platform === 'win32' ? 'python' : 'python3';
    const cmd = `${pythonCmd} "${SCRIPT_PATH}" ${fileType} "${req.file.path}" "${outputDir}"`;

    exec(cmd, { timeout: 60000, maxBuffer: 10 * 1024 * 1024 }, (error, stdout, stderr) => {
      // Удаляем временный файл после обработки
      try { fs.unlinkSync(req.file.path); } catch {}

      if (error) {
        console.error('[КОНВЕРТАЦИЯ] Ошибка Python:', stderr || error.message);
        const errMsg = stderr || error.message || '';
        if (errMsg.includes('Python was not found') || errMsg.includes('not recognized') || errMsg.includes('ENOENT')) {
          return res.status(500).json({ error: 'Системная ошибка: Python не установлен на сервере.' });
        }
        if (errMsg.includes('No module named')) {
          return res.status(500).json({ error: `Ошибка Python: отсутствуют библиотеки. Выполните: pip install python-pptx Pillow` });
        }
        return res.status(500).json({ error: `Ошибка конвертации PPTX: ${errMsg}` });
      }

      try {
        const result = JSON.parse(stdout);
        
        if (result.error) {
          return res.status(500).json({ error: result.error });
        }

        // Добавляем ссылки на слайды
        if (result.type === 'pptx' && result.slides) {
          result.slides = result.slides.map(s => ({
            ...s,
            url: `/uploads/converted/${jobId}/${s.filename}`,
          }));
        }

        result.jobId = jobId;
        result.filename = req.file.originalname;
        res.json(result);

      } catch (parseErr) {
        console.error('[КОНВЕРТАЦИЯ] Не удалось разобрать вывод:', stdout);
        res.status(500).json({ error: 'Failed to parse conversion result' });
      }
    });
  } catch (err) {
    console.error('[КОНВЕРТАЦИЯ] Ошибка:', err);
    res.status(500).json({ error: err.message });
  }
}

module.exports = { convertFile };
