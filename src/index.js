import { handleApi } from './api.js';
import { handleSitemap, handleRobots, handleRss, injectPostMeta, injectCategoryMeta } from './seo.js';
import { jsonForScript } from './utils.js';

async function getSiteName(env) {
  const row = await env.DB.prepare(
    "SELECT value FROM website_settings WHERE key = 'site_name'"
  ).first();
  return row?.value || env.SITE_NAME || 'Umesh Talks';
}

async function getSettingsObj(env) {
  const rows = await env.DB.prepare('SELECT key, value FROM website_settings').all();
  return (rows.results || []).reduce((o, r) => { o[r.key] = r.value; return o; }, {});
}

async function getPostLinks(env, postId) {
  const rows = await env.DB.prepare(
    'SELECT label, url FROM important_links WHERE post_id = ? ORDER BY sort_order ASC, id ASC'
  ).bind(postId).all();
  return rows.results || [];
}

async function getPostCats(env, postId) {
  const rows = await env.DB.prepare(
    `SELECT c.id, c.name, c.slug FROM post_categories pc
     JOIN categories c ON c.id = pc.category_id WHERE pc.post_id = ?`
  ).bind(postId).all();
  return rows.results || [];
}

async function getRelated(env, postId) {
  const rows = await env.DB.prepare(
    `SELECT p.id, p.title, p.slug, p.excerpt, p.published_at, p.created_at
     FROM posts p
     WHERE p.status = 'published' AND p.id != ?
       AND p.id IN (
         SELECT post_id FROM post_categories
         WHERE category_id IN (SELECT category_id FROM post_categories WHERE post_id = ?)
       )
     ORDER BY COALESCE(p.published_at, p.created_at) DESC LIMIT 6`
  ).bind(postId, postId).all();
  return rows.results || [];
}

async function notFound(env, url, request) {
  const res = await env.ASSETS.fetch(new Request(new URL('/404.html', url), request));
  return new Response(res.body, { status: 404, headers: res.headers });
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const path = url.pathname;

    // ------------------------------------------------------------------
    // API
    // ------------------------------------------------------------------
    if (path.startsWith('/api/')) return handleApi(request, env, ctx);

    // ------------------------------------------------------------------
    // SEO endpoints
    // ------------------------------------------------------------------
    if (path === '/sitemap.xml') return handleSitemap(request, env);
    if (path === '/robots.txt') return handleRobots(request, env);
    if (path === '/rss.xml') return handleRss(request, env);

    // ------------------------------------------------------------------
    // Static asset passthrough (MUST come before admin/category/post
    // rewrites so .js/.css/images are served as-is and never rewritten
    // to HTML. This fixes "Unexpected token '<'" in login.js.)
    // ------------------------------------------------------------------
    if (/\.(css|js|mjs|svg|png|jpg|jpeg|gif|webp|ico|woff|woff2|ttf|otf|map|json|txt|xml)$/i.test(path)) {
      return env.ASSETS.fetch(request);
    }

    // ------------------------------------------------------------------
    // Root — required because html_handling = "none" disables auto index
    // ------------------------------------------------------------------
    if (path === '/' || path === '') {
      return env.ASSETS.fetch(new Request(new URL('/index.html', url), request));
    }

    // ------------------------------------------------------------------
    // Admin routes
    // html_handling = "none" means .html files are served directly (200),
    // never redirected. Static assets under /admin/ (admin.js, admin.css,
    // login.js) are already handled by the passthrough block above.
    // ------------------------------------------------------------------
    if (path === '/admin/login' || path === '/admin/login/') {
      return env.ASSETS.fetch(new Request(new URL('/admin/login.html', url), request));
    }

    if (path === '/admin' || path === '/admin/' || path.startsWith('/admin/')) {
      return env.ASSETS.fetch(new Request(new URL('/admin/index.html', url), request));
    }

    // ------------------------------------------------------------------
    // Post detail with server-side meta injection
    // ------------------------------------------------------------------
    if (path.startsWith('/post/')) {
      const slug = decodeURIComponent(path.slice('/post/'.length).split('/')[0] || '');
      if (!slug) return notFound(env, url, request);

      const post = await env.DB.prepare(
        `SELECT p.*, c.name as category_name, c.slug as category_slug
         FROM posts p LEFT JOIN categories c ON c.id = p.primary_category_id
         WHERE p.slug = ? AND p.status = 'published'
           AND (p.published_at IS NULL OR p.published_at <= datetime('now'))`
      ).bind(slug).first();

      if (!post) return notFound(env, url, request);

      const siteName = await getSiteName(env);
      const res = await env.ASSETS.fetch(new Request(new URL('/post.html', url), request));
      let html = await res.text();

      html = injectPostMeta(html, post, { siteName, origin: url.origin });

      const initial = {
        post: {
          ...post,
          important_links: await getPostLinks(env, post.id),
          categories: await getPostCats(env, post.id)
        },
        related: await getRelated(env, post.id),
        settings: await getSettingsObj(env)
      };

      html = html.replace(
        '<!--POST_DATA-->',
        `<script>window.__POST_DATA__ = ${jsonForScript(initial)};</script>`
      );

      return new Response(html, {
        headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'public, max-age=300' }
      });
    }

    // ------------------------------------------------------------------
    // Category page with meta injection
    // ------------------------------------------------------------------
    if (path.startsWith('/category/')) {
      const slug = decodeURIComponent(path.slice('/category/'.length).split('/')[0] || '');
      const category = await env.DB.prepare(
        'SELECT * FROM categories WHERE slug = ?'
      ).bind(slug).first();

      if (!category) return notFound(env, url, request);

      const siteName = await getSiteName(env);
      const res = await env.ASSETS.fetch(new Request(new URL('/category.html', url), request));
      let html = await res.text();

      html = injectCategoryMeta(html, category, { siteName, origin: url.origin });

      const settings = await getSettingsObj(env);
      html = html.replace(
        '<!--CATEGORY_DATA-->',
        `<script>window.__CATEGORY__ = ${jsonForScript({ category, settings })};</script>`
      );

      return new Response(html, {
        headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'public, max-age=300' }
      });
    }

    // ------------------------------------------------------------------
    // Clean static page URLs (extensionless → .html)
    // ------------------------------------------------------------------
    const pageMap = {
      '/search': '/search.html',
      '/about': '/about.html',
      '/contact': '/contact.html',
      '/privacy-policy': '/privacy-policy.html',
      '/disclaimer': '/disclaimer.html',
      '/terms-conditions': '/terms-conditions.html'
    };
    if (pageMap[path]) {
      return env.ASSETS.fetch(new Request(new URL(pageMap[path], url), request));
    }

    // ------------------------------------------------------------------
    // Fallback: static assets / other paths
    // ------------------------------------------------------------------
    return env.ASSETS.fetch(request);
  },

  async scheduled(event, env, ctx) {
    await env.DB.prepare(
      `UPDATE posts SET status = 'published', updated_at = datetime('now')
       WHERE status = 'scheduled'
         AND published_at IS NOT NULL
         AND published_at <= datetime('now')`
    ).run();
  }
};
