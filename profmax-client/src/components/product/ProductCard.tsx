// components/ProductCard/ProductCard.tsx
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { useLanguage, useTranslated } from "../../context/LanguageContext";
import { CATALOG_COPY } from "../pages/customer/catalog/Catalog.copy";
import styles from "./ProductCard.module.css";
import CartIcon from "../../assets/icons/cart.svg?react";
import PeopleAddIcon from "../../assets/icons/peopleaddsomething.svg?react";
import ApprovedIcon from "../../assets/icons/approved.svg?react";
import ChevronIcon from "../../assets/icons/chevron.svg?react";
import NoImageIcon from "../../assets/icons/noimage.svg?react";
import CancelIcon from "../../assets/icons/cancel.svg?react";
import DeleteIcon from "../../assets/icons/delete.svg?react";
import PaletteIcon from "../../assets/icons/color-palette.svg?react";
import CheckIcon from "../../assets/icons/check.svg?react";
import AddIcon from "../../assets/icons/add.svg?react";
import { useSwipeReveal } from "../../hooks/useSwipeReveal";
import { useSheetSwipe } from "../../hooks/useSheetSwipe";
import { useNavigate } from "react-router-dom";
import { useIsMobile } from "../../hooks/useIsMobile";
import { useDismissAnimation } from "../../hooks/useDismissAnimation";
import { useScrollLock } from "../../hooks/useScrollLock";
import EditablePart from "./EditablePart";
import InlineField from "./InlineField";
import PhotoField from "./PhotoField";
import PhotoViewer from "../shared/PhotoViewer";
import InspectorPeek from "../animations/InspectorPeek";
import type { Product, ProductBadge, ProductSpec, EditField } from "../../type/product";
import type { ColorEdit } from "../../lib/catalog.api";

interface Props {
  product: Product;
  onAddToCart: (product: Product) => void;
  /**
   * Підпис кнопки, коли товар у наявності. Менеджер нічого не
   * купує — він докладає позицію в чуже замовлення, і «Купити» в
   * його панелі читалося б як покупка від свого імені.
   */
  addLabel?: string;
  /**
   * Чи блимати «Додано!» одразу по кліку.
   *
   * У покупця товар справді лягає в замовлення тієї ж миті, тож
   * підтвердження чесне. У менеджера — ні: клік лише відкриває вибір
   * заявки, і він ще може закрити вікно, нічого не додавши. «Додано!»
   * там означало б дію, якої не сталося.
   */
  flashAdded?: boolean;
  /**
   * Чи взагалі можна щось замовити з цієї картки.
   *
   * false у майстра: він не замовляє нічого й ніколи, тож кнопки в
   * нього немає зовсім. Вимкнена кнопка була б гіршою — вона обіцяє
   * дію, яка колись стане доступною.
   */
  canOrder?: boolean;
  /**
   * Відкрити правку поля. Передається ТІЛЬКИ менеджеру — саме за
   * наявністю цього пропа картка вирішує, чи малювати олівці взагалі.
   * У клієнтському каталозі вона лишається такою самою, як була.
   */
  onSaveField?: (product: Product, field: EditField, value: string) => Promise<void>;
  /** Зберегти нове фото або зняти наявне (null). Теж лише менеджеру. */
  onSavePhoto?: (product: Product, file: File | null) => Promise<void>;
  /**
   * Видалити товар. Передається ТІЛЬКИ менеджеру — як і onEdit, саме за
   * наявністю пропа картка вмикає свайп і праву кнопку. У клієнта й
   * майстра картка лишається рівно такою, як була.
   */
  onDelete?: (product: Product) => void;
  /**
   * Зберегти кольори товару. Передається лише менеджеру.
   *
   * Правка живе В ЦЬОМУ Ж вікні характеристик, а не в окремому: друге
   * вікно поверх першого показувало ту саму інформацію двічі й забирало
   * з-перед очей те, що саме правлять. Сам запит робить сторінка — вона
   * ж і оновлює список після нього.
   */
  onSaveColors?: (product: Product, colors: ColorEdit[]) => Promise<void>;
}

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

const BADGE_LABELS: Record<ProductBadge, string> = {
  hit: "Хіт",
  new: "Новинка",
  sale: "Акція",
};

/** «2 варіанти», але «5 варіантів» і «21 варіант». */
function variantsLabel(count: number): string {
  const tens = count % 100;
  const ones = count % 10;
  if (tens >= 11 && tens <= 14) return `${count} варіантів`;
  if (ones === 1) return `${count} варіант`;
  if (ones >= 2 && ones <= 4) return `${count} варіанти`;
  return `${count} варіантів`;
}

