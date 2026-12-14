import { useEffect, useMemo, useState } from 'react';
import { ArrowRight, Award, ChevronLeft, ChevronRight, Loader2, Mail, Sparkles, ShoppingCart, Truck } from 'lucide-react';
import { Link } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { useProducts } from '../hooks/useProducts';
import { useCategories } from '../hooks/useCategories';
import { mergeCollections } from '../lib/collections';
import ProductCard from './ProductCard';

const BENEFITS = [
  { title: 'Premium Quality', Icon: Award },
  { title: 'Latest Fashion', Icon: Sparkles },
  { title: 'Shop Online Easily', Icon: ShoppingCart },
  { title: 'Fast Delivery', Icon: Truck },
];

function BrandHero() {
  return (
    <section className="relative isolate min-h-[460px] overflow-hidden rounded-3xl border border-[#C9A227]/20 bg-[#11100D] shadow-float sm:min-h-[540px] lg:min-h-[610px]">
      <img
        src="/d-a-store-luxury-banner.jpeg"
        alt="D.A Store — Clothing & Fashion, Dress Better • Live Stylish"
        width="1536"
        height="1024"
        fetchpriority="high"
        decoding="async"
        className="absolute inset-0 h-full w-full object-cover object-center"
      />
      <div className="absolute inset-0 bg-gradient-to-r from-black/85 via-black/30 to-black/10" />
      <div className="absolute inset-x-0 bottom-0 h-2/5 bg-gradient-to-t from-black/70 to-transparent" />
      <div className="relative flex min-h-[460px] flex-col items-start justify-between p-6 sm:min-h-[540px] sm:p-10 lg:min-h-[610px] lg:p-14">
        <div className="max-w-sm rounded-2xl border border-[#D5B54A]/25 bg-black/45 p-5 shadow-xl backdrop-blur-sm sm:p-7">
          <p className="text-[10px] font-semibold uppercase tracking-[.3em] text-[#E6C75A]">A sharper kind of everyday</p>
          <h1 className="mt-3 font-display text-4xl font-bold leading-[1.02] text-white sm:text-5xl">Dress Better.<br /><span className="gold-texture">Live Stylish.</span></h1>
          <p className="mt-4 max-w-xs text-sm leading-6 text-white/75">Discover considered menswear, made for the moments that matter.</p>
          <a href="#the-collection" className="mt-6 inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-[#F3D77A] via-[#C9A227] to-[#8A6A12] px-6 py-3 text-sm font-bold text-[#111] shadow-lg transition hover:brightness-110 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F3D77A]">
            Shop Now <ArrowRight size={16} />
          </a>
        </div>
        <p className="mt-10 text-[10px] font-semibold uppercase tracking-[.25em] text-white/75">D.A Store · Clothing &amp; Fashion</p>
      </div>
    </section>
  );
}

