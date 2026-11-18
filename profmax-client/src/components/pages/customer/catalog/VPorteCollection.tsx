import VPorteDoorPreview, {hasVporteGlassProfile} from '../../../product/VPorteDoorPreview';
import PhotoViewer from '../../../shared/PhotoViewer';
import fullPhotoPaths from './vporteFullPhotos.json';
import { useState } from 'react';
import { Link, Navigate, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import catalog from '../../../../data/vporte.json';
import CategoryTabs from './CategoryTabs';
import SubcategoryTabs from './SubcategoryTabs';
import { findCategory } from './catalog.taxonomy';
import catalogStyles from './DoorCatalog.module.css';
import './vporte.css';
import decorStyles from './GrandDecorPilot.module.css';
import vpDecor from './VPorteDecor.module.css';

const decors = [
  { code:'9010', name:'Білий', hex:'#f1ece1' },
  { code:'9001', name:'Кремовий', hex:'#e9e0d2' },
  { code:'1013', name:'Перлинний', hex:'#e3d9c6' },
  { code:'1015', name:'Слонова кістка', hex:'#dfc9a5' },
  { code:'7035', name:'Світло-сірий', hex:'#c5c7c4' },
  { code:'7044', name:'Шовково-сірий', hex:'#b7b3a8' },
  { code:'7016', name:'Антрацит', hex:'#383e42' },
  { code:'9005', name:'Чорний', hex:'#14171c' },
];

const money = (value: number) => new Intl.NumberFormat('uk-UA', { style: 'currency', currency: 'UAH', maximumFractionDigits: 0 }).format(value);
const family = (name: string) => name.replace(/\s+\d+$/, '').replace('Оnda', 'Onda');
type Model = typeof catalog.products[number];

function Configuration({ model }: { model: Model }) {
  const [photoIndex, setPhotoIndex] = useState<number|null>(null);
  const [size, setSize] = useState('');
  const [opening, setOpening] = useState('');
  const [color, setColor] = useState('');
  const selectedDecor = decors.find(decor => color.trim().toUpperCase() === 'RAL '+decor.code);
  const photoLabel = 'VPorte '+model.name+' · '+(selectedDecor ? 'умовна візуалізація RAL '+selectedDecor.code : 'фото моделі');
  const fullPhoto = (fullPhotoPaths as Record<string, string>)[model.image] ?? model.image;
  const previewPhoto=hasVporteGlassProfile(model.slug)?fullPhoto:model.image;
  const galleryItems = [
    {url:fullPhoto,alt:'VPorte '+model.name+' · фото оригіналу',caption:'Фото оригіналу',renderImage:(className:string)=><VPorteDoorPreview modelSlug={model.slug} src={fullPhoto} alt={'VPorte '+model.name} className={className}/>},
    ...decors.map(decor=>({url:fullPhoto,alt:'VPorte '+model.name+' · '+decor.name+' · RAL '+decor.code,caption:decor.name+' · RAL '+decor.code+' · умовна візуалізація',renderImage:(className:string)=><VPorteDoorPreview modelSlug={model.slug} src={fullPhoto} hex={decor.hex} alt={'VPorte '+model.name+' · RAL '+decor.code} className={className}/>})),
  ];
  const changePhoto = (index:number) => {setPhotoIndex(index);setColor(index===0?'':'RAL '+decors[index-1].code);};
  const [quantity, setQuantity] = useState(1);
  const [extras, setExtras] = useState<string[]>([]);
  const [notice, setNotice] = useState('');
  const components = model.related.filter(item => extras.includes(item.name));
  const unit = model.price + components.reduce((sum, item) => sum + item.price, 0);
  const sizes = model.groups.find(group => group.label === 'Розміри')?.values ?? [];
  const openings = model.groups.find(group => group.label === 'Відкривання')?.values ?? [];
  function toggle(name: string) {
    setExtras(previous => previous.includes(name) ? previous.filter(value => value !== name) : [...previous.filter(value => !(name.startsWith('Навіси') && value.startsWith('Навіси'))), name]);
    setNotice('');
  }
  function download() {
    const text = ['Підбір дверей ProfMax · VPorte '+model.name, 'Розмір: '+size+' мм', 'Відкривання: '+opening, 'Колір RAL / NCS: '+(color.trim() || 'Уточнити'), '', 'Полотно: '+money(model.price), ...components.map(item => item.name+': '+money(item.price)), '', 'За одиницю: '+money(unit), 'Кількість: '+quantity, 'Разом: '+money(unit*quantity), '', 'Попередній розрахунок. Доставка, монтаж і ручка не включені. Сумісність комплектуючих та остаточну вартість потрібно підтвердити.', 'Перевірено: '+catalog.checkedAt.slice(0,10)].join('\n');
    const url = URL.createObjectURL(new Blob(['\ufeff'+text], {type:'text/plain;charset=utf-8'}));
    const anchor = document.createElement('a'); anchor.href = url; anchor.download = 'VPorte-'+model.slug+'-pidbir.txt'; anchor.click(); URL.revokeObjectURL(url);
    setNotice('Підбір завантажено. Його можна передати консультанту.');
  }
  return <div className="vp-detail">
    <div className={decorStyles.preview}>
      <div className={vpDecor.photo}>
        <button type="button" className={vpDecor.expand} onClick={() => setPhotoIndex(selectedDecor?decors.indexOf(selectedDecor)+1:0)} aria-label={'Відкрити фото на весь екран: '+photoLabel}>
          <VPorteDoorPreview modelSlug={model.slug} src={previewPhoto} hex={selectedDecor?.hex} alt={photoLabel}/>
        </button>
        {photoIndex!==null && <PhotoViewer label={'VPorte '+model.name} items={galleryItems} index={photoIndex} onIndexChange={changePhoto} onClose={()=>setPhotoIndex(null)}/>}
      </div>
      <p className={decorStyles.caption} aria-live="polite">{selectedDecor ? 'RAL '+selectedDecor.code+' · умовна візуалізація' : 'Фото моделі · оберіть відтінок збоку'}</p>
      <fieldset><legend>Колір RAL / NCS</legend><div className={decorStyles.grid}>
        {decors.map(decor => <label key={decor.code} className={decorStyles.tile} title={decor.name+' · RAL '+decor.code}>
          <input type="radio" name="vporte-decor" aria-label={decor.name+' · RAL '+decor.code} checked={selectedDecor?.code === decor.code} onChange={() => setColor('RAL '+decor.code)}/>
          <i className={vpDecor.swatch} style={{backgroundColor:decor.hex}} aria-hidden="true"/>
          <span>{decor.name}<br/>RAL {decor.code}</span>
        </label>)}
      </div><button type="button" className={vpDecor.reset} onClick={() => setColor('')}>Фото оригіналу</button>
      <p className={decorStyles.hint}>Відтінок орієнтовний. Остаточний колір — за фізичним зразком RAL / NCS.</p></fieldset>
    </div>
    <form className="vp-config" onSubmit={event => { event.preventDefault(); download(); }}>
      <span className="vp-eyebrow">VPORTE / {family(model.name)}</span><h2>Комплектація</h2><p>Міжкімнатні двері · масив · під замовлення</p>
      <div className="vp-price">{money(model.price)} <small>за полотно</small></div>
      <fieldset><legend>01 / Розмір і відкривання</legend>
        <label>Розмір полотна, мм<select required value={size} onChange={event => setSize(event.target.value)}><option value="">Оберіть розмір</option>{sizes.map(value => <option key={value.label}>{value.label}</option>)}</select></label>
        <label>Відкривання<select required value={opening} onChange={event => setOpening(event.target.value)}><option value="">Оберіть сторону</option>{openings.map(value => <option key={value.label}>{value.label}</option>)}</select></label>
        <label>Бажаний колір RAL / NCS<input value={color} maxLength={80} onChange={event => setColor(event.target.value)} placeholder="Наприклад, RAL 9010"/></label>
        <small>{model.finishes.map(value => value.label).join(', ')}. Колір на фото ілюстративний; складні кольори — за окремим прорахунком.</small>
      </fieldset>
      <fieldset><legend>02 / Додайте потрібні комплектуючі</legend><p>Обирайте окремо. Коробка, лиштва й фурнітура не входять у ціну полотна.</p>
        {model.related.map(item => <label className="vp-extra" key={item.name}><input type="checkbox" checked={extras.includes(item.name)} onChange={() => toggle(item.name)}/><span>{item.name}</span><strong>+ {money(item.price)}</strong></label>)}
        <small>Можна обрати один тип завіс. Сумісність комплектуючих підтвердить консультант.</small>
      </fieldset>
      <div className="vp-total"><label>Кількість<input aria-label="Кількість дверей" type="number" min="1" max="99" step="1" required value={quantity} onChange={event => {const n=Number(event.target.value); setQuantity(Number.isInteger(n)&&n>=1&&n<=99?n:1);}}/></label><div><span>Попередній підсумок</span><strong>{money(unit*quantity)}</strong><small>{money(unit)} × {quantity} шт.</small></div></div>
      <p className="vp-note">Доставка, монтаж і ручка не включені. Остаточна вартість — після підтвердження розмірів, кольору та комплектації.</p>
      <button className={catalogStyles.primary} type="submit">Завантажити мій підбір ↓</button><p role="status">{notice}</p>
    </form>
  </div>;
}

export default function VPorteCollection() {
  const location = useLocation();
  const navigate = useNavigate();
  const origin = location.state?.catalogReturn;
  const fromCatalog = typeof origin === 'string' && /^\/catalog(?:\/|\?|$)/.test(origin);
  const [params] = useSearchParams();
  const chosen = catalog.products.find(model => model.slug === params.get('model'));
  if (!chosen) return <Navigate to="/catalog/doors/interior?brand=VPorte" replace />;
  return <section className={`${catalogStyles.page} ${decorStyles.pilot} vp-page`}>
    <nav className={catalogStyles.categories} aria-label="Каталог"><CategoryTabs variant="page" activeCategory="doors" /></nav>
    <nav className={catalogStyles.subcategories} aria-label="Двері"><SubcategoryTabs category={findCategory('doors')!} activeSubcategory="interior" /></nav>
    <nav className={catalogStyles.breadcrumb} aria-label="Навігація"><Link to="/catalog">Каталог</Link><span>/</span><Link to="/catalog/doors/interior">Міжкімнатні двері</Link><span>/</span><Link to="/catalog/doors/interior?brand=VPorte">VPorte</Link><span>/</span><span>{chosen.name}</span></nav>
    <header className={catalogStyles.heading}><h1>VPorte {chosen.name}</h1><p>Оберіть розмір, відкривання та потрібні комплектуючі</p></header>
    <Link className="vp-back" to={fromCatalog ? origin : "/catalog/doors/interior?brand=VPorte"} onClick={event => {
      if (fromCatalog && event.button === 0 && !event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey) {
        event.preventDefault();
        navigate(-1);
      }
    }}>{fromCatalog ? '← Назад до результатів' : '← Усі моделі VPorte'}</Link>
    <Configuration key={chosen.slug} model={chosen}/>
  </section>;
}
