/** Calendar date in Asia/Karachi (matches reports “Today”). */
export function dateKeyPakistan(dateInput = new Date()) {
  const iso = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Karachi' }).format(new Date(dateInput));
  return iso;
}