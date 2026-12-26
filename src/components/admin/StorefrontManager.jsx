import { useCallback, useEffect, useState } from 'react';
import { Check, Loader2, Pencil, Plus, Trash2 } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { resolveMediaUrl } from '../../lib/mediaUrl';

const emptyCategory = { id: '', name: '', image_url: '', sort_order: 0, is_active: true };
const emptyOffer = { id: '', title: 'December Deal', subtitle: 'Year ending so get 20% off', discount_percent: 20, ends_at: '2026-12-31T23:59', is_active: true };
const emptyHero = { id: '', title: '', subtitle: '', image_url: '', link: '/shop', sort_order: 0, is_active: true };
const emptyTicker = { id: '', message: '', sort_order: 0, is_active: true };
const input = 'w-full rounded-lg border border-[#3A3427] bg-[#10100E] px-3 py-2 text-sm text-white outline-none focus:border-[#C9A227]';
const tickerMigrationMessage = 'Scrolling offers are not set up on this database yet. Apply supabase/migrations/20261215100000_storefront_ticker_and_checkout_promotions.sql, then refresh this page.';

function adminErrorMessage(error, table) {
  const missingTickerTable = table === 'promo_ticker_items' && (
    error?.code === 'PGRST205' || error?.code === '42P01' ||
    /could not find the table .*promo_ticker_items.*schema cache/i.test(error?.message || '')
  );
  return missingTickerTable ? tickerMigrationMessage : (error?.message || 'The change could not be saved. Please try again.');
}

