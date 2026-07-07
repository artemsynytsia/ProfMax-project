// db.js
const { Pool } = require('pg');

const pool = new Pool({
  user: 'postgres',
  host: 'localhost',
  database: 'postgres', // або 'profmax_db' (як у pgAdmin)
  password: '2023',      // ваш пароль, який ми побачили в логах
  port: 5432,
});

module.exports = pool;