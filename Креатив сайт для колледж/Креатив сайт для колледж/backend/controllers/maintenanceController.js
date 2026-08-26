const db = require('../config/db');

// @desc    Получить график ТО
// @route   GET /api/maintenance
// @access  Private
const getMaintenanceSchedule = async (req, res) => {
    try {
        const query = `
            SELECT m.*, e.model as equipment_model, e.enterprise as equipment_enterprise 
            FROM maintenance m
            JOIN equipment e ON m.equipment_id = e.id
            ORDER BY m.service_date ASC
        `;
        const result = await db.query(query);
        res.json(result.rows);
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: 'Ошибка при получении графика ТО' });
    }
};

// @desc    Добавить запись о ТО
// @route   POST /api/maintenance
// @access  Private/Admin
const addMaintenanceRecord = async (req, res) => {
    try {
        const { equipment_id, service_date, type, description, cost, status } = req.body;

        const result = await db.query(
            `INSERT INTO maintenance (equipment_id, service_date, type, description, cost, status)
             VALUES ($1, $2, $3, $4, $5, $6) RETURNING *`,
            [equipment_id, service_date, type || 'planned', description, cost || 0, status || 'pending']
        );

        // Обновить дату следующего ТО в таблице техники, если нужно
        if (status === 'completed') {
             await db.query(
                 'UPDATE equipment SET last_service_date = $1 WHERE id = $2',
                 [service_date, equipment_id]
             );
        }

        res.status(201).json(result.rows[0]);
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: 'Ошибка при добавлении записи ТО' });
    }
};

module.exports = {
    getMaintenanceSchedule,
    addMaintenanceRecord
};
