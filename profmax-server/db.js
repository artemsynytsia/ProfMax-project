const { Pool } = require('pg');

const pool = new Pool({
  host:     process.env.DB_HOST     || 'localhost',
  port:     process.env.DB_PORT     || 5432,
  database: process.env.DB_NAME     || 'profmax',
  user:     process.env.DB_USER     || 'postgres',
  password: process.env.DB_PASSWORD || '',
 
  max: 10,
});


pool.connect((err, client, release) => {
  if (err) {                  
    console.error('Помилка підключення до PostgreSQL:', err.message);
  } else {
    console.log('PostgreSQL підключено успішно');
    release();
  }
});

module.exports = pool;