function HeroOffers() {
  const [offers, setOffers] = useState([]);
  const [index, setIndex] = useState(0);

  useEffect(() => {
    let alive = true;
    const load = async () => {
      const { data, error } = await supabase.from('hero_offers').select('id, title, subtitle, image_url, link, sort_order').eq('is_active', true).order('sort_order').limit(3);
      if (alive && !error) { setOffers(data || []); setIndex(0); }
    };
    load();
    const channel = supabase.channel('storefront-hero-offers').on('postgres_changes', { event: '*', schema: 'public', table: 'hero_offers' }, load).subscribe();
    return () => { alive = false; supabase.removeChannel(channel); };
  }, []);

  useEffect(() => {
    if (offers.length < 2) return undefined;
    const timer = window.setInterval(() => setIndex((current) => (current + 1) % offers.length), 6000);
    return () => window.clearInterval(timer);
  }, [offers.length]);

  const current = offers[index];
  const change = (direction) => setIndex((value) => (value + direction + offers.length) % offers.length);

  return (
    <section aria-label="Featured offers" className="mx-auto mt-10 max-w-5xl">
      <div className="mb-4 flex items-end justify-between gap-3">
        <div><p className="text-[10px] font-bold uppercase tracking-[.25em] text-[#C9A227]">The D.A edit</p><h2 className="mt-1 font-display text-2xl font-semibold sm:text-3xl">A little more to love</h2></div>
        {offers.length > 1 && <div className="flex gap-2"><button onClick={() => change(-1)} aria-label="Previous offer" className="rounded-full border border-white/15 p-2 text-white/75 transition hover:border-[#C9A227] hover:text-[#F3D77A]"><ChevronLeft size={17} /></button><button onClick={() => change(1)} aria-label="Next offer" className="rounded-full border border-white/15 p-2 text-white/75 transition hover:border-[#C9A227] hover:text-[#F3D77A]"><ChevronRight size={17} /></button></div>}
      </div>
      {current ? (
        <article className="relative flex min-h-40 items-center overflow-hidden rounded-2xl border border-[#C9A227]/20 bg-[#141414] p-6 sm:min-h-48 sm:p-9">
          {current.image_url && <img src={current.image_url} alt="" loading="lazy" width="900" height="420" className="absolute inset-0 h-full w-full object-cover opacity-35" />}
          <div className="absolute inset-0 bg-gradient-to-r from-[#0B0B0B] via-[#0B0B0B]/75 to-transparent" />
          <div className="relative max-w-lg"><h3 className="font-display text-2xl font-bold sm:text-3xl">{current.title}</h3>{current.subtitle && <p className="mt-2 text-sm text-white/70">{current.subtitle}</p>}<OfferLink href={current.link} /></div>
        </article>
      ) : (
        <div className="flex min-h-40 items-center justify-between gap-5 rounded-2xl border border-dashed border-[#C9A227]/25 bg-[#141414]/75 p-6 sm:min-h-48 sm:p-9">
          <div><p className="font-display text-xl font-semibold">The next edit is on its way</p><p className="mt-2 text-sm text-white/55">Seasonal picks and store offers will appear here.</p></div>
          <Link to="/shop" className="shrink-0 rounded-full border border-[#C9A227]/60 px-4 py-2 text-xs font-semibold text-[#E6C75A] transition hover:bg-[#C9A227]/10">Explore shop</Link>
        </div>
      )}
    </section>
  );
}

function OfferLink({ href }) {
  const destination = href?.trim() || '/shop';
  if (destination.startsWith('/')) return <Link to={destination} className="mt-5 inline-flex items-center gap-2 text-sm font-semibold text-[#E6C75A] hover:text-[#F3D77A]">Explore the offer <ArrowRight size={15} /></Link>;
  const external = /^https:\/\//i.test(destination) ? destination : '/shop';
  return <a href={external} target="_blank" rel="noopener noreferrer" className="mt-5 inline-flex items-center gap-2 text-sm font-semibold text-[#E6C75A] hover:text-[#F3D77A]">Explore the offer <ArrowRight size={15} /></a>;
}

function FeatureStrip() {
  return <section aria-label="D.A Store benefits" className="my-10 grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-[#C9A227]/15 bg-[#C9A227]/15 sm:grid-cols-4">{BENEFITS.map(({ title, Icon }) => <div key={title} className="flex min-h-24 flex-col items-center justify-center gap-2 bg-[#111] px-3 py-4 text-center"><Icon size={21} strokeWidth={1.6} className="text-[#D8B643]" /><span className="text-[10px] font-semibold uppercase tracking-[.12em] text-white/80 sm:text-[11px]">{title}</span></div>)}</section>;
}

