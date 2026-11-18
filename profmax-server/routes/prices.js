// ============================================================
//   routes/prices.js — Розрахунок динамічної ціни замовлення
// ============================================================
const router = require('express').Router();
const pool   = require('../db');
const auth   = require('../middleware/auth');
const { requireUahOrder } = require('./currency');

// ─── РОЗРАХУНОК ЦІНИ ПІСЛЯ ЗАМІРУ (Для Менеджера/Робітника) ────
// Тіло запиту: 
// { 
//   service_cost: 1500, 
//   items_calculations: [
//     { product_id: 1, markup_percentage: 15, custom_price: null }, // розрахунок за м2 + націнка
//     { product_id: 2, markup_percentage: 0, custom_price: 500 }   // менеджер ввів ціну вручну (якщо в БД було 0)
//   ] 
// }
// PUT /api/prices/:orderId/calculate
router.put('/:orderId/calculate', auth, async (req, res, next) => {
  const client = await pool.connect();
  try {
    if (req.user.role === 'customer') {
      return res.status(403).json({ error: 'Доступ заборонено' });
    }

    await client.query('BEGIN');
    const { orderId } = req.params;
    await client.query('SELECT id FROM "order" WHERE id=$1 FOR UPDATE', [orderId]);
    await requireUahOrder(client, orderId);
    const { service_cost, items_calculations } = req.body; 

    // 1. Отримуємо товари в замовленні разом із їхніми базовими цінами за м2/шт з таблиці product
    // Припускаємо, що в order_item є поля: width (ширина в м), height (висота в м), quantity (кількість)
    const { rows: orderItems } = await client.query(
      `SELECT oi.product_id, oi.quantity, oi.width, oi.height, p.sale_price as base_unit_price 
       FROM order_item oi
       JOIN product p ON oi.product_id = p.id
       WHERE oi.order_id = $1`, 
      [orderId]
    );

    if (!orderItems.length) {
      await client.query('ROLLBACK');
      return res.status(404).json({ error: 'Товари у замовленні не знайдені' });
    }

    // Створюємо карту налаштувань розрахунку від менеджера для зручного пошуку
    const calcMap = Object.fromEntries(
      (items_calculations || []).map(c => [c.product_id, c])
    );

    let productsTotalWithMarkup = 0;

    // 2. Динамічний прорахунок кожної позиції
    for (const item of orderItems) {
      const managerSettings = calcMap[item.product_id] || {};
      const markupPercent = parseFloat(managerSettings.markup_percentage || 0);
      const markupMultiplier = 1 + (markupPercent / 100);
      
      let itemFinalPrice = 0;

      // Логіка визначення ціни:
      if (managerSettings.custom_price !== undefined && managerSettings.custom_price !== null) {
        // А) Менеджер ввів фіксовану ціну вручну на місці
        itemFinalPrice = parseFloat(managerSettings.custom_price);
      } else {
        // Б) Автоматичний розрахунок за квадратні метри (якщо задані ширина і висота)
        const basePrice = parseFloat(item.base_unit_price || 0);
        
        if (item.width && item.height) {
          const area = parseFloat(item.width) * parseFloat(item.height); // площа в м2
          itemFinalPrice = basePrice * area * markupMultiplier;
        } else {
          // Якщо габаритів немає, рахуємо просто як за штуку
          itemFinalPrice = basePrice * markupMultiplier;
        }
      }

      // Додаємо до загальної суми (ціна за одиницю * кількість конструкцій)
      productsTotalWithMarkup += itemFinalPrice * item.quantity;

      // Оновлюємо фінальну ціну одиниці товару в замовленні
      await client.query(
        `UPDATE order_item 
         SET price = $1 
         WHERE order_id = $2 AND product_id = $3`,
        [itemFinalPrice, orderId, item.product_id]
      );
    }

    // Фінальна сума = Товари + Монтаж (service_cost)
    const finalOrderAmount = productsTotalWithMarkup + parseFloat(service_cost || 0);

    // 3. Оновлюємо загальну суму замовлення
    await client.query(
      `UPDATE "order" 
       SET total_amount = $1, status = 'calculated' 
       WHERE id = $2`,
      [finalOrderAmount, orderId]
    );

    // 4. Записуємо вартість монтажних робіт
    await client.query(
      `UPDATE installation_request 
       SET service_cost = $1 
       WHERE order_id = $2`,
      [service_cost, orderId]
    );

    await client.query('COMMIT');
    res.json({ 
      message: 'Ціну успішно прораховано за новою динамічною логікою', 
      finalAmount: finalOrderAmount 
    });
  } catch (err) {
    await client.query('ROLLBACK');
    next(err);
  } finally {
    client.release();
  }
});

module.exports = router;
