import { formatMoney } from '../../../lib/money';
import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import styles from "./OrderPickerModal.module.css";
import { apiFetch } from "../../../lib/api";
import { useLanguage } from "../../../context/LanguageContext";
import { useNotifications } from "../../../context/NotificationContext";
import { MANAGER_COPY } from "./Manager.copy";
import type { ManagerRequest } from "../../../hooks/useManagerRequests";
import type { Product } from "../../../type/product";
import { managerOrderItem } from "../../../lib/managerOrderItem";
import { useSheetSwipe } from "../../../hooks/useSheetSwipe";
import { useIsMobile } from "../../../hooks/useIsMobile";
import { useDismissAnimation } from "../../../hooks/useDismissAnimation";
import { useScrollLock } from "../../../hooks/useScrollLock";

import SearchIcon from "../../../assets/icons/search.svg?react";
import AddIcon from "../../../assets/icons/add.svg?react";

// ============================================================
//  OrderPickerModal — у чиє замовлення покласти товар
//
//  Менеджер НІЧОГО не купує собі. Доти кнопка товару в каталозі вела
//  його в той самий кошик, що й покупця: позиція лягала в localStorage
//  менеджера, а заявка з неї створювала в базі нового КЛІЄНТА з номера
//  самого менеджера. Замовлення діставалося співробітникові, і далі
//  ним не міг скористатися ніхто — ні клієнт, який товару не бачив, ні
//  майстер, до якого воно не доїжджало.
//
//  Тому в менеджера клік по товару відкриває не кошик, а це вікно:
//  спершу відповідь на питання «чиє замовлення», і лише потім запис.
//  Кладемо через той самий POST /api/manager/orders/:id/items, що й
//  картка заявки, — два шляхи до одного результату не мають розходитись.
//
//  Обидва списки разом, заміри й монтажі: менеджер шукає ЛЮДИНУ, а не
//  згадує, яким саме списком прийшла її заявка.
// ============================================================

interface Props {
  product: Product;
  onClose: () => void;
}

/** Рядок переліку: заявка плюс те, звідки вона прийшла. */
interface PickRow extends ManagerRequest {
  kind: "measurement" | "installation";
}

