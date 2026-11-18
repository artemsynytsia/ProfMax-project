import { useEffect, useRef } from "react";
import type { ReactNode } from "react";
import { createPortal } from "react-dom";
import styles from "./ConfirmDialog.module.css";
import DeleteIcon from "../../assets/icons/delete.svg?react";
import { useSheetSwipe } from "../../hooks/useSheetSwipe";
import { useIsMobile } from "../../hooks/useIsMobile";
import { useDismissAnimation } from "../../hooks/useDismissAnimation";
import { useScrollLock } from "../../hooks/useScrollLock";

// ============================================================
//  ConfirmDialog — підтвердження дії, яку не скасуєш
//
//  На комп'ютері — вікно по центру, на телефоні — аркуш знизу, як і решта
//  вікон застосунку.
//
//  Рендериться в body через портал. Картка, з якої його відкривають, при
//  свайпі отримує transform, а transform робить елемент контейнером для
//  position: fixed усередині нього — і вікно, намальоване всередині
//  картки, їздило б разом із нею.
//
//  Фокус спершу на «Скасувати», а не на небезпечній кнопці. Enter, натиснутий
//  за звичкою, має закрити вікно, а не видалити товар.
// ============================================================

interface Props {
  title: string;
  message: ReactNode;
  confirmLabel: string;
  cancelLabel?: string;
  /** Червона кнопка — для руйнівних дій. */
  danger?: boolean;
  /** Запит іде: кнопки вимкнені, вийти не можна. */
  busy?: boolean;
  /** Текст відмови від сервера — показується у самому вікні. */
  error?: string | null;
  onConfirm: () => void;
  onCancel: () => void;
}

export default function ConfirmDialog({
  title,
  message,
  confirmLabel,
  cancelLabel = "Скасувати",
  danger = false,
  busy = false,
  error = null,
  onConfirm,
  onCancel,
}: Props) {
  const cancelRef = useRef<HTMLButtonElement>(null);

  // На телефоні вікно — аркуш знизу, і закривати його можна
  // протягуванням за пігулку, як решту аркушів застосунку. Поки триває
  // запит, жест вимкнено разом із кнопками: аркуш поїхав би вниз, а
  // видалення однаково сталося б.
  // Закриття чекає на анімацію: вікно має заїхати назад униз, а не
  // зникнути. Протягування пальцем — виняток: аркуш уже внизу, і
  // доганяти його анімацією з нуля означало б смикнути його вгору.
  const { closing, requestClose } = useDismissAnimation(onCancel);

  useScrollLock(true);

  const isPhone = useIsMobile();
  const swipe = useSheetSwipe({ onClose: onCancel, enabled: isPhone && !busy });

  useEffect(() => {
    cancelRef.current?.focus();
  }, []);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      // Поки запит іде, вийти не можна: вікно зникло б, а видалення
      // однаково сталося б — і людина не побачила б, чим воно скінчилось.
      if (event.key === "Escape" && !busy) requestClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [busy, requestClose]);

  return createPortal(
    <div
      className={`${styles.overlay} ${closing ? styles.closing : ""}`}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !busy) requestClose();
      }}
    >
      <div
        className={`${styles.panel} ${closing ? styles.closing : ""}`}
        {...swipe.sheetProps}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="confirm-dialog-title"
      >
        {/* Пігулка протягування — лише на телефоні (CSS). */}
        <div className={styles.sheetGrab} {...swipe.handleProps} aria-hidden="true" />
        <h2 id="confirm-dialog-title" className={styles.title}>{title}</h2>
        <div className={styles.message}>{message}</div>

        {error && <p className={styles.error} role="alert">{error}</p>}

        <div className={styles.actions}>
          <button
            ref={cancelRef}
            type="button"
            className={styles.cancel}
            onClick={requestClose}
            disabled={busy}
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            className={`${styles.confirm} ${danger ? styles.danger : ""}`}
            onClick={onConfirm}
            disabled={busy}
          >
            {/* Значок кошика на руйнівній дії: підпис «Видалити» читають
                не завжди, а червона кнопка зі значком не лишає сумнівів,
                що саме зараз станеться. На звичайному підтвердженні
                значка немає — там і видаляти нічого. */}
            {danger && !busy && <DeleteIcon className={styles.confirmIcon} aria-hidden="true" />}
            {busy ? "Зачекайте…" : confirmLabel}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
