import { useEffect, useState } from 'react';
import { formatPKR } from '../../lib/format';
import { buildRaastP2PPayload } from '../../lib/raastQr';
import { createQrDataUrl } from '../../lib/qrCode';

/** 80mm receipt designed for compact thermal and browser PDF printing. */
export default function Receipt({ sale }) {
  const { order, items, method, cashier, bankAccount } = sale;
  const [paymentQr, setPaymentQr] = useState('');
  const [paymentQrError, setPaymentQrError] = useState('');
  const info = order.customer_info ?? {};
  const subtotal = Number(order.subtotal_amount ?? order.total_amount ?? 0);
  const discount = Number(order.discount_amount ?? 0);
  const total = Number(order.total_amount ?? 0);
<<<<<<< HEAD
  const change = Number(order.change_due ?? 0);
  const amountPaid = Number(order.amount_paid ?? order.amount_received ?? total);
  const amountTendered = amountPaid + (method === 'cash' ? change : 0);
=======
  const amountPaid = Number(order.amount_paid ?? order.amount_received ?? total);
  const amountTendered = Number(order.amount_received ?? amountPaid);
  const change = Number(order.change_due ?? 0);
>>>>>>> 2d869ceb61d4e977c17f79d51a4d8d81bcba454a
  const balanceDue = Number(order.balance_due ?? Math.max(0, total - amountPaid));

  useEffect(() => {
    let active = true;
    setPaymentQr('');
    setPaymentQrError('');
    if (!bankAccount?.iban || balanceDue <= 0) return () => { active = false; };
    try {
      const payload = buildRaastP2PPayload({ iban: bankAccount.iban, amount: balanceDue });
      createQrDataUrl(payload, { width: 384 })
        .then((image) => { if (active) setPaymentQr(image); })
        .catch(() => { if (active) setPaymentQrError('Payment QR could not be generated.'); });
    } catch {
      setPaymentQrError('Payment QR could not be generated. Check the saved IBAN.');
    }
    return () => { active = false; };
  }, [bankAccount?.iban, balanceDue]);

  return (
    <article id="receipt-print" className="mx-auto w-[302px] bg-white px-4 py-5 font-sans text-[11px] leading-[1.45] text-[#111827]">
      <header className="border-b-2 border-[#14532D] pb-3 text-center">
        <p className="font-display text-[23px] font-bold tracking-wide">D.A STORE</p>
        <p className="mt-1 text-[9px] font-semibold uppercase tracking-[.2em] text-[#166534]">Sales receipt</p>
        <p className="mt-1 text-[9px] text-[#64748B]">Clothing &amp; Fashion · PKR</p>
      </header>

      <section className="space-y-1 border-b border-dashed border-[#94A3B8] py-3">
        <div className="flex justify-between gap-3"><span className="text-[#64748B]">Receipt / order</span><strong>#{order.order_number}</strong></div>
        <div className="flex justify-between gap-3"><span className="text-[#64748B]">Date</span><span>{new Date(order.created_at).toLocaleString('en-PK', { dateStyle: 'medium', timeStyle: 'short' })}</span></div>
        <div className="flex justify-between gap-3"><span className="text-[#64748B]">Served by</span><span className="truncate">{cashier || 'D.A STORE'}</span></div>
        <div className="flex justify-between gap-3"><span className="text-[#64748B]">Customer</span><span className="truncate text-right">{info.name ?? 'Walk-in'}{info.customer_code ? ` (${info.customer_code})` : ''}</span></div>
        {info.phone && <div className="flex justify-between gap-3"><span className="text-[#64748B]">Phone</span><span>{info.phone}</span></div>}
      </section>

      <section className="py-3">
        <table className="w-full table-fixed border-collapse">
          <thead>
            <tr className="border-b border-[#CBD5E1] text-left text-[9px] uppercase tracking-wide text-[#64748B]">
              <th className="w-[48%] pb-1.5 font-semibold">Item</th>
              <th className="w-[16%] pb-1.5 text-center font-semibold">Qty</th>
              <th className="w-[36%] pb-1.5 text-right font-semibold">Amount</th>
            </tr>
          </thead>
          <tbody>
            {items.map((item, index) => (
              <tr key={`${item.id ?? item.sku ?? item.name}-${index}`} className="align-top">
                <td className="py-2 pr-1">
                  <p className="break-words font-semibold">{item.name}</p>
                  {(item.size || item.color) && <p className="text-[9px] text-[#64748B]">{[item.size, item.color].filter(Boolean).join(' · ')}</p>}
                  {item.sku && <p className="text-[9px] text-[#64748B]">SKU {item.sku}</p>}
                  <p className="text-[9px] text-[#64748B]">{formatPKR(item.price)} each</p>
                </td>
                <td className="py-2 text-center tabular-nums">{item.quantity}</td>
                <td className="py-2 text-right font-medium tabular-nums">{formatPKR(Number(item.price) * Number(item.quantity))}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section className="space-y-1.5 border-t border-dashed border-[#94A3B8] py-3">
        <div className="flex justify-between gap-3"><span className="text-[#64748B]">Subtotal</span><span>{formatPKR(subtotal)}</span></div>
        {discount > 0 && <div className="flex justify-between gap-3"><span className="text-[#64748B]">Discount</span><span>-{formatPKR(discount)}</span></div>}
        <div className="flex justify-between gap-3 border-t border-[#CBD5E1] pt-2 text-[14px] font-bold"><span>Total</span><span>{formatPKR(total)}</span></div>
        <div className="flex justify-between gap-3 pt-1"><span className="text-[#64748B]">Payment</span><span>{method === 'cash' ? 'Cash' : 'Bank transfer'}</span></div>
<<<<<<< HEAD
        <div className="flex justify-between gap-3"><span className="text-[#64748B]">{method === 'cash' ? 'Received (Cash)' : 'Received'}</span><span>{formatPKR(amountTendered)}</span></div>
=======
        <div className="flex justify-between gap-3"><span className="text-[#64748B]">Received</span><span>{formatPKR(amountTendered)}</span></div>
>>>>>>> 2d869ceb61d4e977c17f79d51a4d8d81bcba454a
        {change > 0 && <div className="flex justify-between gap-3 font-semibold"><span>Change</span><span>{formatPKR(change)}</span></div>}
        {balanceDue > 0 && order.customer_id && <div className="flex justify-between gap-3 font-semibold text-[#9A3412]"><span>Balance on account</span><span>{formatPKR(balanceDue)}</span></div>}
      </section>

      {balanceDue > 0 && bankAccount && <section className="border-t border-dashed border-[#94A3B8] py-3 text-center">
        <p className="font-semibold">Pay remaining balance by Raast</p>
        <p className="mt-1 text-[10px]">Exact amount: {formatPKR(balanceDue)}</p>
        {paymentQr ? <img alt={`Raast QR to pay ${formatPKR(balanceDue)}`} src={paymentQr} className="mx-auto my-2 w-36 bg-white p-1" /> : <p role={paymentQrError ? 'alert' : 'status'} className="my-2 text-[9px]">{paymentQrError || 'Preparing payment QR…'}</p>}
        {paymentQr && <p className="text-[9px] text-[#64748B]">Scan in your bank app’s Raast or QR payment option. Confirm the recipient before paying.</p>}
      </section>}

      <footer className="border-t border-[#CBD5E1] pt-3 text-center">
        <p className="font-semibold">Thank you for shopping with us.</p>
        <p className="mt-1 text-[9px] text-[#64748B]">Keep this receipt for exchanges and returns.</p>
      </footer>
    </article>
  );
}
