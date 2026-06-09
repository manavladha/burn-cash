import type { APIRoute } from 'astro';

// ── PUT /api/emis/[id] — update an EMI ───────────────────────────────────

export const PUT: APIRoute = async ({ params, request, locals }) => {
  const user = locals.user;
  if (!user) return json({ error: 'Unauthorized' }, 401);

  const id = parseInt(params.id ?? '', 10);
  if (!id || isNaN(id)) return json({ error: 'Invalid ID' }, 400);

  const existing = await locals.runtime.env.DB
    .prepare('SELECT id FROM emis WHERE id = ? AND user_id = ?')
    .bind(id, user.id).first<{ id: number }>();
  if (!existing) return json({ error: 'EMI not found' }, 404);

  let body: Record<string, unknown>;
  try { body = await request.json(); }
  catch { return json({ error: 'Invalid request body' }, 400); }

  const name               = String(body.name ?? '').trim();
  const monthly_rupees     = Number(body.monthly_rupees);
  const total_installments = Number(body.total_installments);
  const paid_installments  = Number(body.paid_installments ?? 0);
  const start_date         = String(body.start_date ?? '');
  const card_id            = body.card_id != null ? Number(body.card_id) : null;

  if (!name)                                                    return json({ error: 'Name is required' }, 400);
  if (!Number.isFinite(monthly_rupees) || monthly_rupees <= 0)  return json({ error: 'Invalid monthly amount' }, 400);
  if (!Number.isInteger(total_installments) || total_installments < 1) return json({ error: 'Invalid total installments' }, 400);
  if (!Number.isInteger(paid_installments) || paid_installments < 0)   return json({ error: 'Invalid paid installments' }, 400);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(start_date))                 return json({ error: 'Invalid start date' }, 400);

  const monthly_paise = Math.round(monthly_rupees * 100);
  const total_paise   = monthly_paise * total_installments;

  await locals.runtime.env.DB
    .prepare(`
      UPDATE emis
      SET name = ?, total_paise = ?, monthly_paise = ?,
          total_installments = ?, paid_installments = ?, start_date = ?, card_id = ?
      WHERE id = ?
    `)
    .bind(name, total_paise, monthly_paise, total_installments, paid_installments, start_date, card_id, id)
    .run();

  return json({ ok: true });
};

// ── DELETE /api/emis/[id] ─────────────────────────────────────────────────

export const DELETE: APIRoute = async ({ params, locals }) => {
  const user = locals.user;
  if (!user) return json({ error: 'Unauthorized' }, 401);

  const id = parseInt(params.id ?? '', 10);
  if (!id || isNaN(id)) return json({ error: 'Invalid ID' }, 400);

  const existing = await locals.runtime.env.DB
    .prepare('SELECT id FROM emis WHERE id = ? AND user_id = ?')
    .bind(id, user.id).first<{ id: number }>();
  if (!existing) return json({ error: 'EMI not found' }, 404);

  await locals.runtime.env.DB
    .prepare('DELETE FROM emis WHERE id = ?')
    .bind(id).run();

  return json({ ok: true });
};

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status, headers: { 'Content-Type': 'application/json' },
  });
}
