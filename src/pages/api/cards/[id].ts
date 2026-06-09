import type { APIRoute } from 'astro';

// ── PUT /api/cards/[id] — update a card ───────────────────────────────────

export const PUT: APIRoute = async ({ params, request, locals }) => {
  const user = locals.user;
  if (!user) return json({ error: 'Unauthorized' }, 401);

  const id = parseInt(params.id ?? '', 10);
  if (!id || isNaN(id)) return json({ error: 'Invalid ID' }, 400);

  const existing = await locals.runtime.env.DB
    .prepare('SELECT id FROM credit_cards WHERE id = ? AND user_id = ?')
    .bind(id, user.id)
    .first<{ id: number }>();
  if (!existing) return json({ error: 'Card not found' }, 404);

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

  await locals.runtime.env.DB
    .prepare(
      'UPDATE credit_cards SET name = ?, billing_day = ?, due_day = ?, credit_limit_paise = ? WHERE id = ?',
    )
    .bind(name, billing_day, due_day, credit_limit_paise, id)
    .run();

  return json({ ok: true });
};

// ── DELETE /api/cards/[id] ────────────────────────────────────────────────

export const DELETE: APIRoute = async ({ params, locals }) => {
  const user = locals.user;
  if (!user) return json({ error: 'Unauthorized' }, 401);

  const id = parseInt(params.id ?? '', 10);
  if (!id || isNaN(id)) return json({ error: 'Invalid ID' }, 400);

  const existing = await locals.runtime.env.DB
    .prepare('SELECT id FROM credit_cards WHERE id = ? AND user_id = ?')
    .bind(id, user.id)
    .first<{ id: number }>();
  if (!existing) return json({ error: 'Card not found' }, 404);

  await locals.runtime.env.DB
    .prepare('DELETE FROM credit_cards WHERE id = ?')
    .bind(id)
    .run();

  return json({ ok: true });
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
