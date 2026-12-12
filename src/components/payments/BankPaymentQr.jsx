import { useEffect, useState } from 'react';
import { buildRaastP2PPayload } from '../../lib/raastQr';
import { createQrDataUrl } from '../../lib/qrCode';
import { formatPKR } from '../../lib/format';

export default function BankPaymentQr({ account, amount, reference, compact = false }) {
  const [image, setImage] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    setImage(''); setError('');
    if (!account?.iban || !Number.isFinite(Number(amount)) || Number(amount) <= 0) return () => { active = false; };
    try {
      const payload = buildRaastP2PPayload({ iban: account.iban, amount, reference });
      createQrDataUrl(payload, { width: 384 })
        .then((data) => { if (active) setImage(data); })
        .catch(() => { if (active) setError('Could not generate this payment QR. Check the saved IBAN.'); });
    } catch (qrError) {
      setError(qrError.message || 'Could not generate this payment QR.');
    }
    return () => { active = false; };
  }, [account?.iban, amount, reference]);

  if (!account) return <p className="text-xs text-amber-300">Add an active payment account to generate a bank QR.</p>;
  if (!Number.isFinite(Number(amount)) || Number(amount) <= 0) return <p className="text-xs text-amber-300">Enter a payment amount greater than zero to generate a bank QR.</p>;
  return <div className={`text-center ${compact ? 'space-y-1.5' : 'space-y-2'}`}>
    <p className="text-sm font-semibold">Bank payment QR</p>
    {image ? <img alt={`Bank payment QR for ${formatPKR(amount)}`} src={image} className={`mx-auto rounded-xl bg-white p-2 ${compact ? 'w-32' : 'w-full max-w-[240px]'}`} /> : error ? <p role="alert" className="text-xs text-red-300">{error}</p> : <div role="status" className={`mx-auto flex items-center justify-center rounded-xl bg-white/10 text-xs text-soft/50 ${compact ? 'h-32 w-32' : 'aspect-square w-full max-w-[240px]'}`}>Creating QR…</div>}
    {!error && <>
      <p className="text-xs font-semibold">Exact amount: {formatPKR(amount)}</p>
      <p className="text-[10px] leading-4 text-soft/50">Scan in a bank or wallet app. Confirm the account title before paying. This QR expires in 7 days; payment needs manual verification.</p>
    </>}
  </div>;
}
