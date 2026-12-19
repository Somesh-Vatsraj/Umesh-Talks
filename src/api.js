import { json, error, slugify, nowIso, safeUrl } from './utils.js';
import * as auth from './auth.js';
import { uploadToImgBB } from './imgbb.js';
import { runAutoIngest } from './auto-ingest.js';

const CATEGORY_SLUGS = [
  'latest-jobs', 'sarkari-results', 'admit-cards', 'answer-keys',
  'sarkari-yojana', 'scholarships', 'admissions', 'private-jobs',
  'upcoming-jobs', 'documents'
];

const ALLOWED_SETTINGS = [
  'site_name', 'tagline', 'logo_url', 'favicon_url', 'description',
  'footer_about', 'contact_email', 'contact_phone', 'contact_address',
  'facebook', 'telegram', 'instagram', 'youtube', 'twitter',
  'seo_title', 'seo_description', 'google_site_verification', 'nav_items'
];

function normalizeDate(v) {
  if (!v) return null;
  let s = String(v).trim().replace('T', ' ');
  if (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/.test(s)) s += ':00';
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) s += ' 00:00:00';
  return s;
}

async function getSettingsObj(env) {
  const rows = await env.DB.prepare('SELECT key, value FROM website_settings').all();
  return (rows.results || []).reduce((o, r) => { o[r.key] = r.value; return o; }, {});
}

export async function handleApi(request, env) {
  const url = new URL(request.url);
  const path = url.pathname;
  const method = request.method.toUpperCase();

  // Public auth endpoints
  if (path === '/api/admin/setup-status' && method === 'GET') return auth.handleSetupStatus(request, env);
  if (path === '/api/admin/setup' && method === 'POST') return auth.handleSetup(request, env);
  if (path === '/api/admin/login' && method === 'POST') return auth.handleLogin(request, env);
  if (path === '/api/admin/logout' && method === 'POST') return auth.handleLogout(request, env);
  if (path === '/api/admin/me' && method === 'GET') return auth.handleMe(request, env);

  // Public routes
  if (path === '/api/settings' && method === 'GET') {
    return json({ settings: await getSettingsObj(env) });
  }
  if (path === '/api/home' && method === 'GET') return getHomeData(env);
  if (path === '/api/latest-updates' && method === 'GET') return getLatestUpdates(env);
  if (path === '/api/categories' && method === 'GET') return listCategories(env);
  if (/^\/api\/categories\/[^/]+$/.test(path) && method === 'GET') return getCategoryBySlug(request, env);
  if (path === '/api/posts' && method === 'GET') return listPosts(request, env);
  if (/^\/api\/posts\/[^/]+$/.test(path) && method === 'GET') return getPostBySlug(request, env);
  if (path === '/api/search' && method === 'GET') return searchPosts(request, env);

  // Admin routes
  if (path.startsWith('/api/admin/')) {
    const authResult = await auth.requireAdmin(request, env);
    if (authResult.error) return authResult.error;
    return handleAdminApi(request, env, path, method, authResult.session);
  }

  return error('Not found', 404);
}

async function getHomeData(env) {
  const catStmts = CATEGORY_SLUGS.map(slug => env.DB.prepare(
    `SELECT p.id, p.title, p.slug, p.excerpt, p.featured_image, p.published_at, p.created_at
     FROM posts p
     WHERE LOWER(p.status) = 'published'
       AND (
         p.id IN (
           SELECT pc.post_id FROM post_categories pc
           JOIN categories c ON c.id = pc.category_id
           WHERE LOWER(TRIM(c.slug)) = LOWER(?)
         )
         OR p.primary_category_id IN (
           SELECT id FROM categories WHERE LOWER(TRIM(slug)) = LOWER(?)
         )
       )
     ORDER BY COALESCE(p.published_at, p.created_at) DESC
     LIMIT 6`
  ).bind(slug, slug));

  const updatesStmt = env.DB.prepare(
    'SELECT id, title, link, created_at, updated_at FROM latest_updates WHERE is_active = 1 ORDER BY sort_order ASC, id DESC LIMIT 10'
  );
  const settingsStmt = env.DB.prepare('SELECT key, value FROM website_settings');

  const results = await env.DB.batch([...catStmts, updatesStmt, settingsStmt]);
  const data = {};

  CATEGORY_SLUGS.forEach((slug, i) => {
    data[slug] = results[i].results || [];
  });

  data.latest_updates = results[CATEGORY_SLUGS.length].results || [];
  data.settings = (results[CATEGORY_SLUGS.length + 1].results || [])
    .reduce((o, r) => { o[r.key] = r.value; return o; }, {});

  return json(data);
}

