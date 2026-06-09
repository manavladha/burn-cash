import type { APIRoute } from 'astro';
import { advanceNextDue } from '../../../../lib/billing';
import { todayISO } from '../../../../lib/format';

/**
 * POST /api/recurring/[id]/log
 *
 * 1. Creates an expense entry using today's date + the recurring's data.
 * 2. Advances next_due by one interval.
 * 3. Returns the new expense id + updated next_due.
 */
export const POST: APIRoute = async ({ params, locals }) => {
  const user = locals.user;
  if (!user) return json({ error: 'Unauthorized' }, 401);

  const id = parseInt(params.id ?? '', 10);
  if (!id || isNaN(id)) return json({ error: 'Invalid ID' }, 400);

  const env = locals.runtime.env;

  const rec = await env.DB
    .prepare(`
      SELECT id, amount_paise, category, bucket, note, frequency, next_due, active
      FROM recurring_expenses
      WHERE id = ? AND user_id = ?
    `)
    .bind(id, user.id)
    .first<{
      id: number;
      amount_paise: number;
      category: string;
      bucket: string;
      note: string | null;
      frequency: 'daily' | 'weekly' | 'monthly';
      next_due: string;
      active: number;
    }>();

  if (!rec)           return json({ error: 'Recurring item not found' }, 404);
  if (!rec.active)    return json({ error: 'Recurring item is paused' }, 400);

  const today    = todayISO();
  const nextDue  = advanceNextDue(rec.next_due, rec.frequency);

  // Create expense entry
  const expResult = await env.DB
    .prepare(`
      INSERT INTO expenses (user_id, amount_paise, category, bucket, note, expense_date)
      VALUES (?, ?, ?, ?, ?, ?)
    `)
    .bind(user.id, rec.amount_paise, rec.category, rec.bucket, rec.note, today)
    .run();

  // Advance next_due
  await env.DB
    .prepare('UPDATE recurring_expenses SET next_due = ? WHERE id = ?')
    .bind(nextDue, id)
    .run();

  return json({
    ok:          true,
    expense_id:  expResult.meta.last_row_id,
    next_due:    nextDue,
  });
};

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status, headers: { 'Content-Type': 'application/json' },
  });
}
