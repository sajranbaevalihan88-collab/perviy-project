const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const db = require('../config/db');

// Генерация JWT
const generateToken = (id, role) => {
    return jwt.sign({ id, role }, process.env.JWT_SECRET, {
        expiresIn: '30d',
    });
};

// @desc    Регистрация пользователя
// @route   POST /api/auth/register
// @access  Public
const registerUser = async (req, res) => {
    try {
        const { username, password } = req.body;

        if (!username || !password) {
            return res.status(400).json({ error: 'Пожалуйста, заполните все поля' });
        }

        // Проверка существования пользователя
        const userExists = await db.query('SELECT * FROM users WHERE username = $1', [username]);

        if (userExists.rows.length > 0) {
            return res.status(400).json({ error: 'Пользователь уже существует' });
        }

        // Хеширование пароля
        const salt = await bcrypt.genSalt(10);
        const hashedPassword = await bcrypt.hash(password, salt);

        // По умолчанию роль 'user'
        const role = 'user';

        // Создание пользователя
        const result = await db.query(
            'INSERT INTO users (username, password_hash, role) VALUES ($1, $2, $3) RETURNING id, username, role',
            [username, hashedPassword, role]
        );

        const user = result.rows[0];

        res.status(201).json({
            id: user.id,
            username: user.username,
            role: user.role,
            token: generateToken(user.id, user.role),
        });
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: 'Ошибка сервера при регистрации' });
    }
};

// @desc    Авторизация пользователя
// @route   POST /api/auth/login
// @access  Public
const loginUser = async (req, res) => {
    try {
        const { username, password } = req.body;

        if (!username || !password) {
            return res.status(400).json({ error: 'Пожалуйста, заполните все поля' });
        }

        // Поиск пользователя
        const result = await db.query('SELECT * FROM users WHERE username = $1', [username]);
        const user = result.rows[0];

        if (user && (await bcrypt.compare(password, user.password_hash))) {
            
            // Логирование входа
            await db.query('INSERT INTO logs (user_id, action) VALUES ($1, $2)', [user.id, 'User login']);

            res.json({
                id: user.id,
                username: user.username,
                role: user.role,
                token: generateToken(user.id, user.role),
            });
        } else {
            res.status(401).json({ error: 'Неверное имя пользователя или пароль' });
        }
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: 'Ошибка сервера при авторизации' });
    }
};

// @desc    Получить данные текущего пользователя
// @route   GET /api/auth/me
// @access  Private
const getMe = async (req, res) => {
    try {
        const result = await db.query('SELECT id, username, role, created_at FROM users WHERE id = $1', [req.user.id]);
        if (result.rows.length === 0) {
            return res.status(404).json({ error: 'Пользователь не найден' });
        }
        res.json(result.rows[0]);
    } catch (error) {
        res.status(500).json({ error: 'Ошибка сервера' });
    }
};

module.exports = {
    registerUser,
    loginUser,
    getMe,
};
