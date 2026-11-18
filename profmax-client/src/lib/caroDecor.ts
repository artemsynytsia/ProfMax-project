import type { Product } from '../type/product';
import { withFilmDecor } from './terminusFilm';
import data from '../data/caroDecor.json';
export function withCaroDecor(product:Product,apiBase:string):Product {const group=data.groups.find(g=>g.options.some(o=>o.id===product.id));if(!group)return product;const result=withFilmDecor(product,group.options,apiBase);const photo=group.options.find(o=>o.id===product.id)?.photo??group.baseImage;return {...result,name:result.name.replace(/CARO 53 ПГ\((02|03)\)/,'CARO 53 ПО($1)'),imageUrl:apiBase+photo,priceFrom:product.priceFrom,specs:result.specs.map(s=>s.key==='Модель'?{...s,value:group.model}:s)};}
export const caroGroup=(id:string)=>data.groups.find(g=>g.options.some(o=>o.id===id));
export const caroDecor=(name?:string)=>data.decors.find(d=>d.name===name);
