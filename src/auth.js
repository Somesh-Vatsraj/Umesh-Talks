import {
  json, error, getCookie, setCookie, sha256Hex, randomToken,
  verifyPassword, hashPassword
} from './utils.js';

const SESSION_TTL = 60 * 60 * 24 * 7; // 7 days
const MAX_ATTEMPTS = 5;
const LOCK_MINUTES = 15;

export async function getSession(request, env) {
  const token = getCookie(request, 'admin_session');
  if (!token) return null;

  const tokenHash = await sha256Hex(token);
  const session = await env.DB.prepare(
    `SELECT s.*, a.username FROM admin_sessions s
     JOIN admins a ON a.id = s.admin_id
     WHERE s.token_hash = ?`
  ).bind(tokenHash).first();

  if (!session) return null;

  if (session.expires_at < Math.floor(Date.now() / 1000)) {
    await env.DB.prepare('DELETE FROM admin_sessions WHERE id = ?').bind(session.id).run();
    return null;
  }
  return session;
}

export async function requireAdmin(request, env) {
  const session = await getSession(request, env);
  if (!session) return { error: error('Unauthorized', 401) };

  const method = request.method.toUpperCase();
  if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(method)) {
    const csrf = request.headers.get('X-CSRF-Token');
    if (!csrf || csrf !== session.csrf_token) {
      return { error: error('Invalid CSRF token', 403) };
    }
  }
  return {
    session,
    admin: { id: session.admin_id, username: session.username }
  };
}

export async function checkRateLimit(env, ip) {
  const row = await env.DB.prepare('SELECT * FROM login_attempts WHERE ip = ?').bind(ip).first();
  if (!row) return { allowed: true };

  const now = Math.floor(Date.now() / 1000);
  if (row.locked_until > now) {
    return { allowed: false, retryAfter: row.locked_until - now };
  }
  return { allowed: true };
}

export async function recordFailedLogin(env, ip) {
  const now = Math.floor(Date.now() / 1000);
  const row = await env.DB.prepare('SELECT * FROM login_attempts WHERE ip = ?').bind(ip).first();
  let attempts = (row?.attempts || 0) + 1;
  let lockedUntil = 0;

  if (attempts >= MAX_ATTEMPTS) {
    lockedUntil = now + LOCK_MINUTES * 60;
    attempts = 0;
  }

  await env.DB.prepare(
    `INSERT INTO login_attempts (ip, attempts, locked_until, updated_at)
     VALUES (?, ?, ?, datetime('now'))
     ON CONFLICT(ip) DO UPDATE SET
       attempts = excluded.attempts,
       locked_until = excluded.locked_until,
       updated_at = datetime('now')`
  ).bind(ip, attempts, lockedUntil).run();
}

export async function clearLoginAttempts(env, ip) {
  await env.DB.prepare('DELETE FROM login_attempts WHERE ip = ?').bind(ip).run();
}

export async function createSession(env, adminId, request) {
  const token = randomToken(32);
  const tokenHash = await sha256Hex(token);
  const csrf = randomToken(24);
  const expiresAt = Math.floor(Date.now() / 1000) + SESSION_TTL;
  const ip = request.headers.get('CF-Connecting-IP') || '';
  const ua = request.headers.get('User-Agent') || '';

  await env.DB.prepare(
    `INSERT INTO admin_sessions
     (admin_id, token_hash, csrf_token, ip, user_agent, expires_at)
     VALUES (?, ?, ?, ?, ?, ?)`
  ).bind(adminId, tokenHash, csrf, ip, ua, expiresAt).run();

  return { token, csrf, expiresAt };
}

export function sessionCookie(token, request) {
  const secure = new URL(request.url).protocol === 'https:';
  return setCookie('admin_session', token, {
    maxAge: SESSION_TTL,
    httpOnly: true,
    secure,
    sameSite: 'Strict'
  });
}

export function clearSessionCookie(request) {
  const secure = new URL(request.url).protocol === 'https:';
  return setCookie('admin_session', '', {
    maxAge: 0,
    httpOnly: true,
    secure,
    sameSite: 'Strict'
  });
}

export async function handleSetupStatus(request, env) {
  const row = await env.DB.prepare('SELECT COUNT(*) as c FROM admins').first();
  return json({ needs_setup: row.c === 0 });
}

export async function handleSetup(request, env) {
  const body = await request.json().catch(() => ({}));
  const { username, password, setup_secret } = body;

  if (!env.ADMIN_SETUP_SECRET || setup_secret !== env.ADMIN_SETUP_SECRET) {
    return error('Invalid setup secret', 403);
  }

  const row = await env.DB.prepare('SELECT COUNT(*) as c FROM admins').first();
  if (row.c > 0) return error('Setup already completed', 400);
  if (!username || !password || password.length < 8) {
    return error('Username and password (min 8 chars) required', 400);
  }

  const hash = await hashPassword(password);
  await env.DB.prepare(
    'INSERT INTO admins (username, password_hash) VALUES (?, ?)'
  ).bind(username, hash).run();

  return json({ success: true });
}

export async function handleLogin(request, env) {
  const ip = request.headers.get('CF-Connecting-IP') || 'unknown';
  const rl = await checkRateLimit(env, ip);
  if (!rl.allowed) {
    return error('Too many attempts. Try again later.', 429, { retry_after: rl.retryAfter });
  }

  const body = await request.json().catch(() => ({}));
  const { username, password } = body;
  if (!username || !password) return error('Username and password required', 400);

  const admin = await env.DB.prepare('SELECT * FROM admins WHERE username = ?')
    .bind(username).first();

  if (!admin || !(await verifyPassword(password, admin.password_hash))) {
    await recordFailedLogin(env, ip);
    return error('Invalid credentials', 401);
  }

  await clearLoginAttempts(env, ip);
  const { token, csrf } = await createSession(env, admin.id, request);

  return json(
    { admin: { id: admin.id, username: admin.username }, csrf_token: csrf },
    200,
    { 'Set-Cookie': sessionCookie(token, request) }
  );
}

export async function handleLogout(request, env) {
  const session = await getSession(request, env);
  if (session) {
    await env.DB.prepare('DELETE FROM admin_sessions WHERE id = ?').bind(session.id).run();
  }
  return json({ success: true }, 200, { 'Set-Cookie': clearSessionCookie(request) });
}

export async function handleMe(request, env) {
  const session = await getSession(request, env);
  if (!session) return error('Unauthorized', 401);
  return json({
    admin: { id: session.admin_id, username: session.username },
    csrf_token: session.csrf_token
  });
}
