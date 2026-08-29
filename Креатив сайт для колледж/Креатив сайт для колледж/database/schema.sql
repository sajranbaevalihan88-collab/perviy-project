-- ─────────────────────────────────────────
-- CreativeEdu — схема базы данных PostgreSQL
-- ─────────────────────────────────────────

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ═════════════════════════════════════════
-- РОЛИ И ПРАВА ДОСТУПА
-- ═════════════════════════════════════════

CREATE TABLE IF NOT EXISTS roles (
    id SERIAL PRIMARY KEY,
    name TEXT UNIQUE NOT NULL,
    description TEXT,
    is_system BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS permissions (
    id SERIAL PRIMARY KEY,
    name TEXT UNIQUE NOT NULL,
    description TEXT,
    resource TEXT NOT NULL,
    action TEXT NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS role_permissions (
    role_id INTEGER REFERENCES roles(id) ON DELETE CASCADE,
    permission_id INTEGER REFERENCES permissions(id) ON DELETE CASCADE,
    PRIMARY KEY (role_id, permission_id)
);

-- ═════════════════════════════════════════
-- ПОЛЬЗОВАТЕЛИ
-- ═════════════════════════════════════════

CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
    email TEXT UNIQUE NOT NULL,
    username TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    first_name TEXT,
    last_name TEXT,
    avatar_url TEXT,
    bio TEXT,
    role_id INTEGER REFERENCES roles(id) DEFAULT 1,
    is_active BOOLEAN DEFAULT TRUE,
    is_verified BOOLEAN DEFAULT FALSE,
    verification_token TEXT,
    reset_token TEXT,
    reset_token_expires TIMESTAMP,
    last_login TIMESTAMP,
    login_attempts INTEGER DEFAULT 0,
    locked_until TIMESTAMP,
    settings TEXT DEFAULT '{}',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);
CREATE INDEX IF NOT EXISTS idx_users_username ON users(username);
CREATE INDEX IF NOT EXISTS idx_users_role ON users(role_id);
CREATE INDEX IF NOT EXISTS idx_users_active ON users(is_active);

-- ═════════════════════════════════════════
-- СЕССИИ
-- ═════════════════════════════════════════

CREATE TABLE IF NOT EXISTS sessions (
    id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
    user_id TEXT REFERENCES users(id) ON DELETE CASCADE,
    refresh_token TEXT NOT NULL,
    user_agent TEXT,
    ip_address TEXT,
    expires_at TIMESTAMP NOT NULL,
    is_revoked BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);
CREATE INDEX IF NOT EXISTS idx_sessions_token ON sessions(refresh_token);
CREATE INDEX IF NOT EXISTS idx_sessions_expires ON sessions(expires_at);

-- ═════════════════════════════════════════
-- ПРЕДМЕТЫ
-- ═════════════════════════════════════════

CREATE TABLE IF NOT EXISTS subjects (
    id SERIAL PRIMARY KEY,
    name TEXT NOT NULL,
    slug TEXT UNIQUE NOT NULL,
    description TEXT,
    icon TEXT,
    color TEXT DEFAULT '#6366f1',
    image_url TEXT,
    teacher_id TEXT REFERENCES users(id),
    is_active BOOLEAN DEFAULT TRUE,
    sort_order INTEGER DEFAULT 0,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- ═════════════════════════════════════════
-- КАТЕГОРИИ УРОКОВ
-- ═════════════════════════════════════════

CREATE TABLE IF NOT EXISTS lesson_categories (
    id SERIAL PRIMARY KEY,
    name TEXT NOT NULL,
    slug TEXT UNIQUE NOT NULL,
    description TEXT,
    icon TEXT,
    parent_id INTEGER REFERENCES lesson_categories(id),
    sort_order INTEGER DEFAULT 0,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- ═════════════════════════════════════════
-- УРОКИ
-- ═════════════════════════════════════════

CREATE TABLE IF NOT EXISTS lessons (
    id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
    title TEXT NOT NULL,
    slug TEXT,
    description TEXT,
    cover_image TEXT,
    author_id TEXT REFERENCES users(id) ON DELETE SET NULL,
    subject_id INTEGER REFERENCES subjects(id),
    category_id INTEGER REFERENCES lesson_categories(id),
    status TEXT DEFAULT 'draft',
    difficulty TEXT DEFAULT 'beginner',
    estimated_time INTEGER DEFAULT 0,
    views_count INTEGER DEFAULT 0,
    likes_count INTEGER DEFAULT 0,
    comments_count INTEGER DEFAULT 0,
    is_featured BOOLEAN DEFAULT FALSE,
    tags TEXT DEFAULT '[]',
    metadata TEXT DEFAULT '{}',
    published_at TIMESTAMP,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_lessons_author ON lessons(author_id);
CREATE INDEX IF NOT EXISTS idx_lessons_subject ON lessons(subject_id);
CREATE INDEX IF NOT EXISTS idx_lessons_status ON lessons(status);
CREATE INDEX IF NOT EXISTS idx_lessons_featured ON lessons(is_featured);
CREATE INDEX IF NOT EXISTS idx_lessons_published ON lessons(published_at);

-- ═════════════════════════════════════════
-- БЛОКИ УРОКА
-- ═════════════════════════════════════════

CREATE TABLE IF NOT EXISTS lesson_blocks (
    id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
    lesson_id TEXT REFERENCES lessons(id) ON DELETE CASCADE,
    type TEXT NOT NULL,
    content TEXT NOT NULL DEFAULT '{}',
    sort_order INTEGER DEFAULT 0,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_lesson_blocks_lesson ON lesson_blocks(lesson_id);
CREATE INDEX IF NOT EXISTS idx_lesson_blocks_order ON lesson_blocks(lesson_id, sort_order);

-- ═════════════════════════════════════════
-- ВЗАИМОДЕЙСТВИЯ С УРОКАМИ
-- ═════════════════════════════════════════

CREATE TABLE IF NOT EXISTS lesson_comments (
    id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
    lesson_id TEXT REFERENCES lessons(id) ON DELETE CASCADE,
    user_id TEXT REFERENCES users(id) ON DELETE CASCADE,
    parent_id TEXT REFERENCES lesson_comments(id) ON DELETE CASCADE,
    content TEXT NOT NULL,
    is_edited BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_comments_lesson ON lesson_comments(lesson_id);

CREATE TABLE IF NOT EXISTS lesson_likes (
    user_id TEXT REFERENCES users(id) ON DELETE CASCADE,
    lesson_id TEXT REFERENCES lessons(id) ON DELETE CASCADE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (user_id, lesson_id)
);

CREATE TABLE IF NOT EXISTS favorites (
    user_id TEXT REFERENCES users(id) ON DELETE CASCADE,
    lesson_id TEXT REFERENCES lessons(id) ON DELETE CASCADE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (user_id, lesson_id)
);

-- ═════════════════════════════════════════
-- ТЕСТЫ И ОЦЕНКИ
-- ═════════════════════════════════════════

CREATE TABLE IF NOT EXISTS tests (
    id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
    title TEXT NOT NULL,
    description TEXT,
    lesson_id TEXT REFERENCES lessons(id) ON DELETE SET NULL,
    subject_id INTEGER REFERENCES subjects(id),
    author_id TEXT REFERENCES users(id),
    time_limit INTEGER,
    pass_score INTEGER DEFAULT 60,
    is_published BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS questions (
    id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
    test_id TEXT REFERENCES tests(id) ON DELETE CASCADE,
    type TEXT DEFAULT 'single',
    content TEXT NOT NULL,
    points INTEGER DEFAULT 1,
    sort_order INTEGER DEFAULT 0,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS answers (
    id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
    question_id TEXT REFERENCES questions(id) ON DELETE CASCADE,
    content TEXT NOT NULL,
    is_correct BOOLEAN DEFAULT FALSE,
    sort_order INTEGER DEFAULT 0
);

CREATE TABLE IF NOT EXISTS test_results (
    id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
    test_id TEXT REFERENCES tests(id) ON DELETE CASCADE,
    user_id TEXT REFERENCES users(id) ON DELETE CASCADE,
    score INTEGER NOT NULL,
    max_score INTEGER NOT NULL,
    answers TEXT DEFAULT '{}',
    completed_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_test_results_user ON test_results(user_id);

-- ═════════════════════════════════════════
-- ИНТЕРАКТИВНЫЕ ДОСКИ
-- ═════════════════════════════════════════

CREATE TABLE IF NOT EXISTS whiteboards (
    id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
    title TEXT DEFAULT 'Новая доска',
    owner_id TEXT REFERENCES users(id) ON DELETE CASCADE,
    canvas_data TEXT DEFAULT '{}',
    thumbnail_url TEXT,
    is_public BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS whiteboard_sessions (
    id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
    whiteboard_id TEXT REFERENCES whiteboards(id) ON DELETE CASCADE,
    user_id TEXT REFERENCES users(id) ON DELETE CASCADE,
    joined_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    left_at TIMESTAMP,
    is_active BOOLEAN DEFAULT TRUE
);

-- ═════════════════════════════════════════
-- ФАЙЛЫ
-- ═════════════════════════════════════════

CREATE TABLE IF NOT EXISTS files (
    id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
    user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
    filename TEXT NOT NULL,
    original_name TEXT NOT NULL,
    mime_type TEXT NOT NULL,
    size INTEGER NOT NULL,
    path TEXT NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- ═════════════════════════════════════════
-- УВЕДОМЛЕНИЯ
-- ═════════════════════════════════════════

CREATE TABLE IF NOT EXISTS notifications (
    id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
    user_id TEXT REFERENCES users(id) ON DELETE CASCADE,
    type TEXT NOT NULL,
    title TEXT NOT NULL,
    message TEXT,
    data TEXT DEFAULT '{}',
    is_read BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications(user_id, is_read);

-- ═════════════════════════════════════════
-- ЛОГИ И АНАЛИТИКА
-- ═════════════════════════════════════════

CREATE TABLE IF NOT EXISTS activity_logs (
    id SERIAL PRIMARY KEY,
    user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
    action TEXT NOT NULL,
    resource TEXT,
    resource_id TEXT,
    details TEXT DEFAULT '{}',
    ip_address TEXT,
    user_agent TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_activity_user ON activity_logs(user_id);
CREATE INDEX IF NOT EXISTS idx_activity_created ON activity_logs(created_at);

CREATE TABLE IF NOT EXISTS admin_logs (
    id SERIAL PRIMARY KEY,
    admin_id TEXT REFERENCES users(id),
    action TEXT NOT NULL,
    target_type TEXT,
    target_id TEXT,
    details TEXT DEFAULT '{}',
    ip_address TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS security_logs (
    id SERIAL PRIMARY KEY,
    user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
    event_type TEXT NOT NULL,
    severity TEXT DEFAULT 'info',
    details TEXT DEFAULT '{}',
    ip_address TEXT,
    user_agent TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_security_severity ON security_logs(severity);
CREATE INDEX IF NOT EXISTS idx_security_created ON security_logs(created_at);

CREATE TABLE IF NOT EXISTS analytics (
    id SERIAL PRIMARY KEY,
    event_type TEXT NOT NULL,
    event_data TEXT DEFAULT '{}',
    user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
    session_id TEXT,
    page TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS user_progress (
    id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
    user_id TEXT REFERENCES users(id) ON DELETE CASCADE,
    lesson_id TEXT REFERENCES lessons(id) ON DELETE CASCADE,
    progress INTEGER DEFAULT 0,
    completed BOOLEAN DEFAULT FALSE,
    last_block_id TEXT,
    completed_at TIMESTAMP,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(user_id, lesson_id)
);

-- ═════════════════════════════════════════
-- НАЧАЛЬНЫЕ ДАННЫЕ
-- ═════════════════════════════════════════

INSERT INTO roles (name, description, is_system) VALUES
('student', 'Роль студента', TRUE),
('teacher', 'Роль преподавателя', TRUE),
('admin', 'Роль администратора', TRUE),
('superadmin', 'Роль суперадминистратора', TRUE)
ON CONFLICT (name) DO NOTHING;

INSERT INTO permissions (name, description, resource, action) VALUES
('lessons.create', 'Создание уроков', 'lessons', 'create'),
('lessons.edit', 'Редактирование своих уроков', 'lessons', 'edit'),
('lessons.delete', 'Удаление уроков', 'lessons', 'delete'),
('lessons.publish', 'Публикация уроков', 'lessons', 'publish'),
('lessons.moderate', 'Модерация всех уроков', 'lessons', 'moderate'),
('users.manage', 'Управление пользователями', 'users', 'manage'),
('admin.access', 'Доступ к админ-панели', 'admin', 'access'),
('admin.settings', 'Управление настройками платформы', 'admin', 'settings'),
('whiteboard.create', 'Создание досок', 'whiteboard', 'create'),
('tests.create', 'Создание тестов', 'tests', 'create')
ON CONFLICT (name) DO NOTHING;

-- Права студента
INSERT INTO role_permissions (role_id, permission_id) VALUES (1, 9)
ON CONFLICT DO NOTHING;

-- Права преподавателя
INSERT INTO role_permissions (role_id, permission_id) VALUES
(2, 1), (2, 2), (2, 4), (2, 9), (2, 10)
ON CONFLICT DO NOTHING;

-- Права администратора
INSERT INTO role_permissions (role_id, permission_id)
SELECT 3, id FROM permissions
ON CONFLICT DO NOTHING;

-- Права суперадминистратора
INSERT INTO role_permissions (role_id, permission_id)
SELECT 4, id FROM permissions
ON CONFLICT DO NOTHING;

-- Предметы по умолчанию
INSERT INTO subjects (name, slug, description, icon, color, sort_order) VALUES
('ВВС', 'vvs', 'Введение в специальность', '🎯', '#6366f1', 1),
('Алгебра', 'algebra', 'Математический анализ и алгебра', '📐', '#8b5cf6', 2),
('Геометрия', 'geometry', 'Планиметрия и стереометрия', '📏', '#a855f7', 3),
('Физика', 'physics', 'Механика, оптика, электричество', '⚡', '#ec4899', 4),
('Русский язык', 'russian-lang', 'Грамматика и стилистика', '📝', '#f43f5e', 5),
('Русская литература', 'russian-lit', 'Классическая и современная литература', '📚', '#ef4444', 6),
('Мировая литература', 'world-lit', 'Зарубежная литература', '🌍', '#f97316', 7),
('НВП', 'nvp', 'Начальная военная подготовка', '🎖️', '#f59e0b', 8),
('Химия', 'chemistry', 'Органическая и неорганическая химия', '🧪', '#eab308', 9),
('ЧИО', 'chio', 'Человек и общество', '👥', '#84cc16', 10),
('География', 'geography', 'Физическая и экономическая география', '🗺️', '#22c55e', 11),
('Биология', 'biology', 'Ботаника, зоология, анатомия', '🧬', '#10b981', 12),
('Кыргызский язык', 'kyrgyz-lang', 'Кыргыз тили', '🏔️', '#14b8a6', 13),
('Кыргыз адабият', 'kyrgyz-lit', 'Кыргызская литература', '📖', '#06b6d4', 14),
('Английский язык', 'english', 'English Language', '🌐', '#3b82f6', 15)
ON CONFLICT (slug) DO NOTHING;
