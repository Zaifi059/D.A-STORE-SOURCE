import { describe, expect, it } from 'vitest';
import { normalizeProductImageUrl, productImagePathFromUrl, productPublicImageUrl } from './storage';

describe('normalizeProductImageUrl', () => {
  it('rewrites docker /api/storage public URLs to /storage', () => {
    const bad =
      'https://dastore.online/api/storage/v1/object/public/product-images/abc/1.webp';
    expect(normalizeProductImageUrl(bad)).toContain('/storage/v1/object/public/product-images/abc/1.webp');
    expect(normalizeProductImageUrl(bad)).not.toContain('/api/storage');
  });

  it('extracts object path after normalization', () => {
    const url =
      'https://example.com/api/storage/v1/object/public/product-images/pid/file.webp';
    expect(productImagePathFromUrl(url)).toBe('pid/file.webp');
  });
});

describe('productPublicImageUrl', () => {
  it('builds site-relative public path', () => {
    expect(productPublicImageUrl('pid/x.jpg')).toMatch(/\/storage\/v1\/object\/public\/product-images\/pid\/x\.jpg$/);
  });
});