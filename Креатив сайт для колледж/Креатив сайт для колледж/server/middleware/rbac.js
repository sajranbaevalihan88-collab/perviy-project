/**
 * CreativeEdu — разграничение доступа по ролям (RBAC)
 */

// Требовать одну из указанных ролей
function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user) return res.status(401).json({ error: 'Требуется авторизация' });
    if (!roles.includes(req.user.role)) {
      return res.status(403).json({ error: 'Недостаточно прав' });
    }
    next();
  };
}

// Требовать одно из указанных прав
function requirePermission(...permissions) {
  return async (req, res, next) => {
    if (!req.user) return res.status(401).json({ error: 'Требуется авторизация' });
    if (req.user.role === 'superadmin') return next();
    try {
      const db = require('../config/database');
      const placeholders = permissions.map((_, i) => `$${i + 2}`).join(', ');
      const result = await db.query(
        `SELECT p.name FROM permissions p 
         JOIN role_permissions rp ON p.id = rp.permission_id 
         JOIN roles r ON r.id = rp.role_id 
         JOIN users u ON u.role_id = r.id 
         WHERE u.id = $1 AND p.name IN (${placeholders})`,
        [req.user.id, ...permissions]
      );
      if (result.rows.length === 0) {
        return res.status(403).json({ error: 'Недостаточно прав' });
      }
      next();
    } catch (err) {
      next(err);
    }
  };
}

module.exports = { requireRole, requirePermission };
