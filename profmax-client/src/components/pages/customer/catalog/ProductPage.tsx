import { useEffect, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import styles from './ProductPage.module.css';
import BackIcon from '../../../../assets/icons/back.svg?react';
import NoImageIcon from '../../../../assets/icons/noimage.svg?react';
import EditIcon from '../../../../assets/icons/edit.svg?react';
import AddIcon from '../../../../assets/icons/add.svg?react';
import PaletteIcon from '../../../../assets/icons/color-palette.svg?react';
import DeleteIcon from '../../../../assets/icons/delete.svg?react';
import PhotoViewer from '../../../shared/PhotoViewer';
import ConfirmDialog from '../../../shared/ConfirmDialog';
import InspectorPeek from '../../../animations/InspectorPeek';
import OrderPickerModal from '../../manager/OrderPickerModal';
import CartIcon from '../../../../assets/icons/cart.svg?react';
import PeopleAddIcon from '../../../../assets/icons/peopleaddsomething.svg?react';
import ApprovedIcon from '../../../../assets/icons/approved.svg?react';
import { useCart } from '../../../../context/CartContext';
import { CATALOG_COPY } from './Catalog.copy';
import InlineField from '../../../product/InlineField';
import ColorsEditor from '../../../product/ColorsEditor';
import {
  deleteProduct,
  editProduct,
  editProductColors,
  editProductPhoto,
  fetchProduct,
  removeProductPhoto,
} from '../../../../lib/catalog.api';
import type { ColorEdit } from '../../../../lib/catalog.api';
import { useLanguage } from '../../../../context/LanguageContext';
import { useNotifications } from '../../../../context/NotificationContext';
import { useUser } from '../../../../hooks/useUser';
import type { EditField, Product } from '../../../../type/product';

// ============================================================
//  ProductPage — характеристики товару окремою сторінкою
//
//  Доти це було вікно поверх каталогу: на телефоні — нижній аркуш, на
//  комп'ютері — вузька колонка посеред екрана, де фото тулилося над
//  довгим списком. Тепер на великому екрані це сторінка: ліворуч те, що
//  читають (ціна, опис, характеристики), праворуч — сам виріб.
//
//  На телефоні вікно лишилося аркушем (див. ProductCard): там перехід на
//  іншу сторінку відбирає в людини місце в каталозі, куди вона потім має
//  повернутися.
//
//  Менеджер править ТУТ ЖЕ, тими самими олівцями, що й в аркуші: назву,
//  ціну, опис, кожну характеристику, фото й кольори, аж до видалення
//  товару. Коли на великому екрані аркуш замінила сторінка, правка
//  лишилася в аркуші — тобто на комп'ютері зникла. Саме це тут і
//  повернуто.
//
//  Товар приходить зі стану переходу — картка його вже має, тож зайвого
//  запиту немає. Якщо ж посилання відкрили прямо (або сторінку
//  перезавантажили), товар дотягується з сервера за id.
// ============================================================

const COPY = {
  uk: {
    back: 'Назад',
    unit: 'за одиницю',
    specs: 'Характеристики',
    colors: 'Кольори',
    loading: 'Завантажуємо…',
    failed: 'Не вдалося відкрити товар.',
    toCatalog: 'До каталогу',
    openPhoto: 'Відкрити фото на весь екран',
    editName: 'Назва товару',
    editPrice: 'Ціна',
    editDesc: 'Опис товару',
    addDesc: 'Додати опис',
    addSpec: 'Додати характеристику',
    specKey: 'Назва характеристики',
    specValue: 'Значення',
    changePhoto: 'Замінити фото',
    removePhoto: 'Прибрати фото',
    editColors: 'Змінити кольори',
    addColors: 'Додати кольори',
    remove: 'Видалити товар',
    removeTitle: 'Видалити товар?',
    removeText: 'Товар зникне з каталогу. Якщо він є в замовленнях, його буде лише сховано.',
    removeAction: 'Так, видалити',
    cancel: 'Скасувати',
    saved: 'Збережено:',
    save: 'Зберегти',
    saving: 'Зберігаю…',
    specBoth: 'Впишіть і назву, і значення',
  },
  en: {
    back: 'Back',
    unit: 'per item',
    specs: 'Specifications',
    colors: 'Colours',
    loading: 'Loading…',
    failed: 'Could not open this product.',
    toCatalog: 'To the catalogue',
    openPhoto: 'Open the photo full screen',
    editName: 'Product name',
    editPrice: 'Price',
    editDesc: 'Description',
    addDesc: 'Add a description',
    addSpec: 'Add a specification',
    specKey: 'Specification name',
    specValue: 'Value',
    changePhoto: 'Replace photo',
    removePhoto: 'Remove photo',
    editColors: 'Edit colours',
    addColors: 'Add colours',
    remove: 'Delete product',
    removeTitle: 'Delete this product?',
    removeText: 'It disappears from the catalogue. If it is in orders, it is only hidden.',
    removeAction: 'Yes, delete',
    cancel: 'Cancel',
    saved: 'Saved:',
    save: 'Save',
    saving: 'Saving…',
    specBoth: 'Fill in both the name and the value',
  },
} as const;

/** «2 варіанти», але «5 варіантів» і «21 варіант». */
function variantsLabel(count: number, language: 'uk' | 'en'): string {
  if (language === 'en') return `${count} variant${count === 1 ? '' : 's'}`;
  const tens = count % 100;
  const ones = count % 10;
  if (tens >= 11 && tens <= 14) return `${count} варіантів`;
  if (ones === 1) return `${count} варіант`;
  if (ones >= 2 && ones <= 4) return `${count} варіанти`;
  return `${count} варіантів`;
}

/** Те саме порівняння, що в картці: яке саме поле зараз відкрите. */
const sameField = (a: EditField | null, b: EditField) =>
  !!a && a.kind === b.kind && (a.kind !== 'extra' || b.kind !== 'extra' || a.key === b.key);

export default function ProductPage() {
  const { language } = useLanguage();
  const text = COPY[language];
  const navigate = useNavigate();
  const location = useLocation();
  const { id } = useParams();
  const { notify } = useNotifications();
  const { user } = useUser();
  const canEdit = user?.role === 'MANAGER';
  // Майстер нічого не замовляє — кнопки в нього немає зовсім, як і в
  // картці каталогу. Менеджер не купує, а докладає позицію в чужу заявку.
  const canOrder = user?.role !== 'WORKER';
  const { add } = useCart();
  const catalogCopy = CATALOG_COPY[language];
  const [pickFor, setPickFor] = useState<Product | null>(null);
  const [added, setAdded] = useState(false);

  const passed = (location.state as { product?: Product } | null)?.product ?? null;
  const [product, setProduct] = useState<Product | null>(passed);
  const [failed, setFailed] = useState(false);
  const [activeColor, setActiveColor] = useState(0);
  const [viewerOpen, setViewerOpen] = useState(false);
  // Знімок проявляється, а не з'являється разом із половиною сторінки.
  // Тримаємо саме адресу завантаженого файлу: при зміні кольору фото
  // інше, і поява має повторитися.
  const [loadedSrc, setLoadedSrc] = useState('');

  // ── Правка: лише менеджер ──
  const [editing, setEditing] = useState<EditField | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [newSpec, setNewSpec] = useState<{ key: string; value: string } | null>(null);
  const [editingColors, setEditingColors] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  useEffect(() => {
    if (product || !id) return;
    let cancelled = false;
    fetchProduct(id)
      .then((found) => {
        if (!cancelled) setProduct(found);
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, [id, product]);

  const goBack = () => {
    if (location.key !== 'default') navigate(-1);
    else navigate('/catalog');
  };

  /**
   * Перечитати товар після правки.
   *
   * Саме за id, а не підмінити поле на місці: сервер править не один
   * рядок, а всю групу однакових товарів, і після правки назви чи фото
   * змінюється сам ключ групи.
   */
  const reload = async () => {
    if (!id) return;
    try {
      setProduct(await fetchProduct(id));
    } catch {
      /* мовчки: сторінка лишається з попередніми даними */
    }
  };

  const groupOf = (p: Product) => ({ name: p.name, imageUrl: p.imagePath });

  /** Та сама дія, що й кнопка в картці каталогу. */
  const buy = () => {
    if (!product) return;
    if (canEdit) {
      setPickFor(product);
      return;
    }
    add(product);
    notify(catalogCopy.addedToOrder);
    setAdded(true);
    window.setTimeout(() => setAdded(false), 1800);
  };

  const saveField = async (field: EditField, value: string) => {
    if (!product) return;
    setBusy(true);
    setError(null);
    try {
      const group = groupOf(product);
      const result =
        field.kind === 'extra'
          ? await editProduct(group, 'extra', value, field.key)
          : field.kind === 'price'
            ? await editProduct(group, 'price', Number(value))
            : field.kind === 'description'
              ? await editProduct(group, 'description', value)
              : await editProduct(group, 'name', value);
      notify(`${text.saved} ${result.updated}`);
      setEditing(null);
      await reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не вдалося зберегти');
    } finally {
      setBusy(false);
    }
  };

  const saveNewSpec = async () => {
    if (!product || !newSpec) return;
    const key = newSpec.key.trim();
    const value = newSpec.value.trim();
    // Обидва поля обовʼязкові: порожнє значення сервер розуміє як
    // «прибрати характеристику», тобто додавання нічого б не додало.
    if (!key || !value) {
      setError(text.specBoth);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const result = await editProduct(groupOf(product), 'extra', value, key);
      notify(`${text.saved} ${result.updated}`);
      setNewSpec(null);
      await reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не вдалося зберегти');
    } finally {
      setBusy(false);
    }
  };

  const savePhoto = async (file: File | null) => {
    if (!product) return;
    setBusy(true);
    try {
      const group = groupOf(product);
      // null означає «зняти фото» — це окремий запит, не завантаження.
      const result = file ? await editProductPhoto(group, file) : await removeProductPhoto(group);
      notify(`${text.saved} ${result.updated}`);
      setLoadedSrc('');
      await reload();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Не вдалося зберегти фото');
    } finally {
      setBusy(false);
    }
  };

  const saveColors = async (target: Product, colors: ColorEdit[]) => {
    const result = await editProductColors(groupOf(target), colors);
    notify(`Кольори збережено: ${result.updated}`);
    setActiveColor(0);
    setLoadedSrc('');
    await reload();
  };

  const removeProduct = async () => {
    if (!product) return;
    setDeleteBusy(true);
    setDeleteError(null);
    try {
      const result = await deleteProduct(groupOf(product));
      notify(
        result.hidden > 0 && result.deleted === 0
          ? 'Товар сховано з каталогу: він є в замовленнях, тому з бази не видалявся'
          : `Товар видалено: ${result.deleted}`,
      );
      goBack();
    } catch (err) {
      setDeleteError(err instanceof Error ? err.message : 'Не вдалося видалити товар');
      setDeleteBusy(false);
    }
  };

  const colors = product?.colors ?? [];
  const shownImage = colors[activeColor]?.imageUrl || product?.imageUrl || '';
  const photos = colors.filter((color) => color.imageUrl).map((color) => ({
    url: color.imageUrl as string,
    alt: `${product?.name ?? ''} — ${color.name}`,
  }));
  const viewerItems = photos.length ? photos : shownImage ? [{ url: shownImage, alt: product?.name ?? '' }] : [];

  /** Олівець біля поля — лише менеджерові й лише коли нічого не правлять. */
  const pencil = (field: EditField, label: string) =>
    canEdit && !editing && !newSpec && !editingColors ? (
      <button
        type="button"
        className={styles.pencil}
        onClick={() => {
          setError(null);
          setEditing(field);
        }}
        aria-label={label}
        title={label}
      >
        <EditIcon className={styles.pencilIcon} aria-hidden="true" />
      </button>
    ) : null;

  return (
    <section className={styles.page}>
      <button type="button" className={styles.back} onClick={goBack}>
        <BackIcon className={styles.backIcon} aria-hidden="true" />
        {text.back}
      </button>

      {!product ? (
        <p className={styles.state}>{failed ? text.failed : text.loading}</p>
      ) : (
        <div className={styles.grid}>
          {/* ── Ліворуч: те, що читають ── */}
          <div className={styles.info}>
            {sameField(editing, { kind: 'name' }) ? (
              <InlineField
                value={product.name}
                kind="text"
                busy={busy}
                error={error}
                label={text.editName}
                onSave={(next) => saveField({ kind: 'name' }, next)}
                onCancel={() => setEditing(null)}
              />
            ) : (
              <h1 className={styles.title}>
                {product.name}
                {pencil({ kind: 'name' }, text.editName)}
              </h1>
            )}

            {sameField(editing, { kind: 'price' }) ? (
              <InlineField
                value={String(product.price)}
                kind="price"
                busy={busy}
                error={error}
                label={text.editPrice}
                onSave={(next) => saveField({ kind: 'price' }, next)}
                onCancel={() => setEditing(null)}
              />
            ) : (
              <p className={styles.price}>
                <span className={styles.priceValue}>
                  {product.priceFrom && (language === 'en' ? 'from ' : 'від ')}
                  {product.price.toLocaleString('uk-UA')} ₴
                </span>
                <span className={styles.priceUnit}>{product.priceNote || text.unit}</span>
                {/* Одиниця й кількість варіантів лишилися саме тут: у картці
                    каталогу вони лише додавали сірих рядків. */}
                {(product.variants ?? 0) > 1 && (
                  <span className={styles.priceUnit}>
                    {variantsLabel(product.variants as number, language)}
                  </span>
                )}
                {pencil({ kind: 'price' }, text.editPrice)}
              </p>
            )}

            {sameField(editing, { kind: 'description' }) ? (
              <div className={styles.descEditing}>
                <InlineField
                  value={product.description ?? ''}
                  kind="text"
                  busy={busy}
                  error={error}
                  label={text.editDesc}
                  onSave={(next) => saveField({ kind: 'description' }, next)}
                  onCancel={() => setEditing(null)}
                />
              </div>
            ) : (
              product.description && (
                <p className={styles.description}>
                  {product.description}
                  {pencil({ kind: 'description' }, text.editDesc)}
                </p>
              )
            )}

            {(product.specs.length > 0 || newSpec) && (
              <dl className={styles.specs}>
                {product.specs.map((spec) => {
                  const field: EditField = { kind: 'extra', key: spec.key ?? spec.label };
                  return sameField(editing, field) ? (
                    <div key={spec.key ?? spec.label} className={styles.specRowEditing}>
                      <span className={styles.specLabel}>{spec.label}</span>
                      <InlineField
                        value={spec.value}
                        kind="text"
                        busy={busy}
                        error={error}
                        label={spec.label}
                        compact
                        onSave={(next) => saveField(field, next)}
                        onCancel={() => setEditing(null)}
                      />
                    </div>
                  ) : (
                    <div key={spec.key ?? spec.label} className={styles.specRow}>
                      <dt className={styles.specLabel}>{spec.label}</dt>
                      <dd className={styles.specValue}>
                        {spec.value}
                        {/* Правити можна лише те, що лежить в extra: решта
                            приходить окремими колонками таблиці, і ключа
                            для правки в них немає. */}
                        {spec.key && pencil(field, spec.label)}
                      </dd>
                    </div>
                  );
                })}

                {/* Нова характеристика — два звичайні поля й дві кнопки,
                    як у картці каталогу. Доти значення вписувалося в
                    InlineField, а той закривається, щойно з нього йде
                    фокус: він відкривався з курсором у значенні, і перший
                    же клік у поле назви скасовував увесь рядок — дописати
                    характеристику було неможливо. */}
                {newSpec && (
                  <div
                    className={styles.newSpec}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        void saveNewSpec();
                      }
                      if (e.key === 'Escape') setNewSpec(null);
                    }}
                  >
                    <input
                      className={styles.newSpecKey}
                      value={newSpec.key}
                      onChange={(e) => setNewSpec({ ...newSpec, key: e.target.value })}
                      placeholder={text.specKey}
                      aria-label={text.specKey}
                      disabled={busy}
                      autoFocus
                    />
                    <input
                      className={styles.newSpecKey}
                      value={newSpec.value}
                      onChange={(e) => setNewSpec({ ...newSpec, value: e.target.value })}
                      placeholder={text.specValue}
                      aria-label={text.specValue}
                      disabled={busy}
                    />
                    {error && (
                      <p className={styles.newSpecError} role="alert">
                        {error}
                      </p>
                    )}
                    <div className={styles.newSpecActions}>
                      <button
                        type="button"
                        className={styles.managerBtn}
                        onClick={() => {
                          setNewSpec(null);
                          setError(null);
                        }}
                        disabled={busy}
                      >
                        {text.cancel}
                      </button>
                      <button
                        type="button"
                        className={`${styles.managerBtn} ${styles.managerPrimary}`}
                        onClick={() => void saveNewSpec()}
                        disabled={busy}
                      >
                        {busy ? text.saving : text.save}
                      </button>
                    </div>
                  </div>
                )}
              </dl>
            )}

            {/* ── Дії менеджера ── Стоять під списком: спершу те, що про
                товар, і лише потім те, що з ним можна зробити. */}
            {canEdit && !editing && !newSpec && !editingColors && (
              <div className={styles.managerRow}>
                {!product.description && (
                  <button
                    type="button"
                    className={styles.managerBtn}
                    onClick={() => setEditing({ kind: 'description' })}
                  >
                    <AddIcon className={styles.managerIcon} aria-hidden="true" />
                    {text.addDesc}
                  </button>
                )}
                <button
                  type="button"
                  className={styles.managerBtn}
                  onClick={() => {
                    setError(null);
                    setNewSpec({ key: '', value: '' });
                  }}
                >
                  <AddIcon className={styles.managerIcon} aria-hidden="true" />
                  {text.addSpec}
                </button>
                <button
                  type="button"
                  className={`${styles.managerBtn} ${styles.managerDanger}`}
                  onClick={() => setConfirmDelete(true)}
                >
                  <DeleteIcon className={styles.managerIcon} aria-hidden="true" />
                  {text.remove}
                </button>
              </div>
            )}
          </div>

          {/* ── Праворуч: сам виріб ── Фото без рамки й підкладки: у
              картці коробка потрібна, бо поруч інші картки, а тут воно
              єдине на екрані. */}
          <div className={styles.media}>
            {shownImage ? (
              <button
                type="button"
                className={styles.photoButton}
                onClick={() => setViewerOpen(true)}
                aria-label={text.openPhoto}
              >
                <img
                  className={`${styles.photo} ${loadedSrc === shownImage ? styles.photoReady : ''}`}
                  src={shownImage}
                  alt={colors[activeColor]?.name ?? product.name}
                  onLoad={() => setLoadedSrc(shownImage)}
                  onError={() => setLoadedSrc(shownImage)}
                />
              </button>
            ) : (
              <div className={styles.photoEmpty}>
                <NoImageIcon aria-hidden="true" />
              </div>
            )}

            {canEdit && !editingColors && !editing && !newSpec && (
              <div className={styles.photoActions}>
                <label className={styles.managerBtn}>
                  <EditIcon className={styles.managerIcon} aria-hidden="true" />
                  {text.changePhoto}
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    className={styles.hiddenFile}
                    disabled={busy}
                    onChange={(e) => {
                      const file = e.target.files?.[0] ?? null;
                      // Поле чистимо одразу: інакше той самий файл удруге
                      // не дасть події change і «замінити» не спрацює.
                      e.target.value = '';
                      if (file) savePhoto(file);
                    }}
                  />
                </label>
                {shownImage && (
                  <button
                    type="button"
                    className={styles.managerBtn}
                    onClick={() => savePhoto(null)}
                    disabled={busy}
                  >
                    <DeleteIcon className={styles.managerIcon} aria-hidden="true" />
                    {text.removePhoto}
                  </button>
                )}
                <button
                  type="button"
                  className={styles.managerBtn}
                  onClick={() => setEditingColors(true)}
                >
                  <PaletteIcon className={styles.managerIcon} aria-hidden="true" />
                  {colors.length ? text.editColors : text.addColors}
                </button>
              </div>
            )}

            {editingColors && (
              <div className={styles.colorsEditorWrap}>
                <ColorsEditor
                  product={product}
                  colors={colors}
                  onSave={saveColors}
                  onClose={() => setEditingColors(false)}
                />
              </div>
            )}

            {/* Перемикач — навіть для одного кольору: менеджер додав колір
                із фото, і його мають побачити, а не лише назву в редакторі. */}
            {colors.length > 0 && !editingColors && (
              <div className={styles.colors}>
                <span className={styles.colorsTitle}>{text.colors}</span>
                <div className={styles.colorList}>
                  {colors.map((color, index) => (
                    <button
                      key={color.name + index}
                      type="button"
                      className={`${styles.color} ${index === activeColor ? styles.colorActive : ''}`}
                      onClick={() => setActiveColor(index)}
                      aria-pressed={index === activeColor}
                    >
                      {/* Є фото кольору — мініатюра саме його; інакше кружечок
                          відтінку. */}
                      {color.imageUrl ? (
                        <img
                          className={styles.colorThumb}
                          src={color.imageUrl}
                          alt=""
                          loading="lazy"
                          decoding="async"
                        />
                      ) : (
                        color.hex && (
                          <span className={styles.colorDot} style={{ background: color.hex }} aria-hidden="true" />
                        )
                      )}
                      {color.name}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Майстер із лупою визирає з країв екрана: сторінка про те, як
          виріб влаштований, і хтось, хто його розглядає, тут доречний.
          На телефоні й планшеті його немає — там аркуш, а не сторінка. */}
      <InspectorPeek />

      {/* ── Закріплена кнопка «Купити» ──
          Стоїть унизу вікна весь час, скільки б характеристик не було:
          дочитавши до кінця довгого списку, людина не мусить гортати
          назад, щоб знайти, як замовити. */}
      {product && canOrder && (
        <div className={styles.buyBar}>
          <div className={styles.buyInner}>
            <button
              type="button"
              className={styles.buyButton}
              onClick={buy}
              disabled={!product.inStock}
            >
              {added ? (
                <ApprovedIcon className={styles.buyIcon} aria-hidden="true" />
              ) : canEdit ? (
                <PeopleAddIcon className={styles.buyIcon} aria-hidden="true" />
              ) : (
                <CartIcon className={styles.buyIcon} aria-hidden="true" />
              )}
              {added
                ? 'Додано!'
                : !product.inStock
                  ? 'Немає в наявності'
                  : canEdit
                    ? catalogCopy.addForClient
                    : 'Купити'}
            </button>
          </div>
        </div>
      )}

      {pickFor && <OrderPickerModal product={pickFor} onClose={() => setPickFor(null)} />}

      {confirmDelete && product && (
        <ConfirmDialog
          title={text.removeTitle}
          message={text.removeText}
          confirmLabel={text.removeAction}
          cancelLabel={text.cancel}
          busy={deleteBusy}
          error={deleteError}
          danger
          onConfirm={removeProduct}
          onCancel={() => setConfirmDelete(false)}
        />
      )}

      {viewerOpen && viewerItems.length > 0 && (
        <PhotoViewer
          items={viewerItems}
          index={Math.min(activeColor, viewerItems.length - 1)}
          onIndexChange={setActiveColor}
          onClose={() => setViewerOpen(false)}
          label={product?.name ?? ''}
        />
      )}
    </section>
  );
}
