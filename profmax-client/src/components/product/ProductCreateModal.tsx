import { useEffect, useRef, useState } from "react";
import styles from "./ProductCreateModal.module.css";
import { createProduct } from "../../lib/catalog.api";
import type { CreatedProduct } from "../../lib/catalog.api";
import { ApiError } from "../../lib/api";
import ImageIcon from "../../assets/icons/noimage.svg?react";
import CloseIcon from "../../assets/icons/cancel.svg?react";
import AddIcon from "../../assets/icons/add.svg?react";
import PaletteIcon from "../../assets/icons/color-palette.svg?react";
// check.svg, а не approved.svg: в approved значок намальований як
// кружечок із галочкою всередині, де і кружечок, і галочка беруть
// currentColor. На темно-зеленій кнопці обидва ставали світлими, і
// замість галочки виходила біла пляма.
import CheckIcon from "../../assets/icons/check.svg?react";
import { useSheetSwipe } from "../../hooks/useSheetSwipe";
import { useIsMobile } from "../../hooks/useIsMobile";
import { useDismissAnimation } from "../../hooks/useDismissAnimation";
import { useScrollLock } from "../../hooks/useScrollLock";
import { CATEGORIES } from "../pages/customer/catalog/catalog.taxonomy";
import { CATALOG_COPY } from "../pages/customer/catalog/Catalog.copy";

// ============================================================
//  ProductCreateModal — завести товар руками
//
//  Не плутати з ProductEditModal: те вікно править РІВНО ОДНЕ поле вже
//  наявного товару, і форма з кількох полів там свідомо відкинута.
//  Тут навпаки — товару ще немає, і половини його бути не може: назва
//  без ціни або ціна без розділу не збережуться взагалі. Тому одна
//  форма й одне «Зберегти».
//
//  ХАРАКТЕРИСТИКИ — ВІЛЬНІ ПАРИ, а не готовий набір полів для розділу.
//  Це рішення власника: у дверей, ручок і підвіконників немає спільного
//  переліку, а вигаданий наперед набір змушував би заповнювати чуже й
//  не давав вписати своє.
//
//  На комп'ютері це вікно по центру, на телефоні — аркуш, що
//  висувається знизу. Різниця не косметична: на вузькому екрані вікно
//  по центру лишає над собою й під собою марні поля, а форма з
//  кількома рядками в них не вміщається.
// ============================================================

/**
 * Розділи каталогу беремо з ТІЄЇ САМОЇ таксономії, що й навігація.
 *
 * Свій список тут уже був, і саме він приховав помилку: розділи в ньому
 * збігалися, а підрозділів не було зовсім — тож товар зберігався без
 * subcategory й не потрапляв у жоден список каталогу. Два джерела
 * правди для однієї навігації розходяться завжди, питання лише коли.
 */
const SECTIONS = CATEGORIES;

/** Підписи звідти ж, звідки їх бере сам каталог. */
const LABELS = CATALOG_COPY.uk;

/**
 * Підписи підрозділів, зведені до простого словника.
 *
 * У CATALOG_COPY кожен розділ має власний, ЖОРСТКО описаний набір
 * ключів, тож звертатися до нього змінною типу string TypeScript не
 * дозволяє — і правильно робить. Тут же розділ обирає людина, тобто
 * ключ відомий лише під час роботи.
 */
const SUB_LABELS: Record<string, Record<string, string>> =
  LABELS.subcategories as unknown as Record<string, Record<string, string>>;

const UNITS = [
  { value: "item", label: "за штуку" },
  { value: "m2", label: "за м²" },
  { value: "m", label: "за метр" },
] as const;

/** Рядок кольору. Своє фото в кожного — саме заради цього все й робиться. */
interface ColorRow {
  id: number;
  name: string;
  /** Зразок для кружечка. Обирають палітрою, а не вгадують із назви:
      «горіх», «антрацит» і «мокко» не вгадуються ніяк. */
  hex: string;
  photo: File | null;
  /** Адреса для попереднього перегляду; звільняється при заміні. */
  preview: string | null;
}

/** Рядок характеристики. id потрібен ключем React — назва ще порожня. */
interface SpecRow {
  id: number;
  key: string;
  value: string;
}

