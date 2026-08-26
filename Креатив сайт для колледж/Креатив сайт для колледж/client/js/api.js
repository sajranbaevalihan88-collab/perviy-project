/**
 * CreativeEdu — клиент для работы с REST API сервера.
 * Отвечает за авторизацию (JWT), CSRF-защиту и обновление токенов.
 */

const API = {
    // Токен доступа хранится в localStorage
    token: localStorage.getItem('accessToken'),

    // Базовый адрес всех запросов к API
    baseUrl: '/api',

    // Русские тексты для типовых ошибок сервера
    errorMessages: {
        'Invalid credentials': 'Неверный email или пароль',
        'Email or username already taken': 'Такой email или имя пользователя уже заняты',
        'Email, username, and password are required': 'Заполните email, имя пользователя и пароль',
        'Password must be at least 8 characters': 'Пароль должен содержать минимум 8 символов',
        'Account locked. Try again later.': 'Аккаунт временно заблокирован. Попробуйте позже',
        'Account deactivated': 'Аккаунт отключён',
        'Authentication required': 'Требуется вход в систему',
        'Insufficient permissions': 'Недостаточно прав',
        'CSRF token mismatch': 'Ошибка проверки безопасности, обновите страницу',
        'Too many requests, please try again later': 'Слишком много запросов, попробуйте позже',
        'Too many auth attempts, please try again later': 'Слишком много попыток входа, попробуйте позже',
        'Title is required': 'Введите название урока',
        'Content required': 'Введите текст',
        'Current password incorrect': 'Текущий пароль указан неверно',
        'Valid passwords required': 'Пароли указаны неверно',
        'Lesson not found': 'Урок не найден',
        'User not found': 'Пользователь не найден',
        'Subject not found': 'Предмет не найден',
        'Whiteboard not found': 'Доска не найдена',
        'No file uploaded': 'Файл не выбран',
        'Refresh token required': 'Требуется повторный вход',
        'Invalid session': 'Сессия недействительна, войдите заново',
        'Failed to parse conversion result': 'Не удалось обработать результат конвертации',
    },

    setToken(token) {
        this.token = token;
        localStorage.setItem('accessToken', token);
    },

    clearToken() {
        this.token = null;
        localStorage.removeItem('accessToken');
        localStorage.removeItem('user');
    },

    // Читаем CSRF-токен из cookie, которую выставляет сервер
    getCsrfToken() {
        const match = document.cookie.match(/(?:^|;\s*)_csrf=([^;]*)/);
        return match ? decodeURIComponent(match[1]) : null;
    },

    // Первый GET-запрос заставляет сервер выдать CSRF-cookie
    async ensureCsrfToken() {
        if (!this.getCsrfToken()) {
            try {
                await fetch(this.baseUrl + '/health', { credentials: 'same-origin' });
            } catch (e) { /* сервер недоступен — ошибка выйдет при основном запросе */ }
        }
    },

    // Обновление пары токенов по refresh-токену из cookie
    async refreshTokens() {
        const res = await fetch(this.baseUrl + '/auth/refresh', {
            method: 'POST',
            credentials: 'same-origin',
            headers: { 'X-CSRF-Token': this.getCsrfToken() || '' },
        });
        if (!res.ok) throw new Error('Сессия истекла, войдите заново');
        const data = await res.json();
        this.setToken(data.accessToken);
        return data.accessToken;
    },

    // Единая точка выполнения всех запросов
    async request(endpoint, options = {}) {
        const method = (options.method || 'GET').toUpperCase();
        const isMutation = !['GET', 'HEAD', 'OPTIONS'].includes(method);

        // Для изменяющих запросов нужен CSRF-токен
        if (isMutation) await this.ensureCsrfToken();

        const headers = {};
        const body = options.body;

        // FormData нельзя снабжать Content-Type — браузер сам поставит multipart
        if (!(body instanceof FormData)) headers['Content-Type'] = 'application/json';
        if (this.token) headers['Authorization'] = 'Bearer ' + this.token;
        if (isMutation) headers['X-CSRF-Token'] = this.getCsrfToken() || '';

        let res;
        try {
            res = await fetch(this.baseUrl + endpoint, {
                method,
                headers,
                body: body instanceof FormData ? body : body != null ? JSON.stringify(body) : undefined,
                credentials: 'same-origin',
            });
        } catch (e) {
            throw new Error('Нет связи с сервером. Запустите его командой npm run dev');
        }

        // Истёк срок действия access-токена — обновляем токены и повторяем запрос один раз
        if (res.status === 401) {
            let payload = {};
            try { payload = await res.clone().json(); } catch (e) { /* тело не JSON */ }
            if (payload.code === 'TOKEN_EXPIRED' || payload.error === 'Token expired') {
                try {
                    await this.refreshTokens();
                    headers['Authorization'] = 'Bearer ' + this.token;
                    res = await fetch(this.baseUrl + endpoint, {
                        method,
                        headers,
                        body: body instanceof FormData ? body : body != null ? JSON.stringify(body) : undefined,
                        credentials: 'same-origin',
                    });
                } catch (e) {
                    this.clearToken();
                    throw new Error(e.message);
                }
            }
        }

        // Разбираем ответ
        let data = {};
        const contentType = res.headers.get('content-type') || '';
        if (contentType.includes('application/json')) {
            data = await res.json().catch(() => ({}));
        }

        if (!res.ok) {
            const raw = data.error || `Ошибка запроса (${res.status})`;
            throw new Error(this.errorMessages[raw] || raw);
        }

        return data;
    },

    get(endpoint) { return this.request(endpoint); },
    post(endpoint, body) { return this.request(endpoint, { method: 'POST', body }); },
    put(endpoint, body) { return this.request(endpoint, { method: 'PUT', body }); },
    patch(endpoint, body) { return this.request(endpoint, { method: 'PATCH', body }); },
    delete(endpoint) { return this.request(endpoint, { method: 'DELETE' }); },
    upload(endpoint, formData) { return this.request(endpoint, { method: 'POST', body: formData }); },
};

window.API = API;
