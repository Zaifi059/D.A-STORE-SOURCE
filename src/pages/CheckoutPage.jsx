import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Loader2, UserRound } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import { formatPKR } from '../lib/format';
import { inputCls, labelCls, primaryBtnCls } from '../lib/ui';
import ProductImage from '../components/ProductImage';

const PAYMENT_OPTIONS = [{ value: 'cash', label: 'Cash on Delivery' }, { value: 'bank_transfer', label: 'Bank Transfer' }];

export default function CheckoutPage() {
  const { user, profile } = useAuth();
  const { items, subtotal, clear } = useCart();
  const navigate = useNavigate();
  const [form, setForm] = useState({
    name: profile?.full_name ?? '',
    phone: profile?.phone ?? '',
    address: '',
    city: '',
    notes: '',
    email: '',
    payment: 'cash',
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [hasBankAccount, setHasBankAccount] = useState(false);
  const [bankLoading, setBankLoading] = useState(true);
  const [promoCode, setPromoCode] = useState('');
  const [appliedPromo, setAppliedPromo] = useState(null);
  const [promoError, setPromoError] = useState('');
  const [promoNotice, setPromoNotice] = useState('');
  const [promoLoading, setPromoLoading] = useState(false);
  const checkoutKey = useRef(null);
  const submitLock = useRef(false);

  useEffect(() => {
    if (!user) { setBankLoading(false); return undefined; }
    let live = true;
    supabase.from('bank_accounts').select('id').eq('is_active', true).limit(1).then(({ data }) => {
      if (live) { setHasBankAccount(Boolean(data?.length)); setBankLoading(false); }
    });
    return () => { live = false; };
  }, [user]);

  useEffect(() => {
    if (profile) setForm((current) => ({ ...current, name: current.name || profile.full_name || '', phone: current.phone || profile.phone || '' }));
  }, [profile]);

  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

  const applyPromo = async () => {
    const code = promoCode.trim().toUpperCase();
    if (!code) { setPromoError('Enter a promo code first.'); return; }
    setPromoLoading(true); setPromoError(''); setPromoNotice('');
    try {
      const { data, error: queryError } = await supabase
        .from('promotions')
        .select('id, name, code, discount_type, discount_value, starts_at, ends_at, is_active')
        .eq('is_active', true)
        .ilike('code', code)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();
      if (queryError) { setPromoError('Could not check this code. Please try again.'); return; }
      if (!data || data.code?.trim().toUpperCase() !== code) { setPromoError('That promo code is invalid, inactive or expired.'); return; }
      const now = Date.now();
      if (data.starts_at && now < new Date(data.starts_at).getTime()) { setPromoError('This promotion has not started yet.'); return; }
      if (data.ends_at && now > new Date(data.ends_at).getTime()) { setPromoError('That promo code is invalid, inactive or expired.'); return; }
      setAppliedPromo(data);
      setPromoCode(data.code);
      setPromoNotice(`${data.code} applied to this order.`);
    } catch {
      setPromoError('Could not check this code. Please try again.');
    } finally {
      setPromoLoading(false);
    }
  };

  const removePromo = () => { setAppliedPromo(null); setPromoCode(''); setPromoError(''); setPromoNotice(''); };
  const promoDiscount = appliedPromo
    ? appliedPromo.discount_type === 'percent'
      ? Math.min(subtotal, Math.round((subtotal * Number(appliedPromo.discount_value) + Number.EPSILON) * 100) / 100)
      : Math.min(subtotal, Number(appliedPromo.discount_value))
    : 0;
  const totalDue = Math.max(0, subtotal - promoDiscount);

  const submit = async (e) => {
    e.preventDefault();
    if (submitLock.current || busy) return;
    submitLock.current = true;
    setBusy(true);
    setError('');
    try {
      if (!user && form.payment === 'bank_transfer') {
        throw new Error('Guest checkout supports cash on delivery only. Sign in to pay by bank transfer.');
      }
      if (!checkoutKey.current) checkoutKey.current = crypto.randomUUID();
      const customerInfo = {
        name: form.name.trim(), phone: form.phone.trim(), email: user?.email || form.email.trim(),
        address: form.address.trim(), city: form.city.trim(), notes: form.notes.trim(),
      };
      const orderItems = items.map((i) => ({ product_id: i.product_id, variant_id: i.variant_id, quantity: i.quantity }));
      const { data, error: rpcError } = user
        ? await supabase.rpc(
            'place_online_order',
            appliedPromo
              ? {
                  p_payment_method: form.payment,
                  p_customer_info: customerInfo,
                  p_items: orderItems,
                  p_promo_code: appliedPromo.code,
                  p_checkout_key: checkoutKey.current,
                }
              : {
                  p_payment_method: form.payment,
                  p_customer_info: customerInfo,
                  p_items: orderItems,
                  p_checkout_key: checkoutKey.current,
                },
          )
        : await supabase.rpc('place_guest_order', appliedPromo ? { p_customer_info: customerInfo, p_items: orderItems, p_promo_code: appliedPromo.code } : { p_customer_info: customerInfo, p_items: orderItems });
      if (rpcError) throw rpcError;
      checkoutKey.current = null;
      clear();
      navigate(`/pay/${data.payment_token}`);
    } catch (err) {
      setError(err.message || 'Could not place your order. Please try again.');
    } finally {
      submitLock.current = false;
      setBusy(false);
    }
  };

  if (items.length === 0) {
    return (
      <div className="py-24 text-center">
        <p className="text-soft/50">Your cart is empty.</p>
        <Link to="/shop" className="mt-4 inline-block text-lime-400 hover:underline">Browse products</Link>
      </div>
    );
  }

  const summary = (
    <div className="space-y-4">
      <h2 className="font-display text-2xl font-bold">Order summary</h2>
      <ul className="space-y-3">
        {items.map((i) => (
          <li key={i.id} className="flex items-center gap-3">
            <div className="h-14 w-11 shrink-0 overflow-hidden rounded-lg bg-teal/30">
              <ProductImage src={i.image_url} alt="" className="h-full w-full object-cover" />
            </div>
            <span className="min-w-0 flex-1 truncate text-sm text-soft/80">{i.name}{i.size && ` · ${i.size} / ${i.color}`} × {i.quantity}</span>
            <span className="text-right text-sm">{formatPKR(i.price * i.quantity)}{(i.discount_percent > 0 || i.price < i.regular_price) && <del className="mt-0.5 block text-[10px] text-soft/40">{formatPKR((i.discount_percent > 0 ? i.base_price : i.regular_price) * i.quantity)}</del>}</span>
          </li>
        ))}
      </ul>
      {appliedPromo && <div className="flex justify-between gap-3 text-sm text-emerald-300"><span>Promo code · {appliedPromo.code}</span><span>-{formatPKR(promoDiscount)}</span></div>}
      <div className="flex justify-between border-t border-white/10 pt-4 font-semibold">
        <span>Total</span>
        <span className="font-display text-lg text-lime-400">{formatPKR(totalDue)}</span>
      </div>
      <p className="text-xs text-soft/40">Final prices and stock are confirmed by the store when you place the order.</p>
    </div>
  );

  return (
    <div className="grid gap-10 lg:grid-cols-[1fr_380px]">
      <div>
        <h1 className="mb-2 font-display text-4xl font-bold sm:text-5xl">Checkout</h1>
        <p className="mb-8 text-sm text-soft/55">{user ? 'Your saved account is attached to this order.' : 'Check out as a guest. You can create an account later.'}</p>

        {/* Summary first on small screens so the total is visible before paying. */}
        <div className="mb-8 rounded-3xl border border-white/10 bg-teal-deep/40 p-5 lg:hidden">
          {summary}
        </div>

        <form onSubmit={submit} className="space-y-6">
          <fieldset className="grid gap-5 sm:grid-cols-2">
            <legend className="sr-only">Delivery details</legend>
            <div>
              <label htmlFor="co-name" className={labelCls}>Full name</label>
              <input id="co-name" required autoComplete="name" value={form.name} onChange={set('name')} className={inputCls} />
            </div>
            <div>
              <label htmlFor="co-phone" className={labelCls}>Phone</label>
              <input id="co-phone" required type="tel" inputMode="tel" autoComplete="tel" placeholder="0300 1234567" value={form.phone} onChange={set('phone')} className={inputCls} />
            </div>
            {!user && <div className="sm:col-span-2"><label htmlFor="co-email" className={labelCls}>Email (optional)</label><input id="co-email" type="email" autoComplete="email" value={form.email} onChange={set('email')} className={inputCls} /></div>}
            <div className="sm:col-span-2">
              <label htmlFor="co-address" className={labelCls}>Delivery address</label>
              <input id="co-address" required autoComplete="street-address" value={form.address} onChange={set('address')} className={inputCls} />
            </div>
            <div className="sm:col-span-2">
              <label htmlFor="co-city" className={labelCls}>City</label>
              <input id="co-city" required autoComplete="address-level2" value={form.city} onChange={set('city')} className={inputCls} />
            </div>
            <div className="sm:col-span-2">
              <label htmlFor="co-notes" className={labelCls}>Order notes (optional)</label>
              <textarea id="co-notes" rows={3} value={form.notes} onChange={set('notes')} className={inputCls} />
            </div>
          </fieldset>

          <section aria-label="Promo code" className="rounded-2xl border border-[#C9A227]/20 bg-black/20 p-4">
            <label htmlFor="checkout-promo" className="block text-sm font-semibold">Have a promo code?</label>
            <p className="mt-1 text-xs text-white/50">Apply your code to the order total before checkout.</p>
            <div className="mt-3 flex gap-2">
              <input id="checkout-promo" maxLength={32} autoCapitalize="characters" autoComplete="off" value={promoCode} disabled={Boolean(appliedPromo)} onChange={(event) => { setPromoCode(event.target.value); setPromoError(''); setPromoNotice(''); }} placeholder="Enter code" className={`${inputCls} min-w-0 flex-1 uppercase`} />
              <button type="button" disabled={promoLoading} onClick={appliedPromo ? removePromo : applyPromo} className="min-w-24 rounded-xl border border-[#C9A227]/50 px-4 py-2 text-sm font-semibold text-[#F3D77A] transition hover:bg-[#C9A227]/10 disabled:opacity-50">{promoLoading ? 'Checking…' : appliedPromo ? 'Remove' : 'Apply'}</button>
            </div>
            {promoNotice && <p role="status" className="mt-2 text-xs text-emerald-300">{promoNotice}</p>}
            {promoError && <p role="alert" className="mt-2 text-xs text-red-300">{promoError}</p>}
          </section>

          <fieldset className="space-y-3">
            <legend className={labelCls}>Payment method</legend>
            {PAYMENT_OPTIONS.filter((p) => user || p.value === 'cash').map((p) => (
              <label
                key={p.value}
                className={`flex min-h-12 cursor-pointer items-center gap-3 rounded-2xl border px-4 py-3 text-sm transition ${
                  form.payment === p.value ? 'border-lime-500/70 bg-lime-500/10' : 'border-white/10 hover:border-white/25'
                }`}
              >
                <input type="radio" name="payment" value={p.value} checked={form.payment === p.value} onChange={set('payment')} disabled={p.value === 'bank_transfer' && (!hasBankAccount || bankLoading)} className="accent-lime-500" />
                <span>{p.label}</span>
                {p.value === 'bank_transfer' && !bankLoading && !hasBankAccount && <span className="ml-auto text-xs text-amber-300">Not configured</span>}
              </label>
            ))}
          </fieldset>

          {form.payment === 'bank_transfer' && <p className="rounded-xl border border-lime-500/20 bg-lime-500/5 p-3 text-xs text-soft/70">After your order is created, we’ll show the exact bill amount and bank account details so you can submit your transaction reference and receipt.</p>}

          {error && <p role="alert" className="rounded-xl border border-red-500/40 bg-red-500/10 p-3 text-sm text-red-300">{error}</p>}

          <button type="submit" disabled={busy || (form.payment === 'bank_transfer' && (!hasBankAccount || bankLoading))} className={primaryBtnCls}>
            {busy && <Loader2 className="h-4 w-4 animate-spin" />} Place order · {formatPKR(totalDue)}
          </button>
        </form>
        {!user && <p className="mt-5 flex items-center gap-2 text-xs text-soft/45"><UserRound size={14} /> Prefer an account? <Link to="/login?returnTo=%2Fcheckout" className="text-lime-300 underline underline-offset-2">Log in</Link></p>}
      </div>

      <aside className="hidden h-fit space-y-4 rounded-3xl border border-white/10 bg-teal-deep/40 p-6 lg:sticky lg:top-28 lg:block">
        {summary}
      </aside>
    </div>
  );
}
