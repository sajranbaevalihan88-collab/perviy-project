/**
 * CreativeEdu — защита от CSRF-атак.
 *
 * Используется схема double-submit cookie:
 * 1. Сервер выставляет CSRF-токен в cookie, доступную скриптам
 * 2. Клиент отправляет этот токен в заголовке X-CSRF-Token
 * 3. Сервер сверяет заголовок с cookie
 */
const crypto = require('crypto');
const config = require('../config/env');

// Генерация CSRF-токена
function generateToken() {
  return crypto.randomBytes(32).toString('hex');
}

// Выставляем CSRF-cookie и проверяем токен для изменяющих запросов
function csrfProtection(req, res, next) {
  // Пропускаем запросы к API с Bearer-токеном (без cookies)
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ') && !req.cookies.access_token) {
    return next(); // Чистый API-вызов, CSRF ему не страшен
  }

  // Безопасные методы пропускаем без проверки
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) {
    // Выдаём CSRF-cookie, если её ещё нет
    if (!req.cookies._csrf) {
      const token = generateToken();
      res.cookie('_csrf', token, {
        httpOnly: false, // должна читаться скриптами на клиенте
        secure: config.isProd,
        sameSite: 'lax',
        path: '/',
        maxAge: 24 * 60 * 60 * 1000, // 24 часа
      });
    }
    return next();
  }

  // Для POST/PUT/PATCH/DELETE проверяем совпадение токена
  const cookieToken = req.cookies._csrf;
  const headerToken = req.headers['x-csrf-token'];

  if (!cookieToken || !headerToken || cookieToken !== headerToken) {
    return res.status(403).json({ error: 'CSRF-токен не совпадает' });
  }

  next();
}

module.exports = { csrfProtection };
