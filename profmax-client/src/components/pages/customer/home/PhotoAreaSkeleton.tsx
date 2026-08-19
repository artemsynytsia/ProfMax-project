
import Skeleton from "react-loading-skeleton";
import "react-loading-skeleton/dist/skeleton.css"; // Переконайтеся, що стилі підключено!
import styles from "../home/Home.module.css";

export default function PhotoAreaSkeleton() {
  return (
    <div className={styles.heroPhoto}>
      <Skeleton 
        width="600" 
        height="800" 
        
      />
    </div>
  );
};

