import { useRef, useState } from "react";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import ImportModal from "../../pages/manager/ImportModal";
import shared from "../header.shared.module.css";
import styles from "./managerLayout.module.css";
import { useChatSocket } from "../../../context/ChatSocketContext";
import { useLanguage } from "../../../context/LanguageContext";
import { MANAGER_COPY } from "../../pages/manager/Manager.copy";
import MobileMenu from "../MobileMenu";
import CatalogMenu from "../customer/CatalogMenu";
import { CATALOG_COPY } from "../../pages/customer/catalog/Catalog.copy";
import { useTheme } from "../../../hooks/useTheme";
import SearchBox from "../customer/SearchBox";
import { useLongPress } from "../../../hooks/useLongPress";
import { useNavPill } from "../../../hooks/useNavPill";
import { useShrinkOnScroll } from '../../../hooks/useShrinkOnScroll';
import ProfileSwitcher from "../../shared/ProfileSwitcher";
import PullToRefresh from "../../shared/PullToRefresh";
import SiteFooter from "../../shared/SiteFooter";

// Іконки
import LogoLightIcon from "../../../assets/icons/logo-light.svg?react";
import LogoDarkIcon from "../../../assets/icons/logo-dark.svg?react";
import UpdateIcon from "../../../assets/icons/update.svg?react";
import NotificationsMenu from "../../shared/NotificationsMenu";
import ChatIcon from "../../../assets/icons/chat.svg?react";
import ChatActiveIcon from "../../../assets/icons/chat-active.svg?react";
// У менеджера власна іконка кабінету: worker, а не загальний профіль
// покупця — у навбарі має бути видно, що це робоче місце співробітника.
import ManagerIcon from "../../../assets/icons/manager.svg?react";
import ManagerActiveIcon from "../../../assets/icons/manager-active.svg?react";

// ============================================================
//  managerLayout — оболонка сторінок менеджера
//
//  Кнопки, іконки та індикатор непрочитаного спільні з шапкою клієнта і
//  живуть у header.shared.module.css. Тут лишається тільки те, що
//  відрізняє шапку менеджера: значок оновлення прайсів і дзвіночок.
// ============================================================

function ManagerLayout() {
  const { hasUnread } = useChatSocket();
  const { language } = useLanguage();
  const copy = MANAGER_COPY[language];
  const theme = useTheme();
  const [isImportOpen, setIsImportOpen] = useState(false);
  const [isSpinning, setIsSpinning] = useState(false);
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
              onClick={() => navigate('/manager')}
              aria-label={copy.toPanel}
              title={copy.toPanel}
            >
              {theme === 'dark' ? (
                <LogoDarkIcon className={shared.headerLogo} preserveAspectRatio="none" />
              ) : (
                <LogoLightIcon className={shared.headerLogo} preserveAspectRatio="none" />
              )}
            </button>



            {/* На ПК «Каталог» — просто підпис у шапці, як було до
                гамбургера; на планшеті й телефоні каталог у бічному меню. */}
            <span className={shared.pcOnly}>
              <CatalogMenu
                triggerClassName={shared.catalogBtn}
                label={CATALOG_COPY[language].pageTitle}
                showIcon={false}
              />
            </span>

            {/* На телефоні оновлення прайсів і пошук — у бічному меню. */}
            <span className={shared.desktopOnly}>
              <button
                className={shared.iconBtn}
                type="button"
                onClick={() => {
                  setIsSpinning(true);
                  setIsImportOpen(true);
                }}
                aria-label={copy.uploadPrices}
                title={copy.uploadPrices}
              >
                <UpdateIcon
                  className={`${shared.svgIcon} ${styles.updateIcon} ${isSpinning ? styles.updateIconSpin : ''}`}
                  // Знімаємо клас після завершення, інакше повторне
                  // натискання не програло б анімацію вдруге
                  onAnimationEnd={() => setIsSpinning(false)}
                />
              </button>
            </span>

            <span className={shared.desktopOnly}>
              <SearchBox />
            </span>

          </div>

          {/* Сповіщення стоять поруч із профілем — у правій секції, як і
              решта особистих речей менеджера */}
          {/* Поруч з іконками стоять підписи — так само, як у шапці
              покупця. Самі іконки сповіщення, чату й кабінету
              впізнаються не всіма однаково, а місця в рядку достатньо.
              На телефоні підписи вже дає нижня навігація, тому там ця
              секція ховається цілком. */}
          <div className={shared.rightSection}>
            {/* Кнопка стояла disabled із підписом «скоро», хоча
                показувати їй було що: NotificationContext веде історію
                з першого дня, просто її ніде не було видно. */}
            <span className={shared.pcOnly}>
              <NotificationsMenu
                copy={{
                  title: copy.notifications,
                  empty: copy.notificationsEmpty,
                  clear: copy.notificationsClear,
                  close: copy.notificationsClose,
                }}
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
                    <ManagerActiveIcon className={shared.svgIcon} />
                  ) : (
                    <ManagerIcon className={shared.svgIcon} />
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
              notificationsCopy={{
                title: copy.notifications,
                empty: copy.notificationsEmpty,
                clear: copy.notificationsClear,
                close: copy.notificationsClose,
              }}
              extra={[
                {
                  label: copy.uploadPrices,
                  icon: <UpdateIcon className={shared.svgIcon} aria-hidden="true" />,
                  onClick: () => setIsImportOpen(true),
                },
              ]}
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

      {/* Нижня навігація — тільки мобільні, дублює праву секцію шапки.
          Той самий приклад, що й у клієнта; різниця лише в тому, що
          замість кошика тут сповіщення. */}
      <nav
        ref={bottomNavRef}
        className={`${shared.bottomNav} ${navCompact ? shared.bottomNavCompact : ''}`} aria-label={copy.navigation}>
        <NotificationsMenu
          copy={{
            title: copy.notifications,
            empty: copy.notificationsEmpty,
            clear: copy.notificationsClear,
            close: copy.notificationsClose,
          }}
          triggerClassName={shared.bottomNavItem}
          iconClassName={shared.svgIcon}
          labelClassName={shared.bottomNavLabel}
        />

        <NavLink
          to="/chat"
          className={({ isActive }) => `${shared.bottomNavItem} ${isActive ? shared.bottomNavActive : ''}`}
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
          className={({ isActive }) => `${shared.bottomNavItem} ${isActive ? shared.bottomNavActive : ''}`}
          aria-label={copy.account}
          {...profileLongPress}
        >
          {({ isActive }) => (
            <>
              {isActive ? (
                <ManagerActiveIcon className={shared.svgIcon} />
              ) : (
                <ManagerIcon className={shared.svgIcon} />
              )}
              <span className={shared.bottomNavLabel}>{copy.profile}</span>
            </>
          )}
        </NavLink>
      </nav>

      {isImportOpen && <ImportModal onClose={() => setIsImportOpen(false)} />}

      <ProfileSwitcher anchor={switcherAnchor} onClose={() => setSwitcherAnchor(null)} />
    </div>
  );
}

export default ManagerLayout;
