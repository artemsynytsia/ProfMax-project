import { useRef, useState } from "react";
import { useScrollLock } from "../../hooks/useScrollLock";
import styles from "./ProductEditModal.module.css";
import { editProduct, editProductPhoto, removeProductPhoto } from "../../lib/catalog.api";
import type { ProductGroupKey } from "../../lib/catalog.api";
import { CATALOG_COPY } from "../pages/customer/catalog/Catalog.copy";
import { useLanguage } from "../../context/LanguageContext";
import { ApiError } from "../../lib/api";
import type { EditField } from "../../type/product";
import InlineField from "./InlineField";
import PhotoField from "./PhotoField";

// ============================================================
//  ProductEditModal — правка одного поля товару
//
//  Вікно править РІВНО ОДНЕ поле за раз, а не форму з чотирьох. Причина
//  не в простоті: правка йде на всю групу згортання, і форма з чотирьох
//  полів означала б чотири різні запити з одного «Зберегти», з яких
//  частина могла б не пройти. «Оновлено 19 позицій» після половинчастого
//  успіху було б неправдою.
//
//  Саме поле (InlineField / PhotoField) тепер те саме, що й на телефоні:
//  вікно лишається лише оболонкою навколо нього — заголовок, підпис
//  групи й підказка про ціну. Свого «Зберегти» вікно більше НЕ малює:
//  InlineField тримає чернетку в собі й віддає готове значення тільки
//  по Enter або власній галочці, тож окрема кнопка під полем не мала б
//  доступу до щойно набраного тексту й або нічого не робила б, або
//  дублювала б чужу дію під іншим кольором. Кнопка «Скасувати» так само
//  зайва: те саме робить хрестик у полі, Escape і клік по підкладці.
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

  // Сторінка під вікном не їде: гортається лише саме вікно.
  useScrollLock(true);

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Жест починається НЕ на підкладці, коли на телефоні довгим тапом по
  // картці піднімають системне меню «Копіювати» (гальмо для нього —
  // .editable у ProductCard.module.css), а закривають те меню дотиком
  // будь-де, і цей дотик долітає сюди як звичайний click по .overlay.
  // pointerDownOnOverlay запам'ятовує, ЧИ жест і почався тут-таки: клік
  // закриває вікно лише тоді, коли onClick нижче бачить event.target
  // рівно .overlay (а не .sheet усередині), А pointerdown до цього
  // застав ту саму умову — обидва кінці жесту мають лежати на підкладці.
  const pointerDownOnOverlay = useRef(false);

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

  const finish = (updated: number) => {
    onSaved(updated);
    onClose();
  };

  const saveText = async (next: string) => {
    // Ця гілка ніколи не викликається для фото (нижче для нього окремий
    // обробник) — рання відсіч тут лише звужує тип field.kind до
    // 'name' | 'price' | 'extra', щоб editProduct прийняв його без каста.
    if (field.kind === "photo") return;

    setBusy(true);
    setError(null);
    try {
      const res =
        field.kind === "extra"
          ? await editProduct(group, "extra", next, field.key)
          : await editProduct(group, field.kind, field.kind === "price" ? Number(next) : next);
      finish(res.updated);
    } catch (err) {
      // Текст помилки пише сервер і він уже людський («Ціна не може бути
      // більшою за …»). Підміняти його загальним «щось пішло не так»
      // означало б викинути єдину підказку, яка тут щось пояснює.
      setError(err instanceof ApiError ? err.message : "Не вдалося зберегти");
      setBusy(false);
    }
  };

  const savePhoto = async (file: File) => {
    setBusy(true);
    setError(null);
    try {
      const res = await editProductPhoto(group, file);
      finish(res.updated);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Не вдалося зберегти");
      setBusy(false);
    }
  };

  const removePhoto = async () => {
    setBusy(true);
    setError(null);
    try {
      const res = await removeProductPhoto(group);
      finish(res.updated);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Не вдалося зберегти");
      setBusy(false);
    }
  };

  return (
    <div
      className={styles.overlay}
      onPointerDown={(event) => {
        pointerDownOnOverlay.current = event.target === event.currentTarget;
      }}
      onClick={(event) => {
        if (pointerDownOnOverlay.current && event.target === event.currentTarget) onClose();
      }}
      role="presentation"
    >
      <div className={styles.sheet} onClick={(e) => e.stopPropagation()}>
        <h2 className={styles.title}>{copy.editTitle}</h2>
        <p className={styles.subject}>{group.name}</p>

        <p className={styles.label}>{label}</p>

        {field.kind === "photo" ? (
          <PhotoField
            // group.imageUrl — це сирий шлях ДО правки (та сама половина
            // ключа групи, що йде в запит), а не current: current для
            // фото завжди порожній рядок (currentValue у CatalogPage не
            // знає про шлях фото), тоді як group його вже містить.
            hasPhoto={Boolean(group.imageUrl)}
            busy={busy}
            error={error}
            onSave={savePhoto}
            onRemove={removePhoto}
            onCancel={onClose}
          />
        ) : (
          <InlineField
            value={current}
            kind={field.kind === "price" ? "price" : "text"}
            busy={busy}
            error={error}
            onSave={saveText}
            onCancel={onClose}
            label={label}
          />
        )}

        {field.kind === "price" && <p className={styles.hint}>{copy.editPricePerGroup}</p>}
      </div>
    </div>
  );
}
