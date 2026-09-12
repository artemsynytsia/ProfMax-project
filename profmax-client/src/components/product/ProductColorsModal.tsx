import { useEffect, useRef, useState } from "react";
import styles from "./ProductCreateModal.module.css";
import { editProductColors } from "../../lib/catalog.api";
import { ApiError } from "../../lib/api";
import ImageIcon from "../../assets/icons/noimage.svg?react";
import CloseIcon from "../../assets/icons/cancel.svg?react";
import AddIcon from "../../assets/icons/add.svg?react";
import CheckIcon from "../../assets/icons/check.svg?react";
import { useSheetSwipe } from "../../hooks/useSheetSwipe";
import { useIsMobile } from "../../hooks/useIsMobile";
import { useDismissAnimation } from "../../hooks/useDismissAnimation";
import type { Product } from "../../type/product";

// ============================================================
//  ProductColorsModal — кольори товару, який уже є в каталозі
//
//  Досі кольори можна було задати лише при створенні товару руками. А
//  руками заводять одиниці: майже весь каталог приходить з прайсів, і
//  всі ті товари лишалися без кольорів назавжди — додати їх не було де.
//
//  Стилі беремо з ProductCreateModal.module.css навмисно, а не копіюємо
//  собі: це те саме вікно з тими самими рядками кольорів, і дві копії
//  стилів розійшлися б із першою ж правкою — як уже було з шапками
//  менеджера й клієнта.
//
//  Фото, які вже є, НЕ перезавантажуються: кожен рядок пам'ятає свій
//  шлях і повертає його серверу як є. Інакше менеджер, який прийшов
//  перейменувати один колір, мусив би заново вибрати десяток знімків.
// ============================================================

interface ColorRow {
  id: number;
  name: string;
  hex: string;
  /** Шлях уже збереженого фото — або null, якщо його не було. */
  path: string | null;
  /** Новий файл; поки він є, показуємо саме його. */
  photo: File | null;
  /** Готова адреса вже збереженого знімка — повертаємось до неї,
   *  якщо новий файл прибрали. */
  savedPreview: string | null;
  /** Що показувати в кружечку просто зараз. */
  preview: string | null;
}

let nextRowId = 1;

interface Props {
  product: Product;
  onClose: () => void;
  /** Скільки рядків зачепила правка — для повідомлення на сторінці. */
  onSaved: (updated: number) => void;
}

