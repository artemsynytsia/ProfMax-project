import { NavLink, Outlet } from "react-router-dom";
import shared from "../header.shared.module.css";
import styles from "./managerLayout.module.css";
import { useChatSocket } from "../../../context/ChatSocketContext";
import { useLanguage } from "../../../context/LanguageContext";
import { CATALOG_COPY } from "../../pages/customer/catalog/Catalog.copy";
import { MANAGER_COPY } from "../../pages/manager/Manager.copy";
import CatalogMenu from "../customer/CatalogMenu";

// Іконки
import SearchIcon from "../../../assets/icons/search.svg?react";
import UpdateIcon from "../../../assets/icons/update.svg?react";
import NotificationIcon from "../../../assets/icons/notification.svg?react";
import ChatIcon from "../../../assets/icons/chat.svg?react";
import ChatActiveIcon from "../../../assets/icons/chat-active.svg?react";
import ProfileIcon from "../../../assets/icons/profile.svg?react";
import ProfileActiveIcon from "../../../assets/icons/profile-active.svg?react";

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

  return (
    <div className={styles.layout}>
      <header className={shared.header}>
        <div className={shared.headerContainer}>
          <div className={shared.leftSection}>
            <CatalogMenu
              triggerClassName={shared.catalogBtn}
              label={CATALOG_COPY[language].pageTitle}
            />

            {/* Завантаження прайсів. Підсистеми розбору Excel ще немає,
                тому кнопка на місці, але явно неактивна — так макет
                виглядає як задумано, і ніхто не тисне в порожнечу. */}
            <button
              className={shared.iconBtn}
              type="button"
              disabled
              aria-label={copy.uploadPrices}
              title={`${copy.uploadPrices} — ${copy.comingSoon}`}
            >
              <UpdateIcon className={shared.svgIcon} />
            </button>

            <button className={shared.iconBtn} type="button" aria-label={copy.search}>
              <SearchIcon className={shared.svgIcon} />
            </button>
          </div>

          <div className={shared.rightSection}>
            <button
              className={shared.iconBtn}
              type="button"
              disabled
              aria-label={copy.notifications}
              title={`${copy.notifications} — ${copy.comingSoon}`}
            >
              <NotificationIcon className={shared.svgIcon} />
            </button>

            <NavLink to="/chat" className={shared.iconBtn} aria-label={copy.chat}>
              {({ isActive }) => (
                <span className={shared.iconBadgeWrap}>
                  {isActive ? (
                    <ChatActiveIcon className={shared.svgIcon} />
                  ) : (
                    <ChatIcon className={shared.svgIcon} />
                  )}
                  {hasUnread && <span className={shared.unreadDot} aria-label={copy.hasUnread} />}
                </span>
              )}
            </NavLink>

            <NavLink to="/profile" className={shared.iconBtn} aria-label={copy.account}>
              {({ isActive }) =>
                isActive ? (
                  <ProfileActiveIcon className={shared.svgIcon} />
                ) : (
                  <ProfileIcon className={shared.svgIcon} />
                )
              }
            </NavLink>
          </div>
        </div>
      </header>

      <main className={styles.mainContent}>
        <Outlet />
      </main>

      <footer className={styles.footer}>
        <div className={styles.footerContainer}>
          <p>© 2026 ProfMax. Всі права захищені.</p>
        </div>
      </footer>
    </div>
  );
}

export default ManagerLayout;
