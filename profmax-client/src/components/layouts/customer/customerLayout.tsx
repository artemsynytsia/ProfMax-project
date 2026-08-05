import { useState } from "react";
import type { ThemeMode } from "../../../type";
import styles from "./customerLayout.module.css";
import { Outlet } from "react-router-dom";
// Три пари крапок (../../..) виводять нас у папку src/
import SearchIcon from "../../../assets/icons/search.svg?react";
import BagIcon from "../../../assets/icons/cart.svg?react";
import ChatIcon from "../../../assets/icons/chat.svg?react";
import ProfileIcon from "../../../assets/icons/profile.svg?react";
<style>
@import url('https://fonts.googleapis.com/css2?family=DM+Sans:ital,opsz,wght@0,9..40,100..1000;1,9..40,100..1000&display=swap');
</style>

function CustomerLayout(){
    const [theme, setTheme] = useState<ThemeMode>('light');
    
    return (
    <div className={styles.layout}>
    
      <header className={styles.header}>
        <div className={styles.headerContainer}>
          
          
          <div className={styles.leftSection}>
            <button className={styles.catalogBtn} type="button">
              Каталог
            </button>
            <button className={styles.iconBtn} type="button" aria-label="Пошук">
              <SearchIcon className={styles.svgIcon} />
            </button>
          </div>

          {/* Права частина: Кошик, Чат, Профіль */}
          <div className={styles.rightSection}>
            <button className={styles.iconBtn} type="button" aria-label="Кошик">
             <BagIcon className={styles.svgIcon} />
            </button>
            <button className={styles.iconBtn} type="button" aria-label="Чат / Підтримка">
              <ChatIcon className={styles.svgIcon} />
            </button>
            <button className={styles.iconBtn} type="button" aria-label="Кабінет">
              <ProfileIcon className={styles.svgIcon} />
            </button>
          </div>

        </div>
      </header>

      {/* Сюди буде підставлятися HomePage з Hero-блоком для відповідної ролі */}
      <main className={styles.mainContent}>
        <Outlet />
      </main>
    </div>
  );
}
export default CustomerLayout;