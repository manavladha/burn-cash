import type { APIRoute } from 'astro';
import { CATEGORIES } from '../../../lib/categories';

const VALID_BUCKETS    = new Set(['need', 'want', 'hotm']);
const VALID_CATEGORIES = new Set(CATEGORIES.map(c => c.id));

// ── PUT /api/expenses/[id] — update an expense ────────────────────────────

export const PUT: APIRoute = async ({ params, request, locals }) => {
  const user = locals.user;
  if (!user) return json({ error: 'Unauthorized' }, 401);

  const id = parseInt(params.id ?? '', 10);
  if (!id || isNaN(id)) return json({ error: 'Invalid ID' }, 400);

  const env = locals.runtime.env;

  const existing = await env.DB
    .prepare('SELECT id FROM expenses WHERE id = ? AND user_id = ?')
    .bind(id, user.id)
    .first<{ id: number }>();
  if (!existing) return json({ error: 'Expense not found' }, 404);

  let body: Record<string, unknown>;
  try { body = await request.json(); }
  catch { return json({ error: 'Invalid request body' }, 400); }

  const amount_paise  = Number(body.amount_paise);
  const bucket        = String(body.bucket   ?? '');
  const category      = String(body.category ?? '');
  const note          = body.note ? String(body.note).trim().slice(0, 200) : null;
  const expense_date  = String(body.expense_date ?? '');
  const card_id       = body.card_id != null ? Number(body.card_id) : null;

  if (!Number.isInteger(amount_paise) || amount_paise <= 0)
    return json({ error: 'Amount must be a positive integer (in paise)' }, 400);
  if (amount_paise > 10_00_00_000)
    return json({ error: 'Amount exceeds limit' }, 400);
  if (!VALID_BUCKETS.has(bucket))
    return json({ error: 'bucket must be need, want, or hotm' }, 400);
  if (!VALID_CATEGORIES.has(category))
    return json({ error: 'Invalid category' }, 400);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(expense_date))
    return json({ error: 'expense_date must be YYYY-MM-DD' }, 400);
  if (card_id !== null) {
    if (!Number.isInteger(card_id) || card_id <= 0)
      return json({ error: 'Invalid card_id' }, 400);
    const card = await env.DB
      .prepare('SELECT id FROM credit_cards WHERE id = ? AND user_id = ?')
      .bind(card_id, user.id).first<{ id: number }>();
    if (!card) return json({ error: 'Card not found' }, 404);
  }

  await env.DB
    .prepare(`
      UPDATE expenses
      SET amount_paise = ?, bucket = ?, category = ?, note = ?, expense_date = ?, card_id = ?
      WHERE id = ?
    `)
    .bind(amount_paise, bucket, category, note, expense_date, card_id, id)
    .run();

  return json({ ok: true });
};

// ── DELETE /api/expenses/[id] ─────────────────────────────────────────────

export const DELETE: APIRoute = async ({ params, locals }) => {
  const user = locals.user;
  if (!user) return json({ error: 'Unauthorized' }, 401);

  const id = parseInt(params.id ?? '', 10);
  if (!id || isNaN(id)) return json({ error: 'Invalid ID' }, 400);

  const existing = await locals.runtime.env.DB
    .prepare('SELECT id FROM expenses WHERE id = ? AND user_id = ?')
    .bind(id, user.id).first<{ id: number }>();
  if (!existing) return json({ error: 'Expense not found' }, 404);

  await locals.runtime.env.DB
    .prepare('DELETE FROM expenses WHERE id = ?')
    .bind(id).run();

  return json({ ok: true });
};

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status, headers: { 'Content-Type': 'application/json' },
  });
}
