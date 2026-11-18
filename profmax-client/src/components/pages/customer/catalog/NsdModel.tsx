import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { loadNsdCatalog } from '../../../../lib/nsd.catalog';
import type { NsdCatalog } from '../../../../lib/nsd.catalog';
import { formatMoney } from '../../../../lib/money';
import {useCart} from '../../../../context/CartContext';
import {configuredNsdProduct,loadNsdConfigurations,type NsdServerModel} from '../../../../lib/nsd.configuration';
import CategoryTabs from './CategoryTabs';
import SubcategoryTabs from './SubcategoryTabs';
import { findCategory } from './catalog.taxonomy';
import styles from './DoorCatalog.module.css';
import skin from './NsdModel.module.css';

export default function NsdModel(){
 const cart=useCart();
 const [server,setServer]=useState<NsdServerModel|null>(null),[serverError,setServerError]=useState(false),[bindingAttempt,setBindingAttempt]=useState(0);
 const [original,setOriginal]=useState(false);
 const [params]=useSearchParams();const id=params.get('model');
 const [data,setData]=useState<NsdCatalog|null>(null),[failed,setFailed]=useState(false),[attempt,setAttempt]=useState(0);
 const [color,setColor]=useState(''),[kind,setKind]=useState<'leaf'|'block'>('leaf'),[width,setWidth]=useState(800),[zoom,setZoom]=useState<false|'door'|'texture'>(false),[notice,setNotice]=useState('');
 const lightbox=useRef<HTMLDialogElement>(null);
 useEffect(()=>setOriginal(false),[color,id]);
 useEffect(()=>{let active=true;setServer(null);setServerError(false);if(id)loadNsdConfigurations(id).then(value=>{if(active)setServer(value);}).catch(()=>{if(active)setServerError(true);});return()=>{active=false;};},[id,bindingAttempt]);
 useEffect(()=>{let active=true;loadNsdCatalog().then(c=>{if(active){setData(c);setFailed(false);}}).catch(()=>{if(active)setFailed(true);});return()=>{active=false;};},[attempt]);
 useEffect(()=>{setColor('');setKind('leaf');setWidth(800);setZoom(false);setNotice('');window.scrollTo(0,0);},[id]);
 useEffect(()=>{if(zoom&&!lightbox.current?.open)lightbox.current?.showModal();},[zoom]);
 const model=data?.products.find(m=>m.id===id),decor=data?.colors.find(c=>c.name===color),variant=model?.variants.find(v=>v.groupId===decor?.groupId);
 const selected=server?.configurations.find(c=>c.kind===(kind==='leaf'?'leaf':'set')&&c.decor===color&&c.width_mm===width&&c.height_mm===2000&&c.glass==='');
 const previewHex=!original?decor?.previewHex:undefined;
 const tint=previewHex?[1,3,5].map(i=>parseInt(previewHex.slice(i,i+2),16)/255):[1,1,1];
 const transfer=(v:number)=>`0 ${v*.5} ${v*.85} ${v} 1`;
 const chosenRows=server?.configurations.filter(c=>c.decor===color&&c.width_mm===width&&c.height_mm===2000&&c.glass==='');
 const leafRow=chosenRows?.find(c=>c.kind==='leaf'),blockRow=chosenRows?.find(c=>c.kind==='set');
 const leaf=Number(leafRow?.catalog_price_amount??leafRow?.sale_price??variant?.leaf??model?.leaf??0),block=Number(blockRow?.catalog_price_amount??blockRow?.sale_price??variant?.block??model?.block??0),total=kind==='leaf'?leaf:block;
 const money=(v:number)=>(variant?'':'від ')+formatMoney(v);
 function add(){if(!model||!selected)return;cart.add(configuredNsdProduct(model,selected));setNotice('Додано в кошик: '+color+' · '+width+' × 2000 мм.');}
 function save(){
  if(!data||!model||!decor||!variant)return;
  const lines=['ProfMax · підбір дверей НСД',`Модель: ${model.name}`,`Серія: ${model.collection}`,`Колір: ${decor.name}`,`Розмір полотна: ${width} × 2000 мм`,`Комплектація: ${kind==='leaf'?'Лише полотно':'Полотно + 2,5 телескопічної коробки + 2,5 лиштви 70 мм на одну сторону'}`,`Вартість: ${formatMoney(total)}`,'Фурнітура, добори, монтаж, доставка та додаткові врізки — окремо.','Остаточні розміри та виконання погоджуються перед замовленням.',`Прайс роздріб: ${data.priceDate}`];
  const url=URL.createObjectURL(new Blob(['\ufeff'+lines.join('\n')],{type:'text/plain;charset=utf-8'}));const a=document.createElement('a');a.href=url;a.download=`NSD-${model.id}-${kind}.txt`;a.click();URL.revokeObjectURL(url);setNotice('Підбір збережено. Можете передати його менеджеру для замовлення.');
 }
 return <section data-catalog-version="nsd-live-20261106" className={styles.page}>
  <nav className={styles.categories} aria-label="Каталог"><CategoryTabs variant="page" activeCategory="doors"/></nav>
  <nav className={styles.subcategories} aria-label="Двері"><SubcategoryTabs category={findCategory('doors')!} activeSubcategory="interior"/></nav>
  <nav className={styles.breadcrumb} aria-label="Навігація"><Link to="/catalog/doors/interior">Міжкімнатні двері</Link><span>/</span><Link to="/catalog/doors/interior?finish=veneer">Шпон</Link><span>/</span><Link to="/catalog/doors/interior?brand=НСД&amp;finish=veneer">НСД</Link>{model&&<><span>/</span><span>{model.name}</span></>}</nav>
  {!data&&!failed&&<p role="status">Завантажуємо модель…</p>}
  {failed&&<div role="alert"><p>Не вдалося завантажити модель.</p><button onClick={()=>setAttempt(n=>n+1)}>Спробувати ще раз</button></div>}
  {data&&!model&&<p>Модель не знайдено. <Link to="/catalog/doors/interior?brand=НСД">Переглянути двері НСД</Link></p>}
  {model&&data&&<><header className={styles.heading}><h1>НСД {model.name}</h1><p>Серія {model.collection} · натуральний шпон дуба</p></header><div className={skin.layout}>
   <div className={skin.visual}><svg width="0" height="0" aria-hidden="true" style={{position:'absolute'}}><filter id="nsd-decor-preview" colorInterpolationFilters="sRGB"><feColorMatrix type="saturate" values="0"/><feComponentTransfer><feFuncR type="table" tableValues={transfer(tint[0])}/><feFuncG type="table" tableValues={transfer(tint[1])}/><feFuncB type="table" tableValues={transfer(tint[2])}/></feComponentTransfer></filter></svg><button className={skin.photo} onClick={()=>setZoom('door')} aria-label="Збільшити фото дверей"><img src={model.image} style={{filter:previewHex?'url(#nsd-decor-preview)':undefined}} alt={`НСД ${model.name}${previewHex?' · орієнтовний декор '+color:''}`} width={model.imageWidth} height={model.imageHeight}/><span>Збільшити ↗</span></button><p className={skin.muted} aria-live="polite">{previewHex?`${color} · умовна візуалізація декору`:'Оригінальне фото моделі'}. Остаточний відтінок і фактура — за фізичним зразком.</p>{decor?.swatch&&<div className={skin.chosen}><button type="button" className={skin.textureButton} onClick={()=>setZoom('texture')} aria-label={`Відкрити текстуру ${decor.name} на весь екран`}><img src={decor.swatch} alt={`Зразок кольору ${decor.name}`}/><span>Збільшити ↗</span></button><span>Вибрано: <strong>{decor.name}</strong></span></div>}<button type="button" className={skin.contact} onClick={()=>setOriginal(v=>!v)}>{original?'Показати вибраний декор':'Фото оригіналу'}</button></div>
   <div className={skin.config}><h2>Оберіть свої двері</h2><fieldset className={skin.offers}><legend>Комплектація</legend>{(['leaf','block'] as const).map(k=><label key={k} className={kind===k?skin.active:''}><input type="radio" name="nsd-kind" checked={kind===k} onChange={()=>{setKind(k);setNotice('');}}/><span>{k==='leaf'?'Полотно':'Блок'}</span><strong>{money(k==='leaf'?leaf:block)}</strong></label>)}</fieldset>
    <label className={skin.field}>Колір і покриття<select value={color} onChange={e=>{setColor(e.target.value);setNotice('');}}><option value="">Оберіть колір для точної ціни</option>{data.colors.map(c=><option key={c.name} value={c.name}>{c.name}</option>)}</select></label>
    <fieldset className={skin.swatches}><legend>Зразки кольорів</legend>{data.colors.filter(c=>c.swatch).map(c=><button type="button" key={c.name} className={color===c.name?skin.selected:''} onClick={()=>{setColor(c.name);setNotice('');}} title={c.name} aria-label={`Колір ${c.name}`} aria-pressed={color===c.name}><img src={c.swatch!} alt=""/><span>{c.name}</span></button>)}</fieldset>
    <label className={skin.field}>Ширина полотна<select value={width} onChange={e=>{setWidth(Number(e.target.value));setNotice('');}}>{[600,700,800,900].map(w=><option key={w} value={w}>{w} мм</option>)}</select></label><p className={skin.muted}>Висота полотна — 2000 мм. Інший розмір або скло розрахуємо окремо.</p>
    <div className={skin.total}><span>{kind==='leaf'?'За полотно':'За дверний блок'}</span><strong aria-live="polite">{money(total)}</strong></div>
    <details className={skin.composition} open><summary>Що входить у ціну</summary>{kind==='leaf'?<p>Одне дверне полотно. Коробка й лиштва не входять.</p>:<><ul><li>Одне дверне полотно</li><li>2,5 телескопічної коробки з ущільнювачем</li><li>2,5 лиштви 70 мм на одну сторону</li></ul>{variant&&<dl><div><dt>Полотно</dt><dd>{formatMoney(variant.leaf)}</dd></div><div><dt>Коробка · 2,5 шт.</dt><dd>{formatMoney(variant.components.frame.total)}</dd></div><div><dt>Лиштва · 2,5 шт.</dt><dd>{formatMoney(variant.components.casing.total)}</dd></div></dl>}</>}<p>Фурнітура, добори, монтаж, доставка та додаткові врізки — окремо.</p></details>
    <button className={styles.primary} type="button" onClick={add} disabled={!selected}>Додати в кошик</button>{!color&&<p className={skin.muted}>Оберіть декор, щоб додати двері до кошика.</p>}{serverError&&<p role="alert">Не вдалося підтвердити серверну комплектацію. <button onClick={()=>setBindingAttempt(n=>n+1)}>Спробувати ще раз</button></p>}{color&&server&&!selected&&<p role="alert">Ця комплектація зараз недоступна. Оберіть інший варіант.</p>}<p role="status" className={skin.muted}>{notice}</p><Link to="/cart" className={skin.contact}>Перейти в кошик →</Link><br/><button className={skin.contact} type="button" onClick={save} disabled={!variant}>Зберегти підбір ↓</button>
   </div></div></>}
  {zoom&&model&&<dialog ref={lightbox} aria-label={zoom==='texture'?`Текстура ${decor?.name}`:'Фото дверей'} className={skin.lightbox} onCancel={()=>setZoom(false)} onClick={e=>{if(e.target===e.currentTarget)setZoom(false);}}><button autoFocus onClick={()=>setZoom(false)} aria-label="Закрити фото">×</button><img className={zoom==='texture'?skin.textureImage:undefined} style={{filter:zoom==='door'&&previewHex?'url(#nsd-decor-preview)':undefined}} src={zoom==='texture'?decor?.swatch??undefined:model.image} alt={zoom==='texture'?`Оригінальна текстура ${decor?.name}`:previewHex?`${model.name} · ${color} · умовна візуалізація`:model.name}/>{zoom==='texture'&&<p className={skin.zoomCaption}>{decor?.name} · фото текстури</p>}</dialog>}
 </section>;
}
