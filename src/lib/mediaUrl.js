import { normalizeProductImageUrl } from './storage';

/** Resolve storefront hero/category image paths: absolute http(s) or site-relative paths. */
export function resolveMediaUrl(url) {
  if (!url) return '';
  const trimmed = String(url).trim();
  if (trimmed.includes('/object/public/product-images') || trimmed.includes('/api/storage/')) {
    return normalizeProductImageUrl(trimmed);
  }
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  if (trimmed.startsWith('/')) return trimmed;
  return `/${trimmed.replace(/^\/+/, '')}`;
}