import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Loader2, RefreshCw } from 'lucide-react';
import { useProducts } from '../hooks/useProducts';
import ProductCard from './ProductCard';

/**
 * Product listing. Honors ?category= and ?q= from the URL so collection and
 * search links land on a pre-filtered view. sortBy="newest" keeps the feed
 * ordered by creation date (the default feed order already is).
 */
export default function ProductGrid({ title, sortBy, featuredOnly = false, newOnly = false, pageSize = 12 }) {
  const { products, loading, error, refresh } = useProducts();
  const [params] = useSearchParams();
  const [category, setCategory] = useState(params.get('category') ?? 'All');
  const [sort, setSort] = useState(sortBy === 'newest' ? 'newest' : 'newest');
  const [minimum, setMinimum] = useState('');
  const [maximum, setMaximum] = useState('');
  const [size, setSize] = useState('All');
  const [color, setColor] = useState('All');
  const [visible, setVisible] = useState(pageSize);
  const q = (params.get('q') ?? '').trim().toLowerCase();

  useEffect(() => { setCategory(params.get('category') ?? 'All'); }, [params]);
  useEffect(() => { setVisible(pageSize); }, [category, q, minimum, maximum, size, color, sort, pageSize]);

  const categories = useMemo(
    () => ['All', ...new Set(products.map((p) => p.category).filter(Boolean))],
    [products]
  );

  const filtered = useMemo(() => {
    const list = products.filter(
      (p) =>
        (category === 'All' || p.category === category) &&
        (!featuredOnly || p.is_featured) &&
        (!newOnly || p.is_new) &&
        (!minimum || Number(p.sale_price ?? p.price) >= Number(minimum)) &&
        (!maximum || Number(p.sale_price ?? p.price) <= Number(maximum)) &&
        ((size === 'All' && color === 'All') || p.product_variants?.some((v) => v.is_active && (size === 'All' || v.size === size) && (color === 'All' || v.color === color))) &&
        (!q || [p.name, p.category, p.description].some((v) => v?.toLowerCase().includes(q)))
    );
    if (sort === 'price-low') return [...list].sort((a, b) => Number(a.sale_price ?? a.price) - Number(b.sale_price ?? b.price));
    if (sort === 'price-high') return [...list].sort((a, b) => Number(b.sale_price ?? b.price) - Number(a.sale_price ?? a.price));
    return [...list].sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
  }, [products, category, q, sort, minimum, maximum, size, color, featuredOnly, newOnly]);

  const sizes = useMemo(() => ['All', ...new Set(products.flatMap((p) => p.product_variants?.filter((v) => v.is_active).map((v) => v.size) ?? []))], [products]);
  const colors = useMemo(() => ['All', ...new Set(products.flatMap((p) => p.product_variants?.filter((v) => v.is_active).map((v) => v.color) ?? []))], [products]);

  if (loading) {
    return <div className="flex justify-center py-24"><Loader2 className="h-8 w-8 animate-spin text-lime-500" /></div>;
  }
  if (error) {
    const expiredSession = /jwt expired/i.test(error);
    return (
      <div role="alert" className="mx-auto flex max-w-xl flex-col items-center gap-4 py-24 text-center">
        <p className="text-red-400">
          {expiredSession
            ? 'Your saved sign-in has expired. Retry to refresh your session and load products.'
            : `Couldn't load products: ${error}`}
        </p>
        <button
          type="button"
          onClick={refresh}
          className="inline-flex items-center gap-2 rounded-full border border-lime-500/40 px-4 py-2 text-sm text-lime-400 transition hover:border-lime-400 hover:bg-lime-500/10"
        >
          <RefreshCw className="h-4 w-4" />
          Retry
        </button>
      </div>
    );
  }

  return (
    <section>
      {title && (
        <h2 className="mb-8 font-display text-4xl font-bold tracking-tight text-soft sm:text-6xl">
          {title}
          {q && <span className="ml-3 align-middle text-base font-normal text-soft/50">“{q}”</span>}
        </h2>
      )}

      <div className="scrollbar-none -mx-4 mb-8 flex gap-2 overflow-x-auto px-4 sm:mx-0 sm:flex-wrap sm:px-0">
        {categories.map((c) => (
          <button
            key={c}
            onClick={() => setCategory(c)}
            className={`shrink-0 rounded-full border px-4 py-1.5 text-sm transition duration-300 ${
              category === c
                ? 'border-lime-500 bg-lime-500 font-semibold text-midnight shadow-lime'
                : 'border-white/10 text-soft/70 hover:border-lime-500/60 hover:text-lime-400'
            }`}
          >
            {c}
          </button>
        ))}
      </div>

      <div className="mb-7 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
        <label className="text-[10px] text-soft/50">From Rs.<input type="number" min="0" inputMode="decimal" value={minimum} onChange={(event) => setMinimum(event.target.value)} aria-label="Minimum price" className="mt-1 w-full rounded-lg border border-white/10 bg-black/30 px-3 py-2 text-xs text-white outline-none focus:border-lime-500" /></label>
        <label className="text-[10px] text-soft/50">To Rs.<input type="number" min="0" inputMode="decimal" value={maximum} onChange={(event) => setMaximum(event.target.value)} aria-label="Maximum price" className="mt-1 w-full rounded-lg border border-white/10 bg-black/30 px-3 py-2 text-xs text-white outline-none focus:border-lime-500" /></label>
        <label className="text-[10px] text-soft/50">Size<select value={size} onChange={(event) => setSize(event.target.value)} aria-label="Filter by size" className="mt-1 w-full rounded-lg border border-white/10 bg-[#111] px-3 py-2 text-xs text-white outline-none focus:border-lime-500">{sizes.map((option) => <option key={option}>{option}</option>)}</select></label>
        <label className="text-[10px] text-soft/50">Color<select value={color} onChange={(event) => setColor(event.target.value)} aria-label="Filter by color" className="mt-1 w-full rounded-lg border border-white/10 bg-[#111] px-3 py-2 text-xs text-white outline-none focus:border-lime-500">{colors.map((option) => <option key={option}>{option}</option>)}</select></label>
        <label className="text-[10px] text-soft/50 sm:col-span-2">Sort by<select value={sort} onChange={(event) => setSort(event.target.value)} aria-label="Sort products" className="mt-1 w-full rounded-lg border border-white/10 bg-[#111] px-3 py-2 text-xs text-white outline-none focus:border-lime-500"><option value="newest">Newest</option><option value="price-low">Price: low to high</option><option value="price-high">Price: high to low</option></select></label>
      </div>

      {filtered.length === 0 ? (
        <p className="py-24 text-center text-soft/50">No products found.</p>
      ) : (
        <div className="grid grid-cols-2 gap-3 sm:gap-5 md:grid-cols-3 lg:grid-cols-4">
          {filtered.slice(0, visible).map((p) => <ProductCard key={p.id} product={p} />)}
        </div>
      )}
      {filtered.length > visible && <button onClick={() => setVisible((count) => count + pageSize)} className="mx-auto mt-8 block rounded-full border border-lime-500/50 px-6 py-2.5 text-sm font-semibold text-lime-300 transition hover:bg-lime-500/10">Load more</button>}
    </section>
  );
}