function CollectionTiles({ products }) {
  const { categories: managedCategories } = useCategories();
  const categories = useMemo(() => mergeCollections(managedCategories, products), [managedCategories, products]);
  if (!categories.length) return null;
  return <section className="mb-16"><div className="mb-5 flex items-end justify-between"><div><p className="text-[10px] font-bold uppercase tracking-[.25em] text-[#C9A227]">Find your fit</p><h2 className="mt-1 font-display text-3xl font-semibold">Shop by collection</h2></div><Link to="/collections" className="text-xs text-white/60 hover:text-[#E6C75A]">All collections</Link></div><div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">{categories.map((category) => <Link key={category.name} to={`/shop?category=${encodeURIComponent(category.name)}`} className="group relative aspect-[4/5] overflow-hidden rounded-xl border border-white/10 bg-[#141414]"><img src={category.image_url || '/d-a-store-luxury-banner.jpeg'} alt="" loading="lazy" width="320" height="400" className="h-full w-full object-cover opacity-70 transition duration-500 group-hover:scale-105 group-hover:opacity-90" /><div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/5 to-transparent"/><div className="absolute inset-x-3 bottom-3"><h3 className="font-display text-lg font-bold">{category.name}</h3><p className="text-[10px] text-white/60">{category.count} {category.count === 1 ? 'piece' : 'pieces'}</p></div></Link>)}</div></section>;
}

function HomeProductSection({ title, products }) {
  if (!products.length) return null;
  return <section className="mb-16">
    <div className="mb-6 flex items-end justify-between gap-3"><div><p className="text-[10px] font-bold uppercase tracking-[.25em] text-[#C9A227]">D.A Store selection</p><h2 className="mt-1 font-display text-3xl font-semibold sm:text-4xl">{title}</h2></div><Link to="/shop" className="shrink-0 text-xs text-white/60 hover:text-[#E6C75A]">Shop all</Link></div>
    <div className="grid grid-cols-2 gap-3 sm:gap-5 md:grid-cols-3 lg:grid-cols-4">{products.slice(0, 8).map((product) => <ProductCard key={product.id} product={product} />)}</div>
  </section>;
}

function NewsletterSignup() {
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const submit = async (event) => {
    event.preventDefault(); setBusy(true); setError(''); setMessage('');
    const { error: submitError } = await supabase.rpc('subscribe_to_newsletter', { p_email: email.trim() });
    if (submitError) setError(submitError.message || 'Could not subscribe. Please try again.');
    else { setMessage('You’re on the list. Watch your inbox for the next D.A edit.'); setEmail(''); }
    setBusy(false);
  };
  return <section className="mb-8 overflow-hidden rounded-3xl border border-[#C9A227]/20 bg-[radial-gradient(ellipse_at_85%_15%,rgba(201,162,39,.15),transparent_40%),#111] p-6 sm:p-10"><div className="mx-auto max-w-xl text-center"><Mail className="mx-auto text-[#D9B947]" size={24} /><p className="mt-3 text-[10px] font-bold uppercase tracking-[.25em] text-[#C9A227]">The D.A edit</p><h2 className="mt-2 font-display text-3xl font-semibold">Style notes, occasionally.</h2><p className="mt-2 text-sm text-white/55">Sign up for new arrivals and considered offers.</p><form onSubmit={submit} className="mx-auto mt-5 flex max-w-md gap-2"><label className="sr-only" htmlFor="newsletter-email">Email address</label><input id="newsletter-email" required type="email" maxLength={254} autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="Your email address" className="min-w-0 flex-1 rounded-full border border-white/15 bg-black/40 px-4 py-3 text-sm text-white outline-none placeholder:text-white/35 focus:border-[#C9A227]" /><button disabled={busy} className="inline-flex shrink-0 items-center justify-center gap-2 rounded-full bg-gradient-to-r from-[#F3D77A] via-[#C9A227] to-[#8A6A12] px-5 py-3 text-xs font-bold text-black disabled:opacity-60">{busy && <Loader2 size={14} className="animate-spin" />}Join</button></form>{message && <p role="status" className="mt-3 text-xs text-[#E6C75A]">{message}</p>}{error && <p role="alert" className="mt-3 text-xs text-red-300">{error}</p>}</div></section>;
}

export default function StorefrontHome() {
  const { products, loading, error, refresh } = useProducts();
  const newest = useMemo(() => [...products].sort((a, b) => new Date(b.created_at) - new Date(a.created_at)), [products]);
  const featured = useMemo(() => products.filter((product) => product.is_featured), [products]);
  return <div><BrandHero /><div className="mx-auto w-full max-w-7xl px-4 sm:px-6"><HeroOffers /><FeatureStrip /><CollectionTiles products={products} /><div id="the-collection" className="scroll-mt-32">
    {loading ? <div aria-label="Loading products" className="my-12 grid grid-cols-2 gap-3 sm:grid-cols-4">{Array.from({ length: 4 }, (_, index) => <div key={index} className="aspect-[3/4] animate-pulse rounded-2xl bg-white/5" />)}</div> : error ? <div role="alert" className="my-12 rounded-2xl border border-red-500/20 p-5 text-sm text-red-300">Couldn’t load the collection. <button onClick={refresh} className="underline underline-offset-2">Try again</button></div> : <><HomeProductSection title="New Arrivals" products={newest} /><HomeProductSection title="Best Sellers" products={featured} /><HomeProductSection title="Shop the collection" products={products} /></>}
  </div><NewsletterSignup /></div></div>;
}
