const fs = require('fs');
const path = require('path');
const { getDb, close } = require('../server/config/database');

async function initDB() {
  console.log('⏳ Запуск инициализации базы данных...');

  try {
    const schemaPath = path.join(__dirname, 'schema.sql');
    const sql = fs.readFileSync(schemaPath, 'utf8');

    console.log('⏳ Выполняю schema.sql...');
    const db = getDb();
    await db.query(sql);

    console.log('✅ База данных успешно инициализирована.');
  } catch (error) {
    console.error('❌ Ошибка инициализации базы данных:', error.message);
    process.exitCode = 1;
  } finally {
    await close();
  }
}

initDB();
