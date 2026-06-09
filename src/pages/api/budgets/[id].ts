import type { APIRoute } from 'astro';

export const DELETE: APIRoute = async ({ params, locals }) => {
  const user = locals.user;
  if (!user) return json({ error: 'Unauthorized' }, 401);

  const id = parseInt(params.id ?? '', 10);
  if (!id || isNaN(id)) return json({ error: 'Invalid ID' }, 400);

  const env = locals.runtime.env;

  // Verify ownership before deleting
  const existing = await env.DB
    .prepare('SELECT id FROM budgets WHERE id = ? AND user_id = ?')
    .bind(id, user.id)
    .first<{ id: number }>();

  if (!existing) return json({ error: 'Budget not found' }, 404);

  await env.DB
    .prepare('DELETE FROM budgets WHERE id = ?')
    .bind(id)
    .run();

  return json({ ok: true });
};

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}
