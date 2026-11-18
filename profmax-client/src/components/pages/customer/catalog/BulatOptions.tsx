import {useEffect,useState} from 'react';
import {useLocation,useNavigate} from 'react-router-dom';
import {loadBulatCatalog,bulatGroup,bulatExecution,type BulatCatalog} from '../../../../lib/bulat.catalog';
import type {Product} from '../../../../type/product';
import styles from './AbwehrOptions.module.css';
export default function BulatOptions({product}:{product:Product}){
 const [data,setData]=useState<BulatCatalog|null>(null);const location=useLocation(),navigate=useNavigate();
 useEffect(()=>{let alive=true;loadBulatCatalog().then(d=>{if(alive)setData(d)}).catch(()=>{});return()=>{alive=false}},[]);
 const row=data?.products.find(p=>String(p.productId)===product.id);if(!row)return null;
 const variants=data!.products.filter(p=>bulatGroup(p)===bulatGroup(row)&&p.price!==null&&p.priceVerified&&p.images.length);
 return <section className={styles.panel} aria-label="Виконання Bulat Doors">
  {variants.length>1&&<label>Оздоблення / виконання<select aria-label="Оздоблення Bulat Doors" value={product.id} onChange={e=>navigate('/product/'+e.target.value,{replace:true,state:location.state})}>{variants.map(p=><option key={p.id} value={p.productId}>{bulatExecution(p)} · {p.priceFrom?'від ':''}{p.price!.toLocaleString('uk-UA')} ₴</option>)}</select></label>}
  {['Розмір дверей','Відкриття дверей'].map(key=>row.attributes[key]?.length?<label key={key}>{key}<select key={row.id+key} aria-label={key} defaultValue=""><option value="">Оберіть для узгодження</option>{row.attributes[key].map(value=><option key={value}>{value}</option>)}</select></label>:null)}
  <p className={styles.note}>{row.madeToOrder?'Виготовлення під замовлення. ':''}Розмір і відкривання не змінюють ціну автоматично. Сумісність, доплати й наявність підтверджує менеджер.</p>
  <p className={styles.note}>До заявки додається це виконання. Розмір і відкривання узгоджує менеджер.</p>
 </section>;
}
