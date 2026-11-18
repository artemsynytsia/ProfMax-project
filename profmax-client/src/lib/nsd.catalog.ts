import type { Product } from '../type/product';
export interface NsdVariant { groupId:string; leaf:number; block:number; components:{frame:{quantity:number;unitPrice:number;total:number};casing:{quantity:number;unitPrice:number;total:number}} }
export interface NsdModel { id:string; name:string; collection:string; image:string; imageWidth:number; imageHeight:number; leaf:number; block:number; rule:string; sourcePage:number; glazing:boolean; variants:NsdVariant[] }
export interface NsdCatalog { priceDate:string; source:string; colors:{name:string;groupId:string;swatch:string|null;previewHex?:string}[]; products:NsdModel[] }
let pending:Promise<NsdCatalog>|undefined;
export function loadNsdCatalog(){
  if(!pending)pending=fetch('/nsd/catalog.json').then(async r=>{if(!r.ok)throw new Error('Каталог НСД недоступний');return await r.json() as NsdCatalog;}).catch(e=>{pending=undefined;throw e;});
  return pending;
}
export async function nsdProducts(query=''):Promise<Product[]>{
 const data=await loadNsdCatalog();const q=query.trim().toLocaleLowerCase('uk-UA');
 return data.products.filter(m=>('НСД NSD '+m.name+' '+m.collection).toLocaleLowerCase('uk-UA').includes(q)).map(m=>({
 id:'nsd:'+m.id,name:m.name,imageUrl:m.image,imagePath:m.image,price:m.leaf,currency:'UAH',priceFrom:true,priceNote:'за полотно',inStock:false,categoryId:'doors',subcategoryId:'interior',previewOnly:true,
 nsdPrices:{leaf:m.leaf,block:m.block},
 specs:[{label:'Виробник',value:'НСД'},{label:'Колекція',value:m.collection},{label:'Модель',value:m.name},{label:'Тип покриття',value:'Натуральний шпон'},{label:'Доступні покриття',value:'Шпон, Фарба'},{label:'Скло',value:m.glazing?'Зі склом':'Глухі'},{label:'Ціна за',value:'полотно'}],
 colors:data.colors.filter(c=>c.swatch).map(c=>({name:c.name,hex:null,imageUrl:null,path:null,swatchUrl:c.swatch,swatchPath:null})),
 }));
}
