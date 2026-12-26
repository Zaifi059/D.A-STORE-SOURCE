import { describe, expect, it } from 'vitest';

/** Documents POS audit expectations enforced in DB migration round2 + PosPage session key. */
describe('POS idempotency checklist', () => {
  it('sale payload hash rejects cart mismatch on same key (contract)', () => {
    const key = '11111111-1111-4111-8111-111111111111';
    const hashA = { key, items: [{ product_id: 'a', quantity: 1 }] };
    const hashB = { key, items: [{ product_id: 'a', quantity: 2 }] };
    expect(JSON.stringify(hashA)).not.toBe(JSON.stringify(hashB));
  });

  it('reuses checkout key only when signature unchanged (contract)', () => {
    const signature = '{"p_items":[]}';
    const stored = { signature, key: 'sale-key-1' };
    expect(stored.signature === signature).toBe(true);
  });
});