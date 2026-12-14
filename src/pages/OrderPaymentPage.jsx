import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, CheckCircle2, Loader2, Printer, Upload } from 'lucide-react';
import BankPaymentQr from '../components/payments/BankPaymentQr';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import { formatPKR } from '../lib/format';

const input = 'w-full rounded-xl border border-white/10 bg-white/5 px-4 py-3 text-sm outline-none focus:border-lime-400';

export default function OrderPaymentPage() {
  const { token = '' } = useParams();
  const invoicePath = `/pay/${encodeURIComponent(token)}`;
  const { user } = useAuth();
  const [invoice, setInvoice] = useState(null); const [loading, setLoading] = useState(true);
  const [selectedAccountId, setSelectedAccountId] = useState('');
  const [reference, setReference] = useState(''); const [file, setFile] = useState(null); const [busy, setBusy] = useState(false); const [error, setError] = useState(''); const [notice, setNotice] = useState('');
  const load = useCallback(async () => {
    setLoading(true); setError('');
    const { data, error: queryError } = await supabase.rpc('get_payment_invoice', { p_token: token });
    if (queryError) setError(queryError.message); else if (!data) setError('This invoice could not be found.'); else {
      setInvoice(data); setReference(data.payment_reference || '');
      setSelectedAccountId((current) => current || data.bank_accounts?.[0]?.id || '');
    }
    setLoading(false);
  }, [token]);
  useEffect(() => { load(); }, [load]);
  const submitProof = async (event) => {
    event.preventDefault(); setBusy(true); setError(''); setNotice('');
    if (!file || !reference.trim()) { setBusy(false); setError('Enter the transfer reference and attach your receipt.'); return; }
    if (file.size > 5 * 1024 * 1024 || !['image/jpeg','image/png','image/webp','application/pdf'].includes(file.type)) {
      setBusy(false); setError('Choose a JPG, PNG, WebP, or PDF file up to 5 MB.'); return;
    }
    const extension = file.name.split('.').pop()?.toLowerCase().replace(/[^a-z0-9]/g, '') || 'jpg';
    const path = `${user.id}/${token}/${crypto.randomUUID()}.${extension}`;
    const { error: uploadError } = await supabase.storage.from('payment-proofs').upload(path, file, { contentType: file.type, upsert: false });
    if (uploadError) { setBusy(false); setError(uploadError.message); return; }
    const { error: submitError } = await supabase.rpc('submit_payment_proof', { p_token: token, p_reference: reference.trim(), p_proof_path: path });
    if (submitError) { await supabase.storage.from('payment-proofs').remove([path]); setBusy(false); setError(submitError.message); return; }
    setBusy(false); setFile(null); setNotice('Transfer proof sent. The store will verify it before marking the order paid.'); await load();
  };

  if (loading) return <div className="flex justify-center py-24"><Loader2 className="h-7 w-7 animate-spin text-lime-400" /></div>;
  if (!invoice) return <div className="mx-auto max-w-xl py-16 text-center"><p role="alert" className="text-red-300">{error}</p><Link to="/shop" className="mt-5 inline-flex rounded-full bg-lime-500 px-5 py-2 text-midnight">Back to store</Link></div>;
  const isBank = invoice.payment_method === 'bank_transfer';
  const selectedAccount = invoice.bank_accounts?.find((account) => account.id === selectedAccountId) || invoice.bank_accounts?.[0];
  const paymentState = String(invoice.payment_status || 'pending').replaceAll('_', ' ');
  const promoDiscount = Number(invoice.promo_discount || 0);
  return <div className="mx-auto max-w-3xl space-y-5 py-8">
    <div className="flex flex-wrap items-center gap-3"><Link to="/shop" className="inline-flex items-center gap-2 text-sm text-soft/60 hover:text-lime-300"><ArrowLeft size={16}/> Continue shopping</Link><button data-no-print onClick={() => window.print()} className="ml-auto inline-flex items-center gap-2 rounded-xl border border-white/10 px-4 py-2 text-sm"><Printer size={15}/> Print invoice</button></div>
    <section id="payment-invoice" className="invoice-sheet overflow-hidden rounded-3xl border border-white/10 bg-white text-[#17191D] shadow-2xl">
      <header className="invoice-header flex items-center justify-between gap-5 bg-[#111318] px-5 py-6 text-white sm:px-8">
        <div className="flex items-center gap-3">
          <span className="invoice-monogram flex h-11 w-11 items-center justify-center rounded-xl bg-[#C9A227] text-sm font-black text-[#111318]">DA</span>
          <div><p className="text-xl font-extrabold tracking-tight">D.A STORE</p><p className="mt-1 text-[9px] font-semibold tracking-[.2em] text-white/65">CLOTHING &amp; FASHION</p></div>
        </div>
        <div className="text-right"><p className="text-[10px] font-bold tracking-[.18em] text-white/65">CUSTOMER INVOICE</p><h1 className="mt-1 text-2xl font-extrabold sm:text-3xl">ORDER #{invoice.order_number}</h1></div>
      </header>

      <div className="invoice-content space-y-5 p-5 sm:p-8">
        <div className="invoice-meta grid grid-cols-1 overflow-hidden rounded-xl border border-[#E5E7EB] sm:grid-cols-3">
          <div className="invoice-meta-cell px-4 py-3"><p className="invoice-label">Order number</p><p className="mt-1 text-sm font-bold">#{invoice.order_number}</p></div>
          <div className="invoice-meta-cell border-t border-[#E5E7EB] px-4 py-3 sm:border-l sm:border-t-0"><p className="invoice-label">Payment method</p><p className="mt-1 text-sm font-bold">{isBank ? 'Bank transfer' : 'Cash on delivery'}</p></div>
          <div className="invoice-meta-cell border-t border-[#E5E7EB] px-4 py-3 sm:border-l sm:border-t-0"><p className="invoice-label">Payment status</p><p className="invoice-status mt-1 inline-flex rounded-full px-3 py-1 text-[10px] font-bold capitalize">{paymentState}</p></div>
        </div>

        <section className="invoice-summary">
          <h2 className="mb-2 text-sm font-bold">Order summary</h2>
          <div className="invoice-items overflow-hidden rounded-xl border border-[#E5E7EB]">
            <div className="invoice-item-grid invoice-item-head grid grid-cols-[minmax(0,1fr)_34px_78px_82px] gap-2 bg-[#F1F2F4] px-3 py-2.5 text-[9px] font-bold uppercase tracking-wide sm:grid-cols-[minmax(0,1fr)_48px_110px_110px] sm:px-4">
              <span>Item</span><span className="text-right">Qty</span><span className="text-right">Unit price</span><span className="text-right">Total</span>
            </div>
            {invoice.items?.length > 0 ? invoice.items.map((item, index) => <div key={`${item.name}-${index}`} className="invoice-item-grid invoice-item-row grid grid-cols-[minmax(0,1fr)_34px_78px_82px] items-center gap-2 border-t border-[#E5E7EB] px-3 py-3 text-[10px] sm:grid-cols-[minmax(0,1fr)_48px_110px_110px] sm:px-4">
              <div className="min-w-0"><p className="truncate font-bold">{item.name}</p>{(item.size || item.color) && <p className="mt-1 text-[9px] text-[#737780]">{[item.size, item.color].filter(Boolean).join(' / ')}</p>}</div>
              <span className="text-right">{item.quantity}</span><span className="text-right">{formatPKR(item.unit_price)}</span><span className="text-right font-bold">{formatPKR(item.unit_price * item.quantity)}</span>
            </div>) : <p className="px-4 py-5 text-xs text-[#737780]">No order items found.</p>}
          </div>
        </section>

        <div className="invoice-total flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[#E8D9A8] bg-[#F8F2DE] px-4 py-3.5">
          <div><p className="text-[10px] font-bold uppercase tracking-wide text-[#6B5720]">Exact amount to pay</p>{promoDiscount > 0 && <p className="mt-1 text-[10px] font-medium text-[#18794E]">Promo {invoice.promo_code} saved {formatPKR(promoDiscount)}</p>}</div>
          <p className="text-2xl font-extrabold text-[#111318]">{formatPKR(invoice.total_amount)}</p>
        </div>

        {isBank ? <section className="invoice-payment-section grid gap-4 sm:grid-cols-[minmax(0,1fr)_220px]">
          <div className="invoice-instructions rounded-xl border border-[#E5E7EB] p-4">
            <h2 className="text-sm font-bold">Complete your bank transfer</h2>
            {invoice.bank_accounts?.length > 1 && <label data-no-print className="mt-3 block space-y-1 text-xs text-[#626773]">Choose payment account<select value={selectedAccount?.id || ''} onChange={(event) => setSelectedAccountId(event.target.value)} className="w-full rounded-lg border border-[#D7D9DE] bg-white px-3 py-2 text-sm text-[#17191D] outline-none focus:border-[#C9A227]">{invoice.bank_accounts.map((account, index) => <option key={account.id} value={account.id}>Payment account {index + 1}</option>)}</select></label>}
            {invoice.bank_accounts?.length ? <>
              <ol className="mt-3 space-y-2 text-[11px] leading-5 text-[#444852]"><li>1. Open Raast or QR payment in your bank app.</li><li>2. Scan the QR and confirm the recipient name.</li><li>3. Pay the exact amount shown on this invoice.</li></ol>
              <p className="invoice-instruction-note mt-4 border-t border-[#E5E7EB] pt-3 text-[10px] leading-4 text-[#737780]">After paying, submit your transfer reference and receipt in your order page for manual verification.</p>
            </> : <p className="mt-3 text-xs font-medium text-amber-700">No active bank account is configured. Contact the store before transferring.</p>}
          </div>
          <div className="invoice-payment-qr rounded-xl border border-[#E5E7EB] bg-[#F7F7F5] p-3 text-center"><BankPaymentQr compact account={selectedAccount} amount={invoice.total_amount} /></div>
        </section> : <section className="invoice-cod-note rounded-xl border border-[#E5E7EB] bg-[#F7F7F5] p-4"><h2 className="text-sm font-bold">Cash on delivery</h2><p className="mt-1 text-xs leading-5 text-[#555A64]">Pay the courier when your order arrives. This payment is collected on delivery.</p></section>}

        <footer className="invoice-footer flex flex-wrap items-center justify-between gap-2 border-t border-[#E5E7EB] pt-3 text-[9px] text-[#737780]"><span>D.A STORE | CLOTHING &amp; FASHION</span><span className="capitalize">Payment state: {paymentState}</span></footer>
        <p className="text-center text-[9px] text-[#9AA0A8]">Thank you for shopping with D.A STORE.</p>
      </div>
    </section>
    {isBank && invoice.payment_status !== 'confirmed' && invoice.payment_status !== 'proof_submitted' && <section data-no-print className="rounded-3xl border border-white/10 bg-teal-deep/30 p-5 sm:p-7">
      <h2 className="text-xl font-semibold">Submit your transfer receipt</h2><p className="mt-1 text-sm text-soft/60">Enter the bank or JazzCash transaction ID and attach its receipt or screenshot. This only submits a verification request; it does not mark an order paid automatically.</p>
      {!user ? <Link to={`/login?returnTo=${encodeURIComponent(`/pay/${token}`)}`} className="mt-4 inline-flex rounded-full bg-lime-500 px-5 py-2.5 font-semibold text-midnight">Sign in to submit proof</Link> : <form onSubmit={submitProof} className="mt-4 grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
        <label className="space-y-1 text-xs text-soft/60">Transaction ID / reference<input required maxLength={120} value={reference} onChange={(e) => setReference(e.target.value)} className={input} placeholder="Bank / JazzCash reference" /></label>
        <label className="space-y-1 text-xs text-soft/60">Receipt file<input required type="file" accept="image/jpeg,image/png,image/webp,application/pdf" onChange={(e) => setFile(e.target.files?.[0] || null)} className={`${input} file:mr-2 file:border-0 file:bg-transparent`} /></label>
        <button disabled={busy} className="inline-flex items-center justify-center gap-2 rounded-full bg-lime-500 px-5 py-3 text-sm font-semibold text-midnight disabled:opacity-50"><Upload size={15}/>{busy ? 'Uploading…' : 'Submit proof'}</button>
      </form>}
      {error && <p role="alert" className="mt-3 text-sm text-red-300">{error}</p>}{notice && <p role="status" className="mt-3 text-sm text-lime-300">{notice}</p>}
    </section>}
    {isBank && invoice.payment_status === 'proof_submitted' && <p role="status" className="rounded-xl border border-lime-400/20 bg-lime-500/5 p-4 text-sm text-lime-300"><CheckCircle2 className="mr-2 inline" size={17}/> Payment proof received. Your order will be confirmed after verification.</p>}
    {invoice.payment_status === 'confirmed' && <p role="status" className="rounded-xl border border-lime-400/20 bg-lime-500/5 p-4 text-sm text-lime-300"><CheckCircle2 className="mr-2 inline" size={17}/> Payment confirmed. Thank you.</p>}
  </div>;
}
