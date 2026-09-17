import { useRef, useState } from "react";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import shared from "../header.shared.module.css";
import { useTheme } from "../../../hooks/useTheme";
import styles from "../manager/managerLayout.module.css";
import { useChatSocket } from "../../../context/ChatSocketContext";
import { useLanguage } from "../../../context/LanguageContext";
import { CATALOG_COPY } from "../../pages/customer/catalog/Catalog.copy";
import { WORKER_COPY } from "../../pages/worker/Worker.copy";
import CatalogMenu from "../customer/CatalogMenu";
import SearchBox from "../customer/SearchBox";
import NotificationsMenu from "../../shared/NotificationsMenu";
import { useLongPress } from "../../../hooks/useLongPress";
import { useNavPill } from "../../../hooks/useNavPill";
import { useShrinkOnScroll } from '../../../hooks/useShrinkOnScroll';
import ProfileSwitcher from "../../shared/ProfileSwitcher";
import PullToRefresh from "../../shared/PullToRefresh";
import SiteFooter from "../../shared/SiteFooter";

import LogoLightIcon from "../../../assets/icons/logo-light.svg?react";
import LogoDarkIcon from "../../../assets/icons/logo-dark.svg?react";
import ChatIcon from "../../../assets/icons/chat.svg?react";
import ChatActiveIcon from "../../../assets/icons/chat-active.svg?react";
import WorkerIcon from "../../../assets/icons/worker.svg?react";
import WorkerActiveIcon from "../../../assets/icons/worker-active.svg?react";

// ============================================================
//  workerLayout — оболонка сторінок майстра
//
//  Це та сама шапка, що в менеджера, з ОДНИМ вилученням: немає
//  завантаження прайсів. Це не його інструмент — майстер їздить і
//  міряє, а не веде каталог.
//
//  Стилі беремо з managerLayout.module.css навмисно, замість копії:
//  дві оболонки мають бути однакові з точністю до тієї кнопки, і два
//  файли розійшлися б із першої ж правки. Так само вже зроблено з
//  header.shared.module.css, спільним для клієнта й менеджера.
//
//  Значок кабінету свій — worker.svg замість manager.svg: у навбарі має
//  читатися, чиє це робоче місце.
// ============================================================