function slugify(value) {
  return value.trim().toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

function localDateTime(value) {
  const date = value ? new Date(value) : new Date();
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Karachi', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(date);
  const valueFor = (type) => parts.find((part) => part.type === type)?.value;
  return `${valueFor('year')}-${valueFor('month')}-${valueFor('day')}T${valueFor('hour')}:${valueFor('minute')}`;
}

export default function StorefrontManager() {
  const [section, setSection] = useState('deal');
  const [categories, setCategories] = useState([]);
  const [offers, setOffers] = useState([]);
  const [heroOffers, setHeroOffers] = useState([]);
  const [tickerItems, setTickerItems] = useState([]);
  const [category, setCategory] = useState(emptyCategory);
  const [offer, setOffer] = useState(emptyOffer);
  const [hero, setHero] = useState(emptyHero);
  const [ticker, setTicker] = useState(emptyTicker);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const load = async () => {
    setError('');
    const results = await Promise.all([
      supabase.from('categories').select('*').order('sort_order').order('name'),
      supabase.from('offers').select('*').order('created_at', { ascending: false }),
      supabase.from('hero_offers').select('*').order('sort_order').order('created_at', { ascending: false }),
    ]);
    const failed = results.find((result) => result.error);
    if (failed) { setError(failed.error.message); return; }
    setCategories(results[0].data || []);
    setOffers(results[1].data || []);
    setHeroOffers(results[2].data || []);
  };

  const loadTicker = useCallback(async () => {
    const { data, error: queryError } = await supabase
      .from('promo_ticker_items')
      .select('*')
      .order('sort_order')
      .order('created_at', { ascending: false });
    if (queryError) {
      setTickerItems([]);
      setError(adminErrorMessage(queryError, 'promo_ticker_items'));
    } else setTickerItems(data || []);
  }, []);

  useEffect(() => { load(); }, []);
  useEffect(() => {
    if (section === 'ticker') { setError(''); setNotice(''); loadTicker(); }
  }, [section, loadTicker]);

  const saveCategory = async (event) => {
    event.preventDefault(); setBusy(true); setError(''); setNotice('');
    const payload = { name: category.name.trim(), slug: slugify(category.name), image_url: category.image_url.trim() || null, sort_order: Number(category.sort_order) || 0, is_active: category.is_active };
    const result = category.id ? await supabase.from('categories').update(payload).eq('id', category.id) : await supabase.from('categories').insert(payload);
    setBusy(false);
    if (result.error) setError(result.error.message);
    else { setNotice(category.id ? 'Collection updated.' : 'Collection added.'); setCategory(emptyCategory); await load(); }
  };

  const saveOffer = async (event) => {
    event.preventDefault(); setBusy(true); setError(''); setNotice('');
    const payload = { title: offer.title.trim(), subtitle: offer.subtitle.trim(), discount_percent: Number(offer.discount_percent), ends_at: new Date(`${offer.ends_at}:00+05:00`).toISOString(), is_active: offer.is_active };
    if (payload.is_active) {
      const { error: deactivateError } = await supabase.from('offers').update({ is_active: false }).neq('id', offer.id || '00000000-0000-0000-0000-000000000000');
      if (deactivateError) { setBusy(false); setError(deactivateError.message); return; }
    }
    const result = offer.id ? await supabase.from('offers').update(payload).eq('id', offer.id) : await supabase.from('offers').insert(payload);
    setBusy(false);
    if (result.error) setError(result.error.message);
    else { setNotice('Limited-time deal saved. Open storefronts update automatically.'); setOffer(emptyOffer); await load(); }
  };

  const saveHero = async (event) => {
    event.preventDefault(); setBusy(true); setError(''); setNotice('');
    const payload = { title: hero.title.trim(), subtitle: hero.subtitle.trim(), image_url: hero.image_url.trim() || null, link: hero.link.trim() || '/shop', sort_order: Number(hero.sort_order) || 0, is_active: hero.is_active };
    const result = hero.id ? await supabase.from('hero_offers').update(payload).eq('id', hero.id) : await supabase.from('hero_offers').insert(payload);
    setBusy(false);
    if (result.error) setError(result.error.message);
    else { setNotice(hero.id ? 'Hero offer updated.' : 'Hero offer added.'); setHero(emptyHero); await load(); }
  };

  const saveTicker = async (event) => {
    event.preventDefault(); setBusy(true); setError(''); setNotice('');
    const payload = { message: ticker.message.trim(), sort_order: Number(ticker.sort_order) || 0, is_active: ticker.is_active };
    const request = ticker.id
      ? supabase.from('promo_ticker_items').update(payload).eq('id', ticker.id)
      : supabase.from('promo_ticker_items').insert(payload);
    const { error: saveError } = await request;
    setBusy(false);
    if (saveError) setError(adminErrorMessage(saveError, 'promo_ticker_items'));
    else { setNotice(ticker.id ? 'Scrolling offer updated.' : 'Scrolling offer added.'); setTicker(emptyTicker); await loadTicker(); }
  };

  const toggle = async (table, row) => {
    setError(''); setNotice('');
    if (table === 'offers' && !row.is_active) {
      const { error: deactivateError } = await supabase.from('offers').update({ is_active: false }).neq('id', row.id);
      if (deactivateError) { setError(deactivateError.message); return; }
    }
    const { error: updateError } = await supabase.from(table).update({ is_active: !row.is_active }).eq('id', row.id);
    if (updateError) setError(adminErrorMessage(updateError, table)); else { setNotice('Status updated.'); if (table === 'promo_ticker_items') await loadTicker(); else await load(); }
  };

  const remove = async (table, row) => {
    if (!window.confirm(`Delete “${row.name || row.title || row.message}”?`)) return;
    const { error: deleteError } = await supabase.from(table).delete().eq('id', row.id);
    if (deleteError) setError(adminErrorMessage(deleteError, table)); else { setNotice('Deleted.'); if (table === 'promo_ticker_items') await loadTicker(); else await load(); }
  };

  const tabs = [['deal', 'Deal timer'], ['ticker', 'Scrolling offers'], ['hero', 'Hero offers'], ['categories', 'Collections']];
  return <section className="space-y-5">
    <div><p className="text-[10px] font-semibold uppercase tracking-[.18em] text-[#D9B947]">Storefront</p><h2 className="mt-1 text-xl font-semibold">Campaigns &amp; collections</h2><p className="mt-1 text-xs text-white/55">Manage the live timer, scrolling offers, homepage cards and shopping categories.</p></div>
    <div className="flex flex-wrap border-b border-[#3A3427]">{tabs.map(([key, label]) => <button key={key} onClick={() => setSection(key)} className={`border-b-2 px-4 py-2 text-sm font-semibold ${section === key ? 'border-[#C9A227] text-[#E6C75A]' : 'border-transparent text-white/55 hover:text-white'}`}>{label}</button>)}</div>
    {error && <p role="alert" className="rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-300">{error}</p>}
    {notice && <p role="status" className="rounded-lg border border-[#C9A227]/25 bg-[#C9A227]/5 p-3 text-sm text-[#E6C75A]">{notice}</p>}

    {section === 'deal' && <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(19rem,.9fr)]">
      <form onSubmit={saveOffer} className="space-y-3 rounded-xl border border-[#3A3427] bg-[#111] p-4 sm:p-5">
        <h3 className="font-semibold">{offer.id ? 'Edit deal' : 'Create deal'}</h3>
        <input required maxLength={100} className={input} value={offer.title} onChange={(event) => setOffer({ ...offer, title: event.target.value })} placeholder="December Deal" aria-label="Deal title" />
        <input maxLength={180} className={input} value={offer.subtitle} onChange={(event) => setOffer({ ...offer, subtitle: event.target.value })} placeholder="Year ending so get 20% off" aria-label="Deal subtitle" />
        <div className="grid gap-3 sm:grid-cols-2"><label className="space-y-1 text-xs text-white/55">Discount percent<input required type="number" min="1" max="90" className={input} value={offer.discount_percent} onChange={(event) => setOffer({ ...offer, discount_percent: event.target.value })} /></label><label className="space-y-1 text-xs text-white/55">Ends at (Pakistan time)<input required type="datetime-local" className={input} value={offer.ends_at} onChange={(event) => setOffer({ ...offer, ends_at: event.target.value })} /></label></div>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={offer.is_active} onChange={(event) => setOffer({ ...offer, is_active: event.target.checked })} className="accent-[#C9A227]" />Show deal and apply discount</label>
        <div className="flex gap-2"><button disabled={busy} className="inline-flex items-center gap-2 rounded-lg bg-gradient-to-r from-[#F3D77A] via-[#C9A227] to-[#8A6A12] px-4 py-2 text-sm font-bold text-black disabled:opacity-50">{busy ? <Loader2 size={15} className="animate-spin" /> : <Check size={15} />} Save deal</button><button type="button" onClick={() => setOffer(emptyOffer)} className="rounded-lg border border-white/10 px-4 py-2 text-sm text-white/65">New</button></div>
      </form>
      <div className="space-y-2">{offers.map((row) => <article key={row.id} className="flex items-center gap-3 rounded-xl border border-[#3A3427] bg-[#111] p-3"><div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold">{row.title} <span className="text-[#E6C75A]">{row.discount_percent}% off</span></p><p className="text-xs text-white/45">Ends {new Date(row.ends_at).toLocaleString()} · {row.is_active ? 'Active' : 'Inactive'}</p></div><button onClick={() => setOffer({ ...row, ends_at: localDateTime(row.ends_at) })} aria-label={`Edit ${row.title}`} className="rounded-lg border border-white/10 p-2 hover:border-[#C9A227]"><Pencil size={14} /></button><button onClick={() => toggle('offers', row)} className="rounded-lg border border-white/10 px-2 py-1.5 text-xs hover:border-[#C9A227]">{row.is_active ? 'Pause' : 'Activate'}</button><button onClick={() => remove('offers', row)} aria-label={`Delete ${row.title}`} className="rounded-lg border border-white/10 p-2 text-red-300"><Trash2 size={14} /></button></article>)}{!offers.length && <p className="rounded-xl border border-dashed border-white/15 p-6 text-center text-sm text-white/45">No deal saved yet.</p>}</div>
    </div>}

    {section === 'ticker' && <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(19rem,.9fr)]">
      <form onSubmit={saveTicker} className="space-y-3 rounded-xl border border-[#3A3427] bg-[#111] p-4 sm:p-5">
        <div><h3 className="font-semibold">{ticker.id ? 'Edit scrolling offer' : 'Add a scrolling offer'}</h3><p className="mt-1 text-xs leading-5 text-white/55">Add short customer announcements such as “50% OFF” or “Buy 2, Get 1 Free”.</p></div>
        <label className="block space-y-1 text-xs text-white/55">Announcement<input required maxLength={120} className={input} value={ticker.message} onChange={(event) => setTicker({ ...ticker, message: event.target.value })} placeholder="50% OFF selected styles" aria-label="Announcement text" /></label>
        <div className="grid grid-cols-2 gap-3"><label className="space-y-1 text-xs text-white/55">Display order<input type="number" min="0" className={input} value={ticker.sort_order} onChange={(event) => setTicker({ ...ticker, sort_order: event.target.value })} /></label><label className="flex items-end gap-2 pb-2 text-sm"><input type="checkbox" checked={ticker.is_active} onChange={(event) => setTicker({ ...ticker, is_active: event.target.checked })} className="accent-[#C9A227]" />Active</label></div>
        <div className="flex gap-2"><button disabled={busy} className="inline-flex items-center gap-2 rounded-lg bg-gradient-to-r from-[#F3D77A] via-[#C9A227] to-[#8A6A12] px-4 py-2 text-sm font-bold text-black disabled:opacity-50">{busy ? <Loader2 size={15} className="animate-spin" /> : <Check size={15} />} Save announcement</button><button type="button" onClick={() => setTicker(emptyTicker)} className="rounded-lg border border-white/10 px-4 py-2 text-sm text-white/65">New</button></div>
      </form>
      <div className="space-y-2">{tickerItems.map((row) => <article key={row.id} className="flex items-center gap-3 rounded-xl border border-[#3A3427] bg-[#111] p-3"><div className="min-w-0 flex-1"><p className="font-display text-sm font-semibold text-[#F3D77A]">{row.message}</p><p className="mt-1 text-xs text-white/45">Order {row.sort_order} · {row.is_active ? 'Active' : 'Paused'}</p></div><button onClick={() => setTicker(row)} aria-label={`Edit ${row.message}`} className="rounded-lg border border-white/10 p-2 hover:border-[#C9A227]"><Pencil size={14} /></button><button onClick={() => toggle('promo_ticker_items', row)} className="rounded-lg border border-white/10 px-2 py-1.5 text-xs hover:border-[#C9A227]">{row.is_active ? 'Pause' : 'Activate'}</button><button onClick={() => remove('promo_ticker_items', row)} aria-label={`Delete ${row.message}`} className="rounded-lg border border-white/10 p-2 text-red-300"><Trash2 size={14} /></button></article>)}{!tickerItems.length && <p className="rounded-xl border border-dashed border-white/15 p-6 text-center text-sm text-white/45">No scrolling offers saved yet.</p>}</div>
    </div>}

    {section === 'hero' && <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(19rem,.9fr)]">
      <form onSubmit={saveHero} className="space-y-3 rounded-xl border border-[#3A3427] bg-[#111] p-4 sm:p-5">
        <h3 className="font-semibold">{hero.id ? 'Edit hero offer' : 'Add hero offer'}</h3><input required maxLength={120} className={input} value={hero.title} onChange={(event) => setHero({ ...hero, title: event.target.value })} placeholder="Offer title" aria-label="Hero offer title" /><input maxLength={180} className={input} value={hero.subtitle} onChange={(event) => setHero({ ...hero, subtitle: event.target.value })} placeholder="Short offer details" aria-label="Hero offer subtitle" /><input type="text" className={input} value={hero.image_url} onChange={(event) => setHero({ ...hero, image_url: event.target.value })} placeholder="/images/hero.jpg or https://…" aria-label="Hero offer image URL or site path" /><input className={input} value={hero.link} onChange={(event) => setHero({ ...hero, link: event.target.value })} placeholder="/shop or destination URL" aria-label="Hero offer link" /><div className="grid grid-cols-2 gap-3"><label className="space-y-1 text-xs text-white/55">Order<input type="number" className={input} value={hero.sort_order} onChange={(event) => setHero({ ...hero, sort_order: event.target.value })} /></label><label className="flex items-end gap-2 pb-2 text-sm"><input type="checkbox" checked={hero.is_active} onChange={(event) => setHero({ ...hero, is_active: event.target.checked })} className="accent-[#C9A227]" />Active</label></div><div className="flex gap-2"><button disabled={busy} className="inline-flex items-center gap-2 rounded-lg bg-gradient-to-r from-[#F3D77A] via-[#C9A227] to-[#8A6A12] px-4 py-2 text-sm font-bold text-black disabled:opacity-50">{busy ? <Loader2 size={15} className="animate-spin" /> : <Plus size={15} />} Save hero offer</button><button type="button" onClick={() => setHero(emptyHero)} className="rounded-lg border border-white/10 px-4 py-2 text-sm text-white/65">New</button></div>
      </form>
      <div className="space-y-2">{heroOffers.map((row) => <article key={row.id} className="flex items-center gap-3 rounded-xl border border-[#3A3427] bg-[#111] p-3"><div className="h-14 w-20 shrink-0 overflow-hidden rounded-lg bg-black">{row.image_url && <img src={resolveMediaUrl(row.image_url)} alt="" className="h-full w-full object-cover" />}</div><div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold">{row.title}</p><p className="truncate text-xs text-white/45">{row.is_active ? 'Active' : 'Inactive'} · {row.link}</p></div><button onClick={() => setHero(row)} aria-label={`Edit ${row.title}`} className="rounded-lg border border-white/10 p-2 hover:border-[#C9A227]"><Pencil size={14} /></button><button onClick={() => toggle('hero_offers', row)} className="rounded-lg border border-white/10 px-2 py-1.5 text-xs hover:border-[#C9A227]">{row.is_active ? 'Pause' : 'Activate'}</button><button onClick={() => remove('hero_offers', row)} aria-label={`Delete ${row.title}`} className="rounded-lg border border-white/10 p-2 text-red-300"><Trash2 size={14} /></button></article>)}{!heroOffers.length && <p className="rounded-xl border border-dashed border-white/15 p-6 text-center text-sm text-white/45">No hero offers. The storefront displays its built-in shop link.</p>}</div>
    </div>}

    {section === 'categories' && <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(19rem,.9fr)]">
      <form onSubmit={saveCategory} className="space-y-3 rounded-xl border border-[#3A3427] bg-[#111] p-4 sm:p-5"><h3 className="font-semibold">{category.id ? 'Edit collection' : 'Add collection'}</h3><input required maxLength={80} className={input} value={category.name} onChange={(event) => setCategory({ ...category, name: event.target.value })} placeholder="Collection name" aria-label="Collection name" /><input type="url" className={input} value={category.image_url || ''} onChange={(event) => setCategory({ ...category, image_url: event.target.value })} placeholder="Cover image URL (optional)" aria-label="Collection image URL" /><div className="grid grid-cols-2 gap-3"><label className="space-y-1 text-xs text-white/55">Order<input type="number" className={input} value={category.sort_order} onChange={(event) => setCategory({ ...category, sort_order: event.target.value })} /></label><label className="flex items-end gap-2 pb-2 text-sm"><input type="checkbox" checked={category.is_active} onChange={(event) => setCategory({ ...category, is_active: event.target.checked })} className="accent-[#C9A227]" />Active</label></div><div className="flex gap-2"><button disabled={busy} className="inline-flex items-center gap-2 rounded-lg bg-gradient-to-r from-[#F3D77A] via-[#C9A227] to-[#8A6A12] px-4 py-2 text-sm font-bold text-black disabled:opacity-50">{busy ? <Loader2 size={15} className="animate-spin" /> : <Plus size={15} />} Save collection</button><button type="button" onClick={() => setCategory(emptyCategory)} className="rounded-lg border border-white/10 px-4 py-2 text-sm text-white/65">New</button></div></form>
      <div className="space-y-2">{categories.map((row) => <article key={row.id} className="flex items-center gap-3 rounded-xl border border-[#3A3427] bg-[#111] p-3"><div className="h-12 w-12 shrink-0 overflow-hidden rounded-lg bg-black">{row.image_url && <img src={row.image_url} alt="" className="h-full w-full object-cover" />}</div><div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold">{row.name}</p><p className="text-xs text-white/45">/{row.slug} · {row.is_active ? 'Active' : 'Inactive'}</p></div><button onClick={() => setCategory(row)} aria-label={`Edit ${row.name}`} className="rounded-lg border border-white/10 p-2 hover:border-[#C9A227]"><Pencil size={14} /></button><button onClick={() => toggle('categories', row)} className="rounded-lg border border-white/10 px-2 py-1.5 text-xs hover:border-[#C9A227]">{row.is_active ? 'Hide' : 'Show'}</button><button onClick={() => remove('categories', row)} aria-label={`Delete ${row.name}`} className="rounded-lg border border-white/10 p-2 text-red-300"><Trash2 size={14} /></button></article>)}</div>
    </div>}
  </section>;
}
