/**
 * CreativeEdu — контроллер авторизации.
 * Регистрация, вход, выход, обновление токенов, восстановление пароля.
 */
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { v4: uuidv4 } = require('uuid');
const db = require('../config/database');
const config = require('../config/env');

// Генерация пары JWT-токенов
function generateTokens(userId, role) {
  const accessToken = jwt.sign({ userId, role }, config.jwt.secret, { expiresIn: config.jwt.expiresIn });
  const refreshToken = jwt.sign({ userId, type: 'refresh' }, config.jwt.refreshSecret, { expiresIn: config.jwt.refreshExpiresIn });
  return { accessToken, refreshToken };
}

// Запись токенов в httpOnly-cookie
function setAuthCookies(res, accessToken, refreshToken) {
  const cookieOpts = { httpOnly: true, secure: config.isProd, sameSite: 'lax', path: '/' };
  res.cookie('access_token', accessToken, { ...cookieOpts, maxAge: 15 * 60 * 1000 });
  res.cookie('refresh_token', refreshToken, { ...cookieOpts, maxAge: 7 * 24 * 60 * 60 * 1000 });
}

exports.register = async (req, res, next) => {
  try {
    const { email, username, password, firstName, lastName } = req.body;
    if (!email || !username || !password) {
      return res.status(400).json({ error: 'Укажите email, имя пользователя и пароль' });
    }
    if (password.length < 8) {
      return res.status(400).json({ error: 'Пароль должен содержать минимум 8 символов' });
    }

    const existing = await db.query('SELECT id FROM users WHERE email = $1 OR username = $2', [email.toLowerCase(), username.toLowerCase()]);
    if (existing.rows.length > 0) {
      return res.status(409).json({ error: 'Такой email или имя пользователя уже заняты' });
    }

    const passwordHash = await bcrypt.hash(password, 12);
    const verificationToken = uuidv4();

    const result = await db.query(
      `INSERT INTO users (email, username, password_hash, first_name, last_name, verification_token, role_id) 
       VALUES ($1, $2, $3, $4, $5, $6, 1) RETURNING id, email, username, first_name, last_name`,
      [email.toLowerCase(), username.toLowerCase(), passwordHash, firstName || '', lastName || '', verificationToken]
    );

    const user = result.rows[0];
    const tokens = generateTokens(user.id, 'student');

    await db.query(
      'INSERT INTO sessions (user_id, refresh_token, user_agent, ip_address, expires_at) VALUES ($1, $2, $3, $4, datetime(\'now\', \'+7 days\'))',
      [user.id, tokens.refreshToken, req.headers['user-agent'], req.ip]
    );

    await db.query('INSERT INTO activity_logs (user_id, action, ip_address, user_agent) VALUES ($1, $2, $3, $4)',
      [user.id, 'register', req.ip, req.headers['user-agent']]);

    setAuthCookies(res, tokens.accessToken, tokens.refreshToken);

    res.status(201).json({
      message: 'Регистрация прошла успешно',
      user: { id: user.id, email: user.email, username: user.username, firstName: user.first_name, lastName: user.last_name, role: 'student' },
      accessToken: tokens.accessToken,
    });
  } catch (err) { next(err); }
};

exports.login = async (req, res, next) => {
  try {
    const { email, password, rememberMe } = req.body;
    if (!email || !password) {
      return res.status(400).json({ error: 'Укажите email и пароль' });
    }

    const result = await db.query(
      'SELECT u.*, r.name as role FROM users u JOIN roles r ON u.role_id = r.id WHERE u.email = $1',
      [email.toLowerCase()]
    );

    if (result.rows.length === 0) {
      await db.query('INSERT INTO security_logs (event_type, severity, details, ip_address) VALUES ($1, $2, $3, $4)',
        ['login_failed', 'warning', JSON.stringify({ email }), req.ip]);
      return res.status(401).json({ error: 'Неверный email или пароль' });
    }

    const user = result.rows[0];

    if (user.locked_until && new Date(user.locked_until) > new Date()) {
      return res.status(423).json({ error: 'Аккаунт временно заблокирован. Попробуйте позже' });
    }

    if (!user.is_active) {
      return res.status(403).json({ error: 'Аккаунт отключён' });
    }

    const validPassword = await bcrypt.compare(password, user.password_hash);
    if (!validPassword) {
      const attempts = user.login_attempts + 1;
      if (attempts >= 5) {
        // После 5 неудачных попыток блокируем аккаунт на 30 минут
        await db.query(
          `UPDATE users SET login_attempts = $1, locked_until = datetime('now', '+30 minutes') WHERE id = $2`,
          [attempts, user.id]
        );
      } else {
        await db.query(
          `UPDATE users SET login_attempts = $1 WHERE id = $2`,
          [attempts, user.id]
        );
      }
      return res.status(401).json({ error: 'Неверный email или пароль' });
    }

    await db.query('UPDATE users SET login_attempts = 0, locked_until = NULL, last_login = datetime(\'now\') WHERE id = $1', [user.id]);

    const tokens = generateTokens(user.id, user.role);
    const expiresModifier = rememberMe ? '+30 days' : '+7 days';

    await db.query(
      'INSERT INTO sessions (user_id, refresh_token, user_agent, ip_address, expires_at) VALUES ($1, $2, $3, $4, datetime(\'now\', $5))',
      [user.id, tokens.refreshToken, req.headers['user-agent'], req.ip, expiresModifier]
    );

    await db.query('INSERT INTO activity_logs (user_id, action, ip_address) VALUES ($1, $2, $3)', [user.id, 'login', req.ip]);

    setAuthCookies(res, tokens.accessToken, tokens.refreshToken);

    res.json({
      message: 'Вход выполнен',
      user: { id: user.id, email: user.email, username: user.username, firstName: user.first_name, lastName: user.last_name, avatarUrl: user.avatar_url, role: user.role },
      accessToken: tokens.accessToken,
    });
  } catch (err) { next(err); }
};

