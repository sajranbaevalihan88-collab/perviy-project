/**
 * CreativeEdu — фоновая задача очистки
 * Периодически удаляет просроченные сессии, старые логи и лишние данные
 * 
 * Можно запустить напрямую: node server/jobs/cleanup.js
 * Или вызывать программно из app.js
 */
const db = require('../config/database');

// Удаление просроченных и отозванных сессий
async function cleanupSessions() {
  try {
    const result = await db.query(
      `DELETE FROM sessions WHERE is_revoked = TRUE OR expires_at < NOW() - INTERVAL '1 day'`
    );
    console.log(`[ОЧИСТКА] Удалено просроченных сессий: ${result.rowCount || 0}`);
    return result.rowCount || 0;
  } catch (err) {
    console.error('[ОЧИСТКА] Ошибка очистки сессий:', err.message);
    return 0;
  }
}

// Удаление старых логов активности (старше 90 дней)
async function cleanupActivityLogs() {
  try {
    const result = await db.query(
      `DELETE FROM activity_logs WHERE created_at < NOW() - INTERVAL '90 days'`
    );
    console.log(`[ОЧИСТКА] Удалено старых логов активности: ${result.rowCount || 0}`);
    return result.rowCount || 0;
  } catch (err) {
    console.error('[ОЧИСТКА] Ошибка очистки логов активности:', err.message);
    return 0;
  }
}

// Удаление старых логов безопасности (старше 180 дней)
async function cleanupSecurityLogs() {
  try {
    const result = await db.query(
      `DELETE FROM security_logs WHERE created_at < NOW() - INTERVAL '180 days'`
    );
    console.log(`[ОЧИСТКА] Удалено старых логов безопасности: ${result.rowCount || 0}`);
    return result.rowCount || 0;
  } catch (err) {
    console.error('[ОЧИСТКА] Ошибка очистки логов безопасности:', err.message);
    return 0;
  }
}

// Запуск всех задач очистки
async function runCleanup() {
  console.log('[ОЧИСТКА] Запуск очистки...');
  const sessions = await cleanupSessions();
  const activityLogs = await cleanupActivityLogs();
  const securityLogs = await cleanupSecurityLogs();
  console.log(`[ОЧИСТКА] Готово. Удалено: сессий — ${sessions}, логов активности — ${activityLogs}, логов безопасности — ${securityLogs}`);
  return { sessions, activityLogs, securityLogs };
}

// Планировщик: очистка каждые 6 часов
function scheduleCleanup() {
  const SIX_HOURS = 6 * 60 * 60 * 1000;
  // Первый запуск через 30 секунд после старта, чтобы БД успела подключиться
  setTimeout(() => runCleanup().catch(console.error), 30000);
  // Затем каждые 6 часов
  setInterval(() => runCleanup().catch(console.error), SIX_HOURS);
  console.log('[ОЧИСТКА] Очистка запланирована каждые 6 часов');
}

module.exports = { runCleanup, scheduleCleanup, cleanupSessions, cleanupActivityLogs, cleanupSecurityLogs };

// Запуск как отдельного скрипта
if (require.main === module) {
  runCleanup().then(() => {
    db.close();
    process.exit(0);
  }).catch(err => {
    console.error(err);
    process.exit(1);
  });
}
