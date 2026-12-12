import { useCallback, useEffect, useMemo, useState } from 'react';
import { Download, ExternalLink, Landmark, RefreshCw, Smartphone, Trash2, Wifi, WifiOff } from 'lucide-react';
import { Navigate, useNavigate } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import { formatPKR } from '../lib/format';

const inputClass = 'w-full rounded-lg border border-[#253244] bg-[#080D14] px-3 py-2 text-sm text-[#F5F7FA] outline-none focus:border-[#FF7818]';
const cardClass = 'rounded-xl border border-[#253244] bg-[#111A25] p-4';
const buttonClass = 'inline-flex items-center gap-2 rounded-lg bg-[#FF7818] px-4 py-2 text-sm font-semibold text-white disabled:opacity-50';
const shell = (title, children, description) => <div className="space-y-5 p-4 sm:p-6"><header><h1 className="text-xl font-semibold">{title}</h1><p className="mt-1 text-xs text-[#91A0B5]">{description}</p></header>{children}</div>;
const csvSafe = (value) => {
  const text = String(value ?? '');
  const protectedText = /^[=+@\-\t\r]/.test(text) ? `'${text}` : text;
  return `"${protectedText.replaceAll('"', '""')}"`;
};
function downloadCsv(filename, columns, rows) {
  const content = [columns.map(([, label]) => csvSafe(label)).join(','), ...rows.map((row) => columns.map(([key]) => csvSafe(row[key])).join(','))].join('\r\n');
  const url = URL.createObjectURL(new Blob([`\uFEFF${content}`], { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a'); link.href = url; link.download = filename; link.click(); URL.revokeObjectURL(url);
}
function useAdminOnly() {
  const { isAdmin, loading } = useAuth();
  if (loading) return <div className="p-6 text-sm text-[#91A0B5]">Loading account…</div>;
  if (!isAdmin) return <Navigate to="/dashboard" replace />;
  return null;
}

export function ReportsPage() {
  const denied = useAdminOnly();
  const [days, setDays] = useState(30); const [orders, setOrders] = useState([]); const [busy, setBusy] = useState(true); const [error, setError] = useState('');
  const load = useCallback(async () => {
    setBusy(true); setError('');
    const since = new Date(); since.setDate(since.getDate() - Number(days));
    const { data, error: queryError } = await supabase.from('orders').select('id,order_number,total_amount,status,channel,payment_method,created_at').gte('created_at', since.toISOString()).order('created_at', { ascending: false });
    if (queryError) setError(queryError.message); else setOrders(data || []);
    setBusy(false);
  }, [days]);
  useEffect(() => { load(); }, [load]);
  const completed = useMemo(() => orders.filter((order) => ['completed', 'delivered'].includes(order.status)), [orders]);
  const revenue = completed.reduce((sum, order) => sum + Number(order.total_amount || 0), 0);
  const average = completed.length ? revenue / completed.length : 0;
  const channels = ['online', 'pos'].map((channel) => ({ channel, count: completed.filter((order) => order.channel === channel).length, total: completed.filter((order) => order.channel === channel).reduce((sum, order) => sum + Number(order.total_amount || 0), 0) }));
  if (denied) return denied;
  return shell('Reports', <>
    <div className="flex flex-wrap items-end gap-3"><label className="w-44 space-y-1 text-xs text-[#91A0B5]">Date range<select value={days} onChange={(event) => setDays(event.target.value)} className={inputClass}><option value={7}>Last 7 days</option><option value={30}>Last 30 days</option><option value={90}>Last 90 days</option><option value={365}>Last 12 months</option></select></label><button className="rounded-lg border border-[#253244] p-2 text-[#91A0B5]" onClick={load} aria-label="Refresh report"><RefreshCw size={16} /></button><button className={`${buttonClass} ml-auto`} disabled={!orders.length} onClick={() => downloadCsv(`da-store-orders-${days}-days.csv`, [['order_number','Order'],['created_at','Created at'],['status','Status'],['channel','Channel'],['payment_method','Payment method'],['total_amount','Total PKR']], orders)}><Download size={16} /> Export orders</button></div>
    {error && <p role="alert" className="rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-300">Could not load report: {error}</p>}
    <div className="grid gap-3 sm:grid-cols-3"><article className={cardClass}><p className="text-xs text-[#91A0B5]">Realized sales</p><p className="mt-2 text-2xl font-semibold">{formatPKR(revenue)}</p><p className="mt-1 text-[11px] text-[#91A0B5]">Completed and delivered orders</p></article><article className={cardClass}><p className="text-xs text-[#91A0B5]">Completed orders</p><p className="mt-2 text-2xl font-semibold">{completed.length}</p><p className="mt-1 text-[11px] text-[#91A0B5]">Of {orders.length} total orders in range</p></article><article className={cardClass}><p className="text-xs text-[#91A0B5]">Average order</p><p className="mt-2 text-2xl font-semibold">{formatPKR(average)}</p><p className="mt-1 text-[11px] text-[#91A0B5]">Completed and delivered orders</p></article></div>
    <div className="overflow-x-auto rounded-xl border border-[#253244] bg-[#111A25]"><table className="w-full min-w-[560px] text-left text-sm"><thead className="bg-[#151F2B] text-xs uppercase text-[#91A0B5]"><tr><th className="p-3">Channel</th><th className="p-3">Orders</th><th className="p-3">Sales</th></tr></thead><tbody className="divide-y divide-[#253244]">{channels.map((item) => <tr key={item.channel}><td className="p-3 capitalize">{item.channel === 'pos' ? 'Point of sale' : 'Online store'}</td><td className="p-3">{item.count}</td><td className="p-3">{formatPKR(item.total)}</td></tr>)}</tbody></table></div>
    {busy && <p className="text-sm text-[#91A0B5]">Updating report…</p>}
  </>, 'Sales are calculated from completed and delivered orders; cancelled and pending orders are excluded from realized sales.');
}

export function MarketplacePage() {
  const denied = useAdminOnly();
  const [products, setProducts] = useState([]); const [error, setError] = useState(''); const [busy, setBusy] = useState(true);
  const load = useCallback(async () => {
    setBusy(true); setError('');
    const { data, error: queryError } = await supabase.from('products').select('id,name,description,price,sale_price,category,image_url,brand,sku,barcode,stock_count,is_active').eq('is_active', true).order('name');
    if (queryError) setError(queryError.message); else setProducts(data || []);
    setBusy(false);
  }, []);
  useEffect(() => { load(); }, [load]);
  const feed = products.map((product) => ({ id: product.sku || product.barcode || product.id, title: product.name, description: product.description || '', availability: Number(product.stock_count) > 0 ? 'in_stock' : 'out_of_stock', condition: 'new', price: `${Number(product.sale_price ?? product.price).toFixed(2)} PKR`, link: `${window.location.origin}/product/${product.id}`, image_link: product.image_url || '', brand: product.brand || 'D.A STORE', google_product_category: product.category || '' }));
  if (denied) return denied;
  return shell('Marketplace feed', <>
    <div className="flex flex-wrap items-center gap-3"><p className="text-sm text-[#91A0B5]">Export active products as a Google/Meta-compatible CSV feed for manual upload.</p><button className={`${buttonClass} ml-auto`} disabled={!feed.length} onClick={() => downloadCsv('da-store-marketplace-feed.csv', Object.keys(feed[0] || { id:'',title:'',description:'',availability:'',condition:'',price:'',link:'',image_link:'',brand:'',google_product_category:'' }).map((key) => [key,key]), feed)}><Download size={16} /> Download feed</button><button className="rounded-lg border border-[#253244] p-2 text-[#91A0B5]" onClick={load} aria-label="Refresh products"><RefreshCw size={16} /></button></div>
    {error && <p role="alert" className="rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-300">Could not load products: {error}</p>}
    <div className="overflow-x-auto rounded-xl border border-[#253244] bg-[#111A25]"><table className="w-full min-w-[600px] text-left text-sm"><thead className="bg-[#151F2B] text-xs uppercase text-[#91A0B5]"><tr><th className="p-3">Product</th><th className="p-3">Category</th><th className="p-3">Price</th><th className="p-3">Stock</th><th className="p-3">Image</th></tr></thead><tbody className="divide-y divide-[#253244]">{feed.map((product) => <tr key={product.id}><td className="p-3">{product.title}</td><td className="p-3">{product.google_product_category || '—'}</td><td className="p-3">{product.price}</td><td className="p-3">{product.availability.replace('_',' ')}</td><td className="max-w-56 truncate p-3">{product.image_link || '—'}</td></tr>)}{!busy && !feed.length && <tr><td colSpan={5} className="p-8 text-center text-[#91A0B5]">Add active products first; the feed will include them automatically.</td></tr>}</tbody></table></div>
    {busy && <p className="text-sm text-[#91A0B5]">Loading active products…</p>}
  </>, 'Generate a product feed file that can be uploaded to supported marketplace catalogs. Live marketplace syncing requires each provider’s API credentials.');
}

export function SettingsPage() {
  const denied = useAdminOnly();
  const [rows, setRows] = useState([]); const [key, setKey] = useState(''); const [value, setValue] = useState(''); const [error, setError] = useState(''); const [notice, setNotice] = useState(''); const [busy, setBusy] = useState(false);
  const load = useCallback(async () => { setError(''); const { data, error: queryError } = await supabase.from('business_settings').select('key,value,updated_at').order('key'); if (queryError) setError(queryError.message); else setRows(data || []); }, []);
  useEffect(() => { load(); }, [load]);
  const edit = (row) => { setKey(row.key); setValue(typeof row.value === 'string' ? row.value : JSON.stringify(row.value)); setNotice(''); };
  const save = async (event) => {
    event.preventDefault(); setError(''); setNotice('');
    let parsed; try { parsed = JSON.parse(value); } catch { parsed = value; }
    setBusy(true); const { error: saveError } = await supabase.from('business_settings').upsert({ key: key.trim(), value: parsed, updated_at: new Date().toISOString() }); setBusy(false);
    if (saveError) setError(saveError.message); else { setNotice('Setting saved.'); setKey(''); setValue(''); await load(); }
  };
  if (denied) return denied;
  return shell('Store settings', <>
    {error && <p role="alert" className="rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-300">{error}</p>}{notice && <p role="status" className="rounded-lg border border-green-500/30 bg-green-500/10 p-3 text-sm text-green-300">{notice}</p>}
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1.2fr)_minmax(18rem,.8fr)]"><div className="overflow-x-auto rounded-xl border border-[#253244] bg-[#111A25]"><table className="w-full min-w-[440px] text-left text-sm"><thead className="bg-[#151F2B] text-xs uppercase text-[#91A0B5]"><tr><th className="p-3">Setting key</th><th className="p-3">Value</th><th className="p-3">Updated</th><th /></tr></thead><tbody className="divide-y divide-[#253244]">{rows.map((row) => <tr key={row.key}><td className="p-3 font-mono text-xs">{row.key}</td><td className="max-w-64 truncate p-3">{typeof row.value === 'string' ? row.value : JSON.stringify(row.value)}</td><td className="p-3 text-xs text-[#91A0B5]">{new Date(row.updated_at).toLocaleDateString()}</td><td className="p-3"><button className="rounded-md border border-[#253244] px-3 py-1 text-xs" onClick={() => edit(row)}>Edit</button></td></tr>)}{!rows.length && <tr><td colSpan={4} className="p-6 text-center text-[#91A0B5]">No settings saved yet.</td></tr>}</tbody></table></div>
      <form onSubmit={save} className={`${cardClass} space-y-3`}><h2 className="font-semibold">Add or update a setting</h2><label className="block space-y-1 text-xs text-[#91A0B5]">Key<input required pattern="[a-zA-Z0-9_.-]+" value={key} onChange={(event) => setKey(event.target.value)} placeholder="store_name" className={inputClass} /></label><label className="block space-y-1 text-xs text-[#91A0B5]">Value<textarea required value={value} onChange={(event) => setValue(event.target.value)} rows={4} placeholder="Text, number, boolean, or JSON" className={inputClass} /></label><p className="text-[11px] text-[#91A0B5]">Valid JSON is stored as structured data; other values are stored as text.</p><button disabled={busy} className={buttonClass}>{busy ? 'Saving…' : 'Save setting'}</button></form></div>
    <BankAccountsManager />
    <RaastMerchantSetup />
  </>, 'Manage key/value settings and the bank accounts customers can use for transfers. Only administrators can make changes.');
}

function BankAccountsManager() {
  const [accounts, setAccounts] = useState([]); const [form, setForm] = useState({ bank_name: '', account_title: '', iban: '', is_active: true });
  const [editing, setEditing] = useState(''); const [busy, setBusy] = useState(false); const [error, setError] = useState(''); const [notice, setNotice] = useState('');
  const load = useCallback(async () => { const { data, error: queryError } = await supabase.from('bank_accounts').select('*').order('created_at', { ascending: false }); if (queryError) setError(queryError.message); else setAccounts(data || []); }, []);
  useEffect(() => { load(); }, [load]);
  const save = async (event) => {
    event.preventDefault(); setBusy(true); setError(''); setNotice('');
    const payload = { bank_name: form.bank_name.trim(), account_title: form.account_title.trim(), iban: form.iban.replaceAll(' ', '').toUpperCase(), is_active: form.is_active, updated_at: new Date().toISOString() };
    const request = editing ? supabase.from('bank_accounts').update(payload).eq('id', editing) : supabase.from('bank_accounts').insert(payload);
    const { error: saveError } = await request; setBusy(false);
    if (saveError) setError(saveError.message); else { setForm({ bank_name: '', account_title: '', iban: '', is_active: true }); setEditing(''); setNotice('Bank account saved.'); await load(); }
  };
  const edit = (account) => { setEditing(account.id); setForm({ bank_name: account.bank_name, account_title: account.account_title, iban: account.iban, is_active: account.is_active }); };
  const remove = async (account) => { if (!window.confirm(`Remove ${account.bank_name} account ${account.iban}?`)) return; const { error: removeError } = await supabase.from('bank_accounts').delete().eq('id', account.id); if (removeError) setError(removeError.message); else { setNotice('Bank account removed.'); await load(); } };
  return <section className="space-y-4"><header className="flex items-center gap-2"><Landmark size={17} className="text-[#FF9A45]"/><div><h2 className="font-semibold">Bank transfer accounts</h2><p className="text-xs text-[#91A0B5]">Active account details appear on each customer invoice and QR page.</p></div></header>
    {error && <p role="alert" className="rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-300">{error}</p>}{notice && <p role="status" className="rounded-lg border border-green-500/30 bg-green-500/10 p-3 text-sm text-green-300">{notice}</p>}
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(18rem,.7fr)]"><div className="overflow-x-auto rounded-xl border border-[#253244] bg-[#111A25]"><table className="w-full min-w-[520px] text-left text-sm"><thead className="bg-[#151F2B] text-xs uppercase text-[#91A0B5]"><tr><th className="p-3">Bank / account name</th><th className="p-3">IBAN</th><th className="p-3">Active</th><th className="p-3"/></tr></thead><tbody className="divide-y divide-[#253244]">{accounts.map((account) => <tr key={account.id}><td className="p-3">{account.bank_name}<span className="block text-xs text-[#91A0B5]">{account.account_title}</span></td><td className="p-3 font-mono text-xs">{account.iban}</td><td className="p-3">{account.is_active ? 'Yes' : 'No'}</td><td className="space-x-1 p-3 text-right"><button onClick={() => edit(account)} className="rounded border border-[#253244] px-2 py-1 text-xs">Edit</button><button onClick={() => remove(account)} aria-label={`Remove ${account.bank_name}`} className="rounded p-1 text-red-300"><Trash2 size={14}/></button></td></tr>)}{!accounts.length && <tr><td colSpan={4} className="p-6 text-center text-[#91A0B5]">No bank account configured. Customers will only see Cash on Delivery.</td></tr>}</tbody></table></div>
      <form onSubmit={save} className={`${cardClass} space-y-3`}><h3 className="font-semibold">{editing ? 'Edit bank account' : 'Add bank account'}</h3><label className="block space-y-1 text-xs text-[#91A0B5]">Bank name<input required maxLength={100} value={form.bank_name} onChange={(e) => setForm({ ...form, bank_name: e.target.value })} className={inputClass} placeholder="Bank or JazzCash"/></label><label className="block space-y-1 text-xs text-[#91A0B5]">Account title<input required maxLength={120} value={form.account_title} onChange={(e) => setForm({ ...form, account_title: e.target.value })} className={inputClass} placeholder="Account holder name"/></label><label className="block space-y-1 text-xs text-[#91A0B5]">IBAN<input required pattern="PK[0-9A-Za-z]{22}" title="Enter a 24-character Pakistani IBAN (PK followed by 22 characters)." maxLength={24} value={form.iban} onChange={(e) => setForm({ ...form, iban: e.target.value.toUpperCase() })} className={inputClass} placeholder="PK00BANK0000000000000000"/></label><label className="flex items-center gap-2 text-xs text-[#91A0B5]"><input type="checkbox" checked={form.is_active} onChange={(e) => setForm({ ...form, is_active: e.target.checked })} className="accent-[#FF7818]"/> Show this account to customers</label><div className="flex gap-2"><button disabled={busy} className={buttonClass}>{busy ? 'Saving…' : editing ? 'Update account' : 'Save account'}</button>{editing && <button type="button" onClick={() => { setEditing(''); setForm({ bank_name: '', account_title: '', iban: '', is_active: true }); }} className="rounded-lg border border-[#253244] px-3 py-2 text-sm">Cancel</button>}</div><p className="text-[11px] text-[#91A0B5]">A generated QR opens the D.A STORE invoice with its exact amount and transfer details. Bank-app amount prefill needs an acquirer-issued Raast merchant dynamic QR.</p></form>
    </div></section>;
}

const EMPTY_RAAST_PROFILE = { provider_name: '', merchant_name: '', merchant_city: '', mcc: '', merchant_id: '', merchant_alias: '' };

function RaastMerchantSetup() {
  const [form, setForm] = useState(EMPTY_RAAST_PROFILE); const [busy, setBusy] = useState(false); const [error, setError] = useState(''); const [notice, setNotice] = useState('');
  const load = useCallback(async () => {
    const { data, error: queryError } = await supabase.from('business_settings').select('value').eq('key', 'raast_merchant_profile').maybeSingle();
    if (queryError) setError(queryError.message); else if (data?.value && typeof data.value === 'object') setForm({ ...EMPTY_RAAST_PROFILE, ...data.value });
  }, []);
  useEffect(() => { load(); }, [load]);
  const save = async (event) => {
    event.preventDefault(); setBusy(true); setError(''); setNotice('');
    const payload = Object.fromEntries(Object.entries(form).map(([key, value]) => [key, value.trim()]));
    const { error: saveError } = await supabase.from('business_settings').upsert({ key: 'raast_merchant_profile', value: payload, updated_at: new Date().toISOString() });
    setBusy(false);
    if (saveError) setError(saveError.message); else setNotice('Merchant details saved. Dynamic payment QR still needs your acquirer’s API integration.');
  };
  const field = (key, label, placeholder, options = {}) => <label className="block space-y-1 text-xs text-[#91A0B5]">{label}<input value={form[key]} onChange={(event) => setForm({ ...form, [key]: event.target.value })} className={inputClass} placeholder={placeholder} maxLength={options.maxLength || 120} required={options.required} pattern={options.pattern} title={options.title}/></label>;
  return <section className="space-y-4">
    <header className="flex items-center gap-2"><Landmark size={17} className="text-[#FF9A45]"/><div><h2 className="font-semibold">Raast merchant setup</h2><p className="text-xs text-[#91A0B5]">Fill these using details issued by your acquiring bank or payment provider.</p></div></header>
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(18rem,.7fr)]">
      <form onSubmit={save} className={`${cardClass} space-y-3`}>
        {error && <p role="alert" className="rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-300">Could not load or save merchant setup: {error}</p>}{notice && <p role="status" className="rounded-lg border border-green-500/30 bg-green-500/10 p-3 text-sm text-green-300">{notice}</p>}
        <div className="grid gap-3 sm:grid-cols-2">{field('provider_name','Acquiring bank / PSP','Bank or payment provider',{required:true})}{field('merchant_id','Raast merchant ID','Provided during merchant onboarding')}{field('merchant_alias','Merchant alias / till ID','Optional alias issued by provider')}{field('merchant_name','Registered merchant name','Exactly as registered with provider',{required:true})}{field('merchant_city','Merchant city','City registered with provider',{required:true})}{field('mcc','Merchant category code (MCC)','4-digit code from provider',{required:true,maxLength:4,pattern:'[0-9]{4}',title:'Enter the 4-digit MCC supplied by the acquiring provider.'})}</div>
        <button disabled={busy} className={buttonClass}>{busy ? 'Saving…' : 'Save merchant details'}</button>
      </form>
      <aside className={`${cardClass} space-y-3 text-sm`}>
        <h3 className="font-semibold">What your bank must provide</h3>
        <p className="text-xs leading-5 text-[#91A0B5]">Raast P2M requires merchant onboarding. The exact QR account template and dynamic QR/API credentials are provider-specific; IBAN and account title alone cannot create a bank-app payment QR with the order amount filled in.</p>
        <ul className="list-disc space-y-1 pl-5 text-xs text-[#91A0B5]"><li>Merchant ID or alias, registered name, city, and MCC</li><li>Settlement bank account details (add these above)</li><li>Dynamic QR/API guide, production endpoint, and callback/webhook requirements</li><li>Client keys or signing secrets, configured as server-side Netlify variables</li></ul>
        <p className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-xs leading-5 text-amber-200">These fields organize your bank onboarding details. The invoice QR remains a receipt link until a provider’s approved dynamic QR integration is connected. Never paste API secrets into this form.</p>
      </aside>
    </div>
  </section>;
}

export function IntegrationsPage() {
  const denied = useAdminOnly();
  const [dbStatus, setDbStatus] = useState('checking'); const [dbError, setDbError] = useState('');
  const check = useCallback(async () => { setDbStatus('checking'); setDbError(''); const { error } = await supabase.from('business_settings').select('key').limit(1); if (error) { setDbStatus('error'); setDbError(error.message); } else setDbStatus('connected'); }, []);
  useEffect(() => { check(); }, [check]);
  if (denied) return denied;
  return shell('Integrations', <>
    <div className="grid gap-3 md:grid-cols-2"><article className={cardClass}><div className="flex items-center gap-2"><span className={`rounded-full p-1.5 ${dbStatus === 'connected' ? 'bg-green-500/10 text-green-300' : dbStatus === 'error' ? 'bg-red-500/10 text-red-300' : 'bg-yellow-500/10 text-yellow-300'}`}>{dbStatus === 'error' ? <WifiOff size={16} /> : <Wifi size={16} />}</span><h2 className="font-semibold">Supabase database</h2></div><p className="mt-3 text-sm text-[#91A0B5]">{dbStatus === 'connected' ? 'Connected; products, orders, and settings are available to the app.' : dbStatus === 'checking' ? 'Checking the database connection…' : `Connection failed: ${dbError}`}</p><button className="mt-4 rounded-lg border border-[#253244] px-3 py-2 text-xs" onClick={check}>Check connection</button></article>
      <article className={cardClass}><div className="flex items-center gap-2"><span className="rounded-full bg-yellow-500/10 p-1.5 text-yellow-300"><Wifi size={16} /></span><h2 className="font-semibold">FASHN virtual try-on</h2></div><p className="mt-3 text-sm text-[#91A0B5]">The Supabase Edge Function is deployed. Add the private <code>FAL_KEY</code> secret to enable live try-on requests.</p><a className="mt-4 inline-flex items-center gap-2 rounded-lg border border-[#253244] px-3 py-2 text-xs" href="https://supabase.com/dashboard/project/hppydvuiwwbegdzjlenv/functions/secrets" target="_blank" rel="noreferrer">Open Supabase secrets <ExternalLink size={13} /></a></article>
      <article className={cardClass}><h2 className="font-semibold">Marketplace catalog</h2><p className="mt-2 text-sm text-[#91A0B5]">Export active products as a catalog feed. No marketplace API credentials are configured for automatic syncing.</p><a href="/tools/marketplaces" className="mt-4 inline-flex rounded-lg border border-[#253244] px-3 py-2 text-xs">Open marketplace feed</a></article>
      <article className={cardClass}><h2 className="font-semibold">Netlify deployment</h2><p className="mt-2 text-sm text-[#91A0B5]">The online store is published on Netlify with production environment variables for this Supabase project.</p><a href="https://app.netlify.com/projects/dastore-v3/deploys" target="_blank" rel="noreferrer" className="mt-4 inline-flex items-center gap-2 rounded-lg border border-[#253244] px-3 py-2 text-xs">Open deploy history <ExternalLink size={13} /></a></article>
    </div>
  </>, 'Check the connected services and open configuration tools.');
}

export function MobileAppPage() {
  const denied = useAdminOnly(); const navigate = useNavigate();
  const [installPrompt, setInstallPrompt] = useState(null); const [installed, setInstalled] = useState(false); const [message, setMessage] = useState('');
  useEffect(() => {
    setInstalled(window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true);
    const onPrompt = (event) => { event.preventDefault(); setInstallPrompt(event); };
    const onInstalled = () => { setInstalled(true); setInstallPrompt(null); setMessage('D.A STORE is installed on this device.'); };
    window.addEventListener('beforeinstallprompt', onPrompt); window.addEventListener('appinstalled', onInstalled);
    return () => { window.removeEventListener('beforeinstallprompt', onPrompt); window.removeEventListener('appinstalled', onInstalled); };
  }, []);
  const install = async () => { if (!installPrompt) return; await installPrompt.prompt(); const choice = await installPrompt.userChoice; setMessage(choice.outcome === 'accepted' ? 'Installation started.' : 'You can install D.A STORE later from your browser menu.'); setInstallPrompt(null); };
  if (denied) return denied;
  return shell('Mobile app', <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_minmax(18rem,.7fr)]"><section className={`${cardClass} space-y-3`}><div className="flex h-12 w-12 items-center justify-center rounded-xl bg-[#70E73C]/10 text-[#70E73C]"><Smartphone /></div><h2 className="text-lg font-semibold">Install D.A STORE</h2><p className="text-sm text-[#91A0B5]">Add the responsive D.A STORE web app to your home screen for an app-style launch and full-screen shopping experience.</p>{installed ? <p className="text-sm text-green-300">This app is installed.</p> : installPrompt ? <button className={buttonClass} onClick={install}>Install app</button> : <div className="space-y-2 rounded-lg border border-[#253244] p-3 text-xs text-[#91A0B5]"><p><strong className="text-[#F5F7FA]">Android / desktop:</strong> open the browser menu and choose “Install app” or “Add to Home screen”.</p><p><strong className="text-[#F5F7FA]">iPhone / iPad:</strong> tap Share, then “Add to Home Screen”.</p></div>}{message && <p role="status" className="text-sm text-green-300">{message}</p>}<button className="rounded-lg border border-[#253244] px-3 py-2 text-xs" onClick={() => navigate('/')}>Open online store</button></section><section className={cardClass}><h2 className="font-semibold">What works on mobile</h2><ul className="mt-3 list-disc space-y-2 pl-5 text-sm text-[#91A0B5]"><li>Responsive product browsing and search</li><li>Favorites, cart, checkout, and order tracking</li><li>Account sign-in and confirmation</li><li>Installable home-screen shortcut</li></ul><p className="mt-4 text-xs text-[#91A0B5]">This is an installable web app. A separate native App Store or Play Store release is not included.</p></section></div>, 'Install the online store as a mobile-friendly web app.');
}

