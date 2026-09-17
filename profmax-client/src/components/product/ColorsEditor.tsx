import { useState } from "react";
// Стилі беремо з ProductCard.module.css навмисно, а не копією: редактор
// стоїть то в аркуші картки, то на сторінці характеристик, і вигляд у
// нього має бути ОДИН. Дві копії правил розійшлися б із першої ж правки —
// так само вже зроблено з header.shared.module.css між оболонками.
import styles from "./ProductCard.module.css";
import CancelIcon from "../../assets/icons/cancel.svg?react";
import CheckIcon from "../../assets/icons/check.svg?react";
import PaletteIcon from "../../assets/icons/color-palette.svg?react";
import NoImageIcon from "../../assets/icons/noimage.svg?react";
import type { Product, ProductColor } from "../../type/product";
import type { ColorEdit } from "../../lib/catalog.api";

// ============================================================
//  ColorsEditor — рядки правки кольорів товару
//
//  Був частиною ProductCard і жив лише в аркуші характеристик. Коли на
//  великому екрані аркуш замінила окрема сторінка, менеджер лишився без
//  кольорів узагалі — тому редактор став окремим компонентом і стоїть
//  тепер в обох місцях.
//
//  Всередині — саме ЧЕРНЕТКА, а не правка «по місцю»: поки менеджер
//  набирає назви й чіпляє фото, товар позаду лишається таким, як був,
//  інакше «Скасувати» не мало б чого повертати.
// ============================================================

/** Рядок правки кольору: або вже збережений (path), або новий файл. */
interface ColorDraft {
  id: number;
  name: string;
  hex: string;
  /** Шлях уже збереженого фото — повертаємо його серверу як є. */
  path: string | null;
  photo: File | null;
  /** Знімок, який уже лежить на сервері: до нього вертаємось, якщо
   *  новий файл прибрали. */
  savedPreview: string | null;
  /** Що показувати в рядку просто зараз. */
  preview: string | null;
}

interface Props {
  product: Product;
  colors: ProductColor[];
  onSave: (product: Product, colors: ColorEdit[]) => Promise<void>;
  onClose: () => void;
}

/**
 * Знімок, який у товару вже є.
 *
 * Товар із прайсу приходить з одним спільним фото й без кольорів. Коли
 * менеджер додає перший колір, це фото має дістатися саме йому: інакше
 * довелося б шукати той самий файл на диску й завантажувати його вдруге,
 * а він уже лежить на сервері.
 */
const inheritedPhoto = (product: Product) => ({
  path: product.imagePath || null,
  photo: null as File | null,
  savedPreview: product.imageUrl || null,
  preview: product.imageUrl || null,
});

const firstDraft = (product: Product, colors: ProductColor[]): ColorDraft[] => {
  if (!colors.length) {
    return [{ id: 1, name: "", hex: "#cccccc", ...inheritedPhoto(product) }];
  }
  return colors.map((c, i) => ({
    id: i + 1,
    name: c.name,
    // Зразок без кольору беремо світло-сірим: чорний кружечок читався б
    // як уже зроблений вибір.
    hex: c.hex ?? "#cccccc",
    path: c.path,
    photo: null,
    savedPreview: c.imageUrl,
    preview: c.imageUrl,
  }));
};

