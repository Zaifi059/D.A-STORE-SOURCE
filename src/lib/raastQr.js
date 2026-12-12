const TLV = (tag, value) => `${tag}${String(value.length).padStart(2, '0')}${value}`;

export function normalizePakistaniIban(value) {
  return String(value ?? '').replaceAll(/\s/g, '').toUpperCase();
}

function isValidIban(iban) {
  if (!/^PK[A-Z0-9]{22}$/.test(iban)) return false;
  const rearranged = `${iban.slice(4)}${iban.slice(0, 4)}`;
  let remainder = 0;
  for (const character of rearranged) {
    const expanded = /[A-Z]/.test(character) ? String(character.charCodeAt(0) - 55) : character;
    for (const digit of expanded) remainder = (remainder * 10 + Number(digit)) % 97;
  }
  return remainder === 1;
}

function crc16CcittFalse(value) {
  let crc = 0xffff;
  for (const byte of new TextEncoder().encode(value)) {
    crc ^= byte << 8;
    for (let bit = 0; bit < 8; bit += 1) {
      crc = crc & 0x8000 ? (crc << 1) ^ 0x1021 : crc << 1;
      crc &= 0xffff;
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}

function formatAmount(amount) {
  const value = Number(amount);
  if (!Number.isFinite(value) || value <= 0) throw new Error('Payment QR amount must be greater than zero.');
  const normalized = value.toFixed(2).replace(/\.?0+$/, '');
  if (normalized.length > 10) throw new Error('Payment QR amount is too large.');
  return normalized;
}

function formatPakistanExpiry(date) {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Karachi', day: '2-digit', month: '2-digit', year: 'numeric',
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(date);
  const value = Object.fromEntries(parts.map(({ type, value: part }) => [type, part]));
  return `${value.day}${value.month}${value.year}${value.hour}${value.minute}`;
}

/** Build a fixed-amount Raast P2P QR payload for a Pakistani IBAN. */
export function buildRaastP2PPayload({ iban: rawIban, amount, reference = '', now = new Date(), expiresInDays = 7 }) {
  const iban = normalizePakistaniIban(rawIban);
  if (!isValidIban(iban)) throw new Error('Enter a valid Pakistani IBAN before creating a payment QR.');
  const expiryDate = new Date(now.getTime() + expiresInDays * 24 * 60 * 60 * 1000);
  if (!Number.isFinite(expiryDate.getTime())) throw new Error('Payment QR expiry is invalid.');

  // Raast P2P payload: version 02, dynamic initiation 12, account destination,
  // fixed PKR amount, expiry in Pakistan time, and CRC-16/CCITT-FALSE.
  let payload = TLV('00', '02') + TLV('01', '12') + TLV('02', '00') + TLV('04', iban);
  payload += TLV('05', formatAmount(amount));
  payload += TLV('06', String(reference).replace(/[^A-Za-z0-9 ._-]/g, '').slice(0, 30));
  payload += TLV('07', formatPakistanExpiry(expiryDate));
  payload += '10' + '04';
  return payload + crc16CcittFalse(payload);
}

