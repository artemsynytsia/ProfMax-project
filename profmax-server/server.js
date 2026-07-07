// index.js
const express = require('express');
const cors = require('cors');
const pool = require('./db.js');
require('dotenv').config();

const app = express();
const PORT = process.env.PORT || 5000;

// Мідлвари
const cors = require('cors');
app.use(cors());

app.use(express.json());

// Головна сторінка сервера
app.get('/', (req, res) => {
  res.send('Сервер магазину ProfMax успішно працює!');
});


// Ендпоінт для отримання категорій товарів
app.get('/api/categories', async (req, res) => {
  try {
    const result = await pool.query('SELECT type, display_name, markup_percent FROM category');
    res.json(result.rows);
  } catch (err) {
    console.error(err.message); 
    res.status(500).json({ error: 'Помилка сервера при отриманні категорій' });
  }
});

// Запуск сервера
app.listen(PORT, () => {
  console.log(`Сервер піднявся на порту ${PORT}. Можна робити запити.`);
});