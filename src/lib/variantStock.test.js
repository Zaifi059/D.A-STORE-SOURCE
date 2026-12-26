import { describe, expect, it } from 'vitest';
import { stockTone, variantLabel, variantStockStats } from './variantStock';

describe('variantStock', () => {
  it('labels size and color', () => {
    expect(variantLabel({ size: 'M', color: 'Black' })).toBe('M / Black');
  });

  it('classifies stock tone', () => {
    expect(stockTone(0)).toBe('out');
    expect(stockTone(3)).toBe('low');
    expect(stockTone(10)).toBe('ok');
  });

  it('summarises variant availability', () => {
    const product = {
      product_variants: [
        { id: '1', size: 'S', color: 'Red', stock_count: 0, is_active: true },
        { id: '2', size: 'M', color: 'Red', stock_count: 2, is_active: true },
        { id: '3', size: 'L', color: 'Red', stock_count: 8, is_active: true },
      ],
    };
    const stats = variantStockStats(product);
    expect(stats).toEqual({ total: 3, inStock: 2, out: 1, low: 1 });
  });
});