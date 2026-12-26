import { AlertTriangle } from 'lucide-react';
import { LOW_STOCK_THRESHOLD } from '../StockBadge';
import { hasVariants, sellableUnits } from '../../lib/pricing';
import { sortedActiveVariants, stockTone, variantLabel } from '../../lib/variantStock';

export default function LowStockBanner({ products, onView }) {
  const low = products.filter((product) => product.is_active && sellableUnits(product) <= LOW_STOCK_THRESHOLD);
  if (low.length === 0) return null;

  const out = low.filter((product) => sellableUnits(product) === 0).length;
  const shown = low.slice(0, 4);

  function productHint(product) {
    if (!hasVariants(product)) return `${product.name} (${sellableUnits(product)})`;
    const tight = sortedActiveVariants(product).filter((v) => stockTone(v.stock_count) !== 'ok');
    const bits = tight.slice(0, 3).map((v) => `${variantLabel(v)} ${v.stock_count}`);
    const suffix = tight.length > 3 ? ` +${tight.length - 3}` : '';
    return `${product.name}: ${bits.join(', ')}${suffix}`;
  }

  return (
    <div className="flex flex-wrap items-center gap-3 rounded-xl border border-amber-500/30 bg-amber-500/5 p-4">
      <AlertTriangle className="h-6 w-6 shrink-0 text-amber-300" />
      <div className="min-w-0 flex-1 text-sm">
        <p className="font-semibold text-amber-200">
          {low.length} product{low.length > 1 ? 's' : ''} low on stock{out > 0 && ` (${out} out of stock)`}
        </p>
        <p className="truncate text-[#F5F7FA]">
          {shown.map((product) => productHint(product)).join(' · ')}
          {low.length > shown.length && ` · +${low.length - shown.length} more`}
        </p>
      </div>
      <button onClick={onView} className="rounded-lg bg-[#FF7818] px-4 py-1.5 text-sm font-semibold text-white transition hover:bg-[#FF9A45]">
        View
      </button>
    </div>
  );
}
