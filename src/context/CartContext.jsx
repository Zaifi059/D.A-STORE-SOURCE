import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { hasVariants, unitPriceFor } from '../lib/pricing';
import { useOffer } from './OfferContext';
import { useOptionalAuth } from './AuthContext';
import { supabase } from '../lib/supabase';

const KEY = 'da-store-cart';
const accountKey = (userId) => `${KEY}:${userId}`;
const PENDING = '__pending__';
const CartContext = createContext(null);

/** Each size/color combination is its own cart line. */
const lineIdFor = (product, variant) => (variant ? `${product.id}:${variant.id}` : product.id);

function normalize(line) {
  const price = Number(line.price ?? line.base_price ?? 0);
  const productId = line.product_id ?? line.id;
  return {
    ...line,
    id: line.id ?? (line.variant_id ? `${productId}:${line.variant_id}` : productId),
    product_id: productId,
    variant_id: line.variant_id ?? null,
    size: line.size ?? null,
    color: line.color ?? null,
    base_price: Number(line.base_price ?? price),
    regular_price: Number(line.regular_price ?? line.base_price ?? price),
    discount_percent: Number(line.discount_percent ?? 0),
  };
}

function load(key = KEY) {
  try {
    const parsed = JSON.parse(localStorage.getItem(key));
    return Array.isArray(parsed) ? parsed.map(normalize) : [];
  } catch {
    return [];
  }
}

function mergeLines(...groups) {
  const merged = new Map();
  groups.flat().forEach((raw) => {
    const item = normalize(raw);
    if (!item.id || !item.product_id) return;
    const previous = merged.get(item.id);
    const stock = item.stock_count == null ? (previous?.stock_count ?? 100) : Math.max(0, Number(item.stock_count) || 0);
    merged.set(item.id, {
      ...previous,
      ...item,
      stock_count: stock,
      quantity: Math.min((previous?.quantity ?? 0) + Math.max(0, Number(item.quantity) || 0), stock),
    });
  });
  return [...merged.values()].filter((item) => item.quantity > 0);
}

function lineFromRemote(row) {
  const product = Array.isArray(row.products) ? row.products[0] : row.products;
  const variant = Array.isArray(row.product_variants) ? row.product_variants[0] : row.product_variants;
  if (!product || (row.variant_id && (!variant || !variant.is_active))) return null;
  const price = unitPriceFor(product, variant || null);
  const id = variant ? `${product.id}:${variant.id}` : product.id;
  return normalize({
    id, product_id: product.id, variant_id: variant?.id ?? null,
    name: product.name, size: variant?.size ?? null, color: variant?.color ?? null,
    base_price: price, regular_price: Number(variant?.price_override ?? product.price),
    price, discount_percent: 0, image_url: product.image_url,
    stock_count: Number(variant?.stock_count ?? product.stock_count), quantity: row.quantity,
  });
}

