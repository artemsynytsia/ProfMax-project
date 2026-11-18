import DoorImageViewer from './DoorImageViewer';
import './doorImageViewer.css';
import { doorPriceBasis } from '../../../../lib/doorPriceBasis';
import NextCatalogPage from './NextCatalogPage';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router-dom';
import { createPortal } from 'react-dom';
import { useLanguage } from '../../../../context/LanguageContext';
import { useUser } from '../../../../hooks/useUser';
import { useScrollLock } from '../../../../hooks/useScrollLock';
import DoorCatalogPhoto from './DoorCatalogPhoto';
import DoorPriceSummary from '../../../product/DoorPriceSummary';
import { formatMoney } from '../../../../lib/money';
import { doorModelLink } from '../../../../lib/doorModelLink';
import CategoryTabs from './CategoryTabs';
import SubcategoryTabs from './SubcategoryTabs';
import SortSelect from './SortSelect';
import ScrollTopButton from './ScrollTopButton';
import { CATALOG_COPY, subcategoryLabel } from './Catalog.copy';
import { useDoorModels } from './useDoorModels';
import { FINISHES, brandOf, finishOf, groupDoors, matchesDoor, spec } from './doorCatalog.model';
import type { DoorFilters, DoorModel } from './doorCatalog.model';
import type { CatalogCategory } from './catalog.taxonomy';
import type { SortOption } from '../../../../type/catalog';
import styles from './DoorCatalog.module.css';

const FILTER_KEYS = ['brand', 'finish', 'glass', 'min', 'max', 'collection', 'use', 'thermal', 'series'];
const views = new Map<string, { limit: number; scrollY: number; at: number }>();
const COPY = {
  uk: { filters: 'Фільтри', reset: 'Скинути', price: 'Ціна, ₴', from: 'Від', to: 'До', apply: 'Застосувати', brand: 'Виробник', finish: 'Покриття', glass: 'Скло', solid: 'Глухі', glazed: 'Зі склом', subtitle: 'Оберіть модель, а виконання уточніть у картці', models: 'Моделей', choose: 'Обрати виконання', details: 'Детальніше', noPhoto: 'Фото уточнюється', loading: 'Завантажуємо моделі…', error: 'Не вдалося завантажити каталог.', retry: 'Спробувати ще', empty: 'За цими фільтрами моделей немає', close: 'Закрити', variant: 'Виконання', open: 'Відкрити обране виконання', colors: 'Кольори', perLeaf: 'за полотно', unknown: 'Покриття та доступність уточнюйте у менеджера', photo: 'Фото ілюструє модель. Колір та скло можуть відрізнятися.', minError: 'Ціна «від» не може перевищувати ціну «до».', active: 'Обрані фільтри', preview: 'від', variations: 'виконань', catalog: 'Каталог', doors: 'Двері' },
  en: { filters: 'Filters', reset: 'Reset', price: 'Price, ₴', from: 'From', to: 'To', apply: 'Apply', brand: 'Manufacturer', finish: 'Finish', glass: 'Glass', solid: 'Solid', glazed: 'With glass', subtitle: 'Choose a model, then select its finish', models: 'Models', choose: 'Choose a variant', details: 'View details', noPhoto: 'Photo on request', loading: 'Loading models…', error: 'Could not load the catalogue.', retry: 'Try again', empty: 'No models match these filters', close: 'Close', variant: 'Variant', open: 'View selected variant', colors: 'Colours', perLeaf: 'per door leaf', unknown: 'Confirm finish and availability with our team', photo: 'Model illustration. Colour and glass may vary.', minError: 'Minimum price must not exceed maximum price.', active: 'Selected filters', preview: 'from', variations: 'variants', catalog: 'Catalogue', doors: 'Doors' },
};
type Copy = typeof COPY.uk;
function countLabel(count: number, english: boolean) {
  if (english) return `${count} ${count === 1 ? 'variant' : 'variants'}`;
  const last = count % 10, tens = count % 100;
  return `${count} ${tens >= 11 && tens <= 14 ? 'виконань' : last === 1 ? 'виконання' : last >= 2 && last <= 4 ? 'виконання' : 'виконань'}`;
}
function Photo({ src, name }: { src: string; name: string }) {
  const [failed, setFailed] = useState(false);
  return src && !failed ? <DoorCatalogPhoto src={src} alt={name} onError={() => setFailed(true)} /> : <span className={styles.noPhoto}>◇</span>;
}

