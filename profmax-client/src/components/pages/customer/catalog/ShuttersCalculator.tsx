import {useCart} from '../../../../context/CartContext';
import {configureFabricShutter} from '../../../../lib/fabricShutterSelection';
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { calculateShutter, type ShutterRate } from './shuttersCalculation';
import s from './ShuttersShowroom.module.css';

const money=(n:number)=>n.toLocaleString('uk-UA',{minimumFractionDigits:2,maximumFractionDigits:2});
const areaText=(n:number)=>n.toLocaleString('uk-UA',{maximumFractionDigits:4});
export default function ShuttersCalculator({fabricId,name,image,options,base,onClose}:{fabricId:string;name:string;image:string;options:ShutterRate[];base:ShutterRate;onClose:()=>void}){
 const {add}=useCart();
 const [added,setAdded]=useState(false);
 const dialog=useRef<HTMLDialogElement>(null);
 const memoryKey='profmax:fabric-shutter:'+fabricId;
 const read=()=>{try{return JSON.parse(localStorage.getItem(memoryKey)||'null');}catch{return null;}};
 const saved=read();
 const [width,setWidth]=useState(typeof saved?.width==='string'?saved.width:'');
 const [height,setHeight]=useState(typeof saved?.height==='string'?saved.height:'');
 const [system,setSystem]=useState(options.some(o=>o.system===saved?.system)?saved.system:base.system);
 const [color,setColor]=useState(saved?.color||base.color);
 useEffect(()=>{setAdded(false);try{localStorage.setItem(memoryKey,JSON.stringify({width,height,system,color}));}catch{}},[width,height,system,color,memoryKey]);
 const systems=[...new Set(options.map(o=>o.system))];
 const colors=options.filter(o=>o.system===system);
 const rate=colors.find(o=>o.color===color)??colors[0];
 const result=calculateShutter(width,height,rate,name);
 useEffect(()=>{const el=dialog.current;el?.showModal();const old=document.body.style.overflow;document.body.style.overflow='hidden';return()=>{el?.close();document.body.style.overflow=old;};},[]);
 const inquiry={grandInquiry:`Добрий день! Прошу підтвердити прорахунок ролети Valko: ${name}. Розміри тканини: ${width} × ${height} см. Система: ${rate.system}, колір: ${rate.color}. Попередня ціна: ${result.total!==undefined?money(result.total)+' €':'потрібне уточнення'}, без монтажу та доставки.`};
 return <dialog ref={dialog} className={s.calculator} aria-labelledby="shutter-calculator-title" onCancel={onClose} onClick={e=>{if(e.target===e.currentTarget){const r=e.currentTarget.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)onClose();}}}>
  <div className={s.calcHeader}><div><p className={s.tag}>Попередній прорахунок · Valko</p><h2 id="shutter-calculator-title">Ваша ролета</h2></div><button className={s.calcClose} onClick={onClose} aria-label="Закрити калькулятор">×</button></div>
  <div className={s.calcProduct}><img src={image} alt={'Обрана тканина: '+name}/><strong>{name}</strong></div>
  <div className={s.calcFields}><label>Ширина, см<input autoFocus inputMode="decimal" placeholder="Наприклад, 80" value={width} onChange={e=>setWidth(e.target.value)}/></label><label>Висота, см<input inputMode="decimal" placeholder="Наприклад, 140" value={height} onChange={e=>setHeight(e.target.value)}/></label></div>
  <p className={s.priceBasis}>Розміри тканини по зовнішній стороні штапика. Габарити механізму відрізняються; перед замовленням перевіримо заміри.</p>
  <div className={s.calcFields}><label>Система<select value={system} onChange={e=>{setSystem(e.target.value);const next=options.filter(o=>o.system===e.target.value);if(!next.some(o=>o.color===color))setColor(next[0].color);}}>{systems.map(x=><option key={x}>{x}</option>)}</select></label><label>Колір механізму<select value={rate.color} onChange={e=>setColor(e.target.value)}>{colors.map(o=><option key={o.color}>{o.color}</option>)}</select></label></div>
  <div className={s.calcResult} aria-live="polite" aria-atomic="true">
   {result.total===undefined?<p>{result.error}</p>:<><span>Попередня ціна за 1 ролету</span><strong>{money(result.total)} €</strong><p>{areaText(result.billedArea!)} м² × {money(rate.rate)} €/м²</p>{result.area!<rate.minArea&&<p>Ваша площа — {areaText(result.area!)} м². Застосовано мінімальну розрахункову площу {areaText(rate.minArea)} м².</p>}</>}
  </div>
  <p className={s.priceBasis}>Тканина та вибраний механізм включені. Монтаж і доставка — окремо. Менеджер підтвердить наявність, придатність системи до розмірів і остаточну суму.</p>
  {result.total!==undefined&&<button className={s.calcButton} onClick={()=>{add(configureFabricShutter({fabricId,widthMm:Math.round(Number(width.replace(',','.'))*10),heightMm:Math.round(Number(height.replace(',','.'))*10),system:rate.system,color:rate.color}));setAdded(true);}}>{added?'Додано до кошика':'Додати до кошика'}</button>}
  {added&&<Link to="/cart" className={s.cardLink} onClick={onClose}>Перейти до кошика →</Link>}
  {result.total!==undefined?<Link to="/chat" state={inquiry} className={s.cardLink} onClick={onClose}>Передати прорахунок менеджеру →</Link>:<p className={s.priceBasis}>Для нестандартних розмірів зверніться через кнопку «Уточнити вартість» у картці.</p>}
 </dialog>;
}

