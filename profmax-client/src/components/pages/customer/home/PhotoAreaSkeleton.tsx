import Skeleton from "react-loading-skeleton";
import "react-loading-skeleton/dist/skeleton.css";
import styles from "../home/Home.module.css";
import NoImageIcon from "../../../../assets/icons/noimage.svg?react";

// ============================================================
//  PhotoAreaSkeleton — заглушка головного фото, поки воно вантажиться
//
//  Розмір НЕ задається числами. Тут стояло width="600" height="800":
//  по-перше, рядки без одиниць у CSS недійсні й просто ігнорувались,
//  по-друге, самі числа не відповідали ні файлу (1126×973), ні тому, як
//  фото показується на екрані. Через це заглушка мала геть інший
//  розмір, ніж картинка, що приходила їй на зміну.
//
//  Тепер коробка повторює співвідношення сторін файлу й бере ту саму
//  ширину, що й саме фото, — тож на будь-якому екрані вона займає рівно
//  те місце, яке потім займе картинка, і сторінка не смикається.
// ============================================================

export default function PhotoAreaSkeleton() {
  return (
    <div className={styles.photoSkeleton}>
      <Skeleton height="100%" containerClassName={styles.photoSkeletonFill} />
      {/* Іконка пояснює, ЩО саме вантажиться: сама по собі сіра пляма
          на пів екрана читається як помилка розмітки. */}
      <NoImageIcon className={styles.photoSkeletonIcon} aria-hidden="true" />
    </div>
  );
}
