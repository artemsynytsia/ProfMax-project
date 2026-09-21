import { useRef, useState } from "react";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import styles from "./customerLayout.module.css";
import { useChatSocket } from "../../../context/ChatSocketContext";
import { useLongPress } from "../../../hooks/useLongPress";
import { useNavPill } from "../../../hooks/useNavPill";
import { useShrinkOnScroll } from '../../../hooks/useShrinkOnScroll';
import ProfileSwitcher from "../../shared/ProfileSwitcher";
import { useCart } from "../../../context/CartContext";
import { useUser } from "../../../hooks/useUser";
import { useLanguage } from "../../../context/LanguageContext";
import { useTheme } from "../../../hooks/useTheme";
import { NAV_COPY } from "./customerLayout.copy";
import SearchBox from "./SearchBox";
import MobileMenu from "../MobileMenu";
import CatalogMenu from "./CatalogMenu";
import NotificationsMenu from "../../shared/NotificationsMenu";
import { CATALOG_COPY } from "../../pages/customer/catalog/Catalog.copy";
import PullToRefresh from "../../shared/PullToRefresh";
import SiteFooter from "../../shared/SiteFooter";

// Іконки
import LogoLightIcon from "../../../assets/icons/logo-light.svg?react";
import LogoDarkIcon from "../../../assets/icons/logo-dark.svg?react";
import BagIcon from "../../../assets/icons/cart.svg?react";
import BagActiveIcon from "../../../assets/icons/cart-active.svg?react";
import ChatIcon from "../../../assets/icons/chat.svg?react";
import ChatActiveIcon from "../../../assets/icons/chat-active.svg?react";
import ProfileIcon from "../../../assets/icons/profile.svg?react";
import ProfileActiveIcon from "../../../assets/icons/profile-active.svg?react";

