import { supabase } from './supabase';

export const BUCKETS = {
  PRODUCTS: 'products',      // public
};

const MIME_TO_EXT = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };
const MAX_PRODUCT_BYTES = 5 * 1024 * 1024;

function validateImage(file, maxBytes) {
  if (!(file instanceof Blob)) throw new Error('A valid image file is required.');
  if (!MIME_TO_EXT[file.type]) throw new Error('Only JPG, PNG, or WebP images are allowed.');
  if (file.size > maxBytes) {
    throw new Error(`Image must be under ${Math.round(maxBytes / 1024 / 1024)} MB.`);
  }
}

/** Admin only (enforced by Storage RLS). Returns { path, publicUrl }. */
export async function uploadProductImage(file, productId = 'unassigned') {
  validateImage(file, MAX_PRODUCT_BYTES);
  const path = `${productId}/${crypto.randomUUID()}.${MIME_TO_EXT[file.type]}`;

  const { error } = await supabase.storage.from(BUCKETS.PRODUCTS).upload(path, file, {
    cacheControl: '31536000',
    contentType: file.type,
    upsert: false,
  });
  if (error) throw error;

  const { data } = supabase.storage.from(BUCKETS.PRODUCTS).getPublicUrl(path);
  return { path, publicUrl: data.publicUrl };
}

export async function deleteProductImage(path) {
  const { error } = await supabase.storage.from(BUCKETS.PRODUCTS).remove([path]);
  if (error) throw error;
}
