import type {Product} from '../type/product';
import data from '../data/classicDecor.json';
import {withFilmDecor} from './terminusFilm';
export const classicGroup=(id:string)=>data.groups.find(g=>g.options.some(o=>o.id===id));
export const classicDecor=(name?:string)=>data.decors.find(d=>d.name===name);
export function withClassicDecor(product:Product,apiBase:string):Product {const g=classicGroup(product.id);if(!g)return product;const o=g.options.find(o=>o.id===product.id)!;return {...withFilmDecor(product,g.options,apiBase),imageUrl:apiBase+o.photo,priceFrom:product.priceFrom};}
