export async function handleSetupStatus(request, env) {
  try {
    const row = await env.DB.prepare('SELECT COUNT(*) as c FROM admins').first();
    return json({ needs_setup: row.c === 0 });
  } catch (e) {
    console.error('setup-status error:', e.message);
    return json({ error: 'Database error: ' + e.message, needs_setup: false }, 500);
  }
}

export async function handleSetup(request, env) {
  try {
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
  } catch (e) {
    console.error('setup error:', e.message);
    return json({ error: 'Setup failed: ' + e.message }, 500);
  }
}

export async function handleLogin(request, env) {
  try {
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
  } catch (e) {
    console.error('login error:', e.message);
    return json({ error: 'Login failed: ' + e.message }, 500);
  }
}
