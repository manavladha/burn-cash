import { defineMiddleware } from 'astro:middleware';
import { getSession, SESSION_COOKIE } from './lib/auth';

const PUBLIC_PATHS = ['/login', '/register', '/api/auth/login', '/api/auth/register'];

export const onRequest = defineMiddleware(async (context, next) => {
  const { locals, request, redirect } = context;
  const env = locals.runtime.env;
  const url = new URL(request.url);
  const path = url.pathname;

  // Read session cookie
  const cookieHeader = request.headers.get('cookie');
  const token = cookieHeader
    ? cookieHeader.match(new RegExp(`(?:^|;\\s*)${SESSION_COOKIE}=([^;]+)`))?.[1] ?? null
    : null;

  if (token) {
    const session = await getSession(env.SESSIONS, token);
    if (session) {
      locals.user = {
        id: session.id,
        username: session.username,
        displayName: session.displayName,
      };
    }
  }

  // Root redirect
  if (path === '/') {
    return locals.user ? redirect('/dashboard') : redirect('/login');
  }

  const isPublic = PUBLIC_PATHS.some(p => path === p || path.startsWith(p));
  const isAuthed = !!locals.user;

  if (!isPublic && !isAuthed) {
    return redirect('/login');
  }

  if (isAuthed && (path === '/login' || path === '/register')) {
    return redirect('/dashboard');
  }

  return next();
});
