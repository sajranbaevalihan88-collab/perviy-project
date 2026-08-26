/**
 * CreativeEdu — маршруты уроков
 */
const express = require('express');
const router = express.Router();
const lessons = require('../controllers/lessonController');
const { authenticate, optionalAuth } = require('../middleware/auth');
const { requireRole } = require('../middleware/rbac');

router.get('/', optionalAuth, lessons.getAll);
router.get('/trending', lessons.getTrending);
router.get('/my', authenticate, lessons.getUserLessons);
router.get('/bookmarks/my', authenticate, lessons.getBookmarks);
router.get('/:id', optionalAuth, lessons.getById);
router.post('/', authenticate, lessons.create);
router.put('/:id', authenticate, lessons.update);
router.delete('/:id', authenticate, lessons.delete);
router.post('/:id/like', authenticate, lessons.like);
router.post('/:id/comment', authenticate, lessons.comment);
router.post('/:id/bookmark', authenticate, lessons.bookmark);

module.exports = router;
