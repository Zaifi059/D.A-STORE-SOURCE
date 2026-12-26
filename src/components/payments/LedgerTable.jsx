import { useEffect, useMemo, useState } from 'react';
import { Printer } from 'lucide-react';
import StoreMark from '../StoreMark';
import { supabase } from '../../lib/supabase';
import { formatPKR, formatPKRLedger } from '../../lib/format';
import { withRunningBalance } from '../../lib/ledger';

/** Immutable customer ledger with a running balance. Printable as a statement. */
export default function LedgerTable({ customer, refreshKey, summary }) {
  const [rows, setRows] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const { data, error: err } = await supabase
          .from('customer_ledger')
          .select('id, seq, entry_type, description, debit, credit, created_at')
          .eq('customer_id', customer.id)
          .order('seq', { ascending: true });
        if (!active) return;
        if (err) setError(err.message);
        else setRows(data ?? []);
      } catch (loadError) {
        if (active) setError(loadError.message || 'Could not load ledger.');
      }
    })();
    return () => { active = false; };
  }, [customer.id, refreshKey]);

  const withBalance = useMemo(() => withRunningBalance(rows ?? []), [rows]);

  if (error) return <p className="text-sm text-red-400">{error}</p>;
  if (rows === null) return <p role="status" className="text-sm text-[#91A0B5]">Loading ledger…</p>;

  return (
    <section className="space-y-3">
      <div className="flex items-center justify-between gap-3">
        <h3 className="text-sm font-semibold">Customer ledger</h3>
        <button onClick={() => window.print()} className="flex items-center gap-1.5 rounded-lg border border-[#253244] px-3 py-1.5 text-xs transition hover:border-[#FF7818] hover:text-[#FF9A45]">
          <Printer className="h-3.5 w-3.5" /> Print statement
        </button>
      </div>

      <div id="statement-print" className="overflow-x-auto rounded-xl border border-[#253244] bg-[#111A25]">
        <div className="hidden p-4 print:block">
          <div className="flex items-center gap-2">
            <StoreMark className="h-9" />
            <p className="text-lg font-bold">D.A STORE — Customer statement</p>
          </div>
          <p>{customer.full_name} ({customer.customer_code}) · {customer.phone}</p>
          {summary && <p>{summary.outstanding < 0 ? 'Advance held' : 'Customer owes'}: {formatPKR(Math.abs(summary.outstanding))}</p>}
        </div>
        <table className="w-full min-w-[620px] text-left text-sm">
          <thead className="bg-[#151F2B] text-xs uppercase tracking-wide text-[#91A0B5]">
            <tr><th className="p-2">Date</th><th className="p-2">Type</th><th className="p-2">Description</th><th className="p-2 text-right">Added to account</th><th className="p-2 text-right">Received</th><th className="p-2 text-right">Balance</th></tr>
          </thead>
          <tbody className="divide-y divide-[#253244]">
            {withBalance.map((r) => (
              <tr key={r.id}>
                <td className="p-2 text-[#91A0B5]">{new Date(r.created_at).toLocaleString('en-PK', { dateStyle: 'medium', timeStyle: 'short' })}</td>
                <td className="p-2 capitalize text-[#91A0B5]">{r.entry_type.replace('_', ' ')}</td>
                <td className="p-2">{r.description}</td>
                <td className="p-2 text-right">{Number(r.debit) ? formatPKRLedger(r.debit) : '—'}</td>
                <td className="p-2 text-right">{Number(r.credit) ? formatPKRLedger(r.credit) : '—'}</td>
                <td className="p-2 text-right font-semibold">{formatPKRLedger(Math.abs(r.balance))} {r.balance < 0 ? 'advance' : r.balance > 0 ? 'due' : ''}</td>
              </tr>
            ))}
            {withBalance.length === 0 && <tr><td colSpan={6} className="p-6 text-center text-[#91A0B5]">No transactions yet.</td></tr>}
          </tbody>
        </table>
      </div>
    </section>
  );
}
