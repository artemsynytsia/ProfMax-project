import styles from "./ColorVariantsField.module.css";
import AddIcon from "../../assets/icons/add.svg?react";
import CancelIcon from "../../assets/icons/cancel.svg?react";
import NoImageIcon from "../../assets/icons/noimage.svg?react";
import { newVariant, releaseVariant, type VariantDraft } from "./colorVariants";

// ============================================================
//  ColorVariantsField — кольори товару двома фото
//
//  Кожен колір — ОДИН РЯДОК із двома підписаними полями:
//    «Фото товару» — як виглядає виріб у цьому кольорі (велике фото);
//    «Фото кольору» — квадратик фактури для перемикача.
//  Під рядками — «Додати колір».
//
//  Доти було одне велике фото й ряд квадратиків, де вибір кольору,
//  заміна фактури й заміна фото ховалися за повторними кліками. На проді
//  менеджер двічі залив нові фото в ПЕРШИЙ колір, думаючи, що додає
//  другий (22.09.2026). Рядок, у якому видно обидва фото й підписи,
//  такої плутанини не дає.
//
//  Кожне поле — <label> із власним <input type="file">: вибір фото
//  відкривається прямим дотиком, без програмного .click(), який Safari
//  на iPhone подекуди ігнорує.
// ============================================================

interface Props {
  value: VariantDraft[];
  onChange: (next: VariantDraft[]) => void;
  /** Перший колір успадковує цей знімок товару (див. ColorsEditor). */
  inherit?: Pick<VariantDraft, "photoPath" | "photoPreview">;
}

const ACCEPT = "image/jpeg,image/png,image/webp";

export default function ColorVariantsField({ value, onChange, inherit }: Props) {
  const patch = (id: number, p: Partial<VariantDraft>) =>
    onChange(value.map((v) => (v.id === id ? { ...v, ...p } : v)));

  const setPhoto = (v: VariantDraft, file: File | null) => {
    if (!file) return;
    if (v.photo && v.photoPreview) URL.revokeObjectURL(v.photoPreview);
    patch(v.id, { photo: file, photoPreview: URL.createObjectURL(file) });
  };

  const setSwatch = (v: VariantDraft, file: File | null) => {
    if (!file) return;
    if (v.swatch && v.swatchPreview) URL.revokeObjectURL(v.swatchPreview);
    patch(v.id, { swatch: file, swatchPreview: URL.createObjectURL(file) });
  };

  const add = () =>
    // Перший колір забирає вже наявне фото товару: воно лежить на
    // сервері, і завантажувати його вдруге немає сенсу.
    onChange([...value, newVariant(value.length === 0 && inherit ? inherit : {})]);

  const remove = (v: VariantDraft) => {
    releaseVariant(v);
    onChange(value.filter((x) => x.id !== v.id));
  };

  return (
    <div className={styles.root}>
      {value.map((v, i) => (
        <div key={v.id} className={styles.row}>
          <span className={styles.rowTitle}>{v.name || `Колір ${i + 1}`}</span>

          <div className={styles.tiles}>
            <label className={styles.tile}>
              <span className={`${styles.frame} ${styles.framePhoto}`}>
                {v.photoPreview ? (
                  <img src={v.photoPreview} alt="" className={styles.photoImg} />
                ) : (
                  <NoImageIcon className={styles.emptyIcon} aria-hidden="true" />
                )}
              </span>
              <span className={styles.caption}>Фото товару</span>
              <input
                type="file"
                accept={ACCEPT}
                className={styles.file}
                aria-label={`Фото товару, колір ${i + 1}`}
                onChange={(e) => {
                  setPhoto(v, e.target.files?.[0] ?? null);
                  e.target.value = "";
                }}
              />
            </label>

            <label className={styles.tile}>
              <span className={`${styles.frame} ${styles.frameSwatch}`}>
                {v.swatchPreview ? (
                  <img src={v.swatchPreview} alt="" className={styles.swatchImg} />
                ) : (
                  <NoImageIcon className={styles.emptyIcon} aria-hidden="true" />
                )}
              </span>
              <span className={styles.caption}>Фото кольору</span>
              <input
                type="file"
                accept={ACCEPT}
                className={styles.file}
                aria-label={`Фото кольору, колір ${i + 1}`}
                onChange={(e) => {
                  setSwatch(v, e.target.files?.[0] ?? null);
                  e.target.value = "";
                }}
              />
            </label>

            <button
              type="button"
              className={styles.remove}
              onClick={() => remove(v)}
              aria-label={`Прибрати колір ${i + 1}`}
            >
              <CancelIcon aria-hidden="true" />
            </button>
          </div>
        </div>
      ))}

      <button type="button" className={styles.add} onClick={add}>
        <AddIcon className={styles.addIcon} aria-hidden="true" />
        Додати колір
      </button>
    </div>
  );
}
