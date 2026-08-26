/**
 * CreativeEdu — контроллер уроков.
 */
const db = require('../config/database');
const sanitizeHtml = require('sanitize-html');

exports.getAll = async (req, res, next) => {
  try {
    const { page = 1, limit = 12, search, subject, category, difficulty, sort = 'newest' } = req.query;
    const offset = (parseInt(page) - 1) * parseInt(limit);
    let where = ["l.status = 'published'"];
    let params = [];
    let paramIdx = 1;

    if (search) { where.push(`(l.title LIKE $${paramIdx} OR l.description LIKE $${paramIdx})`); params.push(`%${search}%`); paramIdx++; }
    if (subject) { where.push(`l.subject_id = $${paramIdx}`); params.push(parseInt(subject)); paramIdx++; }
    if (category) { where.push(`l.category_id = $${paramIdx}`); params.push(parseInt(category)); paramIdx++; }
    if (difficulty) { where.push(`l.difficulty = $${paramIdx}`); params.push(difficulty); paramIdx++; }

    const sortMap = { newest: 'l.published_at DESC', popular: 'l.views_count DESC', liked: 'l.likes_count DESC', oldest: 'l.published_at ASC' };
    const orderBy = sortMap[sort] || sortMap.newest;

    const countResult = await db.query(`SELECT COUNT(*) as count FROM lessons l WHERE ${where.join(' AND ')}`, params);
    const total = parseInt(countResult.rows[0].count) || 0;

    const result = await db.query(
      `SELECT l.*, u.username as author_name, u.avatar_url as author_avatar, s.name as subject_name, s.color as subject_color
       FROM lessons l
       LEFT JOIN users u ON l.author_id = u.id
       LEFT JOIN subjects s ON l.subject_id = s.id
       WHERE ${where.join(' AND ')}
       ORDER BY ${orderBy}
       LIMIT $${paramIdx} OFFSET $${paramIdx + 1}`,
      [...params, parseInt(limit), offset]
    );

    res.json({ lessons: result.rows, total, page: parseInt(page), totalPages: Math.ceil(total / parseInt(limit)) });
  } catch (err) { next(err); }
};

exports.getById = async (req, res, next) => {
  try {
    const result = await db.query(
      `SELECT l.*, u.username as author_name, u.avatar_url as author_avatar, u.bio as author_bio, s.name as subject_name
       FROM lessons l LEFT JOIN users u ON l.author_id = u.id LEFT JOIN subjects s ON l.subject_id = s.id WHERE l.id = $1`, [req.params.id]);
    if (result.rows.length === 0) return res.status(404).json({ error: 'Урок не найден' });

    await db.query('UPDATE lessons SET views_count = views_count + 1 WHERE id = $1', [req.params.id]);

    const blocks = await db.query('SELECT * FROM lesson_blocks WHERE lesson_id = $1 ORDER BY sort_order', [req.params.id]);
    const comments = await db.query(
      `SELECT c.*, u.username, u.avatar_url FROM lesson_comments c JOIN users u ON c.user_id = u.id WHERE c.lesson_id = $1 ORDER BY c.created_at DESC LIMIT 50`, [req.params.id]);

    res.json({ lesson: result.rows[0], blocks: blocks.rows, comments: comments.rows });
  } catch (err) { next(err); }
};

exports.create = async (req, res, next) => {
  try {
    const { title, description, subjectId, categoryId, difficulty, blocks, tags, status } = req.body;
    if (!title) return res.status(400).json({ error: 'Введите название урока' });

    const result = await db.transaction(async (client) => {
      const lesson = await client.query(
        `INSERT INTO lessons (title, description, author_id, subject_id, category_id, difficulty, tags, status, published_at) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, CASE WHEN $8 = 'published' THEN datetime('now') ELSE NULL END) RETURNING *`,
        [sanitizeHtml(title), sanitizeHtml(description || ''), req.user.id, subjectId || null, categoryId || null, difficulty || 'beginner', JSON.stringify(tags || []), status || 'draft']
      );
      if (blocks && blocks.length > 0) {
        for (let i = 0; i < blocks.length; i++) {
          await client.query('INSERT INTO lesson_blocks (lesson_id, type, content, sort_order) VALUES ($1, $2, $3, $4)',
            [lesson.rows[0].id, blocks[i].type, JSON.stringify(blocks[i].content), i]);
        }
      }
      return lesson.rows[0];
    });

    res.status(201).json({ lesson: result });
  } catch (err) { next(err); }
};

