/**
 * CreativeEdu — контроллер предметов.
 */
const db = require('../config/database');

exports.getAll = async (req, res, next) => {
  try {
    const result = await db.query('SELECT s.*, COUNT(l.id) as lesson_count FROM subjects s LEFT JOIN lessons l ON l.subject_id = s.id AND l.status = \'published\' WHERE s.is_active = true GROUP BY s.id ORDER BY s.sort_order');
    res.json({ subjects: result.rows });
  } catch (err) { next(err); }
};

exports.getById = async (req, res, next) => {
  try {
    const subject = await db.query('SELECT s.*, u.username as teacher_name, u.avatar_url as teacher_avatar FROM subjects s LEFT JOIN users u ON s.teacher_id = u.id WHERE s.id = $1 OR s.slug = $1', [req.params.id]);
    if (subject.rows.length === 0) return res.status(404).json({ error: 'Предмет не найден' });

    const lessons = await db.query(
      `SELECT l.*, u.username as author_name FROM lessons l LEFT JOIN users u ON l.author_id = u.id WHERE l.subject_id = $1 AND l.status = 'published' ORDER BY l.published_at DESC LIMIT 20`,
      [subject.rows[0].id]
    );
    const tests = await db.query('SELECT * FROM tests WHERE subject_id = $1 AND is_published = true', [subject.rows[0].id]);

    res.json({ subject: subject.rows[0], lessons: lessons.rows, tests: tests.rows });
  } catch (err) { next(err); }
};

module.exports = exports;