function VariantPicker({ model, close, copy }: { model: DoorModel; close: () => void; copy: Copy }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [selected, setSelected] = useState(model.primary.id);
  const [photoOpen, setPhotoOpen] = useState(false);
  const photoTrigger = useRef<HTMLButtonElement>(null);
  const restoreFocus = useRef(false);
  const product = model.products.find(p => p.id === selected)!;
  useScrollLock(true);
  useLayoutEffect(() => {
    if (photoOpen) return;
    const element = dialog.current!;
    element.showModal();
    if (restoreFocus.current) photoTrigger.current?.focus({preventScroll:true});
    return () => element.close();
  }, [photoOpen]);
  const image = product.imageUrl || model.image;
  if (photoOpen) return <DoorImageViewer label={product.name} items={[{url:image, alt:product.name}]} index={0} onIndexChange={()=>{}} onClose={() => setPhotoOpen(false)} />;
  return createPortal(<dialog ref={dialog} className={styles.dialog} onCancel={close} aria-labelledby="variant-title" onClick={e => { if (e.target === e.currentTarget) close(); }}>
    <button className={styles.close} type="button" onClick={close} aria-label={copy.close}>×</button>
    <div className={styles.picker}>
      {image ? <button ref={photoTrigger} type="button" className={styles.pickerPhoto+' door-image-trigger'} aria-label={(copy === COPY.en ? 'Enlarge photo: ' : 'Збільшити фото: ')+product.name} onClick={() => { restoreFocus.current = true; setPhotoOpen(true); }}>
        <Photo key={image} src={image} name={product.name} />
      </button> : <div className={styles.pickerPhoto}>{copy.noPhoto}</div>}
      <div className={styles.pickerBody}>
        <p className={styles.brand}>{model.brand}</p><h2 id="variant-title">{model.name}</h2>
        <fieldset className={styles.variantList}><legend>{copy.variant}</legend>
          {model.products.map(p => <label key={p.id} className={styles.variant}>
            <input type="radio" name="door-variant" value={p.id} checked={selected === p.id} onChange={() => setSelected(p.id)} />
            <span>{spec(p, 'Виконання') || p.name}</span><strong>{formatMoney(p.price, p.currency)}</strong>
          </label>)}
        </fieldset>
        <p className={styles.unit}>{doorPriceBasis(product, copy === COPY.en) ?? product.priceNote}</p>
        <p className={styles.photoNote}>{copy.photo}</p>
        <Link className={styles.primary} to={`/product/${product.id}`} onClick={close}>{copy.open} →</Link>
      </div>
    </div>
  </dialog>, document.body);
}

