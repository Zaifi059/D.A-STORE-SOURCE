import { Link, useNavigate } from 'react-router-dom';
import { Minus, Plus, Trash2 } from 'lucide-react';
import { useCart } from '../context/CartContext';
import { formatPKR } from '../lib/format';
import ProductImage from '../components/ProductImage';

export default function CartPage() {
  const { items, subtotal, syncError, setQuantity, removeItem } = useCart();
  const navigate = useNavigate();
  return <section className="mx-auto max-w-5xl">
    <p className="text-[10px] font-bold uppercase tracking-[.25em] text-[#C9A227]">Your selection</p><h1 className="mt-2 font-display text-4xl font-bold sm:text-5xl">Shopping cart</h1>
    {syncError && <p role="alert" className="mt-5 rounded-xl border border-amber-400/20 bg-amber-400/5 p-3 text-xs text-amber-200">This cart is saved on this device, but could not sync to your account: {syncError}</p>}
    {!items.length ? <div className="py-20 text-center"><p className="text-white/55">Your cart is empty.</p><Link to="/shop" className="mt-5 inline-flex rounded-full bg-gradient-to-r from-[#F3D77A] via-[#C9A227] to-[#8A6A12] px-6 py-3 font-semibold text-black">Browse the collection</Link></div> : <div className="mt-8 grid gap-8 lg:grid-cols-[minmax(0,1fr)_320px]">
      <ul className="space-y-3">{items.map((item) => <li key={item.id} className="flex gap-4 rounded-2xl border border-white/10 bg-[#141414]/80 p-3 sm:p-4">
        <Link to={`/product/${item.product_id}`} className="h-28 w-24 shrink-0 overflow-hidden rounded-xl bg-black"><ProductImage src={item.image_url} alt={item.name} width="96" height="112" className="h-full w-full object-cover" /></Link>
        <div className="flex min-w-0 flex-1 flex-col"><Link to={`/product/${item.product_id}`} className="truncate font-semibold hover:text-[#E6C75A]">{item.name}</Link>{item.size && <p className="mt-1 text-xs text-white/50">Size {item.size} · {item.color}</p>}<div className="mt-1 flex items-baseline gap-2"><span className="text-sm font-semibold text-[#E6C75A]">{formatPKR(item.price)}</span>{item.discount_percent > 0 && <del className="text-xs text-white/40">{formatPKR(item.base_price)}</del>}</div>
          <div className="mt-auto flex items-center justify-between pt-3"><div className="inline-flex items-center gap-3 rounded-full border border-white/10 px-2 py-1"><button type="button" onClick={() => setQuantity(item.id, item.quantity - 1)} aria-label={`Decrease ${item.name}`}><Minus size={14} /></button><span className="w-4 text-center text-xs tabular-nums">{item.quantity}</span><button type="button" onClick={() => setQuantity(item.id, item.quantity + 1)} disabled={item.quantity >= item.stock_count} aria-label={`Increase ${item.name}`} className="disabled:opacity-30"><Plus size={14} /></button></div><button type="button" onClick={() => removeItem(item.id)} className="inline-flex items-center gap-1 text-xs text-white/45 hover:text-red-300"><Trash2 size={14} /> Remove</button></div>
        </div>
      </li>)}</ul>
      <aside className="h-fit space-y-4 rounded-2xl border border-white/10 bg-[#141414] p-5 lg:sticky lg:top-24"><h2 className="font-display text-2xl font-semibold">Summary</h2><div className="flex justify-between border-t border-white/10 pt-4 text-sm"><span className="text-white/55">Subtotal</span><span>{formatPKR(subtotal)}</span></div><p className="text-xs text-white/45">Delivery details are collected at checkout. Final price is confirmed when the order is placed.</p><button onClick={() => navigate('/checkout')} className="w-full rounded-full bg-gradient-to-r from-[#F3D77A] via-[#C9A227] to-[#8A6A12] py-3 font-bold text-black">Continue to checkout</button><Link to="/shop" className="block text-center text-sm text-white/55 hover:text-[#E6C75A]">Continue shopping</Link></aside>
    </div>}
  </section>;
}
