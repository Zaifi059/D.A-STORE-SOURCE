/**
 * Pricing and stock rules for products and their size/color variants.
 * These mirror the database logic in process_order so the cart shows the same totals the server charges.
 */

export const activeVariants = (product) => (product?.product_variants ?? []).filter((v) => v.is_active);

/** True when the catalog row has variant SKUs (active or not). */
export const hasVariantRows = (product) => (product?.product_variants ?? []).length > 0;

export const hasVariants = (product) => activeVariants(product).length > 0;

/** Price the customer pays per unit. Order: variant override, then sale price, then list price. */
export function unitPriceFor(product, variant = null) {
  return Number(variant?.price_override ?? product.sale_price ?? product.price);
}

/** Price before any sale or override. */
export function regularPriceFor(product, variant = null) {
  return Number(variant?.price_override ?? product.price);
}

export const isOnSale = (product, variant = null) =>
  unitPriceFor(product, variant) < regularPriceFor(product, variant);

/** Campaign price is applied to the current product or variant price. */
export function campaignPricing(product, variant = null, discountPercent = 0) {
  const price = unitPriceFor(product, variant);
  const percent = Math.max(0, Math.min(100, Number(discountPercent) || 0));
  const discounted = percent > 0 ? Math.round(price * (100 - percent)) / 100 : price;
  return {
    price: discounted,
    compareAt: discounted < price ? price : (isOnSale(product, variant) ? regularPriceFor(product, variant) : null),
    discountPercent: discounted < price ? percent : 0,
    isDiscounted: discounted < price || isOnSale(product, variant),
  };
}

/** Sellable units for display and reports (inactive variant stock never counts). */
export function sellableUnits(product) {
  if (hasVariantRows(product)) {
    return activeVariants(product).reduce((sum, v) => sum + Number(v.stock_count || 0), 0);
  }
  return Number(product?.stock_count || 0);
}

/**
 * Units available to sell right now.
 * Variant products: only the selected variant's stock_count (each size/color is independent).
 * Plain products: product-level stock_count.
 */
export function stockFor(product, variant = null) {
  if (hasVariants(product)) return Number(variant?.stock_count ?? 0);
  if (hasVariantRows(product)) return 0;
  return Number(product?.stock_count ?? 0);
}

/** Distinct sizes and colors offered by a product's active variants, in the order they were created. */
export function variantOptions(product) {
  const list = activeVariants(product);
  return {
    sizes: [...new Set(list.map((v) => v.size))],
    colors: [...new Set(list.map((v) => v.color))],
  };
}

export const findVariant = (product, size, color) =>
  activeVariants(product).find((v) => v.size === size && v.color === color) ?? null;

/** Best starting selection: the first size/color combination that is in stock, else the first one. */
export function defaultVariant(product) {
  const list = activeVariants(product);
  return list.find((v) => v.stock_count > 0) ?? list[0] ?? null;
}
