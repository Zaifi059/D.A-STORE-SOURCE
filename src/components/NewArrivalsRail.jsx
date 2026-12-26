import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, LayoutGroup, motion, useReducedMotion } from 'framer-motion';
import { ArrowUpRight, ChevronLeft, ChevronRight, X } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useOffer } from '../context/OfferContext';
import { campaignPricing } from '../lib/pricing';
import { formatPKR } from '../lib/format';
import ProductImage from './ProductImage';
import StockBadge from './StockBadge';
import './NewArrivalsRail.css';

const EASE = [0.2, 0.8, 0.2, 1];
const countLabel = (value) => String(value).padStart(2, '0');

function Price({ product, discountPercent }) {
  const pricing = campaignPricing(product, null, discountPercent);
  return <span className="arrivals-rail-price"><span>{formatPKR(pricing.price)}</span>{pricing.compareAt != null && <s>{formatPKR(pricing.compareAt)}</s>}</span>;
}

function RailPhoto({ product, className = '', children }) {
  return <div className={`arrivals-rail-photo ${className}`}><ProductImage src={product.image_url} alt="" className="arrivals-rail-image" loading="eager" />{children}</div>;
}

function Rail({ products }) {
  const offer = useOffer();
  const discountPercent = offer.discountPercent;
  const reducedMotion = useReducedMotion();
  const [hovered, setHovered] = useState(null);
  const viewport = useRef(null);
  const [selected, setSelected] = useState(null);
  const [direction, setDirection] = useState(0);
  const [isStepping, setIsStepping] = useState(false);
  const buttons = useRef(new Map());
  const detailClose = useRef(null);
  const swipeStart = useRef(null);
  const selectedIndex = products.findIndex((product) => product.id === selected);
  const activeIndex = products.length === 1 ? 0 : selectedIndex >= 0 ? selectedIndex : products.findIndex((product) => product.id === hovered);
  const current = products[selectedIndex];
  const transition = { duration: reducedMotion ? 0 : 0.7, ease: EASE };
  const count = products.length;
  const selectedId = current?.id;
  const [overflow, setOverflow] = useState(false);
  useEffect(() => {
    const rail = viewport.current;
    function measure() {
      setOverflow(rail.scrollWidth > rail.clientWidth + 1);
    }
    measure();
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure);
    observer?.observe(rail);
    return () => observer?.disconnect();
  }, [count]);

  useEffect(() => {
    if (selected && !products.some((product) => product.id === selected)) setSelected(null);
    if (hovered && !products.some((product) => product.id === hovered)) setHovered(null);
  }, [products, selected, hovered]);

  useEffect(() => {
    if (!selectedId) return;
    const rail = viewport.current;
    const item = buttons.current.get(selectedId);
    rail.scrollLeft = item.offsetLeft - rail.clientWidth / 2;
  }, [selectedId]);

  function browse(delta) {
    const rail = viewport.current;
    const middle = rail.scrollLeft + rail.clientWidth / 2;
    const nearest = products.reduce((best, item, index) =>
      Math.abs(buttons.current.get(item.id).offsetLeft - middle) <
      Math.abs(buttons.current.get(products[best].id).offsetLeft - middle) ? index : best, 0);
    const base = activeIndex < 0 ? nearest : activeIndex;
    const item = products[(base + delta + count) % count];
    setHovered(item.id);
    const slot = buttons.current.get(item.id);
    const spacing = parseFloat(getComputedStyle(rail).getPropertyValue('--rail-slot'));
    const center = rail.scrollWidth / 2 + (products.indexOf(item) - (count - 1) / 2) * spacing;
    rail.scrollTo?.({ left: center - rail.clientWidth / 2, behavior: reducedMotion ? 'instant' : 'smooth' });
    slot.focus({ preventScroll: true });
  }

  const detailOpen = Boolean(current);
  useEffect(() => {
    if (detailOpen) detailClose.current?.focus({ preventScroll: true });
  }, [detailOpen]);

  function open(product) {
    setDirection(0);
    setIsStepping(false);
    setHovered(product.id);
    setSelected(product.id);
  }

  function close() {
    const returning = selected;
    setDirection(0);
    setIsStepping(false);
    setSelected(null);
    setHovered(returning);
    requestAnimationFrame(() => buttons.current.get(returning)?.focus({ preventScroll: true }));
  }

  function step(delta) {
    if (selectedIndex < 0 || count < 2) return;
    const next = products[(selectedIndex + delta + count) % count];
    setDirection(delta);
    setIsStepping(true);
    setHovered(next.id);
    setSelected(next.id);
  }

  function handleKeys(event) {
    if (current) {
      if (event.key === 'Escape') { event.preventDefault(); close(); }
      if (event.key === 'ArrowRight') { event.preventDefault(); step(1); }
      if (event.key === 'ArrowLeft') { event.preventDefault(); step(-1); }
      return;
    }
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    const nextIndex = activeIndex < 0 ? (event.key === 'ArrowRight' ? 0 : count - 1) : Math.max(0, Math.min(count - 1, activeIndex + (event.key === 'ArrowRight' ? 1 : -1)));
    const product = products[nextIndex];
    setHovered(product.id);
    buttons.current.get(product.id)?.focus();
  }

  return <section id="new-arrivals" className="arrivals-rail" aria-labelledby="arrivals-rail-title" onKeyDown={handleKeys}>
    <div className="arrivals-rail-header">
      <h2 id="arrivals-rail-title" className="font-display">New Arrivals</h2>
      <Link to="/new-arrivals" className="arrivals-rail-shop">View all <ArrowUpRight size={15} /></Link>
    </div>
    <LayoutGroup id="da-arrivals-rail">
      <div className="arrivals-rail-stage">
        <div ref={viewport} className={`arrivals-rail-viewport ${current ? 'arrivals-rail-dimmed' : ''}`} aria-hidden={current ? true : undefined}>
          <div className="arrivals-rail-track" style={{ '--rail-count': count }} onPointerLeave={(event) => { if (!current && event.pointerType !== "touch") setHovered(null); }}>
            <div className="arrivals-rail-bar" aria-hidden="true" />
            {products.map((product, index) => {
              const faced = index === activeIndex;
              const shift = activeIndex < 0 || faced ? 0 : Math.sign(index - activeIndex);
              return <button key={product.id} ref={(element) => { if (element) buttons.current.set(product.id, element); else buttons.current.delete(product.id); }} type="button"
                className={`arrivals-rail-slot ${faced ? 'arrivals-rail-faced' : ''}`}
                style={{ '--rail-offset': index - (count - 1) / 2, '--rail-shift': shift }}
                tabIndex={current ? -1 : 0}
                aria-label={`View ${product.name}, ${formatPKR(campaignPricing(product, null, discountPercent).price)}`}
                onPointerEnter={(event) => { if (!current && event.pointerType !== 'touch') setHovered(product.id); }}
                onFocus={() => !current && setHovered(product.id)} onBlur={(event) => { if (!event.currentTarget.parentElement?.contains(event.relatedTarget)) setHovered(null); }}
                onClick={() => !current && open(product)}>
                <span className="arrivals-rail-hanger" aria-hidden="true" />
                <div className="arrivals-rail-swing">
                  {current?.id !== product.id && <motion.div layoutId={`arrival-${product.id}`} transition={transition} className="arrivals-rail-photo-frame"><RailPhoto product={product} /></motion.div>}
                </div>
                <span className="arrivals-rail-caption" aria-hidden="true"><strong>{product.name}</strong><Price product={product} discountPercent={discountPercent} /></span>
              </button>;
            })}
          </div>
        </div>
        <AnimatePresence initial={false}>
          {current && <motion.div className="arrivals-rail-detail" role="dialog" aria-label={`New arrival: ${current.name}`} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: reducedMotion ? 0 : 0.24 }}
            onClick={(event) => { if (event.target === event.currentTarget || event.target.classList.contains("arrivals-rail-detail-gallery")) close(); }}
            onTouchCancel={() => { swipeStart.current = null; }} onTouchStart={(event) => { swipeStart.current = event.touches[0]; }} onTouchEnd={(event) => { if (swipeStart.current == null) return; const end = event.changedTouches[0]; const delta = end.clientX - swipeStart.current.clientX; const dy = end.clientY - swipeStart.current.clientY; swipeStart.current = null; if (Math.abs(delta) > 55 && Math.abs(delta) > Math.abs(dy)) step(delta < 0 ? 1 : -1); }}>
            <button ref={detailClose} type="button" className="arrivals-rail-close" aria-label="Close new arrival" onClick={close}><X size={19} /></button>
            <div className="arrivals-rail-detail-gallery">
              {count > 1 && <button type="button" className="arrivals-rail-arrow" aria-label="Previous new arrival" onClick={() => step(-1)}><ChevronLeft size={22} /></button>}
              <div className="arrivals-rail-large-frame">
                <AnimatePresence initial={false} mode="popLayout" custom={direction}>
                  <motion.div key={current.id} layoutId={`arrival-${current.id}`} custom={direction}
                    initial={isStepping && !reducedMotion ? { x: direction * 80, opacity: 0, scale: 0.94 } : false}
                    animate={{ x: 0, opacity: 1, scale: 1 }}
                    exit={isStepping && !reducedMotion ? { x: -direction * 80, opacity: 0, scale: 0.94 } : { opacity: 1 }}
                    transition={transition} className="arrivals-rail-large-photo"><RailPhoto product={current} /></motion.div>
                </AnimatePresence>
              </div>
              {count > 1 && <button type="button" className="arrivals-rail-arrow" aria-label="Next new arrival" onClick={() => step(1)}><ChevronRight size={22} /></button>}
            </div>
            <div className="arrivals-rail-detail-info" aria-live="polite">
              <p className="arrivals-rail-counter">{countLabel(selectedIndex + 1)} / {countLabel(count)}</p>
              <h3 className="font-display">{current.name}</h3>
              <div className="arrivals-rail-detail-price"><Price product={current} discountPercent={discountPercent} /><StockBadge stock={current.stock_count} /></div>
              <Link to={`/product/${current.id}`} className="arrivals-rail-cta">View product <ArrowUpRight size={15} /></Link>
            </div>
          </motion.div>}
        </AnimatePresence>
      </div>
    </LayoutGroup>
    {!current && <div className="arrivals-rail-hint">
      {overflow && count > 1 && <button type="button" aria-label="Browse previous" onClick={() => browse(-1)}><ChevronLeft size={16} /></button>}
      <span className="arrivals-rail-hover-hint">{count === 1 ? 'Click to view' : 'Hover to explore \u00b7 click to view'}</span>
      <span className="arrivals-rail-touch-hint">{overflow ? 'Swipe the rail · ' : ''}Tap to view</span>
      {overflow && count > 1 && <button type="button" aria-label="Browse next" onClick={() => browse(1)}><ChevronRight size={16} /></button>}
    </div>}
  </section>;
}

// Use the admin-controlled New Arrivals flag and keep the most recent eight first.
export default function NewArrivalsRail({ products = [], limit = 8 }) {
  const arrivals = useMemo(() => products
    .filter((product) => product.is_active !== false && product.is_new === true)
    .sort((a, b) => (Date.parse(b.created_at) || 0) - (Date.parse(a.created_at) || 0))
    .slice(0, limit), [products, limit]);
  return arrivals.length ? <Rail products={arrivals} /> : null;
}
