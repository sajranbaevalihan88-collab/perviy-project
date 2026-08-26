const { query, close } = require('../server/config/database');
const bcrypt = require('bcryptjs');
const { v4: uuidv4 } = require('uuid');

async function seedDB() {
  console.log('🌱 Запуск заполнения базы данных...');
  
  try {
    // Проверяем, существует ли администратор
    const adminCheck = await query(`SELECT * FROM users WHERE email = $1`, ['admin@creativeedu.com']);
    
    if (adminCheck.rows.length === 0) {
      console.log('⏳ Создаю администратора по умолчанию...');
      const salt = await bcrypt.genSalt(10);
      const hash = await bcrypt.hash('admin123', salt);
      
      await query(
        `INSERT INTO users (id, email, username, password_hash, first_name, last_name, role_id, is_active, is_verified) 
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
        [uuidv4(), 'admin@creativeedu.com', 'admin', hash, 'Super', 'Admin', 4, true, true]
      );
      console.log('✅ Создан администратор по умолчанию (admin@creativeedu.com / admin123)');
    } else {
      console.log('ℹ️ Администратор уже существует. Пропускаю...');
    }
    
    console.log('✅ Заполнение базы данных завершено.');
  } catch (error) {
    console.error('❌ Ошибка заполнения базы данных:', error.message);
  } finally {
    await close();
    process.exit(0);
  }
}

seedDB();
