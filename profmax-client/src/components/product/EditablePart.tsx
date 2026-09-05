import { useCallback } from "react";
import type { ReactNode } from "react";
import styles from "./ProductCard.module.css";
import { useLongPress } from "../../hooks/useLongPress";
import EditIcon from "../../assets/icons/edit.svg?react";

// ============================================================
//  EditablePart — один редагований шматок картки
//
//  Компонент, а не хук у самій картці, з однієї причини: useLongPress
//  віддає в колбек лише DOMRect елемента, а не «яку саме
//  характеристику тримали». Хук не можна викликати в циклі по
//  характеристиках, зате можна дати кожному рядку власний екземпляр
//  цього компонента — і тоді кожен знає про себе сам.
//
//  Вгадувати рядок за координатами було б крихко: попап характеристик
//  живе у порталі й переїжджає щокадру за кнопкою (див. ProductCard).
// ============================================================

interface Props {
  /**
   * Який тег малювати.
   *
   * Обов'язковий і без замовчування навмисно. Обгортка заміняє СОБОЮ
   * той елемент, який обгортає: рядок характеристики має лишитись <li>
   * усередині <ul>, а назва — <h3>. Універсальний <span> тихо зламав би
   * і структуру списку, і заголовок картки — без жодної помилки в
   * консолі.
   */
  as: "li" | "h3" | "p" | "div" | "span";
  /** Чи цю частину зараз правлять — тоді вона обведена. */
  active: boolean;
  /** Клік по олівцю, утримання на телефоні або правий клік на комп'ютері. */
  onEdit: () => void;
  children: ReactNode;
  /** Клас самого елемента — щоб обгортка не додавала зайвої коробки. */
  className?: string;
  /** Підпис олівця для читалки екрана: «Змінити назву», «Змінити ціну». */
  label: string;
}

export default function EditablePart({
  as: Tag,
  active,
  onEdit,
  children,
  className = "",
  label,
}: Props) {
  // Хук дає rect, але тут він не потрібен: компонент і так знає, про яку
  // частину йдеться. Обгортка існує саме заради цього знання.
  const fire = useCallback(() => onEdit(), [onEdit]);
  const longPress = useLongPress({ onLongPress: fire });

  return (
    <Tag
      className={`${styles.editable} ${active ? styles.editing : ""} ${className}`}
      onPointerDown={longPress.onPointerDown}
      // Правий клік на комп'ютері означає те саме, що утримання на
      // телефоні. Лишаємо: свого контекстного меню в картки немає, а
      // другий безкоштовний спосіб нікому не заважає.
      onContextMenu={longPress.onContextMenu}
      onClick={longPress.onClick}
    >
      {children}
      <button
        type="button"
        className={styles.editIcon}
        onPointerDown={(event) => {
          // Утримання олівця — той самий намір, що клік по ньому. Якщо
          // дозволити події дійти і до обгортки, одне утримання відкриє
          // редагування двічі: раз через таймер хука, ще раз — через
          // клік, що потім спливає сюди.
          event.stopPropagation();
        }}
        onClick={(event) => {
          // Клік по олівцю не має заодно розгортати характеристики й не
          // має рахуватись кліком по самій картці.
          event.stopPropagation();
          onEdit();
        }}
        aria-label={label}
      >
        <EditIcon aria-hidden="true" />
      </button>
    </Tag>
  );
}
