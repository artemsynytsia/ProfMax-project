
import Skeleton from "react-loading-skeleton";
import "react-loading-skeleton/dist/skeleton.css"; // Переконайтеся, що стилі підключено!
import styles from "../home/Home.module.css";

export default function PhotoAreaSkeleton() {
  return (
    <div className={styles.heroPhoto}>
      <Skeleton 
        width="100%" 
        height="100%" 
        borderRadius="8px" // за потреби додайте радіус заокруглення
      />
    </div>
  );
};

