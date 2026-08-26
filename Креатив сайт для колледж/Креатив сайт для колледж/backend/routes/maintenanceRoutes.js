const express = require('express');
const router = express.Router();
const { getMaintenanceSchedule, addMaintenanceRecord } = require('../controllers/maintenanceController');
const { protect, adminOnly } = require('../middleware/authMiddleware');

router.route('/')
    .get(protect, getMaintenanceSchedule)
    .post(protect, adminOnly, addMaintenanceRecord);

module.exports = router;
