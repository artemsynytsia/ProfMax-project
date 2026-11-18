import type { Currency, CurrencyTotals } from '../lib/money';
import { useCallback, useEffect, useState } from 'react';
import { apiFetch } from '../lib/api';
import { useChatSocket } from '../context/ChatSocketContext';

// ============================================================
//  useManagerRequests — два списки заявок у панелі менеджера
//
//  Списків саме два, бо заявка буває або на замір, або на монтаж:
//  клієнт, який назвав розміри сам, міряти не потребує. Розводить їх
//  сервер — див. розвилку в routes/orders.js.
//
//  Заміри й монтажі приходять із РІЗНИХ ендпоінтів, але однаковими
//  полями: обидва списки малює той самий RequestCard, і розходження в
//  назвах поля означало б другу картку замість спільної.
//
//  Заміри доводиться ще й фільтрувати на клієнті. /api/manager/orders
//  віддає ВСІ замовлення, а заявкою на замір є ті, у яких заповнена
//  адреса заміру. Той самий список потрібен іншим розділам панелі, тож
//  роздвоювати запит заради одного прапорця немає сенсу. Монтажі
//  такого не потребують — у них ендпоінт свій і зайвого не віддає.
// ============================================================

/** Позиція в замовленні — те, що додав менеджер або обрав сам клієнт. */
export interface ManagerOrderItem {
  configuration_id?: number | null;
  configuration?: { composition: string } | null;
  product_id: number;
  name: string;
  quantity: number;
  price: number | string;
  price_currency?: Currency;
}

export interface ManagerRequest {
  id: number;
  status: string;
  /** Кому належить заявка. Потрібен кнопці «Написати»: вона відкриває
      чат саме цього клієнта, а не загальний список розмов. */
  customer_id: number;
  total_amount: number | string | null;
  totals_by_currency?: CurrencyTotals;
  pricing_requires_conversion?: boolean;
  /** Суми після заміру: null, поки їх ніхто не назвав. */
  quoted_goods: number | string | null;
  quoted_service: number | string | null;
  /**
   * Розміри, зняті на місці — вільний текст, а не пара чисел.
   *
   * width_mm/height_mm поруч — це інше: те, що клієнт увів САМ на
   * кроці «Знаєте розміри?», і саме за ними заявка їде в монтаж
   * замість заміру. Тут — те, що зняв майстер рулеткою, і в два числа
   * воно не вкладається: у ролети ще вал і короб, у дверей сторона
   * відкривання. Одне поле на замовлення, спільне з майстром.
   */
  measured_sizes: string | null;
  created_at: string;
  customer_name: string | null;
  customer_phone: string | null;
  customer_avatar: string | null;
  /**
   * Стан клієнта. Заявка від заблокованого нікуди не зникає — це
   * облік, — але дзвонити за її номером уже не варто, і знати про це
   * треба ДО того, як менеджер набере номер.
   *
   * anonymized_at — дані стерті на запит: імені й телефону в рядку
   * більше немає, і це рішення, а не зіпсований запис.
   */
  customer_blocked_at?: string | null;
  customer_anonymized_at?: string | null;
  worker_name: string | null;
  employee_id: number | null;
  address: string | null;
  /** Координати з геокодування; null, поки адресу не розпізнано. */
  lat: number | string | null;
  lng: number | string | null;
  scheduled_at: string | null;
  measurement_status: string | null;
  payment_status: string | null;
  payment_system: string | null;
  /** Тільки в монтажів: розміри, які клієнт увів сам. */
  width_mm?: number | null;
  height_mm?: number | null;
  /** Вільний опис отвору від клієнта — те, що в два числа не влізло. */
  extra_notes?: string | null;
  /** Товари в замовленні. Порожній масив — крок вибору просто пропустили.
   *  Необовʼязкове: списки менеджера їх віддають, ендпоінт майстра — ні,
   *  і тип не має обіцяти те, чого в його відповіді немає. */
  items?: ManagerOrderItem[];
}

export interface ManagerWorker {
  id: number;
  full_name: string;
  phone: string | null;
  role: string;
  is_active: boolean;
  avatar_url: string | null;
  is_busy: boolean;
}

interface Result {
  requests: ManagerRequest[];
  /** Виїзні працівники — ті, кого можна призначити на замір. */
  workers: ManagerWorker[];
  loading: boolean;
  failed: boolean;
  reload: () => void;
}

/**
 * Спільна механіка обох списків: заявки й робітники одним заходом,
 * стан завантаження, повторний запит після дії.
 *
 * @param endpoint звідки брати заявки
 * @param keep     чи лишати рядок у списку; заміри відсіюють чуже
 */
function useRequests(endpoint: string, keep: (row: ManagerRequest) => boolean): Result {
  const [requests, setRequests] = useState<ManagerRequest[]>([]);
  const [workers, setWorkers] = useState<ManagerWorker[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);

  const load = useCallback(() => {
    setLoading(true);
    setFailed(false);
    // Заявки й робітники йдуть разом: без списку робітників кнопка
    // «Призначити» відкривала б порожнє вікно.
    Promise.all([
      apiFetch<ManagerRequest[]>(endpoint),
      apiFetch<ManagerWorker[]>('/api/manager/workers'),
    ])
      .then(([rows, staff]) => {
        const list = Array.isArray(rows) ? rows : [];
        // Закриті — в кінець. Сервер сортує за датою, і видане вчора
        // замовлення опинялося ПЕРШИМ на головній: менеджер бачив
        // роботу, якої вже немає, замість тієї, що чекає.
        setRequests(list.filter(keep).sort(closedLast));
        setWorkers(
          (Array.isArray(staff) ? staff : []).filter(
            (person) => person.role === 'measurer_installer' && person.is_active,
          ),
        );
      })
      .catch(() => setFailed(true))
      .finally(() => setLoading(false));
  }, [endpoint, keep]);

  useEffect(load, [load]);

  // Жива заявка. Без цього рядка менеджер із відкритою панеллю бачив
  // би список станом на момент завантаження сторінки: сповіщення вже
  // прилетіло, а картки під ним ті самі, що й хвилину тому.
  const { onRequestsChanged } = useChatSocket();
  useEffect(() => onRequestsChanged(load), [onRequestsChanged, load]);

  return { requests, workers, loading, failed, reload: load };
}

// Обидва предикати оголошені ЗА МЕЖАМИ хуків. Новий обʼєкт функції на
// кожному рендері міняв би залежність useCallback, і список
// перезавантажувався б нескінченно.

// Закриті замовлення внизу списку, всередині груп порядок сервера.
const isClosed = (row: ManagerRequest) =>
  row.status === 'delivered' || row.status === 'cancelled';

const closedLast = (a: ManagerRequest, b: ManagerRequest) =>
  Number(isClosed(a)) - Number(isClosed(b));

const hasAddress = (row: ManagerRequest) => Boolean(row.address);
const keepAll = () => true;

export function useMeasurementRequests(): Result {
  return useRequests('/api/manager/orders', hasAddress);
}

export function useInstallationRequests(): Result {
  return useRequests('/api/manager/installations', keepAll);
}
