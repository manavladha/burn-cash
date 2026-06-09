import type { APIRoute } from 'astro';
import {
  hashPin,
  generateSessionToken,
  createSession,
  sessionCookieValue,
  validateUsername,
  validatePin,
} from '../../../lib/auth';

export const POST: APIRoute = async ({ request, locals }) => {
  const env = locals.runtime.env;

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return json({ error: 'Invalid request body' }, 400);
  }

  const username    = String(body.username    ?? '').trim().toLowerCase();
  const displayName = String(body.displayName ?? '').trim();
  const pin         = String(body.pin         ?? '');

  // Validate
  const usernameError = validateUsername(username);
  if (usernameError) return json({ error: usernameError }, 400);

  if (!displayName || displayName.length < 1) {
    return json({ error: 'Display name is required' }, 400);
  }
  if (displayName.length > 50) {
    return json({ error: 'Display name must be under 50 characters' }, 400);
  }

  const pinError = validatePin(pin);
  if (pinError) return json({ error: pinError }, 400);

  // Check username taken
  const existing = await env.DB
    .prepare('SELECT id FROM users WHERE username = ?')
    .bind(username)
    .first<{ id: number }>();

  if (existing) {
    return json({ error: 'Username is already taken' }, 409);
  }

  // Hash PIN
  const { hash, salt } = await hashPin(pin);

  // Insert user
  const result = await env.DB
    .prepare('INSERT INTO users (username, display_name, pin_hash, pin_salt) VALUES (?, ?, ?, ?)')
    .bind(username, displayName, hash, salt)
    .run();

  const userId = result.meta.last_row_id as number;

  // Create session
  const token = generateSessionToken();
  await createSession(env.SESSIONS, token, {
    id: userId,
    username,
    displayName,
  });

  return json({ ok: true }, 201, {
    'Set-Cookie': sessionCookieValue(token),
  });
};

function json(data: unknown, status = 200, extraHeaders: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json',
      ...extraHeaders,
    },
  });
}
