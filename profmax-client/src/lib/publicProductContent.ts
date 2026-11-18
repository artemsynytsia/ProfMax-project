import type {ProductSpec} from '../type/product';

// Presentation-only: the original supplier metadata stays intact for internal use.
const WEB_ADDRESS=/(?:https?:\/\/|www\.)[^\s<>"']+|\b(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,24}(?:\b[^\s<>"']*)/gi;
const SOURCE_FIELD=/(?:джерел|посилан|веб[ -]?сайт|сайт|\burl\b|\bsource\b|файл.*прайс|прайс.*файл)/iu;
export function publicProductText(value:string):string{
 return value.split(/\r?\n/).map(line=>line.replace(WEB_ADDRESS,'').replace(/(?:джерело|source|посилання|сайт)(?:\s+(?:ціни|цін|фото|товару|моделі|виробника))?\s*[:—-]\s*$/iu,'').trim()).filter(Boolean).join('\n');
}
export function isPublicProductSpec(item:ProductSpec):boolean{
 return !SOURCE_FIELD.test((item.key??'')+' '+item.label)&&!item.value.match(WEB_ADDRESS);
}
