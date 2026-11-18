import type { Product } from '../type/product';
export interface GrandVariant { code: string; name: string; image: string; swatch?: string }
export interface GrandModel { id: string; name: string; collection: string; source: string; priceText: string; amount: number | null; currency: string | null; variants: GrandVariant[] }
export interface GrandCollection { slug: string; title: string; source: string; priceText: string; amount: number | null; currency: string | null; specs: {label:string;value:string}[]; models: number }
export interface GrandCatalog { brand: string; source: string; checkedAt: string; collections: GrandCollection[]; products: GrandModel[] }
let pending: Promise<GrandCatalog> | undefined;
export function loadGrandCatalog() {
  if (!pending) pending = fetch('/grand-vd/catalog-decor-20261102.json').then(async response => {
    if (!response.ok) throw new Error('Не вдалося завантажити моделі Гранд');
    return await response.json() as GrandCatalog;
  }).catch(error => {pending=undefined;throw error;});
  return pending;
}
export async function grandProducts(query: string): Promise<Product[]> {
  const data=await loadGrandCatalog(), needle=query.trim().toLowerCase();
  return data.products.filter(model=>('Гранд Grand '+model.name+' '+model.collection).toLowerCase().includes(needle)).map(model=>{
    const collection=data.collections.find(item=>item.slug===model.collection)!;
    const priced=model.currency==='UAH'&&model.amount!==null;
    const painted=model.variants.some(variant=>/RAL|Емаль|Фарб/i.test(variant.name));
    return {
      id:'grand:'+model.id,name:model.name,imageUrl:model.variants[0].image,imagePath:model.variants[0].image,
      price:priced?model.amount!:0,currency:'UAH',priceFrom:priced,priceUnavailable:!priced,priceNote:'орієнтир серії',
      previewOnly:true,inStock:false,categoryId:'doors',subcategoryId:'interior',
      specs:[{label:'Виробник',value:'Гранд'},{label:'Колекція',value:collection.title},{label:'Тип покриття',value:model.collection==='masiv-duba'?'Масив дуба':'Натуральний шпон'},{label:'Доступні покриття',value:painted?'Шпон, Фарба':'Шпон'},{label:'Джерело ціни',value:collection.priceText||'За запитом'}],
      colors:model.variants.map(variant=>({name:variant.name,hex:null,imageUrl:variant.image,path:null,swatchUrl:variant.swatch??null,swatchPath:null})),
    };
  });
}
