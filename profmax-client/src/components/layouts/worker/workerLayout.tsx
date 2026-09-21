import { useRef, useState } from "react";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import shared from "../header.shared.module.css";
import { useTheme } from "../../../hooks/useTheme";
import styles from "../manager/managerLayout.module.css";
import { useChatSocket } from "../../../context/ChatSocketContext";
import { useLanguage } from "../../../context/LanguageContext";
import { WORKER_COPY } from "../../pages/worker/Worker.copy";
import MobileMenu from "../MobileMenu";
import CatalogMenu from "../customer/CatalogMenu";
import { CATALOG_COPY } from "../../pages/customer/catalog/Catalog.copy";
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
  const isChatPage = location.pathname.startsWith("/chat");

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
      {/* У чаті жесту «потягни, щоб оновити» немає: розмова має власну
          прокрутку, і тягнення вниз біля її верху перехоплювалося як
          оновлення сторінки — гортати історію повідомлень не виходило. */}
      {!isChatPage && <PullToRefresh />}
      <header className={shared.header}>
        <div className={shared.headerContainer}>
          <div className={shared.leftSection}>
            {/* Знак магазину стоїть у шапці ЗАВЖДИ і завжди веде додому:
                людині не треба гадати, чи буде він на цій сторінці. */}
            <button
              className={shared.logoBtn}
              type="button"
              onClick={() => navigate("/worker")}
              aria-label={copy.toPanel}
              title={copy.toPanel}
            >
              {theme === 'dark' ? (
                <LogoDarkIcon className={shared.headerLogo} preserveAspectRatio="none" />
              ) : (
                <LogoLightIcon className={shared.headerLogo} preserveAspectRatio="none" />
              )}
            </button>


            {/* Каталог лишається: майстер дивиться, що саме за виріб він
                везе, і характеристики йому потрібні не менше, ніж
                менеджеру. Змінювати каталог він усе одно не може. */}
            {/* На ПК «Каталог» — просто підпис у шапці, як було до
                гамбургера; на планшеті й телефоні каталог у бічному меню. */}
            <span className={shared.pcOnly}>
              <CatalogMenu
                triggerClassName={shared.catalogBtn}
                label={CATALOG_COPY[language].pageTitle}
                showIcon={false}
              />
            </span>

            <span className={shared.desktopOnly}>
              <SearchBox />
            </span>

          </div>

          <div className={shared.rightSection}>
            <span className={shared.pcOnly}>
              <NotificationsMenu
                copy={notifications}
                triggerClassName={shared.navItem}
                iconClassName={shared.svgIcon}
                labelClassName={shared.navLabel}
              />
            </span>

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

          {/* Гамбургер — лише на планшеті й телефоні (.burgerOnly). На ПК
              шапка звична: каталог, пошук, сповіщення, профіль. */}
          <span className={shared.burgerOnly}>
            <MobileMenu
              triggerClassName={shared.iconBtn}
              iconClassName={shared.svgIcon}
              notificationsCopy={notifications}
            />
          </span>
        </div>
      </header>

      <main className={styles.mainContent}>
        <Outlet />
      </main>

      {/* У чаті підвалу немає — так само, як у клієнта: розмова має
          власну прокрутку, і друга зона прокрутки під нею заводила
          замість кінця розмови в контакти магазину. */}
      {!isChatPage && (
        <footer className={styles.footer}>
          <div className={styles.footerContainer}>
            <SiteFooter />
          </div>
        </footer>
      )}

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
