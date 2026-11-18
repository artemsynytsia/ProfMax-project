import type { DoorSelection, Product } from '../type/product';
/** Compare the same opening, edge, size and composition, so only decor adds a premium. */
export function solidDecorPremium(product: Product, selection: DoorSelection): number | null {
  if(product.doorOptions?.source.brand!=='Terminus Solid') return null;
  const rows=product.doorOptions.configurations?.filter(row=>row.kind===selection.kind&&row.glass===selection.glass&&row.width===selection.width&&Number.isFinite(row.price)&&row.price>0)??[];
  const selected=rows.find(row=>row.decor===selection.decor);
  if(!selected||!rows.length) return null;
  return Math.max(0,Math.round((selected.price-Math.min(...rows.map(row=>row.price)))*100)/100);
}