export default function ProductColorsModal({ product, onClose, onSaved }: Props) {
  const [rows, setRows] = useState<ColorRow[]>(() =>
    (product.colors ?? []).map((c) => ({
      id: nextRowId++,
      name: c.name,
      // Кольору без зразка даємо світло-сірий: чорний кружечок читався б
      // як уже зроблений вибір.
      hex: c.hex ?? "#cccccc",
      path: c.path,
      photo: null,
      savedPreview: c.imageUrl,
      preview: c.imageUrl,
    })),
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isPhone = useIsMobile();
  const { closing, requestClose } = useDismissAnimation(onClose);
  const swipe = useSheetSwipe({ onClose, enabled: isPhone && !saving });
  const firstFieldRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") requestClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [requestClose]);

  const addRow = () =>
    setRows((prev) => [
      ...prev,
      {
        id: nextRowId++,
        name: "",
        hex: "#cccccc",
        path: null,
        photo: null,
        savedPreview: null,
        preview: null,
      },
    ]);

  const change = (id: number, patch: Partial<ColorRow>) =>
    setRows((prev) => prev.map((r) => (r.id === id ? { ...r, ...patch } : r)));

  /**
   * Нове фото рядка.
   *
   * Адресу попереднього перегляду звільняємо тут же, а не ефектом:
   * ефект на кожен із двадцяти рядків означав би двадцять підписок
   * заради однієї заміни файлу. Звільняємо ЛИШЕ свою blob-адресу —
   * шлях із сервера чіпати не можна, він не наш.
   */
  const setPhoto = (id: number, file: File | null) =>
    setRows((prev) =>
      prev.map((r) => {
        if (r.id !== id) return r;
        if (r.photo && r.preview) URL.revokeObjectURL(r.preview);
        return {
          ...r,
          photo: file,
          // Прибрали новий файл — повертаємось до збереженого знімка.
          preview: file ? URL.createObjectURL(file) : r.savedPreview,
        };
      }),
    );

  const removeRow = (id: number) =>
    setRows((prev) =>
      prev.filter((r) => {
        if (r.id === id && r.photo && r.preview) URL.revokeObjectURL(r.preview);
        return r.id !== id;
      }),
    );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    setError(null);
    setSaving(true);
    try {
      const result = await editProductColors(
        // Адреса групи — значення ДО правки, як і в решті правок картки.
        { name: product.name, imageUrl: product.imagePath },
        // Порожні рядки не шлемо: людина додала колір і передумала.
        rows
          .filter((r) => r.name.trim())
          .map((r) => ({
            name: r.name.trim(),
            hex: r.hex,
            // Новий файл заміщає старий шлях; сервер вирішує так само.
            path: r.photo ? null : r.path,
            photo: r.photo,
          })),
      );
      onSaved(result.updated);
      onClose();
    } catch (err) {
      // Текст від сервера: правила (скільки кольорів, які зразки, чиї
      // фото) живуть саме там, і друга їх копія тут розійшлася б.
      setError(err instanceof ApiError ? err.message : "Не вдалося зберегти кольори");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className={`${styles.overlay} ${closing ? styles.closing : ""}`}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) requestClose();
      }}
    >
      <form
        className={`${styles.panel} ${closing ? styles.closing : ""}`}
        onSubmit={handleSubmit}
        {...swipe.sheetProps}
      >
        <div className={styles.sheetGrab} {...swipe.handleProps} aria-hidden="true" />

        <header className={styles.head}>
          <h2 className={styles.title}>Кольори товару</h2>
          <button type="button" className={styles.close} onClick={requestClose} aria-label="Закрити">
            <CloseIcon className={styles.closeIcon} aria-hidden="true" />
          </button>
        </header>

        <div className={styles.body}>
          <div className={styles.specs}>
            <span className={styles.specsTitle}>{product.name}</span>

            {rows.map((r, i) => (
              <div key={r.id} className={styles.colorRow}>
                {/* Кружечок і є полем вибору: окрема кнопка поруч зі
                    зразком дублювала б саму себе. */}
                <label className={styles.swatch} style={{ background: r.hex }}>
                  <input
                    type="color"
                    className={styles.swatchInput}
                    value={r.hex}
                    onChange={(e) => change(r.id, { hex: e.target.value })}
                    aria-label="Зразок кольору"
                  />
                </label>

                <input
                  ref={i === 0 ? firstFieldRef : undefined}
                  className={styles.input}
                  value={r.name}
                  onChange={(e) => change(r.id, { name: e.target.value })}
                  placeholder="Назва кольору"
                  aria-label="Назва кольору"
                />

                <label className={styles.colorPhoto}>
                  {r.preview ? (
                    <img src={r.preview} alt="" className={styles.colorPhotoImg} />
                  ) : (
                    <ImageIcon className={styles.colorPhotoIcon} aria-hidden="true" />
                  )}
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    className={styles.file}
                    onChange={(e) => setPhoto(r.id, e.target.files?.[0] ?? null)}
                  />
                </label>

                <button
                  type="button"
                  className={styles.specRemove}
                  onClick={() => removeRow(r.id)}
                  aria-label="Прибрати колір"
                >
                  <CloseIcon className={styles.specRemoveIcon} aria-hidden="true" />
                </button>
              </div>
            ))}

            <button type="button" className={styles.specAdd} onClick={addRow}>
              <AddIcon className={styles.specAddIcon} aria-hidden="true" />
              Додати колір
            </button>
          </div>
        </div>

        {error && <p className={styles.error} role="alert">{error}</p>}

        <footer className={styles.foot}>
          <button type="button" className={styles.cancel} onClick={requestClose}>
            Скасувати
          </button>
          <button type="submit" className={styles.save} disabled={saving}>
            {!saving && <CheckIcon className={styles.saveIcon} aria-hidden="true" />}
            {saving ? "Зберігаю…" : "Зберегти"}
          </button>
        </footer>
      </form>
    </div>
  );
}
