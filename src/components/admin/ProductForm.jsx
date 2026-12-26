import { useEffect, useRef, useState } from 'react';
import { ImagePlus, Loader2, X } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { ensureCategoryByName } from '../../lib/categoryAdmin';
import {
  deleteProductImages,
  normalizeProductImageUrl,
  productImagePathFromUrl,
  uploadProductImage,
} from '../../lib/storage';
import { hasVariantRows, sellableUnits } from '../../lib/pricing';

const inputCls =
  'w-full rounded-lg border border-[#253244] bg-[#080D14] px-3 py-2 text-sm text-[#F5F7FA] outline-none placeholder:text-[#91A0B5] focus:border-[#FF7818]';

const blank = {
  name: '', description: '', price: '', category: '',
  barcode: '', sku: '', stock_count: '0', is_active: true, is_new: true, customizable: false, custom_unit_price: '',
};

function previewFor(file) {
  return URL.createObjectURL(file);
}

function revokePreview(image) {
  if (image?.preview_url?.startsWith('blob:')) URL.revokeObjectURL(image.preview_url);
}

export default function ProductForm({ product, onClose }) {
  const isEdit = !!product;
  const [savedId, setSavedId] = useState(null);
  const [f, setF] = useState(
    isEdit
      ? {
          name: product.name, description: product.description ?? '', price: String(product.price),
          category: product.category ?? '',
          barcode: product.barcode ?? '', sku: product.sku ?? '',
          stock_count: String(product.stock_count), is_active: product.is_active, is_new: Boolean(product.is_new), customizable: Boolean(product.customizable), custom_unit_price: product.custom_unit_price ?? '',
        }
      : blank
  );
  const [images, setImages] = useState([]);
  const [imagesLoading, setImagesLoading] = useState(isEdit);
  const [cleanupPaths, setCleanupPaths] = useState([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [categories, setCategories] = useState([]);
  const [categoryError, setCategoryError] = useState('');
  const initialImagesRef = useRef([]);
  const currentImagesRef = useRef(images);
  currentImagesRef.current = images;

  useEffect(() => {
    let alive = true;
    supabase.from('categories').select('id, name').eq('is_active', true).order('sort_order')
      .then(({ data, error: catError }) => {
        if (!alive) return;
        if (catError) setCategoryError(catError.message);
        else setCategories(data || []);
      })
      .catch((err) => { if (alive) setCategoryError(err.message || 'Could not load categories.'); });
    return () => { alive = false; };
  }, []);

  useEffect(() => {
    let active = true;
    if (!product) {
      setImages([]);
      initialImagesRef.current = [];
      setImagesLoading(false);
      return () => { active = false; };
    }

    setImagesLoading(true);
    supabase
      .from('product_images')
      .select('id, product_id, image_url, image_path, position')
      .eq('product_id', product.id)
      .order('position')
      .then(({ data, error: loadError }) => {
        if (!active) return;
        if (loadError) throw loadError;
        const rows = data?.length
          ? data
          : product.image_url
            ? [{ image_url: product.image_url, image_path: product.image_path, position: 0 }]
            : [];
        const loadedImages = rows.map((row) => {
          const imageUrl = normalizeProductImageUrl(row.image_url);
          return {
            id: row.id,
            image_url: imageUrl,
            image_path: row.image_path || productImagePathFromUrl(imageUrl),
            position: row.position,
            preview_url: imageUrl,
            file: null,
          };
        });
        initialImagesRef.current = loadedImages;
        setImages(loadedImages);
        setImagesLoading(false);
      })
      .catch((loadError) => {
        if (!active) return;
        setError(`Could not load product images: ${loadError.message}`);
        setImagesLoading(false);
      });

    return () => { active = false; };
  }, [product]);

  useEffect(() => () => currentImagesRef.current.forEach(revokePreview), []);

  const set = (k) => (e) => setF((s) => ({ ...s, [k]: e.target.value }));

  const addImages = (event) => {
    const files = Array.from(event.target.files ?? []);
    event.target.value = '';
    setError('');
    if (!files.length) return;
    if (files.some((file) => !file.type?.startsWith('image/'))) {
      setError('Choose image files only.');
      return;
    }
    if (images.length + files.length > 3) {
      setError(`A product can have up to 3 images. You can add ${Math.max(0, 3 - images.length)} more.`);
      return;
    }
    const additions = files.map((file) => ({ file, preview_url: previewFor(file), image_url: null, image_path: null }));
    setImages((current) => [...current, ...additions]);
  };

  const queueStorageCleanup = (image) => {
    const path = image?.image_path || productImagePathFromUrl(image?.image_url);
    if (path) setCleanupPaths((current) => [...new Set([...current, path])]);
  };

  const replaceImage = (index, event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setError('');
    if (!file.type?.startsWith('image/')) {
      setError('Choose an image file.');
      return;
    }
    const replacement = { file, preview_url: previewFor(file), image_url: null, image_path: null };
    setImages((current) => current.map((image, i) => {
      if (i !== index) return image;
      revokePreview(image);
      queueStorageCleanup(image);
      return { ...image, ...replacement };
    }));
  };

  const removeImage = (index) => {
    setImages((current) => {
      const removed = current[index];
      revokePreview(removed);
      queueStorageCleanup(removed);
      return current.filter((_, i) => i !== index);
    });
    setError('');
  };

  const submit = async (event) => {
    event.preventDefault();
    if (imagesLoading) return;
    setBusy(true);
    setError('');
    const id = product?.id ?? savedId ?? crypto.randomUUID();
    const uploadedPaths = [];
    let productSaved = false;
    try {
      const categoryName = f.category.trim();
      if (categoryName) await ensureCategoryByName(categoryName);

      const imageRows = [];
      const supersededPaths = [];
      for (const [position, image] of images.entries()) {
        if (image.file) {
          const superseded = image.image_path || productImagePathFromUrl(image.image_url);
          if (superseded) supersededPaths.push(superseded);
          const upload = await uploadProductImage(image.file, id, position);
          uploadedPaths.push(upload.path);
          imageRows.push({
            product_id: id,
            image_url: upload.publicUrl,
            image_path: upload.path,
            position,
          });
        } else if (image.image_url) {
          const imageUrl = normalizeProductImageUrl(image.image_url);
          imageRows.push({
            product_id: id,
            image_url: imageUrl,
            image_path: image.image_path || productImagePathFromUrl(imageUrl),
            position,
          });
        }
      }

      const row = {
        name: f.name.trim(),
        description: f.description.trim() || null,
        price: Number(f.price),
        category: f.category.trim() || null,
        barcode: f.barcode.trim() || null,
        sku: f.sku.trim() || null,
        is_active: f.is_active,
        is_new: f.is_new,
        customizable: f.customizable,
        custom_unit_price: f.customizable && f.custom_unit_price !== '' ? Number(f.custom_unit_price) : null,
        image_url: imageRows[0]?.image_url ?? null,
        image_path: imageRows[0]?.image_path ?? null,
      };

      const alreadyCreated = isEdit || Boolean(savedId);
      if (alreadyCreated) {
        const { error: updateError } = await supabase.from('products').update(row).eq('id', id);
        if (updateError) throw updateError;
      } else {
        const initial = Math.max(0, parseInt(f.stock_count, 10) || 0);
        const { error: insertError } = await supabase.from('products').insert({ id, ...row, stock_count: 0 });
        if (insertError) throw insertError;
        setSavedId(id);
        productSaved = true;
        if (initial > 0) {
          const { error: stockError } = await supabase.rpc('adjust_stock', {
            p_product_id: id,
            p_change: initial,
            p_reason: 'initial_stock',
          });
          if (stockError) throw stockError;
        }
      }
      productSaved = true;

      if (imageRows.length) {
        const { error: imagesError } = await supabase
          .from('product_images')
          .upsert(imageRows, { onConflict: 'product_id,position' });
        if (imagesError) throw imagesError;
      }
      const { error: staleRowsError } = await supabase
        .from('product_images')
        .delete()
        .eq('product_id', id)
        .gte('position', imageRows.length);
      if (staleRowsError) throw staleRowsError;

      const nextImages = imageRows.map((image) => ({
        ...image,
        preview_url: image.image_url,
        file: null,
      }));
      const keepPaths = new Set(imageRows.map((image) => image.image_path).filter(Boolean));
      const removedPaths = [
        ...cleanupPaths,
        ...supersededPaths,
        ...initialImagesRef.current.map((image) => image.image_path || productImagePathFromUrl(image.image_url)),
      ].filter((path) => path && !keepPaths.has(path));

      initialImagesRef.current = nextImages;
      setImages(nextImages);
      if (removedPaths.length) {
        try {
          await deleteProductImages(removedPaths);
          setCleanupPaths([]);
        } catch (cleanupError) {
          setCleanupPaths([...new Set(removedPaths)]);
          setError(`Images saved, but an old image could not be removed from storage: ${cleanupError.message}. Press Save again to retry cleanup.`);
          return;
        }
      }
      setCleanupPaths([]);
      onClose();
    } catch (err) {
      if (!productSaved && uploadedPaths.length) {
        try { await deleteProductImages(uploadedPaths); } catch { /* preserve the original save error */ }
      } else if (productSaved && uploadedPaths.length) {
        setCleanupPaths((current) => [...new Set([...current, ...uploadedPaths])]);
      }
      if (err.code === '23505') setError('That barcode, SKU, or image position already exists.');
      else if (productSaved) setError(`Product data was saved, but image records need another save: ${err.message}`);
      else setError(err.message || 'Could not save this product.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4" role="dialog" aria-modal="true">
      <div className="absolute inset-0 bg-black/80" onClick={busy ? undefined : onClose} />
      <form onSubmit={submit} className="relative max-h-[92vh] w-full max-w-xl space-y-3 overflow-y-auto rounded-2xl border border-[#253244] bg-[#111A25] p-5 shadow-2xl">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold">{isEdit ? 'Edit product' : 'Add product'}</h2>
          <button type="button" onClick={onClose} disabled={busy} aria-label="Close"><X className="h-5 w-5" /></button>
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <label className="text-xs font-semibold uppercase tracking-wide text-[#91A0B5]">Product images ({images.length}/3)</label>
            {imagesLoading && <span className="text-xs text-[#91A0B5]">Loading images…</span>}
          </div>
          {images.length > 0 && (
            <div className="grid grid-cols-3 gap-2">
              {images.map((image, index) => (
                <div key={image.id || image.image_path || image.preview_url} className="relative overflow-hidden rounded-lg border border-[#253244] bg-[#080D14]">
                  <img src={normalizeProductImageUrl(image.preview_url || image.image_url)} alt={`Product image ${index + 1}`} className="aspect-square w-full object-cover" />
                  <div className="flex items-center justify-between gap-1 p-1.5">
                    <label className="cursor-pointer rounded bg-[#151F2B] px-2 py-1 text-xs hover:text-[#FF9A45]">
                      Replace
                      <input
                        type="file"
                        accept="image/*"
                        aria-label={`Replace image ${index + 1}`}
                        className="sr-only"
                        onChange={(event) => replaceImage(index, event)}
                        disabled={busy}
                      />
                    </label>
                    <button type="button" onClick={() => removeImage(index)} disabled={busy} aria-label={`Remove image ${index + 1}`} className="rounded p-1 text-red-300 hover:bg-red-400/10">
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
          {images.length < 3 && (
            <label className="flex cursor-pointer items-center justify-center gap-2 rounded-lg border border-dashed border-[#253244] p-3 text-sm text-[#91A0B5] transition hover:border-[#FF7818] hover:text-white">
              <ImagePlus className="h-4 w-4 text-[#FF9A45]" /> Add image(s) — up to {3 - images.length} more
              <input type="file" accept="image/*" multiple className="sr-only" onChange={addImages} disabled={busy || imagesLoading} />
            </label>
          )}
          <p className="text-xs text-[#91A0B5]">Images are resized to about 1000 px wide and compressed to 300 KB or less before upload.</p>
        </div>

        <input required placeholder="Product name" value={f.name} onChange={set('name')} className={inputCls} />
        <textarea rows={2} placeholder="Description" value={f.description} onChange={set('description')} className={inputCls} />

        <div className="grid grid-cols-2 gap-3">
          <input required type="number" min="0" step="0.01" placeholder="Price (Rs.)" value={f.price} onChange={set('price')} className={inputCls} />
          <div className="space-y-1">
            <input
              aria-label="Collection"
              list="product-collection-options"
              placeholder="Choose or type collection name"
              value={f.category}
              onChange={set('category')}
              className={inputCls}
            />
            <datalist id="product-collection-options">
              {categories.map((category) => <option key={category.id || category.name} value={category.name} />)}
            </datalist>
            {categoryError && <p role="alert" className="text-xs text-red-300">{categoryError}</p>}
            {!categories.length && !categoryError && (
              <p className="text-xs text-[#91A0B5]">No collections yet — type a name and save; it will be created automatically.</p>
            )}
          </div>
          {isEdit || savedId
            ? (
              hasVariantRows(product)
                ? (
                  <div className={`${inputCls} opacity-90`} role="status">
                    Stock per size/color — total {sellableUnits(product)} units (Variants dialog)
                  </div>
                )
                : <input disabled value={`Stock: ${product?.stock_count ?? f.stock_count} (use Adjust in catalog table)`} className={`${inputCls} opacity-60`} />
            )
            : <input type="number" min="0" placeholder="Initial stock (single-SKU product)" value={f.stock_count} onChange={set('stock_count')} className={inputCls} />}
          <input placeholder="Barcode" value={f.barcode} onChange={set('barcode')} className={inputCls} />
          <input placeholder="SKU" value={f.sku} onChange={set('sku')} className={inputCls} />
        </div>

        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={f.is_active} onChange={(event) => setF((s) => ({ ...s, is_active: event.target.checked }))} className="accent-[#FF7818]" />
          Active (visible in store and POS)
        </label>
        <div className="rounded-lg border border-[#253244] bg-[#080D14]/50 px-3 py-2.5">
          <label className="flex items-center gap-2 text-sm font-medium">
            <input type="checkbox" checked={f.is_new} onChange={(event) => setF((s) => ({ ...s, is_new: event.target.checked }))} className="accent-[#FF7818]" />
            Show in New Arrivals
          </label>
          <p className="ml-5 mt-1 text-xs text-[#91A0B5]">Show this active product in the homepage 3D rail and New Arrivals page. Uncheck to remove it from New Arrivals only.</p>
        </div>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={f.customizable} onChange={e => setF({...f, customizable:e.target.checked})}/>Offer as a customizable article</label>
        {f.customizable && <label className="block text-sm">Suggested customization price per piece (PKR)
          <input className={inputCls} type="number" min="0.01" max="99999999.99" step=".01" value={f.custom_unit_price} onChange={set('custom_unit_price')} placeholder="Optional admin estimate" />
          <small>Include the article and customization. The admin sets the final total during approval.</small>
        </label>}

        {error && <p role="alert" className="text-sm text-red-400">{error}</p>}

        <button type="submit" disabled={busy || imagesLoading} className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#FF7818] py-2.5 font-semibold text-white transition hover:bg-[#FF9A45] disabled:opacity-50">
          {busy && <Loader2 className="h-4 w-4 animate-spin" />} {isEdit || savedId ? 'Save changes' : 'Create product'}
        </button>
      </form>
    </div>
  );
}
