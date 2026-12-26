import { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowDownToLine, ArrowUpRight, CircleDollarSign, ClipboardList, PackageCheck, Plus, RefreshCw, Truck, X } from 'lucide-react';
import { Link, Navigate } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import { formatPKR } from '../lib/format';
import { activeVariants } from '../lib/pricing';
import { lineVariantLabel, variantLabel } from '../lib/variantStock';
import { PurchaseLineProduct } from '../components/VariantStockBreakdown';
import { downloadTablePdf } from '../lib/pdfReport';

const input = 'w-full rounded-lg border border-[#253244] bg-[#080D14] px-3 py-2 text-sm text-[#F5F7FA] outline-none focus:border-[#FF7818]';
const card = 'rounded-xl border border-[#253244] bg-[#111A25] p-4';
const primary = 'inline-flex items-center justify-center gap-2 rounded-lg bg-[#FF7818] px-4 py-2 text-sm font-semibold text-white disabled:opacity-50';
const currency = (n) => formatPKR(Number(n || 0));
const poLabel = (n) => `PO-${String(n).padStart(6, '0')}`;
const dateLabel = value => new Date(value).toLocaleDateString('en-PK', { dateStyle: 'medium' });
const entryLabel = value => value.replaceAll('_', ' ').replace(/^./, char => char.toUpperCase());
const statusStyle = { ordered: 'text-sky-300 bg-sky-400/10', partially_received: 'text-amber-300 bg-amber-400/10', received: 'text-green-300 bg-green-400/10', cancelled: 'text-red-300 bg-red-400/10' };

function downloadPurchaseOrder(order) {
  const reference = poLabel(order.po_number);
  const items = order.purchase_order_items || [];
  downloadTablePdf({
    fileName: 'da-store-' + reference.toLowerCase() + '.pdf',
    title: 'Purchase order ' + reference,
    subtitle: (order.suppliers?.name || 'Supplier') + ' | Issued ' + dateLabel(order.created_at)
      + (order.expected_at ? ' | Expected ' + dateLabel(order.expected_at + 'T00:00:00') : ''),
    summaries: [
      { label: 'Order value', value: currency(order.total_amount) },
      { label: 'Units ordered', value: items.reduce((sum, row) => sum + Number(row.quantity_ordered), 0) },
      { label: 'Status', value: entryLabel(order.status) },
    ],
    columns: [
      { label: 'Article', width: 140, value: row => row.products?.name || 'Product' },
      { label: 'SKU', width: 52, value: row => row.products?.sku },
      { label: 'Size / color', width: 72, value: (row) => lineVariantLabel(row) || '—' },
      { key: 'quantity_ordered', label: 'Ordered', width: 54, align: 'right' },
      { key: 'quantity_received', label: 'Received', width: 58, align: 'right' },
      { label: 'Unit cost', width: 85, align: 'right', value: row => currency(row.unit_cost) },
      { label: 'Line total', width: 92, align: 'right', value: row => currency(row.quantity_ordered * Number(row.unit_cost)) },
    ],
    rows: items,
  });
}

function downloadSupplierStatement(entries, name) {
  const billed = entries.reduce((sum, entry) => sum + Number(entry.credit || 0), 0);
  const paid = entries.reduce((sum, entry) => sum + Number(entry.debit || 0), 0);
  downloadTablePdf({
    fileName: 'da-store-supplier-statement.pdf',
    title: 'Supplier statement',
    subtitle: (name || 'All suppliers') + ' | As of ' + dateLabel(new Date()),
    summaries: [
      { label: 'Bills received', value: currency(billed) },
      { label: 'Payments made', value: currency(paid) },
      { label: 'Net payable', value: currency(billed - paid) },
    ],
    columns: [
      { label: 'Date', width: 73, value: row => dateLabel(row.created_at) },
      { label: 'Supplier', width: 100, value: row => row.suppliers?.name || 'Supplier' },
      { label: 'Entry / Details', width: 111, value: row => [entryLabel(row.entry_type), row.description].filter(Boolean).join(' | ') },
      { label: 'Payment', width: 70, align: 'right', value: row => Number(row.debit) ? currency(row.debit) : '-' },
      { label: 'Bill', width: 70, align: 'right', value: row => Number(row.credit) ? currency(row.credit) : '-' },
      { label: 'Supplier balance', width: 87, align: 'right', value: row => currency(row.balance) },
    ],
    rows: entries,
  });
}

