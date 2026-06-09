import type { APIRoute } from 'astro';
import { getSplits } from '../../../lib/db';

// ── GET /api/splits ───────────────────────────────────────────────────────

export const GET: APIRoute = async ({ locals }) => {
  const user = locals.user;
  if (!user) return json({ error: 'Unauthorized' }, 401);
  const splits = await getSplits(locals.runtime.env.DB, user.id);
  return json(splits);
};

// ── POST /api/splits — create split + participants atomically ─────────────

export const POST: APIRoute = async ({ request, locals }) => {
  const user = locals.user;
  if (!user) return json({ error: 'Unauthorized' }, 401);

  let body: Record<string, unknown>;
  try { body = await request.json(); }
  catch { return json({ error: 'Invalid request body' }, 400); }

  const title        = String(body.title      ?? '').trim();
  const total_paise  = Number(body.total_paise);
  const split_date   = String(body.split_date ?? '');
  const participants = Array.isArray(body.participants) ? body.participants : [];

  if (!title || title.length < 1)         return json({ error: 'Title is required' }, 400);
  if (title.length > 100)                 return json({ error: 'Title too long' }, 400);
  if (!Number.isInteger(total_paise) || total_paise <= 0)
    return json({ error: 'total_paise must be a positive integer' }, 400);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(split_date))
    return json({ error: 'split_date must be YYYY-MM-DD' }, 400);
  if (participants.length === 0)          return json({ error: 'At least one participant is required' }, 400);
  if (participants.length > 20)           return json({ error: 'Maximum 20 participants' }, 400);

  // Validate + normalise participants
  const parsed: { name: string; amount_paise: number }[] = [];
  for (const p of participants) {
    const name         = String((p as Record<string, unknown>).name ?? '').trim();
    const amount_paise = Number((p as Record<string, unknown>).amount_paise);
    if (!name)                                            return json({ error: 'Each participant needs a name' }, 400);
    if (!Number.isInteger(amount_paise) || amount_paise <= 0)
      return json({ error: `Invalid amount for ${name}` }, 400);
    parsed.push({ name, amount_paise });
  }

  const env = locals.runtime.env;

  // Insert split
  const splitResult = await env.DB
    .prepare('INSERT INTO splits (user_id, title, total_paise, split_date) VALUES (?, ?, ?, ?)')
    .bind(user.id, title, total_paise, split_date)
    .run();
  const splitId = splitResult.meta.last_row_id as number;

  // Batch-insert participants
  await env.DB.batch(
    parsed.map(p =>
      env.DB
        .prepare('INSERT INTO split_participants (split_id, name, amount_paise) VALUES (?, ?, ?)')
        .bind(splitId, p.name, p.amount_paise)
    )
  );

  return json({ ok: true, id: splitId }, 201);
};

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status, headers: { 'Content-Type': 'application/json' },
  });
}
