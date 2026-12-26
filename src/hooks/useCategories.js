import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';

export function useCategories() {
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let alive = true;
    const load = async () => {
      const { data, error: queryError } = await supabase.from('categories').select('id, name, slug, image_url, sort_order').eq('is_active', true).order('sort_order');
      if (!alive) return;
      if (queryError) setError(queryError.message);
      else { setCategories(data || []); setError(''); }
      setLoading(false);
    };
    load();
    const channel = supabase.channel('storefront-categories').on('postgres_changes', { event: '*', schema: 'public', table: 'categories' }, load).subscribe();
    return () => { alive = false; supabase.removeChannel(channel); };
  }, []);

  return { categories, loading, error };
}
