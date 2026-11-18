import { loadNsdConfigurations } from './nsd.configuration';
import { currencyOf } from './money.ts';
import {configureFabricShutter} from './fabricShutterSelection';
import { selectWindowsillDecor } from './windowsillSelection.ts';
import type { Product } from '../type/product';
export async function refreshCartPrices<T extends { product: Product; quantity: number }>(items: T[], fetchProduct: (id: string) => Promise<Product>): Promise<T[]> {
  return Promise.all(items.map(async item => {
    if(item.product.fabricShutter) return {...item,product:configureFabricShutter(item.product.fabricShutter)};
    if (item.product.previewOnly) throw new Error('Тестову позицію не можна надіслати.');
    if(item.product.nsdModelKey){
      const model=await loadNsdConfigurations(item.product.nsdModelKey);
      const row=model.configurations.find(c=>c.configuration_id===item.product.configurationId&&c.product_id===item.product.orderProductId);
      const selection=item.product.doorSelection;
      if(!row||!selection||row.decor!==selection.decor||row.kind!==selection.kind||row.width_mm!==selection.width||row.glass!==selection.glass)throw new Error('Комплектація НСД змінилася. Оберіть її повторно.');
      return {...item,product:{...item.product,price:Number(row.catalog_price_amount??row.sale_price),currency:'UAH' as const,priceUnavailable:false}};
    }
    const current = await fetchProduct(String(item.product.orderProductId ?? item.product.id));
    if (item.product.windowsillDecor) {
      if (!(current.price > 0)) throw new Error('Ціна підвіконня недоступна.');
      return { ...item, product: selectWindowsillDecor(current, item.product.windowsillDecor) };
    }
    if (item.product.filmDecor) {
      if (current.id !== item.product.id || current.filmDecor !== item.product.filmDecor) throw new Error('Декор змінився. Перевірте вибір дверей.');
      if (!(current.price > 0)) throw new Error('Ціна вибраного декору недоступна.');
      return { ...item, product: { ...current, priceUnavailable: false } };
    }
    if (!(current.price > 0)) throw new Error('Ціна товару недоступна. Вибір збережено; уточніть товар у менеджера.');
    if (current.doorOptions && !item.product.configurationId) throw new Error('Оберіть точну комплектацію дверей.');
    return { ...item, product: { ...item.product, price: current.price, currency: currencyOf(current.currency), priceUnavailable: false } };
  }));
}
export function pricesChanged(before: {product:Product}[], after: {product:Product}[]): boolean {
  return before.some((item, index) => item.product.price !== after[index].product.price || currencyOf(item.product.currency) !== currencyOf(after[index].product.currency));
}
