import { apiFetch } from './api';
import type { Product } from '../type/product';
export interface NsdServerConfiguration { configuration_id:number;product_id:number;kind:'leaf'|'set';decor:string;glass:string;width_mm:number;height_mm:number;sale_price:number|string;catalog_price_amount:number|string;composition:string;source:{brand:string;model:string;modelKey:string} }
export interface NsdServerModel { modelId:number;configurations:NsdServerConfiguration[] }
export function loadNsdConfigurations(key:string){return apiFetch<NsdServerModel>('/api/nsd/models/'+encodeURIComponent(key));}
export function configuredNsdProduct(model:{id:string;name:string;image:string},row:NsdServerConfiguration):Product{
 const price=Number(row.catalog_price_amount??row.sale_price);
 if(!(price>0)||row.source.brand!=='НСД'||row.source.modelKey!==model.id)throw Error('Комплектація НСД недоступна');
 return {id:`configuration:${row.configuration_id}`,orderProductId:row.product_id,configurationId:row.configuration_id,nsdModelKey:model.id,
 name:`НСД ${model.name} · ${row.kind==='leaf'?'полотно':'блок'} · ${row.decor} · ${row.width_mm} × ${row.height_mm} мм`,price,currency:'UAH',priceFrom:false,inStock:true,previewOnly:false,categoryId:'doors',subcategoryId:'interior',imageUrl:model.image,imagePath:model.image,
 doorSelection:{kind:row.kind,decor:row.decor,glass:row.glass,width:row.width_mm},specs:[{label:'Комплектація',value:row.composition},{label:'Декор',value:row.decor},{label:'Розмір',value:`${row.width_mm} × ${row.height_mm} мм`},{label:'Тип покриття',value:'Натуральний шпон'}]};
}