async function getLatestUpdates(env) {
  const rows = await env.DB.prepare(
    'SELECT id, title, link, created_at, updated_at FROM latest_updates WHERE is_active = 1 ORDER BY sort_order ASC, id DESC LIMIT 20'
  ).all();
  return json({ updates: rows.results || [] });
}

async function listCategories(env) {
  const rows = await env.DB.prepare('SELECT * FROM categories ORDER BY name ASC').all();
  return json({ categories: rows.results || [] });
}

async function getCategoryBySlug(request, env) {
  const slug = decodeURIComponent(new URL(request.url).pathname.split('/').pop()).trim();
  const cat = await env.DB.prepare(
    'SELECT * FROM categories WHERE LOWER(TRIM(slug)) = LOWER(?)'
  ).bind(slug).first();
  if (!cat) return error('Category not found', 404);
  return json({ category: cat });
}

async function listPosts(request, env) {
  const url = new URL(request.url);
  const slug = (url.searchParams.get('category') || '').trim();
  const page = Math.max(1, parseInt(url.searchParams.get('page') || '1', 10));
  const limit = Math.min(50, Math.max(1, parseInt(url.searchParams.get('limit') || '12', 10)));
  const search = (url.searchParams.get('search') || '').trim();
  const offset = (page - 1) * limit;

  let where = `LOWER(p.status) = 'published'`;
  const binds = [];

  if (slug) {
    where += ` AND (
      p.id IN (
        SELECT pc.post_id FROM post_categories pc
        JOIN categories c ON c.id = pc.category_id
        WHERE LOWER(TRIM(c.slug)) = LOWER(?)
      )
      OR p.primary_category_id IN (
        SELECT id FROM categories WHERE LOWER(TRIM(slug)) = LOWER(?)
      )
    )`;
    binds.push(slug, slug);
  }

  if (search) {
    where += ` AND (p.title LIKE ? OR p.excerpt LIKE ?)`;
    binds.push(`%${search}%`, `%${search}%`);
  }

  const totalRow = await env.DB.prepare(
    `SELECT COUNT(*) as total FROM posts p WHERE ${where}`
  ).bind(...binds).first();

  const posts = await env.DB.prepare(
    `SELECT p.id, p.title, p.slug, p.excerpt, p.featured_image,
            p.published_at, p.created_at, p.primary_category_id,
            c.name as category_name, c.slug as category_slug
     FROM posts p
     LEFT JOIN categories c ON c.id = p.primary_category_id
     WHERE ${where}
     ORDER BY COALESCE(p.published_at, p.created_at) DESC
     LIMIT ? OFFSET ?`
  ).bind(...binds, limit, offset).all();

  const total = totalRow?.total || 0;

  return json({
    posts: posts.results || [],
    pagination: {
      page,
      limit,
      total,
      total_pages: Math.ceil(total / limit)
    }
  });
}

