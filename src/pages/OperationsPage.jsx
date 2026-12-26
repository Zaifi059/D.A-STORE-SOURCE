import { useCallback, useEffect, useMemo, useState } from 'react';
import { Plus, RefreshCw, Save, Search, Trash2, X } from 'lucide-react';
import { Navigate, useParams } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import { formatPKR } from '../lib/format';

const definitions = {
  suppliers: { title: 'Suppliers', table: 'suppliers', fields: [
    ['name','Supplier name','text',true],['contact_name','Contact person','text'],['email','Email','email'],['phone','Phone','tel'],['address','Address','text'],['notes','Notes','textarea'],['status','Status','select',true,['active','archived']],
  ], columns: ['name','contact_name','phone','email','status'] },
  stores: { title: 'Stores', table: 'stores', fields: [
    ['name','Store name','text',true],['code','Store code','text',true],['phone','Phone','tel'],['email','Email','email'],['address','Address','text'],['city','City','text'],['is_active','Active','checkbox'],
  ], columns: ['name','code','city','phone','is_active'] },
  promotions: { title: 'Promotions', table: 'promotions', fields: [
    ['name','Promotion name','text',true],['code','Coupon code','text'],['discount_type','Discount type','select',true,['percent','fixed']],['discount_value','Discount amount','number',true],['starts_at','Starts at','datetime-local',true],['ends_at','Ends at','datetime-local'],['is_active','Active','checkbox'],
  ], columns: ['name','code','discount_type','discount_value','starts_at','ends_at','is_active'] },
};

const inputClass = 'w-full rounded-lg border border-[#253244] bg-[#080D14] px-3 py-2 text-sm text-[#F5F7FA] outline-none focus:border-[#FF7818]';
const blank = (fields) => Object.fromEntries(fields.map(([key,,type,,options]) => [key, type === 'checkbox' ? true : options?.[0] || '']));
const display = (key, value) => {
  if (key.endsWith('_at') && value) return new Date(value).toLocaleString();
  if (key === 'discount_value' && value != null) return formatPKR(value);
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  return value || '—';
};

