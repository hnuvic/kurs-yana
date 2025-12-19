const http = require('http');
const fs = require('fs');
const path = require('path');
const url = require('url');
const bcrypt = require('bcrypt');
const { initDatabase, getDatabase } = require('./database');

const querystring = require('querystring');

const PORT = 3000;
let db = null; // Глобальная переменная для базы данных

function sendFile(filePath, res, contentType) {
  const normalizedPath = path.normalize(filePath);
  if (!normalizedPath.startsWith(path.normalize(__dirname))) {
    res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Доступ запрещен');
    return;
  }

  fs.access(normalizedPath, fs.constants.F_OK, (err) => {
    if (err) {
      console.error('Файл не найден:', normalizedPath);
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Файл не найден');
      return;
    }

    fs.readFile(normalizedPath, (readErr, content) => {
      if (readErr) {
        console.error('Ошибка чтения файла:', readErr);
        res.writeHead(500);
        res.end('Ошибка сервера');
      } else {
        res.writeHead(200, { 'Content-Type': contentType });
        res.end(content);
      }
    });
  });
}

const server = http.createServer((req, res) => {
  const reqUrl = url.parse(req.url, true);
  // Декодируем URL для правильной обработки пробелов и специальных символов
  const decodedPath = decodeURIComponent(reqUrl.pathname);
  const filePath = path.join(__dirname, decodedPath === '/' ? 'index.html' : decodedPath.slice(1));

  // Определяем Content-Type по расширению (после декодирования пути)
  const ext = path.extname(filePath).toLowerCase();
  const mimeTypes = {
    '.html': 'text/html; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.js': 'application/javascript; charset=utf-8',
    '.json': 'application/json; charset=utf-8',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.webp': 'image/webp',
    '.mp4': 'video/mp4'
  };

  // CORS заголовки
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  // Обработка OPTIONS запросов
  if (req.method === 'OPTIONS') {
    res.writeHead(200);
    res.end();
    return;
  }

  // Обработка статических файлов
  if (req.method === 'GET' && (ext in mimeTypes || decodedPath === '/')) {
    sendFile(filePath, res, mimeTypes[ext] || 'application/octet-stream');
    return;
  }

  // Регистрация пользователя
  if (reqUrl.pathname === '/api/register' && req.method === 'POST') {
    let body = '';
    req.on('data', chunk => body += chunk.toString());
    req.on('end', async () => {
      try {
        const userData = JSON.parse(body);
        
        // Проверка на существующего пользователя
        db.get(
          'SELECT id FROM users WHERE email = ? OR phone = ?',
          [userData.email, userData.phone],
          async (err, existingUser) => {
            if (err) {
              console.error('Ошибка проверки пользователя:', err);
              res.writeHead(500, { 'Content-Type': 'application/json; charset=utf-8' });
              res.end(JSON.stringify({ success: false, message: 'Ошибка сервера' }));
              return;
            }

            if (existingUser) {
              res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
              res.end(JSON.stringify({ success: false, message: 'Пользователь с таким email или телефоном уже существует' }));
              return;
            }

            // Хешируем пароль
            const hashedPassword = await bcrypt.hash(userData.password, 10);
            const userId = Date.now().toString();
            const registeredAt = new Date().toISOString();

            // Создание нового пользователя
            db.run(
              `INSERT INTO users (id, phone, email, password, gender, firstname, surname, birthdate, registeredAt)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
              [
                userId,
                userData.phone || null,
                userData.email || null,
                hashedPassword,
                userData.gender || null,
                userData.firstname || null,
                userData.surname || null,
                userData.birthdate || null,
                registeredAt
              ],
              function(insertErr) {
                if (insertErr) {
                  console.error('Ошибка регистрации:', insertErr);
                  res.writeHead(500, { 'Content-Type': 'application/json; charset=utf-8' });
                  res.end(JSON.stringify({ success: false, message: 'Ошибка регистрации' }));
                  return;
                }

                // Получаем количество пользователей
                db.get('SELECT COUNT(*) as count FROM users', [], (countErr, row) => {
                  const totalUsers = row ? row.count : 1;

                  // Красивый вывод информации о новом пользователе
                  console.log('\n');
                  console.log('═══════════════════════════════════════════════════════════');
                  console.log('   НОВЫЙ ПОЛЬЗОВАТЕЛЬ ЗАРЕГИСТРИРОВАН');
                  console.log('═══════════════════════════════════════════════════════════');
                  console.log(`  📋 ID:            ${userId}`);
                  console.log(`  📞 Телефон:       ${userData.phone || 'Не указан'}`);
                  console.log(`  📧 Почта:         ${userData.email || 'Не указана'}`);
                  console.log(`  👤 Пол:           ${userData.gender || 'Не указан'}`);
                  console.log(`  ✏️  Имя:           ${userData.firstname || 'Не указано'}`);
                  console.log(`  ✏️  Фамилия:       ${userData.surname || 'Не указана'}`);
                  console.log(`  🎂 Дата рождения: ${userData.birthdate || 'Не указана'}`);
                  console.log(`  📅 Дата регистрации: ${new Date(registeredAt).toLocaleString('ru-RU')}`);
                  console.log('═══════════════════════════════════════════════════════════');
                  console.log(`  Всего пользователей: ${totalUsers}`);
                  console.log('═══════════════════════════════════════════════════════════\n');

                  res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
                  res.end(JSON.stringify({ success: true, userId: userId, message: 'Регистрация успешна' }));
                });
              }
            );
          }
        );
      } catch (e) {
        console.error('Ошибка регистрации:', e);
        res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ success: false, message: 'Ошибка обработки данных' }));
      }
    });
    return;
  }

  // Вход пользователя
  if (reqUrl.pathname === '/api/login' && req.method === 'POST') {
    let body = '';
    req.on('data', chunk => body += chunk.toString());
    req.on('end', async () => {
      try {
        const loginData = JSON.parse(body);

        // Поиск пользователя по телефону или email
        db.get(
          'SELECT * FROM users WHERE phone = ? OR email = ?',
          [loginData.phone, loginData.phone],
          async (err, user) => {
            if (err) {
              console.error('Ошибка входа:', err);
              res.writeHead(500, { 'Content-Type': 'application/json; charset=utf-8' });
              res.end(JSON.stringify({ success: false, message: 'Ошибка сервера' }));
              return;
            }

            if (!user) {
              res.writeHead(401, { 'Content-Type': 'application/json; charset=utf-8' });
              res.end(JSON.stringify({ success: false, message: 'Неверный телефон/email или пароль' }));
              return;
            }

            // Проверка пароля
            const passwordMatch = await bcrypt.compare(loginData.password, user.password);
            if (!passwordMatch) {
              res.writeHead(401, { 'Content-Type': 'application/json; charset=utf-8' });
              res.end(JSON.stringify({ success: false, message: 'Неверный телефон/email или пароль' }));
              return;
            }

            // Удаляем пароль из ответа
            const { password, ...userWithoutPassword } = user;
            res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
            res.end(JSON.stringify({ success: true, user: userWithoutPassword, message: 'Вход выполнен успешно' }));
          }
        );
      } catch (e) {
        console.error('Ошибка входа:', e);
        res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ success: false, message: 'Ошибка обработки данных' }));
      }
    });
    return;
  }

  // Получение данных пользователя по ID
  if (reqUrl.pathname.startsWith('/api/user/') && req.method === 'GET') {
    const userId = reqUrl.pathname.split('/')[3];
    
    db.get('SELECT * FROM users WHERE id = ?', [userId], (err, user) => {
      if (err) {
        console.error('Ошибка получения пользователя:', err);
        res.writeHead(500, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ success: false, message: 'Ошибка сервера' }));
        return;
      }

      if (user) {
        const { password, ...userWithoutPassword } = user;
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ success: true, user: userWithoutPassword }));
      } else {
        res.writeHead(404, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ success: false, message: 'Пользователь не найден' }));
      }
    });
    return;
  }

  // Получение всех пользователей (для админки)
  if (reqUrl.pathname === '/api/users' && req.method === 'GET') {
    db.all('SELECT id, phone, email, gender, firstname, surname, birthdate, registeredAt FROM users', [], (err, users) => {
      if (err) {
        console.error('Ошибка получения пользователей:', err);
        res.writeHead(500, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ success: false, message: 'Ошибка сервера' }));
        return;
      }

      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ success: true, users: users }));
    });
    return;
  }

  // Создание заказа
  if (reqUrl.pathname === '/api/orders' && req.method === 'POST') {
    let body = '';
    req.on('data', chunk => body += chunk.toString());
    req.on('end', () => {
      try {
        const orderData = JSON.parse(body);
        const orderId = Date.now().toString();
        const createdAt = new Date().toISOString();

        // Создаем заказ
        db.run(
          `INSERT INTO orders (id, userId, total, deliveryPrice, finalTotal, paymentMethod, status, createdAt)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            orderId,
            orderData.userId,
            orderData.total,
            orderData.deliveryPrice || 0,
            orderData.finalTotal,
            orderData.paymentMethod,
            'pending',
            createdAt
          ],
          function(insertErr) {
            if (insertErr) {
              console.error('Ошибка создания заказа:', insertErr);
              res.writeHead(500, { 'Content-Type': 'application/json; charset=utf-8' });
              res.end(JSON.stringify({ success: false, message: 'Ошибка создания заказа' }));
              return;
            }

            // Добавляем элементы заказа
            const items = orderData.items || [];
            let itemsInserted = 0;
            let hasError = false;

            if (items.length === 0) {
              res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
              res.end(JSON.stringify({ success: true, orderId: orderId, message: 'Заказ создан' }));
              return;
            }

            items.forEach((item) => {
              const itemId = Date.now().toString() + Math.random().toString(36).substr(2, 9);
              db.run(
                `INSERT INTO order_items (id, orderId, productId, productName, productImage, size, color, price, quantity)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
                [
                  itemId,
                  orderId,
                  item.id || null,
                  item.name,
                  item.image || null,
                  item.size || null,
                  item.color || null,
                  parseFloat(item.price.toString().replace(/\s/g, '')) || 0,
                  item.quantity || 1
                ],
                function(itemErr) {
                  if (itemErr) {
                    console.error('Ошибка добавления элемента заказа:', itemErr);
                    hasError = true;
                  }
                  itemsInserted++;
                  
                  if (itemsInserted === items.length) {
                    if (hasError) {
                      res.writeHead(500, { 'Content-Type': 'application/json; charset=utf-8' });
                      res.end(JSON.stringify({ success: false, message: 'Ошибка создания заказа' }));
                    } else {
                      // Получаем информацию о пользователе
                      db.get('SELECT firstname, surname, phone, email FROM users WHERE id = ?', [orderData.userId], (userErr, user) => {
                        if (userErr) {
                          console.error('Ошибка получения данных пользователя:', userErr);
                        }

                        // Красивый вывод информации о заказе
                        console.log('\n');
                        console.log('═══════════════════════════════════════════════════════════');
                        console.log('  🛒 НОВЫЙ ЗАКАЗ СОЗДАН');
                        console.log('═══════════════════════════════════════════════════════════');
                        console.log(`  📋 Номер заказа:    #${orderId}`);
                        
                        if (user) {
                          const userName = `${user.firstname || ''} ${user.surname || ''}`.trim() || 'Не указано';
                          console.log(`  👤 Покупатель:       ${userName}`);
                          console.log(`  📞 Телефон:          ${user.phone || 'Не указан'}`);
                          console.log(`  📧 Email:            ${user.email || 'Не указан'}`);
                        } else {
                          console.log(`  👤 Покупатель:       ID ${orderData.userId}`);
                        }
                        
                        console.log('  ───────────────────────────────────────────────────────');
                        console.log('  📦 ТОВАРЫ В ЗАКАЗЕ:');
                        
                        items.forEach((item, index) => {
                          const itemPrice = parseFloat(item.price.toString().replace(/\s/g, '')) || 0;
                          const itemTotal = itemPrice * (item.quantity || 1);
                          console.log(`     ${index + 1}. ${item.name || 'Товар без названия'}`);
                          if (item.size) console.log(`        Размер: ${item.size}`);
                          if (item.color) console.log(`        Цвет: ${item.color}`);
                          console.log(`        Цена: ${itemPrice.toLocaleString('ru-RU')} руб × ${item.quantity || 1} = ${itemTotal.toLocaleString('ru-RU')} руб`);
                        });
                        
                        console.log('  ───────────────────────────────────────────────────────');
                        console.log(`  💰 Сумма товаров:    ${orderData.total.toLocaleString('ru-RU')} руб`);
                        console.log(`  🚚 Доставка:        ${orderData.deliveryPrice.toLocaleString('ru-RU')} руб`);
                        console.log(`  💵 ИТОГО:            ${orderData.finalTotal.toLocaleString('ru-RU')} руб`);
                        
                        const paymentMethods = {
                          'card': 'Банковская карта',
                          'cash': 'Наличные при получении',
                          'online': 'Онлайн-платеж',
                          'installment': 'Рассрочка'
                        };
                        console.log(`  💳 Способ оплаты:    ${paymentMethods[orderData.paymentMethod] || orderData.paymentMethod}`);
                        console.log(`  📅 Дата заказа:      ${new Date(createdAt).toLocaleString('ru-RU')}`);
                        console.log('═══════════════════════════════════════════════════════════\n');

                        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
                        res.end(JSON.stringify({ success: true, orderId: orderId, message: 'Заказ создан успешно' }));
                      });
                    }
                  }
                }
              );
            });
          }
        );
      } catch (e) {
        console.error('Ошибка создания заказа:', e);
        res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ success: false, message: 'Ошибка обработки данных' }));
      }
    });
    return;
  }

  // Получение заказов пользователя
  if (reqUrl.pathname.startsWith('/api/orders/user/') && req.method === 'GET') {
    const userId = reqUrl.pathname.split('/')[4];
    
    db.all(
      `SELECT o.*, 
              GROUP_CONCAT(oi.productName || ' (x' || oi.quantity || ')') as items_summary
       FROM orders o
       LEFT JOIN order_items oi ON o.id = oi.orderId
       WHERE o.userId = ?
       GROUP BY o.id
       ORDER BY o.createdAt DESC`,
      [userId],
      (err, orders) => {
        if (err) {
          console.error('Ошибка получения заказов:', err);
          res.writeHead(500, { 'Content-Type': 'application/json; charset=utf-8' });
          res.end(JSON.stringify({ success: false, message: 'Ошибка сервера' }));
          return;
        }

        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ success: true, orders: orders }));
      }
    );
    return;
  }

  // Получение деталей заказа
  if (reqUrl.pathname.startsWith('/api/orders/') && req.method === 'GET') {
    const orderId = reqUrl.pathname.split('/')[3];
    
    db.get('SELECT * FROM orders WHERE id = ?', [orderId], (err, order) => {
      if (err) {
        console.error('Ошибка получения заказа:', err);
        res.writeHead(500, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ success: false, message: 'Ошибка сервера' }));
        return;
      }

      if (!order) {
        res.writeHead(404, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ success: false, message: 'Заказ не найден' }));
        return;
      }

      // Получаем элементы заказа
      db.all('SELECT * FROM order_items WHERE orderId = ?', [orderId], (itemsErr, items) => {
        if (itemsErr) {
          console.error('Ошибка получения элементов заказа:', itemsErr);
          res.writeHead(500, { 'Content-Type': 'application/json; charset=utf-8' });
          res.end(JSON.stringify({ success: false, message: 'Ошибка сервера' }));
          return;
        }

        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ success: true, order: { ...order, items: items } }));
      });
    });
    return;
  }

  // 404 для всего остального
  res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
  res.end('Not Found');
});

// Инициализация базы данных и запуск сервера
initDatabase()
  .then((database) => {
    db = database;
    server.listen(PORT, () => {
      console.log('\n');
      console.log('═══════════════════════════════════════════════════════════');
      console.log('  🟢 СЕРВЕР УСПЕШНО ЗАПУЩЕН');
      console.log('═══════════════════════════════════════════════════════════');
      console.log(`  🌐 URL:              http://localhost:${PORT}`);
      console.log(`  💾 База данных:       database.sqlite`);
      console.log('═══════════════════════════════════════════════════════════');
      console.log('  💡 Ожидание регистрации новых пользователей...');
      console.log('  💡 Для остановки сервера нажмите Ctrl+C');
      console.log('═══════════════════════════════════════════════════════════\n');
    });
  })
  .catch((err) => {
    console.error('❌ Ошибка инициализации базы данных:', err);
    process.exit(1);
  });
