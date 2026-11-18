import { useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import styles from "./NotificationsMenu.module.css";
import { useNotifications } from "../../context/NotificationContext";
import { useLanguage } from "../../context/LanguageContext";
import NotificationIcon from "../../assets/icons/notification.svg?react";
import NoNotificationIcon from "../../assets/icons/nonotification.svg?react";
import ClearIcon from "../../assets/icons/clear.svg?react";
import CancelIcon from "../../assets/icons/cancel.svg?react";
import { useScrollLock } from "../../hooks/useScrollLock";
import { useDismissAnimation } from "../../hooks/useDismissAnimation";

// ============================================================
//  NotificationsMenu — розділ «Сповіщення» в шапці
//
//  Доти кнопка стояла disabled із підписом «скоро», хоча показувати їй
//  було що: NotificationContext веде історію з першого дня, просто її
//  ніде не було видно, крім кабінету.
//
//  ДВА вигляди, і це не примха:
//
//    десктоп — поповер біля кнопки. Сповіщення читають мимохідь, не
//      перериваючи того, що робили;
//    телефон — окремий екран на всю площу. Поповер там не працював
//      узагалі: у менеджера кнопка живе в НИЖНІЙ навігації, і панель,
//      прив'язана до її нижнього краю, малювалася під межею екрана.
//      Кнопка була справна, просто її результату ніхто не бачив.
//
//  Повний екран — той самий прийом, що в пошуку на телефоні: там теж
//  замість крихітної випадайки відкривається окремий шар.
// ============================================================

export interface NotificationsMenuCopy {
  title: string;
  empty: string;
  clear: string;
  close: string;
}

interface Props {
  copy: NotificationsMenuCopy;
  /** Клас кнопки-тригера — свій у кожної шапки. */
  triggerClassName: string;
  iconClassName: string;
  labelClassName?: string;
  /** Підпис поруч зі значком; на телефоні шапка його не показує. */
  showLabel?: boolean;
  /** Свій значок замість дзвіночка з файлу — бічне меню малює всі
   *  значки однією товщиною лінії. */
  icon?: ReactNode;
}


/** Та сама межа, що в шапці й нижній навігації. */
const MOBILE = "(max-width: 640px)";

export default function NotificationsMenu({
  copy,
  triggerClassName,
  iconClassName,
  labelClassName,
  showLabel = true,
  icon,
}: Props) {
  const { history, clearHistory, unreadCount, markSeen } = useNotifications();
  const { language } = useLanguage();
  const [open, setOpen] = useState(false);
  // Закриття плавне: поповер гасне, а аркуш на телефоні з'їжджає вниз.
  // Усередині закриваємо ТІЛЬКИ через requestClose — прямий setOpen(false)
  // обриває анімацію на першому ж кадрі.
  const { closing, requestClose } = useDismissAnimation(() => setOpen(false), 220);
  const [pos, setPos] = useState<{ top: number; right: number; width: number } | null>(null);
  const [isMobile, setIsMobile] = useState(
    () => typeof window !== "undefined" && window.matchMedia(MOBILE).matches,
  );
  const triggerRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const mq = window.matchMedia(MOBILE);
    const onChange = () => setIsMobile(mq.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  /** Поповер тримається своєї кнопки, але не вилазить за край вікна. */
  const place = () => {
    const rect = triggerRef.current?.getBoundingClientRect();
    if (!rect) return;
    const width = Math.min(340, window.innerWidth - 24);
    setPos({
      top: rect.bottom + 10,
      // Прив'язка правим краєм: кнопка стоїть у правій частині шапки, і
      // при прив'язці лівим поповер вилазив би за екран.
      right: Math.max(12, window.innerWidth - rect.right),
      width,
    });
  };

  useEffect(() => {
    if (!open) return;

    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") requestClose();
    };
    window.addEventListener("keydown", onKey);

    // На повному екрані закривати «кліком повз» нічого: панель займає
    // усе, і єдиний вихід — власна кнопка.
    if (isMobile) {
      return () => window.removeEventListener("keydown", onKey);
    }

    const close = (event: MouseEvent) => {
      if (!triggerRef.current?.contains(event.target as Node)) requestClose();
    };

    // Прокрутка й зміна розміру відв'язують поповер від кнопки, тож
    // перераховуємо координати, а не ховаємо його.
    window.addEventListener("mousedown", close);
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => {
      window.removeEventListener("mousedown", close);
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
    };
  }, [open, isMobile]);

  // Панель на телефоні займає весь екран, і сторінка під нею стоїть.
  // Блокування прокрутки — спільним хуком: він тримає html і body
  // (на самому body воно не діє: прокруткою керує html) і рахує
  // вкладені вікна, щоб верхнє не розблоковувало сторінку за нижнє.
  useScrollLock(open && isMobile);

  const stamp = (value: number) =>
    new Date(value).toLocaleString(language === "uk" ? "uk-UA" : "en-GB", {
      day: "2-digit",
      month: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    });


  /** Нутрощі однакові в обох виглядах — різна лише коробка навколо. */
  const panel = (
    <>
      <header className={styles.head}>
        <h2 className={styles.title}>{copy.title}</h2>
        <div className={styles.headActions}>
          {history.length > 0 && (
            <button type="button" className={styles.clear} onClick={clearHistory}>
              <ClearIcon className={styles.clearIcon} aria-hidden="true" />
              {copy.clear}
            </button>
          )}
          {isMobile && (
            <button
              type="button"
              className={styles.close}
              onClick={requestClose}
              aria-label={copy.close}
            >
              <CancelIcon className={styles.closeIcon} aria-hidden="true" />
            </button>
          )}
        </div>
      </header>

      {history.length === 0 ? (
        // Порожньо — це стан, а не помилка, тому картинка й спокійний
        // рядок, а не сухий текст у кутку.
        <div className={styles.empty}>
          <NoNotificationIcon className={styles.emptyIcon} aria-hidden="true" />
          <p className={styles.emptyText}>{copy.empty}</p>
        </div>
      ) : (
        <ul className={styles.list}>
          {history.map((item) => (
            <li key={item.id} className={styles.item}>
              <p className={styles.message}>{item.message}</p>
              <span className={styles.time}>{stamp(item.createdAt)}</span>
            </li>
          ))}
        </ul>
      )}
    </>
  );

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        className={triggerClassName}
        aria-expanded={open}
        aria-label={copy.title}
        onClick={() => {
          // Координати рахуємо ДО відкриття: після нього кнопка вже
          // могла зсунутись, якщо панель змінила висоту сторінки.
          if (!open && !isMobile) place();
          // Відкрили перелік — усе, що в ньому лежить, побачено, і
          // крапка гасне. Доти вона висіла, доки історію не очистять:
          // єдиним способом прибрати позначку було стерти самі
          // сповіщення, тобто прочитати їх означало втратити.
          if (!open) markSeen();
          setOpen((value) => !value);
        }}
      >
        <span className={styles.iconWrap}>
          {icon ?? <NotificationIcon className={iconClassName} />}
          {unreadCount > 0 && <span className={styles.dot} aria-hidden="true" />}
        </span>
        {showLabel && <span className={labelClassName}>{copy.title}</span>}
      </button>

      {open &&
        isMobile &&
        createPortal(
          <div
            className={`${styles.sheet} ${closing ? styles.sheetClosing : ""}`}
            role="dialog"
            aria-modal="true"
            aria-label={copy.title}
          >
            {panel}
          </div>,
          document.body,
        )}

      {open &&
        !isMobile &&
        pos &&
        createPortal(
          <div
            className={`${styles.panel} ${closing ? styles.panelClosing : ""}`}
            style={{ top: pos.top, right: pos.right, width: pos.width }}
            role="dialog"
            aria-label={copy.title}
            // Клік усередині не має закривати поповер: слухач висить на
            // вікні й інакше спрацював би на «Очистити».
            onMouseDown={(event) => event.stopPropagation()}
          >
            {panel}
          </div>,
          document.body,
        )}
    </>
  );
}
