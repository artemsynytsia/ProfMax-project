import { useEffect, useRef } from "react";
import type { ReactNode } from "react";
import { createPortal } from "react-dom";
import styles from "./ConfirmDialog.module.css";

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

  useEffect(() => {
    cancelRef.current?.focus();
  }, []);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      // Поки запит іде, вийти не можна: вікно зникло б, а видалення
      // однаково сталося б — і людина не побачила б, чим воно скінчилось.
      if (event.key === "Escape" && !busy) onCancel();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [busy, onCancel]);

  return createPortal(
    <div
      className={styles.overlay}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !busy) onCancel();
      }}
    >
      <div
        className={styles.panel}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="confirm-dialog-title"
      >
        <h2 id="confirm-dialog-title" className={styles.title}>{title}</h2>
        <div className={styles.message}>{message}</div>

        {error && <p className={styles.error} role="alert">{error}</p>}

        <div className={styles.actions}>
          <button
            ref={cancelRef}
            type="button"
            className={styles.cancel}
            onClick={onCancel}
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
            {busy ? "Зачекайте…" : confirmLabel}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
