import type { D1Database } from '@cloudflare/workers-types';

// ── Credit card types & queries ───────────────────────────────────────────

export interface CreditCard {
  id:                 number;
  name:               string;
  billing_day:        number;
  due_day:            number;
  credit_limit_paise: number | null;
}

/** All credit cards for a user, ordered by creation time */
export async function getCards(db: D1Database, userId: number): Promise<CreditCard[]> {
  const result = await db
    .prepare(
      'SELECT id, name, billing_day, due_day, credit_limit_paise FROM credit_cards WHERE user_id = ? ORDER BY created_at',
    )
    .bind(userId)
    .all<CreditCard>();
  return result.results;
}

/** Total paise charged to a card in a date range (inclusive) */
export async function getCardCycleSpend(
  db:         D1Database,
  userId:     number,
  cardId:     number,
  cycleStart: string,   // YYYY-MM-DD
  cycleEnd:   string,   // YYYY-MM-DD
): Promise<number> {
  const row = await db
    .prepare(
      'SELECT COALESCE(SUM(amount_paise), 0) AS total FROM expenses WHERE user_id = ? AND card_id = ? AND expense_date >= ? AND expense_date <= ?',
    )
    .bind(userId, cardId, cycleStart, cycleEnd)
    .first<{ total: number }>();
  return row?.total ?? 0;
}

// ── Expense types & queries ───────────────────────────────────────────────

export interface ExpenseRow {
  id:           number;
  amount_paise: number;
  category:     string;
  bucket:       'need' | 'want' | 'hotm';
  note:         string | null;
  expense_date: string;
  card_id:      number | null;
}

export interface BucketTotals {
  need: number;
  want: number;
  hotm: number;
}

/** Total paise spent in a given month (YYYY-MM) */
export async function getMonthTotal(
  db: D1Database,
  userId: number,
  month: string,
): Promise<number> {
  const row = await db
    .prepare(
      'SELECT COALESCE(SUM(amount_paise), 0) AS total FROM expenses WHERE user_id = ? AND expense_date LIKE ?',
    )
    .bind(userId, `${month}-%`)
    .first<{ total: number }>();
  return row?.total ?? 0;
}

/** Paise per bucket for a given month */
export async function getBucketTotals(
  db: D1Database,
  userId: number,
  month: string,
): Promise<BucketTotals> {
  const result = await db
    .prepare(
      'SELECT bucket, COALESCE(SUM(amount_paise), 0) AS total FROM expenses WHERE user_id = ? AND expense_date LIKE ? GROUP BY bucket',
    )
    .bind(userId, `${month}-%`)
    .all<{ bucket: string; total: number }>();

  const totals: BucketTotals = { need: 0, want: 0, hotm: 0 };
  for (const row of result.results) {
    if (row.bucket === 'need')  totals.need  = row.total;
    if (row.bucket === 'want')  totals.want  = row.total;
    if (row.bucket === 'hotm')  totals.hotm  = row.total;
  }
  return totals;
}

// ── Budget types & queries ────────────────────────────────────────────────

export interface BudgetWithSpend {
  id: number;
  category: string;
  budget_paise: number;
  spent_paise: number;
}

export interface CategorySpend {
  category: string;
  spent_paise: number;
}

/**
 * All budgets for a user in a month, joined with their actual spend.
 * Sorted by % used descending (most over-budget first).
 */
export async function getBudgetsWithSpend(
  db: D1Database,
  userId: number,
  month: string,
): Promise<BudgetWithSpend[]> {
  const result = await db
    .prepare(`
      SELECT
        b.id,
        b.category,
        b.amount_paise AS budget_paise,
        COALESCE(SUM(e.amount_paise), 0) AS spent_paise
      FROM budgets b
      LEFT JOIN expenses e
        ON  e.user_id   = b.user_id
        AND e.category  = b.category
        AND e.expense_date LIKE ?
      WHERE b.user_id = ? AND b.month = ?
      GROUP BY b.id, b.category, b.amount_paise
      ORDER BY CAST(COALESCE(SUM(e.amount_paise), 0) AS REAL) / b.amount_paise DESC
    `)
    .bind(`${month}-%`, userId, month)
    .all<BudgetWithSpend>();
  return result.results;
}

/**
 * Categories that have expenses this month but no budget set.
 * Sorted by spend descending.
 */