async function getPostBySlug(request, env) {
  const slug = decodeURIComponent(new URL(request.url).pathname.split('/').pop()).trim();

  const post = await env.DB.prepare(
    `SELECT p.*, c.name as category_name, c.slug as category_slug
     FROM posts p
     LEFT JOIN categories c ON c.id = p.primary_category_id
     WHERE LOWER(TRIM(p.slug)) = LOWER(?) AND LOWER(p.status) = 'published'`
  ).bind(slug).first();

  if (!post) return error('Post not found', 404);

  const links = await env.DB.prepare(
    'SELECT label, url FROM important_links WHERE post_id = ? ORDER BY sort_order ASC, id ASC'
  ).bind(post.id).all();

  const cats = await env.DB.prepare(
    `SELECT c.id, c.name, c.slug FROM post_categories pc
     JOIN categories c ON c.id = pc.category_id
     WHERE pc.post_id = ?`
  ).bind(post.id).all();

  const related = await env.DB.prepare(
    `SELECT p.id, p.title, p.slug, p.excerpt, p.published_at, p.created_at
     FROM posts p
     WHERE LOWER(p.status) = 'published'
       AND p.id != ?
       AND p.id IN (
         SELECT post_id FROM post_categories
         WHERE category_id IN (SELECT category_id FROM post_categories WHERE post_id = ?)
       )
     ORDER BY COALESCE(p.published_at, p.created_at) DESC
     LIMIT 6`
  ).bind(post.id, post.id).all();

  // Increment views (fire and forget)
  env.DB.prepare('UPDATE posts SET views = views + 1 WHERE id = ?').bind(post.id).run().catch(() => {});

  const safePost = {
    ...post,
    important_links: (links.results || []).map(l => ({ label: l.label, url: safeUrl(l.url) })),
    categories: cats.results || []
  };

  return json({
    post: safePost,
    related: related.results || [],
    settings: await getSettingsObj(env)
  });
}

async function searchPosts(request, env) {
  const url = new URL(request.url);
  const q = (url.searchParams.get('q') || '').trim();
  if (!q) return json({ posts: [], query: q });

  const posts = await env.DB.prepare(
    `SELECT p.id, p.title, p.slug, p.excerpt, p.published_at, p.created_at,
            c.name as category_name, c.slug as category_slug
     FROM posts p
     LEFT JOIN categories c ON c.id = p.primary_category_id
     WHERE LOWER(p.status) = 'published'
       AND (p.title LIKE ? OR p.excerpt LIKE ?)
     ORDER BY COALESCE(p.published_at, p.created_at) DESC
     LIMIT 30`
  ).bind(`%${q}%`, `%${q}%`).all();

  return json({ posts: posts.results || [], query: q });
}

/* ================= ADMIN API ================= */

