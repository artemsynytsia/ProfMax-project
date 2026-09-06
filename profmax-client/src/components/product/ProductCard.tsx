// components/ProductCard/ProductCard.tsx
import { useEffect, useLayoutEffect, useRef, useState } from "react";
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
}: Props) {
  const { language } = useLanguage();
  const copy = CATALOG_COPY[language];

  const [specsOpen, setSpecsOpen] = useState(false);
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

  // Попап характеристик рендеримо в body через портал. Всередині картки
  // він обрізався: ряд карток скролиться по горизонталі (overflow-x: auto),
  // а в CSS друга вісь тоді не може бути visible — тож будь-який
  // absolute-блок, що виходить за картку, ріжеться.
  const toggleRef = useRef<HTMLButtonElement>(null);
  const [popoverPos, setPopoverPos] = useState<{ top: number; left: number; maxWidth: number } | null>(null);

  // Ширину попапа задає його вміст, а не кнопка-перемикач. Раніше сюди
  // йшла ширина кнопки, і на широкій картці попап розтягувався разом із
  // нею: рядок «Матеріал ......... МДФ» розганяло в різні кінці, бо
  // .specItem розкладає підпис і значення по краях.
  //
  // Звідси лишається тільки МЕЖА ширини — щоб попап не вийшов за екран.
  // Саму ширину обирає CSS через width: max-content.
  const computePopoverRect = (rect: DOMRect) => {
    const viewportMargin = 16;
    // Ширина по кнопці — а вона рівно така сама, як лінія під назвою
    // товару. Так попап стає продовженням картки, а не вужчим клаптиком
    // усередині неї. Обмеження за екраном лишається.
    const maxWidth = Math.min(rect.width, window.innerWidth - viewportMargin * 2);
    // Праворуч місця може не вистачити — тоді зсуваємо попап уліво рівно
    // настільки, щоб він вмістився
    const left = Math.min(
      Math.max(rect.left, viewportMargin),
      window.innerWidth - maxWidth - viewportMargin,
    );
    return { top: rect.bottom + 8, left, maxWidth };
  };

  // Перший замір — синхронно до відмальовки, щоб попап з'явився одразу на
  // своєму місці, не чекаючи кадру rAF (а в фоновій вкладці кадрів немає).
  useLayoutEffect(() => {
    if (!specsOpen) return;
    const rect = toggleRef.current?.getBoundingClientRect();
    if (rect) setPopoverPos(computePopoverRect(rect));
  }, [specsOpen]);

  // Далі тримаємо попап рівно під кнопкою через rAF, а не через слухачі scroll:
  // ряд карток скролиться сам, сторінка — окремо, плюс інерційний скрол на
  // мобільних. Перевіряти позицію щокадру простіше й надійніше, ніж ловити
  // всі можливі джерела руху. Луп працює лише поки попап відкритий.
  useEffect(() => {
    if (!specsOpen) return;

    let frame = 0;
    const tick = () => {
      const rect = toggleRef.current?.getBoundingClientRect();
      if (rect) {
        const next = computePopoverRect(rect);
        // Повертаємо той самий об'єкт, якщо нічого не змінилось —
        // інакше setState щокадру ганяв би зайві перерендери.
        setPopoverPos((prev) =>
          prev && prev.top === next.top && prev.left === next.left && prev.maxWidth === next.maxWidth
            ? prev
            : next,
        );
      }
      frame = requestAnimationFrame(tick);
    };

    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [specsOpen]);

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

  const photoInner = product.imageUrl ? (
    // Кнопка, а не просто img з onClick: розгортання фото — дія, і
    // до неї має бути доступ із клавіатури, як до будь-якої іншої.
    <button
      type="button"
      className={styles.photoOpen}
      onClick={() => setPhotoOpen(true)}
      aria-label={copy.photoOpen}
    >
      <img src={product.imageUrl} alt={name} loading="lazy" />
    </button>
  ) : (
    <div className={styles.imagePlaceholder} aria-label="Фото ще не додано">
      <NoImageIcon className={styles.placeholderIcon} aria-hidden="true" />
    </div>
  );

  const lightbox =
    photoOpen && product.imageUrl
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
              src={product.imageUrl}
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

  return (
    <div className={styles.card}>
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
        <div className={styles.specsWrapper}>
          <button
            ref={toggleRef}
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
            popoverPos &&
            createPortal(
              <div
                className={styles.specsBody}
                style={{ top: popoverPos.top, left: popoverPos.left, width: popoverPos.maxWidth }}
              >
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
}