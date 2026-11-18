const { Pool } = require('pg');

const config = {
  host:     process.env.DB_HOST     || 'localhost',
  port:     process.env.DB_PORT     || 5432,
  database: process.env.DB_DATABASE || 'profmax',
  user:     process.env.DB_USER     || 'postgres',
  password: process.env.DB_PASSWORD || '',

  max: 10,
};

const pool = new Pool(config);

pool.connect((err, client, release) => {
  if (err) {
    console.error('Помилка підключення до PostgreSQL:', err.message);
    return;
  }

  // Кажемо ВГОЛОС, до якої саме бази підключились.
  //
  // На цій машині їх дві — рідна на 5432 з робочими даними й
  // контейнерна на 5433 зі знімком для перевірки розгортання, — і поки
  // застосунок мовчав, відрізнити їх можна було тільки за тим, що
  // каталог раптом порожній. Один рядок у журналі знімає це питання
  // назавжди.
  console.log(`PostgreSQL: ${config.host}:${config.port}/${config.database}`);
  release();
});

module.exports = pool;
