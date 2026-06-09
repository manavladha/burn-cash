import type { APIRoute } from 'astro';
import { CATEGORIES } from '../../../lib/categories';
import { getBudgetsWithSpend } from '../../../lib/db';

const VALID_CATEGORIES = new Set(CATEGORIES.map(c => c.id));

// ── GET /api/budgets?month=YYYY-MM ────────────────────────────────────────

export const GET: APIRoute = async ({ url, locals }) => {
  const user = locals.user;
  if (!user) return json({ error: 'Unauthorized' }, 401);

  const env = locals.runtime.env;
  const now = new Date();
  const defaultMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  const month = url.searchParams.get('month') ?? defaultMonth;

  if (!/^\d{4}-\d{2}$/.test(month)) return json({ error: 'month must be YYYY-MM' }, 400);

  const budgets = await getBudgetsWithSpend(env.DB, user.id, month);
  return json(budgets);
};

// ── POST /api/budgets — upsert a budget for a category+month ──────────────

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

  const category     = String(body.category ?? '');
  const amount_paise = Number(body.amount_paise);
  const month        = String(body.month ?? '');

  if (!VALID_CATEGORIES.has(category)) return json({ error: 'Invalid category' }, 400);
  if (!Number.isInteger(amount_paise) || amount_paise <= 0) {
    return json({ error: 'amount_paise must be a positive integer' }, 400);
  }
  if (amount_paise > 10_00_00_000) return json({ error: 'Amount exceeds limit' }, 400);
  if (!/^\d{4}-\d{2}$/.test(month)) return json({ error: 'month must be YYYY-MM' }, 400);

  // Upsert — update amount if budget already exists for this category+month
  const result = await env.DB
    .prepare(`
      INSERT INTO budgets (user_id, category, amount_paise, month)
      VALUES (?, ?, ?, ?)
      ON CONFLICT(user_id, category, month)
      DO UPDATE SET amount_paise = excluded.amount_paise
    `)
    .bind(user.id, category, amount_paise, month)
    .run();

  return json({ ok: true, id: result.meta.last_row_id }, 201);
};

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}