async function handleAdminApi(request, env, path, method, session) {
  // Dashboard
  if (path === '/api/admin/dashboard' && method === 'GET') {
    const [total, published, drafts, cats, recent] = await env.DB.batch([
      env.DB.prepare('SELECT COUNT(*) as c FROM posts'),
      env.DB.prepare("SELECT COUNT(*) as c FROM posts WHERE status = 'published'"),
      env.DB.prepare("SELECT COUNT(*) as c FROM posts WHERE status = 'draft'"),
      env.DB.prepare('SELECT COUNT(*) as c FROM categories'),
      env.DB.prepare(
        `SELECT p.id, p.title, p.slug, p.status, p.published_at, p.created_at,
                c.name as category_name
         FROM posts p
         LEFT JOIN categories c ON c.id = p.primary_category_id
         ORDER BY p.created_at DESC LIMIT 8`
      )
    ]);

    return json({
      total_posts: total.results[0]?.c || 0,
      published_posts: published.results[0]?.c || 0,
      draft_posts: drafts.results[0]?.c || 0,
      total_categories: cats.results[0]?.c || 0,
      recent_posts: recent.results || []
    });
  }

  // Posts list
  if (path === '/api/admin/posts' && method === 'GET') {
    const url = new URL(request.url);
    const page = Math.max(1, parseInt(url.searchParams.get('page') || '1', 10));
    const limit = 20;
    const status = url.searchParams.get('status') || '';
    const search = (url.searchParams.get('search') || '').trim();
    const offset = (page - 1) * limit;

    let where = '1=1';
    const binds = [];
    if (status) { where += ' AND p.status = ?'; binds.push(status); }
    if (search) { where += ' AND p.title LIKE ?'; binds.push(`%${search}%`); }

    const totalRow = await env.DB.prepare(
      `SELECT COUNT(*) as total FROM posts p WHERE ${where}`
    ).bind(...binds).first();

    const posts = await env.DB.prepare(
      `SELECT p.id, p.title, p.slug, p.status, p.published_at, p.created_at,
              c.name as category_name
       FROM posts p
       LEFT JOIN categories c ON c.id = p.primary_category_id
       WHERE ${where}
       ORDER BY p.created_at DESC
       LIMIT ? OFFSET ?`
    ).bind(...binds, limit, offset).all();

    const total = totalRow?.total || 0;

    return json({
      posts: posts.results || [],
      pagination: { page, limit, total, total_pages: Math.ceil(total / limit) }
    });
  }

  // Single post (admin)
  const postMatch = path.match(/^\/api\/admin\/posts\/(\d+)$/);
  if (postMatch) {
    const id = parseInt(postMatch[1], 10);
    if (method === 'GET') {
      const post = await env.DB.prepare('SELECT * FROM posts WHERE id = ?').bind(id).first();
      if (!post) return error('Post not found', 404);

      const cats = await env.DB.prepare(
        'SELECT category_id FROM post_categories WHERE post_id = ?'
      ).bind(id).all();

      const links = await env.DB.prepare(
        'SELECT label, url, sort_order FROM important_links WHERE post_id = ? ORDER BY sort_order ASC, id ASC'
      ).bind(id).all();

      return json({
        post,
        category_ids: (cats.results || []).map(r => r.category_id),
        important_links: links.results || []
      });
    }
    if (method === 'DELETE') {
      await env.DB.prepare('DELETE FROM posts WHERE id = ?').bind(id).run();
      return json({ success: true });
    }
  }

  // Create post
  if (path === '/api/admin/posts' && method === 'POST') {
    const body = await request.json().catch(() => ({}));
    const result = await savePost(env, body, session.admin_id, null);
    if (result.error) return error(result.error, 400);
    return json({ success: true, id: result.postId });
  }

  // Update post
  const editMatch = path.match(/^\/api\/admin\/posts\/(\d+)$/);
  if (editMatch && method === 'PUT') {
    const id = parseInt(editMatch[1], 10);
    const body = await request.json().catch(() => ({}));
    const result = await savePost(env, body, session.admin_id, id);
    if (result.error) return error(result.error, 400);
    return json({ success: true, id });
  }

  // Categories
  if (path === '/api/admin/categories' && method === 'GET') {
    const rows = await env.DB.prepare(
      `SELECT c.*, (SELECT COUNT(*) FROM post_categories pc WHERE pc.category_id = c.id) as post_count
       FROM categories c ORDER BY c.name ASC`
    ).all();
    return json({ categories: rows.results || [] });
  }

  if (path === '/api/admin/categories' && method === 'POST') {
    const body = await request.json().catch(() => ({}));
    const name = String(body.name || '').trim();
    if (!name) return error('Name is required', 400);
    const slug = slugify(body.slug || name);
    const exists = await env.DB.prepare('SELECT id FROM categories WHERE slug = ?').bind(slug).first();
    if (exists) return error('Category slug already exists', 409);

    const res = await env.DB.prepare(
      `INSERT INTO categories (name, slug, description, seo_title, meta_description)
       VALUES (?, ?, ?, ?, ?)`
    ).bind(
      name, slug,
      String(body.description || '').trim(),
      String(body.seo_title || '').trim(),
      String(body.meta_description || '').trim()
    ).run();

    return json({ success: true, id: res.meta.last_row_id });
  }

  const catMatch = path.match(/^\/api\/admin\/categories\/(\d+)$/);
  if (catMatch) {
    const id = parseInt(catMatch[1], 10);
    if (method === 'PUT') {
      const body = await request.json().catch(() => ({}));
      const name = String(body.name || '').trim();
      if (!name) return error('Name is required', 400);
      const slug = slugify(body.slug || name);
      const exists = await env.DB.prepare(
        'SELECT id FROM categories WHERE slug = ? AND id != ?'
      ).bind(slug, id).first();
      if (exists) return error('Category slug already exists', 409);

      await env.DB.prepare(
        `UPDATE categories SET name = ?, slug = ?, description = ?, seo_title = ?,
         meta_description = ?, updated_at = datetime('now') WHERE id = ?`
      ).bind(
        name, slug,
        String(body.description || '').trim(),
        String(body.seo_title || '').trim(),
        String(body.meta_description || '').trim(),
        id
      ).run();

      return json({ success: true });
    }
    if (method === 'DELETE') {
      await env.DB.prepare('DELETE FROM categories WHERE id = ?').bind(id).run();
      return json({ success: true });
    }
  }

  // Latest updates
  if (path === '/api/admin/updates' && method === 'GET') {
    const rows = await env.DB.prepare(
      'SELECT * FROM latest_updates ORDER BY sort_order ASC, id DESC'
    ).all();
    return json({ updates: rows.results || [] });
  }

  if (path === '/api/admin/latest-updates' && method === 'POST') {
    const body = await request.json().catch(() => ({}));
    const title = String(body.title || '').trim();
    if (!title) return error('Title is required', 400);
    const res = await env.DB.prepare(
      `INSERT INTO latest_updates (title, link, is_active, sort_order)
       VALUES (?, ?, ?, ?)`
    ).bind(
      title,
      safeUrl(body.link || ''),
      body.is_active ? 1 : 0,
      parseInt(body.sort_order || '0', 10) || 0
    ).run();
    return json({ success: true, id: res.meta.last_row_id });
  }

  const updMatch = path.match(/^\/api\/admin\/latest-updates\/(\d+)$/);
  if (updMatch) {
    const id = parseInt(updMatch[1], 10);
    if (method === 'PUT') {
      const body = await request.json().catch(() => ({}));
      const title = String(body.title || '').trim();
      if (!title) return error('Title is required', 400);
      await env.DB.prepare(
        `UPDATE latest_updates SET title = ?, link = ?, is_active = ?, sort_order = ?,
         updated_at = datetime('now') WHERE id = ?`
      ).bind(
        title,
        safeUrl(body.link || ''),
        body.is_active ? 1 : 0,
        parseInt(body.sort_order || '0', 10) || 0,
        id
      ).run();
      return json({ success: true });
    }
    if (method === 'DELETE') {
      await env.DB.prepare('DELETE FROM latest_updates WHERE id = ?').bind(id).run();
      return json({ success: true });
    }
  }

  // Upload
  if (path === '/api/admin/upload' && method === 'POST') {
    const form = await request.formData();
    const file = form.get('file');
    if (!file || typeof file === 'string') return error('No file uploaded', 400);
    if (!file.type.startsWith('image/')) return error('Only image files are allowed', 400);
    if (file.size > 5 * 1024 * 1024) return error('Image must be 5MB or smaller', 400);

    const result = await uploadToImgBB(env, file);
    if (!result.success) return error(result.error || 'Upload failed', 502);

    const url = result.data.url;
    const ins = await env.DB.prepare(
      'INSERT INTO media (url, filename, size, mime) VALUES (?, ?, ?, ?)'
    ).bind(url, file.name || '', file.size, file.type).run();

    return json({
      success: true,
      media: {
        id: ins.meta.last_row_id,
        url,
        filename: file.name || '',
        size: file.size,
        mime: file.type
      }
    });
  }

  // Media
  if (path === '/api/admin/media' && method === 'GET') {
    const rows = await env.DB.prepare('SELECT * FROM media ORDER BY created_at DESC').all();
    return json({ media: rows.results || [] });
  }

  const mediaMatch = path.match(/^\/api\/admin\/media\/(\d+)$/);
  if (mediaMatch && method === 'DELETE') {
    const id = parseInt(mediaMatch[1], 10);
    await env.DB.prepare('DELETE FROM media WHERE id = ?').bind(id).run();
    return json({ success: true });
  }

  // Settings
  if (path === '/api/admin/settings' && method === 'GET') {
    return json({ settings: await getSettingsObj(env) });
  }

  if (path === '/api/admin/settings' && method === 'PUT') {
    const body = await request.json().catch(() => ({}));
    const stmts = [];
    for (const key of Object.keys(body)) {
      if (!ALLOWED_SETTINGS.includes(key)) continue;
      stmts.push(env.DB.prepare(
        `INSERT INTO website_settings (key, value) VALUES (?, ?)
         ON CONFLICT(key) DO UPDATE SET value = excluded.value`
      ).bind(key, body[key] == null ? '' : String(body[key])));
    }
    if (stmts.length) await env.DB.batch(stmts);
    return json({ success: true });
  }

  // Manual Auto-Ingest Trigger (Admin authenticated)
  if (path === '/api/admin/run-ingest' && (method === 'GET' || method === 'POST')) {
    const summary = await runAutoIngest(env);
    return json({ success: true, summary });
  }

  return error('Admin API not found', 404);
}