export async function getUnbudgetedSpend(
  db: D1Database,
  userId: number,
  month: string,
): Promise<CategorySpend[]> {
  const result = await db
    .prepare(`
      SELECT e.category, COALESCE(SUM(e.amount_paise), 0) AS spent_paise
      FROM expenses e
      WHERE e.user_id = ? AND e.expense_date LIKE ?
        AND NOT EXISTS (
          SELECT 1 FROM budgets b
          WHERE b.user_id = e.user_id
            AND b.category = e.category
            AND b.month = ?
        )
      GROUP BY e.category
      ORDER BY SUM(e.amount_paise) DESC
    `)
    .bind(userId, `${month}-%`, month)
    .all<CategorySpend>();
  return result.results;
}

// ── EMI types & queries ───────────────────────────────────────────────────

export interface EmiRow {
  id:                  number;
  name:                string;
  total_paise:         number;
  monthly_paise:       number;
  total_installments:  number;
  paid_installments:   number;
  start_date:          string;  // YYYY-MM-DD
  card_id:             number | null;
  card_name:           string | null;
}

/**
 * All EMIs for a user.
 * Active ones (paid < total) sorted by start_date ASC, completed ones after.
 */
export async function getEmis(db: D1Database, userId: number): Promise<EmiRow[]> {
  const result = await db
    .prepare(`
      SELECT
        e.id, e.name, e.total_paise, e.monthly_paise,
        e.total_installments, e.paid_installments, e.start_date, e.card_id,
        c.name AS card_name
      FROM emis e
      LEFT JOIN credit_cards c ON c.id = e.card_id
      WHERE e.user_id = ?
      ORDER BY (e.paid_installments >= e.total_installments) ASC, e.start_date ASC
    `)
    .bind(userId)
    .all<EmiRow>();
  return result.results;
}

/** Count and total monthly commitment of active EMIs */
export async function getActiveEmiSummary(
  db: D1Database,
  userId: number,
): Promise<{ count: number; monthly_paise: number }> {
  const row = await db
    .prepare(`
      SELECT COUNT(*) AS count, COALESCE(SUM(monthly_paise), 0) AS monthly_paise
      FROM emis
      WHERE user_id = ? AND paid_installments < total_installments
    `)
    .bind(userId)
    .first<{ count: number; monthly_paise: number }>();
  return { count: row?.count ?? 0, monthly_paise: row?.monthly_paise ?? 0 };
}

// ── Recurring expense types & queries ────────────────────────────────────

export interface RecurringRow {
  id:          number;
  amount_paise:number;
  category:    string;
  bucket:      'need' | 'want' | 'hotm';
  note:        string | null;
  frequency:   'daily' | 'weekly' | 'monthly';
  next_due:    string;  // YYYY-MM-DD
  active:      number;  // 1 = active, 0 = paused
}

/**
 * All recurring expenses for a user.
 * Active ones first (sorted by next_due), paused ones after.
 */
export async function getRecurring(db: D1Database, userId: number): Promise<RecurringRow[]> {
  const result = await db
    .prepare(`
      SELECT id, amount_paise, category, bucket, note, frequency, next_due, active
      FROM recurring_expenses
      WHERE user_id = ?
      ORDER BY active DESC, next_due ASC
    `)
    .bind(userId)
    .all<RecurringRow>();
  return result.results;
}

/**
 * Active recurring expenses due on or before today.
 * Used for the dashboard "Log these" section.
 */
export async function getDueRecurring(
  db: D1Database,
  userId: number,
  today: string,  // YYYY-MM-DD
): Promise<RecurringRow[]> {
  const result = await db
    .prepare(`
      SELECT id, amount_paise, category, bucket, note, frequency, next_due, active
      FROM recurring_expenses
      WHERE user_id = ? AND active = 1 AND next_due <= ?
      ORDER BY next_due ASC
    `)
    .bind(userId, today)
    .all<RecurringRow>();
  return result.results;
}

// ── Split types & queries ─────────────────────────────────────────────────

export interface SplitParticipant {
  id:           number;
  split_id:     number;
  name:         string;
  amount_paise: number;
  settled_at:   number | null;  // unix timestamp, null = not settled
}

export interface SplitWithParticipants {
  id:           number;
  title:        string;
  total_paise:  number;
  split_date:   string;
  settled:      number;  // 0 = active, 1 = all settled
  participants: SplitParticipant[];
}

interface FlatSplitRow {
  split_id:     number;
  title:        string;
  total_paise:  number;
  split_date:   string;
  settled:      number;
  pid:          number | null;
  pname:        string | null;
  amount_paise: number | null;
  settled_at:   number | null;
}

