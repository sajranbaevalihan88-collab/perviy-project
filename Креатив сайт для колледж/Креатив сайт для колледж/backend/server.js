require('dotenv').config();
const express = require('express');
const cors = require('cors');

const app = express();
const PORT = process.env.PORT || 5000;

// Middleware
app.use(cors());
app.use(express.json());

// Routes Placeholder
app.use('/api/auth', require('./routes/authRoutes'));
app.use('/api/equipment', require('./routes/equipmentRoutes'));
app.use('/api/maintenance', require('./routes/maintenanceRoutes'));

// Basic route
app.get('/api/health', (req, res) => {
    res.json({ status: 'ok', message: 'Enterprise API is running' });
});

// Error handling middleware
app.use((err, req, res, next) => {
    console.error(err.stack);
    res.status(500).json({ error: 'Внутренняя ошибка сервера', details: err.message });
});

app.listen(PORT, () => {
    console.log(`Enterprise Backend Server running on port ${PORT}`);
});
