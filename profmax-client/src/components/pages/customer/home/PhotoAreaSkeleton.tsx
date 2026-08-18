import { useState } from "react";
import photoAreaUrl from "../../../../assets/photoarea/photoarea.png";
import PhotoAreaSkeleton from "./PhotoAreaSkeleton";
import styles from "../home/Home.module.css";

export const HeroPhoto = () => {
  const [isLoaded, setIsLoaded] = useState(false);

  return (
    <div className={styles.photoContainer}>
      {/* Показуємо скелетон, поки зображення не завантажилось */}
      {!isLoaded && <PhotoAreaSkeleton />}

      <img
        className={`${styles.heroPhoto} ${!isLoaded ? styles.hidden : ''}`}
        src={photoAreaUrl}
        alt="Двері та вікно Profmax"
        width={1126}
        height={973}
        decoding="async"
        onLoad={() => setIsLoaded(true)}
      />
    </div>
  );
};