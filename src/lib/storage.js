import { supabase } from './supabase';

export const BUCKETS = {
  PRODUCTS: 'product-images', // public, admin write
};

const MAX_SOURCE_BYTES = 20 * 1024 * 1024;
const MAX_COMPRESSED_BYTES = 300 * 1024;

const PUBLIC_OBJECT_PREFIX = '/storage/v1/object/public/';

/** Docker nginx serves uploads at /storage/...; uploads use /api/storage/... */
export function normalizeProductImageUrl(url) {
  if (!url) return '';
  const trimmed = String(url).trim();
  if (trimmed.startsWith('blob:') || trimmed.startsWith('data:')) return trimmed;
  try {
    const base = typeof window !== 'undefined' ? window.location.origin : 'https://localhost';
    const parsed = new URL(trimmed, base);
    parsed.pathname = parsed.pathname.replace(
      /^\/api\/storage\/v1\/object\/public\//,
      `${PUBLIC_OBJECT_PREFIX}`,
    );
    if (typeof window !== 'undefined') {
      parsed.protocol = window.location.protocol;
      parsed.host = window.location.host;
    }
    return parsed.toString();
  } catch {
    return trimmed.replace('/api/storage/v1/object/public/', `${PUBLIC_OBJECT_PREFIX}`);
  }
}

export function productPublicImageUrl(objectPath) {
  if (!objectPath) return '';
  const path = String(objectPath).replace(/^\/+/, '');
  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  return `${origin}${PUBLIC_OBJECT_PREFIX}${BUCKETS.PRODUCTS}/${path}`;
}

export function productImagePathFromUrl(url) {
  if (!url) return null;
  const normalized = normalizeProductImageUrl(url);
  const markers = [
    '/object/public/products/',
    '/object/public/product-images/',
    `${PUBLIC_OBJECT_PREFIX}products/`,
    `${PUBLIC_OBJECT_PREFIX}product-images/`,
  ];
  const marker = markers.find((item) => normalized.includes(item));
  if (!marker) return null;
  const markerIndex = normalized.indexOf(marker);
  return decodeURIComponent(normalized.slice(markerIndex + marker.length).split('?')[0]) || null;
}

function validateImage(file) {
  if (!(file instanceof Blob) || !file.type?.startsWith('image/')) {
    throw new Error('Choose an image file.');
  }
  if (file.size > MAX_SOURCE_BYTES) {
    throw new Error('Images must be 20 MB or smaller before compression.');
  }
}

function canvasBlob(canvas, type, quality) {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (!blob) reject(new Error('This image could not be compressed. Try another image.'));
      else resolve(blob);
    }, type, quality);
  });
}

async function compressProductImage(file) {
  validateImage(file);
  const bitmap = await createImageBitmap(file).catch(() => {
    throw new Error('This image could not be opened. Choose a JPG, PNG, or WebP image.');
  });

  try {
    for (const maxWidth of [1000, 900, 800, 700, 600, 500]) {
      const scale = Math.min(1, maxWidth / bitmap.width);
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(bitmap.width * scale));
      canvas.height = Math.max(1, Math.round(bitmap.height * scale));
      const context = canvas.getContext('2d', { alpha: false });
      if (!context) throw new Error('Image compression is unavailable in this browser.');

      for (const type of ['image/webp', 'image/jpeg']) {
        context.fillStyle = '#ffffff';
        context.fillRect(0, 0, canvas.width, canvas.height);
        context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
        for (const quality of [0.84, 0.76, 0.68, 0.6, 0.52, 0.44]) {
          const blob = await canvasBlob(canvas, type, quality);
          if (blob.size <= MAX_COMPRESSED_BYTES && ['image/webp', 'image/jpeg'].includes(blob.type)) {
            const ext = blob.type === 'image/webp' ? 'webp' : 'jpg';
            return new File([blob], `product.${ext}`, { type: blob.type, lastModified: Date.now() });
          }
        }
      }
    }
  } finally {
    bitmap.close?.();
  }

  throw new Error('This image is too detailed to compress below 300 KB. Choose a smaller image.');
}

/** Admin only (enforced by Storage RLS). Compresses to <=300 KB and ~1000 px wide. */
export async function uploadProductImage(file, productId = 'unassigned', position = 0) {
  const compressed = await compressProductImage(file);
  const ext = compressed.type === 'image/webp' ? 'webp' : 'jpg';
  const timestamp = Date.now();
  const path = `${productId}/${timestamp}-${position + 1}-${crypto.randomUUID()}.${ext}`;

  const { error } = await supabase.storage.from(BUCKETS.PRODUCTS).upload(path, compressed, {
    cacheControl: '31536000',
    contentType: compressed.type,
    upsert: false,
  });
  if (error) throw error;

  return {
    path,
    publicUrl: productPublicImageUrl(path),
    size: compressed.size,
    contentType: compressed.type,
  };
}

export async function deleteProductImage(path) {
  if (!path) return;
  const { error } = await supabase.storage.from(BUCKETS.PRODUCTS).remove([path]);
  if (error) throw error;
}

export async function deleteProductImages(paths = []) {
  const uniquePaths = [...new Set(paths.filter(Boolean))];
  if (!uniquePaths.length) return;
  const results = await Promise.all(['product-images', 'products'].map((bucket) => supabase.storage.from(bucket).remove(uniquePaths)));
  const failed = results.find((result) => result.error);
  if (failed?.error) throw failed.error;
}
