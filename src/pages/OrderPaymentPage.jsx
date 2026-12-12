import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, CheckCircle2, Copy, Loader2, Printer, Upload } from 'lucide-react';
import QRCode from 'qrcode';
import BankPaymentQr from '../components/payments/BankPaymentQr';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import { formatPKR } from '../lib/format';

const input = 'w-full rounded-xl border border-white/10 bg-white/5 px-4 py-3 text-sm outline-none focus:border-lime-400';

export default function OrderPaymentPage() {
  const { token = '' } = useParams();
  const { user } = useAuth();
  const [invoice, setInvoice] = useState(null); const [qr, setQr] = useState(''); const [loading, setLoading] = useState(true);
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
  useEffect(() => {
    if (!invoice || !token) return;
    if (invoice.payment_method === 'bank_transfer') { setQr(''); return; }
    const payload = `${window.location.origin}/pay/${token}`;
    let active = true;
    QRCode.toDataURL(payload, { errorCorrectionLevel: 'M', margin: 2, width: 300, color: { dark: '#07100d', light: '#ffffff' } })
      .then((value) => { if (active) setQr(value); }).catch(() => { if (active) setQr(''); });
    return () => { active = false; };
  }, [invoice, selectedAccountId, token]);
  const copy = async (text) => { try { await navigator.clipboard.writeText(text); setNotice('Copied to clipboard.'); } catch { setNotice('Select and copy the account details.'); } };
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
  return <div className="mx-auto max-w-3xl space-y-5 py-8">
    <div className="flex flex-wrap items-center gap-3"><Link to="/shop" className="inline-flex items-center gap-2 text-sm text-soft/60 hover:text-lime-300"><ArrowLeft size={16}/> Continue shopping</Link><button data-no-print onClick={() => window.print()} className="ml-auto inline-flex items-center gap-2 rounded-xl border border-white/10 px-4 py-2 text-sm"><Printer size={15}/> Print invoice</button></div>
    <section id="payment-invoice" className="grid gap-6 rounded-3xl border border-white/10 bg-teal-deep/40 p-5 sm:grid-cols-[minmax(0,1fr)_240px] sm:p-7">
      <div className="space-y-5">
        <div><p className="text-xs uppercase tracking-[.2em] text-lime-400">D.A STORE · INVOICE</p><h1 className="mt-2 font-display text-3xl font-bold">Order #{invoice.order_number}</h1><p className="mt-2 text-sm text-soft/60">{isBank ? 'Bank transfer' : 'Cash on delivery'}</p></div>
        <div className="rounded-2xl border border-lime-400/20 bg-black/20 p-4"><p className="text-xs text-soft/50">Amount due</p><p className="mt-1 text-3xl font-semibold text-lime-300">{formatPKR(invoice.total_amount)}</p></div>
        {isBank && <div className="space-y-3"><h2 className="font-semibold">Pay by bank or wallet</h2>{invoice.bank_accounts?.length ? <>
            {invoice.bank_accounts.length > 1 && <label data-no-print className="block space-y-1 text-xs text-soft/60">Choose account<select value={selectedAccount?.id || ''} onChange={(event) => setSelectedAccountId(event.target.value)} className={input}>{invoice.bank_accounts.map((account) => <option key={account.id} value={account.id}>{account.bank_name} · {account.account_title}</option>)}</select></label>}
            {selectedAccount && <article className="rounded-2xl border border-white/10 p-4"><p className="font-semibold">{selectedAccount.account_title}</p><p className="mt-1 text-sm text-soft/60">{selectedAccount.bank_name}</p><p className="mt-3 text-[11px] uppercase tracking-wide text-soft/45">IBAN</p><p className="break-all font-mono text-sm text-lime-300">{selectedAccount.iban}</p>{selectedAccount.account_number && <><p className="mt-3 text-[11px] uppercase tracking-wide text-soft/45">Account number</p><p className="font-mono text-sm">{selectedAccount.account_number}</p></>}<button data-no-print onClick={() => copy(selectedAccount.iban)} className="mt-3 inline-flex items-center gap-2 text-xs text-soft/60 hover:text-lime-300"><Copy size={13}/> Copy IBAN</button></article>}
            <p className="rounded-xl border border-white/10 p-3 text-xs leading-5 text-soft/60">Open your bank or wallet app and scan this payment QR. It fills the IBAN and exact bill amount. Check the account title in your app before paying, then submit your transfer reference and receipt below.</p>
          </> : <p className="text-sm text-amber-300">No active bank account is configured. Contact the store before transferring.</p>}
        </div>}
        {!isBank && <p className="text-sm text-soft/60">Pay the courier when your order arrives.</p>}
        <p className="text-xs text-soft/45">Payment state: <span className="capitalize">{invoice.payment_status.replaceAll('_',' ')}</span></p>
      </div>
      <div className="space-y-2 text-center">{isBank ? <BankPaymentQr account={selectedAccount} amount={invoice.total_amount} reference={`DA STORE ${invoice.order_number}`} /> : <><p className="text-sm font-semibold">Order QR</p>{qr ? <img alt={`Invoice QR for order ${invoice.order_number}`} src={qr} className="mx-auto w-full max-w-[220px] rounded-xl bg-white p-2"/> : <div className="mx-auto flex aspect-square w-full max-w-[220px] items-center justify-center rounded-xl bg-white/5"><Loader2 className="animate-spin"/></div>}<p className="text-[11px] text-soft/50">Scan with your phone camera to open this bill.</p></>}</div>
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