function PurchaseOrderForm({ suppliers, products, onClose, onSaved }) {
  const [supplier, setSupplier] = useState('');
  const [expected, setExpected] = useState('');
  const [notes, setNotes] = useState('');
  const [lines, setLines] = useState([{ product_id: '', variant_id: '', quantity: 1, unit_cost: '' }]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const updateLine = (index, key, value) => setLines((old) => old.map((line, i) => i === index ? { ...line, [key]: value } : line));
  const submit = async (event) => {
    event.preventDefault(); setBusy(true); setError('');
    const items = lines.filter((line) => line.product_id).map((line) => ({
      product_id: line.product_id,
      variant_id: line.variant_id || null,
      quantity: Number(line.quantity),
      unit_cost: Number(line.unit_cost),
    }));
    if (!items.length || items.some((line) => line.quantity < 1 || !Number.isFinite(line.unit_cost) || line.unit_cost <= 0)) {
      setError('Choose a product and enter a positive quantity and unit cost for every line.'); setBusy(false); return;
    }
    for (const line of items) {
      const product = products.find((p) => p.id === line.product_id);
      const variants = product ? activeVariants(product) : [];
      if (variants.length && !line.variant_id) {
        setError(`Choose a size/color variant for ${product?.name || 'each variant product'}.`); setBusy(false); return;
      }
    }
    const { error: saveError } = await supabase.rpc('create_purchase_order', { p_supplier_id: supplier, p_items: items, p_expected_at: expected || null, p_notes: notes || null });
    setBusy(false);
    if (saveError) setError(saveError.message); else { await onSaved(); onClose(); }
  };
  return <Modal title="New purchase order" onClose={onClose}>
    <form onSubmit={submit} className="space-y-4">
      {error && <Alert>{error}</Alert>}
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="space-y-1 text-xs text-[#91A0B5]">Supplier<select required value={supplier} onChange={(e) => setSupplier(e.target.value)} className={input}><option value="">Choose supplier</option>{suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
        <label className="space-y-1 text-xs text-[#91A0B5]">Expected delivery<input type="date" value={expected} onChange={(e) => setExpected(e.target.value)} className={input} /></label>
      </div>
      <div className="space-y-2"><div className="flex items-center justify-between"><h3 className="text-sm font-semibold">Items ordered</h3><button type="button" onClick={() => setLines((old) => [...old, { product_id: '', quantity: 1, unit_cost: '' }])} className="text-xs text-[#FF9A45]">+ Add line</button></div>
        {lines.map((line, index) => {
          const product = products.find((p) => p.id === line.product_id);
          const variants = product ? activeVariants(product) : [];
          return <div key={index} className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_5rem_7.5rem_2rem] gap-2">
          <select required value={line.product_id} onChange={(e) => { updateLine(index, 'product_id', e.target.value); updateLine(index, 'variant_id', ''); }} className={input}><option value="">Choose product</option>{products.map((p) => <option key={p.id} value={p.id}>{p.name}{p.sku ? ` · ${p.sku}` : ''}</option>)}</select>
          {variants.length > 0 ? (
            <select required value={line.variant_id} onChange={(e) => updateLine(index, 'variant_id', e.target.value)} className={input}>
              <option value="">Variant</option>
              {variants.map((v) => (
                <option key={v.id} value={v.id}>
                  {variantLabel(v)} · on hand {Number(v.stock_count || 0)}
                </option>
              ))}
            </select>
          ) : <span className="hidden sm:block" />}
          <input aria-label="Quantity ordered" type="number" min="1" step="1" required value={line.quantity} onChange={(e) => updateLine(index, 'quantity', e.target.value)} className={input} />
          <input aria-label="Unit cost" type="number" min="0.01" step="0.01" required value={line.unit_cost} onChange={(e) => updateLine(index, 'unit_cost', e.target.value)} placeholder="Unit cost" className={input} />
          <button type="button" disabled={lines.length === 1} onClick={() => setLines((old) => old.filter((_, i) => i !== index))} className="rounded border border-[#253244] text-[#91A0B5] disabled:opacity-30" aria-label="Remove line"><X size={15} className="mx-auto" /></button>
        </div>;
        })}
      </div>
      <label className="block space-y-1 text-xs text-[#91A0B5]">Notes<textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} className={input} placeholder="Delivery terms, reference, etc." /></label>
      <div className="flex justify-end gap-2"><button type="button" onClick={onClose} className="rounded-lg border border-[#253244] px-4 py-2 text-sm">Cancel</button><button disabled={busy} className={primary}>{busy ? 'Creating…' : 'Create purchase order'}</button></div>
    </form>
  </Modal>;
}

