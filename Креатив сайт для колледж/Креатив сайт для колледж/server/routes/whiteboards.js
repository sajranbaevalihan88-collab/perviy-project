const express = require('express');
const router = express.Router();
const wb = require('../controllers/whiteboardController');
const { authenticate } = require('../middleware/auth');

router.get('/', authenticate, wb.getAll);
router.get('/:id', authenticate, wb.getById);
router.post('/', authenticate, wb.create);
router.put('/:id', authenticate, wb.update);
router.delete('/:id', authenticate, wb.delete);

module.exports = router;
