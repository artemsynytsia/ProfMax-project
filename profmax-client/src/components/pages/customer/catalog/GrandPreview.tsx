import {isPublicProductSpec,publicProductText} from '../../../../lib/publicProductContent';
import DoorImageViewer from './DoorImageViewer';
import './doorImageViewer.css';
import { useEffect, useLayoutEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { loadGrandCatalog } from '../../../../lib/grand.catalog';
import type { GrandCatalog } from '../../../../lib/grand.catalog';
import { formatMoney } from '../../../../lib/money';
import CategoryTabs from './CategoryTabs';
import SubcategoryTabs from './SubcategoryTabs';
import { findCategory } from './catalog.taxonomy';
import styles from './DoorCatalog.module.css';
import decorStyles from './GrandDecorPilot.module.css';
import './vporte.css';

export default function GrandPreview() {
  const location = useLocation();
  const navigate = useNavigate();
  const origin = location.state?.catalogReturn;
  const fromCatalog = typeof origin === 'string' && /^\/catalog(?:\/|\?|$)/.test(origin);
  const [params]=useSearchParams();
  const modelId = params.get('model');
  useLayoutEffect(() => {
    if (modelId) window.scrollTo({ top: 0, behavior: 'instant' });
  }, [modelId]);
  const [catalog,setCatalog]=useState<GrandCatalog|null>(null);
  const [failed,setFailed]=useState(false);
  const [attempt,setAttempt]=useState(0);
  const [color,setColor]=useState('');
  const [viewIndex, setViewIndex] = useState<number | null>(null);

  useEffect(()=>{let active=true;loadGrandCatalog().then(data=>{if(active){setCatalog(data);setFailed(false);}}).catch(()=>{if(active)setFailed(true);});return()=>{active=false;};},[attempt]);
  const model=catalog?.products.find(item=>item.id===modelId);
  const collection=catalog?.collections.find(item=>item.slug===model?.collection);
  const variant=model?.variants.find(item=>item.code===color)??model?.variants[0];
  const decorPilot=!!model?.variants.length;
  function askPrice() {
    if (!model || !variant) return;
    navigate('/chat', { state: { grandInquiry: `Добрий день! Цікавлять двері Гранд ${model.name}, декор ${variant.name}. Підкажіть, будь ласка, ціну полотна та комплекту.` } });
  }
  return <section className={`${styles.page} vp-page ${decorPilot?decorStyles.pilot:''}`}>
    <nav className={styles.categories} aria-label="Каталог"><CategoryTabs variant="page" activeCategory="doors"/></nav>
    <nav className={styles.subcategories} aria-label="Двері"><SubcategoryTabs category={findCategory('doors')!} activeSubcategory="interior"/></nav>
    <nav className={styles.breadcrumb} aria-label="Навігація"><Link to="/catalog/doors/interior">Міжкімнатні двері</Link><span>/</span><Link to="/catalog/doors/interior?brand=Гранд">Гранд</Link>{model&&<><span>/</span><span>{model.name}</span></>}</nav>
    <header className={styles.heading}><h1>{model?'Гранд '+model.name:'Гранд · підбір дверей'}</h1><p>Та сама модель у доступних виконаннях виробника</p></header>
    <Link className="vp-back" to={fromCatalog ? origin : "/catalog/doors/interior?brand=Гранд"} onClick={event => {
      if (fromCatalog && event.button === 0 && !event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey) {
        event.preventDefault();
        navigate(-1);
      }
    }}>{fromCatalog ? '← Назад до результатів' : '← Усі моделі Гранд'}</Link>
    {!catalog&&!failed&&<p role="status">Завантажуємо модель…</p>}
    {failed&&<div role="alert"><p>Не вдалося завантажити каталог.</p><button className={styles.primary} onClick={()=>setAttempt(value=>value+1)}>Спробувати ще раз</button></div>}
    {catalog&&!model&&<p>Модель не знайдена. Оберіть двері в загальному каталозі.</p>}
    {model&&collection&&variant&&<div className="vp-detail">
      <div className={decorPilot?decorStyles.preview:'vp-detail-image'}>
        <button type="button" className="door-image-trigger door-image-trigger--detail" aria-label={'Відкрити фото на весь екран: '+model.name+' · '+variant.name} onClick={() => setViewIndex(model.variants.indexOf(variant))}>
        <img className={decorPilot?decorStyles.doorPhoto:undefined} key={variant.image} src={variant.image} alt={model.name+' · '+variant.name}/>
        </button>
        {viewIndex !== null && <DoorImageViewer label={model.name} items={model.variants.map(v => ({url:v.image,alt:model.name+' · '+v.name,caption:v.name}))} index={viewIndex} onIndexChange={index=>{setViewIndex(index);setColor(model.variants[index].code);}} onClose={() => setViewIndex(null)} />}
        <span className={decorPilot?decorStyles.caption:undefined} aria-live={decorPilot?'polite':undefined}>{variant.name} · фото виробника</span>
        {decorPilot&&<fieldset><legend>{collection.slug==='masiv-duba'?'Декор дерева':model.variants.some(item=>/емаль|ral/i.test(item.name))?'Колір емалі':'Декор шпону'}</legend><div className={`${decorStyles.grid} ${model.variants.length>8?decorStyles.scrollable:''}`}>{model.variants.map(item=><label className={decorStyles.tile} key={item.code} title={item.name}><input type="radio" name="grand-decor" aria-label={item.name} value={item.code} checked={variant.code===item.code} onChange={()=>{setColor(item.code);}}/><img src={item.swatch??item.image} alt=""/><span>{item.name.replace('відкрита пора','· відкр.').replace('закрита пора','· закр.')}</span></label>)}</div><small className={decorStyles.hint}>Натисніть декор</small></fieldset>}
      </div>
      <div className="vp-config"><span className="vp-eyebrow">ГРАНД / {collection.title}</span><h2>Виконання моделі</h2>
        <p>Модель і кольори перенесені з каталогу виробника.</p>
        <div className="vp-price">{model.currency==='UAH'&&model.amount?'від '+formatMoney(model.amount,'UAH'):'Ціна за запитом'}{model.currency==='UAH'&&model.amount ? <small>орієнтир серії</small> : null}</div>
        <p>{model.currency==='UAH'&&model.amount ? 'На сторінці колекції вказана спільна ціна «від». Вартість саме цієї моделі, кольору, розміру та комплекту потребує окремого підтвердження.' : 'Ціна цієї моделі не підтверджена. Уточніть вартість полотна та комплекту для вибраного декору й розміру.'}</p>
        {!decorPilot&&<fieldset><legend>Колір та покриття</legend>
          <label>Виконання<select aria-label="Виконання Гранд" value={variant.code} onChange={event=>{setColor(event.target.value);}}>{model.variants.map(item=><option key={item.code} value={item.code}>{item.name}</option>)}</select></label>
          <small>Фото змінюється відповідно до виконання. Колір на екрані може відрізнятися від фізичного зразка.</small>
        </fieldset>}
        <fieldset><legend>Характеристики серії</legend>{collection.specs.length?collection.specs.filter(isPublicProductSpec).map(item=><p key={item.label}><strong>{item.label}: </strong>{publicProductText(item.value)}</p>):<p>Характеристики та доступні розміри уточнюються.</p>}</fieldset>
        <button className={styles.primary} type="button" onClick={askPrice}>Уточнити ціну</button>
      </div>
    </div>}
  </section>;
}
