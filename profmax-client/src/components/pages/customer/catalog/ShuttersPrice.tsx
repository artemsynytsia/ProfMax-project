import { useState } from 'react';
import priceData from './shuttersRetailPrices.json';
import s from './ShuttersShowroom.module.css';
import ShuttersCalculator from './ShuttersCalculator';

const money=(n:number)=>new Intl.NumberFormat('uk-UA',{minimumFractionDigits:2,maximumFractionDigits:2}).format(n);
type Rate={system:string;color:string;rate:number;minArea:number;minimum:number;limits:number[]|null};
const rates:Record<string,{base:Rate;options:Rate[]}>=priceData;
export default function ShuttersPrice({id,name,image}:{id:string;name:string;image:string}) {
 const [expanded,setExpanded]=useState(false);
 const [calculating,setCalculating]=useState(false);
 const price=rates[id];
 if(!price)return <p className={s.price}>Ціну цієї тканини уточнюємо. Підготуємо індивідуальний прорахунок.</p>;
 const b=price.base;
 return <div className={s.retailPrice}>
  <p className={s.retailAmount}>від {money(b.rate)} €<small> / м²</small></p>
  <p className={s.priceBasis}>{b.system} · {b.color}<br/>Виріб із механізмом, без монтажу та доставки.</p>
  <p className={s.minimumPrice}>Мінімум {money(b.minimum)} € за виріб<br/><span>Розрахункова площа — від {b.minArea.toLocaleString('uk-UA')} м².</span></p>
  <button className={s.calcButton} onClick={()=>setCalculating(true)}>Розрахувати за розмірами</button>
  {calculating&&<ShuttersCalculator fabricId={id} name={name} image={image} base={b} options={price.options} onClose={()=>setCalculating(false)}/>}
  <details className={s.priceOptions} onToggle={e=>setExpanded(e.currentTarget.open)}><summary>Системи та ціни</summary>
   {expanded&&<div className={s.rateList}>{price.options.map(o=><div key={o.system+o.color} className={s.rateRow}>
    <strong>{o.system} · {o.color}</strong><span>{money(o.rate)} €/м²</span>
    <small>Мін. площа {o.minArea.toLocaleString('uk-UA')} м² · від {money(o.minimum)} € за виріб{o.limits&&<><br/>Макс.: ширина {o.limits[0]} м, висота {o.limits[1]} м, площа {o.limits[2]} м²</>}</small>
   </div>)}</div>}
   <p className={s.priceBasis}>Наявність тканини та придатність системи до ваших розмірів підтвердить менеджер.</p>
  </details>
 </div>;
}
