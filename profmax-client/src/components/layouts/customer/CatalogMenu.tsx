import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import styles from './CatalogMenu.module.css';
import CategoryTabs from '../../pages/customer/catalog/CategoryTabs';
import { findCategory } from '../../pages/customer/catalog/catalog.taxonomy';
import CatalogIcon from '../../../assets/icons/catalog.svg?react';
import CatalogActiveIcon from '../../../assets/icons/catalog-active.svg?react';

// ============================================================
//  CatalogMenu — кнопка «Каталог» у шапці з випадайкою категорій
//
//  Панель показується при наведенні на десктопі. Мобільного варіанту в
//  неї немає й не треба: без курсора наведення не існує, тому там
//  «Каталог» лишається звичайним посиланням на /catalog — а це саме те,
//  що потрібно пальцю.
//
//  Сама кнопка теж завжди посилання, а не перемикач: клік має вести в
//  каталог і на телефоні, і на комп'ютері однаково.
// ============================================================

/** Скільки чекаємо перед закриттям після того, як курсор пішов.
 *  Без цієї паузи меню гасне, поки курсор їде від кнопки до панелі. */
const CLOSE_DELAY_MS = 150;

interface Props {
  /** Клас оформлення кнопки — типографіка шапки лишається за шапкою. */
  triggerClassName: string;
  /** Клас іконки, той самий, що в решти розділів шапки. */
  iconClassName?: string;
  label: string;
  /** false — лише підпис, без значка (шапка ПК). */
  showIcon?: boolean;
}

export default function CatalogMenu({ triggerClassName, iconClassName, label, showIcon = true }: Props) {
  const [openLocation, setOpenLocation] = useState<string | null>(null);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const location = useLocation();
  const open = openLocation === location.key;

  // Другий сегмент шляху — той самий спосіб, яким CatalogPage читає його
  // з useParams(). Тут беремо напряму з pathname: цей компонент стоїть у
  // шапці над Routes, а не всередині маршруту /catalog/:category.
  const activeCategory = findCategory(location.pathname.split('/')[2])?.slug;

  const cancelClose = useCallback(() => {
    if (closeTimer.current) {
      clearTimeout(closeTimer.current);
      closeTimer.current = null;
    }
  }, []);

  const openNow = useCallback(() => {
    cancelClose();
    setOpenLocation(location.key);
  }, [cancelClose, location.key]);

  const closeSoon = useCallback(() => {
    cancelClose();
    closeTimer.current = setTimeout(() => setOpenLocation(null), CLOSE_DELAY_MS);
  }, [cancelClose]);

  const closeNow = useCallback(() => {
    cancelClose();
    setOpenLocation(null);
  }, [cancelClose]);

  useEffect(() => cancelClose, [cancelClose]);

  // The panel is visible only for the navigation entry where it was opened.

  return (
    <div
      className={styles.wrapper}
     
      onMouseEnter={openNow}
      onMouseLeave={closeSoon}
      // Фокус приходить з кнопки або з посилань усередині панелі — тому
      // слухаємо на обгортці, а не на кожному елементі окремо.
      onFocus={openNow}
      onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) closeSoon(); }}
      onKeyDown={(event) => {
        if (event.key === 'Escape') closeNow();
      }}
    >
      {/* Іконка активна, поки ми в каталозі — так само, як решта розділів
          у шапці. Порівнюємо початок шляху, а не рівність: усередині
          каталогу адреса має ще категорію й підрозділ
          (/catalog/doors/interior), і на них розділ теж активний. */}
      <Link to="/catalog" className={triggerClassName}>
        {!showIcon ? null : location.pathname.startsWith('/catalog') ? (
          <CatalogActiveIcon className={iconClassName} />
        ) : (
          <CatalogIcon className={iconClassName} />
        )}
        {label}
      </Link>

      {/* Панель лишається в розмітці й ховається через visibility —
          так вона плавно з'являється й водночас випадає з порядку
          табуляції, поки закрита (на відміну від самої лише прозорості) */}
      <div className={`${styles.panel} ${open ? styles.panelOpen : ''}`}>
        <CategoryTabs variant="menu" activeCategory={activeCategory} onSelect={closeNow} />
      </div>
    </div>
  );
}