/** All splits for a user with their participants, active first */
export async function getSplits(
  db: D1Database,
  userId: number,
): Promise<SplitWithParticipants[]> {
  const result = await db
    .prepare(`
      SELECT
        s.id AS split_id, s.title, s.total_paise, s.split_date, s.settled,
        sp.id AS pid, sp.name AS pname, sp.amount_paise, sp.settled_at
      FROM splits s
      LEFT JOIN split_participants sp ON sp.split_id = s.id
      WHERE s.user_id = ?
      ORDER BY s.settled ASC, s.created_at DESC, sp.id ASC
    `)
    .bind(userId)
    .all<FlatSplitRow>();

  const map = new Map<number, SplitWithParticipants>();
  for (const row of result.results) {
    if (!map.has(row.split_id)) {
      map.set(row.split_id, {
        id: row.split_id, title: row.title,
        total_paise: row.total_paise, split_date: row.split_date,
        settled: row.settled, participants: [],
      });
    }
    if (row.pid !== null) {
      map.get(row.split_id)!.participants.push({
        id: row.pid, split_id: row.split_id,
        name: row.pname ?? '', amount_paise: row.amount_paise ?? 0,
        settled_at: row.settled_at,
      });
    }
  }
  return Array.from(map.values());
}

/** Count + total paise still owed to the user across all splits */
export async function getUnsettledSplitSummary(
  db: D1Database,
  userId: number,
): Promise<{ count: number; total_paise: number }> {
  const row = await db
    .prepare(`
      SELECT COUNT(*) AS count, COALESCE(SUM(sp.amount_paise), 0) AS total_paise
      FROM split_participants sp
      JOIN splits s ON s.id = sp.split_id
      WHERE s.user_id = ? AND sp.settled_at IS NULL
    `)
    .bind(userId)
    .first<{ count: number; total_paise: number }>();
  return { count: row?.count ?? 0, total_paise: row?.total_paise ?? 0 };
}

// ── Expense row with card name (for Transactions page) ───────────────────

export interface ExpenseWithCard extends ExpenseRow {
  card_name: string | null;
}

/**
 * All expenses for a user in a given month (YYYY-MM), joined with card name.
 * Ordered newest first.
 */
export async function getExpenses(
  db: D1Database,
  userId: number,
  month: string,
): Promise<ExpenseWithCard[]> {
  const result = await db
    .prepare(`
      SELECT e.id, e.amount_paise, e.category, e.bucket, e.note,
             e.expense_date, e.card_id, c.name AS card_name
      FROM expenses e
      LEFT JOIN credit_cards c ON c.id = e.card_id
      WHERE e.user_id = ? AND e.expense_date LIKE ?
      ORDER BY e.expense_date DESC, e.created_at DESC
    `)
    .bind(userId, `${month}-%`)
    .all<ExpenseWithCard>();
  return result.results;
}

/** Most recent N expenses for a user */
export async function getRecentExpenses(
  db: D1Database,
  userId: number,
  limit = 15,
): Promise<ExpenseRow[]> {
  const result = await db
    .prepare(
      'SELECT id, amount_paise, category, bucket, note, expense_date, card_id FROM expenses WHERE user_id = ? ORDER BY expense_date DESC, created_at DESC LIMIT ?',
    )
    .bind(userId, limit)
    .all<ExpenseRow>();
  return result.results;
}

// ── Settings counts ───────────────────────────────────────────────────────

export interface SettingsCounts {
  cards:     number;
  emis:      number;  // active (paid < total)
  recurring: number;  // active
}

/** Three fast COUNT queries for the settings page badges */
export async function getSettingsCounts(
  db: D1Database,
  userId: number,
): Promise<SettingsCounts> {
  const [cards, emis, recurring] = await Promise.all([
    db.prepare('SELECT COUNT(*) AS n FROM credit_cards WHERE user_id = ?')
      .bind(userId).first<{ n: number }>(),
    db.prepare('SELECT COUNT(*) AS n FROM emis WHERE user_id = ? AND paid_installments < total_installments')
      .bind(userId).first<{ n: number }>(),
    db.prepare('SELECT COUNT(*) AS n FROM recurring_expenses WHERE user_id = ? AND active = 1')
      .bind(userId).first<{ n: number }>(),
  ]);
  return {
    cards:     cards?.n     ?? 0,
    emis:      emis?.n      ?? 0,
    recurring: recurring?.n ?? 0,
  };
}
