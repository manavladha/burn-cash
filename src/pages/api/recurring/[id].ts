import type { APIRoute } from 'astro';
import { CATEGORIES } from '../../../lib/categories';
import { todayISO } from '../../../lib/format';

const VALID_BUCKETS    = new Set(['need', 'want', 'hotm']);
const VALID_CATEGORIES = new Set(CATEGORIES.map(c => c.id));
const VALID_FREQUENCIES= new Set(['daily', 'weekly', 'monthly']);

// ── PUT /api/recurring/[id] — update ─────────────────────────────────────

export const PUT: APIRoute = async ({ params, request, locals }) => {
  const user = locals.user;
  if (!user) return json({ error: 'Unauthorized' }, 401);

  const id = parseInt(params.id ?? '', 10);
  if (!id || isNaN(id)) return json({ error: 'Invalid ID' }, 400);

  const existing = await locals.runtime.env.DB
    .prepare('SELECT id FROM recurring_expenses WHERE id = ? AND user_id = ?')
    .bind(id, user.id).first<{ id: number }>();
  if (!existing) return json({ error: 'Not found' }, 404);

  let body: Record<string, unknown>;
  try { body = await request.json(); }
  catch { return json({ error: 'Invalid request body' }, 400); }

  const amount_rupees = Number(body.amount_rupees);
  const category      = String(body.category  ?? '');
  const bucket        = String(body.bucket    ?? '');
  const note          = body.note ? String(body.note).trim().slice(0, 200) : null;
  const frequency     = String(body.frequency ?? '');
  const next_due      = String(body.next_due  ?? todayISO());
  const active        = body.active === false ? 0 : 1;

  if (!Number.isFinite(amount_rupees) || amount_rupees <= 0) return json({ error: 'Invalid amount' }, 400);
  if (!VALID_CATEGORIES.has(category))  return json({ error: 'Invalid category' }, 400);
  if (!VALID_BUCKETS.has(bucket))       return json({ error: 'Invalid bucket' }, 400);
  if (!VALID_FREQUENCIES.has(frequency))return json({ error: 'Invalid frequency' }, 400);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(next_due)) return json({ error: 'Invalid next_due' }, 400);

  await locals.runtime.env.DB
    .prepare(`
      UPDATE recurring_expenses
      SET amount_paise = ?, category = ?, bucket = ?, note = ?, frequency = ?, next_due = ?, active = ?
      WHERE id = ?
    `)
    .bind(Math.round(amount_rupees * 100), category, bucket, note, frequency, next_due, active, id)
    .run();

  return json({ ok: true });
};

// ── DELETE /api/recurring/[id] ────────────────────────────────────────────

export const DELETE: APIRoute = async ({ params, locals }) => {
  const user = locals.user;
  if (!user) return json({ error: 'Unauthorized' }, 401);

  const id = parseInt(params.id ?? '', 10);
  if (!id || isNaN(id)) return json({ error: 'Invalid ID' }, 400);

  const existing = await locals.runtime.env.DB
    .prepare('SELECT id FROM recurring_expenses WHERE id = ? AND user_id = ?')
    .bind(id, user.id).first<{ id: number }>();
  if (!existing) return json({ error: 'Not found' }, 404);

  await locals.runtime.env.DB
    .prepare('DELETE FROM recurring_expenses WHERE id = ?')
    .bind(id).run();

  return json({ ok: true });
};

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status, headers: { 'Content-Type': 'application/json' },
  });
}
