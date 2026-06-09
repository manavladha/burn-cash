import type { APIRoute } from 'astro';
import { todayISO } from '../../../../lib/format';

/**
 * POST /api/emis/[id]/pay
 * 1. Increments paid_installments (capped at total).
 * 2. Creates an expense entry so the payment appears in transaction history.
 */
export const POST: APIRoute = async ({ params, locals }) => {
  const user = locals.user;
  if (!user) return json({ error: 'Unauthorized' }, 401);

  const id = parseInt(params.id ?? '', 10);
  if (!id || isNaN(id)) return json({ error: 'Invalid ID' }, 400);

  const env = locals.runtime.env;

  const emi = await env.DB
    .prepare(`
      SELECT id, name, paid_installments, total_installments, monthly_paise, card_id
      FROM emis WHERE id = ? AND user_id = ?
    `)
    .bind(id, user.id)
    .first<{
      id: number;
      name: string;
      paid_installments: number;
      total_installments: number;
      monthly_paise: number;
      card_id: number | null;
    }>();

  if (!emi)                                              return json({ error: 'EMI not found' }, 404);
  if (emi.paid_installments >= emi.total_installments)   return json({ error: 'EMI is already complete' }, 400);

  const newPaid = emi.paid_installments + 1;
  const today   = todayISO();

  // Run both updates atomically
  await env.DB.batch([
    env.DB
      .prepare('UPDATE emis SET paid_installments = paid_installments + 1 WHERE id = ?')
      .bind(id),
    env.DB
      .prepare(`
        INSERT INTO expenses (user_id, amount_paise, category, bucket, note, expense_date, card_id)
        VALUES (?, ?, 'emi', 'need', ?, ?, ?)
      `)
      .bind(
        user.id,
        emi.monthly_paise,
        `${emi.name} — EMI #${newPaid}`,
        today,
        emi.card_id,
      ),
  ]);

  return json({
    ok:                true,
    paid_installments: newPaid,
    complete:          newPaid >= emi.total_installments,
  });
};

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status, headers: { 'Content-Type': 'application/json' },
  });
}
