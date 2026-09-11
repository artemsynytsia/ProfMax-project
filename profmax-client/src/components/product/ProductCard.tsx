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
import { useSwipeReveal } from "../../hooks/useSwipeReveal";
import EditablePart from "./EditablePart";
import type { Product, ProductBadge, ProductSpec, EditField } from "../../type/product";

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
  onEdit?: (product: Product, field: EditField) => void;
  /**
   * Яку частину зараз правлять — вона й обводиться.
   *
   * Стан живе на сторінці, а не в картці: обводку вмикає утримання, а
   * гасить закриття вікна правки, і про закриття знає саме сторінка.
   * Локальний стан усередині картки лишався б увімкненим назавжди.
   */
  editingField?: EditField | null;
  /**
   * Видалити товар. Передається ТІЛЬКИ менеджеру — як і onEdit, саме за
   * наявністю пропа картка вмикає свайп і праву кнопку. У клієнта й
   * майстра картка лишається рівно такою, як була.
   */
  onDelete?: (product: Product) => void;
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
  onEdit,
  editingField = null,
  onDelete,
}: Props) {
  const { language } = useLanguage();
  const copy = CATALOG_COPY[language];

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

  // Фото активного кольору заміщає головне. Якщо в кольору свого фото
  // немає, лишається загальне: краще показати модель, ніж порожнє місце.
  const colors = product.colors ?? [];
  const shownImage = colors[activeColor]?.imageUrl ?? product.imageUrl;

  // ── Видалення ──
  //
  // Жест є лише в менеджера: onDelete передають тільки йому.
  const swipe = useSwipeReveal({ enabled: !!onDelete });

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

  // Той самий набір, що в перегляді робіт на головній і вкладень у
  // чаті: Esc закриває, а сторінка під шаром не прокручується —
  // інакше на телефоні палець гортає каталог замість знімка.
  useEffect(() => {
    if (!photoOpen) return;

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setPhotoOpen(false);
    };

    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKeyDown);

    return () => {
      document.body.style.overflow = previous;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [photoOpen]);

  /** Чи саме цю частину зараз правлять. */
  const isEditing = (field: EditField) =>
    editingField?.kind === field.kind &&
    (field.kind !== "extra" || (editingField as { key: string }).key === field.key);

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

  const priceInner = (
    <>
      {product.priceFrom && "від "}
      {product.price.toLocaleString("uk-UA")} ₴
      {priceNote && <span className={styles.priceNote}>{priceNote}</span>}
      {product.variants && product.variants > 1 && (
        <span className={styles.priceNote}>{variantsLabel(product.variants)}</span>
      )}
    </>
  );

  const specInner = (s: ProductSpec) => (
    <>
      <span className={styles.specLabel}>{s.label}</span>
      <span className={styles.specValue}>{s.value}</span>
    </>
  );

  const photoInner = shownImage ? (
    // Кнопка, а не просто img з onClick: розгортання фото — дія, і
    // до неї має бути доступ із клавіатури, як до будь-якої іншої.
    <button
      type="button"
      className={styles.photoOpen}
      onClick={() => setPhotoOpen(true)}
      aria-label={copy.photoOpen}
    >
      <img src={shownImage} alt={name} loading="lazy" />
    </button>
  ) : (
    <div className={styles.imagePlaceholder} aria-label="Фото ще не додано">
      <NoImageIcon className={styles.placeholderIcon} aria-hidden="true" />
    </div>
  );

  const lightbox =
    photoOpen && shownImage
      ? createPortal(
          <div
            className={styles.lightbox}
            role="dialog"
            aria-modal="true"
            aria-label={copy.photoOpen}
            onClick={() => setPhotoOpen(false)}
          >
            <button
              type="button"
              className={styles.lightboxClose}
              onClick={() => setPhotoOpen(false)}
              aria-label={copy.editCancel}
            >
              <CancelIcon className={styles.lightboxCloseIcon} aria-hidden="true" />
            </button>

            <img
              className={styles.lightboxPhoto}
              src={shownImage}
              alt={name}
              /* Клік по самому знімку не закриває: закривають підложкою
                 або хрестиком. Інакше спроба роздивитися фото пальцем
                 щоразу вимикала б перегляд. */
              onClick={(event) => event.stopPropagation()}
            />
          </div>,
          document.body,
        )
      : null;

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
        {onEdit ? (
          <EditablePart
            as="h3"
            active={isEditing({ kind: "name" })}
            label={copy.editName}
            className={styles.name}
            onEdit={() => onEdit(product, { kind: "name" })}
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
        {onEdit ? (
          <EditablePart
            as="p"
            active={isEditing({ kind: "price" })}
            label={copy.editPrice}
            className={styles.price}
            onEdit={() => onEdit(product, { kind: "price" })}
          >
            {priceInner}
          </EditablePart>
        ) : (
          <p className={styles.price}>{priceInner}</p>
        )}

        {/* Характеристики — розгортка */}
        {/* ── Кольори ──

            Кружечки над «Всі характеристики», а не всередині вікна: це
            не довідка про товар, а ВИБІР, який міняє те, що видно на
            картці просто зараз. Ховати його за кнопкою означало б
            сховати саму можливість. */}
        {colors.length > 0 && (
          <div className={styles.colors} role="group" aria-label="Кольори">
            {colors.map((c, i) => (
              <button
                key={c.name}
                type="button"
                className={`${styles.colorDot} ${i === activeColor ? styles.colorDotActive : ""}`}
                style={c.hex ? { background: c.hex } : undefined}
                onClick={() => setActiveColor(i)}
                title={c.name}
                aria-label={c.name}
                aria-pressed={i === activeColor}
              />
            ))}
            {/* Назва обраного поруч: сам кружечок каже про відтінок, але
                не про те, як цей колір зветься в прайсі. */}
            <span className={styles.colorName}>{colors[activeColor]?.name}</span>
          </div>
        )}

        <div className={styles.specsWrapper}>
          <button
            className={styles.specsToggle}
            onClick={() => setSpecsOpen((v) => !v)}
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
                className={styles.specsOverlay}
                onMouseDown={(e) => {
                  // Саме mousedown на самій підкладці: click закривав би
                  // вікно й тоді, коли людина почала виділяти значення
                  // характеристики, а відпустила кнопку за межами списку.
                  if (e.target === e.currentTarget) setSpecsOpen(false);
                }}
              >
              <div className={styles.specsBody}>
                <header className={styles.specsHead}>
                  <span className={styles.specsTitle}>Характеристики</span>
                  <button
                    type="button"
                    className={styles.specsClose}
                    onClick={() => setSpecsOpen(false)}
                    aria-label="Закрити"
                  >
                    <CancelIcon className={styles.specsCloseIcon} aria-hidden="true" />
                  </button>
                </header>

                {/* ── Кольори з фото ──

                    Першими, над текстовими характеристиками: колір — це
                    вибір, а решта полів лише описує вже вибране. У
                    кожного кольору своя плитка з ВЛАСНИМ фото, тож
                    відповідність «колір ↔ знімок» видно одразу, без
                    перемикання по одному.

                    Клік по плитці робить колір активним і в самій
                    картці: людина обрала «горіх» тут — і, закривши
                    вікно, бачить на картці горіх, а не той колір, з
                    якого почала. */}
                {colors.length > 0 && (
                  <section className={styles.specsColors} aria-label="Кольори">
                    <span className={styles.specsColorsTitle}>Кольори</span>
                    <div className={styles.specsColorGrid}>
                      {colors.map((c, i) => (
                        <button
                          key={c.name}
                          type="button"
                          className={`${styles.specsColorTile} ${
                            i === activeColor ? styles.specsColorTileActive : ""
                          }`}
                          onClick={() => setActiveColor(i)}
                          aria-pressed={i === activeColor}
                        >
                          <span className={styles.specsColorPhoto}>
                            {c.imageUrl ? (
                              <img
                                src={c.imageUrl}
                                alt=""
                                loading="lazy"
                                className={styles.specsColorPhotoImg}
                              />
                            ) : (
                              // Заглушка, а не фото товару: підставити чуже
                              // фото означало б показати колір, якого на ньому
                              // немає, — рівно та плутанина, яку тут лікуємо.
                              <NoImageIcon className={styles.specsColorPhotoEmpty} aria-hidden="true" />
                            )}
                          </span>
                          <span className={styles.specsColorMeta}>
                            <span
                              className={styles.specsColorDot}
                              style={c.hex ? { background: c.hex } : undefined}
                              aria-hidden="true"
                            />
                            <span className={styles.specsColorName}>{c.name}</span>
                          </span>
                        </button>
                      ))}
                    </div>
                  </section>
                )}

                {/* Список лише коли в ньому є що показати: у товару, заведеного
                    руками, можуть бути самі кольори без жодного текстового
                    поля, і порожній <ul> лишав би під ними зайвий проміжок. */}
                {product.specs.length > 0 && (
                <ul className={styles.specsList}>
                  {product.specs.map((s) =>
                    onEdit ? (
                      <EditablePart
                        key={s.label}
                        as="li"
                        active={isEditing({ kind: "extra", key: s.label })}
                        label={copy.editSpecValue}
                        className={styles.specItem}
                        onEdit={() => onEdit(product, { kind: "extra", key: s.label })}
                      >
                        {specInner(s)}
                      </EditablePart>
                    ) : (
                      <li key={s.label} className={styles.specItem}>{specInner(s)}</li>
                    ),
                  )}
                </ul>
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
      {onEdit ? (
        <EditablePart
          as="div"
          active={isEditing({ kind: "photo" })}
          label={copy.editPhoto}
          className={styles.cardImage}
          onEdit={() => onEdit(product, { kind: "photo" })}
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
        <DeleteIcon className={styles.swipeDeleteIcon} aria-hidden="true" />
        <span>Видалити</span>
      </button>
      {cardEl}
    </div>
  );
}
