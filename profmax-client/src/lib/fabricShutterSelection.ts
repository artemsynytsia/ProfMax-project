import products from '../components/pages/customer/catalog/shuttersProducts.json';
import rates from '../components/pages/customer/catalog/shuttersRetailPrices.json';
import {calculateShutter,type ShutterRate} from '../components/pages/customer/catalog/shuttersCalculation';
import type {Product} from '../type/product';
export type FabricShutterSelection={fabricId:string;widthMm:number;heightMm:number;system:string;color:string};
export function configureFabricShutter(selection:FabricShutterSelection):Product {
 const p=products.find(p=>p.id===selection.fabricId);
 const data=(rates as Record<string,{options:ShutterRate[]}>)[selection.fabricId];
 const rate=data?.options.find(r=>r.system===selection.system&&r.color===selection.color);
 if(!p||!rate||![selection.widthMm,selection.heightMm].every(n=>Number.isSafeInteger(n)&&n>0))throw Error('Оберіть тканину, розміри та механізм.');
 const result=calculateShutter(String(selection.widthMm/10),String(selection.heightMm/10),rate,p.name);
 if(result.total===undefined)throw Error(result.error);
 const canonical={fabricId:p.id,widthMm:selection.widthMm,heightMm:selection.heightMm,system:rate.system,color:rate.color};
 return {id:'fabric-shutter:'+JSON.stringify(Object.values(canonical)),orderProductId:900000+Number(p.id),fabricShutter:canonical,
 name:p.name+' · '+selection.widthMm+' × '+selection.heightMm+' мм · '+rate.system+' · '+rate.color,
 imageUrl:p.image,imagePath:p.image,specs:[],categoryId:'shutters',subcategoryId:p.type,inStock:true,
 price:result.total,currency:'EUR',priceNote:'за виріб',description:result.billedArea+' м² × '+rate.rate+' €/м²'};
}
