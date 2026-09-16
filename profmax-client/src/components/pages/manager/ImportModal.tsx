import { useEffect, useRef, useState, type DragEvent } from "react";
import styles from "./ImportModal.module.css";
import { MANAGER_COPY } from "./Manager.copy";
import { useLanguage } from "../../../context/LanguageContext";
import { apiFetch, ApiError } from "../../../lib/api";
import ReloadIcon from "../../../assets/icons/reload.svg?react";
import DeleteIcon from "../../../assets/icons/delete.svg?react";
import UploadIcon from "../../../assets/icons/upload.svg?react";
import UpdateIcon from "../../../assets/icons/update.svg?react";
import CancelIcon from "../../../assets/icons/cancel.svg?react";
import ApprovedIcon from "../../../assets/icons/approved.svg?react";
import { useScrollLock } from "../../../hooks/useScrollLock";
import ImportIcon from "../../../assets/icons/import.svg?react";
import BackIcon from "../../../assets/icons/back.svg?react";
import { useIsMobile } from "../../../hooks/useIsMobile";
import { useDismissAnimation } from "../../../hooks/useDismissAnimation";
import InfoIcon from "../../../assets/icons/info.svg?react";
import AddIcon from "../../../assets/icons/add.svg?react"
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
  /** Скільки товарів мають ручну ціну й через це не слухають націнку категорії. */
  edited_count: number;
}

export interface ImportResult {
  supplier: string;
  mode: 'replace' | 'add';
  total: number;
  created: number;
  updated: number;
  hidden: number;
  failed: number;
  perSheet: Record<string, number>;
  skippedSheets: string[];
  /** Рядки, що не стали товарами, з причиною. Порожньо — усе прочитано. */
  skipped: Array<{ sheet: string; reason: string; count: number }>;
  /** Скільки моделей отримали фото. null — адаптер фото не розбирає. */
  photoCoverage: {
    models: number;
    withPhoto: number;
    imagesTotal: number;
    imagesUnassigned: number;
  } | null;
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
  // Закриття плавне: вікно гасне, а не зникає ривком.
  const { closing, requestClose } = useDismissAnimation(onClose, 220);
  // Сторінка під вікном імпорту не прокручується.
  useScrollLock(true);

