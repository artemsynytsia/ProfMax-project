import DecorSample from '../../../product/DecorSample';
import { formatMoney, formatCurrencyTotals, totalsByCurrency, type Currency, type CurrencyTotals } from '../../../../lib/money';
import { useCallback, useEffect, useState } from 'react';
import MeasurementModal from "../measurement/MeasurementModal";
import { useIsMobile } from "../../../../hooks/useIsMobile";
import { useNavigate } from 'react-router-dom';
import styles from './OrdersPage.module.css';
import { ORDERS_COPY } from './Orders.copy';
import { useLanguage } from '../../../../context/LanguageContext';
import { useCart } from '../../../../context/CartContext';
import { MAX_CART_QUANTITY } from '../../../../lib/cartQuantity';
import { useSearchSuggestions } from '../../../../hooks/useSearchSuggestions';
import { apiFetch, API_BASE } from '../../../../lib/api';
import HandymanCharacter from '../../../animations/Handymancharacter';
import StageTimeline from '../../../shared/StageTimeline';
import SurveyorCharacter from '../../../animations/SurveyorCharacter';
import { customerStages } from '../../../shared/timelines';
import ListOrder from '../../../../assets/icons/list-orders.svg?react';
import ApprovedIcon from '../../../../assets/icons/approved.svg?react';
import MeasurementIcon from '../../../../assets/icons/measurment.svg?react';
import AddIcon from '../../../../assets/icons/add.svg?react';
import DeleteIcon from '../../../../assets/icons/delete.svg?react';
import SearchIcon from '../../../../assets/icons/search.svg?react';
import ClearIcon from '../../../../assets/icons/clear.svg?react';
import NoImageIcon from '../../../../assets/icons/noimage.svg?react';

// ============================================================
//  OrdersPage — «Мої замовлення»
//
//  Сторінка двошарова, і шари різні за природою.
//
//  Зверху — ВІДКЛАДЕНІ ТОВАРИ: те, що покупець набрав у каталозі й що
//  ще нікуди не пішло. Живе в CartContext, тобто в браузері. Саме тут
//  ним можна керувати: додати ще один, прибрати зайвий.
//
//  Нижче — ЗАЯВКИ, які вже на сервері. Їх покупець не редагує: після
//  заміру склад замовлення веде менеджер, і кнопка «видалити» тут
//  обіцяла б те, чого система не робить.
//
//  Місток між шарами — заявка на замір: вона забирає відкладене й
//  перетворює на замовлення. Тому кнопка стоїть саме під списком
//  товарів, а не десь окремо.
// ============================================================

interface OrderItem {
  configuration_id?: number | null;
  configuration?: { composition?: string; decor?: string; swatch_url?: string | null; selection_key?: string; kind?: string; price_unit?: string } | null;
  product_id: number;
  name: string;
  quantity: number;
  price: number | string;
  price_currency?: Currency;
  image_url: string | null;
}

interface Order {
  id: number;
  status: string;
  total_amount: number | string | null;
  totals_by_currency?: CurrencyTotals;
  pricing_requires_conversion?: boolean;
  /** Суми прорахунку після заміру; null, поки майстер не приїхав. */
  quoted_goods: number | string | null;
  quoted_service: number | string | null;
  notes: string | null;
  created_at: string;
  measurement_id: number | null;
  measurement_address: string | null;
  measurement_date: string | null;
  measurement_status: string | null;
  /** Заявка буває АБО на замір, АБО на монтаж — заповнена рівно одна
      з двох груп полів. Розводить їх сервер при створенні. */
  installation_id: number | null;
  installation_address: string | null;
  installation_date: string | null;
  installation_status: string | null;
  width_mm: number | null;
  height_mm: number | null;
  worker_name: string | null;
  items: OrderItem[];
}

/**
 * Якою гамою світиться позначка стану.
 *
 * Ті самі три палітри, що в бейджів товару на головній — «Хіт»,
 * «Новинка», «Акція», — але вибір за СЕНСОМ, а не за назвою:
 *
 *   wait — латунна: щось триває або чекає на дію;
 *   done — зелена:  крок закрито добре;
 *   stop — червона: скасовано.
 *
 * Доти всі стани були одного сірого кольору, і «Скасовано» на око не
 * відрізнялося від «Готове».
 */
type Tone = 'wait' | 'done' | 'stop';

