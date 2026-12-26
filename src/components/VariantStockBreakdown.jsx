import { useMemo, useState } from 'react';
import { ChevronUp } from 'lucide-react';
import {
  lineVariantLabel,
  sortedActiveVariants,
  stockTone,
  variantLabel,
  variantStockStats,
} from '../lib/variantStock';
import { hasVariants, sellableUnits } from '../lib/pricing';

const toneStyles = {
  pos: {
    out: 'border-red-500/35 bg-red-500/10 text-red-200',
    low: 'border-amber-500/35 bg-amber-500/10 text-amber-100',
    ok: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-100',
  },
  admin: {
    out: 'border-red-500/40 bg-red-500/10 text-red-300',
    low: 'border-amber-500/40 bg-amber-500/10 text-amber-200',
    ok: 'border-[#253244] bg-[#080D14] text-[#F5F7FA]',
  },
  shop: {
    out: 'border-red-500/40 bg-red-500/15 text-red-200',
    low: 'border-lime-500/40 bg-lime-500/10 text-lime-200',
    ok: 'border-white/10 bg-white/5 text-soft/80',
  },
};

function Chip({ label, stock, theme = 'admin', title }) {
  const tone = stockTone(stock);
  const styles = toneStyles[theme] ?? toneStyles.admin;
  return (
    <span
      title={title ?? `${label}: ${stock} in stock`}
      className={`inline-flex max-w-full items-center gap-1 rounded-md border px-1.5 py-0.5 tabular-nums ${styles[tone]}`}
    >
      <span className="truncate">{label}</span>
      <span className="shrink-0 font-semibold opacity-90">{stock}</span>
    </span>
  );
}

/**
 * Size/color stock breakdown for catalog, POS, and purchasing views.
 *
 * @param {'chips'|'grid'|'inline'} layout
 * @param {'pos'|'admin'|'shop'} theme
 */
export default function VariantStockBreakdown({
  product,
  layout = 'chips',
  theme = 'admin',
  maxVisible = 6,
  collapsible = false,
  className = '',
}) {
  const [open, setOpen] = useState(!collapsible);
  const variants = useMemo(() => (product ? sortedActiveVariants(product) : []), [product]);
  const stats = useMemo(() => (product ? variantStockStats(product) : null), [product]);

  if (!product || !hasVariants(product) || !variants.length) return null;

  const total = sellableUnits(product);
  const showAll = !collapsible || open;
  const chipList = showAll ? variants : variants.slice(0, maxVisible);
  const hidden = collapsible && !showAll ? Math.max(0, variants.length - maxVisible) : 0;

  if (layout === 'inline') {
    const text = variants
      .map((v) => `${variantLabel(v)}: ${Number(v.stock_count || 0)}`)
      .join(' · ');
    return <p className={`text-[10px] leading-relaxed text-[#91A0B5] ${className}`}>{text}</p>;
  }

  const header = stats && (
    <p className={`text-[10px] text-[#91A0B5] ${layout === 'grid' ? 'mb-1.5' : 'mb-1'}`}>
      <span className="font-medium text-[#F5F7FA]">{total}</span> units across{' '}
      <span className="font-medium text-[#F5F7FA]">{stats.inStock}</span> of {stats.total} sizes in stock
      {stats.out > 0 && <span className="text-red-300"> · {stats.out} out</span>}
      {stats.low > 0 && <span className="text-amber-200"> · {stats.low} low</span>}
    </p>
  );

  if (layout === 'grid') {
    return (
      <div className={className}>
        {header}
        <div className="overflow-hidden rounded-lg border border-[#253244]">
          <table className="w-full text-left text-[10px]">
            <thead className="bg-[#151F2B] text-[#91A0B5]">
              <tr>
                <th className="px-2 py-1 font-medium">Size / color</th>
                <th className="px-2 py-1 text-right font-medium">Stock</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#253244]">
              {variants.map((v) => {
                const stock = Number(v.stock_count || 0);
                const tone = stockTone(stock);
                return (
                  <tr key={v.id} className={tone === 'out' ? 'opacity-70' : ''}>
                    <td className="px-2 py-1">{variantLabel(v)}</td>
                    <td className={`px-2 py-1 text-right font-semibold tabular-nums ${
                      tone === 'out' ? 'text-red-300' : tone === 'low' ? 'text-amber-200' : ''
                    }`}
                    >
                      {stock}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  return (
    <div className={className}>
      {header}
      <div className="flex flex-wrap gap-1">
        {chipList.map((v) => (
          <Chip key={v.id} label={variantLabel(v)} stock={Number(v.stock_count || 0)} theme={theme} />
        ))}
        {hidden > 0 && (
          <button
            type="button"
            onClick={(e) => { e.stopPropagation(); setOpen(true); }}
            className="rounded-md border border-[#253244] px-1.5 py-0.5 text-[9px] text-[#91A0B5] hover:border-[#FF7818] hover:text-[#FF9A45]"
          >
            +{hidden} more
          </button>
        )}
        {collapsible && open && variants.length > maxVisible && (
          <button
            type="button"
            onClick={(e) => { e.stopPropagation(); setOpen(false); }}
            className="inline-flex items-center gap-0.5 rounded-md border border-[#253244] px-1.5 py-0.5 text-[9px] text-[#91A0B5]"
          >
            <ChevronUp size={10} /> Less
          </button>
        )}
      </div>
    </div>
  );
}

/** PO line: product name + optional variant subtitle. */
export function PurchaseLineProduct({ line }) {
  const product = line?.products;
  const variantText = lineVariantLabel(line);
  return (
    <div>
      <p className="text-sm font-medium">{product?.name || 'Product'}</p>
      <p className="text-xs text-[#91A0B5]">
        {variantText ? <span className="text-[#FF9A45]">{variantText}</span> : 'Standard (no size split)'}
        {product?.sku ? <span className="ml-1">· SKU {product.sku}</span> : null}
      </p>
    </div>
  );
}