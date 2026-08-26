/**
 * CreativeEdu — обёртка над базой данных SQLite
 */
const sqlite3 = require('sqlite3').verbose();
const { open } = require('sqlite');
const path = require('path');
const config = require('./env');

let dbPromise = null;

async function getDb() {
  if (!dbPromise) {
    dbPromise = open({
      filename: path.join(__dirname, '../../database/creativeedu.sqlite'),
      driver: sqlite3.Database
    });
  }
  return dbPromise;
}

/**
 * Выполнить запрос с параметрами.
 * Для SQLite заменяем PostgreSQL-синтаксис $1, $2 на ?, ?.
 */
async function query(text, params = []) {
  const db = await getDb();

  // Заменяем плейсхолдеры $1, $2 на ?
  let sqliteText = text.replace(/\$\d+/g, '?');
  // Заменяем NOW() на CURRENT_TIMESTAMP
  sqliteText = sqliteText.replace(/\bNOW\(\)/g, "CURRENT_TIMESTAMP");
  // ILIKE превращаем в LIKE (в SQLite LIKE нечувствителен к регистру по умолчанию)
  sqliteText = sqliteText.replace(/\bILIKE\b/gi, 'LIKE');

  const isSelect = sqliteText.trim().toUpperCase().startsWith('SELECT') || sqliteText.trim().toUpperCase().startsWith('PRAGMA');
  const isInsertWithReturning = sqliteText.trim().toUpperCase().startsWith('INSERT') && sqliteText.toUpperCase().includes('RETURNING');

  try {
    if (isSelect || isInsertWithReturning) {
      // Для SELECT и INSERT ... RETURNING возвращаем строки
      const rows = await db.all(sqliteText, params);
      return { rows, rowCount: rows.length };
    } else {
      // Для остальных запросов возвращаем количество изменённых строк
      const result = await db.run(sqliteText, params);
      return { rows: [], rowCount: result.changes, lastID: result.lastID };
    }
  } catch (err) {
    console.error('[БД] Ошибка запроса:', err.message);
    console.error('[БД] Запрос:', sqliteText.substring(0, 200));
    throw err;
  }
}

/**
 * Получить клиент для транзакций.
 * SQLite обрабатывает запросы последовательно, поэтому имитируем интерфейс пула.
 */
async function getClient() {
  const db = await getDb();
  return {
    query: async (text, params) => query(text, params),
    release: () => {} // пустая операция для совместимости
  };
}

/**
 * Выполнить код внутри транзакции
 */
async function transaction(callback) {
  const db = await getDb();
  try {
    await db.run('BEGIN TRANSACTION');
    const client = await getClient();
    const result = await callback(client);
    await db.run('COMMIT');
    return result;
  } catch (err) {
    await db.run('ROLLBACK');
    throw err;
  }
}

/**
 * Проверка подключения к базе данных
 */
async function testConnection() {
  try {
    await query("SELECT 1 AS current_time");
    console.log(`[БД] SQLite успешно подключена`);
    return true;
  } catch (err) {
    console.error('[БД] Ошибка подключения:', err.message);
    return false;
  }
}

/**
 * Корректное закрытие соединения
 */
async function close() {
  if (dbPromise) {
    console.log('[БД] Закрываю соединение SQLite...');
    const db = await dbPromise;
    await db.close();
    console.log('[БД] Соединение SQLite закрыто');
    dbPromise = null;
  }
}

module.exports = {
  getDb,
  query,
  getClient,
  transaction,
  testConnection,
  close,
};
