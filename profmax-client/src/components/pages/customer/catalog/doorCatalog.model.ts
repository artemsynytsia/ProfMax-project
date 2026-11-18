import type { Product } from '../../../../type/product';

export type Finish = 'paint' | 'film' | 'veneer';
export const FINISHES: { value: Finish; uk: string; en: string }[] = [
  { value: 'paint', uk: 'Фарба', en: 'Paint' },
  { value: 'film', uk: 'Плівка', en: 'Film' },
  { value: 'veneer', uk: 'Шпон', en: 'Veneer' },
];
export interface DoorFilters { brands: string[]; finishes: string[]; glass: string[]; min: string; max: string; collections?: string[] }
export interface DoorModel { key: string; name: string; brand: string; products: Product[]; primary: Product; image: string; price: number; priceFrom: boolean }
// Exact series labels emitted by the project's Terminus price-list importer.
// Imported cards often omit the manufacturer from their displayed name.
const TERMINUS_SERIES = new Set(['SOLID', 'SOLID WOOD', 'CARO', 'CLASSIC', 'MODERN', 'FREZZATO', 'LITE', 'UKRAINIAN DOORS', 'NANOFLEX', 'ELIT', 'NEO', 'INVISIBLE SILVER', 'INVISIBLE BLACK']);
function terminusSeries(product: Product): string {
  return spec(product, 'Серія').replace(/^Двері(?: прихованого монтажу)?\s+/i, '').trim().toUpperCase();
}
export function spec(product: Product, ...keys: string[]): string {
  return product.specs.find(s => keys.some(k => k.toLowerCase() === (s.key ?? s.label).toLowerCase()))?.value ?? '';
}
export function brandOf(product: Product): string {
  const brand = spec(product, 'Бренд', 'Виробник', 'brand', 'manufacturer');
  if (brand) return brand;
  // Only names that actually identify a manufacturer are inferred.
  if (/estetdoors/i.test(product.name)) return 'Estetdoors';
  if (/горганія|gorgania/i.test(product.name)) return 'Горганія';
  if (/terminus|terminys|термінус/i.test(product.name)) return 'Terminus';
  if (/zahid doors/i.test(product.name)) return 'Zahid Doors';
  if (TERMINUS_SERIES.has(terminusSeries(product))) return 'Terminus';
  return '';
}
export function finishOf(product: Product): Finish | '' {
  const text = [spec(product, 'Тип покриття', 'Покриття', 'coating', 'finish'), spec(product, 'Категорія покриття'), spec(product, 'Матеріал'), spec(product, 'Колекція') === 'Плівка' ? 'Плівка' : ''].join(' ').toLowerCase();
  // Eco-veneer is a synthetic film, not natural wood veneer.
  if (/еко[\s-]*шпон|эко[\s-]*шпон|eco[\s-]*veneer|\bpvc\b|\bpp\b|nanoflex/.test(text)) return 'film';
  if (/шпон|veneer/.test(text)) return 'veneer';
  if (/плів|плен|пвх|pvc|film|ламін/.test(text)) return 'film';
  if (/фарб|емаль|paint/.test(text)) return 'paint';
  if (brandOf(product) === 'Terminus' && ['CARO', 'CLASSIC', 'MODERN'].includes(terminusSeries(product))) return 'veneer';
  return '';
}
export function glassOf(product: Product): string {
  const text = [spec(product, 'Скло', 'Тип скла', 'glass'), spec(product, 'Виконання')].join(' ').toLowerCase();
  if (/глух|без скла|solid/.test(text)) return 'solid';
  if (/сатин|скло|ромб|квадрат|glass/.test(text)) return 'glass';
  return '';
}
export function matchesDoor(product: Product, filters: DoorFilters): boolean {
  return (!filters.brands.length || filters.brands.includes(brandOf(product)))
    && (!(filters.collections?.length) || filters.collections.includes(spec(product, 'Колекція')))
    && (!filters.finishes.length || filters.finishes.includes(finishOf(product)) || (filters.finishes.includes('paint') && /Фарба/.test(spec(product, 'Доступні покриття'))))
    && (!filters.glass.length || filters.glass.includes(glassOf(product)))
    && (filters.min === '' || (!product.priceUnavailable && product.price >= Number(filters.min)))
    && (filters.max === '' || (!product.priceUnavailable && product.price <= Number(filters.max)));
}
export function modelIdentity(product: Product): { key: string; name: string } {
  const brand = brandOf(product);
  const model = spec(product, 'Модель').split('(')[0].trim().replace(/^модель\s*/i, '');
  const collection = spec(product, 'Колекція');
  if (brand === 'ABWEHR' && spec(product,'Модель')) return {key: ['ABWEHR',spec(product,'Серія'),spec(product,'Модель'),spec(product,'Артикул виробника')].join('|'),name:spec(product,'Модель')};
  if (brand === 'Straj' && spec(product,'Група Straj')) return {key:'Straj|'+spec(product,'Група Straj'),name:spec(product,'Модель')};
  if (brand === 'Bulat Doors' && spec(product,'Група Bulat')) return {key:'Bulat|'+spec(product,'Група Bulat'),name:spec(product,'Модель')};
  if (brand==='Qdoors'&&spec(product,'Група Qdoors')) return {key:'Qdoors|'+spec(product,'Група Qdoors'),name:spec(product,'Модель')};
  // Estet variants have explicit model + collection metadata from the price list.
  // Other suppliers retain their server-defined groups; no visual/name guessing.
  if (brand === 'Estetdoors' && model && collection && product.subcategoryId === 'interior') {
    const name = collection === 'Плівка'
      ? model.replace(/^Дверне полотно\s*/i, '').replace(/"\s*,\s*"/g, ' / ').replace(/"/g, '').replace(/\s*-\s*/g, '-').replace(/ГЛУХЕ/g, '· глухе')
      : model.toLowerCase().startsWith(collection.toLowerCase()) ? model.replace(/^LOFTSmooth/i, 'LOFT Smooth') : `${collection} ${model}`;
    return { key: `${brand}|${product.subcategoryId}|${collection}|${model}`.toLowerCase(), name };
  }
  return { key: `product:${product.id}`, name: product.name.replace(/^Estetdoors\s+/i, '') };
}
export function groupDoors(products: Product[]): DoorModel[] {
  const groups = new Map<string, DoorModel>();
  for (const product of products) {
    const identity = modelIdentity(product);
    let group = groups.get(identity.key);
    if (!group) {
      group = { ...identity, brand: brandOf(product), products: [], primary: product, image: product.imageUrl, price: product.price, priceFrom: !!product.priceFrom };
      groups.set(identity.key, group);
    }
    group.products.push(product);
    if (!group.image && product.imageUrl) group.image = product.imageUrl;
    if (product.price < group.price) { group.price = product.price; group.primary = product; }
  }
  for (const group of groups.values()) {
    group.products.sort((a, b) => a.price - b.price || Number(a.id) - Number(b.id));
    group.priceFrom = group.products.some(p => p.price > group.price || p.priceFrom);
  }
  return [...groups.values()];
}
