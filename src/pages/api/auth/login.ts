import type { APIRoute } from 'astro';
import {
  verifyPin,
  generateSessionToken,
  createSession,
  sessionCookieValue,
  validateUsername,
  validatePin,
} from '../../../lib/auth';

interface UserRow {
  id: number;
  username: string;
  display_name: string;
  pin_hash: string;
  pin_salt: string;
}

export const POST: APIRoute = async ({ request, locals }) => {
  const env = locals.runtime.env;

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return json({ error: 'Invalid request body' }, 400);
  }

  const username = String(body.username ?? '').trim().toLowerCase();
  const pin      = String(body.pin      ?? '');

  const usernameError = validateUsername(username);
  if (usernameError) return json({ error: 'Invalid username or PIN' }, 401);

  const pinError = validatePin(pin);
  if (pinError) return json({ error: 'Invalid username or PIN' }, 401);

  // Look up user
  const user = await env.DB
    .prepare('SELECT id, username, display_name, pin_hash, pin_salt FROM users WHERE username = ?')
    .bind(username)
    .first<UserRow>();

  if (!user) {
    // Compute a fake hash to prevent timing-based user enumeration
    await fakeDelay();
    return json({ error: 'Invalid username or PIN' }, 401);
  }

  const valid = await verifyPin(pin, user.pin_hash, user.pin_salt);
  if (!valid) {
    return json({ error: 'Invalid username or PIN' }, 401);
  }

  const token = generateSessionToken();
  await createSession(env.SESSIONS, token, {
    id: user.id,
    username: user.username,
    displayName: user.display_name,
  });

  return json({ ok: true }, 200, {
    'Set-Cookie': sessionCookieValue(token),
  });
};

// Prevent timing-based user enumeration
async function fakeDelay(): Promise<void> {
  await new Promise(r => setTimeout(r, 50 + Math.random() * 50));
}

function json(data: unknown, status = 200, extraHeaders: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json',
      ...extraHeaders,
    },
  });
}
