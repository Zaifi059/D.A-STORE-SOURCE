import { describe, expect, it } from 'vitest';
import { computeReceiptCoverage } from './posReceipt';

describe('computeReceiptCoverage', () => {
  const orderBase = {
    created_at: '2026-11-27T12:00:00.000Z',
    total_amount: 1000,
    amount_received: 200,
    change_due: 0,
    customer_id: 'cust-1',
  };

  it('splits advance at sale vs later payments from allocations', () => {
    const order = { ...orderBase, amount_paid: 700, balance_due: 300 };
    const allocations = [
      {
        amount: 200,
        payments: { received_at: '2026-11-27T12:00:01.000Z', notes: 'POS sale 42' },
      },
      {
        amount: 500,
        payments: { received_at: '2026-11-20T10:00:00.000Z', notes: 'Deposit' },
      },
      {
        amount: 200,
        payments: { received_at: '2026-11-28T09:00:00.000Z', notes: 'Payment 7' },
      },
    ];
    const c = computeReceiptCoverage(order, allocations);
    expect(c.advanceApplied).toBe(500);
    expect(c.laterPayments).toBe(200);
    expect(c.counter).toBe(200);
    expect(c.totalPaid).toBe(700);
    expect(c.balanceDue).toBe(300);
  });

  it('falls back to amount_paid minus counter when allocations are missing', () => {
    const order = { ...orderBase, amount_paid: 450, balance_due: 550 };
    const c = computeReceiptCoverage(order, []);
    expect(c.advanceApplied).toBe(250);
    expect(c.laterPayments).toBe(0);
  });
});