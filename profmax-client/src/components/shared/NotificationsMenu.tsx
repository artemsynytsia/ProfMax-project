import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import styles from "./NotificationsMenu.module.css";
import { useNotifications } from "../../context/NotificationContext";
import { useLanguage } from "../../context/LanguageContext";
import NotificationIcon from "../../assets/icons/notification.svg?react";
import ClearIcon from "../../assets/icons/clear.svg?react";

// ============================================================
//  NotificationsMenu — розділ «Сповіщення» в шапці
//
//  Доти кнопка стояла disabled із підписом «скоро», хоча показувати їй
//  було що: NotificationContext веде історію з першого дня, просто її
//  ніде не було видно, крім кабінету.
//
//  Поповер, а не сторінка: сповіщення читають мимохідь, не перериваючи
//  того, що робили. Механіка та сама, що в характеристик товару й
//  попапів у картці заявки — портал у body з фіксованими координатами,
//  інакше блок ріже перша ж коробка з overflow на шляху.
// ============================================================

export interface NotificationsMenuCopy {
  title: string;
  empty: string;
  clear: string;
}

interface Props {
  copy: NotificationsMenuCopy;
  /** Клас кнопки-тригера — свій у кожної шапки. */
  triggerClassName: string;
  iconClassName: string;
  labelClassName?: string;
  /** Підпис поруч зі значком; на телефоні шапка його не показує. */
  showLabel?: boolean;
}

/** Скільки записів показуємо. Далі це вже не «сповіщення», а журнал. */
const VISIBLE = 12;

export default function NotificationsMenu({
  copy,
  triggerClassName,
  iconClassName,
  labelClassName,
  showLabel = true,
}: Props) {
  const { history, clearHistory } = useNotifications();
  const { language } = useLanguage();
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<{ top: number; right: number; width: number } | null>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);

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

    const close = (event: MouseEvent) => {
      if (!triggerRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };

    // Прокрутка й зміна розміру відв'язують поповер від кнопки, тож
    // перераховуємо координати, а не ховаємо його.
    window.addEventListener("mousedown", close);
    window.addEventListener("keydown", onKey);
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => {
      window.removeEventListener("mousedown", close);
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
    };
  }, [open]);

  const stamp = (value: number) =>
    new Date(value).toLocaleString(language === "uk" ? "uk-UA" : "en-GB", {
      day: "2-digit",
      month: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    });

  const shown = history.slice(0, VISIBLE);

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
          // могла зсунутись, якщо поповер змінив висоту сторінки.
          if (!open) place();
          setOpen((value) => !value);
        }}
      >
        <span className={styles.iconWrap}>
          <NotificationIcon className={iconClassName} />
          {history.length > 0 && <span className={styles.dot} aria-hidden="true" />}
        </span>
        {showLabel && <span className={labelClassName}>{copy.title}</span>}
      </button>

      {open &&
        pos &&
        createPortal(
          <div
            className={styles.panel}
            style={{ top: pos.top, right: pos.right, width: pos.width }}
            role="dialog"
            aria-label={copy.title}
            // Клік усередині не має закривати поповер: слухач висить на
            // вікні й інакше спрацював би на «Очистити».
            onMouseDown={(event) => event.stopPropagation()}
          >
            <header className={styles.head}>
              <h2 className={styles.title}>{copy.title}</h2>
              {history.length > 0 && (
                <button type="button" className={styles.clear} onClick={clearHistory}>
                  <ClearIcon className={styles.clearIcon} aria-hidden="true" />
                  {copy.clear}
                </button>
              )}
            </header>

            {shown.length === 0 ? (
              <p className={styles.empty}>{copy.empty}</p>
            ) : (
              <ul className={styles.list}>
                {shown.map((item) => (
                  <li key={item.id} className={styles.item}>
                    <p className={styles.message}>{item.message}</p>
                    <span className={styles.time}>{stamp(item.createdAt)}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>,
          document.body,
        )}
    </>
  );
}
