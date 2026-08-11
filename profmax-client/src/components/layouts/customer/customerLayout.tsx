import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import styles from "./customerLayout.module.css";
import { useChatSocket } from "../../../context/ChatSocketContext";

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

  const isHomePage = location.pathname === '/';

  return (
    <div className={styles.layout}>
      <header className={styles.header}>
        <div className={styles.headerContainer}>
          
          {/* Ліва частина: Назад (якщо не на головній) + Каталог + Пошук завжди.
              На головній кнопку "Назад" лишаємо в потоці, але приховуємо —
              інакше її поява/зникнення зсувала б "Каталог" при переходах. */}
          <div className={styles.leftSection}>
            <button
              className={`${styles.iconBtn} ${isHomePage ? styles.iconBtnHidden : ''}`}
              type="button"
              onClick={() => navigate('/')}
              aria-label="На головну"
              title="На головну"
              aria-hidden={isHomePage}
              tabIndex={isHomePage ? -1 : 0}
            >
              <BackIcon className={styles.svgIcon} />
            </button>

            <button className={styles.catalogBtn} type="button">
              Каталог
            </button>
            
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
