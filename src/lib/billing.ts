// ── Billing cycle + recurring schedule logic ──────────────────────────────

/**
 * Advance a next_due date by one recurrence interval.
 * Always advances from the current due date (preserves schedule).
 */
export function advanceNextDue(
  currentDue: string,
  frequency:  'daily' | 'weekly' | 'monthly',
): string {
  const [y, m, d] = currentDue.split('-').map(Number);
  let next: Date;
  switch (frequency) {
    case 'daily':   next = new Date(y, m - 1, d + 1); break;
    case 'weekly':  next = new Date(y, m - 1, d + 7); break;
    case 'monthly': next = new Date(y, m,     d);      break; // JS month overflow handles Feb 31 etc.
  }
  return dateToISO(next);
}

function pad(n: number) { return String(n).padStart(2, '0'); }

export function dateToISO(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export interface BillingCycle {
  start:       string;  // YYYY-MM-DD
  end:         string;  // YYYY-MM-DD
  daysElapsed: number;  // days from start up to and including today
  totalDays:   number;  // total days in cycle
}

/**
 * Given a billing_day (1–31) and today, return the current billing cycle.
 *
 * Rule: If today's date >= billing_day, cycle started this month.
 *       Otherwise, cycle started last month.
 * The cycle ends the day before the NEXT billing_day occurrence.
 *
 * Examples (billing_day = 5, today = Jun 8):
 *   start = Jun 5, end = Jul 4, elapsed = 4, total = 30
 *
 * Examples (billing_day = 15, today = Jun 8):
 *   start = May 15, end = Jun 14, elapsed = 25, total = 31
 */
export function getBillingCycle(billingDay: number, today: Date = new Date()): BillingCycle {
  const MS  = 1000 * 60 * 60 * 24;
  const y   = today.getFullYear();
  const m   = today.getMonth(); // 0-based
  const d   = today.getDate();

  let startD: Date, endD: Date;

  if (d >= billingDay) {
    // Cycle started this month
    startD = new Date(y, m, billingDay);
    // End = (billingDay - 1) of next month
    // new Date(y, m+1, 0) = last day of current month when billingDay=1
    endD = new Date(y, m + 1, billingDay - 1);
  } else {
    // Cycle started last month
    startD = new Date(y, m - 1, billingDay);
    endD   = new Date(y, m, billingDay - 1);
  }

  // Normalise to midnight
  const todayMid   = new Date(y, m, d);
  const totalDays  = Math.round((endD.getTime() - startD.getTime())   / MS) + 1;
  const daysElapsed= Math.round((todayMid.getTime() - startD.getTime()) / MS) + 1;

  return {
    start:        dateToISO(startD),
    end:          dateToISO(endD),
    daysElapsed:  Math.max(1, daysElapsed),
    totalDays:    Math.max(1, totalDays),
  };
}

/**
 * Project the end-of-cycle bill from current spend and elapsed days.
 * Returns 0 if no data to project from.
 */
export function projectBill(spentPaise: number, daysElapsed: number, totalDays: number): number {
  if (spentPaise <= 0 || daysElapsed <= 0) return 0;
  const dailyAvg = spentPaise / daysElapsed;
  return Math.round(dailyAvg * totalDays);
}

/**
 * Calculate the due date from the cycle end date and due_day.
 * Due day is relative to the statement date (billing_day of the month after cycle_end).
 * If due_day > billing_day → same month as statement.
 * If due_day <= billing_day → next month after statement.
 */
export function getDueDate(cycleEndISO: string, billingDay: number, dueDay: number): Date {
  const [cy, cm] = cycleEndISO.split('-').map(Number);
  // Statement generates on billing_day of the month after cycleEnd
  const statementMonth = cm; // month index 0-based = cm (ISO month - 1 + 1 for next)
  // cycle_end month is cm-1 (0-based), statement month = cm (0-based)
  // Simplified: statement is on billing_day of (cycleEnd month + 1)
  if (dueDay > billingDay) {
    return new Date(cy, cm, dueDay); // cm is already 0-based next month
  } else {
    return new Date(cy, cm + 1, dueDay);
  }
}

/** "Jun 1–30" or "May 15 – Jun 14" */
export function formatCycleDates(start: string, end: string): string {
  const [sy, sm, sd] = start.split('-').map(Number);
  const [ey, em, ed] = end.split('-').map(Number);
  const opts: Intl.DateTimeFormatOptions = { month: 'short', day: 'numeric' };
  const sStr = new Date(sy, sm - 1, sd).toLocaleDateString('en-IN', opts);
  const eStr = new Date(ey, em - 1, ed).toLocaleDateString('en-IN', opts);
  if (sm === em && sy === ey) {
    const sDay = String(sd);
    return `${new Date(sy, sm - 1, 1).toLocaleDateString('en-IN', { month: 'short' })} ${sDay}–${ed}`;
  }
  return `${sStr} – ${eStr}`;
}
