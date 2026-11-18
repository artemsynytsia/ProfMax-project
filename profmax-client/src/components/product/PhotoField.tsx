import { useRef, useState } from "react";
import type { DragEvent } from "react";
import styles from "./InlineEdit.module.css";
import { CATALOG_COPY } from "../pages/customer/catalog/Catalog.copy";
import { useLanguage } from "../../context/LanguageContext";
import ApprovedIcon from "../../assets/icons/approved.svg?react";
import CancelIcon from "../../assets/icons/cancel.svg?react";
import UploadIcon from "../../assets/icons/upload.svg?react";
import ReplaceIcon from "../../assets/icons/reload.svg?react";
import RemoveIcon from "../../assets/icons/delete.svg?react";

// ============================================================
//  PhotoField — заміна зображення просто на місці фото картки
//
//  Вигляд повторює .drop із ImportModal навмисно: менеджер уже знає цю
//  зону з вікна імпорту, і другий різновид «кинь сюди файл» довелося б
//  вчити окремо.
//
//  Зона з'являється однаково і коли фото є, і коли його немає:
//  заглушка «фото ще не додано» — не окремий випадок, а порожній стан
//  того самого поля.
// ============================================================

/** Те саме, що приймає middleware/uploadPhoto.js на сервері. */
const ACCEPT = "image/jpeg,image/png,image/webp";
const MAX_BYTES = 5 * 1024 * 1024;

interface Props {
  /** Чи є в групі фото зараз — визначає, які дії стоять під зоною, поки
   *  нового файлу ще не обрано: замінити й зняти, чи тільки завантажити. */
  hasPhoto: boolean;
  busy: boolean;
  error: string | null;
  onSave: (file: File) => void;
  /** Зняти фото з групи: image_url стає NULL. Окремо від onSave — це не
   *  вибір нового файлу, а пряме прибирання старого. */
  onRemove: () => void;
  onCancel: () => void;
  /**
   * Стислий вигляд — для правки просто в картці.
   *
   * Повний вигляд із підписом і підказкою про формати розрахований на
   * ширину вікна. У колонці фото картки (180px на комп'ютері, 116px на
   * телефоні) той підпис переносився на чотири рядки й розсовував
   * картку — саме те, чого правка робити не має.
   */
  compact?: boolean;
}

