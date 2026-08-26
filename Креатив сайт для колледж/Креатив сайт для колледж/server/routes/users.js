const express = require('express');
const router = express.Router();
const users = require('../controllers/userController');
const { authenticate } = require('../middleware/auth');
const { upload, validateMagicBytes } = require('../middleware/upload');

router.get('/profile', authenticate, users.getProfile);
router.get('/profile/:id', users.getPublicProfile);
router.put('/profile', authenticate, users.updateProfile);
router.put('/avatar', authenticate, upload.single('avatar'), validateMagicBytes, users.updateAvatar);
router.put('/password', authenticate, users.changePassword);
router.get('/sessions', authenticate, users.getSessions);
router.delete('/sessions/:id', authenticate, users.revokeSession);

module.exports = router;
