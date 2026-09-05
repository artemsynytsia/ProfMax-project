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

  const trimmedDraft = draft.trim();
  // Галочка з'являється лише тоді, коли є що зберігати: порожнє
  // значення сюди не рахується, навіть якщо воно відрізняється від
  // вихідного. Причина не тільки в тому, що зберігати порожній текст
  // безглуздо: сервер трактує порожнє значення характеристики (`extra`)
  // як «прибрати цю характеристику», а InlineField навмисно не знає, яке
  // саме поле він показує (той самий компонент вживається і для назви, і
  // для ціни, і для характеристики), тож не може відрізнити «людина хоче
  // прибрати характеристику» від «поле випадково спорожніло». Якщо
  // прибирання характеристики через порожнє значення колись знадобиться
  // — це рішення іншої задачі, на рівні того, хто викликає InlineField,
  // а не тут.
  const changed = trimmedDraft.length > 0 && trimmedDraft !== value.trim();

  const save = () => {
    // changed уже включає перевірку на порожнечу й на відмінність від
    // value — окремої перевірки на !next тут більше не треба, вона лише
    // дублювала б changed.
    if (!changed) return onCancel();
    onSave(trimmedDraft);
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
      {/* tabIndex={-1} + onMouseDown(preventDefault) на кожній кнопці нижче
          — той самий прийом, що й на кнопках очистити/шпилька в полі
          адреси в MeasurementModal.tsx: він не пускає фокус піти з
          інпута при кліку, тому onBlur узагалі не встигає спрацювати.
          Без цього в Safari/WebKit клік по кнопці не переводить фокус на
          неї (WebKit тут поводиться інакше за Chrome/Firefox) —
          relatedTarget у onBlur не вказує на кнопку, guard там нижче не
          розпізнає «свою» кнопку, і onCancel() із onBlur встигає
          прибрати кнопку з DOM раніше, ніж спрацює клік по ній. Перевірку
          relatedTarget у onBlur лишаємо як другий рубіж — вона нічого не
          коштує і страхує на випадок, якщо фокус усе ж кудись піде. */}
      {draft.length > 0 && (
        <button
          type="button"
          className={styles.action}
          disabled={busy}
          tabIndex={-1}
          onMouseDown={(event) => event.preventDefault()}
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
          tabIndex={-1}
          onMouseDown={(event) => event.preventDefault()}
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
        tabIndex={-1}
        onMouseDown={(event) => event.preventDefault()}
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
