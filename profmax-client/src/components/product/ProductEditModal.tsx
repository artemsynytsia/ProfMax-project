import { useState } from "react";
import styles from "./ProductEditModal.module.css";
import { editProduct, editProductPhoto } from "../../lib/catalog.api";
import type { ProductGroupKey } from "../../lib/catalog.api";
import { CATALOG_COPY } from "../pages/customer/catalog/Catalog.copy";
import { useLanguage } from "../../context/LanguageContext";
import { ApiError } from "../../lib/api";
import type { EditField } from "../../type/product";

// ============================================================
//  ProductEditModal — правка одного поля товару
//
//  Вікно править РІВНО ОДНЕ поле за раз, а не форму з чотирьох. Причина
//  не в простоті: правка йде на всю групу згортання, і форма з чотирьох
//  полів означала б чотири різні запити з одного «Зберегти», з яких
//  частина могла б не пройти. «Оновлено 19 позицій» після половинчастого
//  успіху було б неправдою.
// ============================================================

interface Props {
  group: ProductGroupKey;
  field: EditField;
  /** Поточне значення — щоб поле відкривалось заповненим, а не порожнім. */
  current: string;
  onClose: () => void;
  /** Скільки позицій зачепило; картка після цього перечитує сторінку. */
  onSaved: (updated: number) => void;
}

export default function ProductEditModal({ group, field, current, onClose, onSaved }: Props) {
  const { language } = useLanguage();
  const copy = CATALOG_COPY[language];

  const [value, setValue] = useState(current);
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Формуємо заголовок поля залежно від його типу (kind).
  //
  // У характеристики власного підпису в словнику немає й бути не може:
  // її назву пише постачальник у extra, і зветься вона щоразу інакше —
  // «Профіль», «Клас шумоізоляції», будь-що. Тому підписом стає сам
  // ключ, а не рядок із CATALOG_COPY.
  const label =
    field.kind === "name"
      ? copy.editName
      : field.kind === "price"
      ? copy.editPrice
      : field.kind === "photo"
      ? copy.editPhoto
      : field.kind === "extra"
      ? field.key
      : copy.editTitle;

  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      let res: { updated: number };
      if (field.kind === "photo") {
        if (!file) {
          setBusy(false);
          return;
        }
        res = await editProductPhoto(group, file);
      } else if (field.kind === "extra") {
        res = await editProduct(group, "extra", value, field.key);
      } else {
        res = await editProduct(group, field.kind, field.kind === "price" ? Number(value) : value);
      }

      onSaved(res.updated);
      onClose();
    } catch (err) {
      // Текст помилки пише сервер і він уже людський («Ціна не може бути
      // більшою за …»). Підміняти його загальним «щось пішло не так»
      // означало б викинути єдину підказку, яка тут щось пояснює.
      setError(err instanceof ApiError ? err.message : "Не вдалося зберегти");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className={styles.overlay} onClick={onClose} role="presentation">
      <div className={styles.sheet} onClick={(e) => e.stopPropagation()}>
        <h2 className={styles.title}>{copy.editTitle}</h2>
        <p className={styles.subject}>{group.name}</p>

        <label className={styles.label} htmlFor="product-edit-field">
          {label}
        </label>

        {field.kind === "photo" ? (
          <input
            id="product-edit-field"
            className={styles.input}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={(e) => setFile(e.target.files?.[0] ?? null)}
          />
        ) : (
          <input
            id="product-edit-field"
            className={styles.input}
            type={field.kind === "price" ? "number" : "text"}
            inputMode={field.kind === "price" ? "decimal" : undefined}
            value={value}
            onChange={(e) => setValue(e.target.value)}
            autoFocus
          />
        )}

        {field.kind === "price" && <p className={styles.hint}>{copy.editPricePerGroup}</p>}
        {error && <p className={styles.error}>{error}</p>}

        <div className={styles.actions}>
          <button type="button" className={styles.cancel} onClick={onClose} disabled={busy}>
            {copy.editCancel}
          </button>
          <button
            type="button"
            className={styles.save}
            onClick={save}
            disabled={busy || (field.kind === "photo" ? !file : !value.trim())}
          >
            {copy.editSave}
          </button>
        </div>
      </div>
    </div>
  );
}
