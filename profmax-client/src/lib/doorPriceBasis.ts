import type { Product } from '../type/product';

const terminusLeafSeries = new Set([
  'SOLID', 'SOLID WOOD', 'CARO', 'CLASSIC', 'MODERN', 'FREZZATO',
  'LITE', 'UKRAINIAN DOORS', 'NANOFLEX', 'ELIT', 'NEO',
]);

/** Presentation only. Prices and the ordered SKU remain the supplier's own. */
export function doorPriceBasis(product: Product, en: boolean) {
  if (product.categoryId !== 'doors' || !['interior','entrance','hidden'].includes(product.subcategoryId ?? '')) return null;
  const field = (key: string) => product.specs.find(s => s.key === key || s.label === key)?.value.trim() ?? '';
  const series = field('Серія');
  if (product.priceNote === 'орієнтир серії') return en ? 'series estimate' : 'орієнтир серії';
  const brand = field('Бренд') || field('Виробник');
  const importedLeaf = (!brand || /^(terminus|термінус)$/iu.test(brand))
    && series.startsWith('Двері ') && terminusLeafSeries.has(series.slice(6));
  if (product.subcategoryId === 'interior' &&
      (/^(дверне\s+)?полотно$/iu.test(field('Ціна за')) || importedLeaf || product.priceNote === 'за полотно')) {
    return en ? 'Door leaf only · frame and trims are extra' : 'За полотно · коробка та лиштва окремо';
  }
  if (product.subcategoryId === 'hidden' && /^Двері прихованого монтажу INVISIBLE (SILVER|BLACK)$/.test(series)) {
    return en ? 'Door set · leaf, frame and hardware' : 'За блок · полотно, коробка та фурнітура';
  }
  if (product.subcategoryId === 'entrance') {
    return en ? 'Price for this version · confirm included items' : 'За це виконання · склад уточнюйте';
  }
  return en ? 'Confirm what the price includes' : 'Уточніть, що входить у ціну';
}