function ModelCard({ model, copy, english, choose }: { model: DoorModel; copy: Copy; english: boolean; choose: () => void }) {
  const location = useLocation();
  const origin = { catalogReturn: location.pathname + location.search };
  const product = model.primary;
  const finish = FINISHES.find(f => f.value === finishOf(product));
  const [photoOpen, setPhotoOpen] = useState(false);
  const multiple = model.products.length > 1;
  return <article className={styles.card}>
    {model.image ? <button type="button" className={styles.photo+' door-image-trigger door-image-trigger--list'} aria-label={(english ? 'Enlarge photo: ' : 'Збільшити фото: ')+model.name} onClick={() => setPhotoOpen(true)}>
      <Photo key={model.image} src={model.image} name={model.name} />
    </button> : <span className={styles.photo}>{copy.noPhoto}</span>}
    {photoOpen && <DoorImageViewer label={model.name} items={[{url:model.image,alt:model.name}]} index={0} onIndexChange={()=>{}} onClose={()=>setPhotoOpen(false)} />}
    <div className={styles.cardBody}>
      <p className={styles.brand}>{product.nsdPrices ? `НСД · ${spec(product, 'Колекція')}` : model.brand || (finish ? english ? finish.en : finish.uk : '')}</p>
      <h2><Link to={doorModelLink(product.id)} state={origin}>{model.name}</Link></h2>
      <div className={styles.meta}>
        {finish && <span>{english ? finish.en : finish.uk}</span>}
        {multiple && <span>{countLabel(model.products.length, english)}</span>}
      </div>
      {product.priceUnavailable ? <div className={styles.price}><strong>{english ? 'Price on request' : 'Ціна за запитом'}</strong></div> : (product.doorOptions || product.nsdPrices) ? <DoorPriceSummary product={product} /> : <div className={styles.price}><strong>{(model.priceFrom || model.brand==='ABWEHR') && <small>{copy.preview} </small>}{formatMoney(model.price, product.currency)}</strong><span>{doorPriceBasis(product, english) ?? product.priceNote}</span></div>}
      {multiple && !['Bulat Doors','Qdoors'].includes(model.brand) ? <button className={styles.primary} onClick={choose} type="button">{copy.choose} →</button> : <Link className={styles.primary} to={doorModelLink(product.id)} state={origin}>{copy.details} →</Link>}
    </div>
  </article>;
}

