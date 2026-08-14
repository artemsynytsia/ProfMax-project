import { useEffect, useRef, useState, type DragEvent } from "react";
import styles from "./ImportModal.module.css";
import { MANAGER_COPY } from "./Manager.copy";
import { useLanguage } from "../../../context/LanguageContext";
import { apiFetch } from "../../../lib/api";

import UpdateIcon from "../../../assets/icons/update.svg?react";
import ApprovedIcon from "../../../assets/icons/approved.svg?react";
import InfoIcon from "../../../assets/icons/info.svg?react";

// ============================================================
//  ImportModal — завантаження прайсів постачальників
//
//  Постачальник обирається не для звіту, а тому, що від нього залежить,
//  ЯК читати файл: будова таблиці в кожного своя, і без цього вибору
//  розібрати її неможливо.
//
//  Стани успіху й помилки оформлені тією ж парою кольорів, що й форма
//  входу співробітника, — зелений акцент на своїй підкладці та цегляний
//  на своїй.
// ============================================================

export interface Supplier {
  id: number;
  name: string;
  code: string | null;
  markup_percent: string;
  last_import_at: string | null;
  last_import_status: string | null;
  rows_created: number | null;
  rows_updated: number | null;
}

interface Props {
  onClose: () => void;
}

/** Приймаємо і сучасний xlsx, і застарілий xls: прайси постачальників
 *  часто досі приходять у другому — саме такий надіслав VALKO. */
const ACCEPT = ".xls,.xlsx";
const MAX_BYTES = 25 * 1024 * 1024;

function isSpreadsheet(file: File): boolean {
  return /\.(xlsx?|xlsm)$/i.test(file.name);
}

export default function ImportModal({ onClose }: Props) {
  const { language } = useLanguage();
  const copy = MANAGER_COPY[language];

  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const inputRef = useRef<HTMLInputElement>(null);
  // Лічильник, а не прапорець: dragleave стріляє і коли курсор переходить
  // на дочірній елемент усередині зони, через що рамка блимала б.
  const dragDepth = useRef(0);

  useEffect(() => {
    apiFetch<Supplier[]>("/api/manager/suppliers")
      .then((rows) => {
        setSuppliers(rows);
        // Постачальник без code не має адаптера — обирати його немає сенсу
        const first = rows.find((s) => s.code);
        if (first) setSelectedId(first.id);
      })
      .catch(() => setError(copy.importLoadFailed))
      .finally(() => setIsLoading(false));
  }, [copy.importLoadFailed]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  const accept = (next: File) => {
    if (!isSpreadsheet(next)) return setError(copy.importWrongType);
    if (next.size > MAX_BYTES) return setError(copy.importTooBig);
    setError(null);
    setFile(next);
  };

  const onDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    dragDepth.current = 0;
    setIsDragging(false);
    const dropped = event.dataTransfer.files?.[0];
    if (dropped) accept(dropped);
  };

  const selected = suppliers.find((s) => s.id === selectedId);
  const canImport = Boolean(file && selected?.code);

  return (
    <div className={styles.overlay} onClick={onClose} role="presentation">
      <section
        className={styles.card}
        onClick={(event) => event.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label={copy.uploadPrices}
      >
        <header className={styles.head}>
          <UpdateIcon className={styles.headIcon} aria-hidden="true" />
          <h2 className={styles.title}>{copy.uploadPrices}</h2>
          <button type="button" className={styles.close} onClick={onClose} aria-label={copy.importClose}>
            ×
          </button>
        </header>

        <div className={styles.body}>
          {/* Список постачальників — кожен рядок це запис у таблиці supplier */}
          <div className={styles.suppliers}>
            <p className={styles.sectionLabel}>{copy.importSupplier}</p>

            {isLoading ? (
              <p className={styles.muted}>{copy.importLoading}</p>
            ) : (
              <ul className={styles.supplierList}>
                {suppliers.map((supplier) => {
                  const hasAdapter = Boolean(supplier.code);
                  return (
                    <li key={supplier.id}>
                      <button
                        type="button"
                        className={`${styles.supplier} ${supplier.id === selectedId ? styles.supplierActive : ""}`}
                        onClick={() => setSelectedId(supplier.id)}
                        disabled={!hasAdapter}
                        title={hasAdapter ? undefined : copy.importNoAdapter}
                      >
                        <span className={styles.supplierName}>{supplier.name}</span>
                        <span className={styles.supplierMeta}>
                          {!hasAdapter
                            ? copy.importNoAdapter
                            : supplier.last_import_at
                              ? new Date(supplier.last_import_at).toLocaleDateString("uk-UA")
                              : copy.importNever}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          {/* Зона перетягування */}
          <div className={styles.dropColumn}>
            <div
              className={`${styles.drop} ${isDragging ? styles.dropActive : ""} ${file ? styles.dropFilled : ""}`}
              onDragEnter={(e) => {
                e.preventDefault();
                dragDepth.current += 1;
                setIsDragging(true);
              }}
              onDragOver={(e) => e.preventDefault()}
              onDragLeave={(e) => {
                e.preventDefault();
                dragDepth.current -= 1;
                if (dragDepth.current <= 0) setIsDragging(false);
              }}
              onDrop={onDrop}
              onClick={() => inputRef.current?.click()}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  inputRef.current?.click();
                }
              }}
            >
              <input
                ref={inputRef}
                type="file"
                accept={ACCEPT}
                className={styles.fileInput}
                onChange={(e) => {
                  const picked = e.target.files?.[0];
                  if (picked) accept(picked);
                  // Скидаємо, щоб той самий файл можна було обрати вдруге
                  e.target.value = "";
                }}
              />

              {file ? (
                <>
                  <ApprovedIcon className={styles.dropIcon} aria-hidden="true" />
                  <p className={styles.fileName}>{file.name}</p>
                  <p className={styles.fileSize}>{(file.size / 1024 / 1024).toFixed(1)} МБ</p>
                </>
              ) : (
                <>
                  <UpdateIcon className={styles.dropIcon} aria-hidden="true" />
                  <p className={styles.dropTitle}>{copy.importDropHere}</p>
                  <p className={styles.dropHint}>{copy.importFormats}</p>
                </>
              )}
            </div>

            {error && (
              <p className={styles.error} role="alert">
                <InfoIcon className={styles.errorIcon} aria-hidden="true" />
                {error}
              </p>
            )}

            {/* Розбір файлу ще не готовий, тому кнопка чесно вимкнена:
                вона показує, куди все йде, але нічого не вдає */}
            <button type="button" className={styles.submit} disabled={!canImport} title={copy.comingSoon}>
              {copy.importStart}
            </button>
            <p className={styles.muted}>{copy.importNotWired}</p>
          </div>
        </div>
      </section>
    </div>
  );
}