function ItemPhoto({ src }: { src?: string | null }) {
  const [failed, setFailed] = useState<string | null>(null);
  return src && failed !== src
    ? <img className={styles.itemPhoto} src={src} alt="" loading="lazy" onError={() => setFailed(src)} />
    : <span className={`${styles.itemPhoto} ${styles.itemPhotoEmpty}`} role="img" aria-label="Фото недоступне"><NoImageIcon aria-hidden="true" /></span>;
}

const ORDER_TONE: Record<string, Tone> = {
  new: 'wait',
  confirmed: 'done',
  in_production: 'wait',
  ready: 'done',
  delivered: 'done',
  cancelled: 'stop',
};

const REQUEST_TONE: Record<string, Tone> = {
  pending: 'wait',
  in_progress: 'wait',
  completed: 'done',
  cancelled: 'stop',
};

export default function OrdersPage() {
  const { language } = useLanguage();
  const copy = ORDERS_COPY[language];
  const { items: cart, add, setQuantity, remove, totalsByCurrency: cartTotals, markOrdersSeen } = useCart();

  const navigate = useNavigate();
  // Вікно заявки лишилося ТІЛЬКИ для телефона.
  const [askMeasurement, setAskMeasurement] = useState(false);
  const isMobile = useIsMobile();
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);

  // Пошук товару прямо тут: інакше «додати ще один» означало б піти в
  // каталог і повернутися, загубивши по дорозі те, заради чого йшов.
  const [adding, setAdding] = useState(false);
  const [query, setQuery] = useState('');
  const suggestions = useSearchSuggestions(query);

  const load = useCallback(() => {
    setLoading(true);
    setFailed(false);
    apiFetch<Order[]>('/api/orders')
      .then((rows) => setOrders(Array.isArray(rows) ? rows : []))
      .catch((err: unknown) => {
        // 401 — це не поломка, а гість без жодної заявки: кука видається
        // разом із першою. Порожній список тут чесніший за помилку.
        const status = (err as { status?: number })?.status;
        if (status === 401 || status === 403) setOrders([]);
        else setFailed(true);
      })
      .finally(() => setLoading(false));
  }, []);

  useEffect(load, [load]);

  // Людина дійшла до замовлень — позначку з навігації знімаємо.
  useEffect(markOrdersSeen, [markOrdersSeen]);

  const date = (value: string | null) =>
    value ? new Date(value).toLocaleDateString(language === 'uk' ? 'uk-UA' : 'en-GB') : null;

  const money = formatMoney;

  /** Час візиту — з ГОДИНОЮ, а не самою датою: менеджер призначає
      конкретну годину, і показувати саме день означало б викинути
      половину домовленості. */
  const stamp = (value: string | null) =>
    value
      ? new Date(value).toLocaleString(language === 'uk' ? 'uk-UA' : 'en-GB', {
          day: '2-digit',
          month: '2-digit',
          hour: '2-digit',
          minute: '2-digit',
        })
      : null;

  // Персонаж — порожній стан УСІЄЇ сторінки, а не самого списку заявок.
  // Доти він стояв поруч із відкладеними товарами й запевняв, що тут
  // порожньо, коли на екрані вже лежав список.
  const nothingAtAll = !loading && !failed && orders.length === 0 && cart.length === 0;

  return (
    <div className={styles.page}>
      <header className={styles.pageHead}>
        <ListOrder className={styles.pageIcon} aria-hidden="true" />
        <h1 className={styles.title}>{copy.title}</h1>
      </header>
      <p className={styles.intro}>{copy.intro}</p>

      {/* ── Відкладені товари ── */}
      {cart.length > 0 && (
        <section className={styles.cart}>
          <h2 className={styles.cartTitle}>{copy.cartTitle}</h2>
          {cart.some((item) => item.product.previewOnly) && <p className={styles.cartHint}>Локальна перевірка: вибрана комплектація збережена лише в цьому браузері. Надсилання бойової заявки вимкнено.</p>}

          <ul className={styles.items}>
            {cart.map(({ product, quantity }) => (
              <li key={product.id} className={styles.item}>
                <ItemPhoto src={product.imageUrl} />
                <span className={styles.itemName}>{product.name}<DecorSample src={product.filmSwatchUrl} decor={product.filmDecor} />{(quantity > 1 || product.windowsillDecor || product.fabricShutter) && <small className={styles.itemComposition}>{product.windowsillDecor ? 'За пог. м: ' : language === 'en' ? 'Per item: ' : 'За одиницю: '}{money(product.price, product.currency)}</small>}</span>
                <label className={styles.quantityControl}>
                  <span>{product.windowsillDecor ? (language === 'en' ? 'Metres' : 'Кількість, м') : language === 'en' ? 'Quantity' : 'Кількість'}</span>
                  <select aria-label={`${language === 'en' ? 'Quantity' : 'Кількість'}: ${product.name}`} value={quantity} onChange={(event) => setQuantity(product.id, Number(event.target.value))}>
                    {Array.from({ length: MAX_CART_QUANTITY }, (_, index) => index + 1).map((value) => <option key={value} value={value}>{value}</option>)}
                  </select>
                </label>
                <span className={styles.itemPrice}>{money(product.price * quantity, product.currency)}</span>
                <button
                  type="button"
                  className={styles.itemRemove}
                  onClick={() => remove(product.id)}
                  aria-label={`${copy.removeItem}: ${product.name}`}
                  title={copy.removeItem}
                >
                  <DeleteIcon className={styles.itemRemoveIcon} aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>

          <p className={styles.total} role="status" aria-live="polite">
            {copy.total}: <strong>{formatCurrencyTotals(cartTotals)}</strong>
            {(cartTotals.USD != null || cartTotals.EUR != null) && <small style={{display: 'block'}}>Суми у різних валютах не конвертуються. Остаточний розрахунок погодить менеджер.</small>}
          </p>

          {/* ── Додати ще один товар ── */}
          {adding ? (
            <div className={styles.search}>
              <SearchIcon className={styles.searchIcon} aria-hidden="true" />
              <input
                className={styles.searchInput}
                type="search"
                value={query}
                placeholder={copy.searchPlaceholder}
                onChange={(event) => setQuery(event.target.value)}
                autoFocus
              />
              <button
                type="button"
                className={styles.searchClose}
                onClick={() => {
                  setAdding(false);
                  setQuery('');
                }}
                aria-label={copy.searchClose}
              >
                <ClearIcon className={styles.searchCloseIcon} aria-hidden="true" />
              </button>
            </div>
          ) : (
            <button type="button" className={styles.addBtn} onClick={() => setAdding(true)}>
              <AddIcon className={styles.addIcon} aria-hidden="true" />
              {copy.addItem}
            </button>
          )}

          {adding && !suggestions.idle && (
            <div className={styles.results}>
              {suggestions.products.length === 0 && !suggestions.loading && (
                <p className={styles.resultsEmpty}>{copy.searchEmpty}</p>
              )}
              {suggestions.products.map((product) => (
                <button
                  key={product.id}
                  type="button"
                  className={styles.result}
                  onClick={() => {
                    if (product.doorOptions && !product.doorSelection) {
                      navigate(`/product/${product.id}`, { state: { product } });
                      return;
                    }
                    add(product);
                    setQuery('');
                  }}
                >
                  <span className={styles.resultName}>{product.name}</span>
                  <span className={styles.resultPrice}>{product.doorOptions ? (language === 'en' ? 'Choose options' : 'Обрати комплектацію') : money(product.price, product.currency)}</span>
                </button>
              ))}
            </div>
          )}

          {/* Підказка стоїть НАД кнопкою, а не під нею: інакше її читають
              уже після натискання, коли пояснювати нема чого. */}
          <p className={styles.cartHint}>{cart.some((item) => item.product.previewOnly) ? 'Вибір можна переглянути та змінити локально. Надсилання стане доступним після підключення комплектацій до тестової бази.' : copy.cartHint}</p>

          <button type="button" className={styles.primary} disabled={cart.some((item) => item.product.previewOnly)} onClick={() => (isMobile ? setAskMeasurement(true) : navigate('/measurement'))}>
            <MeasurementIcon className={styles.primaryIcon} aria-hidden="true" />
            {copy.emptyAction}
          </button>
        </section>
      )}

      {loading && <p className={styles.status}>{copy.loading}</p>}

      {!loading && failed && (
        <div className={styles.status}>
          <p>{copy.failed}</p>
          <button type="button" className={styles.secondary} onClick={load}>
            {copy.retry}
          </button>
        </div>
      )}

      {nothingAtAll && (
        <div className={styles.empty}>
          <HandymanCharacter width={300} height={247} />
          <h2 className={styles.emptyTitle}>{copy.emptyTitle}</h2>
          <p className={styles.emptyText}>{copy.emptyText}</p>
          <button type="button" className={styles.primary} onClick={() => (isMobile ? setAskMeasurement(true) : navigate('/measurement'))}>
            <MeasurementIcon className={styles.primaryIcon} aria-hidden="true" />
            {copy.emptyAction}
          </button>
        </div>
      )}

      {!loading && !failed && orders.length > 0 && (
        <ul className={styles.list}>
          {orders.map((order) => {
            // Заявка буває АБО на замір, АБО на монтаж. Зводимо дві
            // групи полів в одну, щоб розмітка нижче не роздвоювалась
            // на два майже однакові блоки.
            const request = order.installation_id
              ? {
                  kind: 'installation' as const,
                  address: order.installation_address,
                  date: order.installation_date,
                  status: order.installation_status,
                }
              : order.measurement_id
                ? {
                    kind: 'measurement' as const,
                    address: order.measurement_address,
                    date: order.measurement_date,
                    status: order.measurement_status,
                  }
                : null;

            return (
            <li key={order.id} className={styles.card}>
              <header className={styles.cardHead}>
                <div>
                  <h2 className={styles.cardTitle}>{copy.orderNo(order.id)}</h2>
                  <p className={styles.cardDate}>{date(order.created_at)}</p>
                </div>
                <span
                  className={`${styles.badge} ${styles[ORDER_TONE[order.status] ?? 'wait']}`}
                >
                  {copy.orderStatus[order.status] ?? order.status}
                </span>
              </header>
              {order.pricing_requires_conversion ? <p role="status">Суми збережені у валютах прайсу. Підсумок для оплати погодить менеджер.</p> : null}

              {/* Етапи. Компонент той самий, що в менеджера й майстра, а
                  ось перелік — власний, і це навмисно.

                  Доти клієнт бачив менеджерську дорогу: «Підтверджено»,
                  «Майстер», «Час». Це відповіді на питання МЕНЕДЖЕРА
                  («що зробити далі»), а клієнт питає інше — «де моє
                  вікно». Після заміру його заявка в старому переліку
                  впиралася у «Виконано» й далі не рухалась зовсім, хоч
                  попереду ще прорахунок, виробництво й монтаж.

                  Замір пропускаємо для тих, хто назвав розміри сам: у
                  такої заявки візиту з рулеткою не буде взагалі, і
                  вічно відкритий етап читався б як забутий крок. */}
              {/* Закрите замовлення таймлайну більше не потребує: усі
                  шість крапок зелені, і читати їх нема навіщо. Замість
                  них — пряма відповідь на питання, з яким людина сюди
                  заходить. Доти замовлення не завершувалося ВЗАГАЛІ:
                  таймлайн упирався в останню крапку й лишався таким
                  назавжди. */}
              {order.status === 'delivered' && (
                <div className={styles.doneBanner}>
                  <ApprovedIcon className={styles.doneIcon} aria-hidden="true" />
                  <div>
                    <p className={styles.doneTitle}>{copy.doneTitle}</p>
                    <p className={styles.doneText}>{copy.doneText}</p>
                  </div>
                </div>
              )}

              {request && order.status !== 'delivered' && (
                <StageTimeline
                  label={copy.stagesLabel}
                  stages={customerStages(order, copy)}
                  /* Замірник із лупою — тільки на телефоні, справа від
                     крапок: там стрічка стає стовпчиком і півряда
                     лишається порожнім. Ховає його сам StageTimeline
                     (.aside), щоб на комп’ютері він не з’їдав рядок. */
                  aside={<SurveyorCharacter />}
                />
              )}

              {request && (
                <dl className={styles.facts}>
                  {/* Окремий клас, бо на телефоні решта фактів
                      складається в стовпчик, а цей — ні: значення тут
                      коротка пігулка, і стояти вона має справа від
                      підпису, як «Доставлено» в шапці картки. */}
                  <div className={`${styles.fact} ${styles.factStatus}`}>
                    {/* Підпис називає ТИП заявки: «Замір» на монтажі
                        збивав би з пантелику сильніше, ніж порожнє поле. */}
                    <dt>{request.kind === 'installation' ? copy.installation : copy.measurement}</dt>
                    <dd>
                      <span
                        className={`${styles.badge} ${
                          styles[REQUEST_TONE[request.status ?? ''] ?? 'wait']
                        }`}
                      >
                        {copy.requestStatus[request.status ?? ''] ?? request.status}
                      </span>
                    </dd>
                  </div>
                  {request.address && (
                    <div className={styles.fact}>
                      <dt>{copy.address}</dt>
                      <dd>{request.address}</dd>
                    </div>
                  )}
                  {request.kind === 'installation' && order.width_mm && order.height_mm && (
                    <div className={styles.fact}>
                      <dt>{copy.size}</dt>
                      <dd>{order.width_mm} × {order.height_mm} мм</dd>
                    </div>
                  )}
                  {order.worker_name && (
                    <div className={styles.fact}>
                      <dt>{copy.worker}</dt>
                      <dd>{order.worker_name}</dd>
                    </div>
                  )}
                  <div className={styles.fact}>
                    <dt>{copy.scheduled}</dt>
                    {/* Часу візиту на момент заявки не знає ніхто — його
                        узгоджує менеджер після дзвінка. Порожнє поле
                        читалося б як загублені дані, тому пишемо стан. */}
                    <dd>{stamp(request.date) ?? copy.scheduledUnknown}</dd>
                  </div>
                </dl>
              )}

              {order.items.length > 0 ? (
                <>
                  <p className={styles.itemsLabel}>{copy.items}</p>
                  <ul className={styles.items}>
                    {order.items.map((item) => (
                      <li key={`${item.product_id}:${item.configuration_id ?? ''}:${item.configuration?.selection_key ?? (item.configuration?.kind === 'windowsill' ? item.configuration.decor : '')}`} className={styles.item}>
                        <ItemPhoto src={item.image_url ? (/^https?:\/\//i.test(item.image_url) ? item.image_url : `${API_BASE}${item.image_url}`) : null} />
                        <span className={styles.itemName}>{item.name}<DecorSample src={item.configuration?.swatch_url ? API_BASE + item.configuration.swatch_url : null} decor={item.configuration?.decor} />{item.configuration?.composition && <small className={styles.itemComposition}>{item.configuration.composition}</small>}{(item.quantity > 1 || item.configuration?.kind === 'windowsill') && <small className={styles.itemComposition}>{item.configuration?.kind === 'windowsill' ? 'За пог. м: ' : language === 'en' ? 'Per item: ' : 'За одиницю: '}{money(item.price, item.price_currency)}</small>}</span>
                        <span className={styles.itemQty}>× {item.quantity}{item.configuration?.kind === 'windowsill' ? ' м' : ''}</span>
                        <span className={styles.itemPrice}>{money(Math.round(Number(item.price) * item.quantity * 100) / 100, item.price_currency)}</span>
                      </li>
                    ))}
                  </ul>
                  {/* До заміру сума КАТАЛОЖНА й майже завжди не
                      остаточна: розмір нестандартний, і ціна після
                      візиту інша. Тому підпис прямо це називає. */}
                  {(order.quoted_goods === null || order.pricing_requires_conversion) && (
                    <p className={styles.total}>
                      {copy.totalPreliminary}: <strong>{formatCurrencyTotals(order.totals_by_currency ?? totalsByCurrency(order.items.map(item => ({ ...item, currency: item.price_currency }))))}</strong>
                    </p>
                  )}
                </>
              ) : (
                <p className={styles.noItems}>{copy.noItems}</p>
              )}

              {/* Прорахунок живе ОКРЕМО від списку товарів.
                  Доти він малювався всередині нього — і замовлення без
                  каталожних позицій не показувало суми взагалі, хоч
                  майстер її вже назвав. А це головне число на екрані.

                  Порядок рядків: вироби → монтаж → РАЗОМ найнижче.
                  Раніше «Разом» стояло першим і дорівнювало самій
                  вартості виробів: монтаж дописувався під ним дрібним
                  рядком і в підсумок не входив. */}
              {order.quoted_goods !== null && !order.pricing_requires_conversion && (
                <div className={styles.priceBlock}>
                  <p className={styles.priceRow}>
                    <span>{copy.goodsLabel}</span>
                    <span>{money(order.quoted_goods)}</span>
                  </p>
                  {order.quoted_service !== null && (
                    <p className={styles.priceRow}>
                      <span>{copy.plusInstall}</span>
                      <span>{money(order.quoted_service)}</span>
                    </p>
                  )}
                  <p className={styles.priceTotal}>
                    <span>{copy.total}</span>
                    <strong>
                      {money(Number(order.quoted_goods) + Number(order.quoted_service ?? 0))}
                    </strong>
                  </p>
                </div>
              )}
            </li>
            );
          })}
        </ul>
      )}


      {/* Вікно заявки — лише на телефоні; на великому екрані заявка
          відкривається окремою сторінкою. */}
      <MeasurementModal
        open={askMeasurement}
        onClose={() => {
          setAskMeasurement(false);
          // Заявка могла щойно з явитись — перечитуємо список.
          load();
        }}
      />
    </div>
  );
}
