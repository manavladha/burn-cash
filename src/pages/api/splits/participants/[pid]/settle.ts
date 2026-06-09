import type { APIRoute } from 'astro';

/**
 * POST /api/splits/participants/[pid]/settle
 *
 * Marks a participant as settled (sets settled_at to now).
 * Verifies the split belongs to the current user.
 * If all participants in the split are now settled, marks the split as settled too.
 */
export const POST: APIRoute = async ({ params, locals }) => {
  const user = locals.user;
  if (!user) return json({ error: 'Unauthorized' }, 401);

  const pid = parseInt(params.pid ?? '', 10);
  if (!pid || isNaN(pid)) return json({ error: 'Invalid participant ID' }, 400);

  const env = locals.runtime.env;

  // Verify ownership + get split_id
  const participant = await env.DB
    .prepare(`
      SELECT sp.id, sp.settled_at, s.id AS split_id, s.user_id
      FROM split_participants sp
      JOIN splits s ON s.id = sp.split_id
      WHERE sp.id = ? AND s.user_id = ?
    `)
    .bind(pid, user.id)
    .first<{ id: number; settled_at: number | null; split_id: number; user_id: number }>();

  if (!participant)           return json({ error: 'Participant not found' }, 404);
  if (participant.settled_at) return json({ error: 'Already settled' }, 400);

  const now = Math.floor(Date.now() / 1000);

  await env.DB
    .prepare('UPDATE split_participants SET settled_at = ? WHERE id = ?')
    .bind(now, pid)
    .run();

  // Check if all participants in this split are now settled
  const status = await env.DB
    .prepare(`
      SELECT
        COUNT(*) AS total,
        SUM(CASE WHEN settled_at IS NULL THEN 1 ELSE 0 END) AS unsettled
      FROM split_participants
      WHERE split_id = ?
    `)
    .bind(participant.split_id)
    .first<{ total: number; unsettled: number }>();

  const allDone = (status?.unsettled ?? 1) === 0;

  if (allDone) {
    await env.DB
      .prepare('UPDATE splits SET settled = 1 WHERE id = ?')
      .bind(participant.split_id)
      .run();
  }

  return json({ ok: true, settled_at: now, split_fully_settled: allDone });
};

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status, headers: { 'Content-Type': 'application/json' },
  });
}
