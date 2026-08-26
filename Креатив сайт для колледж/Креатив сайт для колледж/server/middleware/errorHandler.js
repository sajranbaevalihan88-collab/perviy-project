/**
 * CreativeEdu — глобальный обработчик ошибок
 */
const config = require('../config/env');

function errorHandler(err, req, res, _next) {
  const status = err.status || err.statusCode || 500;
  const message = status === 500 && config.isProd ? 'Внутренняя ошибка сервера' : err.message || 'Что-то пошло не так';

  console.error(`[ОШИБКА] ${req.method} ${req.path}:`, err.message);
  if (config.isDev) console.error(err.stack);

  res.status(status).json({
    error: message,
    ...(config.isDev && { stack: err.stack }),
  });
}

function notFound(req, res) {
  // Для браузера отдаём HTML-страницу 404, для API — JSON
  if (req.accepts('html') && !req.path.startsWith('/api/')) {
    const path = require('path');
    return res.status(404).sendFile(path.join(__dirname, '../../client/404.html'));
  }
  res.status(404).json({ error: `Маршрут ${req.method} ${req.path} не найден` });
}

module.exports = { errorHandler, notFound };
