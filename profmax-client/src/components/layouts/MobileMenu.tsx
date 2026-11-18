import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Link, useLocation } from 'react-router-dom';
import styles from './MobileMenu.module.css';
import ChevronIcon from '../../assets/icons/chevron.svg?react';
import SearchBox from './customer/SearchBox';
import NotificationsMenu, { type NotificationsMenuCopy } from '../shared/NotificationsMenu';
import { useVisibleCatalog } from '../pages/customer/catalog/useVisibleCatalog';
import { CATALOG_COPY, subcategoryLabel } from '../pages/customer/catalog/Catalog.copy';
import { useLanguage } from '../../context/LanguageContext';
import { COMPACT_QUERY, useIsMobile } from '../../hooks/useIsMobile';
import { useScrollLock } from '../../hooks/useScrollLock';
import { useNotifications } from '../../context/NotificationContext';

// ============================================================
//  MobileMenu — гамбургер і бічне меню
//
//  Спершу це було меню лише для телефона: там у шапці стояло п'ять-шість
//  значків в один ряд, і людина бачила перелік кнопок, а не сторінку.
//  Тепер той самий гамбургер стоїть і на комп'ютері — замість «Каталогу»
//  з випадайкою: каталог в одному місці на всіх екранах.
//
//  На телефоні в меню ще й пошук, сповіщення та дії ролі (у менеджера —
//  оновлення прайсів): із шапки там зникло все, крім лого й гамбургера.
//  На комп'ютері ці речі й так стоять у шапці, тож у меню лише каталог.
//
//  Панель виїжджає з того боку, де стоїть гамбургер: на телефоні він
//  праворуч, на комп'ютері — ліворуч, одразу за лого. Друга частина
//  екрана — та сама розмита підкладка, що й під аркушами.
//
//  ── Гамбургер стає хрестиком ──
//  Три лінії значка плавно складаються в хрестик і назад. Щоб це було
//  видно, над панеллю висить копія кнопки — рівно там, де стоїть кнопка в
//  шапці: сама шапка лежить під підкладкою й перекрити меню не може.
//  Людина бачить, як ЇЇ кнопка перетворюється, а не нову кнопку деінде.
//
//  Каталог у меню — розділи з підрозділами. Відкритий зараз розділ
//  підсвічений і розгорнутий, поточний підрозділ позначений. Меню ніколи
//  не розмонтовується, лише ховається, тож розгорнутий розділ пам'ятається
//  між відкриттями, а вікна пошуку й сповіщень (портали) не закриваються
//  разом із ним.
// ============================================================

const COPY = {
  uk: {
    open: 'Відкрити меню',
    close: 'Закрити меню',
    menu: 'Меню',
    search: 'Пошук',
    catalog: 'Каталог',
  },
  en: {
    open: 'Open menu',
    close: 'Close menu',
    menu: 'Menu',
    search: 'Search',
    catalog: 'Catalogue',
  },
} as const;

interface Props {
  /** Клас кнопки-гамбургера — кнопки шапки мають спільний вигляд. */
  triggerClassName: string;
  /** Клас значків шапки: з ним значки меню беруть той самий колір і тему. */
  iconClassName: string;
  notificationsCopy: NotificationsMenuCopy;
  /** Додаткові пункти для телефона — у менеджера це оновлення прайсів. */
  extra?: { label: string; icon: ReactNode; onClick: () => void }[];
}

interface Anchor {
  top: number;
  left: number;
  width: number;
  height: number;
  side: 'left' | 'right';
}

/** Три лінії, що складаються в хрестик. Той самий малюнок, що hamburger.svg
 *  і close.svg, — лише намальований лініями, які можна рухати. */
function MorphIcon({ open, className }: { open: boolean; className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      className={`${styles.morph} ${open ? styles.morphOpen : ''} ${className ?? ''}`}
      aria-hidden="true"
    >
      <line className={styles.l1} x1="4" y1="7" x2="20" y2="7" />
      <line className={styles.l2} x1="4" y1="12" x2="20" y2="12" />
      <line className={styles.l3} x1="4" y1="17" x2="20" y2="17" />
    </svg>
  );
}

