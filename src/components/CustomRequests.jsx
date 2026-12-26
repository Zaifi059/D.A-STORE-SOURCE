import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { supabase } from '../lib/supabase';
import { formatPKR } from '../lib/format';
import { inputCls } from '../lib/ui';

const fields = 'id,article,customer_name,phone,quantity,method,placement,notes,design_name,total,quote_note,status,revision,created_at,final_code';
const action = 'rounded-lg border border-amber-400/50 px-3 py-2 text-sm font-semibold text-amber-200 disabled:opacity-50';

function RequestCard({ row, admin, reload }) {
  const previous = row.custom_request_previous_prices;
  const suggested = row.products?.custom_unit_price;
  const [price, setPrice] = useState(previous?.total ?? (suggested ? (suggested * row.quantity).toFixed(2) : ''));
  const [code, setCode] = useState('');
  const [note, setNote] = useState(previous?.quote_note ?? '');
  const [image, setImage] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const approved = row.status === 'Processing' || row.status === 'Completed';

  async function viewDesign() {
    if (image) { setImage(''); return; }
    setBusy(true); setError('');
    try {
      const {data, error} = await supabase.from('custom_requests').select('design,design_type').eq('id',row.id).single();
      if (error) throw error;
      setImage('data:' + data.design_type + ';base64,' + data.design);
    } catch (e) { setError(e.message); } finally { setBusy(false); }
  }
  async function update(values) {
    setBusy(true); setError('');
    try {
      const {data,error} = await supabase.from('custom_requests').update(values).eq('id',row.id).eq('revision',row.revision).select('id').maybeSingle();
      if (error) throw error;
      if (!data) throw new Error('This request has changed. Refresh to see its current status.');
      await reload();
    } catch (e) { setError(e.code === '23505' ? 'This reference code is already used. Enter a different code.' : e.message); } finally { setBusy(false); }
  }
  return <article className="space-y-3 rounded-xl border border-white/15 bg-white/5 p-4">
    <header className="flex flex-wrap items-center justify-between gap-2"><h3 className="font-semibold">{row.article} × {row.quantity}</h3><span className="text-sm text-amber-200">{row.status}</span></header>
    <p className="text-sm">{row.method} · {row.placement} · {new Date(row.created_at).toLocaleDateString('en-PK')}</p>
    {admin && <p>{row.customer_name} · <a className="underline" href={'tel:' + row.phone}>{row.phone}</a></p>}
    {row.notes && <p className="whitespace-pre-wrap break-words">{row.notes}</p>}
    <button disabled={busy} className={action} onClick={viewDesign}>{image ? 'Hide design' : 'View design'}</button> <small>{row.design_name}</small>
    {image && <img src={image} alt={row.article + ' customization design'} className="max-h-80 max-w-full rounded bg-white object-contain" />}
    {approved && <div className="space-y-1 rounded-lg border border-amber-300/30 bg-amber-300/5 p-3">
      <p className="font-semibold">Final price: {formatPKR(row.total)}</p>
      <p className="text-sm">Reference code: <strong className="font-mono">{row.final_code}</strong></p>
      {row.quote_note && <p className="whitespace-pre-wrap break-words text-sm">{row.quote_note}</p>}
    </div>}
    {admin && row.status === 'Pending review' && <form className="grid gap-2 sm:grid-cols-2" onSubmit={e => {e.preventDefault();update({status:'Processing',total:Number(price),final_code:code.trim(),quote_note:note.trim()});}}>
      <label>Final total for all pieces (PKR)<input className={inputCls} required type="number" min=".01" max="9999999999.99" step=".01" value={price} onChange={e=>setPrice(e.target.value)}/></label>
      <label>Final reference code<input className={inputCls + ' uppercase'} value={code} onChange={e => setCode(e.target.value.toUpperCase())} required pattern="[A-Z0-9][A-Z0-9\\-]{2,29}" maxLength={30} placeholder="Example: DA-1024" /></label>
      <label className="sm:col-span-2">Message to customer<input className={inputCls} maxLength={600} value={note} onChange={e=>setNote(e.target.value)}/></label>
      <button className={action} disabled={busy}>Approve and start processing</button></form>}
    {admin && row.status === 'Processing' && <button disabled={busy} className={action} onClick={() => update({status:'Completed'})}>Mark completed</button>}
    {error && <p role="alert" className="text-red-300">{error}</p>}
  </article>;
}

export default function CustomRequests({ admin = false }) {
  const { user } = useAuth();
  const [rows,setRows] = useState([]);
  const [error,setError] = useState('');
  const [loading,setLoading] = useState(true);
  const load = useCallback(async () => {
    setError('');
    try {
      let query = supabase.from('custom_requests').select(admin ? fields + ',products(custom_unit_price),custom_request_previous_prices(total,quote_note)' : fields);
      if (!admin) query = query.eq('user_id',user.id);
      const {data,error} = await query.order('created_at',{ascending:false});
      if (error) throw error;
      setRows(data ?? []);
    } catch(e) { setError(e.message); } finally { setLoading(false); }
  },[admin,user.id]);
  useEffect(()=>{load();},[load]);
  return <section id="custom-quotes" className="space-y-3">
    <header className="flex items-center justify-between"><h2 className="font-display text-2xl">{admin ? 'Customization requests' : 'My customization requests'}</h2><button className="text-sm underline" onClick={load}>Refresh</button></header>
    {error && <p role="alert" className="text-red-300">{error}</p>}
    {loading ? <p>Loading requests…</p> : !error && !rows.length && <p>No customization requests yet.</p>}
    {rows.map(row=><RequestCard key={row.id + ':' + row.revision} row={row} admin={admin} reload={load}/>)}
  </section>;
}
