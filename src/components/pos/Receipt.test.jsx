import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import Receipt from './Receipt';

describe('Receipt', () => {
  it('prints cash tendered and change without showing a walk-in account balance', () => {
    render(
      <Receipt sale={{
        order: {
          order_number: 'POS-1',
          created_at: '2026-11-27T12:00:00.000Z',
          customer_info: { name: 'Walk-in customer' },
          total_amount: 100,
          amount_received: 100,
          change_due: 20,
          balance_due: 100,
        },
        items: [{ name: 'Shirt', quantity: 1, price: 100 }],
        method: 'cash',
        cashier: 'Cashier',
        coverage: {
          total: 100,
          counter: 100,
          counterTendered: 120,
          change: 20,
          advanceApplied: 0,
          laterPayments: 0,
          totalPaid: 100,
          balanceDue: 0,
        },
      }} />
    );

    expect(screen.getByText('Received (Cash)').parentElement).toHaveTextContent('Rs. 120');
    expect(screen.getByText('Change').parentElement).toHaveTextContent('Rs. 20');
    expect(screen.queryByText('Balance on account')).not.toBeInTheDocument();
  });

  it('shows advance, later payments, total paid, and remaining balance for credit customers', () => {
    render(
      <Receipt sale={{
        order: {
          order_number: 15,
          created_at: '2026-11-27T12:00:00.000Z',
          customer_id: 'cust-1',
          customer_info: { name: 'Ali Khan', customer_code: 'C-01' },
          payment_method: 'cash',
          subtotal_amount: 1000,
          discount_amount: 0,
          total_amount: 1000,
          amount_received: 200,
          change_due: 0,
          amount_paid: 700,
          balance_due: 300,
        },
        items: [{ name: 'Shirt', quantity: 1, price: 1000 }],
        method: 'cash',
        cashier: 'Cashier',
        coverage: {
          total: 1000,
          counter: 200,
          counterTendered: 200,
          change: 0,
          advanceApplied: 500,
          laterPayments: 0,
          totalPaid: 700,
          balanceDue: 300,
        },
      }} />
    );

    expect(screen.getByText('Advance applied').parentElement).toHaveTextContent('Rs. 500');
    expect(screen.getByText('Paid amount').parentElement).toHaveTextContent('Rs. 700');
    expect(screen.getByText('Remaining balance').parentElement).toHaveTextContent('Rs. 300');
    expect(screen.getByText('Part paid')).toBeInTheDocument();
  });

  it('shows paid zero and full remaining on a credit-method POS sale', () => {
    render(
      <Receipt sale={{
        order: {
          order_number: 88,
          created_at: '2026-11-27T12:00:00.000Z',
          customer_id: 'cust-1',
          customer_info: { name: 'Ali Khan' },
          payment_method: 'credit',
          total_amount: 5000,
          amount_received: 0,
          change_due: 0,
          amount_paid: 0,
          balance_due: 5000,
        },
        items: [{ name: 'Suit', quantity: 1, price: 5000 }],
        method: 'credit',
        cashier: 'Cashier',
        coverage: {
          total: 5000,
          counter: 0,
          counterTendered: 0,
          change: 0,
          advanceApplied: 0,
          laterPayments: 0,
          totalPaid: 0,
          balanceDue: 5000,
        },
      }} />
    );

    expect(screen.getByText('Credit')).toBeInTheDocument();
    expect(screen.getByText('Paid amount').parentElement).toHaveTextContent('Rs. 0');
    expect(screen.getByText('Remaining balance').parentElement).toHaveTextContent('Rs. 5,000');
    expect(screen.getByText('Unpaid')).toBeInTheDocument();
  });
});
