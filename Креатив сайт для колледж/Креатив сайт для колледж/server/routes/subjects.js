const express = require('express');
const router = express.Router();
const subjects = require('../controllers/subjectController');
router.get('/', subjects.getAll);
router.get('/:id', subjects.getById);
module.exports = router;
