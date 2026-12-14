const SUPPORT_NUMBER = '+92 309 6900447';

export default function SupportBar() {
  return (
    <div className="border-b border-white/5 bg-black px-4 py-1.5 text-[10px] text-white/65 sm:px-6 sm:text-[11px]">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-3">
        <span className="hidden uppercase tracking-[.18em] text-[#C9A227] sm:inline">Clothing &amp; Fashion · Dress Better • Live Stylish</span>
        <span className="sm:hidden uppercase tracking-[.13em] text-[#C9A227]">D.A Store · Pakistan</span>
        <a href="tel:+923096900447" className="shrink-0 transition hover:text-[#F3D77A]">Support {SUPPORT_NUMBER}</a>
      </div>
    </div>
  );
}