function EntityManager({ section, isAdmin }) {
  const def = definitions[section];
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');
  const [form, setForm] = useState(null);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true); setError('');
    const { data, error: err } = await supabase.from(def.table).select('*').order('created_at', { ascending: false });
    if (err) setError(err.message); else setRows(data || []);
    setLoading(false);
  }, [def.table]);
  useEffect(() => { load(); }, [load]);

  const filtered = useMemo(() => rows.filter((row) => JSON.stringify(row).toLowerCase().includes(query.toLowerCase())), [rows, query]);
  const update = (key, value) => setForm((old) => ({ ...old, [key]: value }));
  const submit = async (event) => {
    event.preventDefault(); setSaving(true); setError('');
    const values = { ...form };
    if (section === 'promotions') {
      for (const key of ['starts_at','ends_at']) values[key] = values[key] ? new Date(values[key]).toISOString() : null;
      values.code = values.code?.trim().toUpperCase() || null;
      values.discount_value = Number(values.discount_value);
      if (!values.starts_at) { setError('Promotion start date is required.'); setSaving(false); return; }
      if (values.discount_type === 'percent' && (values.discount_value < 0 || values.discount_value > 100)) {
        setError('Percent discount must be between 0 and 100.'); setSaving(false); return;
      }
    }
    const request = form.id
      ? supabase.from(def.table).update(values).eq('id', form.id)
      : supabase.from(def.table).insert(values);
    const { error: err } = await request;
    setSaving(false);
    if (err) setError(err.message); else { setForm(null); await load(); }
  };
  const remove = async (row) => {
    if (section === 'suppliers') {
      if (!window.confirm(`Archive “${row.name}”? Historical purchase orders keep this supplier.`)) return;
      const { error: err } = await supabase.from(def.table).update({ status: 'archived' }).eq('id', row.id);
      if (err) setError(err.message); else load();
      return;
    }
    if (!window.confirm(`Delete “${row.name}”? This action cannot be undone.`)) return;
    const { error: err } = await supabase.from(def.table).delete().eq('id', row.id);
    if (err) setError(err.message); else load();
  };

  return <section className="space-y-4">
    <div className="flex flex-wrap items-center gap-3">
      <label className="relative min-w-[14rem] flex-1"><Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#91A0B5]" /><input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={`Search ${def.title.toLowerCase()}…`} className={`${inputClass} pl-9`} /></label>
      <button onClick={load} className="rounded-lg border border-[#253244] p-2 text-[#91A0B5] hover:text-white" aria-label="Refresh"><RefreshCw size={16} /></button>
      {isAdmin && <button onClick={() => setForm(blank(def.fields))} className="flex items-center gap-2 rounded-lg bg-[#FF7818] px-4 py-2 text-sm font-semibold text-white"><Plus size={16} /> Add {section === 'stores' ? 'store' : section === 'suppliers' ? 'supplier' : 'promotion'}</button>}
      {section === 'stores' && <p className="w-full text-xs text-[#91A0B5]">Inter-store stock transfers are not enabled in this release; use inventory adjustments per location.</p>}
    </div>
    {error && <p role="alert" className="rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-300">{error}</p>}
    <div className="overflow-x-auto rounded-xl border border-[#253244] bg-[#111A25]">
      <table className="w-full min-w-[650px] text-left text-sm"><thead className="bg-[#151F2B] text-xs uppercase tracking-wide text-[#91A0B5]"><tr>{def.columns.map((key) => <th key={key} className="p-3">{key.replaceAll('_',' ')}</th>)}{isAdmin && <th className="p-3" />}</tr></thead>
        <tbody className="divide-y divide-[#253244]">{loading ? <tr><td colSpan={def.columns.length+1} className="p-8 text-center text-[#91A0B5]">Loading…</td></tr> : filtered.map((row) => <tr key={row.id} className="hover:bg-[#151F2B]/60">{def.columns.map((key) => <td key={key} className="p-3">{key === 'discount_value' && row.discount_type === 'percent' ? `${row[key]}%` : display(key,row[key])}</td>)}{isAdmin && <td className="p-3 text-right"><button onClick={() => setForm({ ...row, starts_at: row.starts_at?.slice(0,16) || '', ends_at: row.ends_at?.slice(0,16) || '' })} className="rounded-md border border-[#253244] px-3 py-1 text-xs hover:border-[#FF7818]">Edit</button><button onClick={() => remove(row)} className="ml-2 rounded-md p-1.5 text-red-300 hover:bg-red-500/10" title="Delete"><Trash2 size={14} /></button></td>}</tr>)}{!loading && !filtered.length && <tr><td colSpan={def.columns.length+1} className="p-8 text-center text-[#91A0B5]">No records yet.</td></tr>}</tbody>
      </table>
    </div>
    {form && <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/70 p-4" onMouseDown={(e) => e.target === e.currentTarget && setForm(null)}><form onSubmit={submit} className="max-h-[90vh] w-full max-w-xl space-y-4 overflow-y-auto rounded-2xl border border-[#253244] bg-[#111A25] p-5 shadow-2xl">
      <header className="flex items-center justify-between"><h2 className="font-semibold">{form.id ? 'Edit' : 'Add'} {def.title.slice(0,-1)}</h2><button type="button" onClick={() => setForm(null)} aria-label="Close"><X size={18} /></button></header>
      <div className="grid gap-3 sm:grid-cols-2">{def.fields.map(([key,label,type,required,options]) => <label key={key} className={`space-y-1 text-xs text-[#91A0B5] ${type==='textarea'?'sm:col-span-2':''}`}>
        {type === 'checkbox' ? <span className="flex items-center gap-2"><input type="checkbox" checked={!!form[key]} onChange={(e) => update(key,e.target.checked)} className="accent-[#FF7818]" />{label}</span> : <>{label}{type === 'select' ? <select required={required} value={form[key] ?? ''} onChange={(e) => update(key,e.target.value)} className={inputClass}>{options.map((opt) => <option key={opt}>{opt}</option>)}</select> : type === 'textarea' ? <textarea value={form[key] ?? ''} onChange={(e) => update(key,e.target.value)} className={inputClass} rows={3} /> : <input required={required} type={type} min={type === 'number' ? '0.01' : undefined} step={type === 'number' ? '0.01' : undefined} value={form[key] ?? ''} onChange={(e) => update(key,e.target.value)} className={inputClass} />}</>}
      </label>)}</div>
      <footer className="flex justify-end gap-2"><button type="button" onClick={() => setForm(null)} className="rounded-lg border border-[#253244] px-4 py-2 text-sm">Cancel</button><button disabled={saving} className="flex items-center gap-2 rounded-lg bg-[#FF7818] px-4 py-2 text-sm font-semibold disabled:opacity-50"><Save size={15} />{saving?'Saving…':'Save'}</button></footer>
    </form></div>}
  </section>;
}

