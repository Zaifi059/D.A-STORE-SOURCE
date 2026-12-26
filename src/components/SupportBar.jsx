import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';

const SUPPORT_NUMBER = '+92 309 6900447';
const DEFAULT_MESSAGES = ['CLOTHING & FASHION', 'DRESS BETTER • LIVE STYLISH'];

export default function SupportBar() {
  const [promotions, setPromotions] = useState([]);

  useEffect(() => {
    let alive = true;
    const load = async () => {
      const { data, error } = await supabase
        .from('promo_ticker_items')
        .select('id, message, sort_order')
        .eq('is_active', true)
        .order('sort_order')
        .order('created_at');
      if (alive) setPromotions(error ? [] : (data || []).filter((item) => item.message?.trim()));
    };

    load();
    const channel = supabase
      .channel('storefront-promo-ticker')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'promo_ticker_items' }, load)
      .subscribe();
    return () => {
      alive = false;
      supabase.removeChannel(channel);
    };
  }, []);

  const messages = [...promotions.map((item) => item.message.trim()), ...DEFAULT_MESSAGES];
  const duration = `${Math.max(24, messages.reduce((total, message) => total + message.length, 0) * 0.4)}s`;

  return (
    <div className="border-b border-white/10 bg-black px-3 py-2 sm:px-6">
      <div className="mx-auto flex max-w-7xl items-center gap-4">
        <div role="region" aria-label="Store announcements" aria-live="off" className="promo-marquee-viewport min-w-0 flex-1 overflow-hidden">
          <div className="promo-marquee-track flex w-max items-center hover:[animation-play-state:paused]" style={{ '--promo-marquee-duration': duration }}>
            {[0, 1].map((copy) => (
              <div key={copy} aria-hidden={copy === 1} className="flex shrink-0 items-center gap-8 pr-8">
                {messages.map((message, index) => (
                  <span key={`${copy}-${index}`} className="flex items-center gap-5 whitespace-nowrap font-display text-xs font-bold tracking-[.13em] text-[#F3D77A] sm:text-sm sm:tracking-[.16em]">
                    {message}
                    <span aria-hidden="true" className="text-[#C9A227]">✦</span>
                  </span>
                ))}
              </div>
            ))}
          </div>
        </div>
        <a href="tel:+923096900447" className="shrink-0 text-[11px] font-semibold text-white/85 transition hover:text-[#F3D77A] sm:text-xs">
          Support {SUPPORT_NUMBER}
        </a>
      </div>
    </div>
  );
}
