import { useEffect, useState } from 'react';
import { Link, NavLink, useNavigate, useSearchParams } from 'react-router-dom';
import { Heart, LogOut, Menu, Receipt, Search, ShieldCheck, ShoppingBag, User, UserRound, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import { useWishlist } from '../context/WishlistContext';
import Logo from './Logo';
import { supabase } from '../lib/supabase';

const NAV_LINKS = [
  { to: '/', label: 'Home', end: true },
  { to: '/shop', label: 'Shop' },
  { to: '/collections', label: 'Collections' },
  { to: '/new-arrivals', label: 'New Arrivals' },
  { to: '/customize', label: 'Customization' },
];

function SearchBar({ onDone, className = '' }) {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [q, setQ] = useState(params.get('q') ?? '');
  const [suggestions, setSuggestions] = useState([]);
  const [suggestionsOpen, setSuggestionsOpen] = useState(false);

  useEffect(() => {
    const term = q.trim();
    if (term.length < 2 || !suggestionsOpen) { setSuggestions([]); return undefined; }
    const timer = window.setTimeout(async () => {
      const safeTerm = term.replace(/[\\%_]/g, '\\$&');
      const { data } = await supabase.from('products').select('id, name, category').eq('is_active', true).ilike('name', `%${safeTerm}%`).order('created_at', { ascending: false }).limit(5);
      setSuggestions(data || []);
    }, 180);
    return () => window.clearTimeout(timer);
  }, [q, suggestionsOpen]);

  const submit = (e) => {
    e.preventDefault();
    const term = q.trim();
    navigate(term ? `/shop?q=${encodeURIComponent(term)}` : '/shop');
    setSuggestionsOpen(false);
    onDone?.();
  };

  return (
    <form onSubmit={submit} role="search" className={className}>
      <div className="relative">
        <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-soft/40" />
        <input
          value={q}
          onChange={(e) => { setQ(e.target.value); setSuggestionsOpen(true); }}
          onFocus={() => setSuggestionsOpen(true)}
          onBlur={() => window.setTimeout(() => setSuggestionsOpen(false), 140)}
          type="search"
          placeholder="Search suits, shirts, shoes…"
          className="w-full rounded-full border border-white/10 bg-white/5 py-2 pl-10 pr-4 text-sm text-soft placeholder-soft/40 transition focus:border-lime-500/60 focus:bg-white/10 focus:outline-none"
        />
        {suggestionsOpen && suggestions.length > 0 && <ul role="listbox" className="absolute inset-x-0 top-full z-50 mt-2 overflow-hidden rounded-2xl border border-white/10 bg-[#111] p-1 shadow-2xl">{suggestions.map((product) => <li key={product.id}><button type="button" role="option" onMouseDown={(event) => event.preventDefault()} onClick={() => { navigate(`/product/${product.id}`); setSuggestionsOpen(false); onDone?.(); }} className="block w-full rounded-xl px-3 py-2 text-left transition hover:bg-white/5"><span className="block truncate text-sm text-white">{product.name}</span><span className="block truncate text-[10px] text-white/45">{product.category || 'D.A Store'}</span></button></li>)}</ul>}
      </div>
    </form>
  );
}

function NavItem({ to, label, end, onClick }) {
  return (
    <NavLink
      to={to}
      end={end}
      onClick={onClick}
      className={({ isActive }) =>
        `whitespace-nowrap rounded-full px-2 py-2 text-sm transition duration-300 lg:px-3 hover:bg-lime-500/10 hover:text-lime-400 ${
          isActive ? 'bg-white/10 text-lime-400' : 'text-soft/75'
        }`
      }
    >
      {label}
    </NavLink>
  );
}

export default function Navbar() {
  const navigate = useNavigate();
  const { user, profile, isStaff, isAdmin, signOut } = useAuth();
  const { count, openCart } = useCart();
  const { count: saved } = useWishlist();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const handleSignOut = async () => {
    try {
      await signOut();
    } catch (err) {
      console.error(err);
    }
    setMenuOpen(false);
    setDrawerOpen(false);
    navigate('/');
  };

  const roleLinks = (onClick) => (
    <>
      {isStaff && (
        <Link to="/pos" onClick={onClick} className="flex items-center gap-2 px-4 py-2 text-sm hover:bg-white/5">
          <Receipt className="h-4 w-4 text-lime-500" /> POS
        </Link>
      )}
      {isAdmin && (
        <Link to="/admin" onClick={onClick} className="flex items-center gap-2 px-4 py-2 text-sm hover:bg-white/5">
          <ShieldCheck className="h-4 w-4 text-lime-500" /> Admin
        </Link>
      )}
    </>
  );

  return (
    <header className="sticky top-0 z-40 flex justify-center px-3 py-2 sm:px-6">
      <div
        className={`pointer-events-auto flex h-14 w-full max-w-6xl items-center gap-3 rounded-full border px-3 pl-4 transition-all duration-500 ${
          scrolled
            ? 'border-white/10 bg-midnight/80 shadow-float backdrop-blur-xl'
            : 'border-white/5 bg-midnight/50 backdrop-blur-md'
        }`}
      >
        <button
          className="rounded-full p-2 transition hover:bg-white/5 md:hidden"
          onClick={() => setDrawerOpen(true)}
          aria-label="Open menu"
        >
          <Menu className="h-5 w-5" />
        </button>

        <Logo className="text-lg" />

        <nav className="ml-1 hidden items-center md:flex xl:ml-4 xl:gap-1" aria-label="Main">
          {NAV_LINKS.map((l) => (
            <NavItem key={l.to} {...l} />
          ))}
        </nav>

        <div className="ml-auto flex items-center gap-1">
          <SearchBar className="hidden w-36 lg:block xl:w-56" />

          <div className="relative">
            {user ? (
              <>
                <button
                  onClick={() => setMenuOpen((v) => !v)}
                  className="hidden items-center gap-2 rounded-full border border-white/10 px-3 py-1.5 text-sm transition hover:border-lime-500/60 md:flex"
                >
                  <User className="h-4 w-4 text-lime-500" />
                  <span className="max-w-[7rem] truncate">{profile?.full_name || user.email}</span>
                </button>
                {menuOpen && (
                  <>
                    <div className="fixed inset-0 z-40" onClick={() => setMenuOpen(false)} />
                    <div className="absolute right-0 z-50 mt-3 w-48 overflow-hidden rounded-2xl border border-white/10 bg-midnight/95 py-1 shadow-float backdrop-blur-xl">
                      <Link to="/account" onClick={() => setMenuOpen(false)} className="flex items-center gap-2 px-4 py-2 text-sm hover:bg-white/5"><UserRound className="h-4 w-4 text-lime-500" /> My account</Link>
                      {roleLinks(() => setMenuOpen(false))}
                      <button onClick={handleSignOut} className="flex w-full items-center gap-2 px-4 py-2 text-left text-sm hover:bg-white/5">
                        <LogOut className="h-4 w-4 text-lime-500" /> Sign out
                      </button>
                    </div>
                  </>
                )}
              </>
            ) : (
              <Link
                to="/login"
                className="hidden rounded-full bg-lime-500 px-4 py-1.5 text-sm font-semibold text-midnight shadow-lime transition hover:bg-lime-400 md:block"
              >
                Login
              </Link>
            )}
          </div>

          <Link to="/favorites" className="relative hidden rounded-full p-2 transition hover:bg-white/5 hover:text-lime-400 sm:block" aria-label={`Favorites, ${saved} saved`}>
            <Heart className="h-5 w-5" />
            {saved > 0 && (
              <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-lime-500 px-1 text-[10px] font-bold text-midnight">
                {saved}
              </span>
            )}
          </Link>

          <button onClick={openCart} className="relative rounded-full p-2 transition hover:bg-white/5" aria-label={`Cart, ${count} items`}>
            <ShoppingBag className="h-5 w-5" />
            {count > 0 && (
              <span className="absolute -right-0.5 -top-0.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-lime-500 px-1 text-xs font-bold text-midnight">
                {count}
              </span>
            )}
          </button>
        </div>
      </div>

      {drawerOpen && (
        <div className="pointer-events-auto fixed inset-0 z-50 md:hidden">
          <div className="absolute inset-0 bg-black/70 backdrop-blur-sm" onClick={() => setDrawerOpen(false)} />
          <nav className="absolute left-0 top-0 flex h-full w-72 flex-col gap-5 border-r border-white/10 bg-midnight p-5 shadow-float">
            <div className="flex items-center justify-between">
              <Logo className="text-xl" />
              <button onClick={() => setDrawerOpen(false)} aria-label="Close menu"><X className="h-6 w-6" /></button>
            </div>
            <SearchBar onDone={() => setDrawerOpen(false)} />
            <div className="flex flex-col gap-1">
              {NAV_LINKS.map((l) => (
                <NavItem key={l.to} {...l} onClick={() => setDrawerOpen(false)} />
              ))}
            </div>
            <div className="-mx-5 mt-auto flex flex-col border-t border-white/10 py-3">
              {roleLinks(() => setDrawerOpen(false))}
              <Link to="/favorites" onClick={() => setDrawerOpen(false)} className="flex items-center gap-2 px-5 py-2 text-sm hover:bg-white/5">
                <Heart className="h-4 w-4 text-lime-500" /> Favorites ({saved})
              </Link>
              {user ? (
                <><Link to="/account" onClick={() => setDrawerOpen(false)} className="flex items-center gap-2 px-5 py-2 text-sm hover:bg-white/5"><UserRound className="h-4 w-4 text-lime-500" /> My account</Link><button onClick={handleSignOut} className="flex items-center gap-2 px-5 py-2 text-left text-sm hover:bg-white/5"><LogOut className="h-4 w-4 text-lime-500" /> Sign out ({profile?.full_name || user.email})</button></>
              ) : (
                <Link to="/login" onClick={() => setDrawerOpen(false)} className="flex items-center gap-2 px-5 py-2 text-sm hover:bg-white/5">
                  <User className="h-4 w-4 text-lime-500" /> Login / Sign up
                </Link>
              )}
            </div>
          </nav>
        </div>
      )}
    </header>
  );
}
