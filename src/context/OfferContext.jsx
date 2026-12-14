import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { supabase } from '../lib/supabase';

const OfferContext = createContext({ offer: null, discountPercent: 0, countdown: null });

function activeAt(offer, now) {
  return Boolean(offer?.is_active && new Date(offer.ends_at).getTime() > now);
}

export function OfferProvider({ children }) {
  const [offer, setOffer] = useState(null);
  const [now, setNow] = useState(Date.now());

  useEffect(() => {
    let alive = true;
    const load = async () => {
      const { data, error } = await supabase
        .from('offers')
        .select('id, title, subtitle, discount_percent, ends_at, is_active')
        .eq('is_active', true)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();
      if (alive && !error) setOffer(data);
    };

    load();
    const channel = supabase
      .channel('storefront-offers')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'offers' }, load)
      .subscribe();
    const ticker = window.setInterval(() => setNow(Date.now()), 1000);
    return () => {
      alive = false;
      window.clearInterval(ticker);
      supabase.removeChannel(channel);
    };
  }, []);

  const value = useMemo(() => {
    const live = activeAt(offer, now) ? offer : null;
    const totalSeconds = live ? Math.max(0, Math.floor((new Date(live.ends_at).getTime() - now) / 1000)) : 0;
    return {
      offer: live,
      discountPercent: live ? Number(live.discount_percent) : 0,
      countdown: live ? {
        days: Math.floor(totalSeconds / 86400),
        hours: Math.floor((totalSeconds % 86400) / 3600),
        minutes: Math.floor((totalSeconds % 3600) / 60),
        seconds: totalSeconds % 60,
      } : null,
    };
  }, [offer, now]);

  return <OfferContext.Provider value={value}>{children}</OfferContext.Provider>;
}

export function useOffer() {
  return useContext(OfferContext);
}
