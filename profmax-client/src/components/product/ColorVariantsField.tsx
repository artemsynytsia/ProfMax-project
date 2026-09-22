import { useRef, useState } from "react";
import styles from "./ColorVariantsField.module.css";
import AddIcon from "../../assets/icons/add.svg?react";
import CancelIcon from "../../assets/icons/cancel.svg?react";
import NoImageIcon from "../../assets/icons/noimage.svg?react";
import { newVariant, releaseVariant, type VariantDraft } from "./colorVariants";

// ============================================================
//  ColorVariantsField — кольори товару двома фото
//
//  Колір тепер задається не відтінком і назвою, а двома знімками:
//    • квадратик фактури (swatch) — те, що покупець бачить у перемикачі;
//    • фото товару в цьому кольорі — велике, над квадратиками.
//  Підбирати #hex і вписувати «Горіх антик» менеджерам виходило довго,
//  а фото фактури показує колір точніше за будь-який кружечок.
//
//  Вигляд повторює те, що потім побачить покупець: велике фото товару
//  окремою позицією, під ним квадратики кольорів. Клік по квадратику —
//  вибрати колір (велике фото стає його), повторний клік — замінити фото
//  фактури. Клік по великому фото — замінити знімок товару цього кольору.
//
//  Поле кероване: список живе в батька (редактор кольорів наявного
//  товару чи форма нового), тут — лише показ і правки.
// ============================================================

interface Props {
  value: VariantDraft[];
  onChange: (next: VariantDraft[]) => void;
  /** Що показати у великому полі, поки кольорів ще немає. */
  fallbackPhoto?: string | null;
  /** Перший колір успадковує цей знімок товару (див. ColorsEditor). */
  inherit?: Pick<VariantDraft, "photoPath" | "photoPreview">;
}

const ACCEPT = "image/jpeg,image/png,image/webp";

