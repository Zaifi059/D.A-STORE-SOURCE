import { Link } from 'react-router-dom';

/** Clean text wordmark with the gold sweep from the supplied D.A Store artwork. */
export default function Logo({ className = 'text-2xl' }) {
  return (
    <Link to="/" className={`inline-flex items-center font-display font-bold tracking-[.045em] ${className}`} aria-label="D.A Store home">
      <span className="relative mr-1 inline-block pb-1 text-[#C9A227]">
        D.A
        <svg aria-hidden="true" viewBox="0 0 38 5" className="absolute -bottom-0.5 left-[12%] h-[5px] w-[76%] overflow-visible">
          <path d="M1 4C12 1 24 1 37 2" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
        </svg>
      </span>
      <span className="text-white">STORE</span>
    </Link>
  );
}
