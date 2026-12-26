import { Fragment, useCallback, useEffect, useMemo, useState } from 'react';
import { Check, ChevronDown, ChevronRight, ExternalLink, Loader2, X } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { formatPKR } from '../../lib/format';

const STATUSES = ['pending', 'confirmed', 'processing', 'shipped', 'delivered', 'completed', 'cancelled'];
const TABS = [['all', 'All'], ['online', 'Online'], ['pos', 'POS'], ['proofs', 'Payment proofs']];

export default function OrdersTable() {
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [tab, setTab] = useState('all');
  const [expanded, setExpanded] = useState(null);
  const [searchOrder, setSearchOrder] = useState('');
  const [limit, setLimit] = useState(200);

  const load = useCallback(async () => {
    const { data, error: err } = await supabase
      .from('orders')
      .select('*, order_items(quantity, unit_price, products(name))')
      .order('created_at', { ascending: false })
      .limit(limit);
    if (err) setError(err.message);
    else { setOrders(data); setError(''); }
    setLoading(false);
  }, [limit]);

  useEffect(() => {
    load();
    const channel = supabase
      .channel('admin-orders')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'orders' }, load)
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [load]);

  const counts = useMemo(
    () => ({
      all: orders.length,
      online: orders.filter((o) => o.channel === 'online').length,
      pos: orders.filter((o) => o.channel === 'pos').length,
      proofs: orders.filter((o) => o.channel === 'online' && o.payment_method === 'bank_transfer' && Boolean(o.payment_proof_path)).length,
    }),
    [orders]
  );
  const rows = (tab === 'all' ? orders : tab === 'proofs'
    ? orders.filter((o) => o.channel === 'online' && o.payment_method === 'bank_transfer' && Boolean(o.payment_proof_path))
    : orders.filter((o) => o.channel === tab))
    .filter((o) => !searchOrder.trim() || String(o.order_number).includes(searchOrder.trim()));

  const updateStatus = async (id, status) => {
    const previous = orders;
    setOrders((prev) => prev.map((o) => (o.id === id ? { ...o, status } : o))); // optimistic
    const { error: err } = await supabase.from('orders').update({ status }).eq('id', id);
    if (err) { setOrders(previous); setError(err.message); }
  };

  const updatePaymentStatus = async (id, payment_status) => {
    const previous = orders;
    setOrders((prev) => prev.map((o) => (o.id === id ? { ...o, payment_status } : o)));
    const { error: err } = await supabase.from('orders').update({ payment_status }).eq('id', id);
    if (err) { setOrders(previous); setError(err.message); }
  };
  const openProof = async (path) => {
    const { data, error: err } = await supabase.storage.from('payment-proofs').createSignedUrl(path, 300);
    if (err) setError(err.message); else window.open(data.signedUrl, '_blank', 'noopener,noreferrer');
  };

  if (loading) return <div role="status" className="flex justify-center py-16"><Loader2 className="h-8 w-8 animate-spin text-[#FF9A45]" /></div>;

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap gap-2">
        <input value={searchOrder} onChange={(e) => setSearchOrder(e.target.value)} placeholder="Search order #…" className="rounded-lg border border-[#253244] bg-[#080D14] px-3 py-2 text-sm text-[#F5F7FA]" />
        <button type="button" className="rounded-lg border border-[#253244] px-3 py-2 text-xs text-[#91A0B5]" onClick={() => setLimit((n) => n + 200)}>Load more</button>
        {TABS.map(([key, label]) => (
          <button
            key={key} onClick={() => setTab(key)}
            className={`rounded-full border px-4 py-1.5 text-sm ${
              tab === key ? 'border-[#FF7818] bg-[#FF7818] font-semibold text-white' : 'border-[#253244] text-[#91A0B5] hover:border-[#FF7818]'
            }`}
          >
            {label} ({counts[key]})
          </button>
        ))}
      </div>
      {error && <p className="text-sm text-red-400">{error}</p>}

      <div className="overflow-x-auto rounded-xl border border-[#253244] bg-[#111A25]">
        <table className="w-full min-w-[760px] text-left text-sm">
          <thead className="bg-[#151F2B] text-xs uppercase tracking-wide text-[#91A0B5]">
            <tr>
              <th className="p-3" /><th className="p-3">Order</th><th className="p-3">Date</th><th className="p-3">Channel</th>
              <th className="p-3">Customer</th><th className="p-3">Payment</th><th className="p-3">Total</th><th className="p-3">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#253244]">
            {rows.map((o) => {
              const open = expanded === o.id;
              const info = o.customer_info ?? {};
              return (
                <Fragment key={o.id}>
                  <tr className="transition hover:bg-[#151F2B]/70">
                    <td className="p-3">
                      <button onClick={() => setExpanded(open ? null : o.id)} aria-label="Toggle details">
                        {open ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
                      </button>
                    </td>
                    <td className="p-3 font-semibold text-[#FF9A45]">#{o.order_number}</td>
                    <td className="p-3 text-[#91A0B5]">{new Date(o.created_at).toLocaleString('en-PK', { dateStyle: 'medium', timeStyle: 'short' })}</td>
                    <td className="p-3">
                      <span className={`rounded px-2 py-0.5 text-xs font-semibold uppercase ${o.channel === 'pos' ? 'bg-blue-500/20 text-blue-300' : 'bg-purple-500/20 text-purple-300'}`}>
                        {o.channel}
                      </span>
                    </td>
                    <td className="p-3">{info.name || 'Walk-in'}</td>
                    <td className="p-3"><span className="capitalize">{o.channel === 'online' && o.payment_method === 'cash' ? 'Cash on delivery' : o.payment_method.replace('_', ' ')}</span>{o.channel === 'online' && o.payment_method === 'bank_transfer' && <><span className="mt-1 block text-[10px] capitalize text-[#91A0B5]">{(o.payment_status || 'awaiting_transfer').replaceAll('_',' ')}</span>{o.payment_proof_path && <button onClick={() => openProof(o.payment_proof_path)} className="mt-2 inline-flex items-center gap-1 rounded border border-green-500/40 bg-green-500/10 px-2 py-1 text-xs text-green-300"><ExternalLink size={12}/> View payment proof</button>}</>}</td>
                    <td className="p-3 font-semibold">{formatPKR(o.total_amount)}</td>
                    <td className="p-3">
                      <select
                        value={o.status} onChange={(e) => updateStatus(o.id, e.target.value)}
                        className="rounded border border-[#253244] bg-[#080D14] px-2 py-1 text-xs capitalize focus:border-[#FF7818] focus:outline-none"
                        aria-label={`Status for order ${o.order_number}`}
                      >
                        {STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
                      </select>
                    </td>
                  </tr>
                  {open && (
                    <tr className="bg-[#151F2B]/70">
                      <td />
                      <td colSpan={7} className="space-y-2 p-3 text-xs text-[#F5F7FA]">
                        <ul className="space-y-0.5">
                          {o.order_items.map((it, idx) => (
                            <li key={idx}>{it.quantity} × {it.products?.name ?? 'Item'} @ {formatPKR(it.unit_price)}</li>
                          ))}
                        </ul>
                        <p className="text-[#91A0B5]">
                          {[info.phone, info.email, info.address, info.city, info.cashier && `Cashier: ${info.cashier}`, info.notes && `Notes: ${info.notes}`]
                            .filter(Boolean).join(' · ') || 'No customer details'}
                        </p>
                        {o.channel === 'online' && o.payment_method === 'bank_transfer' && <div className="flex flex-wrap items-center gap-2 rounded-lg border border-[#253244] p-3"><span className="text-xs">Transaction ref: <strong>{o.payment_reference || 'Not submitted'}</strong> · Payment: <strong className="capitalize">{(o.payment_status || 'awaiting_transfer').replaceAll('_',' ')}</strong></span>{o.payment_proof_path && <button onClick={() => openProof(o.payment_proof_path)} className="inline-flex items-center gap-1 rounded border border-[#253244] px-2 py-1 text-xs"><ExternalLink size={12}/> View receipt</button>}{o.payment_status === 'proof_submitted' && <><button onClick={() => updatePaymentStatus(o.id,'confirmed')} className="inline-flex items-center gap-1 rounded bg-green-600/20 px-2 py-1 text-xs text-green-300"><Check size={13}/> Verify paid</button><button onClick={() => updatePaymentStatus(o.id,'rejected')} className="inline-flex items-center gap-1 rounded bg-red-600/20 px-2 py-1 text-xs text-red-300"><X size={13}/> Reject proof</button></>}</div>}
                      </td>
                    </tr>
                  )}
                </Fragment>
              );
            })}
            {rows.length === 0 && <tr><td colSpan={8} className="p-10 text-center text-[#91A0B5]">No orders yet.</td></tr>}
          </tbody>
        </table>
      </div>
    </section>
  );
}

