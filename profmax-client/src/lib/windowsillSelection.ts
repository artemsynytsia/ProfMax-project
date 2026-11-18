import type { Product } from '../type/product';

export function selectWindowsillDecor(product: Product, decor: string): Product {
  if (product.categoryId !== 'windowsills' || product.subcategoryId !== 'pvc') throw new Error('Це не підвіконня.');
  const color = product.colors?.find(c => c.name === decor && c.path && c.imageUrl);
  if (!color) throw new Error('Обраний декор підвіконня недоступний. Виберіть його знову.');
  const baseId = String(product.orderProductId ?? product.id);
  return { ...product, id: `windowsill:${baseId}:${encodeURIComponent(decor)}`, orderProductId: Number(baseId),
    windowsillDecor: decor, name: `${product.name} · ${decor}`,
    imageUrl: color.imageUrl!, imagePath: color.path!, priceNote: 'за пог. м' };
}
