const jwt = require('jsonwebtoken');

const protect = (req, res, next) => {
    let token;

    if (
        req.headers.authorization &&
        req.headers.authorization.startsWith('Bearer')
    ) {
        try {
            token = req.headers.authorization.split(' ')[1];
            const decoded = jwt.verify(token, process.env.JWT_SECRET);
            
            req.user = decoded; // { id, role }
            
            next();
        } catch (error) {
            console.error(error);
            res.status(401).json({ error: 'Не авторизован, неверный токен' });
        }
    }

    if (!token) {
        res.status(401).json({ error: 'Не авторизован, нет токена' });
    }
};

const adminOnly = (req, res, next) => {
    if (req.user && req.user.role === 'admin') {
        next();
    } else {
        res.status(403).json({ error: 'Доступ запрещен. Требуются права администратора.' });
    }
};

module.exports = { protect, adminOnly };
