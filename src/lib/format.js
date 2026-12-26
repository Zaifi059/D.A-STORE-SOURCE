export const formatPKR = (amount) =>
  `Rs. ${Number(amount ?? 0).toLocaleString('en-PK', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;

export const formatPKRLedger = (amount) =>
  `Rs. ${Number(amount ?? 0).toLocaleString('en-PK', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