function ReceiveForm({ order, onClose, onSaved }) {
  const [quantities, setQuantities] = useState(() => Object.fromEntries((order.purchase_order_items || []).map((line) => [line.id, line.quantity_ordered - line.quantity_received])));
  const [busy, setBusy] = useState(false); const [error, setError] = useState('');
  const submit = async (event) => {
    event.preventDefault(); setBusy(true); setError('');
    const items = (order.purchase_order_items || []).map((line) => ({ item_id: line.id, quantity: Number(quantities[line.id] || 0) }));
    const { error: receiveError } = await supabase.rpc('receive_purchase_order', { p_purchase_order_id: order.id, p_items: items });
    setBusy(false);
    if (receiveError) setError(receiveError.message); else { await onSaved(); onClose(); }
  };
  return <Modal title={`Receive ${poLabel(order.po_number)}`} onClose={onClose}>
    <form onSubmit={submit} className="space-y-4">
      <p className="text-sm text-[#91A0B5]">Only enter units physically received. The system adds stock, records an inventory movement, and posts the supplier bill in one transaction.</p>
      {error && <Alert>{error}</Alert>}
      <div className="space-y-2">{(order.purchase_order_items || []).map((line) => {
        const product = line.products || {};
        const remaining = line.quantity_ordered - line.quantity_received;
        return (
          <div key={line.id} className="grid grid-cols-[minmax(0,1fr)_5rem_6rem] items-center gap-3 rounded-lg border border-[#253244] p-3">
            <div>
              <PurchaseLineProduct line={line} />
              <p className="mt-1 text-xs text-[#91A0B5]">{line.quantity_received} received · {remaining} remaining to receive</p>
            </div>
            <input aria-label={`Receive ${product.name || 'product'}`} type="number" min="0" max={remaining} step="1" value={quantities[line.id] ?? 0} onChange={(e) => setQuantities((old) => ({ ...old, [line.id]: e.target.value }))} className={input} />
            <span className="text-right text-xs text-[#91A0B5]">{currency(Number(line.unit_cost) * Number(quantities[line.id] || 0))}</span>
          </div>
        );
      })}</div>
      <div className="flex justify-end gap-2"><button type="button" onClick={onClose} className="rounded-lg border border-[#253244] px-4 py-2 text-sm">Cancel</button><button disabled={busy} className={primary}>{busy ? 'Posting receipt…' : 'Receive and add to stock'}</button></div>
    </form>
  </Modal>;
}