interface Props {
  /** Розділ, у якому менеджер зараз стоїть — ним і заповнюємо форму. */
  defaultSection?: string;
  onClose: () => void;
  onCreated: (product: CreatedProduct) => void;
  /**
   * 'page' — та сама форма, але без підкладки й картки: на великому
   * екрані вона відкривається окремою сторінкою. Доки кольорів немає,
   * стоїть одним стовпчиком по центру; щойно менеджер додає перший
   * колір, робоча частина їде ліворуч, а праворуч виїжджає знімок із
   * рядками кольорів. На телефоні лишається аркуш — там ділити екран
   * навпіл нема на що.
   */
  variant?: 'modal' | 'page';
}

let nextSpecId = 1;

export default function ProductCreateModal({
  defaultSection,
  onClose,
  onCreated,
  variant = 'modal',
}: Props) {
  const isPage = variant === 'page';
  const [name, setName] = useState("");
  // Тип рядком, а не звуженим об'єднанням із SECTIONS: значення сюди
  // приходить із <select>, тобто завжди рядком, і звужений тип змушував
  // би приводити його вручну на кожній зміні.
  const [section, setSection] = useState<string>(
    () => SECTIONS.find((c) => c.slug === defaultSection)?.slug ?? SECTIONS[0].slug,
  );
  /**
   * Підрозділ. Обовʼязковий: каталог фільтрує саме за ним, і товар без
   * підрозділу не потрапляє в жоден список — його видно лише пошуком.
   */
  const [sub, setSub] = useState<string>(
    () => CATEGORIES.find((c) => c.slug === (defaultSection ?? ''))?.subcategories[0]
      ?? CATEGORIES[0].subcategories[0],
  );
  const [price, setPrice] = useState("");
  const [unit, setUnit] = useState<"item" | "m2" | "m">("item");
  const [description, setDescription] = useState("");
  const [specs, setSpecs] = useState<SpecRow[]>([]);
  const [colors, setColors] = useState<ColorRow[]>([]);
  const [saving, setSaving] = useState(false);

  // Аркуш закривається протягуванням за пігулку — той самий хук, що в
  // заміру, у списку клієнтів і у вікні характеристик. Поки йде
  // збереження, жест вимкнено: форма поїхала б униз, а запит лишився б.
  // Закриття чекає на анімацію — вікно заїжджає назад, а не зникає.
  // Протягування пальцем закриває напряму: аркуш уже й так унизу.
  const { closing, requestClose } = useDismissAnimation(onClose);

  // Сторінка під формою не прокручується: гортається лише сама форма.
  useScrollLock(true);

  const isPhone = useIsMobile();
  const swipe = useSheetSwipe({ onClose, enabled: isPhone && !saving });
  const [error, setError] = useState<string | null>(null);

  const subOptions =
    CATEGORIES.find((c) => c.slug === section)?.subcategories ?? [];

  const firstFieldRef = useRef<HTMLInputElement>(null);

  // Фокус у першому полі одразу: інакше людина, яка щойно натиснула
  // «Додати товар», мусить ще раз цілитися мишею в те саме вікно.
  useEffect(() => {
    firstFieldRef.current?.focus();
  }, []);

  // Escape закриває — той самий вихід, що й хрестик із кліком по
  // підкладці. Три способи вийти, бо шукають їх усі троє по-різному.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") requestClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [requestClose]);

  const addSpec = () =>
    setSpecs((prev) => [...prev, { id: nextSpecId++, key: "", value: "" }]);

  const changeSpec = (id: number, patch: Partial<SpecRow>) =>
    setSpecs((prev) => prev.map((s) => (s.id === id ? { ...s, ...patch } : s)));

  const removeSpec = (id: number) => setSpecs((prev) => prev.filter((s) => s.id !== id));

  // ── Кольори ──
  //
  // Зразок нового рядка беремо світло-сірим, а не чорним: чорний кружечок
  // виглядає як уже зроблений вибір, і людина його просто не помічає.
  const addColor = () =>
    setColors((prev) => [
      ...prev,
      { id: nextSpecId++, name: '', hex: '#cccccc', photo: null, preview: null },
    ]);

  const changeColor = (id: number, patch: Partial<ColorRow>) =>
    setColors((prev) => prev.map((c) => (c.id === id ? { ...c, ...patch } : c)));

  /**
   * Фото кольору.
   *
   * Стару адресу перегляду звільняємо ТУТ, а не в useEffect: рядків
   * може бути двадцять, і ефект на кожен означав би двадцять окремих
   * підписок заради однієї заміни файлу.
   */
  const setColorPhoto = (id: number, file: File | null) =>
    setColors((prev) =>
      prev.map((c) => {
        if (c.id !== id) return c;
        if (c.preview) URL.revokeObjectURL(c.preview);
        return { ...c, photo: file, preview: file ? URL.createObjectURL(file) : null };
      }),
    );

  const removeColor = (id: number) =>
    setColors((prev) =>
      prev.filter((c) => {
        if (c.id === id && c.preview) URL.revokeObjectURL(c.preview);
        return c.id !== id;
      }),
    );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;

    // Колір без назви, але з фото чи обраним зразком, не відкидаємо
    // мовчки — інакше фото зникало разом із ним (див. ColorsEditor).
    const namelessColor = colors.some(
      (c) => !c.name.trim() && (c.photo || c.hex.toLowerCase() !== '#cccccc'),
    );
    if (namelessColor) {
      setError('Впишіть назву кольору — без неї колір і його фото не збережуться');
      return;
    }

    setError(null);
    setSaving(true);
    try {
      // Порожні пари відкидаємо тут же: незаповнений рядок — це спосіб
      // передумати, а не помилка, і сварити за нього нема за що.
      const extra: Record<string, string> = {};
      for (const s of specs) {
        const k = s.key.trim();
        const v = s.value.trim();
        if (k && v) extra[k] = v;
      }

      const created = await createProduct({
        name,
        categoryType: section,
        subcategory: sub,
        price,
        description,
        priceUnit: unit,
        extra,
        // Справді порожні рядки (без назви, фото й зразка) не шлемо:
        // людина додала колір і передумала.
        colors: colors
          .filter((c) => c.name.trim())
          .map((c) => ({ name: c.name.trim(), hex: c.hex, photo: c.photo })),
      });
      onCreated(created);
      onClose();
    } catch (err) {
      // Текст беремо від сервера: саме там живуть правила — межа ціни,
      // довжина назви, заборонені характеристики. Друга копія тих самих
      // правил тут неминуче розійшлася б із першою.
      setError(err instanceof ApiError ? err.message : "Не вдалося зберегти товар");
    } finally {
      setSaving(false);
    }
  };

  /**
   * Рядки кольорів. Один і той самий блок і у вікні, і на сторінці —
   * саме тому він винесений у змінну, а не написаний двічі.
   */
  // ── Кольори ──
  // Кожен колір — окремий рядок: зразок, назва й своє фото. Саме фото на
  // КОЛІР, а не одне на товар: двері «горіх» і «антрацит» — це та сама
  // модель і різні знімки, і одна картка мусить показати обидва.
  const colorsBlock = (
            <div className={styles.specs}>
              <span className={styles.specsTitle}>Кольори</span>

              {colors.map((c) => (
                <div key={c.id} className={styles.colorRow}>
                  {/* Зразок і назва — в ОДНІЙ коробці: квадратик кольору
                      стоїть усередині подовгуватого поля, де пишеться сама
                      назва. Доти це були два окремі елементи поруч, і рядок
                      читався як «кружечок і ще якесь поле». */}
                  <div className={styles.colorField}>
                    <label className={styles.swatch} style={{ background: c.hex }}>
                      <input
                        type="color"
                        className={styles.swatchInput}
                        value={c.hex}
                        onChange={(e) => changeColor(c.id, { hex: e.target.value })}
                        aria-label="Зразок кольору"
                      />
                    </label>

                    <input
                      className={styles.colorName}
                      value={c.name}
                      onChange={(e) => changeColor(c.id, { name: e.target.value })}
                      placeholder="Назва кольору"
                      aria-label="Назва кольору"
                    />
                  </div>

                  <label className={styles.colorPhoto}>
                    {c.preview ? (
                      <img src={c.preview} alt="" className={styles.colorPhotoImg} />
                    ) : (
                      <ImageIcon className={styles.colorPhotoIcon} aria-hidden="true" />
                    )}
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      className={styles.file}
                      onChange={(e) => setColorPhoto(c.id, e.target.files?.[0] ?? null)}
                    />
                  </label>

                  <button
                    type="button"
                    className={styles.specRemove}
                    onClick={() => removeColor(c.id)}
                    aria-label="Прибрати колір"
                  >
                    <CloseIcon className={styles.specRemoveIcon} aria-hidden="true" />
                  </button>
                </div>
              ))}

              <button type="button" className={styles.specAdd} onClick={addColor}>
                {/* Палітра, а не плюс: плюс однаковий на всіх «додати», і
                    кнопка кольорів не відрізнялася від кнопки
                    характеристик нічим, крім підпису. */}
                <PaletteIcon className={styles.specAddIcon} aria-hidden="true" />
                Додати колір
              </button>
            </div>
  );

  /** Права колонка потрібна лише тоді, коли є що в ній показувати. */
  const showSide = colors.length > 0;
  /** Перший знімок, який менеджер уже прикріпив, — він і на показ. */
  const sidePhoto = colors.find((c) => c.preview)?.preview ?? null;

  return (
    <div
      className={isPage ? styles.pageRoot : `${styles.overlay} ${closing ? styles.closing : ""}`}
      onMouseDown={(e) => {
        // На сторінці підкладки немає — і закривати кліком повз неї нічого.
        if (isPage) return;
        // Саме mousedown на самій підкладці: click спрацьовував би й
        // тоді, коли людина почала виділяти текст усередині форми й
        // відпустила кнопку за її межами — вікно закривалося б посеред
        // набору.
        if (e.target === e.currentTarget) requestClose();
      }}
    >
      <form
        className={isPage ? styles.pageForm : `${styles.panel} ${closing ? styles.closing : ""}`}
        onSubmit={handleSubmit}
        {...(isPage ? {} : swipe.sheetProps)}
      >
        {/* Пігулка протягування — лише на телефоні (CSS). */}
        {!isPage && <div className={styles.sheetGrab} {...swipe.handleProps} aria-hidden="true" />}
        <header className={styles.head}>
          <h2 className={styles.title}>Новий товар</h2>
          <button
            type="button"
            className={styles.close}
            onClick={requestClose}
            aria-label="Закрити"
          >
            <CloseIcon className={styles.closeIcon} aria-hidden="true" />
          </button>
        </header>

        <div
          className={
            isPage
              ? `${styles.pageColumns} ${showSide ? styles.split : ""}`
              : styles.body
          }
        >
          {/* Головного фото тут БІЛЬШЕ НЕМАЄ.

              Вибір загального знімка збивав вибір фото для кольору: два
              різні поля вибору файлу в одній формі, і менеджер, обираючи
              знімок кольору, раз у раз міняв головне фото. Тепер знімки
              задаються тільки в кольорах, а головним стає перший із них
              (це робить сервер, див. POST /product). Заголовок від решти
              форми відділяє рамка, а не блок фото. */}
          <div className={isPage ? styles.pageWork : styles.fields}>
            <label className={styles.label}>
              Назва
              <input
                ref={firstFieldRef}
                className={styles.input}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Наприклад, Ручка Rich-Art ОНТАРІО"
                maxLength={200}
              />
            </label>

            <label className={styles.label}>
              Розділ каталогу
              <select
                className={styles.input}
                value={section}
                onChange={(e) => {
                  const next = e.target.value;
                  setSection(next);
                  // Підрозділи в розділів різні: лишити старий означало б
                  // покласти двері в підрозділ вікон, і товар зник би з
                  // обох списків.
                  setSub(CATEGORIES.find((c) => c.slug === next)?.subcategories[0] ?? '');
                }}
              >
                {SECTIONS.map((c) => (
                  <option key={c.slug} value={c.slug}>{LABELS.categories[c.slug]}</option>
                ))}
              </select>
            </label>

            <label className={styles.label}>
              Підрозділ
              <select
                className={styles.input}
                value={sub}
                onChange={(e) => setSub(e.target.value)}
              >
                {subOptions.map((slug) => (
                  <option key={slug} value={slug}>
                    {SUB_LABELS[section]?.[slug] ?? slug}
                  </option>
                ))}
              </select>
            </label>

            <div className={styles.pair}>
              <label className={styles.label}>
                Ціна, ₴
                {/* inputMode, а не type="number": на телефоні відкриває
                    цифрову клавіатуру, але не додає стрілочок і не
                    відкидає кому як недопустимий символ. */}
                <input
                  className={styles.input}
                  value={price}
                  onChange={(e) => setPrice(e.target.value)}
                  inputMode="decimal"
                  placeholder="0"
                />
              </label>

              <label className={styles.label}>
                Одиниця
                <select
                  className={styles.input}
                  value={unit}
                  onChange={(e) => setUnit(e.target.value as typeof unit)}
                >
                  {UNITS.map((u) => (
                    <option key={u.value} value={u.value}>{u.label}</option>
                  ))}
                </select>
              </label>
            </div>

            <label className={styles.label}>
              Опис
              <textarea
                className={`${styles.input} ${styles.textarea}`}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                rows={2}
                placeholder="Необов'язково"
              />
            </label>

            {/* ── Характеристики ── */}
            <div className={styles.specs}>
              <span className={styles.specsTitle}>Характеристики</span>

              {specs.map((s) => (
                <div key={s.id} className={styles.specRow}>
                  <input
                    className={styles.input}
                    value={s.key}
                    onChange={(e) => changeSpec(s.id, { key: e.target.value })}
                    placeholder="Назва"
                    aria-label="Назва характеристики"
                  />
                  <input
                    className={styles.input}
                    value={s.value}
                    onChange={(e) => changeSpec(s.id, { value: e.target.value })}
                    placeholder="Значення"
                    aria-label="Значення характеристики"
                  />
                  <button
                    type="button"
                    className={styles.specRemove}
                    onClick={() => removeSpec(s.id)}
                    aria-label="Прибрати характеристику"
                  >
                    <CloseIcon className={styles.specRemoveIcon} aria-hidden="true" />
                  </button>
                </div>
              ))}

              <button type="button" className={styles.specAdd} onClick={addSpec}>
                <AddIcon className={styles.specAddIcon} aria-hidden="true" />
                Додати характеристику
              </button>
            </div>

            {/* Кольори: у вікні вони стоять тут-таки під
                характеристиками, а на сторінці — у правій колонці.
                Але кнопка «Додати колір» потрібна й там, де колонки ще
                немає: саме нею вона й відкривається. */}
            {isPage ? (
              !showSide && (
                <button type="button" className={styles.specAdd} onClick={addColor}>
                  <PaletteIcon className={styles.specAddIcon} aria-hidden="true" />
                  Додати колір
                </button>
              )
            ) : (
              colorsBlock
            )}
          </div>

          {/* ── Права колонка ──
              Порожня, поки кольорів немає: саме тому робоча частина
              спершу стоїть по центру сторінки. З першим кольором колонка
              розкривається, і центр зміщується — ліва половина «їде»
              ліворуч сама собою, без жодного окремого зсуву. */}
          {isPage && (
            <aside className={styles.pageSide} aria-hidden={!showSide}>
              <div className={styles.sidePhoto}>
                {sidePhoto ? (
                  <img src={sidePhoto} alt="" className={styles.sidePhotoImg} />
                ) : (
                  <ImageIcon className={styles.sidePhotoIcon} aria-hidden="true" />
                )}
              </div>
              {colorsBlock}
            </aside>
          )}
        </div>

        {error && <p className={styles.error} role="alert">{error}</p>}

        <footer className={styles.foot}>
          <button type="button" className={styles.cancel} onClick={requestClose}>
            Скасувати
          </button>
          <button type="submit" className={styles.save} disabled={saving}>
            {/* Галочка на currentColor. Поки триває
                запит, її немає: підпис «Зберігаю…» говорить про те, що
                ще НЕ сталося, а галочка поруч казала б протилежне. */}
            {!saving && <CheckIcon className={styles.saveIcon} aria-hidden="true" />}
            {saving ? "Зберігаю…" : "Зберегти"}
          </button>
        </footer>
      </form>
    </div>
  );
}