export function CartProvider({ children }) {
  const { discountPercent } = useOffer();
  const { user, loading: authLoading } = useOptionalAuth();
  const userId = user?.id ?? null;
  const [items, setItems] = useState(load);
  const [isOpen, setIsOpen] = useState(false);
  const [readyFor, setReadyFor] = useState(PENDING);
  const [syncError, setSyncError] = useState('');

  useEffect(() => {
    if (authLoading) return undefined;
    let alive = true;
    setReadyFor(PENDING);
    const hydrate = async () => {
      if (!userId) {
        if (alive) { setItems(load(KEY)); setSyncError(''); setReadyFor(null); }
        return;
      }

      const guestItems = load(KEY);
      const savedItems = load(accountKey(userId));
      const { data: cart, error: cartError } = await supabase
        .from('shopping_carts')
        .upsert({ user_id: userId }, { onConflict: 'user_id' }).select('id').single();
      if (!alive) return;
      if (cartError || !cart) {
        setItems(mergeLines(guestItems, savedItems));
        setSyncError(cartError?.message || 'Could not load your saved cart.');
        setReadyFor(userId);
        return;
      }

      const { data: rows, error: itemsError } = await supabase
        .from('shopping_cart_items')
        .select('product_id, variant_id, quantity, products!inner(id,name,price,sale_price,image_url,stock_count), product_variants(id,size,color,price_override,stock_count,is_active)')
        .eq('cart_id', cart.id);
      if (!alive) return;
      if (itemsError) {
        setItems(mergeLines(guestItems, savedItems));
        setSyncError(itemsError.message);
      } else {
        setItems(mergeLines(guestItems, (rows ?? []).map(lineFromRemote).filter(Boolean)));
        setSyncError('');
      }
      setReadyFor(userId);
    };

    hydrate().catch((error) => {
      if (!alive) return;
      setItems(mergeLines(load(KEY), load(userId ? accountKey(userId) : KEY)));
      setSyncError(error.message || 'Could not load your saved cart.');
      setReadyFor(userId);
    });
    return () => { alive = false; };
  }, [userId, authLoading]);

  useEffect(() => {
    if (authLoading || readyFor !== userId) return;
    try { localStorage.setItem(userId ? accountKey(userId) : KEY, JSON.stringify(items)); } catch { /* storage unavailable */ }
  }, [items, userId, authLoading, readyFor]);

  useEffect(() => {
    if (!userId || authLoading || readyFor !== userId) return undefined;
    const timer = window.setTimeout(async () => {
      const { error } = await supabase.rpc('sync_user_cart', {
        p_items: items.map((item) => ({ product_id: item.product_id, variant_id: item.variant_id, quantity: item.quantity })),
      });
      if (error) setSyncError(error.message);
      else {
        setSyncError('');
        try { localStorage.removeItem(KEY); } catch { /* storage unavailable */ }
      }
    }, 350);
    return () => window.clearTimeout(timer);
  }, [items, userId, authLoading, readyFor]);

  useEffect(() => {
    setItems((current) => current.map((item) => {
      const price = Math.round(item.base_price * (100 - discountPercent)) / 100;
      return { ...item, price, discount_percent: discountPercent };
    }));
  }, [discountPercent]);

  const addItem = useCallback((product, quantity = 1, variant = null) => {
    if (hasVariants(product) && !variant) return;
    const id = lineIdFor(product, variant);
    const stock = Number(variant?.stock_count ?? product.stock_count ?? 0);
    setItems((prev) => {
      const existing = prev.find((i) => i.id === id);
      const nextQuantity = Math.min((existing?.quantity ?? 0) + quantity, stock);
      if (nextQuantity <= 0) return prev;
      const line = {
        id,
        product_id: product.id,
        variant_id: variant?.id ?? null,
        name: product.name,
        size: variant?.size ?? null,
        color: variant?.color ?? null,
        base_price: unitPriceFor(product, variant),
        regular_price: Number(variant?.price_override ?? product.price),
        price: Math.round(unitPriceFor(product, variant) * (100 - discountPercent)) / 100,
        discount_percent: discountPercent,
        image_url: product.image_url,
        stock_count: stock,
        quantity: nextQuantity,
      };
      return existing ? prev.map((i) => (i.id === id ? line : i)) : [...prev, line];
    });
    setIsOpen(true);
  }, [discountPercent]);

  const setQuantity = useCallback((id, quantity) => {
    setItems((prev) => prev.flatMap((i) =>
      i.id !== id ? [i] : quantity <= 0 ? [] : [{ ...i, quantity: Math.min(quantity, i.stock_count) }]
    ));
  }, []);

  const removeItem = useCallback((id) => setItems((prev) => prev.filter((i) => i.id !== id)), []);
  const clear = useCallback(() => setItems([]), []);

  const value = useMemo(() => ({
    items,
    count: items.reduce((n, i) => n + i.quantity, 0),
    subtotal: items.reduce((n, i) => n + i.price * i.quantity, 0),
    isOpen,
    syncError,
    openCart: () => setIsOpen(true),
    closeCart: () => setIsOpen(false),
    addItem,
    setQuantity,
    removeItem,
    clear,
  }), [items, isOpen, syncError, addItem, setQuantity, removeItem, clear]);

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart() {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error('useCart must be used inside CartProvider');
  return ctx;
}
