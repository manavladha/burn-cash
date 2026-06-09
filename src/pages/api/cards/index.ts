import type { APIRoute } from 'astro';
import { getCards } from '../../../lib/db';

// ── GET /api/cards — list user's cards ────────────────────────────────────

export const GET: APIRoute = async ({ locals }) => {
  const user = locals.user;
  if (!user) return json({ error: 'Unauthorized' }, 401);

  const cards = await getCards(locals.runtime.env.DB, user.id);
  return json(cards);
};

// ── POST /api/cards — create a card ───────────────────────────────────────

export const POST: APIRoute = async ({ request, locals }) => {
  const user = locals.user;
  if (!user) return json({ error: 'Unauthorized' }, 401);

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return json({ error: 'Invalid request body' }, 400);
  }

  const name                = String(body.name ?? '').trim();
  const billing_day         = Number(body.billing_day);
  const due_day             = Number(body.due_day);
  const credit_limit_rupees = body.credit_limit_rupees != null ? Number(body.credit_limit_rupees) : null;

  const err = validate(name, billing_day, due_day, credit_limit_rupees);
  if (err) return json({ error: err }, 400);

  const credit_limit_paise = credit_limit_rupees != null
    ? Math.round(credit_limit_rupees * 100)
    : null;

  const result = await locals.runtime.env.DB
    .prepare(
      'INSERT INTO credit_cards (user_id, name, billing_day, due_day, credit_limit_paise) VALUES (?, ?, ?, ?, ?)',
    )
    .bind(user.id, name, billing_day, due_day, credit_limit_paise)
    .run();

  return json({ ok: true, id: result.meta.last_row_id }, 201);
};

function validate(
  name: string,
  billingDay: number,
  dueDay: number,
  limitRupees: number | null,
): string | null {
  if (!name || name.length < 1)   return 'Card name is required';
  if (name.length > 50)           return 'Card name must be under 50 characters';
  if (!Number.isInteger(billingDay) || billingDay < 1 || billingDay > 31)
    return 'billing_day must be 1–31';
  if (!Number.isInteger(dueDay) || dueDay < 1 || dueDay > 31)
    return 'due_day must be 1–31';
  if (limitRupees != null && (!Number.isFinite(limitRupees) || limitRupees <= 0))
    return 'credit_limit_rupees must be a positive number';
  return null;
}

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}