export default function OrderPickerModal({ product, onClose }: Props) {
  const { language } = useLanguage();
  const copy = MANAGER_COPY[language];
  const { notify } = useNotifications();

  const [rows, setRows] = useState<PickRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");
  /** id заявки, у яку просто зараз пишемо; блокує повторний клік. */
  const [sendingId, setSendingId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;

    Promise.all([
      apiFetch<ManagerRequest[]>("/api/manager/orders"),
      apiFetch<ManagerRequest[]>("/api/manager/installations"),
    ])
      .then(([measurements, installations]) => {
        if (!alive) return;
        const list: PickRow[] = [
          ...(Array.isArray(measurements) ? measurements : []).map(
            (row) => ({ ...row, kind: "measurement" as const }),
          ),
          ...(Array.isArray(installations) ? installations : []).map(
            (row) => ({ ...row, kind: "installation" as const }),
          ),
        ];
        // Найсвіжіші зверху: товар докладають до заявки, про яку щойно
        // говорили в дзвінку, а не до торішньої.
        list.sort((a, b) => b.created_at.localeCompare(a.created_at));
        setRows(list);
      })
      .catch(() => alive && setError(copy.requestsFailed))
      .finally(() => alive && setLoading(false));

    return () => {
      alive = false;
    };
  }, [copy.requestsFailed]);

  // Escape закриває вікно: воно перекриває каталог цілком, і шукати
  // мишею хрестик заради відмови — зайвий крок.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  // Поки вікно відкрите, каталог під ним не прокручується — інакше
  // сторінка їде разом зі списком заявок.
  useEffect(() => {
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
    };
  }, []);

  // Фільтруємо на клієнті: обидва списки вже тут цілком, і зайвий запит
  // на кожну літеру нічого не додасть.
  const shown = useMemo(() => {
    const text = query.trim().toLowerCase();
    if (!text) return rows;
    return rows.filter((row) =>
      [row.customer_name, row.customer_phone, row.address]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(text)),
    );
  }, [rows, query]);

  const attach = async (row: PickRow) => {
    if (sendingId !== null) return;
    setSendingId(row.id);
    setError(null);
    try {
      await apiFetch(`/api/manager/orders/${row.id}/items`, {
        method: "POST",
        body: JSON.stringify(managerOrderItem(product)),
      });
      notify(`${copy.pickOrderAdded}: ${row.customer_name ?? copy.requestsNoName}`);
      onClose();
    } catch (err) {
      // Показуємо ПРИЧИНУ з сервера, а не «щось пішло не так»: 400 про
      // недоступний товар і 404 про видалену заявку вимагають різних
      // дій, а спільний текст ховав обидві.
      setError(err instanceof Error ? err.message : copy.pickOrderFailed);
    } finally {
      setSendingId(null);
    }
  };

  // Аркуш закривається протягуванням за пігулку — той самий хук, що в
  // решти нижніх аркушів застосунку.
  // Закриття з рухом: вікно заїжджає назад, а не зникає з тапу.
  const { closing, requestClose } = useDismissAnimation(onClose);

  useScrollLock(true);

  const isPhone = useIsMobile();
  const swipe = useSheetSwipe({ onClose, enabled: isPhone });

  return createPortal(
    <div
      className={`${styles.overlay} ${closing ? styles.closing : ""}`}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) requestClose();
      }}
    >
      <div
        className={`${styles.card} ${closing ? styles.closing : ""}`}
        {...swipe.sheetProps}
        role="dialog"
        aria-modal="true"
        aria-label={copy.pickOrderTitle}
      >
        {/* Пігулка протягування — лише на телефоні (CSS). */}
        <div className={styles.sheetGrab} {...swipe.handleProps} aria-hidden="true" />
        <header className={styles.head}>
          <h2 className={styles.title}>
            <AddIcon className={styles.titleIcon} aria-hidden="true" />
            {copy.pickOrderTitle}
          </h2>
          <button type="button" className={styles.close} onClick={requestClose}>
            {copy.requestsClose}
          </button>
        </header>

        {/* Назва товару в самому вікні: між кліком у каталозі й вибором
            заявки минає час, і згадувати, який саме товар кладемо, не
            має бути роботою менеджера. */}
        <p className={styles.product}>{product.name}</p>
        {product.configurationId && <p className={styles.hint}>{product.specs[0]?.value} · {formatMoney(product.price, product.currency)}</p>}
        <p className={styles.hint}>{copy.pickOrderHint}</p>

        <div className={styles.search}>
          <SearchIcon className={styles.searchIcon} aria-hidden="true" />
          <input
            className={styles.searchInput}
            type="search"
            value={query}
            placeholder={copy.pickOrderSearch}
            onChange={(event) => setQuery(event.target.value)}
            autoFocus
          />
        </div>

        {error && (
          <p className={styles.error} role="alert">
            {error}
          </p>
        )}

        {loading && <p className={styles.state}>{copy.pickOrderLoading}</p>}
        {!loading && shown.length === 0 && (
          <p className={styles.state}>{copy.pickOrderEmpty}</p>
        )}

        <ul className={styles.list}>
          {shown.map((row) => (
            <li key={`${row.kind}-${row.id}`}>
              <button
                type="button"
                className={styles.item}
                disabled={sendingId !== null}
                onClick={() => void attach(row)}
              >
                <span className={styles.itemTop}>
                  <span className={styles.itemName}>
                    {row.customer_name ?? copy.requestsNoName}
                  </span>
                  {/* Замір чи монтаж — різні етапи, і менеджер має
                      бачити, у що саме кладе товар. */}
                  <span className={styles.itemKind}>
                    {row.kind === "measurement"
                      ? copy.pickOrderMeasurement
                      : copy.pickOrderInstallation}
                  </span>
                </span>
                <span className={styles.itemAddress}>
                  {row.address || copy.pickOrderNoAddress}
                </span>
                {/* Скільки позицій уже лежить: те саме замовлення легко
                    зустріти двічі, і без цього рядка товар додавався б
                    удруге наосліп. */}
                {(row.items?.length ?? 0) > 0 && (
                  <span className={styles.itemCount}>
                    {copy.itemsTitle}: {row.items?.length}
                  </span>
                )}
              </button>
            </li>
          ))}
        </ul>
      </div>
    </div>,
    document.body,
  );
}
