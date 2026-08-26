/**
 * CreativeEdu — основной модуль приложения.
 * Тема, шапка, анимации появления, уведомления, компоненты.
 */

const App = {
  // Экранирование HTML-символов для защиты от XSS
  escapeHtml(str) {
    if (str == null) return '';
    const div = document.createElement('div');
    div.appendChild(document.createTextNode(String(str)));
    return div.innerHTML;
  },

  init() {
    this.initTheme();
    this.initNavbar();
    this.initRevealAnimations();
    this.initSmoothScroll();
    document.body.classList.add('page-enter-active');
  },

  // ── Переключение темы ──
  initTheme() {
    const saved = localStorage.getItem('theme') || 'dark';
    document.documentElement.setAttribute('data-theme', saved);
    const toggle = document.getElementById('theme-toggle');
    if (toggle) {
      toggle.addEventListener('click', () => {
        const current = document.documentElement.getAttribute('data-theme');
        const next = current === 'dark' ? 'light' : 'dark';
        document.documentElement.setAttribute('data-theme', next);
        localStorage.setItem('theme', next);
        toggle.innerHTML = next === 'dark' ? '☀️' : '🌙';
      });
    }
  },

  // ── Шапка: прокрутка и мобильное меню ──
  initNavbar() {
    const navbar = document.querySelector('.navbar');
    const toggle = document.querySelector('.navbar-toggle');
    const links = document.querySelector('.navbar-links');

    if (navbar) {
      window.addEventListener('scroll', () => {
        navbar.classList.toggle('scrolled', window.scrollY > 50);
      });
    }
    if (toggle && links) {
      toggle.addEventListener('click', () => {
        toggle.classList.toggle('active');
        links.classList.toggle('open');
      });
    }
  },

  // ── Анимации появления при прокрутке ──
  initRevealAnimations() {
    const observer = new IntersectionObserver((entries) => {
      entries.forEach(entry => {
        if (entry.isIntersecting) {
          entry.target.classList.add('visible');
          observer.unobserve(entry.target);
        }
      });
    }, { threshold: 0.1, rootMargin: '0px 0px -50px 0px' });

    document.querySelectorAll('.reveal, .reveal-left, .reveal-right, .reveal-scale, .stagger').forEach(el => observer.observe(el));
  },

  // ── Плавная прокрутка по якорным ссылкам ──
  initSmoothScroll() {
    document.querySelectorAll('a[href^="#"]').forEach(a => {
      a.addEventListener('click', (e) => {
        e.preventDefault();
        const target = document.querySelector(a.getAttribute('href'));
        if (target) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
    });
  },

  // ── Всплывающие уведомления ──
  toast(message, type = 'info', duration = 4000) {
    let container = document.querySelector('.toast-container');
    if (!container) { container = document.createElement('div'); container.className = 'toast-container'; document.body.appendChild(container); }
    const toast = document.createElement('div');
    toast.className = `toast toast-${type}`;
    const icons = { success: '✓', error: '✕', info: 'ℹ', warning: '⚠' };
    toast.innerHTML = `<span style="font-size:1.2em">${icons[type] || ''}</span><span>${message}</span>`;
    container.appendChild(toast);
    setTimeout(() => { toast.style.opacity = '0'; toast.style.transform = 'translateX(100px)'; toast.style.transition = 'all 0.3s'; setTimeout(() => toast.remove(), 300); }, duration);
  },

  // ── Модальное окно ──
  openModal(id) {
    const modal = document.getElementById(id);
    if (modal) modal.classList.add('active');
  },
  closeModal(id) {
    const modal = document.getElementById(id);
    if (modal) modal.classList.remove('active');
  },

  // ── Анимированные счётчики ──
  animateCounters() {
    document.querySelectorAll('[data-count]').forEach(el => {
      const target = parseInt(el.getAttribute('data-count'));
      const duration = 2000;
      const step = target / (duration / 16);
      let current = 0;
      const timer = setInterval(() => {
        current += step;
        if (current >= target) { current = target; clearInterval(timer); }
        el.textContent = Math.floor(current).toLocaleString();
      }, 16);
    });
  },

  // ── Проверка статуса авторизации ──
  isLoggedIn() { return !!localStorage.getItem('accessToken'); },
  
  getUser() {
    try { return JSON.parse(localStorage.getItem('user')); } catch { return null; }
  },

  logout() {
    API.post('/auth/logout').catch(() => {});
    API.clearToken();
    localStorage.removeItem('user');
    window.location.href = 'login.html';
  }
};

document.addEventListener('DOMContentLoaded', () => App.init());
window.App = App;


