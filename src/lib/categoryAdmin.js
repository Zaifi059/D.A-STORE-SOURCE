import { supabase } from './supabase';

export function slugifyCategoryName(value) {
  const base = String(value ?? '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return base || 'collection';
}

/** Ensures a row in public.categories exists for admin product saves (links category_id via DB trigger). */
export async function ensureCategoryByName(name) {
  const trimmed = String(name ?? '').trim();
  if (!trimmed) return null;

  const { data: rows, error: readError } = await supabase.from('categories').select('id, name');
  if (readError) throw readError;
  const existing = (rows ?? []).find((row) => row.name.toLowerCase() === trimmed.toLowerCase());
  if (existing) return existing;

  const baseSlug = slugifyCategoryName(trimmed);
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const slug = attempt === 0 ? baseSlug : `${baseSlug}-${attempt + 1}`;
    const { data, error } = await supabase
      .from('categories')
      .insert({ name: trimmed, slug, sort_order: 0, is_active: true })
      .select('id, name')
      .single();
    if (!error) return data;
    if (error.code !== '23505') throw error;
  }
  throw new Error('Could not create this collection name. Try a slightly different name.');
}