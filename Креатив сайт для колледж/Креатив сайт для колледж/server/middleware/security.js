/**
 * CreativeEdu — стек защитных middleware.
 * Helmet, CORS, ограничение частоты запросов, HPP, санитизация ввода.
 */
const helmet = require('helmet');
const cors = require('cors');
const rateLimit = require('express-rate-limit');
const hpp = require('hpp');
const config = require('../config/env');

// Защитные HTTP-заголовки Helmet
const helmetMiddleware = helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'", "'unsafe-inline'", "https://cdnjs.cloudflare.com", "https://cdn.jsdelivr.net", "https://unpkg.com"],
      styleSrc: ["'self'", "'unsafe-inline'", "https://fonts.googleapis.com", "https://cdnjs.cloudflare.com"],
      fontSrc: ["'self'", "https://fonts.gstatic.com", "https://cdnjs.cloudflare.com"],
      imgSrc: ["'self'", "data:", "blob:", "https:"],
      connectSrc: ["'self'", "ws://localhost:*", "wss://localhost:*"],
      mediaSrc: ["'self'", "blob:"],
      workerSrc: ["'self'", "blob:"],
      frameSrc: ["'self'", "https://www.youtube.com", "https://player.vimeo.com"],
    },
  },
  crossOriginEmbedderPolicy: false,
});

// Настройки CORS
const corsMiddleware = cors({
  origin: config.isDev ? true : config.security.allowedOrigins,
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-CSRF-Token', 'X-Requested-With'],
  maxAge: 86400,
});

// Ограничители частоты запросов
const globalLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 500,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Слишком много запросов, попробуйте позже' },
});

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  message: { error: 'Слишком много попыток входа, попробуйте позже' },
});

const apiLimiter = rateLimit({
  windowMs: 1 * 60 * 1000,
  max: 100,
  message: { error: 'Превышен лимит запросов к API' },
});

// Санитизация ввода через библиотеку sanitize-html
const sanitizeHtml = require('sanitize-html');

const sanitizeOptions = {
  allowedTags: ['b', 'i', 'em', 'strong', 'a', 'p', 'br', 'ul', 'ol', 'li', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'blockquote', 'pre', 'code', 'img', 'span', 'div', 'table', 'thead', 'tbody', 'tr', 'th', 'td'],
  allowedAttributes: {
    'a': ['href', 'target', 'title'],
    'img': ['src', 'alt', 'width', 'height'],
    '*': ['style', 'class', 'data-correct', 'data-block', 'data-action'] // разрешаем служебные data-атрибуты редактора
  },
  disallowedTagsMode: 'recursiveEscape', // содержимое запрещённых тегов экранируем
};

function sanitizeInput(req, res, next) {
  const sanitize = (obj) => {
    if (!obj || typeof obj !== 'object') return obj;
    if (Array.isArray(obj)) return obj.map(item => typeof item === 'string' ? sanitizeHtml(item, sanitizeOptions).trim() : typeof item === 'object' ? sanitize(item) : item);
    const clean = {};
    for (const [key, value] of Object.entries(obj)) {
      if (typeof value === 'string') {
        clean[key] = sanitizeHtml(value, sanitizeOptions).trim();
      } else if (typeof value === 'object' && value !== null) {
        clean[key] = sanitize(value);
      } else {
        clean[key] = value;
      }
    }
    return clean;
  };
  if (req.body) req.body = sanitize(req.body);
  if (req.query) req.query = sanitize(req.query);
  if (req.params) req.params = sanitize(req.params);
  next();
}

module.exports = {
  helmetMiddleware,
  corsMiddleware,
  globalLimiter,
  authLimiter,
  apiLimiter,
  hppMiddleware: hpp(),
  sanitizeInput,
};