exports.update = async (req, res, next) => {
  try {
    const { id } = req.params;
    const lesson = await db.query('SELECT * FROM lessons WHERE id = $1', [id]);
    if (lesson.rows.length === 0) return res.status(404).json({ error: 'Урок не найден' });
    if (lesson.rows[0].author_id !== req.user.id && !['admin', 'superadmin'].includes(req.user.role)) {
      return res.status(403).json({ error: 'Нет прав на редактирование этого урока' });
    }

    const { title, description, subjectId, categoryId, difficulty, blocks, tags, status } = req.body;
    
    await db.transaction(async (client) => {
      await client.query(
        `UPDATE lessons SET title = COALESCE($1, title), description = COALESCE($2, description), subject_id = COALESCE($3, subject_id), 
         category_id = COALESCE($4, category_id), difficulty = COALESCE($5, difficulty), tags = COALESCE($6, tags),
         status = COALESCE($7, status), updated_at = datetime('now'), published_at = CASE WHEN $7 = 'published' AND published_at IS NULL THEN datetime('now') ELSE published_at END WHERE id = $8`,
        [title, description, subjectId, categoryId, difficulty, tags, status, id]
      );
      if (blocks) {
        await client.query('DELETE FROM lesson_blocks WHERE lesson_id = $1', [id]);
        for (let i = 0; i < blocks.length; i++) {
          await client.query('INSERT INTO lesson_blocks (lesson_id, type, content, sort_order) VALUES ($1, $2, $3, $4)', [id, blocks[i].type, JSON.stringify(blocks[i].content), i]);
        }
      }
    });

    const updated = await db.query('SELECT * FROM lessons WHERE id = $1', [id]);
    res.json({ lesson: updated.rows[0] });
  } catch (err) { next(err); }
};

exports.delete = async (req, res, next) => {
  try {
    const lesson = await db.query('SELECT author_id FROM lessons WHERE id = $1', [req.params.id]);
    if (lesson.rows.length === 0) return res.status(404).json({ error: 'Урок не найден' });
    if (lesson.rows[0].author_id !== req.user.id && !['admin', 'superadmin'].includes(req.user.role)) {
      return res.status(403).json({ error: 'Недостаточно прав' });
    }
    await db.query('DELETE FROM lessons WHERE id = $1', [req.params.id]);
    res.json({ message: 'Урок удалён' });
  } catch (err) { next(err); }
};

exports.like = async (req, res, next) => {
  try {
    const existing = await db.query('SELECT * FROM lesson_likes WHERE user_id = $1 AND lesson_id = $2', [req.user.id, req.params.id]);
    if (existing.rows.length > 0) {
      await db.query('DELETE FROM lesson_likes WHERE user_id = $1 AND lesson_id = $2', [req.user.id, req.params.id]);
      await db.query('UPDATE lessons SET likes_count = MAX(likes_count - 1, 0) WHERE id = $1', [req.params.id]);
      res.json({ liked: false });
    } else {
      await db.query('INSERT INTO lesson_likes (user_id, lesson_id) VALUES ($1, $2)', [req.user.id, req.params.id]);
      await db.query('UPDATE lessons SET likes_count = likes_count + 1 WHERE id = $1', [req.params.id]);
      res.json({ liked: true });
    }
  } catch (err) { next(err); }
};

exports.comment = async (req, res, next) => {
  try {
    const { content, parentId } = req.body;
    if (!content) return res.status(400).json({ error: 'Введите текст комментария' });
    const result = await db.query(
      'INSERT INTO lesson_comments (lesson_id, user_id, parent_id, content) VALUES ($1, $2, $3, $4) RETURNING *',
      [req.params.id, req.user.id, parentId || null, sanitizeHtml(content)]
    );
    await db.query('UPDATE lessons SET comments_count = comments_count + 1 WHERE id = $1', [req.params.id]);
    res.status(201).json({ comment: result.rows[0] });
  } catch (err) { next(err); }
};

exports.bookmark = async (req, res, next) => {
  try {
    const existing = await db.query('SELECT * FROM favorites WHERE user_id = $1 AND lesson_id = $2', [req.user.id, req.params.id]);
    if (existing.rows.length > 0) {
      await db.query('DELETE FROM favorites WHERE user_id = $1 AND lesson_id = $2', [req.user.id, req.params.id]);
      res.json({ bookmarked: false });
    } else {
      await db.query('INSERT INTO favorites (user_id, lesson_id) VALUES ($1, $2)', [req.user.id, req.params.id]);
      res.json({ bookmarked: true });
    }
  } catch (err) { next(err); }
};

exports.getTrending = async (req, res, next) => {
  try {
    const result = await db.query(
      `SELECT l.*, u.username as author_name, u.avatar_url as author_avatar, s.name as subject_name, s.color as subject_color
       FROM lessons l LEFT JOIN users u ON l.author_id = u.id LEFT JOIN subjects s ON l.subject_id = s.id
       WHERE l.status = 'published' AND l.published_at > datetime('now', '-30 days')
       ORDER BY (l.views_count * 0.3 + l.likes_count * 0.5 + l.comments_count * 0.2) DESC LIMIT 10`
    );
    res.json({ lessons: result.rows });
  } catch (err) { next(err); }
};

exports.getUserLessons = async (req, res, next) => {
  try {
    const result = await db.query(
      'SELECT * FROM lessons WHERE author_id = $1 ORDER BY updated_at DESC', [req.user.id]
    );
    res.json({ lessons: result.rows });
  } catch (err) { next(err); }
};

exports.getBookmarks = async (req, res, next) => {
  try {
    const result = await db.query(
      `SELECT l.*, u.username as author_name, u.avatar_url as author_avatar, s.name as subject_name, s.color as subject_color
       FROM favorites f
       JOIN lessons l ON f.lesson_id = l.id
       LEFT JOIN users u ON l.author_id = u.id
       LEFT JOIN subjects s ON l.subject_id = s.id
       WHERE f.user_id = $1 ORDER BY f.created_at DESC`, [req.user.id]
    );
    res.json({ lessons: result.rows });
  } catch (err) { next(err); }
};