function PaymentForm({ suppliers, balances, onClose, onSaved, paymentSuppliers }) {
  const [supplier, setSupplier] = useState(''); const [amount, setAmount] = useState(''); const [method, setMethod] = useState('cash'); const [reference, setReference] = useState(''); const [notes, setNotes] = useState(''); const [busy, setBusy] = useState(false); const [error, setError] = useState('');
  const requestId = useState(() => crypto.randomUUID())[0];
  const submit = async (event) => {
    event.preventDefault(); setBusy(true); setError('');
    const { error: paymentError } = await supabase.rpc('record_supplier_payment', { p_supplier_id: supplier, p_amount: Number(amount), p_method: method, p_reference: reference || null, p_notes: notes || null, p_request_id: requestId });
    setBusy(false); if (paymentError) setError(paymentError.message); else { await onSaved(); onClose(); }
  };
  return <Modal title="Record supplier payment" onClose={onClose}><form onSubmit={submit} className="space-y-3">
    {error && <Alert>{error}</Alert>}
    <label className="block space-y-1 text-xs text-[#91A0B5]">Supplier<select required value={supplier} onChange={(e) => setSupplier(e.target.value)} className={input}><option value="">Choose supplier</option>{(paymentSuppliers || suppliers).map((s) => <option key={s.id} value={s.id}>{s.name}{s.status === 'archived' ? ' (archived)' : ''} · payable {currency(balances[s.id] || 0)}</option>)}</select></label>
    <div className="grid gap-3 sm:grid-cols-2"><label className="space-y-1 text-xs text-[#91A0B5]">Amount<input required type="number" min="0.01" step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} className={input} /></label><label className="space-y-1 text-xs text-[#91A0B5]">Method<select value={method} onChange={(e) => setMethod(e.target.value)} className={input}><option value="cash">Cash</option><option value="bank_transfer">Bank transfer</option></select></label></div>
    <label className="block space-y-1 text-xs text-[#91A0B5]">Reference<input value={reference} onChange={(e) => setReference(e.target.value)} className={input} placeholder="Receipt or transaction ID" /></label>
    <label className="block space-y-1 text-xs text-[#91A0B5]">Notes<textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} className={input} /></label>
    <div className="flex justify-end gap-2"><button type="button" onClick={onClose} className="rounded-lg border border-[#253244] px-4 py-2 text-sm">Cancel</button><button disabled={busy} className={primary}>{busy ? 'Saving…' : 'Save payment'}</button></div>
  </form></Modal>;
}

