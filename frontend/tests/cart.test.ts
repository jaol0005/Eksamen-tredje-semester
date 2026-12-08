import { describe, expect, it } from 'vitest';
import { setQuantity, cartLines, cartTotalOre, cartCount, MAX_ITEMS } from '../src/lib/cart';

const menu = [
  { productId: 'a', name: 'Lasagne', priceOre: 4000 },
  { productId: 'b', name: 'Suppe', priceOre: 3500 },
];

describe('takeaway-kurv', () => {
  it('lægger antal til og fjerner varer ved 0', () => {
    let cart = setQuantity({}, 'a', 2);
    cart = setQuantity(cart, 'b', 1);
    expect(cartLines(cart)).toEqual([
      { productId: 'a', quantity: 2 },
      { productId: 'b', quantity: 1 },
    ]);
    cart = setQuantity(cart, 'b', 0);
    expect(cartLines(cart)).toEqual([{ productId: 'a', quantity: 2 }]);
  });

  it('beregner antal og visningstotal ud fra menuen', () => {
    const cart = setQuantity(setQuantity({}, 'a', 2), 'b', 1);
    expect(cartCount(cart)).toBe(3);
    expect(cartTotalOre(cart, menu)).toBe(11500);
  });

  it('tillader højst 20 retter i alt', () => {
    let cart = setQuantity({}, 'a', 19);
    cart = setQuantity(cart, 'b', 5);
    expect(cartCount(cart)).toBe(MAX_ITEMS);
    expect(cart.b).toBe(1);
  });

  it('ignorerer varer, der ikke længere er på menuen', () => {
    const cart = setQuantity({}, 'x', 1);
    expect(cartTotalOre(cart, menu)).toBe(0);
  });
});
