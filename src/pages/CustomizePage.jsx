import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronDown } from 'lucide-react';
import { useProducts } from '../hooks/useProducts';
import { useAuth } from '../context/AuthContext';
import { supabase } from '../lib/supabase';
import { inputCls, primaryBtnCls } from '../lib/ui';

const initial = { method: 'Print', placement: 'Back', quantity: 1, notes: '' };
function readDesign(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error('Could not read the design. Please select it again.'));
    reader.readAsDataURL(file);
  });
}

export default function CustomizePage() {
  const { products, loading, error: catalogError } = useProducts();
  const { user, profile } = useAuth();
  const [selected, select] = useState('');
  const [details, setDetails] = useState(initial);
  const [art, setArt] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [sent, setSent] = useState(false);
  const [id, setId] = useState(() => crypto.randomUUID());
  const articles = products.filter(p => p.customizable);
  const product = articles.find(p => p.id === selected);
  const change = event => setDetails({...details, [event.target.name]: event.target.value});

  async function submit(event) {
    event.preventDefault();
    if (busy || !product || !user) return;
    const form = new FormData(event.currentTarget);
    setError(''); setBusy(true);
    try {
      if (!art || !['image/png', 'image/jpeg'].includes(art.type) || !art.size || art.size > 2097152)
        throw new Error('Choose a JPG or PNG design up to 2 MB.');
      const design = await readDesign(art);
      const row = { id, product_id: selected, ...details, quantity: Number(details.quantity),
        customer_name: form.get('name').trim(), phone: form.get('phone').trim(),
        design_type: art.type, design_name: art.name.slice(0, 200), design: design.split(',')[1] };
      const result = await supabase.from('custom_requests').insert(row);
      if (result.error && result.error.code !== '23505') throw result.error;
      setSent(true);
    } catch (e) { setError(e.message); }
    finally { setBusy(false); }
  }

  if (sent) return <section className="mx-auto max-w-xl py-12"><h1 className="font-display text-3xl">Request received</h1>
    <p className="my-4">Your design and article are saved. Check your account for the final price and code when your request moves into processing.</p>
    <Link to="/account#custom-quotes" className="text-amber-300 underline">Track my request</Link>
    <button className="ml-5 underline" onClick={() => { setSent(false); select(''); setArt(null); setDetails(initial); setId(crypto.randomUUID()); }}>Customize another article</button></section>;

  return <section className="mx-auto max-w-4xl space-y-6">
    <header><h1 className="font-display text-4xl">Customizable</h1><p className="mt-2 text-sm text-white/70">Choose an article for your print or embroidery.</p></header>
    {loading ? <p>Loading articles…</p> : catalogError ? <p role="alert">{catalogError}</p> : !articles.length ? <p>No articles are available for customization yet.</p> :
    <form onSubmit={submit} className="space-y-5">
      <fieldset><legend className="mb-2 font-semibold">Article</legend><div className="grid gap-2 sm:grid-cols-2">
        {articles.map(p => <label key={p.id} className={`flex cursor-pointer items-center gap-3 rounded-xl border p-3 ${selected === p.id ? 'border-amber-400' : 'border-white/20'}`}>
          <input type="radio" name="article" required value={p.id} checked={selected === p.id} onChange={() => select(p.id)} />
          {p.image_url && <img src={p.image_url} alt="" className="h-14 w-12 rounded object-cover" />}
          <strong>{p.name}</strong>
        </label>)}</div></fieldset>
      {!user ? <Link to="/login?returnTo=/customize" className="inline-block rounded-full bg-amber-300 px-5 py-2 font-semibold text-black">Sign in to upload a design</Link> :
      <div className="space-y-4 rounded-xl border border-white/15 p-5">
        <div className="grid gap-4 sm:grid-cols-3">
          <label className="block space-y-1.5">
            <span className="text-sm font-semibold text-[#EBD9A5]">Technique</span>
            <span className="relative block">
              <select name="method" value={details.method} onChange={change} className="customization-field appearance-none">
                <option>Print</option>
                <option>Embroidery</option>
              </select>
              <ChevronDown aria-hidden="true" size={17} className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-[#D9B947]" />
            </span>
          </label>
          <label className="block space-y-1.5">
            <span className="text-sm font-semibold text-[#EBD9A5]">Placement</span>
            <span className="relative block">
              <select name="placement" value={details.placement} onChange={change} className="customization-field appearance-none">
                {['Front', 'Back', 'Sleeve', 'Chest'].map(placement => <option key={placement}>{placement}</option>)}
              </select>
              <ChevronDown aria-hidden="true" size={17} className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-[#D9B947]" />
            </span>
          </label>
          <label className="block space-y-1.5">
            <span className="text-sm font-semibold text-[#EBD9A5]">Quantity</span>
            <input name="quantity" type="number" inputMode="numeric" min="1" max="100" required value={details.quantity} onChange={change} className="customization-field" />
          </label>
        </div>
        <label className="block">Design file (JPG or PNG, up to 2 MB)<input required type="file" accept="image/jpeg,image/png" onChange={e => setArt(e.target.files[0])} className={inputCls}/></label>
        <label className="block">Design notes, size and color<textarea name="notes" maxLength={1000} value={details.notes} onChange={change} className={inputCls}/></label>
        <div className="grid gap-4 sm:grid-cols-2"><label>Name<input name="name" defaultValue={profile?.full_name} required maxLength={120} className={inputCls}/></label>
          <label>Contact number<input type="tel" name="phone" defaultValue={profile?.phone} required minLength={7} maxLength={25} className={inputCls}/></label></div>
        {product && <p className="text-sm text-white/70">The store will review your design and share the final price in your account once processing begins.</p>}
        {error && <p role="alert" className="text-red-300">{error}</p>}
        <button disabled={busy || !product} className={primaryBtnCls}>{busy ? 'Submitting…' : 'Submit customization request'}</button>
      </div>}</form>}
  </section>;
}
