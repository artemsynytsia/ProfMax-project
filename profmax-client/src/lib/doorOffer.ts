import type { Product } from '../type/product';

/** Classify only explicit composition; names and prices are not evidence. */
export function doorOffer(product: Pick<Product, 'categoryId' | 'subcategoryId' | 'specs'>) {
  if (product.categoryId !== 'doors' || product.subcategoryId !== 'interior') return null;
  const composition = product.specs.find((spec) => spec.key === 'Комплектація')?.value.trim() ?? '';
  if (/^(?:дверне\s+)?полотно\s*$/iu.test(composition)) {
    return { kind: 'leaf' as const, standardSet: false };
  }
  const hasSetParts = /полотно/iu.test(composition) && /короб/iu.test(composition) && /лиштв/iu.test(composition);
  const standardSet = hasSetParts && /без добору/iu.test(composition) && !/обидв|дв[іо]\s+сторон|2\s*сторон/iu.test(composition);
  if (/^комплект(?:\s|:|$)/iu.test(composition) || hasSetParts) {
    return { kind: 'set' as const, standardSet };
  }
  return null;
}
