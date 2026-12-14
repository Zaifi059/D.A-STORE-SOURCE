import { useEffect, useMemo, useState } from 'react';
<<<<<<< HEAD
import { Link, useNavigate, useParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ArrowLeft, Loader2, Minus, Plus, X } from 'lucide-react';
=======
import { Link, useParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ArrowLeft, Loader2, Minus, Plus, Shirt } from 'lucide-react';
>>>>>>> 2d869ceb61d4e977c17f79d51a4d8d81bcba454a
import { useProduct } from '../hooks/useProducts';
import { useCart } from '../context/CartContext';
import { formatPKR } from '../lib/format';
import {
  defaultVariant,
  findVariant,
  hasVariants,
  campaignPricing,
  stockFor,
  variantOptions,
} from '../lib/pricing';
import StockBadge from '../components/StockBadge';
import AddToCartButton from '../components/AddToCartButton';
import WishlistButton from '../components/WishlistButton';
import VariantPicker from '../components/VariantPicker';
<<<<<<< HEAD
import ProductImage from '../components/ProductImage';
import { useOffer } from '../context/OfferContext';

export default function ProductDetail() {
  const { id } = useParams();
  const { addItem, closeCart } = useCart();
  const navigate = useNavigate();
  const { discountPercent } = useOffer();
=======

export default function ProductDetail() {
  const { id } = useParams();
  const { addItem } = useCart();
>>>>>>> 2d869ceb61d4e977c17f79d51a4d8d81bcba454a
  const { product, loading, error } = useProduct(id);
  const [selection, setSelection] = useState({ size: null, color: null });
  const [qty, setQty] = useState(1);
  const [selectedImageIndex, setSelectedImageIndex] = useState(0);
<<<<<<< HEAD
  const [zoomed, setZoomed] = useState(false);
  const [failedImageUrls, setFailedImageUrls] = useState(() => new Set());
=======
>>>>>>> 2d869ceb61d4e977c17f79d51a4d8d81bcba454a

  const images = useMemo(() => {
    if (product?.product_images?.length) {
      return [...product.product_images].sort((a, b) => a.position - b.position);
    }
    return product?.image_url ? [{ image_url: product.image_url, position: 0 }] : [];
  }, [product]);

  const variantsExist = hasVariants(product);
  const { sizes, colors } = useMemo(() => variantOptions(product ?? {}), [product]);

  // Start on the first in-stock combination once the product loads.
  useEffect(() => {
    if (!product || !variantsExist) return;
    const first = defaultVariant(product);
    setSelection({ size: first?.size ?? null, color: first?.color ?? null });
  }, [product, variantsExist]);

<<<<<<< HEAD
  useEffect(() => {
    setSelectedImageIndex(0);
    setFailedImageUrls(new Set());
  }, [id]);
  useEffect(() => {
    if (!zoomed) return undefined;
    const closeOnEscape = (event) => { if (event.key === 'Escape') setZoomed(false); };
    window.addEventListener('keydown', closeOnEscape);
    return () => window.removeEventListener('keydown', closeOnEscape);
  }, [zoomed]);
=======
  useEffect(() => setSelectedImageIndex(0), [id]);
>>>>>>> 2d869ceb61d4e977c17f79d51a4d8d81bcba454a

  if (loading) return <div className="flex justify-center py-24"><Loader2 className="h-8 w-8 animate-spin text-lime-500" /></div>;
  if (error || !product) {
    return (
      <div className="py-24 text-center">
        <p className="text-soft/50">{error || 'Product not found.'}</p>
        <Link to="/shop" className="mt-4 inline-block text-lime-400 hover:underline">Back to shop</Link>
      </div>
    );
  }

  const variant = variantsExist ? findVariant(product, selection.size, selection.color) : null;
  const stock = stockFor(product, variant);
  const soldOut = stock <= 0;
  const pricing = campaignPricing(product, variant, discountPercent);
  const safeQty = Math.min(qty, Math.max(stock, 1));

  // A size is available if some active variant with that size and the selected color has stock.
  const isSizeAvailable = (size) => (findVariant(product, size, selection.color)?.stock_count ?? 0) > 0;
  const isColorAvailable = (color) => (findVariant(product, selection.size, color)?.stock_count ?? 0) > 0;

  const choose = (patch) => {
    setSelection((prev) => ({ ...prev, ...patch }));
    setQty(1);
  };

  const addToCart = () => addItem(product, safeQty, variant);
  const buyNow = () => { addItem(product, safeQty, variant); closeCart(); navigate('/checkout'); };

  return (
    <div>
      <Link to="/shop" className="mb-8 inline-flex items-center gap-1.5 text-sm text-soft/50 transition hover:text-lime-400">
        <ArrowLeft className="h-4 w-4" /> Back to shop
      </Link>

      <div className="grid gap-10 md:grid-cols-12">
        <motion.div
          initial={{ opacity: 0, y: 30, scale: 0.97 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: 0.8, ease: [0.22, 1, 0.36, 1] }}
          className="relative md:col-span-6"
        >
          <div className="aspect-[3/4] overflow-hidden rounded-3xl border border-white/10 bg-teal/25 shadow-float">
<<<<<<< HEAD
            <ProductImage
              src={images[selectedImageIndex]?.image_url}
              alt={`${product.name} image ${selectedImageIndex + 1}`}
              width="900"
              height="1200"
              decoding="async"
              onError={(url) => setFailedImageUrls((previous) => new Set(previous).add(url))}
              className="h-full w-full object-cover"
            />
          </div>
          {images[selectedImageIndex]?.image_url && !failedImageUrls.has(images[selectedImageIndex].image_url) && <button type="button" onClick={() => setZoomed(true)} className="absolute bottom-4 left-4 rounded-full border border-white/20 bg-black/70 px-4 py-2 text-xs font-semibold text-white backdrop-blur transition hover:border-[#C9A227] hover:text-[#E6C75A]">Zoom image</button>}
=======
            {images[selectedImageIndex]?.image_url ? (
              <img src={images[selectedImageIndex].image_url} alt={`${product.name} image ${selectedImageIndex + 1}`} className="h-full w-full object-cover" />
            ) : (
              <div className="flex h-full items-center justify-center"><Shirt className="h-20 w-20 text-soft/20" /></div>
            )}
          </div>
>>>>>>> 2d869ceb61d4e977c17f79d51a4d8d81bcba454a
          {images.length > 1 && (
            <div className="mt-3 grid grid-cols-3 gap-3" aria-label="Product images">
              {images.map((image, index) => (
                <button
                  key={image.id || image.image_path || image.position}
                  type="button"
                  onClick={() => setSelectedImageIndex(index)}
                  aria-label={`Show product image ${index + 1}`}
                  aria-pressed={selectedImageIndex === index}
                  className={`aspect-square overflow-hidden rounded-xl border transition ${selectedImageIndex === index ? 'border-lime-400' : 'border-white/10 hover:border-white/40'}`}
                >
<<<<<<< HEAD
                  <ProductImage src={image.image_url} alt="" className="h-full w-full object-cover" />
=======
                  <img src={image.image_url} alt="" className="h-full w-full object-cover" />
>>>>>>> 2d869ceb61d4e977c17f79d51a4d8d81bcba454a
                </button>
              ))}
            </div>
          )}
          <WishlistButton productId={product.id} className="absolute right-4 top-4 !h-11 !w-11" />
        </motion.div>

        <motion.div
          initial={{ opacity: 0, x: 30 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.8, delay: 0.1, ease: [0.22, 1, 0.36, 1] }}
          className="space-y-6 md:col-span-6 md:pt-6"
        >
          {product.category && <p className="text-xs uppercase tracking-[0.4em] text-lime-400">{product.category}</p>}
          <h1 className="font-display text-4xl font-bold leading-[1.05] tracking-tight sm:text-6xl">{product.name}</h1>

          <div className="flex flex-wrap items-center gap-4">
            <p className="font-display text-3xl font-semibold text-lime-400">{formatPKR(pricing.price)}</p>
            {pricing.compareAt && <p className="text-lg text-soft/40 line-through">{formatPKR(pricing.compareAt)}</p>}
            {pricing.discountPercent > 0 && <span className="rounded-full bg-lime-500/15 px-2.5 py-1 text-xs font-bold text-lime-300">-{pricing.discountPercent}%</span>}
            {variantsExist ? (variant ? <StockBadge stock={stock} /> : null) : <StockBadge stock={stock} />}
          </div>

          {product.description && <p className="leading-relaxed text-soft/65">{product.description}</p>}
          {product.sku && <p className="text-xs text-soft/35">SKU: {variant?.sku ?? product.sku}</p>}

          {variantsExist && (
            <div className="space-y-5">
              <VariantPicker label="Size" options={sizes} selected={selection.size} isAvailable={isSizeAvailable} onSelect={(size) => choose({ size })} />
              <VariantPicker label="Color" options={colors} selected={selection.color} isAvailable={isColorAvailable} onSelect={(color) => choose({ color })} />
              {!variant && <p className="text-sm text-soft/50">This size and color combination is not offered.</p>}
              {variant && soldOut && <p className="text-sm text-red-400">This size and color is currently out of stock.</p>}
            </div>
          )}

          {!soldOut && (variant !== null || !variantsExist) ? (
            <div className="flex w-fit items-center gap-4 rounded-full border border-white/10 px-4 py-2">
              <button onClick={() => setQty(Math.max(1, safeQty - 1))} aria-label="Decrease"><Minus className="h-4 w-4" /></button>
              <span className="w-6 text-center">{safeQty}</span>
              <button
                onClick={() => setQty(Math.min(stock, safeQty + 1))}
                disabled={safeQty >= stock}
                className="disabled:opacity-30"
                aria-label="Increase"
              >
                <Plus className="h-4 w-4" />
              </button>
            </div>
          ) : null}

          <div className="flex flex-col gap-3 sm:flex-row">
            <AddToCartButton
              disabled={soldOut || (variantsExist && !variant)}
              onAdd={addToCart}
              soldOutLabel="Out of Stock"
              className="flex-1 py-4"
            />
<<<<<<< HEAD
            <button type="button" disabled={soldOut || (variantsExist && !variant)} onClick={buyNow} className="flex-1 rounded-full border border-[#C9A227]/60 px-6 py-3.5 text-sm font-semibold text-[#E6C75A] transition hover:bg-[#C9A227]/10 disabled:cursor-not-allowed disabled:opacity-40">Buy Now</button>
=======
>>>>>>> 2d869ceb61d4e977c17f79d51a4d8d81bcba454a
          </div>
        </motion.div>
      </div>
      {zoomed && images[selectedImageIndex]?.image_url && !failedImageUrls.has(images[selectedImageIndex].image_url) && <div role="dialog" aria-modal="true" aria-label={`Zoomed image of ${product.name}`} onClick={() => setZoomed(false)} className="fixed inset-0 z-[70] flex items-center justify-center bg-black/95 p-4"><button type="button" onClick={() => setZoomed(false)} aria-label="Close zoom" className="absolute right-5 top-5 rounded-full border border-white/20 p-2 text-white"><X size={20} /></button><ProductImage src={images[selectedImageIndex].image_url} alt={`${product.name}, enlarged`} width="1400" height="1800" loading="eager" onClick={(event) => event.stopPropagation()} className="max-h-full max-w-full object-contain" /></div>}

    </div>
  );
}

