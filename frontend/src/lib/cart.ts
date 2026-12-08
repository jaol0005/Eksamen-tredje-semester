// Takeaway-kurven i appen. Prisen her er kun til visning; serveren beregner det endelige beløb.
export const MAX_ITEMS = 20;

export type Cart = Record<string, number>;
export type MenuItem = { productId: string; name: string; priceOre: number; description?: string };

export function cartCount(cart: Cart): number {
  return Object.values(cart).reduce((sum, n) => sum + n, 0);
}

/** Sætter antal for en ret; holder kurven på højst MAX_ITEMS retter i alt. */
export function setQuantity(cart: Cart, productId: string, quantity: number): Cart {
  const others = cartCount(cart) - (cart[productId] ?? 0);
  const q = Math.max(0, Math.min(Math.floor(quantity), MAX_ITEMS - others));
  const next = { ...cart };
  if (q === 0) delete next[productId];
  else next[productId] = q;
  return next;
}

export function cartLines(cart: Cart): { productId: string; quantity: number }[] {
  return Object.entries(cart).map(([productId, quantity]) => ({ productId, quantity }));
}

export function cartTotalOre(cart: Cart, menu: MenuItem[]): number {
  return cartLines(cart).reduce((sum, l) => sum + (menu.find((m) => m.productId === l.productId)?.priceOre ?? 0) * l.quantity, 0);
}
