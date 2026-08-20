import { useCallback, useEffect, useState } from 'react';
import styles from './OrdersPage.module.css';
import { ORDERS_COPY } from './Orders.copy';
import { useLanguage } from '../../../../context/LanguageContext';
import { apiFetch, API_BASE } from '../../../../lib/api';
import HandymanCharacter from '../../../animations/Handymancharacter';
import MeasurementModal from '../measurement/MeasurementModal';
import ListOrder from "../../../../assets/icons/list-orders.svg?react";

// ============================================================
//  OrdersPage — «Мої замовлення»
//
//  Розділ був у навігації від початку, але маршрут /cart лишався
//  закоментованим: і шапка, і нижня панель вели на головну. Тому тут
//  сторінка з нуля, а не переробка наявної.
//
//  Показуємо саме ЗАЯВКИ НА ЗАМІР, а не кошик. Замовити вікно, не
//  замірявши отвір, неможливо, тому список починається з заміру, а
//  товари — те, що клієнт устиг до нього додати. Порожній список веде
//  назад до тієї ж заявки: інакше розділ був би глухим кутом.
// ============================================================

interface OrderItem {
  product_id: number;
  name: string;
  quantity: number;
  price: number | string;
  image_url: string | null;
}

interface Order {
  id: number;
  status: string;
  total_amount: number | string;
  notes: string | null;
  created_at: string;
  measurement_id: number | null;
  measurement_address: string | null;
  measurement_date: string | null;
  measurement_status: string | null;
  items: OrderItem[];
}

export default function OrdersPage() {
  const { language } = useLanguage();
  const copy = ORDERS_COPY[language];

  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [askMeasurement, setAskMeasurement] = useState(false);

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

  const date = (value: string | null) => (
    value ? new Date(value).toLocaleDateString(language === 'uk' ? 'uk-UA' : 'en-GB') : null
  );

  return (
    <div className={styles.page}>
      <header className={styles.pageHead}>
        <ListOrder className={styles.pageIcon} aria-hidden="true" />
        <h1 className={styles.title}>{copy.title}</h1>
      </header>
      <p className={styles.intro}>{copy.intro}</p>

      {loading && <p className={styles.status}>{copy.loading}</p>}

      {!loading && failed && (
        <div className={styles.status}>
          <p>{copy.failed}</p>
          <button type="button" className={styles.secondary} onClick={load}>
            {copy.retry}
          </button>
        </div>
      )}

      {!loading && !failed && orders.length === 0 && (
        <div className={styles.empty}>
          <HandymanCharacter width={300} height={247} />
          <h2 className={styles.emptyTitle}>{copy.emptyTitle}</h2>
          <p className={styles.emptyText}>{copy.emptyText}</p>
          <button type="button" className={styles.primary} onClick={() => setAskMeasurement(true)}>
            {copy.emptyAction}
          </button>
        </div>
      )}

      {!loading && !failed && orders.length > 0 && (
        <ul className={styles.list}>
          {orders.map((order) => (
            <li key={order.id} className={styles.card}>
              <header className={styles.cardHead}>
                <div>
                  <h2 className={styles.cardTitle}>{copy.orderNo(order.id)}</h2>
                  <p className={styles.cardDate}>{date(order.created_at)}</p>
                </div>
                <span className={styles.badge}>
                  {copy.orderStatus[order.status] ?? order.status}
                </span>
              </header>

              {order.measurement_id && (
                <dl className={styles.facts}>
                  <div className={styles.fact}>
                    <dt>{copy.measurement}</dt>
                    <dd>
                      {copy.requestStatus[order.measurement_status ?? ''] ?? order.measurement_status}
                    </dd>
                  </div>
                  {order.measurement_address && (
                    <div className={styles.fact}>
                      <dt>{copy.address}</dt>
                      <dd>{order.measurement_address}</dd>
                    </div>
                  )}
                  <div className={styles.fact}>
                    <dt>{copy.scheduled}</dt>
                    {/* Часу візиту на момент заявки не знає ніхто — його
                        узгоджує менеджер після дзвінка. Порожнє поле
                        читалося б як загублені дані, тому пишемо стан. */}
                    <dd>{date(order.measurement_date) ?? copy.scheduledUnknown}</dd>
                  </div>
                </dl>
              )}

              {order.items.length > 0 ? (
                <>
                  <p className={styles.itemsLabel}>{copy.items}</p>
                  <ul className={styles.items}>
                    {order.items.map((item) => (
                      <li key={item.product_id} className={styles.item}>
                        {item.image_url
                          ? <img className={styles.itemPhoto} src={`${API_BASE}${item.image_url}`} alt="" loading="lazy" />
                          : <span className={styles.itemPhoto} aria-hidden="true" />}
                        <span className={styles.itemName}>{item.name}</span>
                        <span className={styles.itemQty}>× {item.quantity}</span>
                        <span className={styles.itemPrice}>
                          {Number(item.price).toLocaleString('uk-UA')} ₴
                        </span>
                      </li>
                    ))}
                  </ul>
                  <p className={styles.total}>
                    {copy.total}: <strong>{Number(order.total_amount).toLocaleString('uk-UA')} ₴</strong>
                  </p>
                </>
              ) : (
                <p className={styles.noItems}>{copy.noItems}</p>
              )}
            </li>
          ))}
        </ul>
      )}

      <MeasurementModal
        open={askMeasurement}
        onClose={() => {
          setAskMeasurement(false);
          // Заявка могла щойно зʼявитись — перечитуємо список.
          load();
        }}
      />
    </div>
  );
}