export default function WorkerLayout() {
  const { hasUnread } = useChatSocket();
  const { language } = useLanguage();
  const copy = WORKER_COPY[language];
  const theme = useTheme();
  const navigate = useNavigate();
  const location = useLocation();

  // На самому списку заявок лого немає: це і є «домівка» майстра.
  const isPanelHome = location.pathname === "/worker";

  // Утримання (або права кнопка) на кабінеті відкриває перемикач між
  // профілями цього пристрою. Звичайний тап працює як раніше.
  const [switcherAnchor, setSwitcherAnchor] = useState<DOMRect | null>(null);
  const profileLongPress = useLongPress({ onLongPress: setSwitcherAnchor });

  // Підкладка активного пункту нижньої навігації переїжджає між ними,
  // а не спалахує на місці. Координати рахує хук — ширину пунктів
  // ділить flex, і в CSS її не дістати.
  const bottomNavRef = useRef<HTMLElement>(null);
  useNavPill(bottomNavRef);

  // Гортають далі — острівець стискається до значків; повертаються
  // вгору — знову повний. Обидва стани однаково натискаються.
  const navCompact = useShrinkOnScroll();

  const notifications = {
    title: copy.notifications,
    empty: copy.notificationsEmpty,
    clear: copy.notificationsClear,
    close: copy.notificationsClose,
  };

  return (
    <div className={styles.layout}>
      {/* Знак оновлення. Першим у розмітці, бо він і за змістом
          перший: тягнуть за верх сторінки. Малюється все одно
          порталом у body. */}
      <PullToRefresh />
      <header className={shared.header}>
        <div className={shared.headerContainer}>
          <div className={shared.leftSection}>
            {/* Кнопка лишається в розмітці й на головній: інакше зникнення
                не мало б чого анімувати. Схований стан — .logoHidden. */}
            <button
              className={`${shared.logoBtn} ${isPanelHome ? shared.logoHidden : ''}`}
              type="button"
              onClick={() => navigate("/worker")}
              aria-label={copy.toPanel}
              title={copy.toPanel}
              aria-hidden={isPanelHome || undefined}
              tabIndex={isPanelHome ? -1 : 0}
            >
              {theme === 'dark' ? (
                <LogoDarkIcon className={shared.headerLogo} />
              ) : (
                <LogoLightIcon className={shared.headerLogo} />
              )}
            </button>

            {/* Каталог лишається: майстер дивиться, що саме за виріб він
                везе, і характеристики йому потрібні не менше, ніж
                менеджеру. Змінювати каталог він усе одно не може. */}
            <CatalogMenu
              triggerClassName={shared.catalogBtn}
              iconClassName={shared.svgIcon}
              label={CATALOG_COPY[language].pageTitle}
            />

            <SearchBox />
          </div>

          <div className={shared.rightSection}>
            <NotificationsMenu
              copy={notifications}
              triggerClassName={shared.navItem}
              iconClassName={shared.svgIcon}
              labelClassName={shared.navLabel}
            />

            <NavLink to="/chat" className={shared.navItem}>
              {({ isActive }) => (
                <>
                  <span className={shared.iconBadgeWrap}>
                    {isActive ? (
                      <ChatActiveIcon className={shared.svgIcon} />
                    ) : (
                      <ChatIcon className={shared.svgIcon} />
                    )}
                    {hasUnread && <span className={shared.unreadDot} aria-label={copy.hasUnread} />}
                  </span>
                  <span className={shared.navLabel}>{copy.chat}</span>
                </>
              )}
            </NavLink>

            <NavLink to="/profile" className={shared.navItem} {...profileLongPress}>
              {({ isActive }) => (
                <>
                  {isActive ? (
                    <WorkerActiveIcon className={shared.svgIcon} />
                  ) : (
                    <WorkerIcon className={shared.svgIcon} />
                  )}
                  <span className={shared.navLabel}>{copy.account}</span>
                </>
              )}
            </NavLink>
          </div>
        </div>
      </header>

      <main className={styles.mainContent}>
        <Outlet />
      </main>

      <footer className={styles.footer}>
        <div className={styles.footerContainer}>
          <SiteFooter />
        </div>
      </footer>

      <nav
        ref={bottomNavRef}
        className={`${shared.bottomNav} ${navCompact ? shared.bottomNavCompact : ''}`} aria-label={copy.navigation}>
        <NotificationsMenu
          copy={notifications}
          triggerClassName={shared.bottomNavItem}
          iconClassName={shared.svgIcon}
          labelClassName={shared.bottomNavLabel}
        />

        <NavLink
          to="/chat"
          className={({ isActive }) => `${shared.bottomNavItem} ${isActive ? shared.bottomNavActive : ""}`}
          aria-label={copy.chat}
        >
          {({ isActive }) => (
            <>
              <span className={shared.iconBadgeWrap}>
                {isActive ? (
                  <ChatActiveIcon className={shared.svgIcon} />
                ) : (
                  <ChatIcon className={shared.svgIcon} />
                )}
                {hasUnread && <span className={shared.unreadDot} aria-label={copy.hasUnread} />}
              </span>
              <span className={shared.bottomNavLabel}>{copy.chats}</span>
            </>
          )}
        </NavLink>

        <NavLink
          to="/profile"
          className={({ isActive }) => `${shared.bottomNavItem} ${isActive ? shared.bottomNavActive : ""}`}
          aria-label={copy.account}
          {...profileLongPress}
        >
          {({ isActive }) => (
            <>
              {isActive ? (
                <WorkerActiveIcon className={shared.svgIcon} />
              ) : (
                <WorkerIcon className={shared.svgIcon} />
              )}
              <span className={shared.bottomNavLabel}>{copy.profile}</span>
            </>
          )}
        </NavLink>
      </nav>

      <ProfileSwitcher anchor={switcherAnchor} onClose={() => setSwitcherAnchor(null)} />
    </div>
  );
}
