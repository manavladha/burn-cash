import type { APIRoute } from 'astro';
import { getEmis } from '../../../lib/db';

// ── GET /api/emis ─────────────────────────────────────────────────────────

export const GET: APIRoute = async ({ locals }) => {
  const user = locals.user;
  if (!user) return json({ error: 'Unauthorized' }, 401);
  const emis = await getEmis(locals.runtime.env.DB, user.id);
  return json(emis);
};

// ── POST /api/emis — create a new EMI ────────────────────────────────────

export const POST: APIRoute = async ({ request, locals }) => {
  const user = locals.user;
  if (!user) return json({ error: 'Unauthorized' }, 401);

  let body: Record<string, unknown>;
  try { body = await request.json(); }
  catch { return json({ error: 'Invalid request body' }, 400); }

  const name               = String(body.name ?? '').trim();
  const monthly_rupees     = Number(body.monthly_rupees);
  const total_installments = Number(body.total_installments);
  const paid_installments  = Number(body.paid_installments ?? 0);
  const start_date         = String(body.start_date ?? '');
  const card_id            = body.card_id != null ? Number(body.card_id) : null;

  const err = validate(name, monthly_rupees, total_installments, paid_installments, start_date);
  if (err) return json({ error: err }, 400);

  const monthly_paise = Math.round(monthly_rupees * 100);
  const total_paise   = monthly_paise * total_installments;

  if (card_id !== null) {
    const card = await locals.runtime.env.DB
      .prepare('SELECT id FROM credit_cards WHERE id = ? AND user_id = ?')
      .bind(card_id, user.id).first<{ id: number }>();
    if (!card) return json({ error: 'Card not found' }, 404);
  }

  const result = await locals.runtime.env.DB
    .prepare(`
      INSERT INTO emis (user_id, name, total_paise, monthly_paise, total_installments, paid_installments, start_date, card_id)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `)
    .bind(user.id, name, total_paise, monthly_paise, total_installments, paid_installments, start_date, card_id)
    .run();

  return json({ ok: true, id: result.meta.last_row_id }, 201);
};

function validate(
  name: string,
  monthlyRupees: number,
  totalInstallments: number,
  paidInstallments: number,
  startDate: string,
): string | null {
  if (!name)                                               return 'Name is required';
  if (name.length > 100)                                   return 'Name must be under 100 characters';
  if (!Number.isFinite(monthlyRupees) || monthlyRupees <= 0)
    return 'Monthly amount must be a positive number';
  if (!Number.isInteger(totalInstallments) || totalInstallments < 1)
    return 'Total installments must be at least 1';
  if (totalInstallments > 360)                             return 'Total installments cannot exceed 360';
  if (!Number.isInteger(paidInstallments) || paidInstallments < 0)
    return 'Paid installments must be 0 or more';
  if (paidInstallments >= totalInstallments)               return 'Paid installments must be less than total';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(startDate))             return 'start_date must be YYYY-MM-DD';
  return null;
}

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status, headers: { 'Content-Type': 'application/json' },
  });
}
