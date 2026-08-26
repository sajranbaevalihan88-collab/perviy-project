const express = require('express');
const router = express.Router();
const admin = require('../controllers/adminController');
const { authenticate } = require('../middleware/auth');
const { requireRole } = require('../middleware/rbac');

router.use(authenticate, requireRole('admin', 'superadmin'));
router.get('/dashboard', admin.getDashboard);
router.get('/users', admin.getUsers);
router.put('/users/:id', admin.updateUser);
router.get('/security-logs', admin.getSecurityLogs);
router.get('/analytics', admin.getAnalytics);

module.exports = router;
