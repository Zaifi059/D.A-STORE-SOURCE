const round2 = (n) => Math.round(Number(n) * 100) / 100;

/**
 * Split order coverage into counter tender, advance applied at sale, and later payments.
 * Uses payment_allocations when present; falls back to order totals for fresh sales.
 *
 * @param {object} order
 * @param {{ amount: number, payments?: { received_at: string, notes?: string } }[]} allocations
 */
export function computeReceiptCoverage(order, allocations = []) {
  const total = round2(order.total_amount ?? 0);
  const counter = round2(order.amount_received ?? 0);
  const change = round2(order.change_due ?? 0);
  const totalPaid = round2(order.amount_paid ?? (order.customer_id ? counter : Math.min(counter, total)));
  const balanceDue = order.customer_id
    ? round2(order.balance_due ?? Math.max(0, total - totalPaid))
    : 0;
  const saleAt = new Date(order.created_at).getTime();
  const saleWindowMs = 120_000;

  let advanceApplied = 0;
  let laterPayments = 0;

  if (order.customer_id && allocations.length > 0) {
    for (const row of allocations) {
      const amount = round2(row.amount);
      if (!amount) continue;
      const pay = row.payments;
      if (!pay) continue;
      const receivedAt = new Date(pay.received_at).getTime();
      const notes = String(pay.notes ?? '');
      const posCounterPayment = /POS sale/i.test(notes)
        && Number.isFinite(receivedAt)
        && Math.abs(receivedAt - saleAt) <= saleWindowMs;

      if (posCounterPayment) continue;
      if (receivedAt <= saleAt + 1000) advanceApplied = round2(advanceApplied + amount);
      else laterPayments = round2(laterPayments + amount);
    }
  } else if (order.customer_id) {
    advanceApplied = round2(Math.max(0, totalPaid - Math.min(counter, total)));
  }

  const counterTendered = round2(counter + change);
  const counterApplied = round2(Math.min(counter, total));

  return {
    total,
    counter,
    counterApplied,
    counterTendered,
    change,
    advanceApplied,
    laterPayments,
    totalPaid,
    balanceDue,
  };
}

function mapReceiptItems(rows) {
  return (rows || []).map((line) => ({
    name: line.products?.name ?? 'Item',
    sku: line.products?.sku ?? '',
    size: line.size,
    color: line.color,
    quantity: line.quantity,
    price: Number(line.unit_price),
  }));
}

/**
 * Load a POS receipt snapshot from the database (fresh order row + payment splits).
 */
export async function loadPosReceipt(supabase, orderId, { method, cashier, bankAccount } = {}) {
  const { data: order, error: orderError } = await supabase
    .from('orders')
    .select('*')
    .eq('id', orderId)
    .maybeSingle();
  if (orderError) throw orderError;
  if (!order) throw new Error('Order not found.');

  const { data: itemRows, error: itemsError } = await supabase
    .from('order_items')
    .select('quantity,unit_price,size,color,products(name,sku)')
    .eq('order_id', orderId);
  if (itemsError) throw itemsError;
  const items = mapReceiptItems(itemRows);
  if (!items.length) throw new Error('Receipt lines could not be loaded for this order.');

  let allocations = [];
  if (order.customer_id) {
    const { data: allocRows, error: allocError } = await supabase
      .from('payment_allocations')
      .select('amount, payments(received_at, notes)')
      .eq('order_id', orderId);
    if (allocError) throw allocError;
    allocations = allocRows || [];
  }

  const paymentMethod = method ?? order.payment_method ?? 'cash';
  let resolvedBank = bankAccount;
  if (!resolvedBank && order.bank_account_id) {
    const { data: bank } = await supabase
      .from('bank_accounts')
      .select('id,bank_name,account_title,account_number,iban')
      .eq('id', order.bank_account_id)
      .maybeSingle();
    resolvedBank = bank || null;
  }

  return {
    order,
    items,
    method: paymentMethod,
    cashier: cashier ?? 'Cashier',
    bankAccount: resolvedBank,
    coverage: computeReceiptCoverage(order, allocations),
  };
}