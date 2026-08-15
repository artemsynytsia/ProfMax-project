import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import styles from "./customerLayout.module.css";
import { useChatSocket } from "../../../context/ChatSocketContext";
import { useUser } from "../../../hooks/useUser";
import { useLanguage } from "../../../context/LanguageContext";
import { CATALOG_COPY } from "../../pages/customer/catalog/Catalog.copy";
import CatalogMenu from "./CatalogMenu";

// Іконки
import BackIcon from "../../../assets/icons/back.svg?react";
import SearchIcon from "../../../assets/icons/search.svg?react";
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
  const { language } = useLanguage();
  const { user } = useUser();

  // Для менеджера «додому» — це його панель, а не вітрина для покупців.
  // Раніше кнопка вела всіх на /, і менеджер потрапляв на клієнтську
  // головну з привітанням «бажаєте щось замовити?» — виглядало так,
  // ніби його викинуло з системи, хоча сесія була ціла.
  const homePath = user?.role === "MANAGER" ? "/manager" : "/";

  const isHomePage = location.pathname === homePath;

  return (
    <div className={styles.layout}>
      <header className={styles.header}>
        <div className={styles.headerContainer}>
          
          {/* Ліва частина: Назад (лише поза головною) + Каталог + Пошук завжди.
              На головній кнопки немає і місце під неї не тримаємо — інакше
              "Каталог" виглядає зсунутим, ніби там ще щось є. */}
          <div className={styles.leftSection}>
            {!isHomePage && (
              <button
                className={styles.iconBtn}
                type="button"
                onClick={() => navigate(homePath)}
                aria-label="На головну"
                title="На головну"
              >
                <BackIcon className={styles.svgIcon} />
              </button>
            )}

            <CatalogMenu
              triggerClassName={styles.catalogBtn}
              label={CATALOG_COPY[language].pageTitle}
            />

            <button className={styles.iconBtn} type="button" aria-label="Пошук">
              <SearchIcon className={styles.svgIcon} />
            </button>
          </div>

          {/* Права частина: Кошик, Чат, Профіль (десктоп/планшет) */}
          <div className={styles.rightSection}>
            <NavLink to="/cart" className={styles.iconBtn} aria-label="Кошик">
              {({ isActive }) =>
                isActive ? (
                  <BagActiveIcon className={styles.svgIcon} />
                ) : (
                  <BagIcon className={styles.svgIcon} />
                )
              }
            </NavLink>

            <NavLink to="/chat" className={styles.iconBtn} aria-label="Чат / Підтримка">
              {({ isActive }) => (
                <span className={styles.iconBadgeWrap}>
                  {isActive ? (
                    <ChatActiveIcon className={styles.svgIcon} />
                  ) : (
                    <ChatIcon className={styles.svgIcon} />
                  )}
                  {hasUnread && <span className={styles.unreadDot} aria-label="Є нові повідомлення" />}
                </span>
              )}
            </NavLink>

            <NavLink to="/profile" className={styles.iconBtn} aria-label="Кабінет">
              {({ isActive }) =>
                isActive ? (
                  <ProfileActiveIcon className={styles.svgIcon} />
                ) : (
                  <ProfileIcon className={styles.svgIcon} />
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

      {/* Нижня навігація — тільки на мобільних, дублює праву секцію хедера */}
      <nav className={styles.bottomNav} aria-label="Навігація">
        <NavLink
          to="/cart"
          className={({ isActive }) => `${styles.bottomNavItem} ${isActive ? styles.bottomNavActive : ''}`}
          aria-label="Кошик"
        >
          {({ isActive }) => (
            <>
              {isActive ? (
                <BagActiveIcon className={styles.svgIcon} />
              ) : (
                <BagIcon className={styles.svgIcon} />
              )}
              <span className={styles.bottomNavLabel}>Кошик</span>
            </>
          )}
        </NavLink>

        <NavLink
          to="/chat"
          className={({ isActive }) => `${styles.bottomNavItem} ${isActive ? styles.bottomNavActive : ''}`}
          aria-label="Чат / Підтримка"
        >
          {({ isActive }) => (
            <>
              <span className={styles.iconBadgeWrap}>
                {isActive ? (
                  <ChatActiveIcon className={styles.svgIcon} />
                ) : (
                  <ChatIcon className={styles.svgIcon} />
                )}
                {hasUnread && <span className={styles.unreadDot} aria-label="Є нові повідомлення" />}
              </span>
              <span className={styles.bottomNavLabel}>Чати</span>
            </>
          )}
        </NavLink>

        <NavLink
          to="/profile"
          className={({ isActive }) => `${styles.bottomNavItem} ${isActive ? styles.bottomNavActive : ''}`}
          aria-label="Кабінет"
        >
          {({ isActive }) => (
            <>
              {isActive ? (
                <ProfileActiveIcon className={styles.svgIcon} />
              ) : (
                <ProfileIcon className={styles.svgIcon} />
              )}
              <span className={styles.bottomNavLabel}>Профіль</span>
            </>
          )}
        </NavLink>
      </nav>
    </div>
  );
}

export default CustomerLayout;
