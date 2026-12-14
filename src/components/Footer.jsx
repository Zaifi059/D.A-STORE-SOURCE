import { Link } from 'react-router-dom';
import { Linkedin, MessageCircle, Phone } from 'lucide-react';
import Logo from './Logo';

const LINKS = [
  { to: '/shop', label: 'Shop' },
  { to: '/collections', label: 'Collections' },
  { to: '/about', label: 'About' },
  { to: '/contact', label: 'Contact' },
  { to: '/install', label: 'Install app' },
];

export default function Footer() {
  return (
    <footer className="border-t border-white/5 bg-midnight/60 py-10 backdrop-blur">
      <div className="mx-auto flex max-w-7xl flex-col items-center gap-2 px-4 text-center">
        <Logo className="text-xl" />
        <nav aria-label="Footer" className="my-2 flex flex-wrap justify-center gap-x-6 gap-y-2 text-sm text-soft/60">
          {LINKS.map((l) => <Link key={l.to} to={l.to} className="transition hover:text-lime-400">{l.label}</Link>)}
        </nav>
        <p className="text-xs uppercase tracking-[0.3em] text-[#C9A227]">Clothing &amp; Fashion</p>
        <a href="tel:+923096900447" className="mt-2 inline-flex items-center gap-2 text-sm text-soft/70 transition hover:text-[#E6C75A]"><Phone size={14} /> +92 309 6900447</a>
        <div className="mt-5 flex flex-wrap items-center justify-center gap-4 border-t border-white/10 pt-5 text-xs text-[#D9B947]">
          <span>Crafted with <span aria-label="love">♥</span> by Huzaifa Ihsan</span>
          <a href="https://wa.me/923191744839" target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 transition hover:text-[#F3D77A]"><MessageCircle size={14} /> WhatsApp</a>
          <a href="https://www.linkedin.com/in/huzaifa-ihsan-780a73289" target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 transition hover:text-[#F3D77A]"><Linkedin size={14} /> LinkedIn</a>
        </div>
        <p className="text-xs text-soft/40">
          Dress Better • Live Stylish — © {new Date().getFullYear()} D.A Store. All rights reserved.
        </p>
      </div>
    </footer>
  );
}
