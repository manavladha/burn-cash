import type { APIRoute } from 'astro';
import { CATEGORIES } from '../../../lib/categories';
import { getRecentExpenses, getExpenses } from '../../../lib/db';

const VALID_BUCKETS = ['need', 'want', 'hotm'] as const;
const VALID_CATEGORIES = new Set(CATEGORIES.map(c => c.id));

// ── POST /api/expenses — create a new expense ──────────────────────────────

export const POST: APIRoute = async ({ request, locals }) => {
  const user = locals.user;
  if (!user) return json({ error: 'Unauthorized' }, 401);

  const env = locals.runtime.env;

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return json({ error: 'Invalid request body' }, 400);
  }

  const amount_paise = Number(body.amount_paise);
  const bucket       = String(body.bucket ?? '');
  const category     = String(body.category ?? '');
  const note         = body.note ? String(body.note).trim().slice(0, 200) : null;
  const expense_date = String(body.expense_date ?? '');
  const card_id      = body.card_id != null ? Number(body.card_id) : null;

  // Validate
  if (!Number.isInteger(amount_paise) || amount_paise <= 0) {
    return json({ error: 'Amount must be a positive integer (in paise)' }, 400);
  }
  if (amount_paise > 10_00_00_000) { // ₹1 crore cap
    return json({ error: 'Amount exceeds limit' }, 400);
  }
  if (!(VALID_BUCKETS as readonly string[]).includes(bucket)) {
    return json({ error: 'bucket must be need, want, or hotm' }, 400);
  }
  if (!VALID_CATEGORIES.has(category)) {
    return json({ error: 'Invalid category' }, 400);
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(expense_date)) {
    return json({ error: 'expense_date must be YYYY-MM-DD' }, 400);
  }
  if (card_id !== null) {
    if (!Number.isInteger(card_id) || card_id <= 0) {
      return json({ error: 'Invalid card_id' }, 400);
    }
    // Verify card belongs to this user
    const card = await env.DB
      .prepare('SELECT id FROM credit_cards WHERE id = ? AND user_id = ?')
      .bind(card_id, user.id)
      .first<{ id: number }>();
    if (!card) return json({ error: 'Card not found' }, 404);
  }

  // Optional split participants
  const rawParticipants = Array.isArray(body.split_participants) ? body.split_participants : [];
  const participants: { name: string; amount_paise: number }[] = [];
  for (const p of rawParticipants) {
    const name  = String((p as Record<string, unknown>).name ?? '').trim();
    const amt   = Number((p as Record<string, unknown>).amount_paise);
    if (name && Number.isInteger(amt) && amt > 0) {
      participants.push({ name, amount_paise: amt });
    }
  }

  // Insert expense
  const expResult = await env.DB
    .prepare(
      'INSERT INTO expenses (user_id, amount_paise, category, bucket, note, expense_date, card_id) VALUES (?, ?, ?, ?, ?, ?, ?)',
    )
    .bind(user.id, amount_paise, category, bucket, note, expense_date, card_id)
    .run();

  const expenseId = expResult.meta.last_row_id as number;

  // If split participants provided, create a split record atomically
  let splitId: number | null = null;
  if (participants.length > 0) {
    const splitResult = await env.DB
      .prepare('INSERT INTO splits (user_id, title, total_paise, split_date) VALUES (?, ?, ?, ?)')
      .bind(user.id, note || category, amount_paise, expense_date)
      .run();
    splitId = splitResult.meta.last_row_id as number;

    await env.DB.batch(
      participants.map(p =>
        env.DB
          .prepare('INSERT INTO split_participants (split_id, name, amount_paise) VALUES (?, ?, ?)')
          .bind(splitId, p.name, p.amount_paise)
      )
    );
  }

  return json({ ok: true, id: expenseId, split_id: splitId }, 201);
};

// ── GET /api/expenses — list expenses ─────────────────────────────────────
// Query params: ?month=YYYY-MM  (defaults to current month)

export const GET: APIRoute = async ({ url, locals }) => {
  const user = locals.user;
  if (!user) return json({ error: 'Unauthorized' }, 401);

  const env = locals.runtime.env;
  const now = new Date();
  const defaultMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  const month = url.searchParams.get('month') ?? defaultMonth;

  if (!/^\d{4}-\d{2}$/.test(month)) {
    return json({ error: 'month must be YYYY-MM' }, 400);
  }

  const expenses = await getExpenses(env.DB, user.id, month);
  return json(expenses);
};

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}
