import { LOW_STOCK_THRESHOLD } from '../components/StockBadge';
import { activeVariants, hasVariants } from './pricing';

/** Human label for a size/color variant row. */
export function variantLabel(variant) {
  if (!variant) return '';
  const parts = [variant.size, variant.color].filter(Boolean);
  return parts.length ? parts.join(' / ') : variant.sku || 'Variant';
}

/** Stock health for badges and tables. */
export function stockTone(stock) {
  const n = Number(stock) || 0;
  if (n <= 0) return 'out';
  if (n <= LOW_STOCK_THRESHOLD) return 'low';
  return 'ok';
}

export function sortedActiveVariants(product) {
  return [...activeVariants(product)].sort((a, b) => {
    const bySize = String(a.size ?? '').localeCompare(String(b.size ?? ''), undefined, { numeric: true });
    if (bySize !== 0) return bySize;
    return String(a.color ?? '').localeCompare(String(b.color ?? ''));
  });
}

export function variantStockStats(product) {
  const variants = sortedActiveVariants(product);
  if (!variants.length) return null;
  const out = variants.filter((v) => Number(v.stock_count || 0) <= 0).length;
  const low = variants.filter((v) => {
    const n = Number(v.stock_count || 0);
    return n > 0 && n <= LOW_STOCK_THRESHOLD;
  }).length;
  const inStock = variants.length - out;
  return { total: variants.length, inStock, out, low };
}

/** PO / order line subtitle when variant is linked. */
export function lineVariantLabel(line) {
  return variantLabel(line?.product_variants);
}

export function productHasVariantGrid(product) {
  return hasVariants(product);
}