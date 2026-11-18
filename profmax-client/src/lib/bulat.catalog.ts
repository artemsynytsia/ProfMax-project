import type { Product } from '../type/product';
export interface BulatRow {
 id:string;name:string;modelName:string;sku:string;series:string;price:number|null;priceFrom:boolean;
 madeToOrder:boolean;uses:string[];thermalBreakConfirmed:boolean;priceVerified:boolean;
 attributes:Record<string,string[]>;specs:Record<string,string>;reviewFlags:string[];
 mainPhotoIndex?:number; productId?:number;
 images:{local:string;thumb:string;width:number;height:number}[];
}
export interface BulatCatalog {brand:string;checkedAt:string;products:BulatRow[]}
let pending:Promise<BulatCatalog>|undefined;
export function loadBulatCatalog(){return pending??=fetch('/bulat/catalog.json').then(async r=>{if(!r.ok)throw Error('Каталог Bulat недоступний');return await r.json() as BulatCatalog}).catch(e=>{pending=undefined;throw e})}
export const bulatGroup=(row:BulatRow)=>[row.series,row.modelName].join('|').toLowerCase().replace(/[–—]/g,'-').replace(/\s*-\s*/g,'-').replace(/(\d)\s+мм/g,'$1мм').replace(/\s+/g,' ').trim();
export const bulatName=(row:BulatRow)=>row.modelName.replace(/^Вхідні двері на замовлення\s*/i,'').replace(/^Булат\s*[,·]?\s*/i,'').replace(/^серія\s*/i,'').replace(/, модель /i,' · ').trim();
export const bulatExecution=(row:BulatRow)=>row.name.split(/\.\s*Колір:\s*/i)[1] || row.attributes['Колір ПВХ плівки']?.join(' / ') || row.sku || row.name;
export function toBulatProduct(row:BulatRow):Product {
 const priced=row.price!==null&&row.priceVerified;
 const primary=row.images[row.mainPhotoIndex??0]??row.images[0];
 const facts=[
  {label:'Виробник',value:'Bulat Doors'}, {label:'Серія',value:row.series},
  {label:'Модель',value:bulatName(row)}, {label:'Група Bulat',value:bulatGroup(row)},
  {label:'Виконання',value:bulatExecution(row)}, {label:'Артикул виробника',value:row.sku},
  {label:'Застосування',value:row.uses.map(u=>({apartment:'У квартиру',street:'На вулицю',unknown:'Уточнюється'} as Record<string,string>)[u]||u).join(' / ')},
  ...(row.thermalBreakConfirmed?[{label:'Терморозрив',value:'Так'}]:[]),
  {label:'Постачання',value:row.madeToOrder?'Під замовлення':'Наявність у ProfMax уточнюється'},
  ...Object.entries(row.specs).filter(([label])=>!['Двері в наявності','Наявність'].includes(label)).map(([label,value])=>({label,value})),
 ];
 return {id:String(row.productId),name:'Bulat Doors '+bulatName(row),imageUrl:primary?.local||'',imagePath:primary?.local||'',
 price:priced?row.price!:0,currency:'UAH',priceUnavailable:!priced,priceFrom:row.priceFrom,previewOnly:false,inStock:true,
 categoryId:'doors',subcategoryId:'entrance',specs:facts,description:row.madeToOrder?'Виготовлення під замовлення. Ціна «від» стосується базового виконання; розміри, оздоблення та доплати узгоджуються окремо.':'Ціна цього виконання. Наявність, доставку та монтаж підтверджує менеджер ProfMax.',
 colors:row.images.map((im,i)=>({name:'Фото '+(i+1),hex:null,imageUrl:im.local,path:null,swatchUrl:im.thumb,swatchPath:null}))};
}
export async function bulatProducts(query=''){
 const data=await loadBulatCatalog(),q=query.trim().toLowerCase();
 // Unpriced/unverified records remain in the source manifest as drafts.
 return data.products.filter(p=>p.price!==null&&p.priceVerified&&p.images.length&&('Bulat Doors Булат '+p.name+' '+p.sku).toLowerCase().includes(q)).map(toBulatProduct);
}
export async function fetchBulatProduct(id:string){const data=await loadBulatCatalog();const row=data.products.find(p=>String(p.productId)===id||'bulat-'+p.id===id);if(!row||row.price===null||!row.priceVerified||!row.images.length)throw Error('Модель Bulat ще у чернетках');return toBulatProduct(row)}
