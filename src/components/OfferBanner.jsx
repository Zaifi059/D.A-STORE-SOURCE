import { useState } from 'react';
import { useOffer } from '../context/OfferContext';

const DISMISSED_OFFER_KEY = 'da-store-dismissed-offer';

function getDismissedOfferId() {
  try {
    return typeof window === 'undefined' ? '' : window.sessionStorage.getItem(DISMISSED_OFFER_KEY) || '';
  } catch {
    return '';
  }
}

function pakistanEndLabel(value) {
  return new Intl.DateTimeFormat('en-PK', {
    timeZone: 'Asia/Karachi', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', hour12: true,
  }).format(new Date(value));
}

export default function OfferBanner() {
  const { offer, countdown } = useOffer();
  const [dismissedOfferId, setDismissedOfferId] = useState(getDismissedOfferId);
  if (!offer || !countdown || dismissedOfferId === offer.id) return null;

  const dismissOffer = () => {
    setDismissedOfferId(offer.id);
    try {
      window.sessionStorage.setItem(DISMISSED_OFFER_KEY, offer.id);
    } catch {
      // Keep the close button working when session storage is unavailable.
    }
  };

  const units = [
    ['DAYS', countdown.days], ['HOURS', countdown.hours], ['MINUTES', countdown.minutes], ['SECONDS', countdown.seconds],
  ];

  return (
    <section aria-label="Limited-time deal" className="sticky top-[72px] z-30 mx-auto mt-2 w-[calc(100%-1.5rem)] max-w-6xl rounded-2xl border border-[#C9A227]/20 bg-[#090A08] px-5 pr-12 py-4 shadow-[0_12px_40px_rgba(0,0,0,.42)] sm:px-8 sm:pr-14 sm:py-5">
      <div className="pointer-events-none absolute inset-0 rounded-2xl bg-[radial-gradient(ellipse_at_28%_50%,rgba(201,162,39,.13),transparent_58%)]" />
      <button
        type="button"
        onClick={dismissOffer}
        aria-label="Close limited-time deal"
        className="absolute right-3 top-3 z-10 flex h-7 w-7 items-center justify-center rounded-full border border-white/15 text-lg leading-none text-white/65 transition hover:border-[#E6C75A]/60 hover:text-[#E6C75A] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F3D77A]"
      >
        <span aria-hidden="true">×</span>
      </button>
      <div className="relative grid gap-x-8 gap-y-3 sm:grid-cols-[1fr_auto] sm:items-center">
        <div>
          <p className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-[.2em] text-[#D9B947]"><span className="h-px w-7 bg-[#C9A227]" />Limited-time deal</p>
          <h2 className="mt-2 font-display text-2xl font-extrabold uppercase leading-none tracking-tight text-white sm:text-3xl">{offer.title}</h2>
          <p className="mt-2 text-[11px] font-bold uppercase tracking-wide text-white/75 sm:text-xs">{offer.subtitle}</p>
        </div>
        <div className="grid grid-cols-4 gap-3 sm:gap-5" aria-live="off" aria-label={`${countdown.days} days, ${countdown.hours} hours, ${countdown.minutes} minutes, ${countdown.seconds} seconds remaining`}>
          {units.map(([label, value]) => (
            <div key={label} className="min-w-0 text-center">
              <span className="block font-display text-[clamp(1.65rem,5vw,3rem)] font-extrabold italic tabular-nums leading-none text-[#E6C75A]">{String(value).padStart(2, '0')}</span>
              <span className="mt-1 block text-[8px] font-extrabold italic uppercase tracking-wide text-[#D6B443] sm:text-[9px]">{label}</span>
            </div>
          ))}
        </div>
        <p className="relative text-center text-[10px] text-white/65 sm:col-span-2 sm:-mt-1">Ends {pakistanEndLabel(offer.ends_at)} · Pakistan time</p>
      </div>
    </section>
  );
}
