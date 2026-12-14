import { Link } from 'react-router-dom';

export default function NotFoundPage() {
  return <main className="mx-auto flex min-h-[55vh] max-w-xl flex-col items-center justify-center text-center"><p className="font-display text-7xl font-bold text-[#C9A227]">404</p><h1 className="mt-3 font-display text-3xl font-semibold">This page has gone out of style.</h1><p className="mt-3 text-sm text-white/55">The link may have changed or the page may no longer be here.</p><Link to="/" className="mt-7 rounded-full bg-gradient-to-r from-[#F3D77A] via-[#C9A227] to-[#8A6A12] px-6 py-3 text-sm font-bold text-black">Back to D.A Store</Link></main>;
}
