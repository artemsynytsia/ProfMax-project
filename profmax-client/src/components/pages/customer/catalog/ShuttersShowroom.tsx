import ShuttersPrice from './ShuttersPrice';
import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import PhotoViewer from '../../../shared/PhotoViewer';
import products from './shuttersProducts.json';
import s from './ShuttersShowroom.module.css';

const families = [
 {id:'day-night',name:'День–ніч',tag:'Світло під вашим контролем',text:'Чергуйте прозорі та щільні смуги, щоб змінювати освітлення протягом дня.',image:'/valko-rolety/day-night-6.jpg'},
 {id:'roller',name:'Тканинні ролети',tag:'М’яке світло та фактура',text:'Суцільне полотно, лаконічна форма й тканини для спокійного інтер’єру.',image:'/valko-rolety/roller-4.jpg'},
 {id:'blackout',name:'Блекаут',tag:'Для відпочинку та сну',text:'Щільна тканина для затемнення. Результат залежить також від системи й прилягання до вікна.',image:'/valko-rolety/blackout-1.jpg'},
 {id:'screen',name:'Screen',tag:'Для сонячної сторони',text:'Сітчаста тканина фільтрує світло. Ступінь відкритості підбираємо під ваше вікно.',image:'/valko-rolety/screen-1.jpg'},
];
export default function ShuttersShowroom() {
 const [params,setParams]=useSearchParams();
 const type=families.some(f=>f.id===params.get('type'))?params.get('type')!:'all';
 const query=params.get('q')||'';
 const [photo,setPhoto]=useState<{url:string;alt:string}|null>(null);
 const update=(key:string,value:string)=>{const next=new URLSearchParams(params);if(value && value!=='all')next.set(key,value);else next.delete(key);setParams(next,{preventScrollReset:true});};
 const shown=products.filter(p=>(type==='all'||p.type===type)&&p.name.toLocaleLowerCase('uk').includes(query.toLocaleLowerCase('uk')));
 const inquiry=(name:string)=>({grandInquiry:'Добрий день! Хочу прорахунок ролетів Valko. Обране: '+name+'. Допоможіть підібрати систему та уточнити розміри.'});
 return <main className={s.page}>
  <nav className={s.breadcrumb} aria-label="Шлях сторінки"><Link to="/catalog">Каталог</Link><span>/</span><span>Ролети</span></nav>
  <header className={s.catalogHeader}>
   <h1 id="shutters-title">Ролети</h1>
   <p>Оберіть тканину й систему — розрахуйте вартість за своїми розмірами.</p>
  </header>
  <section className={s.fabrics} id="fabrics" aria-labelledby="shutters-title">
   <div className={s.controls}><div className={s.tabs} aria-label="Тип ролетів">{[{id:'all',name:'Усі тканини'},...families].map(f=><button key={f.id} aria-pressed={type===f.id} onClick={()=>update('type',f.id)}>{f.name} · {f.id === 'all' ? products.length : products.filter(product => product.type === f.id).length}</button>)}<Link to="/catalog/shutters/components" className={s.componentsTab}>Комплектуючі</Link></div><input type="search" aria-label="Пошук тканини" placeholder="Назва або артикул…" value={query} onChange={e=>update('q',e.target.value)}/></div>
   <div className={s.catalogSummary}><span className={s.count}>Тканин: {shown.length}</span><span>Ціни у €/м² виробу з механізмом</span></div>
   <div className={s.productGrid}>{shown.map(p=><article key={p.image} className={s.product}>
    <button className={s.productPhoto} onClick={()=>setPhoto({url:p.image,alt:p.name})} aria-label={'Відкрити фото '+p.name}><img loading="lazy" src={p.image} alt={p.name}/><span>↗</span></button>
    <div className={s.productBody}><p className={s.tag}>{families.find(f=>f.id===p.type)?.name} · Valko</p><h3>{p.name}</h3><ShuttersPrice id={p.id} name={p.name} image={p.image}/><Link to="/chat" state={inquiry(p.name)} className={s.cardLink}>Уточнити вартість <span>→</span></Link></div>
   </article>)}</div>
   {!shown.length&&<div className={s.empty}><h3>Такої тканини в добірці немає</h3><p>Спробуйте іншу назву або артикул.</p><button onClick={()=>setParams({})}>Скинути фільтри</button></div>}
   <p className={s.pricingNote}>Ціни в євро за м² готового виробу з механізмом. Для базових систем мінімальна розрахункова площа — 0,65 м² на кожну ролету. Монтаж і доставка — окремо. Остаточну вартість та умови оплати узгодимо після замірів.</p>
   <p className={s.note}>Відтінок на екрані може відрізнятися від тканини. Перед замовленням узгодимо декор за зразком.</p>
  </section>
  <section className={s.consult}><div><h2>Замір і монтаж</h2><p>Вартість залежить від розмірів, тканини, механізму та монтажу. Підготуємо пропозицію саме для вашого вікна.</p><Link to="/chat" state={inquiry('Потрібна допомога з вибором')} className={s.primary}>Допоможіть обрати <span>↗</span></Link></div><ol><li><span>01</span><div><h3>Оберіть, що подобається</h3><p>Тип ролетів, колір або фото бажаного результату.</p></div></li><li><span>02</span><div><h3>Уточнимо розміри</h3><p>Для попереднього прорахунку підготуйте ширину, висоту й кількість вікон. Остаточні розміри узгодимо перед виготовленням.</p></div></li><li><span>03</span><div><h3>Погодимо й встановимо</h3><p>Узгодимо систему, вартість, терміни виготовлення та монтаж.</p></div></li></ol></section>
  <section className={s.faq}><h2>Перед вибором</h2><details><summary>Що обрати для спальні?</summary><p>Для затемнення розгляньте блекаут. Врахуємо бокові просвіти та спосіб встановлення, щоб підібрати потрібний результат.</p></details><details><summary>Чим день–ніч відрізняється від звичайної ролети?</summary><p>У день–ніч світло регулюється зміщенням прозорих і щільних смуг. У тканинній ролеті ви піднімаєте або опускаєте суцільне полотно.</p></details><details><summary>Як розраховується ціна?</summary><p>Площа кожної ролети множиться на тариф обраної тканини, системи та кольору механізму. Якщо площа менша за мінімальну, розрахунок ведеться за мінімальною площею з прайсу: зазвичай 0,65 м², для системи на фрамугу — 0,5 м². Ціни наведено в євро; монтаж і доставка оплачуються окремо. Остаточний прорахунок підтверджує менеджер.</p></details></section>
  {photo&&<PhotoViewer items={[photo]} index={0} onIndexChange={()=>{}} onClose={()=>setPhoto(null)} label={photo.alt}/>}
 </main>;
}



