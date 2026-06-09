import type { APIRoute } from 'astro';
import { getTokenFromCookieHeader, deleteSession, clearCookieValue } from '../../../lib/auth';

export const POST: APIRoute = async ({ request, locals }) => {
  const env = locals.runtime.env;
  const token = getTokenFromCookieHeader(request.headers.get('cookie'));

  if (token) {
    await deleteSession(env.SESSIONS, token);
  }

  return new Response(JSON.stringify({ ok: true }), {
    status: 200,
    headers: {
      'Content-Type': 'application/json',
      'Set-Cookie': clearCookieValue(),
    },
  });
};
