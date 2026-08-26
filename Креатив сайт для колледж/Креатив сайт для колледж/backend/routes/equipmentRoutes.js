const express = require('express');
const router = express.Router();
const { getEquipment, addEquipment, updateEquipment, deleteEquipment, getDashboardStats } = require('../controllers/equipmentController');
const { protect, adminOnly } = require('../middleware/authMiddleware');

router.route('/')
    .get(protect, getEquipment)
    .post(protect, adminOnly, addEquipment);

router.route('/stats/dashboard')
    .get(protect, getDashboardStats);

router.route('/:id')
    .put(protect, adminOnly, updateEquipment)
    .delete(protect, adminOnly, deleteEquipment);

module.exports = router;
