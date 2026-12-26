import { useEffect, useRef, useState } from 'react';
import { getStoreInfo } from '../StoreInfo';
import StoreMark from '../StoreMark';
import { formatPKR } from '../../lib/format';
import { buildRaastP2PPayload } from '../../lib/raastQr';
import { createQrDataUrl } from '../../lib/qrCode';
import { computeReceiptCoverage } from '../../lib/posReceipt';

/** 80mm receipt designed for compact thermal and browser PDF printing. */
export default function Receipt({ sale }) {
  const { order, items, method, cashier, bankAccount, coverage: coverageIn } = sale;
  const paper = useRef(null);
  useEffect(() => {
    const sizing = document.createElement('style');
    sizing.media = 'print';
    document.head.appendChild(sizing);
    function measure() {
      if (!paper.current) return;
      const height = Math.ceil(paper.current.getBoundingClientRect().height * 25.4 / 96) + 5;
      sizing.textContent = '@page { size: 80mm ' + height + 'mm; margin: 0 } @page receipt-page { size: 80mm ' + height + 'mm; margin: 0 }';
    }
    measure();
    const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(measure) : null;
    if (paper.current) observer?.observe(paper.current);
    window.addEventListener('beforeprint', measure);
    return () => { observer?.disconnect(); window.removeEventListener('beforeprint', measure); sizing.remove(); };
  }, []);
  const [paymentQr, setPaymentQr] = useState('');
  const [paymentQrError, setPaymentQrError] = useState('');
  const info = order.customer_info ?? {};
  const subtotal = Number(order.subtotal_amount ?? order.total_amount ?? 0);
  const discount = Number(order.discount_amount ?? 0);
  const total = Number(order.total_amount ?? 0);
  const coverage = coverageIn ?? computeReceiptCoverage(order);
  const {
    counterTendered,
    change,
    advanceApplied,
    laterPayments,
    totalPaid,
    balanceDue,
    counter,
  } = coverage;
  const payMethod = order.payment_method ?? method;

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
    <article ref={paper} id="receipt-print" className="mx-auto w-[302px] bg-white px-4 py-5 font-sans text-[11px] leading-[1.45] text-[#111827]">
      <header className="border-b border-dashed border-black pb-2 text-center">
        <div className="flex flex-col items-center justify-center gap-1">
          <StoreMark className="h-9" />
          <p className="font-display text-[23px] font-bold tracking-wide">D.A STORE</p>
        </div>
        <p className="text-[10px]">Clothing &amp; Fashion · dastore.online</p>
        {getStoreInfo().filter(item => ['Showroom','Phone'].includes(item.label)).map(item => <p key={item.label} className="text-[10px]">{item.value}</p>)}
      </header>

      <section className="space-y-1 border-b border-dashed border-[#94A3B8] py-3">
        <h2 className="text-center text-sm font-bold">Invoice <strong className="text-xl">#{String(order.order_number).padStart(3,'0')}</strong></h2>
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
        <div className="flex justify-between gap-3 pt-1"><span className="text-[#64748B]">Payment</span><span>{{ cash: 'Cash', bank_transfer: 'Bank transfer', credit: 'Credit' }[payMethod] || payMethod}</span></div>
        {(payMethod === 'cash' ? counterTendered > 0 : counter > 0) && (
          <div className="flex justify-between gap-3">
            <span className="text-[#64748B]">{payMethod === 'cash' ? 'Received (Cash)' : 'Received at sale'}</span>
            <span>{formatPKR(payMethod === 'cash' ? counterTendered : counter)}</span>
          </div>
        )}
        {advanceApplied > 0 && <div className="flex justify-between gap-3"><span>Advance applied</span><span>{formatPKR(advanceApplied)}</span></div>}
        {laterPayments > 0 && <div className="flex justify-between gap-3"><span>Later payments</span><span>{formatPKR(laterPayments)}</span></div>}
        {payMethod === 'credit' && counter <= 0 && order.customer_id && (
          <p className="text-[10px] text-[#64748B]">No cash at counter — balance posted to customer account (credit sale).</p>
        )}
        {order.customer_id && (
          <>
            <div className="flex justify-between gap-3 border-t border-[#CBD5E1] pt-2 font-semibold">
              <span>Paid amount</span><span>{formatPKR(totalPaid)}</span>
            </div>
            <div className={`flex justify-between gap-3 font-semibold ${balanceDue > 0 ? 'text-[#9A3412]' : 'text-[#166534]'}`}>
              <span>Remaining balance</span><span>{formatPKR(balanceDue)}</span>
            </div>
          </>
        )}
        <div className="flex justify-between gap-3"><span>Status</span><strong>{balanceDue === 0 ? 'Paid' : totalPaid > 0 ? 'Part paid' : 'Unpaid'}</strong></div>
        {change > 0 && <div className="flex justify-between gap-3 font-semibold"><span>Change</span><span>{formatPKR(change)}</span></div>}
      </section>

      {balanceDue > 0 && bankAccount && <section className="border-t border-dashed border-[#94A3B8] py-3 text-center">
        <p className="font-semibold">Pay remaining balance by Raast</p>
        <p className="mt-1 text-[10px]">Exact amount: {formatPKR(balanceDue)}</p>
        {paymentQr ? <img alt={`Raast QR to pay ${formatPKR(balanceDue)}`} src={paymentQr} className="mx-auto my-2 w-36 bg-white p-1" /> : <p role={paymentQrError ? 'alert' : 'status'} className="my-2 text-[9px]">{paymentQrError || 'Preparing payment QR…'}</p>}
        {paymentQr && <p className="text-[9px] text-[#64748B]">Scan in your bank app’s Raast or QR payment option. Confirm the recipient before paying.</p>}
      </section>}

      <footer className="border-t border-[#CBD5E1] pt-3 text-center">
        <p className="font-semibold">Thank you for shopping with us.</p>
      </footer>
    </article>
  );
}
