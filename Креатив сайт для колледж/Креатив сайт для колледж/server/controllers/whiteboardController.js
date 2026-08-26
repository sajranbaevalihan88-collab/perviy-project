/**
 * CreativeEdu — контроллер интерактивных досок.
 */
const db = require('../config/database');

exports.getAll = async (req, res, next) => {
  try {
    const result = await db.query('SELECT id, title, thumbnail_url, is_public, created_at, updated_at FROM whiteboards WHERE owner_id = $1 ORDER BY updated_at DESC', [req.user.id]);
    res.json({ whiteboards: result.rows });
  } catch (err) { next(err); }
};

exports.getById = async (req, res, next) => {
  try {
    const result = await db.query('SELECT * FROM whiteboards WHERE id = $1 AND (owner_id = $2 OR is_public = true)', [req.params.id, req.user.id]);
    if (result.rows.length === 0) return res.status(404).json({ error: 'Доска не найдена' });
    res.json({ whiteboard: result.rows[0] });
  } catch (err) { next(err); }
};

exports.create = async (req, res, next) => {
  try {
    const { title } = req.body;
    const result = await db.query('INSERT INTO whiteboards (title, owner_id) VALUES ($1, $2) RETURNING *', [title || 'Новая доска', req.user.id]);
    res.status(201).json({ whiteboard: result.rows[0] });
  } catch (err) { next(err); }
};

exports.update = async (req, res, next) => {
  try {
    const { title, canvasData, isPublic } = req.body;
    await db.query('UPDATE whiteboards SET title = COALESCE($1, title), canvas_data = COALESCE($2, canvas_data), is_public = COALESCE($3, is_public), updated_at = NOW() WHERE id = $4 AND owner_id = $5',
      [title, canvasData ? JSON.stringify(canvasData) : null, isPublic, req.params.id, req.user.id]);
    res.json({ message: 'Доска сохранена' });
  } catch (err) { next(err); }
};

exports.delete = async (req, res, next) => {
  try {
    await db.query('DELETE FROM whiteboards WHERE id = $1 AND owner_id = $2', [req.params.id, req.user.id]);
    res.json({ message: 'Доска удалена' });
  } catch (err) { next(err); }
};
