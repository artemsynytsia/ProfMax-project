export const MAX_CART_QUANTITY = 99;

/** Change one configuration only; deleting a line remains a separate action. */
export function updateCartQuantity<T extends { product: { id: string }; quantity: number }>(items: T[], productId: string, quantity: number): T[] {
  if (!Number.isFinite(quantity)) return items;
  const next = Math.max(1, Math.min(MAX_CART_QUANTITY, Math.trunc(quantity)));
  return items.map((item) => item.product.id === productId ? { ...item, quantity: next } : item);
}
