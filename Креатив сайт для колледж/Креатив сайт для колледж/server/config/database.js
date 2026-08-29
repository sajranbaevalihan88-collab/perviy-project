/**
 * CreativeEdu — обёртка над базой данных PostgreSQL
 */
const { Pool } = require('pg');

let pool = null;

function getPool() {
  if (!pool) {
    pool = new Pool({
      connectionString: process.env.DATABASE_URL,
      ssl: process.env.DATABASE_SSL === 'false' ? false : { rejectUnauthorized: false }
    });
  }
  return pool;
}

/**
 * Часть кода была изначально написана под SQLite и использует функцию
 * datetime('now' [, модификатор]). Транслируем такие вызовы в
 * эквивалентный синтаксис PostgreSQL, не трогая остальной SQL.
 *
 *   datetime('now')                 -> NOW()
 *   datetime('now', '+7 days')      -> (NOW() + INTERVAL '7 days')
 *   datetime('now', '-30 days')     -> (NOW() - INTERVAL '30 days')
 *   datetime('now', $5)             -> (NOW() + ($5)::interval)  — параметр
 *                                       должен быть строкой вида '7 days'
 *                                       или '-7 days'
 */
function translateSqliteDatetime(text) {
  let translated = text.replace(/datetime\(\s*'now'\s*\)/gi, 'NOW()');

  // datetime('now', '+N unit') / datetime('now', '-N unit')
  translated = translated.replace(
    /datetime\(\s*'now'\s*,\s*'([+-]?\d+)\s+(\w+)'\s*\)/gi,
    (_, amount, unit) => {
      const sign = amount.trim().startsWith('-') ? '-' : '+';
      const num = amount.replace(/^[+-]/, '');
      return `(NOW() ${sign} INTERVAL '${num} ${unit}')`;
    }
  );

  // datetime('now', $N) — модификатор приходит как параметр запроса
  translated = translated.replace(
    /datetime\(\s*'now'\s*,\s*(\$\d+)\s*\)/gi,
    (_, placeholder) => `(NOW() + (${placeholder})::interval)`
  );

  return translated;
}

/**
 * Код местами сравнивает булевы SQLite-колонки (хранившиеся как 0/1)
 * напрямую с целыми числами, что PostgreSQL не допускает для BOOLEAN.
 * Переводим такие сравнения в TRUE/FALSE.
 */
const BOOLEAN_COLUMNS = [
  'is_revoked', 'is_active', 'is_verified', 'is_public', 'is_read',
  'is_featured', 'is_edited', 'is_correct', 'is_published', 'is_system',
  'completed',
];

function translateBooleanComparisons(text) {
  let translated = text;
  for (const col of BOOLEAN_COLUMNS) {
    const re = new RegExp(`\\b${col}\\s*=\\s*(0|1)\\b`, 'gi');
    translated = translated.replace(re, (_, val) => `${col} = ${val === '1' ? 'TRUE' : 'FALSE'}`);
  }
  return translated;
}

/**
 * Выполнить запрос с параметрами ($1, $2, ... — нативный синтаксис PostgreSQL).
 */
async function query(text, params = []) {
  const db = getPool();
  const pgText = translateBooleanComparisons(translateSqliteDatetime(text));
  try {
    const result = await db.query(pgText, params);
    return { rows: result.rows, rowCount: result.rowCount };
  } catch (err) {
    console.error('[БД] Ошибка запроса:', err.message);
    console.error('[БД] Запрос:', pgText.substring(0, 200));
    throw err;
  }
}

/**
 * Получить клиент для транзакций (реальный клиент пула pg).
 */
async function getClient() {
  const db = getPool();
  const client = await db.connect();
  const originalRelease = client.release.bind(client);
  client.release = () => originalRelease();
  return client;
}

/**
 * Выполнить код внутри транзакции
 */
async function transaction(callback) {
  const client = await getClient();
  try {
    await client.query('BEGIN');
    const result = await callback(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

/**
 * Проверка подключения к базе данных
 */
async function testConnection() {
  try {
    await query('SELECT 1 AS current_time');
    console.log('[БД] PostgreSQL успешно подключена');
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
  if (pool) {
    console.log('[БД] Закрываю соединение PostgreSQL...');
    await pool.end();
    console.log('[БД] Соединение PostgreSQL закрыто');
    pool = null;
  }
}

module.exports = {
  getDb: getPool,
  query,
  getClient,
  transaction,
  testConnection,
  close,
};
