// ============================================================
//  routes/measuredSizes.js — розміри, зняті на місці
//
//  Одна логіка на дві ролі, як і в quote.js. Міряє зазвичай майстер, але
//  вписати розміри має і менеджер: половину замовлень уточнюють у
//  дзвінку, і змушувати його для цього шукати майстра означало б
//  тримати дані в чужій голові.
//
//  Поле ОДНЕ й текстове. Спокуса розписати його колонками (ширина,
//  висота, глибина чверті, вал, короб) не годиться: набір характеристик
//  у ролети, сітки й дверей різний, і кожен новий товар у прайсі
//  вимагав би міграції. Тут пише жива людина для живої людини.
//
//  Хто вписав останнім — видно з журналу: подія sizes_set несе
//  actor_role та actor_id, так само як quote_set.
// ============================================================

const pool = require('../db');
const { EVENT, logEvent } = require('./orderEvents');
const { emitRequestUpdated } = require('../sockets/chat');
const { sendToManagers } = require('../push');
const { requestUpdated } = require('../pushPayloads');

/** Скільки тексту приймаємо. Це опис отвору, а не листування. */
const MAX_LENGTH = 2000;

/**
 * Обробник PATCH .../orders/:id/sizes для обох ролей.
 *
 * Тіло: { sizes }. Порожній рядок — це СТИРАННЯ, а не «не міняти»: на
 * відміну від пари сум, тут поле одне, і не надіслати його означає не
 * викликати обробник узагалі.
 */
async function setSizes(req, res, next) {
  const raw = req.body?.sizes;

  if (raw === undefined || raw === null) {
    return res.status(400).json({ error: 'Не вказано розміри' });
  }

  const sizes = String(raw).trim();

  if (sizes.length > MAX_LENGTH) {
    return res.status(400).json({ error: `Розміри довші за ${MAX_LENGTH} символів` });
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    // Порожнє поле лягає як NULL, а не як '': порожній рядок і
    // відсутність значення розрізняв би тільки той, хто пише SQL, а
    // картка обидва показала б однаково — «розмірів ще немає».
    const { rows } = await client.query(
      `UPDATE "order"
          SET measured_sizes = NULLIF($2, ''),
              updated_at = NOW()
        WHERE id = $1
    RETURNING id, customer_id, measured_sizes`,
      [req.params.id, sizes],
    );

    if (!rows.length) {
      await client.query('ROLLBACK');
      return res.status(404).json({ error: 'Замовлення не знайдено' });
    }

    await logEvent(client, {
      orderId: rows[0].id,
      kind: EVENT.SIZES_SET,
      actorRole: req.user.role,
      actorId: req.user.id,
      payload: { sizes: rows[0].measured_sizes },
    });

    await client.query('COMMIT');

    // Клієнтові push НЕ шлемо: розміри — робоча кухня двох ролей, і
    // будити людину серед дня повідомленням «ширина 1180, вал 45»
    // означало б плутати її роботою, якої вона не замовляла. Сокет
    // усе одно надсилаємо — сторінка замовлень перечитає себе тихо.
    try {
      emitRequestUpdated(req.app.get('io'), rows[0].customer_id, {
        orderId: rows[0].id,
        action: 'sizes',
      });
    } catch (err) {
      console.error('❌ Сокет про розміри не пішов:', err.message);
    }

    // А от менеджерам — так: замір знімає майстер на місці, а замовляє
    // виробництво менеджер, і саме ці числа він переносить у прайс.
    sendToManagers(requestUpdated({ action: 'sizes' })).catch((err) =>
      console.error('❌ Push менеджерам про розміри не пішов:', err.message),
    );

    res.json(rows[0]);
  } catch (err) {
    await client.query('ROLLBACK');
    next(err);
  } finally {
    client.release();
  }
}

module.exports = { setSizes, MAX_LENGTH };
