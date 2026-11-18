// ============================================================
//  routes/quote.js — сума прорахунку після заміру
//
//  Одна логіка на дві ролі. І майстер, і менеджер вписують ПОВНУ суму й
//  обидва можуть її змінити — це UPSERT в одні й ті самі колонки
//  замовлення, а не два окремі поля «пропозиція» й «затверджене».
//
//  Хто назвав останнім, видно з журналу: подія quote_set несе actor_role
//  та actor_id. Тобто історія правок не губиться, хоч поле й одне.
//
//  Чому не total_amount. Він рахується з order_item, тобто з каталожних
//  цін, і потрібен клієнтові як орієнтир ДО заміру. Розмір майже завжди
//  нестандартний, тож після візиту сума інша — і затирати нею каталожну
//  не можна: клієнт має бачити «попередньо» до заміру й точну після.
// ============================================================

const pool = require('../db');
const { EVENT, logEvent } = require('./orderEvents');
const { emitRequestUpdated } = require('../sockets/chat');
const { sendToUser, sendToManagers } = require('../push');
const { requestUpdated } = require('../pushPayloads');

/** Гроші з тіла запиту. null — поле не надсилали, undefined — сміття. */
function parseMoney(value) {
  if (value === undefined || value === null || value === '') return null;

  // Кома як десятковий роздільник — звичний спосіб запису, і відкидати
  // «8700,50» було б причепливістю.
  const normalized = String(value).replace(/\s/g, '').replace(',', '.');
  const amount = Number(normalized);

  if (!Number.isFinite(amount) || amount < 0) return undefined;
  // Копійки — дві цифри, як і в колонці NUMERIC(12, 2).
  return Math.round(amount * 100) / 100;
}

/**
 * Обробник PATCH .../orders/:id/quote для обох ролей.
 *
 * Тіло: { goods, service } — будь-яке з полів можна не надсилати, тоді
 * воно лишається як було. Це не лінощі, а потреба: майстер часто називає
 * спершу товар, а вартість робіт — після того, як подивиться на отвір.
 */
async function setQuote(req, res, next) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const goods = parseMoney(req.body?.goods);
    const service = parseMoney(req.body?.service);

    if (goods === undefined || service === undefined) {
      await client.query('ROLLBACK');
      return res.status(400).json({ error: 'Сума має бути невідʼємним числом' });
    }

    if (goods === null && service === null) {
      await client.query('ROLLBACK');
      return res.status(400).json({ error: 'Вкажіть суму за товар або за роботу' });
    }

    // COALESCE із $2/$3: не надіслане поле лишається тим, що вже було.
    const { rows } = await client.query(
      `UPDATE "order"
          SET quoted_goods   = COALESCE($2, quoted_goods),
              quoted_service = COALESCE($3, quoted_service),
              updated_at = NOW()
        WHERE id = $1
    RETURNING id, customer_id, quoted_goods, quoted_service`,
      [req.params.id, goods, service],
    );

    if (!rows.length) {
      await client.query('ROLLBACK');
      return res.status(404).json({ error: 'Замовлення не знайдено' });
    }

    // Пишемо в журнал ЩОЙНО ЗБЕРЕЖЕНІ значення, а не надіслані: якщо
    // майстер уточнив лише роботу, в історії має лишитися повна пара,
    // інакше з неї не відновити, скільки коштувало замовлення тоді.
    await logEvent(client, {
      orderId: rows[0].id,
      kind: EVENT.QUOTE_SET,
      actorRole: req.user.role,
      actorId: req.user.id,
      payload: {
        goods: rows[0].quoted_goods,
        service: rows[0].quoted_service,
      },
    });

    await client.query('COMMIT');

    // Сповіщаємо ПІСЛЯ коміта: якби транзакція відкотилася, клієнт
    // отримав би push про суму, якої в базі немає.
    //
    // Доти цей обробник не сповіщав НІКОГО. Майстер називав суму на
    // місці, вона тихо лягала в базу — і ні клієнт, ні менеджер про це
    // не дізнавалися, поки хтось не перезавантажить сторінку. А саме
    // суми після заміру люди й чекають найбільше.
    const notice = requestUpdated({
      action: 'quote',
      goods: rows[0].quoted_goods,
      service: rows[0].quoted_service,
    });

    try {
      emitRequestUpdated(req.app.get('io'), rows[0].customer_id, {
        orderId: rows[0].id,
        action: 'quote',
      });
    } catch (err) {
      console.error('❌ Сокет про суму не пішов:', err.message);
    }

    sendToUser('customer', rows[0].customer_id, notice).catch((err) =>
      console.error('❌ Push клієнту про суму не пішов:', err.message),
    );
    // Менеджерові теж: суму міг назвати майстер на місці, а веде
    // замовлення далі саме менеджер — у виробництво воно піде з його руки.
    sendToManagers(notice).catch((err) =>
      console.error('❌ Push менеджерам про суму не пішов:', err.message),
    );

    res.json(rows[0]);
  } catch (err) {
    await client.query('ROLLBACK');
    next(err);
  } finally {
    client.release();
  }
}

module.exports = { setQuote, parseMoney };
