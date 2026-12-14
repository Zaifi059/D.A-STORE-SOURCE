import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
<<<<<<< HEAD
import { ArrowLeft, CheckCircle2, Loader2, MessageCircle, Printer, Upload } from 'lucide-react';
=======
import { ArrowLeft, CheckCircle2, Loader2, Printer, Upload } from 'lucide-react';
>>>>>>> 2d869ceb61d4e977c17f79d51a4d8d81bcba454a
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
<<<<<<< HEAD
  const orderLines = (invoice.items || []).map((item) => `${item.quantity} × ${item.name}${item.size ? ` (${item.size}${item.color ? `, ${item.color}` : ''})` : ''} — ${formatPKR(item.unit_price * item.quantity)}`);
  const confirmMessage = encodeURIComponent(`Hello D.A Store, please confirm my order #${invoice.order_number}.\n${orderLines.join('\n')}\nTotal: ${formatPKR(invoice.total_amount)}`);
=======
>>>>>>> 2d869ceb61d4e977c17f79d51a4d8d81bcba454a
  return <div className="mx-auto max-w-3xl space-y-5 py-8">
    <div className="flex flex-wrap items-center gap-3"><Link to="/shop" className="inline-flex items-center gap-2 text-sm text-soft/60 hover:text-lime-300"><ArrowLeft size={16}/> Continue shopping</Link><button data-no-print onClick={() => window.print()} className="ml-auto inline-flex items-center gap-2 rounded-xl border border-white/10 px-4 py-2 text-sm"><Printer size={15}/> Print invoice</button></div>
    <section id="payment-invoice" className="grid gap-6 rounded-3xl border border-white/10 bg-teal-deep/40 p-5 sm:grid-cols-[minmax(0,1fr)_240px] sm:p-7">
      <div className="space-y-5">
        <div><p className="text-xs uppercase tracking-[.2em] text-lime-400">D.A STORE · INVOICE</p><h1 className="mt-2 font-display text-3xl font-bold">Order #{invoice.order_number}</h1><p className="mt-2 text-sm text-soft/60">{isBank ? 'Bank transfer' : 'Cash on delivery'}</p></div>
        <div className="rounded-2xl border border-lime-400/20 bg-black/20 p-4"><p className="text-xs text-soft/50">Amount due</p><p className="mt-1 text-3xl font-semibold text-lime-300">{formatPKR(invoice.total_amount)}</p></div>
<<<<<<< HEAD
        {invoice.items?.length > 0 && <div><h2 className="mb-2 text-sm font-semibold">Order summary</h2><ul className="space-y-2">{invoice.items.map((item, index) => <li key={`${item.name}-${index}`} className="flex justify-between gap-3 text-xs text-soft/65"><span>{item.quantity} × {item.name}{item.size && ` · ${item.size}${item.color ? ` / ${item.color}` : ''}`}</span><span className="shrink-0">{formatPKR(item.unit_price * item.quantity)}</span></li>)}</ul></div>}
=======
>>>>>>> 2d869ceb61d4e977c17f79d51a4d8d81bcba454a
        {isBank && <div className="space-y-3"><h2 className="font-semibold">Pay by bank transfer</h2>{invoice.bank_accounts?.length ? <>
            {invoice.bank_accounts.length > 1 && <label data-no-print className="block space-y-1 text-xs text-soft/60">Choose payment account<select value={selectedAccount?.id || ''} onChange={(event) => setSelectedAccountId(event.target.value)} className={input}>{invoice.bank_accounts.map((account, index) => <option key={account.id} value={account.id}>Payment account {index + 1}</option>)}</select></label>}
            <p className="rounded-xl border border-white/10 p-3 text-xs leading-5 text-soft/60">Open the Raast or QR payment option in your bank app and scan this payment QR. It fills the IBAN and exact bill amount. Check the recipient name before paying, then submit your transfer reference and receipt below.</p>
          </> : <p className="text-sm text-amber-300">No active bank account is configured. Contact the store before transferring.</p>}
        </div>}
        {!isBank && <p className="text-sm text-soft/60">Pay the courier when your order arrives.</p>}
        <p className="text-xs text-soft/45">Payment state: <span className="capitalize">{invoice.payment_status.replaceAll('_',' ')}</span></p>
      </div>
      <div className="space-y-2 text-center">
        {isBank ? <BankPaymentQr account={selectedAccount} amount={invoice.total_amount} /> : <>
          <p className="text-sm font-semibold">Cash on delivery</p>
          <div className="rounded-xl border border-white/10 bg-black/20 p-4 text-left text-xs leading-5 text-soft/60">
            This order is payable to the courier on delivery. A bill link QR is not a bank payment QR, so it cannot be scanned in a banking app.
          </div>
          <p className="text-[11px] text-soft/50">To pay by bank app with the amount and account filled in, choose Bank Transfer at checkout.</p>
          <Link className="text-xs text-lime-300 underline underline-offset-2" to={invoicePath}>Open this invoice</Link>
        </>}
      </div>
    </section>
<<<<<<< HEAD
    <a data-no-print href={`https://wa.me/923096900447?text=${confirmMessage}`} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 rounded-full border border-[#C9A227]/60 px-5 py-3 text-sm font-semibold text-[#E6C75A] transition hover:bg-[#C9A227]/10"><MessageCircle size={17} /> Confirm order on WhatsApp</a>
=======
>>>>>>> 2d869ceb61d4e977c17f79d51a4d8d81bcba454a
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
