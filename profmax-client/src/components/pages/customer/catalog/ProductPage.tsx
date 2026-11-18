import {isPublicProductSpec,publicProductText} from '../../../../lib/publicProductContent';
import QdoorsOptions from './QdoorsOptions';
import BulatOptions from './BulatOptions';
import AbwehrOptions from './AbwehrOptions';
import {frezatoGroup,frezatoDecor} from '../../../../lib/frezatoDecor';
import FrezatoDoorPreview from '../../../product/FrezatoDoorPreview';
import StrajOptions from './StrajOptions';
import {modernGroup,modernDecor} from '../../../../lib/modernDecor';
import ModernDoorPreview from '../../../product/ModernDoorPreview';
import { solidDecorPremium } from '../../../../lib/solidDecorPricing';
import { doorPriceBasis } from '../../../../lib/doorPriceBasis';
import { GORGANIA_DECOR_PHOTOS } from '../../../../lib/gorganiaDecorPhotos';
import { formatMoney } from '../../../../lib/money';
import { selectWindowsillDecor } from '../../../../lib/windowsillSelection';
import { useEffect, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import styles from './ProductPage.module.css';
import solidPreview from './SolidDecorPreview.module.css';
import BackIcon from '../../../../assets/icons/back.svg?react';
import NoImageIcon from '../../../../assets/icons/noimage.svg?react';
import EditIcon from '../../../../assets/icons/edit.svg?react';
import AddIcon from '../../../../assets/icons/add.svg?react';
import PaletteIcon from '../../../../assets/icons/color-palette.svg?react';
import DeleteIcon from '../../../../assets/icons/delete.svg?react';
import PhotoViewer, {type ViewerItem} from '../../../shared/PhotoViewer';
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
import ColorSwatches from '../../../product/ColorSwatches';
import SlidePhoto from '../../../product/SlidePhoto';
import DoorPhoto from '../../../product/DoorPhoto';
import CaroDoorPreview from '../../../product/CaroDoorPreview';
import { caroGroup, caroDecor } from '../../../../lib/caroDecor';
import {classicGroup,classicDecor} from '../../../../lib/classicDecor';
import ClassicDoorPreview from '../../../product/ClassicDoorPreview';
import SolidDoorPreview from '../../../product/SolidDoorPreview';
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
import DoorPriceSummary from '../../../product/DoorPriceSummary';
import { doorOffer } from '../../../../lib/doorOffer';
import DoorConfigurator from '../../../product/DoorConfigurator';
import decorStyles from './GrandDecorPilot.module.css';
import sideStyles from './CatalogSideDecors.module.css';
import { API_BASE } from '../../../../lib/api';
import FilmDecorSelector from '../../../product/FilmDecorSelector';
import WindowsillProfile from '../../../product/WindowsillProfile';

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
  const canEdit = user?.role === 'MANAGER' && !id?.startsWith('bulat-');
  // Майстер нічого не замовляє — кнопки в нього немає зовсім, як і в
  // картці каталогу. Менеджер не купує, а докладає позицію в чужу заявку.
  const canOrder = user?.role !== 'WORKER';
  const { add } = useCart();
  const catalogCopy = CATALOG_COPY[language];
  const [pickFor, setPickFor] = useState<Product | null>(null);
  const [added, setAdded] = useState(false);

  const passed = (location.state as { product?: Product } | null)?.product ?? null;
  const [storedProduct, setProduct] = useState<Product | null>(passed);
  const product = storedProduct?.id === id ? storedProduct : null;
  const [verifiedId, setVerifiedId] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const requestKey = `${id}:${attempt}`;
  const [configuredProduct, setConfiguredProduct] = useState<Product | null>(null);
  const [failedRequest, setFailedRequest] = useState<string | null>(null);
  const failed = failedRequest === requestKey;
  const [activeColor, setActiveColor] = useState<number | null>(null);
  const [photoGlassChoice, setPhotoGlassChoice] = useState<{ id: string; value: string } | null>(null);
  const [decorChoice, setDecorChoice] = useState<{ id: string; name: string } | null>(null);
  const [filmChoice, setFilmChoice] = useState<{ id:string; option:string } | null>(null);
  const [viewerIndex, setViewerIndex] = useState<number | null>(null);
  const [failedImage, setFailedImage] = useState<string | null>(null);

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
    // Navigation state is only an initial preview; refresh supplier prices and photos.
    if (!id) return;
    let cancelled = false;
    fetchProduct(id)
      .then((found) => {
        if (!cancelled) {
          if((id.startsWith('bulat-')||id.startsWith('qdoors-'))&&found.id!==id){navigate('/product/'+found.id,{replace:true,state:location.state});return;}
          setProduct(found); setVerifiedId(requestKey);
          if (found.categoryId === 'windowsills' && found.subcategoryId === 'pvc') {
            let saved: string | null = null;
            try { saved = localStorage.getItem('profmax:windowsill-decor:' + found.id); } catch { /* Optional selection memory. */ }
            setActiveColor(Math.max(0, (found.colors ?? []).findIndex(c => c.name === saved)));
          }
        }
      })
      .catch(() => {
        if (!cancelled) setFailedRequest(requestKey);
      });
    return () => {
      cancelled = true;
    };
  }, [id, requestKey]);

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

  const groupOf = (p: Product) => ({ name: p.filmDecorOptions?.find(option => option.id === p.id)?.name ?? p.name, imageUrl: p.imagePath });
  const selectedConfiguration = product?.doorOptions && configuredProduct?.doorOptions === product.doorOptions ? configuredProduct : product?.filmDecorOptions?.some(option => option.id === configuredProduct?.id) ? configuredProduct : null;

  /** Та сама дія, що й кнопка в картці каталогу. */
  const buy = () => {
    if (!product) return;
    if (verifiedId !== requestKey || failed) return;
    if ((product.doorOptions || product.filmDecorOptions) && !selectedConfiguration) return;
    const selectionForOrder = product.categoryId === 'windowsills' && product.subcategoryId === 'pvc' && colors[matchedColor]?.name
      ? selectWindowsillDecor(product, colors[matchedColor].name) : selectedConfiguration;
    if (canEdit) {
      setPickFor(selectionForOrder ?? product);
      return;
    }
    add(selectionForOrder ?? product);
    notify(product.previewOnly ? 'Вибрану комплектацію збережено у відкладених товарах. Це локальна перевірка.' : catalogCopy.addedToOrder);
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

  const allColors = (product?.colors ?? []).map(color => ({ ...color, name: color.name || (product?.doorOptions ? GORGANIA_DECOR_PHOTOS[(color.path || '').split('/').pop() || ''] || '' : '') })).filter(color => !product?.doorOptions || product.doorOptions.decors.some(decor => decor.name === color.name));
  const activePhotoGlass = selectedConfiguration?.doorSelection?.glass ?? (photoGlassChoice?.id === product?.id ? photoGlassChoice?.value : product?.doorOptions?.glass[0]);
  // Gorgania has a photo per decor and glass choice. Other catalogues can have
  // several unnamed images (front, side, dimensions); keep all those entries.
  const colors = product?.doorOptions
    ? Array.from(new Map(allColors.map(color => [color.name, color])).values()).map(color =>
        allColors.find(candidate => candidate.name === color.name && candidate.photoGlass === activePhotoGlass) ?? color)
    : allColors;
  const queryDecor = new URLSearchParams(location.search).get('decor');
  const initialDecor = product?.doorOptions?.decors.some(item=>item.name===queryDecor) ? queryDecor ?? undefined : undefined;
  const pageDecor = decorChoice && decorChoice.id === product?.id ? decorChoice.name : initialDecor;
  const chosenDecor = pageDecor ?? selectedConfiguration?.doorSelection?.decor;
  const defaultColor = product?.imageUrl
    ? colors.findIndex(color => color.imageUrl === product.imageUrl)
    : colors.findIndex(color => color.imageUrl);
  const matchedColor = chosenDecor
    ? colors.findIndex(color => color.name === chosenDecor && color.imageUrl)
    : activeColor ?? defaultColor;
  const missingDecorPhoto = Boolean(chosenDecor && matchedColor < 0);
  const shownImage = product?.filmDecorOptions ? selectedConfiguration?.imageUrl || product.imageUrl : missingDecorPhoto ? '' : colors[matchedColor]?.imageUrl || product?.imageUrl || '';
  const chooseColor = (index: number) => {
    setActiveColor(index);
    const name = colors[index]?.name;
    if (product?.categoryId === 'windowsills' && product.subcategoryId === 'pvc' && name) {
      try { localStorage.setItem('profmax:windowsill-decor:' + product.id, name); } catch { /* Selection remains usable. */ }
    }
    if (product?.doorOptions?.decors.some(item => item.name === name)) setDecorChoice({ id: product.id, name });
  };
  const caro = product ? caroGroup(product.id) : undefined;
  const classic = product ? classicGroup(product.id) : undefined;
  const modern=product?modernGroup(product.id):undefined;
  const frezato=product?frezatoGroup(product.id):undefined;
  // Keep a stable slide for each finish; selecting one updates the same product configuration.
  const renderFinish = (decor:string, url:string) => {
    if (!product) return undefined;
    const props = {productId:product.id,decor,alt:product.name+' — '+decor,onError:()=>setFailedImage(url)};
    return frezato ? (className:string)=><FrezatoDoorPreview {...props} className={className}/>
      : modern ? (className:string)=><ModernDoorPreview {...props} className={className}/>
      : classic ? (className:string)=><ClassicDoorPreview {...props} className={className}/>
      : caro ? (className:string)=><CaroDoorPreview {...props} className={className}/> : undefined;
  };
  const viewerItems: (ViewerItem & {optionId?:string;colorIndex:number})[] = product?.filmDecorOptions ? product.filmDecorOptions.filter(option=>option.image).map(option=>({
    url:API_BASE+option.image,alt:product.name+' — '+option.decor,caption:option.decor,
    optionId:option.id,colorIndex:-1,renderImage:renderFinish(option.decor,API_BASE+option.image),
  })) : colors.flatMap((color,colorIndex)=>color.imageUrl ? [{
    url:color.imageUrl,alt:color.name ? product?.name+' — '+color.name : product?.name,
    caption:color.name,optionId:undefined as string|undefined,colorIndex,
    renderImage:renderFinish(color.name??'',color.imageUrl) ?? (product?.doorOptions?.source.brand==='Terminus Solid'&&color.hex
      ? (className:string)=><SolidDoorPreview src={color.imageUrl!} hex={color.hex} alt={color.name||product.name} className={className} onError={()=>setFailedImage(color.imageUrl!)}/> : undefined),
  }] : []);
  const veneer = caro ?? classic ?? modern ?? frezato;
  const veneerSelected = frezato ? frezato.options.find(option=>option.decor===(chosenDecor??frezato.options[0].decor)) : veneer?.options.find(option=>option.id===selectedConfiguration?.id);
  const veneerPremium = veneerSelected && veneer ? Math.max(0,veneerSelected.price-Math.min(...veneer.options.map(option=>option.price))) : null;
  const sideOptions = product?.filmDecorOptions?.map(item => ({ key:item.id, name:item.decor, swatch:item.swatch ? API_BASE+item.swatch : null, hex:(veneer ? (caroDecor(item.decor)??classicDecor(item.decor)??modernDecor(item.decor)??frezatoDecor(item.decor))?.hex??null : null) as string|null }))
    ?? (product?.doorOptions ? product.doorOptions.decors.map(item => { const photo=colors.find(color => color.name===item.name); return {key:item.name,name:item.name,swatch:photo?.swatchUrl??(photo?.hex ? null : photo?.imageUrl??null),hex:photo?.hex??null}; })
    : product?.categoryId==='doors' ? colors.map((color,index)=>({key:String(index),name:color.name||'Варіант '+(index+1),swatch:color.swatchUrl??color.imageUrl,hex:color.hex})) : []);
  const isQdoors = product?.specs.some(item=>item.label==='Виробник'&&item.value==='Qdoors') ?? false;
  const isBulat = product?.specs.some(item=>item.label==='Виробник'&&item.value==='Bulat Doors') ?? false;
  const isStraj = product?.specs.some(item=>item.label==='Виробник'&&item.value==='Straj') ?? false;
  const isAbwehr = product?.specs.some(item=>item.label==='Виробник'&&item.value==='ABWEHR') ?? false;
  const hasSideDecors = sideOptions.length>0;
  const selectedSide = product?.filmDecorOptions ? (filmChoice?.id===product.id ? filmChoice.option : selectedConfiguration?.id ?? product.id) : product?.doorOptions ? chosenDecor : String(matchedColor);
  const chooseSide = (key:string) => { if (!product) return; if(product.filmDecorOptions) setFilmChoice({id:product.id,option:key}); else if(product.doorOptions) setDecorChoice({id:product.id,name:key}); else chooseColor(Number(key)); };
  const solidPremium = selectedConfiguration?.doorSelection && selectedConfiguration.doorSelection.decor===chosenDecor ? solidDecorPremium(product!, selectedConfiguration.doorSelection) : null;
  const solidPreviewHex = product?.doorOptions?.source.brand === 'Terminus Solid' && chosenDecor ? colors.find(color=>color.name===chosenDecor)?.hex : null;
  const modelImage = product?.filmDecorOptions ? shownImage : product?.imageUrl;
  if (!product?.filmDecorOptions && modelImage && !viewerItems.some(photo => photo.url === modelImage)) {
    viewerItems.unshift({url:modelImage,alt:product?.name,caption:undefined,optionId:undefined,colorIndex:-1,renderImage:undefined});
  }
  const openShownImage = () => {
    // A swatch without a photo has no gallery slide, so use the displayed
    // image rather than assuming that slide and swatch indices coincide.
    const current = viewerItems.findIndex(photo => product?.filmDecorOptions ? photo.optionId===selectedSide : photo.colorIndex === matchedColor && photo.url === shownImage);
    const index = current >= 0 ? current : viewerItems.findIndex(photo => photo.url === shownImage);
    if (index >= 0) setViewerIndex(index);
  };
  const changeViewerImage = (index: number) => {
    setViewerIndex(index);
    const optionId=viewerItems[index]?.optionId;
    if(product?.filmDecorOptions && optionId){setFilmChoice({id:product.id,option:optionId});return;}
    const colorIndex = viewerItems[index]?.colorIndex;
    if (colorIndex !== undefined && (colorIndex >= 0 || !product?.doorOptions)) chooseColor(colorIndex);
  };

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
    <section className={`${styles.page} ${product?.doorOptions || product?.filmDecorOptions ? styles.configurationPage : ''} ${hasSideDecors ? sideStyles.page : ''} ${(isBulat || isQdoors) ? styles.bulatPage : ''}`}>
      <button type="button" className={styles.back} onClick={goBack}>
        <BackIcon className={styles.backIcon} aria-hidden="true" />
        {text.back}
      </button>

      {failed && <div className={styles.state} role="alert"><p>{text.failed}</p><button type="button" className={styles.managerBtn} onClick={() => setAttempt((value) => value + 1)}>{language === 'en' ? 'Try again' : 'Спробувати ще раз'}</button> <button type="button" className={styles.managerBtn} onClick={() => navigate('/catalog/doors/interior')}>{text.toCatalog}</button></div>}
      {!product ? (
        !failed && <p className={styles.state} role="status">{text.loading}</p>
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
                {product.filmDecorOptions ? selectedConfiguration?.name ?? product.name : product.name}
                {pencil({ kind: 'name' }, text.editName)}
              </h1>
            )}

            {product.filmDecorOptions ? (
              <FilmDecorSelector key={product.id} product={product} onChange={setConfiguredProduct} selectedOption={filmChoice?.id===product.id ? filmChoice.option : undefined} hidePicker />
            ) : product.doorOptions ? (
              <DoorConfigurator hideDecor key={product.id} product={product} onChange={setConfiguredProduct} selectedDecor={pageDecor} onGlassChange={value => setPhotoGlassChoice({ id: product.id, value })} onDecorChange={name => setDecorChoice({ id: product.id, name })} />
            ) : sameField(editing, { kind: 'price' }) ? (
              <InlineField
                value={String(product.price)}
                kind="price"
                busy={busy}
                error={error}
                label={text.editPrice}
                onSave={(next) => saveField({ kind: 'price' }, next)}
                onCancel={() => setEditing(null)}
              />
            ) : !canEdit && doorOffer(product) ? (
              <DoorPriceSummary product={product} detailed />
            ) : (
              <p className={styles.price}>
                <span className={styles.priceValue}>
                  {product.priceFrom && (language === 'en' ? 'from ' : 'від ')}
                  {formatMoney(product.price, product.currency)}
                </span>
                <span className={styles.priceUnit}>{(doorPriceBasis(product, language === 'en') ?? product.priceNote) || text.unit}</span>
                {/* Одиниця й кількість варіантів лишилися саме тут: у картці
                    каталогу вони лише додавали сірих рядків. */}
                {(product.variants ?? 0) > 1 && (
                  <span className={styles.priceUnit}>
                    {variantsLabel(product.variants as number, language)}
                  </span>
                )}
                {product.currency !== 'USD' && pencil({ kind: 'price' }, text.editPrice)}
              </p>
            )}

            {isQdoors && <QdoorsOptions key={product.id} product={product}/>}
            {isBulat && <BulatOptions key={product.id} product={product} />}
            {isStraj && <StrajOptions key={product.id} product={product} />}
            {isAbwehr && <AbwehrOptions key={product.id} product={product} />}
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
                  {product.doorOptions?.source.brand==='Terminus Solid' ? 'Міжкімнатні двері Solid. Оберіть декор, відкривання та кромку. Ціна за полотно; коробка, лиштва, добір і фурнітура — окремо.' : publicProductText(product.description)}
                  {pencil({ kind: 'description' }, text.editDesc)}
                </p>
              )
            )}

            {!product.doorOptions && (product.specs.length > 0 || newSpec) && (
              <dl className={styles.specs}>
                {(product.filmDecorOptions ? selectedConfiguration?.specs ?? product.specs : product.specs).filter(isPublicProductSpec).filter(spec=>!['Група Bulat','Група Qdoors'].includes(spec.label)).map((spec) => {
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
                    {/* Назва й значення — в один рядок, як у формі нового
                        товару: так вони й читаються парою «що — яке». */}
                    <div className={styles.newSpecRow}>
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
                    </div>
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
            <WindowsillProfile name={product.name} />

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
            <div className={hasSideDecors ? sideStyles.preview : sideStyles.passthrough}>
            {shownImage && failedImage !== shownImage ? (
              <button
                type="button"
                className={styles.photoButton}
                onClick={openShownImage}
                aria-label={text.openPhoto}
              >
                {/* Гортання в бік вибраного кольору (SlidePhoto): старе фото
                    стоїть, доки нове не завантажиться, — без порожнього кадру. */}
                {product.categoryId === 'doors' || product.doorOptions ? <span className={`${styles.doorPhotoStage} ${product.doorOptions?.source.brand==='Terminus Solid' || veneer ? solidPreview.preview : ''}`}>{product.doorOptions?.source.brand==='Terminus Solid' ? <SolidDoorPreview src={shownImage} alt={product.name} hex={solidPreviewHex} className={styles.photoImg} onError={()=>setFailedImage(shownImage)}/> : frezato ? <FrezatoDoorPreview productId={product.id} decor={veneerSelected?.decor??product.filmDecor} alt={product.name} className={styles.photoImg} onError={()=>setFailedImage(shownImage)}/> : modern ? <ModernDoorPreview productId={product.id} decor={veneerSelected?.decor??product.filmDecor} alt={product.name} className={styles.photoImg} onError={()=>setFailedImage(shownImage)}/> : classic ? <ClassicDoorPreview productId={product.id} decor={veneerSelected?.decor??product.filmDecor} alt={product.name} className={styles.photoImg} onError={()=>setFailedImage(shownImage)}/> : caro ? <CaroDoorPreview productId={product.id} decor={veneerSelected?.decor ?? product.filmDecor} alt={product.name} className={styles.photoImg} onError={()=>setFailedImage(shownImage)}/> : <DoorPhoto src={shownImage} alt={product.filmDecorOptions ? `Фото моделі: ${product.filmDecorOptions[0].name}` : product.name} className={styles.photoImg} onError={() => setFailedImage(shownImage)} />}</span> : <SlidePhoto
                  src={shownImage}
                  alt={colors[matchedColor]?.name || product.name}
                  index={matchedColor}
                  imgClassName={styles.photoImg}
                  preload={colors.map((c) => c.imageUrl).filter((u): u is string => !!u)}
                />}
              </button>
            ) : (
              <div className={styles.photoEmpty} role="img" aria-label="Фото недоступне">
                {missingDecorPhoto ? <p>Фото декору «{chosenDecor}» уточнюється</p> : <NoImageIcon aria-hidden="true" />}
              </div>
            )}
            {veneer && <p className={styles.imageNote}>{veneerSelected?.photo ? (frezato ? 'Зображення моделі' : 'Фото виробника') : frezato?'Візуалізація кольору':'Візуалізація шпону'}: {veneerSelected?.decor??product.filmDecor}. {veneerSelected?.photoVariant && <> Варіант на фото: {veneerSelected.photoVariant}.</>} Відтінок і фактуру звіряйте за фізичним зразком.{(caroDecor(veneerSelected?.decor??product.filmDecor)??classicDecor(veneerSelected?.decor??product.filmDecor)??modernDecor(veneerSelected?.decor??product.filmDecor)??frezatoDecor(veneerSelected?.decor??product.filmDecor))?.textureConfirmed===false ? ' Фабричне фото цього зразка ще не підтверджено; показаний орієнтовний тон.' : ''}</p>}
            {product.doorOptions && !frezato && shownImage && <p className={styles.imageNote}>{!chosenDecor && product.doorOptions.source.brand==='Terminus Solid' ? 'Фото ілюструє модель. Оберіть декор.' : colors[matchedColor]?.visualization ? `Візуалізація декору: ${chosenDecor || colors[matchedColor]?.name}. Відтінок уточнюйте за фізичним зразком.` : colors[matchedColor]?.photoVariant ? `На фото: ${colors[matchedColor].photoVariant}.` : chosenDecor ? `Фото декору: ${chosenDecor}` : 'Фото ілюструє модель. Оберіть декор.'}</p>}

            {hasSideDecors && <fieldset className={sideStyles.palette}><legend>{(isAbwehr || isStraj || isBulat || isQdoors) ? 'Фото' : language==='en' ? 'Decor' : 'Декор'}</legend>
              <div className={decorStyles.grid+' '+(sideOptions.length>8 ? decorStyles.scrollable : '')}>
                {sideOptions.map(item=><label className={decorStyles.tile} key={item.key} title={item.name}>
                  <input type="radio" name="catalog-side-decor" aria-label={item.name} checked={selectedSide===item.key} onChange={()=>chooseSide(item.key)}/>
                  {item.swatch ? <img src={item.swatch} alt=""/> : <i className={sideStyles.sample} style={{backgroundColor:item.hex??'var(--stage)'}} aria-hidden="true"/>}
                  <span>{item.name}</span>
                </label>)}
              </div>
              {veneerPremium!==null && <p className={decorStyles.hint} role="status"><strong>{veneerPremium>0 ? `Доплата за декор +${formatMoney(veneerPremium,product.currency)}` : 'Без доплати'}</strong></p>}
              {solidPremium !== null && <p className={decorStyles.hint} role="status"><strong>{solidPremium>0 ? `Доплата за декор +${formatMoney(solidPremium, product.currency)}` : 'Без доплати'}</strong></p>}
            </fieldset>}
            </div>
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
            {colors.length > 0 && !editingColors && !hasSideDecors && (
              <div className={styles.colors}>
                <span className={styles.colorsTitle}>{product.doorOptions ? (language === 'en' ? 'Decor photos' : 'Фото декорів') : text.colors}</span>
                {/* Квадратики з фото фактури, без підпису й без обводки. */}
                <ColorSwatches colors={colors} active={matchedColor} onSelect={chooseColor} />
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
              disabled={verifiedId !== requestKey || failed || !product.inStock || Boolean((product.doorOptions || product.filmDecorOptions) && !selectedConfiguration)}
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
                : failed ? 'Дані не оновлено'
                : verifiedId !== requestKey ? 'Оновлюємо дані…'
                : (isAbwehr || isBulat || isQdoors) ? 'Додати базове виконання до заявки'
                : !product.inStock
                  ? 'Немає в наявності'
                  : canEdit
                    ? (language === 'en' ? 'Add to a request' : 'Додати до заявки')
                    : 'Додати до заявки'}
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

      {viewerIndex !== null && viewerItems.length > 0 && (
        <PhotoViewer
          items={viewerItems}
          index={Math.min(viewerIndex, viewerItems.length - 1)}
          onIndexChange={changeViewerImage}
          onClose={() => setViewerIndex(null)}
          label={product?.name ?? ''}
        />
      )}
    </section>
  );
}
