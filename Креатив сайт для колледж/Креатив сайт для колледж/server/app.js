/**
 * ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
 * CreativeEdu — главная точка входа сервера
 * ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
 */
const express = require('express');
const http = require('http');
const path = require('path');
const compression = require('compression');
const morgan = require('morgan');
const cookieParser = require('cookie-parser');
const fs = require('fs');

const config = require('./config/env');
const db = require('./config/database');
const { helmetMiddleware, corsMiddleware, globalLimiter, hppMiddleware, sanitizeInput } = require('./middleware/security');
const { csrfProtection } = require('./middleware/csrf');
const { errorHandler, notFound } = require('./middleware/errorHandler');
const { scheduleCleanup } = require('./jobs/cleanup');
const WSServer = require('./websocket/wsServer');

const app = express();
const server = http.createServer(app);

// ═══════════════════════════════════════
// ЦЕПОЧКА MIDDLEWARE
// ═══════════════════════════════════════

app.use(helmetMiddleware);
app.use(corsMiddleware);
app.use(compression());
app.use(morgan(config.isDev ? 'dev' : 'combined'));
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));
app.use(cookieParser(config.security.cookieSecret));
app.use(hppMiddleware);
app.use(sanitizeInput);
app.use(csrfProtection);
app.use(globalLimiter);

// ═══════════════════════════════════════
// СТАТИЧЕСКИЕ ФАЙЛЫ
// ═══════════════════════════════════════

app.use(express.static(path.join(__dirname, '../client'), {
  maxAge: config.isProd ? '1d' : 0,
  etag: true,
}));

// Создаём папку загрузок, если её нет
const uploadsDir = path.join(__dirname, 'uploads');
if (!fs.existsSync(uploadsDir)) fs.mkdirSync(uploadsDir, { recursive: true });
app.use('/uploads', express.static(uploadsDir));

// Создаём папку логов, если её нет
const logsDir = path.join(__dirname, 'logs');
if (!fs.existsSync(logsDir)) fs.mkdirSync(logsDir, { recursive: true });

// ═══════════════════════════════════════
// API-МАРШРУТЫ
// ═══════════════════════════════════════

app.use('/api/auth', require('./routes/auth'));
app.use('/api/users', require('./routes/users'));
app.use('/api/lessons', require('./routes/lessons'));
app.use('/api/subjects', require('./routes/subjects'));
app.use('/api/whiteboards', require('./routes/whiteboards'));
app.use('/api/admin', require('./routes/admin'));
app.use('/api/files', require('./routes/files'));

// Проверка работоспособности API
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString(), uptime: process.uptime() });
});

// ═══════════════════════════════════════
// РАЗДАЧА СТРАНИЦ (ЧИСТЫЕ URL БЕЗ .HTML)
// ═══════════════════════════════════════

const pages = ['login', 'register', 'dashboard', 'lessons', 'lesson-builder', 'lesson-view', 'whiteboard', 'subjects', 'profile', 'admin'];
pages.forEach(page => {
  app.get(`/${page}`, (req, res) => {
    res.sendFile(path.join(__dirname, `../client/${page}.html`));
  });
});

app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, '../client/index.html'));
});

// ═══════════════════════════════════════
// ОБРАБОТКА ОШИБОК
// ═══════════════════════════════════════

app.use(notFound);
app.use(errorHandler);

// ═══════════════════════════════════════
// ЗАПУСК СЕРВЕРА
// ═══════════════════════════════════════

async function start() {
  // Проверяем подключение к базе данных
  const dbOk = await db.testConnection();
  if (!dbOk) {
    console.warn('[СЕРВЕР] База данных недоступна — работа в ограниченном режиме');
  }

  // Инициализируем WebSocket
  const wsServer = new WSServer(server);
  app.set('ws', wsServer);

  // Запускаем периодическую очистку сессий и старых логов
  scheduleCleanup();

  server.listen(config.server.port, () => {
    console.log(`
╔══════════════════════════════════════════════╗
║                                              ║
║     🎓 CreativeEdu Platform                  ║
║     ──────────────────────────               ║
║     Статус:  ЗАПУЩЕН                         ║
║     Порт:    ${config.server.port}                            ║
║     Режим:   ${config.env}                     ║
║     БД:      ${dbOk ? 'Подключена ✓' : 'Недоступна ✗'}                   ║
║     WS:      Активен ✓                       ║
║                                              ║
║     http://localhost:${config.server.port}                    ║
║                                              ║
╚══════════════════════════════════════════════╝
    `);
  });

  server.on('error', (err) => {
    if (err.code === 'EADDRINUSE') {
      console.log(`[СЕРВЕР] Порт ${config.server.port} занят. Освобождаю...`);
      const { exec } = require('child_process');
      const killCmd = process.platform === 'win32'
        ? `for /f "tokens=5" %a in ('netstat -aon ^| findstr :${config.server.port} ^| findstr LISTENING') do taskkill /F /PID %a`
        : `lsof -ti:${config.server.port} | xargs kill -9`;
      exec(killCmd, { shell: process.platform === 'win32' ? 'cmd.exe' : '/bin/sh' }, (error) => {
        if (error) console.log('[СЕРВЕР] Не удалось освободить порт автоматически. Выполните: npm run kill-port');
        setTimeout(() => {
          console.log('[СЕРВЕР] Повторная попытка запуска...');
          server.listen(config.server.port);
        }, 2000);
      });
    } else {
      console.error('[СЕРВЕР] Ошибка:', err);
      process.exit(1);
    }
  });
}

start().catch(err => {
  console.error('[СЕРВЕР] Критическая ошибка:', err);
  process.exit(1);
});

// Корректное завершение работы
process.on('SIGTERM', async () => {
  console.log('[СЕРВЕР] Завершение работы...');
  await db.close();
  server.close();
  process.exit(0);
});

process.on('SIGINT', async () => {
  console.log('\n[СЕРВЕР] Завершение работы...');
  await db.close();
  server.close();
  process.exit(0);
});

module.exports = app;

