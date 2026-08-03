
import styles from "./Home.module.css";
import LogoLightIcon from "../../../../assets/icons/logo-light.svg?react";
import NextArrowIcon from "../../../../assets/icons/next.svg?react";
import {useUser} from "../../../../hooks/useUser"; 
import HandymanCharacter from "../../../animations/Handymancharacter";
<style>
@import url('https://fonts.googleapis.com/css2?family=DM+Sans:ital,opsz,wght@0,9..40,100..1000;1,9..40,100..1000&display=swap');
</style>

function getGreeting(): string {
  const h = new Date().getHours();
  if (h >= 5  && h < 12) return "Доброго ранку,";
  if (h >= 12 && h < 18) return "Доброго дня,";
  if (h >= 18 && h < 23) return "Доброго вечора,";
  return "Добраніч,";
}

 function Home() {

    const { user } = useUser();
    const greeting = getGreeting();

    const headingText = user?.name 
    ? `${greeting}, ${user.name}, бажаєте щось замовити?`
    : `${greeting} бажаєте щось замовити?`;

    return (
        <div className={styles.homePage}>
            <div className={styles.heroSection}>
                 <div className={styles.heroTopContent}>
          <div className={styles.logoRow}>
            <LogoLightIcon className={styles.logo} />
          </div>
          <div className={styles.headingBlock}>
            <h1 className={styles.title}>
              {headingText}
            </h1>
          </div>
        </div>
        
        <div className={styles.heroBottomContent}>
          <div className={styles.heroBottomLeft}>
            <h3 className={styles.subtitle}>
              Від заміру до встановлення — під ключ.{" "}
              Виїзд замірника безкоштовно.
            </h3>
            <button className={styles.ctaButton} type="button">
              Зробити замовлення
              <NextArrowIcon className={styles.nextArrow} />
            </button>
          </div>
 
          {/* Анімований персонаж */}
          <div className={styles.heroBottomRight}>
            <HandymanCharacter width={300} height={240} />
          </div>
        </div>
 
      </div>
    </div>
  );
};
export default Home;