  const { language } = useLanguage();
  const copy = MANAGER_COPY[language];
  const isMobile = useIsMobile();

  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [mode, setMode] = useState<'replace' | 'add'>('replace');
  const [isBusy, setIsBusy] = useState(false);
  const [result, setResult] = useState<ImportResult | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  /** Сервер попросив підтвердити перезапис ручних правок. */
  const [needsConfirm, setNeedsConfirm] = useState(false);
  const [deleted, setDeleted] = useState<{ removedSupplierLinks: number; deletedProducts: number; keptBecauseOrdered: number } | null>(null);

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
      if (event.key === "Escape") requestClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [requestClose]);

  const accept = (next: File) => {
    if (!isSpreadsheet(next)) return setError(copy.importWrongType);
    if (next.size > MAX_BYTES) return setError(copy.importTooBig);
    setError(null);
    setNeedsConfirm(false);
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
  const canImport = Boolean(file && selected?.code && !isBusy);

  const handleImport = async (confirmEdits = false) => {
    if (!file || !selectedId) return;
    setIsBusy(true);
    setError(null);
    setResult(null);

    const form = new FormData();
    form.append('file', file);
    form.append('mode', mode);
    // FormData шле все рядками — сервер порівнює саме з 'true'
    if (confirmEdits) form.append('confirmEdits', 'true');

    try {
      const res = await apiFetch<ImportResult>(`/api/manager/import/${selectedId}`, {
        method: 'POST',
        body: form,
      });
      setNeedsConfirm(false);
      setResult(res);
      setFile(null);
    } catch (err) {
      // 409 — не помилка, а питання. Показувати його червоним текстом
      // помилки означало б сказати «не вийшло» там, де насправді
      // «підтвердь».
      if (err instanceof ApiError && err.status === 409) {
        setNeedsConfirm(true);
      } else {
        setError(err instanceof ApiError ? err.message : "Не вдалося з'єднатися з сервером.");
      }
    } finally {
      setIsBusy(false);
    }
  };

  const handleDelete = async () => {
    if (!selectedId) return;
    setIsBusy(true);
    setError(null);
    try {
      const res = await apiFetch<{ removedSupplierLinks: number; deletedProducts: number; keptBecauseOrdered: number }>(
        `/api/manager/import/${selectedId}/products`,
        { method: 'DELETE' },
      );
      setResult(null);
      setConfirmDelete(false);
      setError(null);
      setDeleted(res);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Не вдалося з'єднатися з сервером.");
    } finally {
      setIsBusy(false);
    }
  };

  return (
    // На телефоні — окремий екран, а не вікно поверх панелі. Тут два
    // стовпці, перетягування файлу й довгий звіт про результат; у
    // вікні на 375px усе це стискалося в смужку, з якої нічого не
    // прочитати. Той самий прийом, що в пошуку.
    <div
      className={`${isMobile ? styles.screen : styles.overlay} ${closing ? styles.closing : ""}`}
      onClick={isMobile ? undefined : requestClose}
      role="presentation"
    >
      <section
        className={isMobile ? styles.cardFull : styles.card}
        onClick={(event) => event.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label={copy.uploadPrices}
      >
        <header className={styles.head}>
          {/* Стрілка назад замість хрестика — як у каталозі: це вихід
              з екрана, а не закриття вікна. */}
          {isMobile ? (
            <button
              type="button"
              className={styles.back}
              onClick={requestClose}
              aria-label={copy.importClose}
            >
              <BackIcon className={styles.backIcon} aria-hidden="true" />
            </button>
          ) : (
            <UpdateIcon className={styles.headIcon} aria-hidden="true" />
          )}
          <h2 className={styles.title}>{copy.uploadPrices}</h2>
          {!isMobile && (
            <button type="button" className={styles.close} onClick={requestClose} aria-label={copy.importClose}>
              <CancelIcon className={styles.closeIcon} aria-hidden="true" />
            </button>
          )}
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
                        onClick={() => { setSelectedId(supplier.id); setNeedsConfirm(false); }}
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
                        {/* Тихе число, а не попередження: товар із ручною
                            ціною не зламаний — він просто перестав слухати
                            націнку категорії, і про це треба знати, коли
                            цю націнку піднімають. Показуємо лише коли є що
                            показати: «0 з власною ціною» на пʼятьох
                            постачальниках із шести — шум. */}
                        {supplier.edited_count > 0 && (
                          <span className={styles.supplierMeta}>
                            {supplier.edited_count} {copy.importEditedCount}
                          </span>
                        )}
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
                  <UploadIcon className={styles.dropIcon} aria-hidden="true" />
                  <p className={styles.dropTitle}>{copy.importDropHere}</p>
                  <p className={styles.dropHint}>{copy.importFormats}</p>
                  {/* Про PDF питають щоразу, тому відповідь стоїть тут,
                      а не лишається в голові в того, хто вантажить.
                      Сам застосунок PDF не читає навмисно: у прайсах
                      таблиці розсипані по сторінках, а текст виходить з
                      них посимвольно («Р о з д р і б 1 6 8 0 0») —
                      розібрати таке надійно неможливо. Зате
                      перетворений на таблицю PDF вантажиться як
                      звичайний Excel, і прайс ABWEHR зроблений саме
                      так. */}
                  <p className={styles.dropHint}>{copy.importPdfHint}</p>
                </>
              )}
            </div>

            {error && (
              <p className={styles.error} role="alert">
                <InfoIcon className={styles.errorIcon} aria-hidden="true" />
                {error}
              </p>
            )}

            {/* Режим. «Замінити» стоїть за замовчуванням, бо прайс
                зазвичай надсилають повністю: позиції, що зникли з нового
                файлу, мають зникнути й з продажу. */}
            <div className={styles.modes}>
  {(['replace', 'add'] as const).map((m) => (
    <button
      key={m}
      type="button"
      className={`${styles.mode} ${mode === m ? styles.modeActive : ''}`}
      onClick={() => setMode(m)}
      disabled={isBusy}
    >
      {m === 'replace' ? (
        <>
       <span className={styles.importModeIcons}><ReloadIcon /></span> 
          {copy.importModeReplace}
          
        </>
      ) : (
        <>
        <span className={styles.importModeIcons}><AddIcon /> </span>
          {copy.importModeAdd}
          
        </>
      )}
    </button>
  ))}
</div>
            <p className={styles.muted}>
              {mode === 'replace' ? copy.importModeReplaceHint : copy.importModeAddHint}
            </p>

            {needsConfirm && (
              <div className={styles.warnRow}>
                <InfoIcon className={styles.warnIcon} aria-hidden="true" />
                <span className={styles.warnText}>{copy.importEditsWarning}</span>
                <button
                  type="button"
                  className={styles.warnBtn}
                  onClick={() => handleImport(true)}
                  disabled={isBusy}
                >
                  {copy.importEditsConfirm}
                </button>
              </div>
            )}

            <button type="button" className={styles.submit} disabled={!canImport} onClick={() => handleImport()}

            >

              <ImportIcon className={styles.submitIcon} aria-hidden="true" />
              {isBusy ? copy.importRunning : copy.importStart}
            </button>

            {result && (
              <div className={styles.result} role="status">
                <ApprovedIcon className={styles.resultIcon} aria-hidden="true" />
                <div>
                  <p className={styles.resultTitle}>
                    {copy.importDone}: {result.created + result.updated} / {result.total}
                  </p>
                  <p className={styles.resultLine}>
                    {copy.importCreated}: {result.created} · {copy.importUpdated}: {result.updated}
                    {result.hidden > 0 && ` · ${copy.importHidden}: ${result.hidden}`}
                    {result.failed > 0 && ` · ${copy.importFailed}: ${result.failed}`}
                  </p>

                  {/* Фото — половина сенсу імпорту, тому показуємо охоплення
                      числом. «Завантажено 2351» саме по собі не каже, чи
                      з'явилися картинки, чи каталог знову без них. */}
                  {result.photoCoverage && (
                    <p className={styles.resultLine}>
                      {copy.importPhotos}: {result.photoCoverage.withPhoto} / {result.photoCoverage.models}
                    </p>
                  )}

                  {/* Без цього переліку зниклі позиції видно лише в логах,
                      а менеджер вважав би, що прочиталося все */}
                  {result.skipped?.length > 0 && (
                    <ul className={styles.resultLine}>
                      {result.skipped.map((item) => (
                        <li key={`${item.sheet}-${item.reason}`}>
                          {copy.importSkipped}: {item.sheet} — {item.reason} ({item.count})
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            )}

            {deleted && (
              <div className={styles.result} role="status">
                <ApprovedIcon className={styles.resultIcon} aria-hidden="true" />
                <div>
                  <p className={styles.resultTitle}>{copy.importDeleted}</p>
                  <p className={styles.resultLine}>
                    {copy.importDeletedProducts}: {deleted.deletedProducts}
                    {deleted.keptBecauseOrdered > 0 && ` · ${copy.importKept}: ${deleted.keptBecauseOrdered}`}
                  </p>
                </div>
              </div>
            )}

            {/* Видалення — руйнівна дія, тому в два кроки */}
            {confirmDelete ? (
              <div className={styles.confirmRow}>
                <span className={styles.confirmText}>{copy.importDeleteConfirm}</span>
                <button type="button" className={styles.dangerBtn} onClick={handleDelete} disabled={isBusy}>
                  {copy.importDeleteYes}
                </button>
                <button type="button" className={styles.cancelBtn} onClick={() => setConfirmDelete(false)} disabled={isBusy}>
                  {copy.importClose}
                </button>
              </div>
            ) : (
              <button
                type="button"
                className={styles.dangerLink}
                onClick={() => { setConfirmDelete(true); setDeleted(null); }}
                disabled={isBusy || !selected?.code}
              >
                <DeleteIcon className={styles.dangerIcon} aria-hidden="true" />
                {copy.importDelete}
              </button>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