async function savePost(env, body, adminId, id = null) {
  const title = String(body.title || '').trim();
  if (!title) return { error: 'Title is required' };

  let slug = String(body.slug || '').trim() || slugify(title);
  slug = slugify(slug);

  const existing = await env.DB.prepare(
    'SELECT id FROM posts WHERE slug = ? AND id != ?'
  ).bind(slug, id || 0).first();
  if (existing) return { error: 'Slug already exists' };

  const status = ['draft', 'published', 'scheduled'].includes(body.status) ? body.status : 'draft';
  let publishedAt = normalizeDate(body.published_at);
  if (status === 'published' && !publishedAt) publishedAt = nowIso();

  let primaryCategoryId = body.primary_category_id ? parseInt(body.primary_category_id, 10) : null;
  let categoryIds = Array.isArray(body.category_ids)
    ? body.category_ids.map(x => parseInt(x, 10)).filter(Boolean)
    : [];

  if (primaryCategoryId && !categoryIds.includes(primaryCategoryId)) {
    categoryIds.unshift(primaryCategoryId);
  }
  if (!primaryCategoryId && categoryIds.length) {
    primaryCategoryId = categoryIds[0];
  }

  const excerpt = String(body.excerpt || '').trim();
  const contentHtml = String(body.content_html || '');
  const featuredImage = safeUrl(body.featured_image || '');
  const seoTitle = String(body.seo_title || '').trim();
  const metaDescription = String(body.meta_description || '').trim();

  let postId = id;

  if (id) {
    await env.DB.prepare(
      `UPDATE posts SET
        title = ?, slug = ?, excerpt = ?, content_html = ?,
        featured_image = ?, status = ?, published_at = ?,
        primary_category_id = ?, seo_title = ?, meta_description = ?,
        updated_at = datetime('now')
       WHERE id = ?`
    ).bind(
      title, slug, excerpt, contentHtml,
      featuredImage, status, publishedAt,
      primaryCategoryId, seoTitle, metaDescription,
      id
    ).run();
  } else {
    const res = await env.DB.prepare(
      `INSERT INTO posts (
        title, slug, excerpt, content_html, featured_image,
        status, published_at, primary_category_id, seo_title, meta_description
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).bind(
      title, slug, excerpt, contentHtml, featuredImage,
      status, publishedAt, primaryCategoryId, seoTitle, metaDescription
    ).run();
    postId = res.meta.last_row_id;
  }

  // Sync categories
  await env.DB.prepare('DELETE FROM post_categories WHERE post_id = ?').bind(postId).run();
  if (categoryIds.length) {
    const catStmts = categoryIds.map(cid =>
      env.DB.prepare('INSERT INTO post_categories (post_id, category_id) VALUES (?, ?)').bind(postId, cid)
    );
    await env.DB.batch(catStmts);
  }

  // Sync important links
  await env.DB.prepare('DELETE FROM important_links WHERE post_id = ?').bind(postId).run();
  const links = Array.isArray(body.important_links) ? body.important_links : [];
  const validLinks = links
    .map((l, idx) => ({
      label: String(l?.label || '').trim(),
      url: safeUrl(l?.url || ''),
      sort_order: Number.isFinite(Number(l?.sort_order)) ? parseInt(l.sort_order, 10) : idx
    }))
    .filter(l => l.label && l.url);

  if (validLinks.length) {
    const linkStmts = validLinks.map(l =>
      env.DB.prepare(
        'INSERT INTO important_links (post_id, label, url, sort_order) VALUES (?, ?, ?, ?)'
      ).bind(postId, l.label, l.url, l.sort_order)
    );
    await env.DB.batch(linkStmts);
  }

  return { postId };
}
