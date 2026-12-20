import { useState } from 'react';
import { supabase } from '../../lib/supabase';
import { formatPKR } from '../../lib/format';

const input = 'mt-1 w-full rounded-lg border border-[#253244] bg-[#080D14] px-3 py-2';
export default function CashOutForm({ customer, summary, isAdmin, onSaved }) {
  const [kind, setKind] = useState('advance_refund');
  const [amount, setAmount] = useState('');
  const [reason, setReason] = useState('');
  const [limit, setLimit] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [requestId, setRequestId] = useState(() => crypto.randomUUID());
  const advance = Math.max(-Number(summary.outstanding),0);
  const available = kind === 'advance_refund' ? advance : Number(summary.credit_limit) > 0 ? Number(summary.available_credit) : 0;
  async function save(event) {
    event.preventDefault(); setBusy(true); setMessage('');
    try {
      const {error} = await supabase.rpc('post_customer_cash_out', {p_customer_id:customer.id,p_kind:kind,
        p_amount:Number(amount),p_reason:reason.trim(),p_request_id:requestId});
      if(error) throw error;
      setMessage('Cash given to customer and posted to the ledger.'); setRequestId(crypto.randomUUID());
      setAmount(''); setReason(''); onSaved();
    } catch(e) {setMessage(e.message);} finally {setBusy(false);}
  }
  async function saveLimit(event) {
    event.preventDefault(); setBusy(true); setMessage('');
    try {
      const {error} = await supabase.from('customers').update({credit_limit:Number(limit)}).eq('id',customer.id).select('id').single();
      if(error) throw error;
      setLimit(''); setMessage('Credit limit updated.'); onSaved();
    } catch(e) {setMessage(e.message);} finally {setBusy(false);}
  }
  return <section className="space-y-4 rounded-xl border border-[#253244] bg-[#111A25] p-4 text-sm">
    <h3 className="font-semibold">Cash out · Give money to customer</h3>
    <form onSubmit={save} className="grid gap-3 sm:grid-cols-2">
      <label>Transaction<select className={input} value={kind} onChange={e=>setKind(e.target.value)}>
        <option value="advance_refund">Return customer advance</option><option value="cash_loan">Give cash on credit</option></select></label>
      <label>Cash out (PKR)<input className={input} type="number" min=".01" step=".01" max={available} required value={amount} onChange={e=>setAmount(e.target.value)}/></label>
      <label className="sm:col-span-2">Reason<input className={input} minLength={3} maxLength={300} required value={reason} onChange={e=>setReason(e.target.value)}/></label>
      <p>Available for this transaction: {formatPKR(available)}</p>
      <button disabled={busy || !amount || Number(amount)>available || reason.trim().length<3} className="rounded-lg border border-amber-400 p-2 disabled:opacity-40">Record cash out</button>
    </form>
    {isAdmin && <details><summary>Change customer credit limit</summary>
      <form onSubmit={saveLimit} className="mt-2 flex items-end gap-2"><label>Limit (PKR)<input type="number" min="0" max="9999999999.99" step=".01" required className={input} value={limit} placeholder={String(summary.credit_limit)} onChange={e=>setLimit(e.target.value)}/></label>
      <button disabled={busy} className="rounded-lg border p-2">Save limit</button></form></details>}
    {message && <p role="status">{message}</p>}
  </section>;
}
