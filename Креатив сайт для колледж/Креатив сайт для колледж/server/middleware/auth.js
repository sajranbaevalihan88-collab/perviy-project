/**
 * CreativeEdu — JWT-аутентификация
 */
const jwt = require('jsonwebtoken');
const config = require('../config/env');
const db = require('../config/database');

// Проверка JWT-токена из заголовка Authorization или cookie
async function authenticate(req, res, next) {
  try {
    let token = null;
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      token = authHeader.substring(7);
    } else if (req.cookies && req.cookies.access_token) {
      token = req.cookies.access_token;
    }

    if (!token) {
      return res.status(401).json({ error: 'Требуется авторизация' });
    }

    const decoded = jwt.verify(token, config.jwt.secret);

    const result = await db.query(
      'SELECT u.id, u.email, u.username, u.first_name, u.last_name, u.avatar_url, u.is_active, r.name as role FROM users u JOIN roles r ON u.role_id = r.id WHERE u.id = $1',
      [decoded.userId]
    );

    if (result.rows.length === 0 || !result.rows[0].is_active) {
      return res.status(401).json({ error: 'Пользователь не найден или отключён' });
    }

    req.user = result.rows[0];
    next();
  } catch (err) {
    if (err.name === 'TokenExpiredError') {
      return res.status(401).json({ error: 'Срок действия токена истёк', code: 'TOKEN_EXPIRED' });
    }
    return res.status(401).json({ error: 'Недействительный токен' });
  }
}

// Необязательная авторизация — не возвращает ошибку при отсутствии токена
async function optionalAuth(req, res, next) {
  try {
    let token = null;
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      token = authHeader.substring(7);
    } else if (req.cookies && req.cookies.access_token) {
      token = req.cookies.access_token;
    }
    if (token) {
      const decoded = jwt.verify(token, config.jwt.secret);
      const result = await db.query(
        'SELECT u.id, u.email, u.username, u.first_name, u.last_name, u.avatar_url, r.name as role FROM users u JOIN roles r ON u.role_id = r.id WHERE u.id = $1 AND u.is_active = true',
        [decoded.userId]
      );
      if (result.rows.length > 0) req.user = result.rows[0];
    }
  } catch (e) { /* игнорируем */ }
  next();
}

module.exports = { authenticate, optionalAuth };
