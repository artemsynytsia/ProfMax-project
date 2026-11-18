import { useState } from "react";
// Кнопки й рамку беремо з ProductCard.module.css навмисно, а не копією:
// редактор стоїть то в аркуші картки, то на сторінці характеристик, і
// вигляд у нього має бути ОДИН.
import styles from "./ProductCard.module.css";
import CheckIcon from "../../assets/icons/check.svg?react";
import ColorVariantsField from "./ColorVariantsField";
import { isEmptyVariant, newVariant, releaseVariant, type VariantDraft } from "./colorVariants";
import type { Product, ProductColor } from "../../type/product";
import type { ColorEdit } from "../../lib/catalog.api";

// ============================================================
//  ColorsEditor — правка кольорів наявного товару
//
//  Колір — це два фото: квадратик фактури й знімок товару в цьому
//  кольорі (див. ColorVariantsField). Назва необов'язкова, ручного
//  вибору відтінку більше немає.
//
//  Всередині — ЧЕРНЕТКА: поки менеджер чіпляє фото, товар позаду
//  лишається таким, як був, інакше «Скасувати» не мало б чого повертати.
// ============================================================

interface Props {
  product: Product;
  colors: ProductColor[];
  onSave: (product: Product, colors: ColorEdit[]) => Promise<void>;
  onClose: () => void;
}

const fromSaved = (colors: ProductColor[]): VariantDraft[] =>
  colors.map((c) =>
    newVariant({
      name: c.name,
      photoPath: c.path,
      photoPreview: c.imageUrl,
      swatchPath: c.swatchPath,
      swatchPreview: c.swatchUrl,
    }),
  );

export default function ColorsEditor({ product, colors, onSave, onClose }: Props) {
  // Кольорів ще немає — одразу перший рядок із наявним фото товару:
  // менеджер бачить обидва поля й не шукає, куди їх додавати.
  const [draft, setDraft] = useState<VariantDraft[]>(() =>
    colors.length
      ? fromSaved(colors)
      : [newVariant({ photoPath: product.imagePath || null, photoPreview: product.imageUrl || null })],
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const close = () => {
    draft.forEach(releaseVariant);
    onClose();
  };

  const save = async () => {
    if (saving) return;

    // Справді порожній колір (ні назви, ні фото) — людина додала й
    // передумала, його просто не шлемо. Але якщо кольори в чернетці Є,
    // а всі вони порожні, це незаповнена форма, а не «прибрати кольори»:
    // стерти наявні можна лише хрестиком. Доти порожня форма мовчки
    // затирала кольори товару (прод, 22.09.2026).
    const kept = draft.filter((v) => !isEmptyVariant(v));
    if (!kept.length && draft.length > 0) {
      setError("Додайте фото товару й фото кольору хоча б для одного кольору");
      return;
    }

    setSaving(true);
    setError(null);
    try {
      await onSave(
        product,
        kept.map((v) => ({
          name: v.name.trim(),
          hex: null,
          // Новий файл заміщає старий шлях — так само вирішує сервер.
          path: v.photo ? null : v.photoPath,
          photo: v.photo,
          swatchPath: v.swatch ? null : v.swatchPath,
          swatch: v.swatch,
        })),
      );
      close();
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
      <ColorVariantsField
        value={draft}
        onChange={setDraft}
        inherit={{ photoPath: product.imagePath || null, photoPreview: product.imageUrl || null }}
      />

      {error && (
        <p className={styles.colorsEditorError} role="alert">{error}</p>
      )}

      <div className={styles.colorsEditorActions}>
        <button type="button" className={styles.colorsEditorCancel} onClick={close} disabled={saving}>
          Скасувати
        </button>
        <button type="button" className={styles.colorsEditorSave} onClick={save} disabled={saving}>
          {!saving && <CheckIcon className={styles.colorsEditorSaveIcon} aria-hidden="true" />}
          {saving ? "Зберігаю…" : "Зберегти"}
        </button>
      </div>
    </section>
  );
}