export default function ColorVariantsField({ value, onChange, fallbackPhoto, inherit }: Props) {
  const [selectedId, setSelectedId] = useState<number | null>(value[0]?.id ?? null);
  const selected = value.find((v) => v.id === selectedId) ?? value[0] ?? null;

  const photoInput = useRef<HTMLInputElement>(null);
  const swatchInput = useRef<HTMLInputElement>(null);
  // Для якого кольору відкрито вибір фактури: для щойно доданого його ще
  // немає в value на момент кліку.
  const swatchTarget = useRef<number | null>(null);

  const patch = (id: number, p: Partial<VariantDraft>) =>
    onChange(value.map((v) => (v.id === id ? { ...v, ...p } : v)));

  const pickSwatch = (id: number) => {
    swatchTarget.current = id;
    swatchInput.current?.click();
  };

  const add = () => {
    // Перший колір забирає вже наявне фото товару: воно лежить на
    // сервері, і завантажувати його вдруге немає сенсу.
    const v = newVariant(value.length === 0 && inherit ? inherit : {});
    onChange([...value, v]);
    setSelectedId(v.id);
    pickSwatch(v.id);
  };

  const remove = (id: number) => {
    const gone = value.find((v) => v.id === id);
    if (gone) releaseVariant(gone);
    const rest = value.filter((v) => v.id !== id);
    onChange(rest);
    setSelectedId(rest[0]?.id ?? null);
  };

  const onSwatchFile = (file: File | null) => {
    const id = swatchTarget.current;
    swatchTarget.current = null;
    if (!file || id === null) return;
    // Колір могли додати щойно — він уже є в value, бо onChange батька
    // встиг перемалювати поле, поки людина обирала файл.
    const target = value.find((v) => v.id === id);
    if (!target) return;
    if (target.swatch && target.swatchPreview) URL.revokeObjectURL(target.swatchPreview);
    patch(id, { swatch: file, swatchPreview: URL.createObjectURL(file) });
  };

  const onPhotoFile = (file: File | null) => {
    if (!file) return;
    if (!selected) {
      // Кольорів ще немає — знімок товару відкриває перший колір.
      const v = newVariant({ photo: file, photoPreview: URL.createObjectURL(file) });
      onChange([...value, v]);
      setSelectedId(v.id);
      return;
    }
    if (selected.photo && selected.photoPreview) URL.revokeObjectURL(selected.photoPreview);
    patch(selected.id, { photo: file, photoPreview: URL.createObjectURL(file) });
  };

  const bigPhoto = selected ? selected.photoPreview : fallbackPhoto ?? null;

  return (
    <div className={styles.root}>
      {/* ── Велике фото товару для вибраного кольору ── */}
      <button
        type="button"
        className={styles.big}
        onClick={() => photoInput.current?.click()}
        aria-label={selected ? "Фото товару в цьому кольорі" : "Фото товару"}
      >
        {bigPhoto ? (
          <img src={bigPhoto} alt="" className={styles.bigImg} />
        ) : (
          <span className={styles.bigEmpty}>
            <NoImageIcon className={styles.bigIcon} aria-hidden="true" />
            Фото товару
          </span>
        )}
        <span className={styles.bigHint}>{bigPhoto ? "Замінити фото" : "Обрати фото"}</span>
      </button>

      {/* ── Квадратики кольорів ── */}
      <div className={styles.swatches} role="list" aria-label="Кольори">
        {value.map((v, i) => {
          const isSel = selected?.id === v.id;
          const thumb = v.swatchPreview ?? v.photoPreview;
          return (
            <div key={v.id} role="listitem" className={styles.swatchCell}>
              <button
                type="button"
                className={`${styles.swatch} ${isSel ? styles.swatchSelected : ""} ${
                  v.swatchPreview ? "" : styles.swatchNoTexture
                }`}
                onClick={() => (isSel ? pickSwatch(v.id) : setSelectedId(v.id))}
                aria-pressed={isSel}
                aria-label={
                  isSel
                    ? `Колір ${v.name || i + 1}: замінити фото фактури`
                    : `Колір ${v.name || i + 1}`
                }
              >
                {thumb ? (
                  <img src={thumb} alt="" className={styles.swatchImg} />
                ) : (
                  <NoImageIcon className={styles.swatchIcon} aria-hidden="true" />
                )}
              </button>
              {isSel && (
                <button
                  type="button"
                  className={styles.remove}
                  onClick={() => remove(v.id)}
                  aria-label="Прибрати цей колір"
                >
                  <CancelIcon aria-hidden="true" />
                </button>
              )}
            </div>
          );
        })}

        <button type="button" className={styles.add} onClick={add} aria-label="Додати колір">
          <AddIcon className={styles.addIcon} aria-hidden="true" />
        </button>
      </div>

      {selected ? (
        <div className={styles.selectedRow}>
          <input
            className={styles.name}
            value={selected.name}
            onChange={(e) => patch(selected.id, { name: e.target.value })}
            placeholder="Назва кольору — необов'язково"
            aria-label="Назва кольору"
          />
          <button type="button" className={styles.textBtn} onClick={() => pickSwatch(selected.id)}>
            {selected.swatchPreview ? "Замінити фактуру" : "Додати фактуру"}
          </button>
        </div>
      ) : (
        <p className={styles.hint}>
          Натисніть «+», щоб додати колір: квадратик — фото фактури, велике — фото товару в цьому
          кольорі.
        </p>
      )}

      <input
        ref={photoInput}
        type="file"
        accept={ACCEPT}
        className={styles.file}
        onChange={(e) => {
          onPhotoFile(e.target.files?.[0] ?? null);
          e.target.value = "";
        }}
      />
      <input
        ref={swatchInput}
        type="file"
        accept={ACCEPT}
        className={styles.file}
        onChange={(e) => {
          onSwatchFile(e.target.files?.[0] ?? null);
          e.target.value = "";
        }}
      />
    </div>
  );
}
