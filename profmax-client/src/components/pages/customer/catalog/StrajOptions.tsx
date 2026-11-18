import {publicProductText} from '../../../../lib/publicProductContent';
import {useEffect,useState} from 'react';
import {useLocation,useNavigate} from 'react-router-dom';
import type {Product} from '../../../../type/product';
import styles from './AbwehrOptions.module.css';
type Cover={key:string;name:string;swatch:string;surcharge:number};
type Row={productId:number;sourceId:string;groupId:string;name:string;price:number;url:string;locations:string[];facts:string[];reviewFlags:string[];sizeNeedsReview:boolean;sizeDescription:string;selections:{key:string;label:string;values:{name:string;default:boolean}[]}[];covers:{key:string;default:boolean}[];configurations:{id:string;name:string;basePrice:number;discount:number;totalPrice:number;default:boolean;specsRef:string}[];addons:{name:string;surcharge:number|null;default:boolean;mandatory:boolean}[]};
type Data={products:Row[];covers:Record<string,Cover>;specSets:Record<string,Record<string,string>>};
let pending:Promise<Data>|undefined;
function load(){return pending??=fetch('/straj/catalog-20261104.json').then(r=>{if(!r.ok)throw Error('Straj');return r.json()}).catch(e=>{pending=undefined;throw e})}
const money=(n:number)=>n.toLocaleString('uk-UA')+' ₴';
export default function StrajOptions({product}:{product:Product}){
 const [data,setData]=useState<Data|null>(null),[failed,setFailed]=useState(false),[cfg,setCfg]=useState(''),[cover,setCover]=useState(''),[addons,setAddons]=useState<number[]|null>(null),[zoom,setZoom]=useState<number|null>(null);
 const location=useLocation(),navigate=useNavigate();
 useEffect(()=>{let alive=true;load().then(d=>{if(alive)setData(d)}).catch(()=>{if(alive)setFailed(true)});return()=>{alive=false}},[]);
 useEffect(()=>{if(zoom===null)return;const old=document.documentElement.style.overflow;document.documentElement.style.overflow='hidden';const pop=()=>setZoom(null);window.addEventListener('popstate',pop);return()=>{document.documentElement.style.overflow=old;window.removeEventListener('popstate',pop)}},[zoom!==null]);
 const row=data?.products.find(p=>String(p.productId)===product.id);
 const covers=row?.covers.map(c=>({...data!.covers[c.key],key:c.key}))??[];
 useEffect(()=>{if(zoom===null)return;const key=(e:KeyboardEvent)=>{if(e.key==='Escape'){e.preventDefault();history.back()}if(e.key==='ArrowLeft'){e.preventDefault();setZoom(i=>Math.max(0,(i??0)-1))}if(e.key==='ArrowRight'){e.preventDefault();setZoom(i=>Math.min(covers.length-1,(i??0)+1))}};window.addEventListener('keydown',key);return()=>window.removeEventListener('keydown',key)},[zoom!==null,covers.length]);
 if(!data||!row)return failed?<p>Опції Straj уточнюйте у менеджера.</p>:null;
 const initial=row.covers.find(c=>c.default)?.key||row.covers[0]?.key;
 const current=covers.find(c=>c.key===(cover||initial));
 const configuration=row.configurations.find(c=>c.id===cfg)||row.configurations.find(c=>c.default)||row.configurations[0];
 const selected=addons??row.addons.flatMap((a,i)=>a.default?[i]:[]);
 const total=configuration.basePrice-(configuration.discount||0)+selected.reduce((n,i)=>n+(row.addons[i].surcharge||0),0)+(current&&current.key!==initial?current.surcharge||0:0);
 const variants=data.products.filter(p=>p.groupId===row.groupId&&p.productId!==undefined);
 return <section className={styles.panel} aria-label="Комплектації та декори Straj">
  <h2>Виконання та декори Straj</h2>
  {variants.length>1&&<label>Пропозиція / виконання<select value={product.id} onChange={e=>navigate('/product/'+e.target.value,{replace:true,state:location.state})}>{variants.map(p=><option key={p.productId} value={p.productId}>{p.name} · {p.locations.join(', ')||'Основний каталог'} · {money(p.price)}</option>)}</select></label>}
  <label>Комплектація / замки<select value={configuration.id} onChange={e=>setCfg(e.target.value)}>{row.configurations.map(c=><option key={c.id} value={c.id}>{c.name} · {money(c.totalPrice)}</option>)}</select></label>
  {row.sizeNeedsReview&&<p>{row.sizeDescription} — розмір потребує уточнення.</p>}
  {row.selections.filter(s=>!(row.sizeNeedsReview&&s.key==='size')).map(s=><label key={s.key}>{s.label}<select defaultValue={s.values.find(v=>v.default)?.name}>{s.values.map(v=><option key={v.name}>{v.name}</option>)}</select></label>)}
  <details><summary>Обов’язкові елементи та доповнення</summary>{row.addons.map((a,i)=><label key={i}><input type="checkbox" checked={selected.includes(i)} disabled={a.mandatory} onChange={e=>setAddons(e.target.checked?[...selected,i]:selected.filter(n=>n!==i))}/>{a.name} · {a.surcharge?('+'+money(a.surcharge)):'у базовому виконанні'}</label>)}</details>
  {current&&<><label>Декор / додаткове покриття<select value={current.key} onChange={e=>setCover(e.target.value)}>{covers.map(c=><option key={c.key} value={c.key}>{c.name}{c.surcharge?' · +'+money(c.surcharge):''}</option>)}</select></label><button type="button" onClick={()=>{history.pushState({...history.state,strajDecor:true},'',window.location.href);setZoom(covers.findIndex(c=>c.key===current.key))}} style={{display:'flex',alignItems:'center',gap:16,padding:12,border:'1px solid #ccd6cb',borderRadius:12,background:'white',cursor:'zoom-in'}}><img src={current.swatch} alt={current.name} style={{width:95,height:95,objectFit:'cover',borderRadius:8}}/><span>{current.name}<br/>Збільшити та перегорнути ↗</span></button></>}
  <p className={styles.estimate}>Попередній розрахунок: {money(total)}</p><p className={styles.note}>Зразок показує текстуру покриття, а фото дверей — оригінальне виконання. Точний колір, сумісність і доплати підтверджує менеджер. До заявки додається базове виконання за основною ціною; вибрані тут опції автоматично не замовляються.</p>
  <p className={styles.note}>{row.locations.length?'Складська програма виробника: '+row.locations.join(', ')+'. ':''}Наявність у ProfMax уточнюється.</p>
  <details><summary>Опис та характеристики комплектації</summary><ul>{row.facts.map((f,i)=><li key={i}>{f}</li>)}</ul><dl>{Object.entries(data.specSets[configuration.specsRef]||{}).map(([k,v])=><div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl></details>
  {row.reviewFlags.map((f,i)=><p key={i} className={styles.note}>{publicProductText(f)}</p>)}
  {zoom!==null&&covers[zoom]&&<div role="dialog" aria-modal="true" aria-label="Декори Straj" style={{position:'fixed',inset:0,zIndex:10000,background:'#17231ef5',display:'flex',flexDirection:'column',alignItems:'center',justifyContent:'center',padding:'60px 50px',color:'white'}}><button autoFocus aria-label="Закрити" onClick={()=>history.back()} style={{position:'absolute',right:20,top:15,fontSize:30}}>×</button><button aria-label="Попередній декор" disabled={zoom===0} onClick={()=>setZoom(zoom-1)} style={{position:'absolute',left:8,top:'45%',fontSize:36}}>‹</button><img src={covers[zoom].swatch} alt={covers[zoom].name} style={{maxWidth:'100%',maxHeight:'75vh',objectFit:'contain'}}/><p>{covers[zoom].name} · {zoom+1} / {covers.length}</p><button aria-label="Наступний декор" disabled={zoom===covers.length-1} onClick={()=>setZoom(zoom+1)} style={{position:'absolute',right:8,top:'45%',fontSize:36}}>›</button></div>}
 </section>
}
