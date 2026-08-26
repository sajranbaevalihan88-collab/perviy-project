/**
 * CreativeEdu — контроллер админ-панели.
 */
const db = require('../config/database');

exports.getDashboard = async (req, res, next) => {
  try {
    const [users, lessons, activeUsers, recentLogs] = await Promise.all([
      db.query(`SELECT COUNT(*) as total, SUM(CASE WHEN created_at > datetime('now', '-7 days') THEN 1 ELSE 0 END) as new_week FROM users`),
      db.query(`SELECT COUNT(*) as total, SUM(CASE WHEN status = 'published' THEN 1 ELSE 0 END) as published FROM lessons`),
      db.query(`SELECT COUNT(*) FROM sessions WHERE is_revoked = 0 AND expires_at > datetime('now')`),
      db.query('SELECT * FROM activity_logs ORDER BY created_at DESC LIMIT 20'),
    ]);
    res.json({
      stats: { totalUsers: users.rows[0].total, newUsersWeek: users.rows[0].new_week, totalLessons: lessons.rows[0].total, publishedLessons: lessons.rows[0].published, activeSessions: activeUsers.rows[0].count },
      recentActivity: recentLogs.rows,
    });
  } catch (err) { next(err); }
};

exports.getUsers = async (req, res, next) => {
  try {
    const { page = 1, limit = 20, search, role } = req.query;
    const offset = (parseInt(page) - 1) * parseInt(limit);
    let where = ['1=1'], params = [], idx = 1;
    if (search) { where.push(`(u.username LIKE $${idx} OR u.email LIKE $${idx})`); params.push(`%${search}%`); idx++; }
    if (role) { where.push(`r.name = $${idx}`); params.push(role); idx++; }
    const result = await db.query(
      `SELECT u.id, u.email, u.username, u.first_name, u.last_name, u.is_active, u.is_verified, u.last_login, u.created_at, r.name as role
       FROM users u JOIN roles r ON u.role_id = r.id WHERE ${where.join(' AND ')} ORDER BY u.created_at DESC LIMIT $${idx} OFFSET $${idx+1}`,
      [...params, parseInt(limit), offset]
    );
    const count = await db.query(`SELECT COUNT(*) FROM users u JOIN roles r ON u.role_id = r.id WHERE ${where.join(' AND ')}`, params);
    res.json({ users: result.rows, total: parseInt(count.rows[0].count) });
  } catch (err) { next(err); }
};

exports.updateUser = async (req, res, next) => {
  try {
    const { role, isActive } = req.body;
    if (role) {
      const roleResult = await db.query('SELECT id FROM roles WHERE name = $1', [role]);
      if (roleResult.rows.length > 0) await db.query('UPDATE users SET role_id = $1 WHERE id = $2', [roleResult.rows[0].id, req.params.id]);
    }
    if (typeof isActive === 'boolean') await db.query('UPDATE users SET is_active = $1 WHERE id = $2', [isActive, req.params.id]);
    await db.query('INSERT INTO admin_logs (admin_id, action, target_type, target_id, details, ip_address) VALUES ($1, $2, $3, $4, $5, $6)',
      [req.user.id, 'update_user', 'user', req.params.id, JSON.stringify(req.body), req.ip]);
    res.json({ message: 'Пользователь обновлён' });
  } catch (err) { next(err); }
};

exports.getSecurityLogs = async (req, res, next) => {
  try {
    const result = await db.query('SELECT * FROM security_logs ORDER BY created_at DESC LIMIT 100');
    res.json({ logs: result.rows });
  } catch (err) { next(err); }
};

exports.getAnalytics = async (req, res, next) => {
  try {
    const [daily, subjects, topLessons] = await Promise.all([
      db.query(`SELECT DATE(created_at) as date, COUNT(*) as count FROM activity_logs WHERE created_at > datetime('now', '-30 days') GROUP BY DATE(created_at) ORDER BY date`),
      db.query('SELECT s.name, COUNT(l.id) as count FROM subjects s LEFT JOIN lessons l ON l.subject_id = s.id GROUP BY s.id ORDER BY count DESC'),
      db.query(`SELECT l.title, l.views_count, l.likes_count, u.username as author FROM lessons l JOIN users u ON l.author_id = u.id WHERE l.status = 'published' ORDER BY l.views_count DESC LIMIT 10`),
    ]);
    res.json({ dailyActivity: daily.rows, subjectStats: subjects.rows, topLessons: topLessons.rows });
  } catch (err) { next(err); }
};
