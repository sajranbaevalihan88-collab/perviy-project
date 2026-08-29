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
 * Выполнить запрос с параметрами ($1, $2, ... — нативный синтаксис PostgreSQL).
 */
async function query(text, params = []) {
  const db = getPool();
  try {
    const result = await db.query(text, params);
    return { rows: result.rows, rowCount: result.rowCount };
  } catch (err) {
    console.error('[БД] Ошибка запроса:', err.message);
    console.error('[БД] Запрос:', text.substring(0, 200));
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