function CustomerLayout() {
  const location = useLocation();
  const navigate = useNavigate();
  const { hasUnread } = useChatSocket();
  // Позначка світиться і від відкладених товарів, і від щойно
  // оформленої заявки: обидва означають «сюди варто зайти».
  const { count: cartCount, hasNews } = useCart();
  const ordersBadge = cartCount > 0 || hasNews;
  const { language } = useLanguage();
  const { user } = useUser();
  const nav = NAV_COPY[language];
  // Лого в шапці малюється двома файлами, а не перефарбовується: у ньому
  // свої кольори, і в темній темі потрібен інший, а не той самий світліше.
  const theme = useTheme();

  // Утримання (або права кнопка) на «Профіль» відкриває перемикач між
  // профілями, які вже відкривали на цьому пристрої. Звичайний тап
  // працює як раніше — переходом у профіль.
  const [switcherAnchor, setSwitcherAnchor] = useState<DOMRect | null>(null);
  const profileLongPress = useLongPress({ onLongPress: setSwitcherAnchor });

  // Підкладка активного пункту нижньої навігації переїжджає між ними,
  // а не спалахує на місці. Координати рахує хук — ширину пунктів
  // ділить flex, і в CSS її не дістати.
  const bottomNavRef = useRef<HTMLElement>(null);
  useNavPill(bottomNavRef);

  // Гортають далі — острівець стискається до самих значків; повертаються
  // вгору — знову повний. Обидва стани однаково натискаються.
  const navCompact = useShrinkOnScroll();

  // Для менеджера «додому» — це його панель, а не вітрина для покупців.
  // Раніше кнопка вела всіх на /, і менеджер потрапляв на клієнтську
  // головну з привітанням «бажаєте щось замовити?» — виглядало так,
  // ніби його викинуло з системи, хоча сесія була ціла.
  const homePath = user?.role === "MANAGER" ? "/manager" : "/";


  /**
   * У чаті підвалу немає.
   *
   * Розмова має власну прокрутку й займає весь екран до самого поля
   * вводу. Підвал під нею додає ДРУГУ зону прокрутки, і людина, гортаючи
   * стрічку вниз, замість кінця розмови впирається в контакти магазину.
   * Звідти шлях назад до поля вводу або до списку бесід уже не
   * очевидний — а це саме та мить, коли людина хотіла написати.
   *
   * Прибираємо сам елемент, а не ховаємо стилями: підвал у розмітці
   * лишався б у порядку читання з клавіатури й для читача екрана, тобто
   * пастка нікуди б не поділася — просто стала б невидимою.
   */
  const isChatPage = location.pathname.startsWith("/chat");

  return (
    <div className={styles.layout}>
      {/* Знак оновлення. Першим у розмітці, бо він і за змістом
          перший: тягнуть за верх сторінки. Малюється все одно
          порталом у body. */}
      {/* У чаті жесту «потягни, щоб оновити» немає: розмова має власну
          прокрутку, і тягнення вниз біля її верху перехоплювалося як
          оновлення сторінки — гортати історію повідомлень не виходило. */}
      {!isChatPage && <PullToRefresh />}
      <header className={styles.header}>
        <div className={styles.headerContainer}>
          
          {/* Ліва частина: лого (поза головною) + Каталог + Пошук.
              Раніше тут стояла стрілка «назад», і люди не розуміли, куди
              вона веде. Лого зрозуміліше: це звичне «на головну».
              На самій головній його немає: під героєм і так стоїть велике,
              і два однакові знаки один під одним читалися як помилка.
              З'являється воно не стрибком, а розкривається — див.
              headerLogoIn у стилях. */}
          <div className={styles.leftSection}>
            {/* Знак магазину стоїть у шапці ЗАВЖДИ і завжди веде додому:
                людині не треба гадати, чи буде він на цій сторінці. */}
            <button
              className={styles.logoBtn}
              type="button"
              onClick={() => navigate(homePath)}
              aria-label={nav.home}
              title={nav.home}
            >
              {theme === 'dark' ? (
                <LogoDarkIcon className={styles.headerLogo} preserveAspectRatio="none" />
              ) : (
                <LogoLightIcon className={styles.headerLogo} preserveAspectRatio="none" />
              )}
            </button>

            {/* На ПК «Каталог» — просто підпис у шапці, як було до
                гамбургера; на планшеті й телефоні каталог у бічному меню. */}
            <span className={styles.pcOnly}>
              <CatalogMenu
                triggerClassName={styles.catalogBtn}
                label={CATALOG_COPY[language].pageTitle}
                showIcon={false}
              />
            </span>

            {/* На телефоні пошук у бічному меню. .desktopOnly на ширших
                екранах — display: contents, і поле пошуку тягнеться на
                весь залишок рядка. */}

            <span className={styles.desktopOnly}>
              <SearchBox />
            </span>

          </div>

          {/* Права частина: Замовлення, Чат, Кабінет (десктоп/планшет).
              Поруч з іконками стоїть підпис — самі іконки сумки, чату й
              профілю впізнаються не всіма однаково, а місця в цьому рядку
              достатньо. На телефоні підписи вже є в нижній навігації,
              тому тут вони приховані. */}
          <div className={styles.rightSection}>

            <NavLink to="/cart" className={styles.navItem}>
              {({ isActive }) => (
                <>
                  {/* Та сама помаранчева позначка, що й у чату: у товару,
                      відкладеного до заявки, і в непрочитаного
                      повідомлення сенс однаковий — «сюди варто зайти». */}
                  <span className={styles.iconBadgeWrap}>
                    {isActive ? (
                      <BagActiveIcon className={styles.svgIcon} />
                    ) : (
                      <BagIcon className={styles.svgIcon} />
                    )}
                    {ordersBadge && (
                      <span className={styles.unreadDot} aria-label={nav.cartWaiting} />
                    )}
                  </span>
                  <span className={styles.navLabel}>{nav.orders}</span>
                </>
              )}
            </NavLink>

            <NavLink to="/chat" className={styles.navItem}>
              {({ isActive }) => (
                <>
                  <span className={styles.iconBadgeWrap}>
                    {isActive ? (
                      <ChatActiveIcon className={styles.svgIcon} />
                    ) : (
                      <ChatIcon className={styles.svgIcon} />
                    )}
                    {hasUnread && <span className={styles.unreadDot} aria-label={nav.unread} />}
                  </span>
                  <span className={styles.navLabel}>{nav.chat}</span>
                </>
              )}
            </NavLink>

            <span className={styles.pcOnly}>
              <NotificationsMenu
                copy={{
                  title: nav.notifications,
                  empty: nav.notificationsEmpty,
                  clear: nav.notificationsClear,
                  close: nav.notificationsClose,
                }}
                triggerClassName={styles.navItem}
                iconClassName={styles.svgIcon}
                labelClassName={styles.navLabel}
              />
            </span>

            <NavLink to="/profile" className={styles.navItem} {...profileLongPress}>
              {({ isActive }) => (
                <>
                  {isActive ? (
                    <ProfileActiveIcon className={styles.svgIcon} />
                  ) : (
                    <ProfileIcon className={styles.svgIcon} />
                  )}
                  <span className={styles.navLabel}>{nav.profile}</span>
                </>
              )}
            </NavLink>

          </div>

          {/* Гамбургер — лише на планшеті й телефоні (.burgerOnly). На ПК
              шапка звична: каталог, пошук, сповіщення, профіль. */}
          <span className={styles.burgerOnly}>
            <MobileMenu
              triggerClassName={styles.iconBtn}
              iconClassName={styles.svgIcon}
              notificationsCopy={{
                title: nav.notifications,
                empty: nav.notificationsEmpty,
                clear: nav.notificationsClear,
                close: nav.notificationsClose,
              }}
            />
          </span>

        </div>
      </header>

      <main className={styles.mainContent}>
        <Outlet />
      </main>

      {!isChatPage && (
        <footer className={styles.footer}>
          <div className={styles.footerContainer}>
            <SiteFooter />
          </div>
        </footer>
      )}

      {/* Нижня навігація — тільки на мобільних, дублює праву секцію хедера */}
      <nav
        ref={bottomNavRef}
        className={`${styles.bottomNav} ${navCompact ? styles.bottomNavCompact : ''}`} aria-label={nav.navigation}>
        {/* aria-label на посиланнях не потрібен: підпис видно текстом
            усередині, і атрибут лише перекривав би його для читача
            екрана — до того ж українською навіть в англійській версії. */}
        <NavLink
          to="/cart"
          className={({ isActive }) => `${styles.bottomNavItem} ${isActive ? styles.bottomNavActive : ''}`}
        >
          {({ isActive }) => (
            <>
              <span className={styles.iconBadgeWrap}>
                {isActive ? (
                  <BagActiveIcon className={styles.svgIcon} />
                ) : (
                  <BagIcon className={styles.svgIcon} />
                )}
                {ordersBadge && (
                  <span className={styles.unreadDot} aria-label={nav.cartWaiting} />
                )}
              </span>
              <span className={styles.bottomNavLabel}>{nav.orders}</span>
            </>
          )}
        </NavLink>

        <NavLink
          to="/chat"
          className={({ isActive }) => `${styles.bottomNavItem} ${isActive ? styles.bottomNavActive : ''}`}
        >
          {({ isActive }) => (
            <>
              <span className={styles.iconBadgeWrap}>
                {isActive ? (
                  <ChatActiveIcon className={styles.svgIcon} />
                ) : (
                  <ChatIcon className={styles.svgIcon} />
                )}
                {hasUnread && <span className={styles.unreadDot} aria-label={nav.unread} />}
              </span>
              <span className={styles.bottomNavLabel}>{nav.chat}</span>
            </>
          )}
        </NavLink>

        <NavLink
          to="/profile"
          className={({ isActive }) => `${styles.bottomNavItem} ${isActive ? styles.bottomNavActive : ''}`}
          {...profileLongPress}
        >
          {({ isActive }) => (
            <>
              {isActive ? (
                <ProfileActiveIcon className={styles.svgIcon} />
              ) : (
                <ProfileIcon className={styles.svgIcon} />
              )}
              <span className={styles.bottomNavLabel}>{nav.profile}</span>
            </>
          )}
        </NavLink>
      </nav>

      <ProfileSwitcher anchor={switcherAnchor} onClose={() => setSwitcherAnchor(null)} />
    </div>
  );
}

export default CustomerLayout;