exports.logout = async (req, res, next) => {
  try {
    const refreshToken = req.cookies.refresh_token;
    if (refreshToken) {
      await db.query('UPDATE sessions SET is_revoked = true WHERE refresh_token = $1', [refreshToken]);
    }
    res.clearCookie('access_token');
    res.clearCookie('refresh_token');
    res.json({ message: 'Выход выполнен' });
  } catch (err) { next(err); }
};

exports.refresh = async (req, res, next) => {
  try {
    const refreshToken = req.cookies.refresh_token || req.body.refreshToken;
    if (!refreshToken) return res.status(401).json({ error: 'Требуется refresh-токен' });

    const decoded = jwt.verify(refreshToken, config.jwt.refreshSecret);
    const session = await db.query('SELECT * FROM sessions WHERE refresh_token = $1 AND is_revoked = 0 AND expires_at > datetime(\'now\')', [refreshToken]);

    if (session.rows.length === 0) return res.status(401).json({ error: 'Сессия недействительна' });

    const userResult = await db.query('SELECT u.id, r.name as role FROM users u JOIN roles r ON u.role_id = r.id WHERE u.id = $1 AND u.is_active = true', [decoded.userId]);
    if (userResult.rows.length === 0) return res.status(401).json({ error: 'Пользователь не найден' });

    const user = userResult.rows[0];
    const tokens = generateTokens(user.id, user.role);

    // Ротация refresh-токена: старый отзываем, новый создаём
    await db.query('UPDATE sessions SET is_revoked = true WHERE refresh_token = $1', [refreshToken]);
    await db.query('INSERT INTO sessions (user_id, refresh_token, user_agent, ip_address, expires_at) VALUES ($1, $2, $3, $4, datetime(\'now\', \'+7 days\'))',
      [user.id, tokens.refreshToken, req.headers['user-agent'], req.ip]);

    setAuthCookies(res, tokens.accessToken, tokens.refreshToken);
    res.json({ accessToken: tokens.accessToken });
  } catch (err) {
    if (err.name === 'TokenExpiredError') return res.status(401).json({ error: 'Срок действия refresh-токена истёк' });
    next(err);
  }
};

exports.getMe = async (req, res) => {
  res.json({ user: req.user });
};

exports.forgotPassword = async (req, res, next) => {
  try {
    const { email } = req.body;
    const result = await db.query('SELECT id FROM users WHERE email = $1', [email?.toLowerCase()]);
    // Всегда отвечаем успехом, чтобы нельзя было перебирать email
    if (result.rows.length > 0) {
      const resetToken = uuidv4();
      await db.query('UPDATE users SET reset_token = $1, reset_token_expires = datetime(\'now\', \'+1 hour\') WHERE id = $2', [resetToken, result.rows[0].id]);
      console.log(`[АВТОРИЗАЦИЯ] Токен восстановления для ${email}: ${resetToken}`);
    }
    res.json({ message: 'Если аккаунт существует, ссылка для восстановления отправлена' });
  } catch (err) { next(err); }
};

exports.resetPassword = async (req, res, next) => {
  try {
    const { token, password } = req.body;
    if (!token || !password || password.length < 8) {
      return res.status(400).json({ error: 'Нужны действующий токен и пароль от 8 символов' });
    }
    const result = await db.query('SELECT id FROM users WHERE reset_token = $1 AND reset_token_expires > datetime(\'now\')', [token]);
    if (result.rows.length === 0) return res.status(400).json({ error: 'Токен недействителен или истёк' });

    const passwordHash = await bcrypt.hash(password, 12);
    await db.query('UPDATE users SET password_hash = $1, reset_token = NULL, reset_token_expires = NULL WHERE id = $2', [passwordHash, result.rows[0].id]);

    // Отзываем все активные сессии пользователя
    await db.query('UPDATE sessions SET is_revoked = true WHERE user_id = $1', [result.rows[0].id]);

    res.json({ message: 'Пароль успешно изменён' });
  } catch (err) { next(err); }
};
