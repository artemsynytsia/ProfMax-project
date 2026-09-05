import { useEffect, useRef, useState } from "react";
import styles from "./InlineEdit.module.css";
import { CATALOG_COPY } from "../pages/customer/catalog/Catalog.copy";
import { useLanguage } from "../../context/LanguageContext";
import ApprovedIcon from "../../assets/icons/approved.svg?react";
import CancelIcon from "../../assets/icons/cancel.svg?react";
import ClearIcon from "../../assets/icons/clear.svg?react";

// ============================================================
//  InlineField — правка одного текстового значення просто в картці
//
//  Без вікна. Вікно ховало б ту саму картку, заради якої відкрилось, і
//  змушувало б звіряти нове значення зі старим по пам'яті.
//
//  Запис — ТІЛЬКИ навмисний жест: Enter або галочка. Escape і втрата
//  фокусу скасовують. Причина не в смаку: правка йде на всю групу
//  згортання, у «ПК-01» це 19 позицій, і збереження по випадковому
//  кліку кудись убік коштувало б надто дорого й сталося б непомітно.
// ============================================================

interface Props {
  /** Поточне значення — поле відкривається заповненим, а не порожнім. */
  value: string;
  /** 'price' відкриває числову клавіатуру на телефоні. */
  kind: "text" | "price";
  /** Запит у дорозі: поле лишається на екрані, але вимкненим. */
  busy: boolean;
  /** Текст помилки від сервера; null — помилки немає. */
  error: string | null;
  onSave: (next: string) => void;
  onCancel: () => void;
  /** Підпис для читалки екрана. */
  label: string;
}

export default function InlineField({ value, kind, busy, error, onSave, onCancel, label }: Props) {
  const { language } = useLanguage();
  const copy = CATALOG_COPY[language];

  const [draft, setDraft] = useState(value);
  const inputRef = useRef<HTMLInputElement>(null);

  // Виділяємо вміст, а не просто ставимо курсор: людина відкрила поле,
  // щоб замінити значення, а не дописати до нього. Дописати теж можна —
  // достатньо натиснути стрілку.
  useEffect(() => {
    inputRef.current?.select();
  }, []);

  // Галочка з'являється лише тоді, коли значення справді змінилося: поки
  // в полі те саме, що було, зберігати нічого, а кнопка, яка нічого не
  // робить, — це обіцянка дії, якої не станеться.
  const changed = draft.trim() !== value.trim();

  const save = () => {
    const next = draft.trim();
    // Порожнє або незмінене значення зберігати нема сенсу: запит на 19
    // рядків заради того самого тексту — це журнальний запис про
    // правку, якої не було.
    if (!next || !changed) return onCancel();
    onSave(next);
  };

  // Хрестик У ПОЛІ чистить поле, щоб набрати наново — він не скасовує
  // правку і нічого не зберігає. Плутати його з кнопкою скасування
  // (нижче) найлегше саме тому, що обидві мають форму «х»: та кнопка
  // закриває поле й повертає старе значення, ця — лишає поле відкритим
  // порожнім.
  const clear = () => {
    setDraft("");
    inputRef.current?.focus();
  };

  return (
    <span className={styles.row}>
      <input
        ref={inputRef}
        className={styles.input}
        type={kind === "price" ? "number" : "text"}
        inputMode={kind === "price" ? "decimal" : undefined}
        value={draft}
        disabled={busy}
        aria-label={label}
        onChange={(event) => setDraft(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            // Поле може стояти всередині форми — без цього Enter
            // відправив би її замість збереження правки.
            event.preventDefault();
            save();
          }
          if (event.key === "Escape") onCancel();
        }}
        // Втрата фокусу СКАСОВУЄ. Збереження тут було б записом, якого
        // людина не просила: клік повз поле — це не «так».
        onBlur={(event) => {
          // Але не тоді, коли фокус іде на власні кнопки поля: інакше
          // галочка гасила б поле раніше, ніж встигав спрацювати клік
          // по ній.
          if (event.currentTarget.parentElement?.contains(event.relatedTarget as Node)) return;
          if (!busy) onCancel();
        }}
      />
      {draft.length > 0 && (
        <button
          type="button"
          className={styles.action}
          disabled={busy}
          onClick={clear}
          aria-label={copy.editClear}
        >
          <ClearIcon aria-hidden="true" />
        </button>
      )}
      {changed && (
        <button
          type="button"
          className={`${styles.action} ${styles.confirm}`}
          disabled={busy}
          onClick={save}
          aria-label={copy.editConfirm}
        >
          <ApprovedIcon aria-hidden="true" />
        </button>
      )}
      <button
        type="button"
        className={styles.action}
        disabled={busy}
        onClick={onCancel}
        aria-label={copy.editCancelAction}
      >
        <CancelIcon aria-hidden="true" />
      </button>
      {/* role="alert" — інакше читалка промовчить про помилку, заради
          збереження людського тексту якої все й робилося. */}
      {error && <p className={styles.error} role="alert">{error}</p>}
    </span>
  );
}