export default function MobileMenu({
  triggerClassName,
  iconClassName,
  notificationsCopy,
  extra,
}: Props) {
  const { language } = useLanguage();
  const categories = useVisibleCatalog();
  const t = COPY[language];
  const catalog = CATALOG_COPY[language];
  // «Телефон» тут — уся компактна оболонка (до 1024px): там пошук і дії
  // ролі живуть у меню, а не в шапці.
  const isPhone = useIsMobile(COMPACT_QUERY);
  // Сповіщення тепер у меню, тож про нові має казати сам гамбургер —
  // інакше з шапки їх не видно зовсім.
  const { unreadCount } = useNotifications();
  const location = useLocation();

  const [open, setOpen] = useState(false);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [anchor, setAnchor] = useState<Anchor | null>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const toggleRef = useRef<HTMLButtonElement>(null);

  // Де людина зараз: /catalog/<розділ>/<підрозділ>
  const [, section, catSlug, subSlug] = location.pathname.split('/');
  const current = section === 'catalog' ? categories.find(item => item.slug === catSlug) : undefined;
  const activeCategory = current?.slug;
  const activeSub = current ? subSlug ?? current.subcategories[0] : undefined;

  useScrollLock(open);

  useEffect(() => {
    if (!open) return;
    toggleRef.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  const openMenu = () => {
    const rect = triggerRef.current?.getBoundingClientRect();
    if (rect) {
      setAnchor({
        top: rect.top,
        left: rect.left,
        width: rect.width,
        height: rect.height,
        side: rect.left + rect.width / 2 < window.innerWidth / 2 ? 'left' : 'right',
      });
    }
    // Розгортаємо той розділ, у якому людина зараз. Поза каталогом —
    // лишаємо той, що був розгорнутий минулого разу.
    if (activeCategory) setExpanded(activeCategory);
    // Відкриваємо на наступному кадрі: копія кнопки над панеллю має
    // спершу з'явитися гамбургером, і лише тоді скластися в хрестик —
    // змонтована одразу хрестиком, вона не мала б із чого переходити.
    requestAnimationFrame(() => setOpen(true));
  };
  const close = () => setOpen(false);

  // Номер пункту для поступової появи: пункти виїжджають один за одним.
  const order = (i: number) => ({ '--i': i }) as CSSProperties;
  // Пошук і дії ролі — лише на телефоні (на ПК вони в шапці), сповіщення
  // — на всіх екранах. Профіль у меню не дублюємо: на ПК він у шапці, на
  // телефоні — в нижній навігації.
  const rows = (isPhone ? 1 + (extra?.length ?? 0) : 0) + 1;
  const side = anchor?.side ?? (isPhone ? 'right' : 'left');

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        className={`${triggerClassName} ${styles.trigger}`}
        onClick={openMenu}
        aria-label={t.open}
        aria-expanded={open}
      >
        <MorphIcon open={open} className={`${iconClassName} ${styles.triggerIcon}`} />
        {unreadCount > 0 && <span className={styles.triggerDot} aria-hidden="true" />}
      </button>

      {createPortal(
        <div
          className={`${styles.root} ${open ? styles.open : ''} ${side === 'left' ? styles.fromLeft : styles.fromRight}`}
          aria-hidden={!open}
        >
          <div className={styles.backdrop} onClick={close} />

          <aside className={styles.panel} role="dialog" aria-modal="true" aria-label={t.menu}>
            <div
              className={`${styles.head} ${side === 'left' ? styles.headLeft : ''}`}
              style={
                anchor
                  ? { height: anchor.top * 2 + anchor.height, paddingTop: 0, paddingBottom: 0 }
                  : undefined
              }
            >
              <span className={styles.title}>{t.menu}</span>
            </div>

            <nav className={styles.body}>
              {isPhone && (
                <div className={styles.item} style={order(0)}>
                  <SearchBox
                    phoneTriggerClassName={styles.row}
                    phoneTriggerLabel={t.search}
                    onPhoneOpen={close}
                  />
                </div>
              )}

              {/* Капчур, а не звичайний клік: меню ховається раніше, ніж
                  своє вікно відкриє NotificationsMenu, — і вікно стає
                  зверху, а не під меню. */}
              <div className={styles.item} style={order(1)} onClickCapture={close}>
                <NotificationsMenu
                  copy={notificationsCopy}
                  triggerClassName={styles.row}
                  // Свій клас, а не клас значків шапки: той тримає 24px через
                  // !important, і дзвіночок виходив більшим за сусідів у меню.
                  iconClassName={styles.rowIcon}
                  labelClassName={styles.rowLabel}
                />
              </div>

              {isPhone && (
                <>

                  {extra?.map((action, i) => (
                    <div key={action.label} className={styles.item} style={order(2 + i)}>
                      <button
                        type="button"
                        className={styles.row}
                        onClick={() => {
                          close();
                          action.onClick();
                        }}
                        tabIndex={open ? 0 : -1}
                      >
                        {action.icon}
                        <span className={styles.rowLabel}>{action.label}</span>
                      </button>
                    </div>
                  ))}
                </>
              )}

              <p className={`${styles.item} ${styles.section}`} style={order(rows)}>
                {t.catalog}
              </p>

              <ul className={styles.list}>
                {categories.map(({ slug, Icon, subcategories }, i) => {
                  const isOpen = expanded === slug;
                  const isActive = activeCategory === slug;
                  return (
                    <li key={slug} className={styles.item} style={order(rows + 1 + i)}>
                      <button
                        type="button"
                        className={`${styles.cat} ${isActive ? styles.catActive : ''}`}
                        onClick={() => setExpanded(isOpen ? null : slug)}
                        aria-expanded={isOpen}
                        tabIndex={open ? 0 : -1}
                      >
                        <Icon className={styles.catIcon} aria-hidden="true" />
                        <span className={styles.catLabel}>{catalog.categories[slug]}</span>
                        <ChevronIcon
                          className={`${styles.chevron} ${isOpen ? styles.chevronOpen : ''}`}
                          aria-hidden="true"
                        />
                      </button>

                      {/* Висота розкривається через grid-template-rows 0fr → 1fr:
                          так плавно їде будь-яка кількість підрозділів, без
                          магічного max-height, що обрізав би довгий список. */}
                      <div className={`${styles.subs} ${isOpen ? styles.subsOpen : ''}`}>
                        <div className={styles.subsInner}>
                          {subcategories.map((sub) => {
                            const subActive = isActive && activeSub === sub;
                            return (
                              <Link
                                key={sub}
                                to={`/catalog/${slug}/${sub}`}
                                className={`${styles.sub} ${subActive ? styles.subActive : ''}`}
                                aria-current={subActive ? 'page' : undefined}
                                onClick={close}
                                tabIndex={open && isOpen ? 0 : -1}
                              >
                                {subcategoryLabel(catalog, slug, sub)}
                              </Link>
                            );
                          })}
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </nav>
          </aside>

          {/* Копія кнопки шапки над панеллю — саме вона й перетворюється на
              хрестик. Стоїть рівно там, де кнопка в шапці. */}
          {anchor && (
            <button
              ref={toggleRef}
              type="button"
              className={styles.toggle}
              style={{ top: anchor.top, left: anchor.left, width: anchor.width, height: anchor.height }}
              onClick={close}
              aria-label={t.close}
              tabIndex={open ? 0 : -1}
            >
              <MorphIcon open={open} className={styles.toggleIcon} />
            </button>
          )}
        </div>,
        document.body,
      )}
    </>
  );
}
