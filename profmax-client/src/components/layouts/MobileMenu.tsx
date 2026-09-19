import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Link, useLocation } from 'react-router-dom';
import styles from './MobileMenu.module.css';
import HamburgerIcon from '../../assets/icons/hamburger.svg?react';
import CloseIcon from '../../assets/icons/close.svg?react';
import ChevronIcon from '../../assets/icons/chevron.svg?react';
import SearchBox from './customer/SearchBox';
import NotificationsMenu, { type NotificationsMenuCopy } from '../shared/NotificationsMenu';
import { CATEGORIES, findCategory } from '../pages/customer/catalog/catalog.taxonomy';
import { CATALOG_COPY, subcategoryLabel } from '../pages/customer/catalog/Catalog.copy';
import { useLanguage } from '../../context/LanguageContext';
import { useIsMobile } from '../../hooks/useIsMobile';
import { useScrollLock } from '../../hooks/useScrollLock';

// ============================================================
//  MobileMenu — гамбургер і бічне меню на телефоні
//
//  На вузькому екрані в шапці було п'ять-шість значків в один ряд:
//  лого, «Каталог», пошук, сповіщення, у менеджера ще й оновлення
//  прайсів. Людина бачила перелік кнопок, а не сторінку. Тепер у шапці
//  лишаються лише лого й гамбургер, а все інше — у бічному меню.
//
//  Меню займає половину екрана, друга половина — та сама розмита
//  підкладка, що й під аркушами в решті застосунку.
//
//  Каталог у меню — розділи з підрозділами. Відкритий зараз розділ
//  підсвічений і розгорнутий: повернувшись у меню з каталогу, людина
//  бачить, де вона, а не починає шукати заново. Розгорнутий розділ
//  лишається розгорнутим і між відкриттями: меню ніколи не
//  розмонтовується, лише ховається.
//
//  Саме тому пошук і сповіщення живуть усередині меню постійно: їхні
//  вікна — портали, і якби меню зникало з розмітки, вікно пошуку
//  закривалося б тієї ж миті, коли меню ховається.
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
  /** Додаткові пункти — у менеджера це оновлення прайсів. */
  extra?: { label: string; icon: ReactNode; onClick: () => void }[];
}

export default function MobileMenu({ triggerClassName, iconClassName, notificationsCopy, extra }: Props) {
  const { language } = useLanguage();
  const t = COPY[language];
  const catalog = CATALOG_COPY[language];
  const isPhone = useIsMobile();
  const location = useLocation();

  const [open, setOpen] = useState(false);
  const [expanded, setExpanded] = useState<string | null>(null);
  const closeRef = useRef<HTMLButtonElement>(null);

  // Де людина зараз: /catalog/<розділ>/<підрозділ>
  const [, section, catSlug, subSlug] = location.pathname.split('/');
  const activeCategory = section === 'catalog' ? findCategory(catSlug)?.slug : undefined;
  const activeSub = activeCategory
    ? subSlug ?? findCategory(activeCategory)?.subcategories[0]
    : undefined;

  useScrollLock(open);

  useEffect(() => {
    if (!open) return;
    closeRef.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  const openMenu = () => {
    // Розгортаємо той розділ, у якому людина зараз. Поза каталогом —
    // лишаємо той, що був розгорнутий минулого разу.
    if (activeCategory) setExpanded(activeCategory);
    setOpen(true);
  };
  const close = () => setOpen(false);

  // Номер пункту для поступової появи: пункти виїжджають один за одним.
  const order = (i: number) => ({ '--i': i }) as CSSProperties;

  return (
    <>
      <button
        type="button"
        className={`${triggerClassName} ${styles.trigger}`}
        onClick={openMenu}
        aria-label={t.open}
        aria-expanded={open}
      >
        <HamburgerIcon className={`${iconClassName} ${styles.triggerIcon}`} aria-hidden="true" />
      </button>

      {isPhone &&
        createPortal(
          <div className={`${styles.root} ${open ? styles.open : ''}`} aria-hidden={!open}>
            <div className={styles.backdrop} onClick={close} />

            <aside className={styles.panel} role="dialog" aria-modal="true" aria-label={t.menu}>
              <div className={styles.head}>
                <span className={styles.title}>{t.menu}</span>
                <button
                  ref={closeRef}
                  type="button"
                  className={styles.close}
                  onClick={close}
                  aria-label={t.close}
                  tabIndex={open ? 0 : -1}
                >
                  <CloseIcon className={styles.closeIcon} aria-hidden="true" />
                </button>
              </div>

              <nav className={styles.body}>
                <div className={styles.item} style={order(0)}>
                  <SearchBox
                    phoneTriggerClassName={styles.row}
                    phoneTriggerLabel={t.search}
                    onPhoneOpen={close}
                  />
                </div>

                {/* Капчур, а не звичайний клік: меню ховається раніше, ніж
                    своє вікно відкриє NotificationsMenu, — і вікно стає
                    зверху, а не під меню. */}
                <div className={styles.item} style={order(1)} onClickCapture={close}>
                  <NotificationsMenu
                    copy={notificationsCopy}
                    triggerClassName={styles.row}
                    iconClassName={iconClassName}
                    labelClassName={styles.rowLabel}
                  />
                </div>

                {extra?.map((action) => (
                  <div key={action.label} className={styles.item} style={order(2)}>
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

                <p className={`${styles.item} ${styles.section}`} style={order(3)}>
                  {t.catalog}
                </p>

                <ul className={styles.list}>
                  {CATEGORIES.map(({ slug, Icon, subcategories }, i) => {
                    const isOpen = expanded === slug;
                    const isActive = activeCategory === slug;
                    return (
                      <li key={slug} className={styles.item} style={order(4 + i)}>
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
          </div>,
          document.body,
        )}
    </>
  );
}