export default function ProductCard({
  product,
  onAddToCart,
  addLabel,
  flashAdded = true,
  canOrder = true,
  onSaveField,
  onSavePhoto,
  onDelete,
  onSaveColors,
}: Props) {
  const { language } = useLanguage();
  const copy = CATALOG_COPY[language];

  const navigate = useNavigate();
  const [specsOpen, setSpecsOpen] = useState(false);

  /**
   * Який колір зараз обраний.
   *
   * Індексом, а не назвою: назви можуть повторюватися між товарами, а
   * всередині одного вони вже перевірені на унікальність сервером.
   *
   * Нуль за замовчуванням — перший колір вважається активним одразу.
   * Порожня картка з кружечками, жоден з яких не вибраний, змушувала б
   * людину зробити зайвий клік, щоб побачити те, що й так мало бути
   * видно.
   */
  const [activeColor, setActiveColor] = useState(0);

  const colors = product.colors ?? [];

  /**
   * Фото самої картки — НЕ залежить від вибраного кольору.
   *
   * Доти воно мінялося разом із кольором, і картка в каталозі
   * перемальовувалась, поки людина гортала кольори у вікні
   * характеристик: у списку товар щоразу виглядав іншим, хоча це
   * той самий товар. Обличчя товару має бути одне й те саме, за яким
   * його впізнають у списку.
   *
   * Перший колір, а не якийсь обраний: порядок задає менеджер, тож
   * перший у списку — це і є той, який він поставив головним. Кольорів
   * немає зовсім (товар із прайсу) — лишається фото з імпорту.
   */
  const cardImage = colors[0]?.imageUrl ?? product.imageUrl;

  // А ось у вікні характеристик фото ЙДЕ за кольором: саме там кольори
  // й перемикають, і побачити вибраний — увесь сенс дії. Якщо в кольору
  // свого фото немає, лишається загальне: краще показати модель, ніж
  // порожнє місце.
  const shownImage = colors[activeColor]?.imageUrl ?? product.imageUrl;

  // ── Видалення ──
  //
  // Жест є лише в менеджера: onDelete передають тільки йому.
  const swipe = useSwipeReveal({ enabled: !!onDelete });

  // Аркуш характеристик закривається протягуванням за пігулку — тим
  // самим хуком, що й решта нижніх аркушів застосунку. На комп'ютері
  // це вікно по центру, тягнути його нікуди, тому жест вимкнено.
  const isPhone = useIsMobile();
  const specsSwipe = useSheetSwipe({ onClose: () => setSpecsOpen(false), enabled: isPhone });

  // Закриття вікна характеристик теж із рухом: тап повз аркуш відправляє
  // його вниз, а не гасить миттєво. Протягування пальцем закриває
  // напряму — аркуш уже й так їде за пальцем.
  const specsDismiss = useDismissAnimation(() => setSpecsOpen(false));

  /**
   * Чернетка кольорів; null — правки зараз немає.
   *
   * Саме чернетка, а не правка «по місцю»: поки менеджер набирає назви й
   * чіпляє фото, картка позаду має лишатися такою, як була, — інакше
   * «Скасувати» не мало б чого повертати.
   */
  const [colorDraft, setColorDraft] = useState<ColorDraft[] | null>(null);
  const [colorSaving, setColorSaving] = useState(false);
  const [colorError, setColorError] = useState<string | null>(null);

  /**
   * Знімок, який у товару вже є.
   *
   * Товар із прайсу приходить з одним спільним фото й без кольорів.
   * Коли менеджер додає перший колір, це фото має дістатися саме йому:
   * інакше довелося б шукати той самий файл на диску й завантажувати
   * його вдруге — а він уже лежить на сервері. Тому новий рядок
   * створюється з ним, і лишається тільки написати назву кольору.
   */
  const inheritedPhoto = () => ({
    path: product.imagePath || null,
    photo: null as File | null,
    savedPreview: product.imageUrl || null,
    preview: product.imageUrl || null,
  });

  const startColorEdit = () => {
    setColorError(null);
    // Кольорів ще немає, але фото є — починаємо з рядка під нього.
    if (!colors.length) {
      setColorDraft([{ id: 1, name: "", hex: "#cccccc", ...inheritedPhoto() }]);
      return;
    }
    setColorDraft(
      colors.map((c, i) => ({
        id: i + 1,
        name: c.name,
        // Зразок без кольору беремо світло-сірим: чорний кружечок
        // читався б як уже зроблений вибір.
        hex: c.hex ?? "#cccccc",
        path: c.path,
        photo: null,
        savedPreview: c.imageUrl,
        preview: c.imageUrl,
      })),
    );
  };

  const changeDraft = (id: number, patch: Partial<ColorDraft>) =>
    setColorDraft((prev) => prev && prev.map((r) => (r.id === id ? { ...r, ...patch } : r)));

  /**
   * Фото рядка.
   *
   * Свою blob-адресу звільняємо тут же, а не ефектом: рядків буває
   * двадцять, і ефект на кожен — це двадцять підписок заради однієї
   * заміни файлу. Чужий шлях із сервера не чіпаємо: він не наш.
   */
  const setDraftPhoto = (id: number, file: File | null) =>
    setColorDraft(
      (prev) =>
        prev &&
        prev.map((r) => {
          if (r.id !== id) return r;
          if (r.photo && r.preview) URL.revokeObjectURL(r.preview);
          return { ...r, photo: file, preview: file ? URL.createObjectURL(file) : r.savedPreview };
        }),
    );

  const removeDraft = (id: number) =>
    setColorDraft(
      (prev) =>
        prev &&
        prev.filter((r) => {
          if (r.id === id && r.photo && r.preview) URL.revokeObjectURL(r.preview);
          return r.id !== id;
        }),
    );

  const saveColors = async () => {
    if (!onSaveColors || !colorDraft || colorSaving) return;
    setColorSaving(true);
    setColorError(null);
    try {
      await onSaveColors(
        product,
        // Порожні рядки не шлемо: людина додала колір і передумала.
        colorDraft
          .filter((r) => r.name.trim())
          .map((r) => ({
            name: r.name.trim(),
            hex: r.hex,
            // Новий файл заміщає старий шлях — так само вирішує сервер.
            path: r.photo ? null : r.path,
            photo: r.photo,
          })),
      );
      setColorDraft(null);
    } catch (err) {
      // Текст від сервера: правила (скільки кольорів, чиї фото) живуть
      // саме там, і друга їх копія тут розійшлася б із першою.
      setColorError(err instanceof Error ? err.message : "Не вдалося зберегти кольори");
    } finally {
      setColorSaving(false);
    }
  };

  /**
   * Права кнопка на картці — видалення на комп'ютері.
   *
   * На полях картки (назва, ціна, фото, характеристики) права кнопка вже
   * відкриває ПРАВКУ: там стоїть useLongPress, і його обробник робить
   * preventDefault, але подію не зупиняє — вона спливає сюди. Тому
   * перевіряємо defaultPrevented і пропускаємо таку подію. Правий клік по
   * полю, як і раніше, править, а по вільному місцю картки — видаляє.
   * Одна кнопка на два значення без жодного конфлікту.
   *
   * Android на довге утримання пальцем теж шле contextmenu. Такий дотик
   * пропускаємо: на телефоні видалення живе на свайпі, а утримання там
   * уже означає правку — відкривати ще й видалення тим самим жестом
   * означало б лякати людину вікном, якого вона не просила.
   */
  const handleCardContextMenu = (event: React.MouseEvent) => {
    if (!onDelete || event.defaultPrevented) return;
    const pointerType = (event.nativeEvent as PointerEvent).pointerType;
    if (pointerType === "touch" || pointerType === "pen") return;
    event.preventDefault();
    onDelete(product);
  };
  const [added, setAdded] = useState(false);
  /** Фото розгорнуте на весь екран. */
  const [photoOpen, setPhotoOpen] = useState(false);

  // Поки відкрите вікно характеристик або знімок — сторінка під ними не
  // їде. Хук рахує вкладеність сам, тож два відкритих шари один одному
  // блокування не знімають.
  useScrollLock(specsOpen || photoOpen);

  // Той самий набір, що в перегляді робіт на головній і вкладень у
  // чаті: Esc закриває, а сторінка під шаром не прокручується —
  // інакше на телефоні палець гортає каталог замість знімка.
  useEffect(() => {
    if (!photoOpen) return;

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setPhotoOpen(false);
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [photoOpen]);

  /**
   * Яке поле правлять просто зараз; null — жодного.
   *
   * Стан живе В КАРТЦІ, а не на сторінці, бо правка тепер відбувається
   * на місці: замість назви, ціни, фото чи пігулки характеристики стає
   * саме поле вводу. Доти сторінка тримала цей стан для окремого вікна
   * правки — воно відкривалося поверх картки й показувало те саме
   * значення вдруге, ховаючи товар, який правлять.
   */
  const [editing, setEditing] = useState<EditField | null>(null);
  const [editBusy, setEditBusy] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);

  /** Правити можна лише там, де є кому зберігати, тобто в менеджера. */
  const canEdit = !!onSaveField;

  /** Чи саме цю частину зараз правлять. */
  const isEditing = (field: EditField) =>
    editing?.kind === field.kind &&
    (field.kind !== "extra" || (editing as { key: string }).key === field.key);

  const startEdit = (field: EditField) => {
    setEditError(null);
    setEditing(field);
  };

  const cancelEdit = () => {
    setEditing(null);
    setEditError(null);
  };

  const saveField = async (next: string) => {
    if (!onSaveField || !editing) return;
    setEditBusy(true);
    setEditError(null);
    try {
      await onSaveField(product, editing, next);
      setEditing(null);
    } catch (err) {
      // Текст від сервера: правила (межа ціни, довжина назви, заборонені
      // ключі) живуть саме там, і друга їх копія тут розійшлася б.
      setEditError(err instanceof Error ? err.message : "Не вдалося зберегти");
    } finally {
      setEditBusy(false);
    }
  };

  /**
   * Нова характеристика, яку менеджер саме набирає; null — жодної.
   *
   * Досі дописати характеристику можна було тільки в момент створення
   * товару руками. Товар із прайсу лишався з тим набором полів, який
   * дав постачальник, назавжди — а таких у каталозі майже всі.
   *
   * Окремого запиту під це не треба: сервер приймає будь-який ключ
   * extra, і новий ключ він просто дописує. Тобто «додати» і
   * «змінити» — та сама правка, різниця лише в тому, що ключ теж
   * доводиться ввести.
   */
  const [specDraft, setSpecDraft] = useState<{ key: string; value: string } | null>(null);
  const [specBusy, setSpecBusy] = useState(false);
  const [specError, setSpecError] = useState<string | null>(null);

  const saveNewSpec = async () => {
    if (!onSaveField || !specDraft) return;
    const key = specDraft.key.trim();
    const value = specDraft.value.trim();
    // Обидва поля обовʼязкові: порожнє значення сервер розуміє як
    // «прибрати характеристику», тобто додавання нічого б не додало.
    if (!key || !value) {
      setSpecError("Впишіть і назву, і значення");
      return;
    }
    setSpecBusy(true);
    setSpecError(null);
    try {
      await onSaveField(product, { kind: "extra", key }, value);
      setSpecDraft(null);
    } catch (err) {
      // Текст від сервера: заборонені ключі (підкатегорія, кольори)
      // перелічені саме там, і друга їх копія тут розійшлася б.
      setSpecError(err instanceof Error ? err.message : "Не вдалося зберегти");
    } finally {
      setSpecBusy(false);
    }
  };

  /** Фото: файл або null, якщо його знімають. */
  const savePhoto = async (file: File | null) => {
    if (!onSavePhoto) return;
    setEditBusy(true);
    setEditError(null);
    try {
      await onSavePhoto(product, file);
      setEditing(null);
    } catch (err) {
      setEditError(err instanceof Error ? err.message : "Не вдалося зберегти фото");
    } finally {
      setEditBusy(false);
    }
  };

  // Дані товару приходять з БД українською, тому це саме той контент, для
  // якого потрібен Translate API — статичні надписи кнопок беруться зі
  // словників. Поки переклад їде, показуємо оригінал.
  const [name, priceNote] = useTranslated([product.name, product.priceNote ?? ""]);

  // Характеристики показуємо ВІКНОМ, а не попапом біля кнопки.
  //
  // Попап треба було тримати рівно під кнопкою, а кнопка їде: ряд
  // карток скролиться по горизонталі, сторінка — окремо, плюс
  // інерційний скрол на телефоні. Через це тут жив цикл на
  // requestAnimationFrame, який щокадру переміряв положення. Вікну
  // нічого міряти не треба: воно стоїть по центру екрана й нікуди не
  // їде, тож увесь цей вузол зник разом із попапом.
  //
  // На телефоні те саме вікно виїжджає знизу аркушем: список із
  // десятка характеристик у вікні по центру лишав би марні поля
  // згори й знизу, а сам список усе одно доводилося б прокручувати.

  const handleAddToCart = () => {
    onAddToCart(product);
    if (!flashAdded) return;
    setAdded(true);
    setTimeout(() => setAdded(false), 1800);
  };

  // У картці лишається саме число. Одиниця («за м²», «за одиницю») і
  // кількість варіантів переїхали у «Всі характеристики»: у сітці вони
  // додавали по два сірих рядки під кожною ціною, і каталог читався
  // важче, ніж сам товар того вартий.
  const priceInner = (
    <>
      {product.priceFrom && "від "}
      {product.price.toLocaleString("uk-UA")} ₴
    </>
  );

  const specInner = (s: ProductSpec) => (
    <>
      <span className={styles.specLabel}>{s.label}</span>
      <span className={styles.specValue}>{s.value}</span>
    </>
  );

  /**
   * Що саме показує перегляд на весь екран.
   *
   * Не один знімок, а всі фото товару: у кольорів свої знімки, і
   * дивитися їх по одному, щоразу закриваючи перегляд і тицяючи в
   * наступний колір, — рівно та робота, якої гортання й позбавляє.
   *
   * Кольорів без фото в наборі немає: порожній кадр між двома
   * знімками читався б як «фото не завантажилось».
   */
  const viewerItems = colors.length
    ? colors
        .filter((c) => c.imageUrl)
        .map((c) => ({ url: c.imageUrl as string, alt: `${name} — ${c.name}` }))
    : shownImage
      ? [{ url: shownImage, alt: name }]
      : [];

  // Товар без жодного фото кольору, але з власним знімком: показуємо
  // хоч його, інакше клік по фото картки відкривав би порожній шар.
  const viewerFallback = viewerItems.length === 0 && shownImage
    ? [{ url: shownImage, alt: name }]
    : viewerItems;

  /** Котрий знімок відкрито зараз. */
  const [viewerIndex, setViewerIndex] = useState(0);

  /**
   * Позиція активного кольору вже В НАБОРІ перегляду.
   *
   * Не сам activeColor: кольори без фото в набір не потрапляють, тож
   * номери розходяться щойно в списку трапиться колір без знімка —
   * і вікно відкривало б чужий.
   */
  const heroViewerIndex = colors.length
    ? Math.max(colors.filter((c) => c.imageUrl).indexOf(colors[activeColor]), 0)
    : 0;

  const openViewer = (from: number) => {
    setViewerIndex(Math.min(Math.max(from, 0), Math.max(viewerFallback.length - 1, 0)));
    setPhotoOpen(true);
  };

  const photoInner = cardImage ? (
    // Кнопка, а не просто img з onClick: розгортання фото — дія, і
    // до неї має бути доступ із клавіатури, як до будь-якої іншої.
    <button
      type="button"
      className={styles.photoOpen}
      onClick={() => openViewer(0)}
      aria-label={copy.photoOpen}
    >
      <img src={cardImage} alt={name} loading="lazy" />
    </button>
  ) : (
    <div className={styles.imagePlaceholder} aria-label="Фото ще не додано">
      <NoImageIcon className={styles.placeholderIcon} aria-hidden="true" />
    </div>
  );

  const lightbox =
    photoOpen && viewerFallback.length > 0 ? (
      <PhotoViewer
        items={viewerFallback}
        index={viewerIndex}
        onIndexChange={setViewerIndex}
        onClose={() => setPhotoOpen(false)}
        label={name}
      />
    ) : null;
  const cardEl = (
    <div
      className={styles.card}
      onContextMenu={handleCardContextMenu}
      {...swipe.bind}
      style={swipe.style}
    >
      {lightbox}
      {/* Ліва частина — контент */}
      {/* Без кнопки замовлення (майстер) вміст центрується: місце, яке
          вона займала, інакше лишається порожнім унизу, і картка
          виглядає обрізаною. */}
      <div className={`${styles.cardLeft} ${canOrder ? "" : styles.cardLeftCentered}`}>
        {/* Бейдж */}
        {product.badge && (
          <span className={`${styles.badge} ${styles[product.badge]}`}>
            {BADGE_LABELS[product.badge]}
          </span>
        )}

        {/* Назва */}
        {isEditing({ kind: "name" }) ? (
          /* Поле стає НА МІСЦЕ назви — і рівно в її коробку.

             Сама назва лишається в розмітці невидимою: вона й тримає
             розмір. Без цього картка на час правки то підростала, то
             сідала на кілька пікселів — заголовок у два рядки й поле
             вводу різної висоти. */
          <span className={styles.inlineSlot}>
            <h3 className={`${styles.name} ${styles.inlineGhost}`} aria-hidden="true">
              {name}
            </h3>
            <span className={styles.inlineOverlay}>
              <InlineField
                compact
                value={product.name}
                kind="text"
                busy={editBusy}
                error={editError}
                label={copy.editName}
                onSave={saveField}
                onCancel={cancelEdit}
              />
            </span>
          </span>
        ) : canEdit ? (
          <EditablePart
            as="h3"
            active={false}
            label={copy.editName}
            className={styles.name}
            onEdit={() => startEdit({ kind: "name" })}
          >
            {name}
          </EditablePart>
        ) : (
          <h3 className={styles.name}>{name}</h3>
        )}

        {/* Ціна стоїть на лицьовій стороні: раніше вона ховалась у попапі,
            і щоб порівняти два товари в сітці, доводилось розкривати
            характеристики в кожного */}
        {/* «від» — коли картка згортає кілька варіантів однієї моделі й
            серед них є дорожчі. Якщо всі коштують однаково, приставка
            була б неправдою, тому вона не безумовна. */}
        {isEditing({ kind: "price" }) ? (
          <span className={styles.inlineSlot}>
            <p className={`${styles.price} ${styles.inlineGhost}`} aria-hidden="true">
              {priceInner}
            </p>
            <span className={styles.inlineOverlay}>
              <InlineField
                compact
                value={String(product.price)}
                kind="price"
                busy={editBusy}
                error={editError}
                label={copy.editPrice}
                onSave={saveField}
                onCancel={cancelEdit}
              />
            </span>
          </span>
        ) : canEdit ? (
          <EditablePart
            as="p"
            active={false}
            label={copy.editPrice}
            className={styles.price}
            onEdit={() => startEdit({ kind: "price" })}
          >
            {priceInner}
          </EditablePart>
        ) : (
          <p className={styles.price}>{priceInner}</p>
        )}

        {/* Характеристики — розгортка */}
        {/* Кружечків кольорів тут БІЛЬШЕ НЕМАЄ.

            Вони показували відтінок, але не показували головного — як
            цей колір виглядає на самому виробі, — і ряд із десятка
            кружечків з'їдав місце в картці. Вибір кольору переїхав у
            вікно характеристик: там під нього є одне велике фото, яке
            кнопки й перемикають. */}

        <div className={styles.specsWrapper}>
          <button
            className={styles.specsToggle}
            onClick={() => {
              // На великому екрані характеристики — окрема сторінка:
              // там є місце і під фото, і під список. Товар передаємо
              // разом із переходом, щоб сторінка не питала його вдруге.
              if (!isPhone) {
                navigate(`/product/${product.id}`, { state: { product } });
                return;
              }
              // Скидаємо зсув ТУТ, а не ефектом на відкриття: виклик
              // setState всередині ефекту дає зайвий кадр з аркушем,
              // що вже поїхав униз із минулого разу.
              specsSwipe.reset();
              setSpecsOpen((v) => !v);
            }}
            type="button"
            aria-expanded={specsOpen}
          >
            <span>Всі характеристики</span>
            <ChevronIcon
              className={`${styles.chevron} ${specsOpen ? styles.chevronOpen : ""}`}
            />
          </button>

          {specsOpen &&
            createPortal(
              <div
                className={`${styles.specsOverlay} ${specsDismiss.closing ? styles.closing : ""}`}
                onMouseDown={(e) => {
                  // Саме mousedown на самій підкладці: click закривав би
                  // вікно й тоді, коли людина почала виділяти значення
                  // характеристики, а відпустила кнопку за межами списку.
                  if (e.target === e.currentTarget) specsDismiss.requestClose();
                }}
              >
              <div
                className={`${styles.specsBody} ${specsDismiss.closing ? styles.closing : ""}`}
                {...specsSwipe.sheetProps}
              >
                {/* Пігулка для протягування. Видима лише на телефоні
                    (CSS): на комп'ютері аркуша немає, і смуга під
                    заголовком була б незрозумілою рискою. */}
                <div
                  className={styles.sheetGrab}
                  {...specsSwipe.handleProps}
                  aria-hidden="true"
                />

                {/* Майстер із лупою визирає з країв САМОГО аркуша:
                    absolute всередині нього, тож за межі не виходить. */}
                <InspectorPeek variant="sheet" />
                <header className={styles.specsHead}>
                  <span className={styles.specsTitle}>Характеристики</span>
                  <button
                    type="button"
                    className={styles.specsClose}
                    onClick={specsDismiss.requestClose}
                    aria-label="Закрити"
                  >
                    <CancelIcon className={styles.specsCloseIcon} aria-hidden="true" />
                  </button>
                </header>

                {/* ── Одне фото зверху ──

                    Плиток із фото на кожен колір тут було стільки ж,
                    скільки кольорів, і всі дрібні. Тепер знімок один і
                    великий, а перемикають його кнопки кольорів під ним:
                    дивишся на виріб, а не на сітку мініатюр. */}
{/* Кнопка, а не просто img: знімок у вікні розгортається на весь
                    екран так само, як у картці. Раніше це вміла лише картка, і
                    відкритий список характеристик забирав саму можливість
                    роздивитися товар. */}
                {shownImage ? (
                  <button
                    type="button"
                    className={styles.specsHero}
                    onClick={() => openViewer(heroViewerIndex)}
                    aria-label={copy.photoOpen}
                  >
                    <img
                      src={shownImage}
                      alt={colors[activeColor]?.name ?? name}
                      className={styles.specsHeroImg}
                    />
                  </button>
                ) : (
                  <div className={styles.specsHero}>
                    <NoImageIcon className={styles.specsHeroEmpty} aria-hidden="true" />
                  </div>
                )}

                {/* ── Ціна з одиницею ──

                    За що саме ціна — за штуку, за м² чи за погонний
                    метр — вирішує менеджер у своїй формі, а покупець
                    досі цього не бачив: у картці підпис був лише в
                    площі й погонних метрів, а поштучна ціна лишалася
                    просто числом. */}
                <p className={styles.specsPrice}>
                  <span className={styles.specsPriceValue}>
                    {product.priceFrom && "від "}
                    {product.price.toLocaleString("uk-UA")} ₴
                  </span>
                  <span className={styles.specsPriceUnit}>{priceNote || "за одиницю"}</span>
                  {(product.variants ?? 0) > 1 && (
                    <span className={styles.specsPriceUnit}>
                      {variantsLabel(product.variants as number)}
                    </span>
                  )}

                  {/* Правка кольорів стоїть ТУТ, в одному рядку з ціною, а
                      не окремим блоком під ним: це дія над товаром, і
                      місце їй поруч із головним про товар, а не в кінці
                      списку характеристик. */}
                  {onSaveColors && !colorDraft && (
                    <button
                      type="button"
                      className={styles.specsColorsEdit}
                      onClick={startColorEdit}
                    >
                      <PaletteIcon className={styles.specsColorsEditIcon} aria-hidden="true" />
                      {colors.length ? "Змінити кольори" : "Додати кольори"}
                    </button>
                  )}
                </p>

                {/* ── Кнопки кольорів ──

                    Обраний обводиться ВЛАСНИМ кольором: обводка того ж
                    відтінку, що й сам зразок, читається як «ось цей», а
                    не як службова підсвітка збоку. Колір приходить з
                    даних, тож задається інлайном; у кольору без зразка
                    лишається акцент зі стилів. */}
                {colors.length > 0 && !colorDraft && (
                  <section className={styles.specsColors} aria-label="Кольори">
                    <span className={styles.specsColorsTitle}>Кольори</span>
                    <div className={styles.specsColorRow}>
                      {colors.map((c, i) => (
                        <button
                          key={c.name}
                          type="button"
                          className={`${styles.specsColorChip} ${
                            i === activeColor ? styles.specsColorChipActive : ""
                          }`}
                          style={
                            // Колір зразка їде в CSS-змінну, а не готовою
                            // тінню: із неї стилі збирають і обводку, і
                            // тонке контрастне кільце навколо неї. Інакше
                            // білий зразок обводився б білим по білому —
                            // тобто не обводився б ніяк.
                            c.hex ? ({ "--ring": c.hex } as React.CSSProperties) : undefined
                          }
                          onClick={() => setActiveColor(i)}
                          aria-pressed={i === activeColor}
                        >
                          <span
                            className={styles.specsColorDot}
                            style={c.hex ? { background: c.hex } : undefined}
                            aria-hidden="true"
                          />
                          <span className={styles.specsColorName}>{c.name}</span>
                        </button>
                      ))}
                    </div>
                  </section>
                )}

                {/* ── Правка кольорів просто тут ──

                    Рядки стають на місце кружечків, а не поверх них:
                    правлять саме те, що щойно бачили, і фото товару
                    лишається над ними на екрані. Окреме вікно поверх
                    цього показувало б ту саму інформацію двічі. */}
                {colorDraft && (
                  <section className={styles.colorsEditor} aria-label="Правка кольорів">
                    {colorDraft.map((r) => (
                      <div key={r.id} className={styles.colorsEditorRow}>
                        {/* Кружечок і є полем вибору: окрема кнопка поруч
                            зі зразком дублювала б саму себе. */}
                        <label className={styles.colorsEditorSwatch} style={{ background: r.hex }}>
                          <input
                            type="color"
                            className={styles.colorsEditorSwatchInput}
                            value={r.hex}
                            onChange={(e) => changeDraft(r.id, { hex: e.target.value })}
                            aria-label="Зразок кольору"
                          />
                        </label>

                        <input
                          className={styles.colorsEditorName}
                          value={r.name}
                          onChange={(e) => changeDraft(r.id, { name: e.target.value })}
                          placeholder="Назва кольору"
                          aria-label="Назва кольору"
                        />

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
                            onChange={(e) => setDraftPhoto(r.id, e.target.files?.[0] ?? null)}
                          />
                        </label>

                        <button
                          type="button"
                          className={styles.colorsEditorRemove}
                          onClick={() => removeDraft(r.id)}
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
                        setColorDraft((prev) => [
                          ...(prev ?? []),
                          {
                            id: (prev ?? []).reduce((max, r) => Math.max(max, r.id), 0) + 1,
                            name: "",
                            hex: "#cccccc",
                            // Наявне фото товару — як заготовка: його
                            // все одно найчастіше й призначають першому
                            // кольору. Замінити можна тут же.
                            ...inheritedPhoto(),
                          },
                        ])
                      }
                    >
                      <PaletteIcon className={styles.colorsEditorAddIcon} aria-hidden="true" />
                      Додати колір
                    </button>

                    {colorError && (
                      <p className={styles.colorsEditorError} role="alert">{colorError}</p>
                    )}

                    <div className={styles.colorsEditorActions}>
                      <button
                        type="button"
                        className={styles.colorsEditorCancel}
                        onClick={() => {
                          setColorDraft(null);
                          setColorError(null);
                        }}
                        disabled={colorSaving}
                      >
                        Скасувати
                      </button>
                      <button
                        type="button"
                        className={styles.colorsEditorSave}
                        onClick={saveColors}
                        disabled={colorSaving}
                      >
                        {!colorSaving && (
                          <CheckIcon className={styles.colorsEditorSaveIcon} aria-hidden="true" />
                        )}
                        {colorSaving ? "Зберігаю…" : "Зберегти"}
                      </button>
                    </div>
                  </section>
                )}

                {/* ── Опис товару ──

                    Вільний текст: те, що не розкладається на пари
                    «ключ: значення». Стоїть НАД списком, бо стосується
                    товару цілком, а не окремого параметра. Порожній опис
                    не лишає по собі порожньої рамки — замість неї внизу
                    зʼявляється кнопка «Додати опис». */}
                {isEditing({ kind: "description" }) ? (
                  <div className={styles.specsDescEditing}>
                    <InlineField
                      value={product.description ?? ""}
                      kind="text"
                      busy={editBusy}
                      error={editError}
                      label="Опис товару"
                      onSave={saveField}
                      onCancel={cancelEdit}
                    />
                  </div>
                ) : product.description ? (
                  canEdit ? (
                    <EditablePart
                      as="p"
                      active={false}
                      label="Змінити опис"
                      className={styles.specsDesc}
                      onEdit={() => startEdit({ kind: "description" })}
                    >
                      {product.description}
                    </EditablePart>
                  ) : (
                    <p className={styles.specsDesc}>{product.description}</p>
                  )
                ) : null}

                {/* Список лише коли в ньому є що показати: у товару, заведеного
                    руками, можуть бути самі кольори без жодного текстового
                    поля, і порожній <ul> лишав би під ними зайвий проміжок. */}
                {product.specs.length > 0 && (
                <ul className={styles.specsList}>
                  {product.specs.map((s) =>
                    // Правити можна лише те, що лежить в extra: у такого
                    // значення є ключ. Висота, матеріал і фурнітура
                    // приходять окремими колонками таблиці, і змінювати
                    // їх поки нема чим — олівця там немає.
                    s.key && isEditing({ kind: "extra", key: s.key }) ? (
                      // Поле стає на місце самої пігулки: правлять те
                      // значення, на яке щойно дивилися.
                      <li key={s.key} className={styles.specItemEditing}>
                        <span className={styles.specLabel}>{s.label}</span>
                        <InlineField
                          value={s.value}
                          kind="text"
                          busy={editBusy}
                          error={editError}
                          label={copy.editSpecValue}
                          onSave={saveField}
                          onCancel={cancelEdit}
                        />
                      </li>
                    ) : canEdit && s.key ? (
                      <EditablePart
                        key={s.key}
                        as="li"
                        active={false}
                        label={copy.editSpecValue}
                        className={styles.specItem}
                        onEdit={() => startEdit({ kind: "extra", key: s.key as string })}
                      >
                        {specInner(s)}
                      </EditablePart>
                    ) : (
                      <li key={s.key ?? s.label} className={styles.specItem}>{specInner(s)}</li>
                    ),
                  )}
                </ul>
                )}

                {/* ── Дописати те, чого товару бракує ──

                    Обидві кнопки в одному ряду: «характеристика» і «опис»
                    — дві половини одного наміру. Ховаються, поки правлять
                    кольори, опис або саму характеристику: інакше з
                    відкритого поля можна було б відкрити ще одне, і
                    незбережене зникло б без сліду.

                    «Додати опис» показуємо лише поки опису немає — коли він
                    є, його правлять олівцем на ньому самому. */}
                {canEdit && !colorDraft && !specDraft && !isEditing({ kind: "description" }) && (
                  <div className={styles.specsAddRow}>
                    <button
                      type="button"
                      className={styles.specsAddBtn}
                      onClick={() => {
                        setSpecError(null);
                        setSpecDraft({ key: "", value: "" });
                      }}
                    >
                      <AddIcon className={styles.specsAddIcon} aria-hidden="true" />
                      Додати характеристику
                    </button>

                    {!product.description && (
                      <button
                        type="button"
                        className={styles.specsAddBtn}
                        onClick={() => startEdit({ kind: "description" })}
                      >
                        <AddIcon className={styles.specsAddIcon} aria-hidden="true" />
                        Додати опис
                      </button>
                    )}
                  </div>
                )}

                {/* Поля нової характеристики стають туди ж, де стоїть
                    список: дописують у той самий перелік, на який щойно
                    дивилися. */}
                {specDraft && (
                  <section className={styles.specAdd} aria-label="Нова характеристика">
                    <input
                      className={styles.specAddInput}
                      value={specDraft.key}
                      onChange={(e) => setSpecDraft({ ...specDraft, key: e.target.value })}
                      placeholder="Назва — напр. Клас шумоізоляції"
                      aria-label="Назва характеристики"
                    />
                    <input
                      className={styles.specAddInput}
                      value={specDraft.value}
                      onChange={(e) => setSpecDraft({ ...specDraft, value: e.target.value })}
                      placeholder="Значення — напр. Rw 32 дБ"
                      aria-label="Значення характеристики"
                    />

                    {specError && (
                      <p className={styles.specAddError} role="alert">{specError}</p>
                    )}

                    <div className={styles.specAddActions}>
                      <button
                        type="button"
                        className={styles.specAddCancel}
                        onClick={() => {
                          setSpecDraft(null);
                          setSpecError(null);
                        }}
                        disabled={specBusy}
                      >
                        Скасувати
                      </button>
                      <button
                        type="button"
                        className={styles.specAddSave}
                        onClick={saveNewSpec}
                        disabled={specBusy}
                      >
                        {!specBusy && (
                          <CheckIcon className={styles.colorsEditorSaveIcon} aria-hidden="true" />
                        )}
                        {specBusy ? "Зберігаю…" : "Зберегти"}
                      </button>
                    </div>
                  </section>
                )}
              </div>
              </div>,
              document.body,
            )}
        </div>

        {/* Кнопка додавання до замовлення. «Кошик» тут навмисно не
            вживається: покупець замовляє вікна й двері з заміром і
            монтажем, а не складає продукти в супермаркеті.

            У майстра кнопки немає ЗОВСІМ (canOrder), а не вимкненої:
            вимкнена кнопка обіцяє дію, яку колись можна буде зробити, —
            а майстер не замовляє нічого й ніколи. Він приходить у
            каталог подивитися, що саме везти на виїзд. */}
        {canOrder && (
          <button
            className={`${styles.cartBtn} ${added ? styles.cartBtnAdded : ""}`}
            onClick={handleAddToCart}
            disabled={!product.inStock}
            type="button"
          >
            {/* Значок міняється разом із підписом: сама лише зміна кольору
                триває мить і на широкій кнопці читається погано.

                У менеджера значок інший — людина з плюсом, а не кошик.
                Кошик означає «беру собі», а менеджер докладає позицію в
                ЧУЖУ заявку, і з кошиком поруч підпис «Додати клієнту»
                суперечив сам собі. Ознака та сама, що й для підпису:
                addLabel передають лише менеджеру. */}
            {added ? (
              <ApprovedIcon className={styles.cartIcon} />
            ) : addLabel !== undefined ? (
              <PeopleAddIcon className={styles.cartIcon} />
            ) : (
              <CartIcon className={styles.cartIcon} />
            )}
            {added ? "Додано!" : product.inStock ? (addLabel ?? "Купити") : "Немає в наявності"}
          </button>
        )}
      </div>

      {/* Права частина — фото. Прайси постачальників приходять без
          зображень, тому порожнє поле тут звичайна річ, а не збій.
          Показуємо спокійну заглушку, а не вічний скелетон: скелетон
          означає «зараз завантажиться», і коли фото немає взагалі,
          він читався б як зависання. */}
      {isEditing({ kind: "photo" }) ? (
        // Зона вибору файлу стає на місце самого фото — там, де його й
        // міняють.
        <div className={styles.cardImage}>
          {/* compact: зона стає рівно на місце знімка й не розсуває
              картку. Повний вигляд із підписами й підказкою про формати
              жив у вікні правки, де місця було скільки завгодно. */}
          <PhotoField
            compact
            hasPhoto={!!product.imageUrl}
            busy={editBusy}
            error={editError}
            onSave={(file) => savePhoto(file)}
            onRemove={() => savePhoto(null)}
            onCancel={cancelEdit}
          />
        </div>
      ) : canEdit ? (
        <EditablePart
          as="div"
          active={false}
          label={copy.editPhoto}
          className={styles.cardImage}
          onEdit={() => startEdit({ kind: "photo" })}
        >
          {photoInner}
        </EditablePart>
      ) : (
        <div className={styles.cardImage}>{photoInner}</div>
      )}
    </div>
  );

  // Без дії видалення — та сама картка без жодної обгортки: у клієнта й
  // майстра розмітка не змінюється взагалі.
  if (!onDelete) return cardEl;

  return (
    <div className={styles.swipeWrap}>
      {/* Кнопка лежить ПІД карткою: свайп уліво відсуває картку й показує
          її. Поки дію не відкрито, до неї не дістатися ні пальцем, ні
          клавіатурою — інакше Tab водив би фокус по невидимих кнопках. */}
      <button
        type="button"
        className={styles.swipeDelete}
        onClick={() => {
          swipe.close();
          onDelete(product);
        }}
        tabIndex={swipe.open ? 0 : -1}
        aria-hidden={!swipe.open}
        aria-label="Видалити товар"
      >
        {/* Значок із підписом живуть у СМУЗІ праворуч, а сама кнопка
            розтягнута на всю обгортку. Доти кнопка була завширшки 88px зі
            своїми заокругленнями — і ті заокруглення не збігалися з
            обрізанням обгортки, через що згори й знизу червоного
            з'являлися світлі кутики, ніби смугу підрізали. */}
        <span className={styles.swipeDeleteInner}>
          <DeleteIcon className={styles.swipeDeleteIcon} aria-hidden="true" />
          <span>Видалити</span>
        </span>
      </button>
      {cardEl}
    </div>
  );
}
