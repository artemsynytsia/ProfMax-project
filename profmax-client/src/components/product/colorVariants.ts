// Чернетка кольору для ColorVariantsField — окремим файлом, бо компонентний
// файл має експортувати лише компоненти (інакше ламається швидке оновлення).

export interface VariantDraft {
  id: number;
  /** Необов'язкова: у перемикачі її не видно, лише для читалки й замовлень. */
  name: string;
  /** Фото товару в цьому кольорі: новий файл або вже збережений шлях. */
  photo: File | null;
  photoPath: string | null;
  photoPreview: string | null;
  /** Фото фактури для квадратика. */
  swatch: File | null;
  swatchPath: string | null;
  swatchPreview: string | null;
}

/** Порожній колір: без назви й без жодного фото — його просто не шлемо. */
export const isEmptyVariant = (v: VariantDraft) =>
  !v.name.trim() && !v.photo && !v.photoPath && !v.swatch && !v.swatchPath;

let nextId = 1000;

export function newVariant(base: Partial<VariantDraft> = {}): VariantDraft {
  return {
    id: nextId++,
    name: "",
    photo: null,
    photoPath: null,
    photoPreview: null,
    swatch: null,
    swatchPath: null,
    swatchPreview: null,
    ...base,
  };
}

/** Звільнити blob-адреси варіанта — лише ті, що створили ми самі. */
export function releaseVariant(v: VariantDraft) {
  if (v.photo && v.photoPreview) URL.revokeObjectURL(v.photoPreview);
  if (v.swatch && v.swatchPreview) URL.revokeObjectURL(v.swatchPreview);
}
