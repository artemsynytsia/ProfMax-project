import {publicProductText} from '../../../../lib/publicProductContent';
import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import type { Product } from '../../../../type/product';
import { formatMoney } from '../../../../lib/money';
import styles from './AbwehrOptions.module.css';
import {isCurrentOffer,statusLabel} from './abwehrOffers';
interface Value {value:string;name:string;surcharge:number;type?:string;surchargeByType?:Record<string,number>;swatch?:string}
interface Row {sourceId:string;productId:number;groupId:string;name:string;color:string;series:string;availability:string;url:string;sizeTypes:string[];options:{label:string;values:Value[]}[];reviewFlags:string[];catalogStatus?:string;statusText?:string;variantLabel?:string;variantDifference?:string}
let pending:Promise<Row[]>|undefined;
function load(){if(!pending)pending=fetch('/abwehr/catalog-20261104.json').then(async r=>{if(!r.ok)throw Error('catalog');return (await r.json()).products as Row[]}).catch(e=>{pending=undefined;throw e});return pending;}
export default function AbwehrOptions({product}:{product:Product}){
 const [rows,setRows]=useState<Row[]>([]),[failed,setFailed]=useState(false),[choices,setChoices]=useState<Record<number,string>>({});
 const navigate=useNavigate(),location=useLocation();
 useEffect(()=>{let mounted=true;load().then(r=>{if(mounted)setRows(r)}).catch(()=>{if(mounted)setFailed(true)});return()=>{mounted=false}},[]);
 useEffect(()=>{setChoices({})},[product.id]);
 const row=rows.find(r=>String(r.productId)===product.id);
 if(!row)return failed?<p>Комплектацію та доступні опції уточнюйте у менеджера.</p>:null;
 const variants=rows.filter(r=>r.groupId===row.groupId&&isCurrentOffer(r));
 const chosen=row.options.flatMap((option,i)=>choices[i]!==undefined&&choices[i]!==''?[option.values[Number(choices[i])]]:[]).filter(Boolean);
 const sizeType=chosen.find(v=>v.type)?.type??(row.sizeTypes.length===1?row.sizeTypes[0]:undefined);
 let extra=0,uncertain=false;
 for(const v of chosen){if(v.surchargeByType){if(sizeType&&v.surchargeByType[sizeType]!==undefined)extra+=v.surchargeByType[sizeType];else if(new Set(Object.values(v.surchargeByType)).size===1)extra+=Object.values(v.surchargeByType)[0];else uncertain=true}else extra+=v.surcharge||0;}
 const label=(v:Value)=>v.name+(v.surchargeByType&&Object.values(v.surchargeByType).some(Boolean)?' · '+Object.entries(v.surchargeByType).map(([type,price])=>(type==='regular'?'Одинарні':'Полуторні')+': +'+formatMoney(price,'UAH')).join(' / '):'');
 return <section className={styles.panel} aria-label="Виконання та опції Abwehr">
  {variants.length>1&&<label>Виконання / колір<select value={product.id} onChange={e=>navigate('/product/'+e.target.value,{replace:true,state:location.state})}>{variants.map(v=><option value={v.productId} key={v.productId}>{v.variantLabel||[v.color||v.name,statusLabel(v)].join(' · ')}</option>)}</select></label>}
  <p className={styles.note}>{statusLabel(row)}. Наявність у ProfMax та строк постачання підтверджує менеджер. Статус виробника перевірено 04.11.2026.</p>
  {row.variantDifference&&<p className={styles.note}>{row.variantDifference}</p>}
  <details><summary>Розміри, відкривання та додаткові опції</summary>
   {row.options.map((o,i)=><label key={i}>{o.label||'Опція'}<select value={choices[i]??''} onChange={e=>setChoices({...choices,[i]:e.target.value})}><option value="">Оберіть варіант</option>{o.values.map((v,j)=><option key={j} value={j}>{label(v)}</option>)}</select></label>)}
   {chosen.filter(v=>v.swatch).map(v=><figure key={v.value}><img src={v.swatch} alt={v.name}/><figcaption>{v.name}. Зразок покриття; фото дверей показує базове виконання.</figcaption></figure>)}
   {chosen.length>0&&<p className={styles.estimate}>{uncertain?'Від ':''}{formatMoney(product.price+extra,product.currency)}{extra>0&&<> · доплати +{formatMoney(extra,product.currency)}</>}{uncertain&&<><br/>Для визначення доплати за покриття оберіть розмір.</>}</p>}
   <p className={styles.note}>Попередній розрахунок опцій. Сумісність, доставку та монтаж підтверджує менеджер. До заявки додається базове виконання за основною ціною; обрані тут доплати автоматично не замовляються.</p>
  </details>
  {row.reviewFlags.map((note,i)=><p className={styles.note} key={i}>{publicProductText(note)}</p>)}
  
 </section>
}
