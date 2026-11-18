import NextCatalogPage from '../customer/catalog/NextCatalogPage';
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
const ACCEPT = ".xls,.xlsx,.xlsm";
const MAX_BYTES = 25 * 1024 * 1024;

interface ImportPreview {
  previewToken: string;
  canCommit: boolean;
  expiresAt: string;
  counts: { total: number; created: number; updated: number; hidden: number; failed: number; manualEdits: number; zeroPrices?: number; duplicates?: number };
  errors: Array<{ sku?: string; error: string }>;
  warnings: string[];
  priceChanges: Array<{ sku: string; name: string; currentCost: number | null; nextCost: number }>;
}

const SAFE_COPY = {
  uk: { check: 'Перевірити прайс', checking: 'Перевіряємо…', title: 'Попередній перегляд', hint: 'Каталог ще не змінено. Перевірте план перед підтвердженням.', total: 'Позицій', manual: 'Ручні ціни', zero: 'Нульові ціни', duplicates: 'Дублікати', errors: 'Помилки', prices: 'Зміни закупівельних цін', before: 'Було', after: 'Стане', confirm: 'Підтвердити цей імпорт', edits: 'Дозволяю перезаписати ручні ціни в цьому плані', blocked: 'Імпорт заблоковано. Виправте прайс і перевірте його повторно.', expires: 'План чинний до', replace: 'Повна заміна приховає позиції постачальника, яких немає у файлі.', empty: 'Ціни наявних позицій не змінюються.', network: 'Не вдалося з’єднатися із сервером.', more: 'Показано перші 100 змін.' },
  en: { check: 'Preview price list', checking: 'Checking…', title: 'Import preview', hint: 'The catalog has not changed. Review the plan before confirming.', total: 'Items', manual: 'Manual prices', zero: 'Zero prices', duplicates: 'Duplicates', errors: 'Errors', prices: 'Purchase price changes', before: 'Before', after: 'After', confirm: 'Confirm this import', edits: 'Allow overwriting manual prices in this plan', blocked: 'Import blocked. Fix the file and preview it again.', expires: 'Plan valid until', replace: 'Full replacement hides supplier items absent from this file.', empty: 'Existing purchase prices do not change.', network: 'Unable to connect to the server.', more: 'Showing the first 100 changes.' },
};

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
  const safe = SAFE_COPY[language];
  const isMobile = useIsMobile();

  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [mode, setMode] = useState<'replace' | 'add'>('add');
  const [isBusy, setIsBusy] = useState(false);
  const [result, setResult] = useState<ImportResult | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [priceLimit, setPriceLimit] = useState(100);
  const [preview, setPreview] = useState<ImportPreview | null>(null);
  const [confirmEdits, setConfirmEdits] = useState(false);
  const revision = useRef(0);
  const invalidatePreview = () => {
    revision.current += 1;
    setPreview(null);
    setConfirmEdits(false);
    setConfirmDelete(false);
    setResult(null);
    setDeleted(null);
  };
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
    if (isBusy) return;
    invalidatePreview();
    setFile(null);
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
  const canImport = Boolean(file && selected?.code && !isBusy);

  const handleImport = async (commit = false) => {
    if (isBusy || !file || !selectedId) return;
    if (commit && (!preview?.canCommit || (preview.counts.manualEdits > 0 && !confirmEdits))) return;
    const requestRevision = revision.current;
    setIsBusy(true);
    setError(null);
    setResult(null);

    const form = new FormData();
    form.append('file', file);
    form.append('mode', mode);
    if (commit && preview) form.append('previewToken', preview.previewToken);
    if (commit && confirmEdits) form.append('confirmEdits', 'true');

    try {
      if (commit) {
        const res = await apiFetch<ImportResult>(`/api/manager/import/${selectedId}`, { method: 'POST', body: form });
        if (revision.current !== requestRevision) return;
        setPreview(null);
        setConfirmEdits(false);
        setResult(res);
        setFile(null);
      } else {
        setPreview(null);
        setConfirmEdits(false);
        const res = await apiFetch<ImportPreview>(`/api/manager/import/${selectedId}/preview`, { method: 'POST', body: form });
        if (revision.current === requestRevision) { setPriceLimit(100); setPreview(res); }
      }
    } catch (err) {
      if (err instanceof ApiError && (err.status === 409 || err.status === 422)) setPreview(null);
      setError(err instanceof ApiError ? err.message : safe.network);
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
      invalidatePreview();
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
                        onClick={() => { setSelectedId(supplier.id); invalidatePreview(); setError(null); }}
                        disabled={!hasAdapter || isBusy}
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

            {/* Додавання не приховує відсутні позиції; повна заміна потребує перегляду плану. */}
            <div className={styles.modes}>
  {(['replace', 'add'] as const).map((m) => (
    <button
      key={m}
      type="button"
      className={`${styles.mode} ${mode === m ? styles.modeActive : ''}`}
      onClick={() => { setMode(m); invalidatePreview(); setError(null); }}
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

            {mode === 'replace' && <p className={styles.warnText}>{safe.replace}</p>}
            <button type="button" className={styles.submit} disabled={!canImport} onClick={() => handleImport()}

            >

              <ImportIcon className={styles.submitIcon} aria-hidden="true" />
              {isBusy ? safe.checking : safe.check}
            </button>

            {preview && (
              <section className={styles.preview} aria-label={safe.title} aria-live="polite">
                <h3 className={styles.resultTitle}>{safe.title}</h3>
                <p className={styles.resultLine}>{safe.hint}</p>
                <dl className={styles.previewCounts}>
                  {[
                    [safe.total, preview.counts.total], [copy.importCreated, preview.counts.created],
                    [copy.importUpdated, preview.counts.updated], [copy.importHidden, preview.counts.hidden],
                    [safe.manual, preview.counts.manualEdits], [safe.errors, preview.counts.failed],
                    [safe.zero, preview.counts.zeroPrices ?? 0], [safe.duplicates, preview.counts.duplicates ?? 0],
                  ].map(([label, count]) => <div key={label}><dt>{label}</dt><dd>{count}</dd></div>)}
                </dl>
                {preview.warnings?.length > 0 && <ul className={styles.previewIssues}>{preview.warnings.map((warning, i) => <li key={i}>{warning}</li>)}</ul>}
                {preview.errors?.length > 0 && <ul className={styles.previewIssues} role="alert">{preview.errors.map((issue, i) => <li key={i}>{issue.sku && `${issue.sku}: `}{issue.error}</li>)}</ul>}
                <details className={styles.priceDetails} open={preview.priceChanges?.length <= 10}>
                  <summary>{safe.prices} ({preview.priceChanges?.length ?? 0})</summary>
                  {preview.priceChanges?.length ? <>
                    <div className={styles.priceScroll}><table className={styles.priceTable}>
                      <thead><tr><th>SKU / {language === 'uk' ? 'Назва' : 'Name'}</th><th>{safe.before}</th><th>{safe.after}</th></tr></thead>
                      <tbody>{preview.priceChanges.slice(0, priceLimit).map((item, i) => <tr key={`${item.sku}-${i}`}><td>{item.name}<small>{item.sku}</small></td><td>{item.currentCost == null ? '—' : Number(item.currentCost).toLocaleString(language === 'uk' ? 'uk-UA' : 'en-US')}</td><td>{Number(item.nextCost).toLocaleString(language === 'uk' ? 'uk-UA' : 'en-US')}</td></tr>)}</tbody>
                    </table>
                      {preview.priceChanges.length > priceLimit && <NextCatalogPage key={priceLimit} onMore={() => setPriceLimit(limit => limit + 100)}>{language === 'uk' ? 'Показати ще' : 'Show more'}</NextCatalogPage>}
                    </div>
                  </> : <p className={styles.muted}>{safe.empty}</p>}
                </details>
                <p className={styles.muted}>{safe.expires}: {new Date(preview.expiresAt).toLocaleTimeString(language === 'uk' ? 'uk-UA' : 'en-US')}</p>
                {!preview.canCommit && <p className={styles.error} role="alert">{safe.blocked}</p>}
                {preview.counts.manualEdits > 0 && <label className={styles.manualConfirmation}><input type="checkbox" checked={confirmEdits} disabled={isBusy} onChange={(event) => setConfirmEdits(event.target.checked)} />{safe.edits} ({preview.counts.manualEdits})</label>}
                <button type="button" className={styles.submit} disabled={isBusy || !preview.canCommit || (preview.counts.manualEdits > 0 && !confirmEdits)} onClick={() => handleImport(true)}>{isBusy ? copy.importRunning : safe.confirm}</button>
              </section>
            )}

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