function Modal({ title, onClose, children }) { return <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/75 p-3" onMouseDown={(e) => e.target === e.currentTarget && onClose()}><section role="dialog" aria-modal="true" aria-label={title} className="max-h-[92vh] w-full max-w-3xl space-y-4 overflow-y-auto rounded-2xl border border-[#253244] bg-[#0B111B] p-5 shadow-2xl"><header className="flex items-center justify-between"><h2 className="text-lg font-semibold">{title}</h2><button onClick={onClose} aria-label="Close"><X size={18} /></button></header>{children}</section></div>; }
function Alert({ children }) { return <p role="alert" className="rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-300">{children}</p>; }

export default function PurchasingPage() {
  const { isAdmin, loading: authLoading } = useAuth();
  const [suppliers, setSuppliers] = useState([]); const [allSuppliers, setAllSuppliers] = useState([]); const [products, setProducts] = useState([]); const [orders, setOrders] = useState([]); const [ledger, setLedger] = useState([]);
  const [loading, setLoading] = useState(true); const [error, setError] = useState(''); const [tab, setTab] = useState('orders'); const [orderForm, setOrderForm] = useState(false); const [receiveOrder, setReceiveOrder] = useState(null); const [paymentForm, setPaymentForm] = useState(false); const [expanded, setExpanded] = useState(''); const [supplierFilter, setSupplierFilter] = useState('');
  const load = useCallback(async () => {
    setLoading(true); setError('');
    const [s, p, po, l] = await Promise.all([
      supabase.from('suppliers').select('id,name,status').order('name'),
      supabase.from('products').select('id,name,sku,stock_count,is_active,product_variants(id,size,color,stock_count,is_active)').eq('is_active',true).order('name'),
      supabase.from('purchase_orders').select('id,po_number,supplier_id,status,expected_at,notes,total_amount,created_at,suppliers(name),purchase_order_items(id,product_id,variant_id,quantity_ordered,quantity_received,unit_cost,products(name,sku),product_variants(size,color))').order('created_at',{ascending:false}),
      supabase.from('supplier_ledger').select('id,supplier_id,purchase_order_id,entry_type,description,debit,credit,created_at,suppliers(name)').order('created_at',{ascending:false}).order('id',{ascending:false}),
    ]);
    const firstError = [s,p,po,l].find((result) => result.error)?.error;
    if (firstError) setError(firstError.message);
    else {
      const supplierRows = s.data || [];
      setAllSuppliers(supplierRows);
      setSuppliers(supplierRows.filter((row) => row.status === 'active'));
      setProducts(p.data || []);
      setOrders(po.data || []);
      setLedger(l.data || []);
    }
    setLoading(false);
  }, []);
  useEffect(() => { if (isAdmin) load(); }, [isAdmin,load]);
  const { balances, statement } = useMemo(() => {
    const balances = {};
    const statement = [...ledger].reverse().map(entry => {
      const balance = (balances[entry.supplier_id] || 0) + Number(entry.credit || 0) - Number(entry.debit || 0);
      balances[entry.supplier_id] = balance;
      return { ...entry, balance };
    }).reverse();
    return { balances, statement };
  }, [ledger]);
  const payable = Object.values(balances).reduce((sum, n) => sum + n, 0);
  const openOrders = orders.filter((order) => ['ordered','partially_received'].includes(order.status));
  const outstandingValue = openOrders.reduce((sum, order) => sum + (order.purchase_order_items || []).reduce((acc, line) => acc + (line.quantity_ordered - line.quantity_received) * Number(line.unit_cost), 0), 0);
  const filteredLedger = supplierFilter ? statement.filter(entry => entry.supplier_id === supplierFilter) : statement;
  const selectedSupplier = filteredLedger[0]?.suppliers?.name ?? suppliers.find(s => s.id === supplierFilter)?.name;
  if (authLoading) return <p className="p-6 text-sm text-[#91A0B5]">Loading account…</p>;
  if (!isAdmin) return <Navigate to="/dashboard" replace />;
  const tabClass = (selected) => `border-b-2 px-4 py-3 text-sm font-medium ${tab === selected ? 'border-[#FF7818] text-[#FF9A45]' : 'border-transparent text-[#91A0B5]'}`;

  const cancelOrder = async (order) => {
    if (!window.confirm(`Cancel ${poLabel(order.po_number)}? This cannot be undone.`)) return;
    const { error: cancelError } = await supabase.rpc('cancel_purchase_order', { p_purchase_order_id: order.id });
    if (cancelError) setError(cancelError.message);
    else load();
  };

  return <div className="space-y-5 p-4 sm:p-6">
    <header className="flex flex-wrap items-end gap-3"><div className="mr-auto"><p className="text-[10px] font-semibold uppercase tracking-[.18em] text-[#FF9A45]">Procurement · Inventory · Payables</p><h1 className="mt-1 text-xl font-semibold">Buying & supplier ledger</h1><p className="mt-1 text-xs text-[#91A0B5]">Create orders, receive stock and keep supplier balances in one workflow.</p></div><button onClick={load} aria-label="Refresh purchasing data" className="rounded-lg border border-[#253244] p-2 text-[#91A0B5]"><RefreshCw size={16}/></button></header>
    {error && <Alert>{error}</Alert>}
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      <Metric label="Active suppliers" value={suppliers.length} icon={<Truck size={16}/>} />
      <Metric label="Open purchase orders" value={openOrders.length} icon={<ClipboardList size={16}/>} detail={`${currency(outstandingValue)} outstanding at cost`} />
      <Metric label="Supplier payable" value={currency(payable)} icon={<CircleDollarSign size={16}/>} detail="Received bills less payments" />
      <Metric label="Products in catalog" value={products.length} icon={<PackageCheck size={16}/>} detail="Receiving updates stock automatically" />
    </div>
    <div className="flex flex-wrap items-center gap-2 border-b border-[#253244]"><button className={tabClass('orders')} onClick={() => setTab('orders')}>Purchase orders <span className="ml-1 text-xs">{orders.length}</span></button><button className={tabClass('ledger')} onClick={() => setTab('ledger')}>Supplier ledger <span className="ml-1 text-xs">{ledger.length}</span></button><Link to="/operations/suppliers" className="ml-auto rounded-lg border border-[#253244] px-3 py-2 text-xs text-[#91A0B5] hover:border-[#FF7818] hover:text-white">Manage suppliers</Link>{tab === 'orders' ? <button onClick={() => setOrderForm(true)} disabled={!suppliers.length || !products.length} className={primary}><Plus size={15}/> New purchase order</button> : <button onClick={() => setPaymentForm(true)} disabled={!suppliers.length} className={primary}><Plus size={15}/> Record payment</button>}</div>
    {loading ? <p className="p-8 text-center text-sm text-[#91A0B5]">Loading purchasing records…</p> : tab === 'orders' ? <section className="space-y-3">
      {!orders.length ? <div className={`${card} py-12 text-center`}><ClipboardList size={25} className="mx-auto text-[#91A0B5]"/><h2 className="mt-3 font-semibold">No purchase orders yet</h2><p className="mt-1 text-sm text-[#91A0B5]">Select a supplier and products to start your first order.</p></div> : orders.map((order) => <article key={order.id} className={`${card} p-0 overflow-hidden`}>
        <button className="flex w-full flex-wrap items-center gap-3 p-4 text-left" onClick={() => setExpanded(expanded === order.id ? '' : order.id)}><span className="min-w-24 font-mono text-sm font-semibold">{poLabel(order.po_number)}</span><span className="min-w-36 flex-1 text-sm">{order.suppliers?.name || 'Supplier'}<span className="block text-xs text-[#91A0B5]">Created {new Date(order.created_at).toLocaleDateString()} {order.expected_at ? `· ETA ${new Date(`${order.expected_at}T00:00:00`).toLocaleDateString()}` : ''}</span></span><span className={`rounded-full px-2.5 py-1 text-[10px] font-semibold ${statusStyle[order.status]}`}>{order.status.replace('_',' ')}</span><span className="w-28 text-right text-sm font-semibold">{currency(order.total_amount)}</span><ArrowUpRight size={15} className="text-[#91A0B5]"/></button>
        {expanded === order.id && <div className="border-t border-[#253244] p-4"><div className="overflow-x-auto"><table className="w-full min-w-[560px] text-left text-xs"><thead className="text-[#91A0B5]"><tr><th className="pb-2">Product</th><th className="pb-2">Size / color</th><th className="pb-2">Ordered</th><th className="pb-2">Received</th><th className="pb-2">Unit cost</th><th className="pb-2 text-right">Line total</th></tr></thead><tbody>{(order.purchase_order_items || []).map((line) => <tr key={line.id} className="border-t border-[#253244]"><td className="py-2">{line.products?.name || 'Product'} <span className="text-[#91A0B5]">{line.products?.sku || ''}</span></td><td className="py-2 text-[#FF9A45]">{lineVariantLabel(line) || '—'}</td><td>{line.quantity_ordered}</td><td>{line.quantity_received}</td><td>{currency(line.unit_cost)}</td><td className="text-right">{currency(line.quantity_ordered * Number(line.unit_cost))}</td></tr>)}</tbody></table></div>{order.notes && <p className="mt-3 text-xs text-[#91A0B5]">Notes: {order.notes}</p>}<button type="button" onClick={() => downloadPurchaseOrder(order)} className="mr-2 mt-4 inline-flex items-center gap-2 rounded-lg border border-[#253244] px-4 py-2 text-sm"><ArrowDownToLine size={15}/> Purchase order PDF</button>{order.status === 'ordered' && <button type="button" onClick={() => cancelOrder(order)} className="mt-4 mr-2 rounded-lg border border-red-500/40 px-4 py-2 text-sm text-red-300 hover:bg-red-500/10">Cancel order</button>}
        {['ordered','partially_received'].includes(order.status) && <button onClick={() => setReceiveOrder(order)} className={`${primary} mt-4`}><ArrowDownToLine size={15}/> Receive stock</button>}</div>}
      </article>)}
    </section> : <section className="space-y-3">
      <div className="flex flex-wrap items-end gap-3"><label className="min-w-52 space-y-1 text-xs text-[#91A0B5]">Filter statement<select value={supplierFilter} onChange={(e) => setSupplierFilter(e.target.value)} className={input}><option value="">All suppliers</option>{suppliers.map((s) => <option value={s.id} key={s.id}>{s.name}</option>)}</select></label><p className="ml-auto text-sm text-[#91A0B5]">Balance shown as amount payable to supplier.</p><button type="button" disabled={!!error} onClick={() => downloadSupplierStatement(filteredLedger, selectedSupplier)} className={primary}><ArrowDownToLine size={15}/> Supplier statement PDF</button></div>
      <div className="overflow-x-auto rounded-xl border border-[#253244] bg-[#111A25]"><table className="w-full min-w-[650px] text-left text-sm"><thead className="bg-[#151F2B] text-xs uppercase text-[#91A0B5]"><tr><th className="p-3">Date</th><th className="p-3">Supplier</th><th className="p-3">Entry</th><th className="p-3">Debit / payment</th><th className="p-3">Credit / bill</th><th className="p-3">Payable balance</th></tr></thead><tbody className="divide-y divide-[#253244]">{filteredLedger.map(entry => {
        return <tr key={entry.id}><td className="p-3 text-xs text-[#91A0B5]">{new Date(entry.created_at).toLocaleString()}</td><td className="p-3">{entry.suppliers?.name || 'Supplier'}</td><td className="p-3 capitalize">{entry.entry_type}{entry.purchase_order_id && <span className="ml-1 text-xs text-[#91A0B5]">· PO</span>}</td><td className="p-3">{Number(entry.debit) ? currency(entry.debit) : '—'}</td><td className="p-3">{Number(entry.credit) ? currency(entry.credit) : '—'}</td><td className="p-3 font-medium">{currency(entry.balance)}</td></tr>;
      })}{!filteredLedger.length && <tr><td colSpan={6} className="p-10 text-center text-[#91A0B5]">No supplier ledger entries yet. Receive a purchase order to post a bill.</td></tr>}</tbody></table></div>
      <div className="grid gap-3 sm:grid-cols-2">{suppliers.map((supplier) => <article className={card} key={supplier.id}><p className="text-sm font-semibold">{supplier.name}</p><p className="mt-1 text-xs text-[#91A0B5]">Net payable</p><p className="mt-1 text-xl font-semibold">{currency(balances[supplier.id] || 0)}</p></article>)}</div>
    </section>}
    {orderForm && <PurchaseOrderForm suppliers={suppliers} products={products} onClose={() => setOrderForm(false)} onSaved={load}/>}
    {receiveOrder && <ReceiveForm order={receiveOrder} onClose={() => setReceiveOrder(null)} onSaved={load}/>}
    {paymentForm && <PaymentForm suppliers={suppliers} paymentSuppliers={allSuppliers} balances={balances} onClose={() => setPaymentForm(false)} onSaved={load}/>}
  </div>;
}

function Metric({ label, value, icon, detail }) { return <article className={card}><div className="flex items-center justify-between text-xs text-[#91A0B5]"><span>{label}</span><span className="text-[#FF9A45]">{icon}</span></div><p className="mt-2 text-2xl font-semibold">{value}</p>{detail && <p className="mt-1 text-[11px] text-[#91A0B5]">{detail}</p>}</article>; }