export default function PhotoField({
  hasPhoto,
  busy,
  error,
  onSave,
  onRemove,
  onCancel,
  compact = false,
}: Props) {
  const { language } = useLanguage();
  const copy = CATALOG_COPY[language];

  const [file, setFile] = useState<File | null>(null);
  const [dragging, setDragging] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  // Лічильник, а не прапорець: dragleave стріляє і коли курсор
  // переходить на дочірній елемент усередині зони, через що рамка
  // блимала б. Той самий прийом, що в ImportModal.
  const dragDepth = useRef(0);

  const accept = (next: File) => {
    // Тип із браузера ненадійний, але для зображення він єдине, що є до
    // читання файлу; сервер однаково перевіряє ще й розширення.
    if (!ACCEPT.split(",").includes(next.type)) return setLocalError(copy.editPhotoHint);
    if (next.size > MAX_BYTES) return setLocalError(copy.editPhotoHint);
    setLocalError(null);
    setFile(next);
  };

  const onDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    dragDepth.current = 0;
    setDragging(false);
    const dropped = event.dataTransfer.files?.[0];
    if (dropped) accept(dropped);
  };

  return (
    <span className={`${styles.photoColumn} ${compact ? styles.photoColumnCompact : ""}`}>
      <div
        className={`${styles.drop} ${compact ? styles.dropCompact : ""} ${dragging ? styles.dropActive : ""} ${file ? styles.dropFilled : ""}`}
        role="button"
        tabIndex={0}
        onClick={() => inputRef.current?.click()}
        onKeyDown={(event) => {
          if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            inputRef.current?.click();
          }
          // Escape виходить із правки фото так само, як і з текстового
          // поля в InlineField: там це висить прямо на <input>, тут —
          // на самій зоні, а не на кнопках під нею: поки файл не обрано,
          // частини цих кнопок узагалі немає в DOM. Зона фокусована
          // завжди — tabIndex тут не умовний, — тож цей вихід є в
          // кожному стані, незалежно від того, що показано нижче.
          if (event.key === "Escape") onCancel();
        }}
        onDragEnter={(event) => {
          event.preventDefault();
          dragDepth.current += 1;
          setDragging(true);
        }}
        onDragOver={(event) => event.preventDefault()}
        onDragLeave={() => {
          dragDepth.current -= 1;
          if (dragDepth.current <= 0) setDragging(false);
        }}
        onDrop={onDrop}
      >
        <input
          ref={inputRef}
          className={styles.fileInput}
          type="file"
          accept={ACCEPT}
          onChange={(event) => {
            const chosen = event.target.files?.[0];
            if (chosen) accept(chosen);
          }}
        />
        <UploadIcon className={styles.dropIcon} aria-hidden="true" />
        {/* У стислому вигляді лишається сам значок, а підпис з'являється
            лише тоді, коли є що сказати, — ім'я обраного файлу. */}
        {(!compact || file) && (
          <p className={styles.dropTitle}>{file ? file.name : copy.editPhotoDrop}</p>
        )}
        {!compact && <p className={styles.dropHint}>{copy.editPhotoHint}</p>}
      </div>

      {/* На відміну від InlineField, тут немає onBlur, що скасовує правку,
          тож tabIndex={-1} / onMouseDown(preventDefault) (див.
          InlineField.tsx і MeasurementModal.tsx) тут не потрібні: клік по
          будь-якій кнопці нижче не змагається з жодним обробником втрати
          фокусу — гонки, яку той прийом лікує, тут просто немає. */}
      {file ? (
        // Файл уже обрано — лишається підтвердити його чи повернутись до
        // того, що було. Той самий жест, що й у текстових полях: галочка
        // з'являється лише коли справді є що зберігати.
        <span className={styles.dropActions}>
          <button
            type="button"
            className={`${styles.action} ${styles.confirm}`}
            disabled={busy}
            onClick={() => onSave(file)}
            aria-label={copy.editConfirm}
          >
            <ApprovedIcon aria-hidden="true" />
          </button>
          <button
            type="button"
            className={styles.action}
            disabled={busy}
            onClick={onCancel}
            aria-label={copy.editCancelAction}
          >
            <CancelIcon aria-hidden="true" />
          </button>
        </span>
      ) : hasPhoto ? (
        // Новий файл ще не обрано, але старе фото вже є: замінити відкриває
        // той самий вибір файлу, що й клік по зоні, а зняти йде напряму в
        // onRemove — це не вибір файлу, а прибирання наявного. Кнопка
        // скасування тут стоїть поруч не просто для симетрії з іншими
        // станами: без неї не було б способу вийти з правки мишею, не
        // зачепивши файл чи фото, — Escape вище покриває лише клавіатуру.
        <span className={styles.dropActions}>
          <button
            type="button"
            className={styles.action}
            disabled={busy}
            onClick={() => inputRef.current?.click()}
            aria-label={copy.editPhotoReplace}
          >
            <ReplaceIcon aria-hidden="true" />
          </button>
          <button
            type="button"
            className={`${styles.action} ${styles.remove}`}
            disabled={busy}
            onClick={onRemove}
            aria-label={copy.editPhotoRemove}
          >
            <RemoveIcon aria-hidden="true" />
          </button>
          <button
            type="button"
            className={styles.action}
            disabled={busy}
            onClick={onCancel}
            aria-label={copy.editCancelAction}
          >
            <CancelIcon aria-hidden="true" />
          </button>
        </span>
      ) : (
        // Ні файлу, ні фото немає: сама зона вже запрошує вибрати файл
        // кліком чи Enter, тож єдина дія, якої тут бракує, — вихід без
        // вибору. Той самий Escape вище покриває клавіатуру; ця кнопка —
        // те саме для миші, без неї в цьому стані взагалі не було б
        // видимого способу вийти з правки.
        <span className={styles.dropActions}>
          <button
            type="button"
            className={styles.action}
            disabled={busy}
            onClick={onCancel}
            aria-label={copy.editCancelAction}
          >
            <CancelIcon aria-hidden="true" />
          </button>
        </span>
      )}

      {(error ?? localError) && (
        <p className={styles.error} role="alert">{error ?? localError}</p>
      )}
    </span>
  );
}
