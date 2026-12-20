import { useCallback, useEffect, useState } from 'react';
import CustomRequests from '../components/CustomRequests';
import { Link } from 'react-router-dom';
import { CheckCircle2, Loader2, UserRound } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import { formatPKR } from '../lib/format';
import { inputCls, labelCls, primaryBtnCls } from '../lib/ui';

export default function AccountPage() {
  const { user, profile, refreshProfile } = useAuth();
  const [form, setForm] = useState({ full_name: profile?.full_name || '', phone: profile?.phone || '' });
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const loadOrders = useCallback(async () => {
    const { data, error: queryError } = await supabase.from('orders').select('id, order_number, status, payment_method, total_amount, created_at, payment_token, order_items(quantity, unit_price, size, color, products(name))').eq('user_id', user.id).eq('channel', 'online').order('created_at', { ascending: false });
    if (queryError) setError(queryError.message); else setOrders(data || []);
    setLoading(false);
  }, [user]);
  useEffect(() => { setForm({ full_name: profile?.full_name || '', phone: profile?.phone || '' }); }, [profile]);
  useEffect(() => { loadOrders(); }, [loadOrders]);

  const save = async (event) => {
    event.preventDefault(); setBusy(true); setError(''); setNotice('');
    const { error: updateError } = await supabase.from('profiles').update({ full_name: form.full_name.trim(), phone: form.phone.trim() || null }).eq('id', user.id);
    if (updateError) setError(updateError.message);
    else { await refreshProfile(); setNotice('Your profile was saved.'); }
    setBusy(false);
  };

  return <div className="mx-auto max-w-5xl space-y-10">
    <header><p className="text-[10px] font-bold uppercase tracking-[.25em] text-[#C9A227]">Your D.A Store account</p><h1 className="mt-2 font-display text-4xl font-bold sm:text-5xl">My account</h1><p className="mt-3 text-sm text-white/55">{user.email}</p></header>
    <div className="grid gap-8 lg:grid-cols-[320px_minmax(0,1fr)]">
      <form onSubmit={save} className="h-fit space-y-4 rounded-2xl border border-white/10 bg-[#141414] p-5"><div className="flex items-center gap-2"><UserRound className="text-[#C9A227]" size={19} /><h2 className="font-display text-xl font-semibold">Profile</h2></div><div><label className={labelCls} htmlFor="profile-name">Full name</label><input id="profile-name" required maxLength={120} value={form.full_name} onChange={(event) => setForm({ ...form, full_name: event.target.value })} className={inputCls} /></div><div><label className={labelCls} htmlFor="profile-phone">Phone</label><input id="profile-phone" type="tel" maxLength={24} value={form.phone} onChange={(event) => setForm({ ...form, phone: event.target.value })} className={inputCls} /></div>{error && <p role="alert" className="text-sm text-red-300">{error}</p>}{notice && <p role="status" className="flex items-center gap-1 text-sm text-lime-300"><CheckCircle2 size={15} />{notice}</p>}<button disabled={busy} className={primaryBtnCls}>{busy && <Loader2 size={15} className="animate-spin" />}Save profile</button></form>
      <section><h2 className="mb-4 font-display text-2xl font-semibold">Order history</h2>{loading ? <div className="space-y-3" aria-label="Loading orders">{[1,2,3].map((item) => <div key={item} className="h-28 animate-pulse rounded-2xl bg-white/5" />)}</div> : orders.length ? <div className="space-y-3">{orders.map((order) => <article key={order.id} className="rounded-2xl border border-white/10 bg-[#141414] p-4 sm:p-5"><div className="flex flex-wrap items-start justify-between gap-3"><div><p className="font-semibold">Order #{order.order_number}</p><p className="mt-1 text-xs text-white/45">{new Date(order.created_at).toLocaleDateString('en-PK', { dateStyle: 'medium' })} · {String(order.status).replaceAll('_', ' ')}</p></div><p className="font-display text-lg font-semibold text-[#E6C75A]">{formatPKR(order.total_amount)}</p></div><ul className="mt-3 space-y-1 border-t border-white/10 pt-3 text-xs text-white/60">{(order.order_items || []).map((item, index) => <li key={`${order.id}-${index}`}>{item.products?.name || 'Product'}{item.size ? ` · ${item.size} / ${item.color}` : ''} × {item.quantity}</li>)}</ul><Link to={`/pay/${order.payment_token}`} className="mt-4 inline-block text-xs font-semibold text-[#E6C75A] hover:underline">View order details</Link></article>)}</div> : <div className="rounded-2xl border border-dashed border-white/15 p-8 text-center"><p className="text-sm text-white/55">No online orders yet.</p><Link to="/shop" className="mt-4 inline-block text-sm font-semibold text-[#E6C75A]">Explore the collection</Link></div>}</section>
    </div>
    <CustomRequests key={user.id} />
  </div>;
}
