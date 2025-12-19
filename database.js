const sqlite3 = require('sqlite3').verbose();
const path = require('path');
const fs = require('fs');
const bcrypt = require('bcrypt');

const DB_PATH = path.join(__dirname, 'database.sqlite');

// Создание и инициализация базы данных
function initDatabase() {
  return new Promise((resolve, reject) => {
    const db = new sqlite3.Database(DB_PATH, (err) => {
      if (err) {
        console.error('Ошибка подключения к базе данных:', err);
        reject(err);
        return;
      }
      console.log('Подключение к базе данных SQLite установлено');
    });

    // Включаем поддержку внешних ключей
    db.run('PRAGMA foreign_keys = ON');

    // Создание таблиц
    db.serialize(() => {
      // Таблица пользователей
      db.run(`
        CREATE TABLE IF NOT EXISTS users (
          id TEXT PRIMARY KEY,
          phone TEXT UNIQUE,
          email TEXT UNIQUE,
          password TEXT NOT NULL,
          gender TEXT,
          firstname TEXT,
          surname TEXT,
          birthdate TEXT,
          registeredAt TEXT NOT NULL
        )
      `, (err) => {
        if (err) {
          console.error('Ошибка создания таблицы users:', err);
        } else {
          console.log('Таблица users создана');
        }
      });

      // Таблица товаров
      db.run(`
        CREATE TABLE IF NOT EXISTS products (
          id TEXT PRIMARY KEY,
          name TEXT NOT NULL,
          description TEXT,
          price REAL NOT NULL,
          image TEXT,
          category TEXT,
          size TEXT,
          color TEXT,
          stock INTEGER DEFAULT 0,
          createdAt TEXT NOT NULL,
          updatedAt TEXT
        )
      `, (err) => {
        if (err) {
          console.error('Ошибка создания таблицы products:', err);
        } else {
          console.log('Таблица products создана');
        }
      });

      // Таблица заказов
      db.run(`
        CREATE TABLE IF NOT EXISTS orders (
          id TEXT PRIMARY KEY,
          userId TEXT NOT NULL,
          total REAL NOT NULL,
          deliveryPrice REAL DEFAULT 0,
          finalTotal REAL NOT NULL,
          paymentMethod TEXT NOT NULL,
          status TEXT DEFAULT 'pending',
          createdAt TEXT NOT NULL,
          FOREIGN KEY (userId) REFERENCES users(id)
        )
      `, (err) => {
        if (err) {
          console.error('Ошибка создания таблицы orders:', err);
        } else {
          console.log('Таблица orders создана');
        }
      });

      // Таблица элементов заказа
      db.run(`
        CREATE TABLE IF NOT EXISTS order_items (
          id TEXT PRIMARY KEY,
          orderId TEXT NOT NULL,
          productId TEXT,
          productName TEXT NOT NULL,
          productImage TEXT,
          size TEXT,
          color TEXT,
          price REAL NOT NULL,
          quantity INTEGER NOT NULL,
          FOREIGN KEY (orderId) REFERENCES orders(id) ON DELETE CASCADE
        )
      `, (err) => {
        if (err) {
          console.error('Ошибка создания таблицы order_items:', err);
        } else {
          console.log('Таблица order_items создана');
        }
      });

      // Миграция данных из users.json, если файл существует
      migrateUsersFromJSON(db, () => {
        resolve(db);
      });
    });
  });
}

// Миграция пользователей из JSON файла
function migrateUsersFromJSON(db, callback) {
  const usersFile = path.join(__dirname, 'users.json');
  
  if (!fs.existsSync(usersFile)) {
    console.log('Файл users.json не найден, пропускаем миграцию');
    callback();
    return;
  }

  try {
    const usersData = JSON.parse(fs.readFileSync(usersFile, 'utf8'));
    
    if (!Array.isArray(usersData) || usersData.length === 0) {
      console.log('Файл users.json пуст, пропускаем миграцию');
      callback();
      return;
    }

    console.log(`\nНачинаем миграцию ${usersData.length} пользователей из users.json...`);

    let migrated = 0;
    let skipped = 0;

    usersData.forEach((user, index) => {
      // Проверяем, существует ли пользователь
      db.get('SELECT id FROM users WHERE id = ?', [user.id], (err, row) => {
        if (err) {
          console.error(`Ошибка при проверке пользователя ${user.id}:`, err);
          skipped++;
          checkComplete();
          return;
        }

        if (row) {
          // Пользователь уже существует
          skipped++;
          checkComplete();
          return;
        }

        // Хешируем пароль
        bcrypt.hash(user.password || 'default', 10, (hashErr, hash) => {
          if (hashErr) {
            console.error(`Ошибка хеширования пароля для пользователя ${user.id}:`, hashErr);
            skipped++;
            checkComplete();
            return;
          }

          // Вставляем пользователя
          db.run(
            `INSERT INTO users (id, phone, email, password, gender, firstname, surname, birthdate, registeredAt)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
              user.id,
              user.phone || null,
              user.email || null,
              hash,
              user.gender || null,
              user.firstname || null,
              user.surname || null,
              user.birthdate || null,
              user.registeredAt || new Date().toISOString()
            ],
            function(insertErr) {
              if (insertErr) {
                console.error(`Ошибка при вставке пользователя ${user.id}:`, insertErr);
                skipped++;
              } else {
                migrated++;
                console.log(`Мигрирован пользователь: ${user.firstname || user.email || user.phone}`);
              }
              checkComplete();
            }
          );
        });
      });
    });

    function checkComplete() {
      if (migrated + skipped === usersData.length) {
        console.log(`\nМиграция завершена: ${migrated} мигрировано, ${skipped} пропущено`);
        callback();
      }
    }
  } catch (error) {
    console.error('Ошибка при чтении users.json:', error);
    callback();
  }
}

// Получить подключение к базе данных
function getDatabase() {
  return new Promise((resolve, reject) => {
    if (fs.existsSync(DB_PATH)) {
      const db = new sqlite3.Database(DB_PATH, (err) => {
        if (err) {
          reject(err);
        } else {
          resolve(db);
        }
      });
    } else {
      initDatabase().then(resolve).catch(reject);
    }
  });
}

// Закрыть подключение к базе данных
function closeDatabase(db) {
  return new Promise((resolve, reject) => {
    if (db) {
      db.close((err) => {
        if (err) {
          reject(err);
        } else {
          resolve();
        }
      });
    } else {
      resolve();
    }
  });
}

// Если файл запущен напрямую, инициализируем БД
if (require.main === module) {
  initDatabase()
    .then((db) => {
      console.log('\nБаза данных успешно инициализирована!');
      closeDatabase(db);
    })
    .catch((err) => {
      console.error('Ошибка инициализации базы данных:', err);
      process.exit(1);
    });
}

module.exports = {
  initDatabase,
  getDatabase,
  closeDatabase
};