export default function DoorCatalog({ category, subcategory, query, sort }: { category: CatalogCategory; subcategory: string; query: string; sort: SortOption }) {
  const entrance = subcategory === 'entrance';
  const { user } = useUser();
  const { language } = useLanguage();
  const copy = COPY[language];
  const [params, setParams] = useSearchParams();
  const [attempt, setAttempt] = useState(0);
  const { products, loading, error } = useDoorModels(subcategory, query, sort, attempt);
  const [picker, setPicker] = useState<DoorModel | null>(null);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const filters: DoorFilters = { brands: params.getAll('brand'), finishes: params.getAll('finish'), glass: params.getAll('glass'), min: params.get('min') ?? '', max: params.get('max') ?? '', collections: params.getAll('collection') };
  const [draftMin, setDraftMin] = useState(filters.min);
  const [draftMax, setDraftMax] = useState(filters.max);
  const [priceError, setPriceError] = useState(false);
  const priceSource = `${filters.min}|${filters.max}`;
  const [shownPriceSource, setShownPriceSource] = useState(priceSource);
  if (shownPriceSource !== priceSource) {
    setShownPriceSource(priceSource); setDraftMin(filters.min); setDraftMax(filters.max); setPriceError(false);
  }
  const brands = useMemo(() => [...new Set(products.map(brandOf).filter(Boolean))].sort((a, b) => a.localeCompare(b)), [products]);
  const uses = params.get('use') ?? '';
  const thermal = params.get('thermal') === '1';
  const series = params.get('series') ?? '';
  const entranceProducts = products.filter(p => !entrance || ((!uses || spec(p,'Застосування').split(' / ').includes(uses)) && (!thermal || spec(p,'Терморозрив')==='Так') && (!series || spec(p,'Серія')===series)));
  let models = groupDoors(entranceProducts.filter(p => matchesDoor(p, filters)));
  if (sort === 'price_asc' || sort === 'price_desc') models = models.sort((a, b) => Number(!!a.primary.priceUnavailable) - Number(!!b.primary.priceUnavailable) || (sort === 'price_asc' ? a.price - b.price : b.price - a.price));
  const collections = [...new Set(products.filter(product => !filters.brands.length || filters.brands.includes(brandOf(product))).map(product => spec(product,'Колекція')).filter(Boolean))].sort((a,b)=>a.localeCompare(b));
  const identity = `${subcategory}|${query}|${sort}|${params.toString()}`;
  const [openedAt] = useState(() => Date.now());
  const saved = views.get(identity);
  const savedLimit = saved && openedAt - saved.at < 86400000 ? saved.limit : 18;
  const [pagination, setPagination] = useState({ identity, limit: savedLimit });
  const limit = pagination.identity === identity ? pagination.limit : savedLimit;
  const restored = useRef('');
  const restoring = useRef(false);
  const leaving = useRef(false);
  const catalogUrl = window.location.pathname + window.location.search;
  const saveView = () => {
    if (loading || error || restoring.current || leaving.current) return;
    if (window.location.pathname + window.location.search !== catalogUrl) return;
    if (views.size > 20) views.delete(views.keys().next().value!);
    views.set(identity, { limit, scrollY: window.scrollY, at: Date.now() });
  };
  useLayoutEffect(() => {
    if (loading || error || restored.current === identity) return;
    const previous = views.get(identity);
    restoring.current = true;
    const restore = () => {
      if (previous && Date.now() - previous.at < 86400000) {
        window.scrollTo({ top: previous.scrollY, left: 0, behavior: 'instant' });
      }
    };
    restore();
    // Run after parent layout effects and the browser's POP restoration too.
    // Until then, do not replace the saved position with a temporary zero.
    let secondFrame = 0;
    const firstFrame = window.requestAnimationFrame(() => {
      restore();
      secondFrame = window.requestAnimationFrame(() => {
        restore();
        restored.current = identity;
        restoring.current = false;
      });
    });
    return () => {
      window.cancelAnimationFrame(firstFrame);
      window.cancelAnimationFrame(secondFrame);
      restoring.current = false;
    };
  }, [loading, error, identity]);
  useEffect(() => {
    if (loading || error) return;
    const save = () => saveView();
    window.addEventListener('scroll', save, { passive: true });
    return () => window.removeEventListener('scroll', save);
  }, [identity, limit, loading, error, catalogUrl]);
  const activeCount = filters.brands.length + filters.finishes.length + filters.glass.length + (filters.collections?.length ?? 0) + Number(filters.min !== '' || filters.max !== '') + Number(Boolean(uses)) + Number(thermal) + Number(Boolean(series));
  function update(key: string, values: string[]) {
    const next = new URLSearchParams(params); next.delete(key); values.forEach(v => next.append(key, v)); setParams(next, { replace: true });
  }
  function toggle(key: string, value: string) {
    const values = params.getAll(key); update(key, values.includes(value) ? values.filter(v => v !== value) : [...values, value]);
  }
  function reset() { const next = new URLSearchParams(params); FILTER_KEYS.forEach(k => next.delete(k)); setParams(next, { replace: true }); setDraftMin(''); setDraftMax(''); setPriceError(false); }
  const title = subcategoryLabel(CATALOG_COPY[language], 'doors', subcategory);
  const heading = language === 'uk' && ['interior','entrance'].includes(subcategory) ? entrance ? 'Вхідні двері' : 'Міжкімнатні двері' : title;
  const chips = [
    ...(filters.collections ?? []).map(v => ({ key: 'collection', value: v, label: v })),
    ...filters.brands.map(v => ({ key: 'brand', value: v, label: v })),
    ...filters.finishes.map(v => ({ key: 'finish', value: v, label: FINISHES.find(f => f.value === v)?.[language] ?? v })),
    ...filters.glass.map(v => ({ key: 'glass', value: v, label: v === 'solid' ? copy.solid : copy.glazed })),
  ];
  return <div className={styles.page} onClickCapture={event => {
    const link = (event.target as Element).closest('a[href]');
    if (!link || event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const destination = new URL(link.getAttribute('href')!, window.location.href);
    if (destination.origin === window.location.origin && destination.pathname.startsWith('/product/')) {
      saveView();
      leaving.current = true;
    }
  }}>
    <nav className={styles.categories} aria-label={copy.catalog}><CategoryTabs variant="page" activeCategory="doors" /></nav>
    <nav className={styles.subcategories} aria-label={copy.doors}><SubcategoryTabs category={category} activeSubcategory={subcategory} /></nav>
    <div className={styles.breadcrumb}><Link to="/catalog">{copy.catalog}</Link><span>/</span>{copy.doors}<span>/</span>{title}</div>
    <header className={styles.heading}><h1>{heading}</h1><p>{copy.subtitle}</p>{user?.role === 'MANAGER' && <Link className={styles.manageLink} to="/catalog/doors/interior?view=manage">{language === 'en' ? 'Manage products' : 'Керувати товарами'} →</Link>}</header>
    {entrance && brands.length > 0 && <nav className={styles.manufacturers} aria-label={copy.brand}>{['',...brands].map(brand=><button type="button" key={brand||'all'} aria-pressed={brand ? filters.brands.length===1 && filters.brands[0]===brand : filters.brands.length===0} onClick={()=>{const next=new URLSearchParams(params);next.delete('brand');next.delete('series');next.delete('collection');next.delete('q');if(brand)next.set('brand',brand);setParams(next,{replace:true});}}>{brand ? language==='uk' ? ({Straj:'Straj',ABWEHR:'Abwehr'} as Record<string,string>)[brand]||brand : brand : language==='en'?'All manufacturers':'Усі виробники'}</button>)}</nav>}
    <div className={styles.layout}>
      <aside className={styles.sidebar}>
        <div className={styles.filterHeader}><h2 className={styles.filterTitle}>{copy.filters}</h2><button type="button" className={styles.filterToggle} aria-expanded={filtersOpen} aria-controls="door-filters" onClick={() => setFiltersOpen(!filtersOpen)}>{copy.filters}{activeCount > 0 ? ` (${activeCount})` : ''}<span aria-hidden="true">☷</span></button><button type="button" className={styles.reset} onClick={reset}>{copy.reset}</button></div>
        <div id="door-filters" className={`${styles.filterBody} ${filtersOpen ? styles.filterBodyOpen : ''}`}>
          <form className={styles.filterSection} onSubmit={e => { e.preventDefault(); if (draftMin && draftMax && Number(draftMin) > Number(draftMax)) { setPriceError(true); return; } setPriceError(false); const next = new URLSearchParams(params); for (const [key, value] of [['min', draftMin], ['max', draftMax]]) { if (value) next.set(key, value); else next.delete(key); } setParams(next, { replace: true }); }}>
            <h2>{copy.price}</h2><div className={styles.priceInputs}><label><span>{copy.from}</span><input type="number" min="0" step="any" inputMode="decimal" value={draftMin} onChange={e => setDraftMin(e.target.value)} /></label><label><span>{copy.to}</span><input type="number" min="0" step="any" inputMode="decimal" value={draftMax} onChange={e => setDraftMax(e.target.value)} /></label></div>
            <button type="submit" className={styles.apply}>{copy.apply}</button>{priceError && <p role="alert" className={styles.error}>{copy.minError}</p>}
          </form>
          {brands.length > 0 && <fieldset className={styles.filterSection}><legend>{copy.brand}</legend>{brands.map(brand => <label className={styles.check} key={brand}><input type="checkbox" checked={filters.brands.includes(brand)} onChange={() => toggle('brand', brand)} />{brand}</label>)}</fieldset>}
          {collections.length > 0 && <fieldset className={styles.filterSection}><legend>{language === 'en' ? 'Collection' : 'Колекція'}</legend><select aria-label={language === 'en' ? 'Collection' : 'Колекція'} value={filters.collections?.[0] ?? ''} onChange={event => update('collection',event.target.value?[event.target.value]:[])}><option value="">{language === 'en' ? 'All collections' : 'Усі колекції'}</option>{collections.map(value=><option key={value}>{value}</option>)}</select></fieldset>}
          {!entrance && <fieldset className={styles.filterSection}><legend>{copy.finish}</legend>{FINISHES.map(finish => <label className={styles.check} key={finish.value}><input type="checkbox" checked={filters.finishes.includes(finish.value)} onChange={() => toggle('finish', finish.value)} />{finish[language]}</label>)}</fieldset>}
          <fieldset className={styles.filterSection}><legend>{copy.glass}</legend>{[['solid', copy.solid], ['glass', copy.glazed]].map(([value, label]) => <label className={styles.check} key={value}><input type="checkbox" checked={filters.glass.includes(value)} onChange={() => toggle('glass', value)} />{label}</label>)}</fieldset>
          {entrance && <>
            <fieldset className={styles.filterSection}><legend>Призначення</legend><select aria-label="Призначення" value={uses} onChange={e=>update('use',e.target.value?[e.target.value]:[])}><option value="">Усі</option><option value="У квартиру">У квартиру</option><option value="На вулицю">На вулицю</option><option value="Холодний тамбур">Холодний тамбур</option><option value="Технічні">Технічні</option><option value="Комерційні">Комерційні</option></select></fieldset>
            <fieldset className={styles.filterSection}><legend>Комплектація</legend><select aria-label="Комплектація" value={series} onChange={e=>update('series',e.target.value?[e.target.value]:[])}><option value="">Усі комплектації</option>{[...new Set(products.filter(p=>!filters.brands.length||filters.brands.includes(brandOf(p))).map(p=>spec(p,'Серія')).filter(Boolean))].sort().map(v=><option key={v}>{v}</option>)}</select></fieldset>
            <label className={styles.check}><input type="checkbox" checked={thermal} onChange={()=>update('thermal',thermal?[]:['1'])}/>З терморозривом</label>
          </>}
        </div>
      </aside>
      <main className={styles.results}>
        <div className={styles.toolbar}><p aria-live="polite">{loading ? copy.loading : `${copy.models}: ${models.length}`}</p><SortSelect value={sort} onChange={next => update('sort', next === 'popular' ? [] : [next])} /></div>
        {filters.brands.includes('Гранд') && <p className={styles.photoNote}>Гранд. Ціни «від» — орієнтири серій; конкретну модель і комплектацію потрібно прорахувати окремо.</p>}
        {activeCount > 0 && <div className={styles.chips} aria-label={copy.active}>{chips.map(chip => <button type="button" key={`${chip.key}:${chip.value}`} onClick={() => toggle(chip.key, chip.value)}>{chip.label}<span aria-hidden="true">×</span></button>)}{(filters.min || filters.max) && <button type="button" onClick={() => { const next = new URLSearchParams(params); next.delete('min'); next.delete('max'); setParams(next, { replace: true }); }}>{filters.min || '0'}–{filters.max || '∞'} ₴ ×</button>}</div>}
        {loading ? <div className={styles.grid} aria-busy="true">{Array.from({ length: 6 }, (_, i) => <div className={styles.skeleton} key={i} />)}</div> : error ? <div className={styles.state} role="alert"><p>{copy.error}</p><button className={styles.apply} onClick={() => setAttempt(a => a + 1)}>{copy.retry}</button></div> : !models.length ? <div className={styles.state}><h2>{copy.empty}</h2>{activeCount > 0 && <button className={styles.apply} onClick={reset}>{copy.reset}</button>}</div> : <>
          <div className={styles.grid}>{models.slice(0, limit).map(model => <ModelCard key={model.key} model={model} copy={copy} english={language === 'en'} choose={() => setPicker(model)} />)}</div>
          {models.length > limit && <NextCatalogPage key={identity + limit} className={styles.loadMore} onMore={() => setPagination({ identity, limit: limit + 18 })}>{CATALOG_COPY[language].loadMore}</NextCatalogPage>}
        </>}
      </main>
    </div>
    <ScrollTopButton label={CATALOG_COPY[language].scrollTop} />
    {picker && <VariantPicker key={picker.key} model={picker} close={() => setPicker(null)} copy={copy} />}
  </div>;
}
