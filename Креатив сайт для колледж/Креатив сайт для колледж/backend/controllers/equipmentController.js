const db = require('../config/db');

// @desc    Получить список всей техники (с фильтрацией и пагинацией)
// @route   GET /api/equipment
// @access  Private
const getEquipment = async (req, res) => {
    try {
        const { status, type, search, page = 1, limit = 10 } = req.query;
        const offset = (page - 1) * limit;

        let queryStr = 'SELECT * FROM equipment WHERE 1=1';
        let queryParams = [];
        let paramCount = 1;

        if (status) {
            queryStr += ` AND status = $${paramCount}`;
            queryParams.push(status);
            paramCount++;
        }

        if (type) {
            queryStr += ` AND type = $${paramCount}`;
            queryParams.push(type);
            paramCount++;
        }

        if (search) {
            queryStr += ` AND (model ILIKE $${paramCount} OR enterprise ILIKE $${paramCount})`;
            queryParams.push(`%${search}%`);
            paramCount++;
        }

        // Подсчет общего количества для пагинации
        const countQuery = `SELECT COUNT(*) FROM (${queryStr}) as total`;
        const countResult = await db.query(countQuery, queryParams);
        const total = parseInt(countResult.rows[0].count);

        queryStr += ` ORDER BY id DESC LIMIT $${paramCount} OFFSET $${paramCount + 1}`;
        queryParams.push(limit, offset);

        const result = await db.query(queryStr, queryParams);

        res.json({
            data: result.rows,
            total,
            page: parseInt(page),
            pages: Math.ceil(total / limit)
        });
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: 'Ошибка при получении данных о технике' });
    }
};

// @desc    Добавить новую технику
// @route   POST /api/equipment
// @access  Private/Admin
const addEquipment = async (req, res) => {
    try {
        const { model, type, status, operating_hours, last_service_date, next_service_date, mechanic_name, enterprise } = req.body;

        const result = await db.query(
            `INSERT INTO equipment 
            (model, type, status, operating_hours, last_service_date, next_service_date, mechanic_name, enterprise) 
            VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING *`,
            [model, type, status || 'active', operating_hours || 0, last_service_date, next_service_date, mechanic_name, enterprise]
        );

        res.status(201).json(result.rows[0]);
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: 'Ошибка при добавлении техники' });
    }
};

// @desc    Обновить данные техники
// @route   PUT /api/equipment/:id
// @access  Private/Admin
const updateEquipment = async (req, res) => {
    try {
        const { id } = req.params;
        const { model, type, status, operating_hours, last_service_date, next_service_date, mechanic_name, enterprise } = req.body;

        const result = await db.query(
            `UPDATE equipment SET 
            model = COALESCE($1, model),
            type = COALESCE($2, type),
            status = COALESCE($3, status),
            operating_hours = COALESCE($4, operating_hours),
            last_service_date = COALESCE($5, last_service_date),
            next_service_date = COALESCE($6, next_service_date),
            mechanic_name = COALESCE($7, mechanic_name),
            enterprise = COALESCE($8, enterprise)
            WHERE id = $9 RETURNING *`,
            [model, type, status, operating_hours, last_service_date, next_service_date, mechanic_name, enterprise, id]
        );

        if (result.rows.length === 0) {
            return res.status(404).json({ error: 'Техника не найдена' });
        }

        res.json(result.rows[0]);
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: 'Ошибка при обновлении техники' });
    }
};

// @desc    Удалить технику
// @route   DELETE /api/equipment/:id
// @access  Private/Admin
const deleteEquipment = async (req, res) => {
    try {
        const { id } = req.params;
        const result = await db.query('DELETE FROM equipment WHERE id = $1 RETURNING id', [id]);

        if (result.rows.length === 0) {
            return res.status(404).json({ error: 'Техника не найдена' });
        }

        res.json({ message: 'Техника удалена успешно' });
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: 'Ошибка при удалении техники' });
    }
};

// @desc    Получить статистику дашборда
// @route   GET /api/equipment/stats/dashboard
// @access  Private
const getDashboardStats = async (req, res) => {
    try {
        const totalRes = await db.query('SELECT COUNT(*) FROM equipment');
        const activeRes = await db.query("SELECT COUNT(*) FROM equipment WHERE status = 'active'");
        const maintenanceRes = await db.query("SELECT COUNT(*) FROM equipment WHERE status = 'maintenance'");
        const overdueRes = await db.query('SELECT COUNT(*) FROM equipment WHERE next_service_date < CURRENT_DATE');

        res.json({
            total: parseInt(totalRes.rows[0].count),
            active: parseInt(activeRes.rows[0].count),
            maintenance: parseInt(maintenanceRes.rows[0].count),
            overdue: parseInt(overdueRes.rows[0].count),
        });
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: 'Ошибка при получении статистики' });
    }
};

module.exports = {
    getEquipment,
    addEquipment,
    updateEquipment,
    deleteEquipment,
    getDashboardStats
};