function PricingManager({ isAdmin }) {
  const [products,setProducts]=useState([]); const [draft,setDraft]=useState({}); const [loading,setLoading]=useState(true); const [error,setError]=useState(''); const [saved,setSaved]=useState('');
  const load=useCallback(async()=>{setLoading(true);const {data,error:e}=await supabase.from('products').select('id,name,sku,price,sale_price,is_active').order('name');if(e)setError(e.message);else setProducts(data||[]);setLoading(false)},[]);
  useEffect(()=>{load()},[load]);
  const save=async (product)=>{const price=draft[product.id]??(product.sale_price??'');const value=price===''?null:Number(price);if(value!==null&&(!Number.isFinite(value)||value<0||value>=Number(product.price))){setError('Sale price must be lower than the regular price.');return}setError('');const {error:e}=await supabase.from('products').update({sale_price:value}).eq('id',product.id);if(e)setError(e.message);else{setSaved(product.id);load();setTimeout(()=>setSaved(''),1800)}};
  return <div className="overflow-x-auto rounded-xl border border-[#253244] bg-[#111A25]">{error&&<p role="alert" className="p-3 text-sm text-red-300">{error}</p>}<table className="w-full min-w-[600px] text-left text-sm"><thead className="bg-[#151F2B] text-xs uppercase text-[#91A0B5]"><tr><th className="p-3">Product</th><th className="p-3">Regular price</th><th className="p-3">Sale price</th><th className="p-3">Save</th></tr></thead><tbody className="divide-y divide-[#253244]">{loading?<tr><td className="p-6">Loading…</td></tr>:products.map(p=><tr key={p.id}><td className="p-3">{p.name}<span className="ml-2 text-xs text-[#91A0B5]">{p.sku||''}</span></td><td className="p-3">{formatPKR(p.price)}</td><td className="p-3"><input aria-label={`Sale price for ${p.name}`} type="number" min="0" max={Math.max(0,Number(p.price)-0.01)} step="0.01" disabled={!isAdmin} placeholder="No sale" value={draft[p.id]??(p.sale_price??'')} onChange={e=>setDraft({...draft,[p.id]:e.target.value})} className={`${inputClass} max-w-40`} /></td><td className="p-3">{isAdmin&&<button onClick={()=>save(p)} className="rounded-md bg-[#FF7818] px-3 py-1.5 text-xs font-semibold">{saved===p.id?'Saved':'Save'}</button>}</td></tr>)}</tbody></table></div>;
}

function StaffManager({ user }) {
  const [staff,setStaff]=useState([]); const [error,setError]=useState('');
  const load=useCallback(async()=>{const {data,error:e}=await supabase.from('profiles').select('id,full_name,phone,role,created_at').order('created_at',{ascending:false});if(e)setError(e.message);else setStaff(data||[])},[]);
  useEffect(()=>{load()},[load]);
  const change=async(id,role)=>{setError('');const {error:e}=await supabase.from('profiles').update({role}).eq('id',id);if(e)setError(e.message);else load()};
  return <div className="space-y-3"><p className="text-xs text-[#91A0B5]">Staff accounts must first register through Supabase Auth. Assign cashier access here; reserve administrator access for trusted accounts.</p>{error&&<p role="alert" className="text-sm text-red-300">{error}</p>}<div className="overflow-x-auto rounded-xl border border-[#253244] bg-[#111A25]"><table className="w-full min-w-[560px] text-left text-sm"><thead className="bg-[#151F2B] text-xs uppercase text-[#91A0B5]"><tr><th className="p-3">Name</th><th className="p-3">Phone</th><th className="p-3">Role</th><th className="p-3">Joined</th></tr></thead><tbody className="divide-y divide-[#253244]">{staff.map(s=><tr key={s.id}><td className="p-3">{s.full_name||s.id.slice(0,8)}{s.id===user?.id&&<span className="ml-2 text-xs text-[#FF9A45]">You</span>}</td><td className="p-3">{s.phone||'—'}</td><td className="p-3"><select disabled={s.id===user?.id} value={s.role} onChange={e=>change(s.id,e.target.value)} className={`${inputClass} max-w-40`}><option value="customer">Customer</option><option value="cashier">Cashier</option><option value="admin">Admin</option></select></td><td className="p-3">{new Date(s.created_at).toLocaleDateString()}</td></tr>)}</tbody></table></div></div>;
}

const KNOWN_SECTIONS = new Set(['suppliers', 'stores', 'promotions', 'pricing', 'staff']);

export default function OperationsPage() {
  const { isAdmin, user } = useAuth();
  const { section } = useParams();
  if (!isAdmin) return <Navigate to="/dashboard" replace />;
  if (!KNOWN_SECTIONS.has(section)) return <Navigate to="/operations/suppliers" replace />;
  const title = definitions[section]?.title || (section === 'pricing' ? 'Pricing' : 'Staff');
  return <div className="space-y-5 p-4 sm:p-6"><header><h1 className="text-xl font-semibold">{title}</h1><p className="mt-1 text-xs text-[#91A0B5]">Manage {title.toLowerCase()} records stored in Supabase.</p></header>{section==='pricing'?<PricingManager isAdmin={isAdmin}/>:section==='staff'?<StaffManager user={user}/>:<EntityManager section={section} isAdmin={isAdmin}/>}</div>;
}
