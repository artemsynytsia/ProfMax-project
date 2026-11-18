const CURRENCIES = new Set(['UAH', 'USD', 'EUR']);
const CONVERSION_REQUIRED = 'Заявка містить ціни у USD. Спочатку погодьте окремий гривневий прорахунок; долари не можна записувати як гривні.';

function catalogMoney(row) {
  const currency = row.catalog_price_currency || 'UAH';
  const amount = Number(row.catalog_price_amount ?? row.sale_price);
  if (!CURRENCIES.has(currency) || (currency === 'USD' && row.catalog_price_amount == null) || !Number.isFinite(amount) || amount <= 0) {
    throw Object.assign(new Error('Товар не має підтвердженої ціни та валюти.'), { status: 409 });
  }
  return { price: amount, price_currency: currency };
}

function summarizeMoney(items) {
  const cents = {};
  for (const item of items) {
    const currency = item.price_currency || 'UAH';
    if (!CURRENCIES.has(currency)) throw new Error('Unsupported price currency');
    const unit = Math.round(Number(item.price) * 100);
    const quantity = Number(item.quantity);
    if (!Number.isSafeInteger(unit) || unit < 0 || !Number.isSafeInteger(quantity) || quantity <= 0) throw new Error('Invalid monetary item');
    cents[currency] = (cents[currency] || 0) + unit * quantity;
    if (!Number.isSafeInteger(cents[currency])) throw new Error('Monetary total is too large');
  }
  const totals_by_currency = Object.fromEntries(Object.entries(cents).map(([key, value]) => [key, value / 100]));
  const pricing_requires_conversion = Object.hasOwn(cents, 'USD') || Object.hasOwn(cents, 'EUR');
  return { totals_by_currency, pricing_requires_conversion, total_amount: pricing_requires_conversion ? null : (totals_by_currency.UAH || 0) };
}

async function requireUahOrder(db, orderId) {
  const { rows } = await db.query("SELECT price_currency FROM order_item WHERE order_id=$1 AND price_currency<>'UAH' LIMIT 1", [orderId]);
  if (rows.length) throw Object.assign(new Error(rows[0]?.price_currency==='EUR'?'Заявка містить ціни у євро. Спочатку погодьте окремий гривневий прорахунок.':CONVERSION_REQUIRED), { status: 409 });
}

module.exports = { catalogMoney, summarizeMoney, requireUahOrder, CONVERSION_REQUIRED };
