/**
 * CreativeEdu — контроллер пользователей.
 */
const db = require('../config/database');
const bcrypt = require('bcryptjs');

exports.getProfile = async (req, res, next) => {
  try {
    const result = await db.query(
      `SELECT u.id, u.email, u.username, u.first_name, u.last_name, u.avatar_url, u.bio, u.settings, u.created_at, r.name as role,
       (SELECT COUNT(*) FROM lessons WHERE author_id = u.id AND status = 'published') as lessons_count,
       (SELECT COUNT(*) FROM lesson_likes WHERE user_id = u.id) as likes_given
       FROM users u JOIN roles r ON u.role_id = r.id WHERE u.id = $1`, [req.user.id]
    );
    res.json({ user: result.rows[0] });
  } catch (err) { next(err); }
};

exports.getPublicProfile = async (req, res, next) => {
  try {
    const { id } = req.params;
    const result = await db.query(
      `SELECT u.id, u.username, u.first_name, u.last_name, u.avatar_url, u.bio, r.name as role,
       (SELECT COUNT(*) FROM lessons WHERE author_id = u.id AND status = 'published') as lessons_count,
       (SELECT COUNT(*) FROM lesson_likes ll JOIN lessons l ON ll.lesson_id = l.id WHERE l.author_id = u.id) as likes_received
       FROM users u JOIN roles r ON u.role_id = r.id WHERE u.id = $1`, [id]
    );
    if (result.rows.length === 0) return res.status(404).json({ error: 'Пользователь не найден' });
    res.json({ user: result.rows[0] });
  } catch (err) { next(err); }
};

exports.updateProfile = async (req, res, next) => {
  try {
    const { firstName, lastName, bio } = req.body;
    await db.query(`UPDATE users SET first_name = COALESCE($1, first_name), last_name = COALESCE($2, last_name), bio = COALESCE($3, bio), updated_at = datetime('now') WHERE id = $4`,
      [firstName, lastName, bio, req.user.id]);
    res.json({ message: 'Профиль обновлён' });
  } catch (err) { next(err); }
};

exports.updateAvatar = async (req, res, next) => {
  try {
    if (!req.file) return res.status(400).json({ error: 'Файл не выбран' });
    const avatarUrl = `/uploads/${req.file.filename}`;
    await db.query('UPDATE users SET avatar_url = $1 WHERE id = $2', [avatarUrl, req.user.id]);
    res.json({ avatarUrl });
  } catch (err) { next(err); }
};

exports.changePassword = async (req, res, next) => {
  try {
    const { currentPassword, newPassword } = req.body;
    if (!currentPassword || !newPassword || newPassword.length < 8) return res.status(400).json({ error: 'Укажите корректные пароли (новый — минимум 8 символов)' });
    const user = await db.query('SELECT password_hash FROM users WHERE id = $1', [req.user.id]);
    const valid = await bcrypt.compare(currentPassword, user.rows[0].password_hash);
    if (!valid) return res.status(400).json({ error: 'Текущий пароль указан неверно' });
    const hash = await bcrypt.hash(newPassword, 12);
    await db.query('UPDATE users SET password_hash = $1 WHERE id = $2', [hash, req.user.id]);
    res.json({ message: 'Пароль изменён' });
  } catch (err) { next(err); }
};

exports.getSessions = async (req, res, next) => {
  try {
    const result = await db.query(`SELECT id, user_agent, ip_address, created_at, expires_at FROM sessions WHERE user_id = $1 AND is_revoked = 0 AND expires_at > datetime('now') ORDER BY created_at DESC`, [req.user.id]);
    res.json({ sessions: result.rows });
  } catch (err) { next(err); }
};

exports.revokeSession = async (req, res, next) => {
  try {
    await db.query('UPDATE sessions SET is_revoked = true WHERE id = $1 AND user_id = $2', [req.params.id, req.user.id]);
    res.json({ message: 'Сессия завершена' });
  } catch (err) { next(err); }
};
