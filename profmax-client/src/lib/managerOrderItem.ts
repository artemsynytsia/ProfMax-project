import type { Product } from '../type/product';

/** Persist a database configuration, never the catalogue group or synthetic cart ID. */
export function managerOrderItem(product: Product): { product_id: number; configuration_id?: number; quantity: number } {
  const productId = product.configurationId ? product.orderProductId : Number(product.id);
  if (product.previewOnly || (product.doorOptions && !product.configurationId)
    || !Number.isSafeInteger(productId) || Number(productId) <= 0
    || (product.configurationId !== undefined && (!Number.isSafeInteger(product.configurationId) || product.configurationId <= 0))) {
    throw new Error('Оберіть підтверджену комплектацію дверей перед додаванням у замовлення.');
  }
  return { product_id: Number(productId), ...(product.configurationId ? { configuration_id: product.configurationId } : {}), quantity: 1 };
}
