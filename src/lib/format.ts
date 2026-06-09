/** Format paise as INR — e.g. 150000 → "₹1,500" */
export function formatINR(paise: number): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(paise / 100);
}

/** Compact format — e.g. 100000000 → "₹1L", 1000000 → "₹10K" */
export function formatINRCompact(paise: number): string {
  const r = paise / 100;
  if (r >= 1_00_00_000) return `₹${(r / 1_00_00_000).toFixed(1)}Cr`;
  if (r >= 1_00_000)    return `₹${(r / 1_00_000).toFixed(1)}L`;
  if (r >= 10_000)      return `₹${(r / 1_000).toFixed(0)}K`;
  if (r >= 1_000)       return `₹${(r / 1_000).toFixed(1)}K`;
  return `₹${Math.round(r)}`;
}

/** Today as YYYY-MM-DD in local time */
export function todayISO(): string {
  const d = new Date();
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** Current month as YYYY-MM */
export function currentMonthISO(): string {
  const d = new Date();
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
}

/** "2025-06" → "June 2025" */
export function formatMonth(yearMonth: string): string {
  const [y, m] = yearMonth.split('-').map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString('en-IN', {
    month: 'long',
    year: 'numeric',
  });
}

/** "2025-06-08" → "8 Jun" */
export function formatDate(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
  });
}

function pad(n: number) {
  return String(n).padStart(2, '0');
}
