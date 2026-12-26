const toCents = (n) => Math.round(Number(n) * 100);
const fromCents = (c) => c / 100;

/**
 * Adds a running balance to ledger rows that are already ordered oldest first.
 * Positive balance = customer owes money. Negative = advance credit held for the customer.
 */
export function withRunningBalance(rows) {
  let balance = 0;
  return rows.map((row) => {
    balance = fromCents(toCents(balance) + toCents(row.debit) - toCents(row.credit));
    return { ...row, balance };
  });
}
