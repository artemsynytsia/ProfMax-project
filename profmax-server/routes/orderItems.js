// ============================================================
//  routes/orderItems.js — позиції, що приходять від клієнта
//
//  Виділено окремо від orders.js з однієї причини: тут вирішується, що
//  саме з надісланого браузером взагалі потрапить у базу, і помилка в
//  цьому місці не видно оком — заявка створюється, просто з не тими
//  товарами або не за тою ціною.
//
//  ЦІНИ ТУТ НЕМАЄ І БУТИ НЕ МОЖЕ. Клієнт надсилає лише id та кількість;
//  ціну сервер бере з таблиці product сам. Якби вона йшла з тіла
//  запиту, будь-хто міг би замовити двері за гривню, підправивши запит
//  у консолі браузера.
// ============================================================

/** Скільки штук одного товару має сенс у заявці на замір. */
const {normalizeFabricSelection}=require('./fabricShutterItem');
const MAX_QUANTITY = 99;

/** Скільки різних позицій приймаємо за раз. */
const MAX_ITEMS = 50;

/**
 * Зводить надіслані позиції до пари «товар — кількість».
 *
 * Непридатна позиція мовчки відкидається, а не валить усю заявку:
 * людина щойно заповнила три кроки, і втратити їх через один зіпсований
 * рядок гірше, ніж прийняти заявку без нього. Менеджер однаково
 * додає товари вручну — саме тому цей крок і не обовʼязковий.
 */
function normalizeItems(raw) {
  if (!Array.isArray(raw)) return [];

  // Map тримає порядок першої появи, тому дублікати зливаються в ту
  // позицію, де товар зустрівся вперше.
  const byId = new Map();

  for (const item of raw) {
    // Клієнт шле id рядком: у React він приходить із поля product.id,
    // а там це рядок.
    const id = Number(item?.product_id ?? item?.id);
    if (!Number.isSafeInteger(id) || id <= 0) {
      if (item?.configuration_id != null) throw Object.assign(new Error('Некоректний товар комплектації'), { status: 400 });
      continue;
    }

    const asked = Math.floor(Number(item?.quantity ?? 1));
    if (!Number.isFinite(asked) || asked <= 0) {
      if (item?.configuration_id != null) throw Object.assign(new Error('Некоректна кількість комплектації'), { status: 400 });
      continue;
    }

    const configurationId = item?.configuration_id == null ? null : Number(item.configuration_id);
    if (configurationId !== null && (!Number.isSafeInteger(configurationId) || configurationId <= 0)) {
      throw Object.assign(new Error('Некоректна комплектація дверей'), { status: 400 });
    }
    const shutter=item?.fabric_shutter==null?null:normalizeFabricSelection(item.fabric_shutter);
    if(shutter&&(configurationId!==null||item?.windowsill_decor!=null))throw Object.assign(new Error('Несумісні комплектації'),{status:400});
    const decor = item?.windowsill_decor;
    if (decor != null && (typeof decor !== 'string' || !decor.trim() || decor.length > 160 || configurationId !== null)) {
      throw Object.assign(new Error('Некоректний декор підвіконня'), {status:400});
    }
    const key = JSON.stringify([id, configurationId, decor ?? null, shutter]);
    const previous = byId.get(key);
    byId.set(key, {
      product_id: id,
      ...(shutter?{fabric_shutter:shutter}:{}),
      quantity: Math.min((previous?.quantity ?? 0) + asked, MAX_QUANTITY),
      ...(configurationId === null ? {} : { configuration_id: configurationId }),
      ...(decor == null ? {} : {windowsill_decor:decor}),
    });
  }

  return [...byId.values()].slice(0, MAX_ITEMS);
}

module.exports = { normalizeItems, MAX_QUANTITY, MAX_ITEMS };
