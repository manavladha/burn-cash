import type { APIRoute } from 'astro';
import { CATEGORIES } from '../../../lib/categories';
import { getRecurring } from '../../../lib/db';
import { todayISO } from '../../../lib/format';

const VALID_BUCKETS    = new Set(['need', 'want', 'hotm']);
const VALID_CATEGORIES = new Set(CATEGORIES.map(c => c.id));
const VALID_FREQUENCIES= new Set(['daily', 'weekly', 'monthly']);

// ── GET /api/recurring ────────────────────────────────────────────────────

export const GET: APIRoute = async ({ locals }) => {
  const user = locals.user;
  if (!user) return json({ error: 'Unauthorized' }, 401);
  const recurring = await getRecurring(locals.runtime.env.DB, user.id);
  return json(recurring);
};

// ── POST /api/recurring — create ──────────────────────────────────────────

export const POST: APIRoute = async ({ request, locals }) => {
  const user = locals.user;
  if (!user) return json({ error: 'Unauthorized' }, 401);

  let body: Record<string, unknown>;
  try { body = await request.json(); }
  catch { return json({ error: 'Invalid request body' }, 400); }

  const amount_rupees = Number(body.amount_rupees);
  const category      = String(body.category  ?? '');
  const bucket        = String(body.bucket    ?? '');
  const note          = body.note ? String(body.note).trim().slice(0, 200) : null;
  const frequency     = String(body.frequency ?? '');
  const next_due      = String(body.next_due  ?? todayISO());

  const err = validate(amount_rupees, category, bucket, frequency, next_due);
  if (err) return json({ error: err }, 400);

  const result = await locals.runtime.env.DB
    .prepare(`
      INSERT INTO recurring_expenses (user_id, amount_paise, category, bucket, note, frequency, next_due)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `)
    .bind(user.id, Math.round(amount_rupees * 100), category, bucket, note, frequency, next_due)
    .run();

  return json({ ok: true, id: result.meta.last_row_id }, 201);
};

function validate(
  amountRupees: number,
  category: string,
  bucket: string,
  frequency: string,
  nextDue: string,
): string | null {
  if (!Number.isFinite(amountRupees) || amountRupees <= 0) return 'Amount must be a positive number';
  if (amountRupees * 100 > 10_00_00_000)                   return 'Amount exceeds limit';
  if (!VALID_CATEGORIES.has(category))                     return 'Invalid category';
  if (!VALID_BUCKETS.has(bucket))                          return 'bucket must be need, want, or hotm';
  if (!VALID_FREQUENCIES.has(frequency))                   return 'frequency must be daily, weekly, or monthly';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(nextDue))               return 'next_due must be YYYY-MM-DD';
  return null;
}

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status, headers: { 'Content-Type': 'application/json' },
  });
}