export default function ColorsEditor({ product, colors, onSave, onClose }: Props) {
  const [draft, setDraft] = useState<ColorDraft[]>(() => firstDraft(product, colors));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const change = (id: number, patch: Partial<ColorDraft>) =>
    setDraft((prev) => prev.map((r) => (r.id === id ? { ...r, ...patch } : r)));

  /**
   * Фото рядка.
   *
   * Свою blob-адресу звільняємо тут же, а не ефектом: рядків буває
   * двадцять, і ефект на кожен — це двадцять підписок заради однієї
   * заміни файлу. Чужий шлях із сервера не чіпаємо: він не наш.
   */
  const setPhoto = (id: number, file: File | null) =>
    setDraft((prev) =>
      prev.map((r) => {
        if (r.id !== id) return r;
        if (r.photo && r.preview) URL.revokeObjectURL(r.preview);
        return { ...r, photo: file, preview: file ? URL.createObjectURL(file) : r.savedPreview };
      }),
    );

  const remove = (id: number) =>
    setDraft((prev) =>
      prev.filter((r) => {
        if (r.id === id && r.photo && r.preview) URL.revokeObjectURL(r.preview);
        return r.id !== id;
      }),
    );

  const save = async () => {
    if (saving) return;
    setSaving(true);
    setError(null);
    try {
      await onSave(
        product,
        // Порожні рядки не шлемо: людина додала колір і передумала.
        draft
          .filter((r) => r.name.trim())
          .map((r) => ({
            name: r.name.trim(),
            hex: r.hex,
            // Новий файл заміщає старий шлях — так само вирішує сервер.
            path: r.photo ? null : r.path,
            photo: r.photo,
          })),
      );
      onClose();
    } catch (err) {
      // Текст від сервера: правила (скільки кольорів, чиї фото) живуть
      // саме там, і друга їх копія тут розійшлася б із першою.
      setError(err instanceof Error ? err.message : "Не вдалося зберегти кольори");
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className={styles.colorsEditor} aria-label="Правка кольорів">
      {draft.map((r) => (
        <div key={r.id} className={styles.colorsEditorRow}>
          {/* Зразок і назва — в ОДНІЙ коробці: квадратик кольору стоїть
              усередині подовгуватого поля, де пишеться сама назва. */}
          <div className={styles.colorsEditorField}>
            <label className={styles.colorsEditorSwatch} style={{ background: r.hex }}>
              <input
                type="color"
                className={styles.colorsEditorSwatchInput}
                value={r.hex}
                onChange={(e) => change(r.id, { hex: e.target.value })}
                aria-label="Зразок кольору"
              />
            </label>

            <input
              className={styles.colorsEditorName}
              value={r.name}
              onChange={(e) => change(r.id, { name: e.target.value })}
              placeholder="Назва кольору"
              aria-label="Назва кольору"
            />
          </div>

          <label className={styles.colorsEditorPhoto}>
            {r.preview ? (
              <img src={r.preview} alt="" className={styles.colorsEditorPhotoImg} />
            ) : (
              <NoImageIcon className={styles.colorsEditorPhotoIcon} aria-hidden="true" />
            )}
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className={styles.colorsEditorFile}
              onChange={(e) => setPhoto(r.id, e.target.files?.[0] ?? null)}
            />
          </label>

          <button
            type="button"
            className={styles.colorsEditorRemove}
            onClick={() => remove(r.id)}
            aria-label="Прибрати колір"
          >
            <CancelIcon className={styles.colorsEditorRemoveIcon} aria-hidden="true" />
          </button>
        </div>
      ))}

      <button
        type="button"
        className={styles.colorsEditorAdd}
        onClick={() =>
          setDraft((prev) => [
            ...prev,
            {
              id: prev.reduce((max, r) => Math.max(max, r.id), 0) + 1,
              name: "",
              hex: "#cccccc",
              ...inheritedPhoto(product),
            },
          ])
        }
      >
        <PaletteIcon className={styles.colorsEditorAddIcon} aria-hidden="true" />
        Додати колір
      </button>

      {error && (
        <p className={styles.colorsEditorError} role="alert">{error}</p>
      )}

      <div className={styles.colorsEditorActions}>
        <button
          type="button"
          className={styles.colorsEditorCancel}
          onClick={onClose}
          disabled={saving}
        >
          Скасувати
        </button>
        <button
          type="button"
          className={styles.colorsEditorSave}
          onClick={save}
          disabled={saving}
        >
          {!saving && <CheckIcon className={styles.colorsEditorSaveIcon} aria-hidden="true" />}
          {saving ? "Зберігаю…" : "Зберегти"}
        </button>
      </div>
    </section>
  );
}
