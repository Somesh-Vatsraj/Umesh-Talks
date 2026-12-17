import { escapeHtml, jsonForScript, safeUrl } from './utils.js';

function xmlEscape(s = '') {
  return String(s).replace(/[&<>"']/g, c => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;'
  }[c]));
}

export async function handleSitemap(request, env) {
  const url = new URL(request.url);
  const origin = url.origin;

  const posts = await env.DB.prepare(
    `SELECT slug, updated_at FROM posts
     WHERE status = 'published'
       AND (published_at IS NULL OR published_at <= datetime('now'))
     ORDER BY updated_at DESC`
  ).all();

  const cats = await env.DB.prepare(
    'SELECT slug, updated_at FROM categories ORDER BY name'
  ).all();

  let xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n`;

  const add = (loc, lastmod) => {
    xml += `<url><loc>${xmlEscape(loc)}</loc>`;
    if (lastmod) xml += `<lastmod>${xmlEscape(lastmod)}</lastmod>`;
    xml += `</url>\n`;
  };

  add(`${origin}/`, null);
  for (const p of posts.results) add(`${origin}/post/${p.slug}`, p.updated_at);
  for (const c of cats.results) add(`${origin}/category/${c.slug}`, c.updated_at);

  for (const page of ['about', 'contact', 'privacy-policy', 'disclaimer', 'terms-conditions']) {
    add(`${origin}/${page}`, null);
  }

  xml += `</urlset>`;
  return new Response(xml, {
    headers: {
      'Content-Type': 'application/xml; charset=utf-8',
      'Cache-Control': 'public, max-age=3600'
    }
  });
}

export async function handleRobots(request, env) {
  const url = new URL(request.url);
  const body = `User-agent: *\nAllow: /\nDisallow: /admin\nDisallow: /api/admin\nSitemap: ${url.origin}/sitemap.xml\n`;
  return new Response(body, {
    headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'public, max-age=3600' }
  });
}

export async function handleRss(request, env) {
  const url = new URL(request.url);
  const origin = url.origin;
  const siteName = await getSetting(env, 'site_name') || env.SITE_NAME || 'Umesh Talks';

  const posts = await env.DB.prepare(
    `SELECT title, slug, excerpt, published_at, created_at FROM posts
     WHERE status = 'published'
       AND (published_at IS NULL OR published_at <= datetime('now'))
     ORDER BY COALESCE(published_at, created_at) DESC LIMIT 20`
  ).all();

  let rss = `<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0"><channel>\n`;
  rss += `<title>${xmlEscape(siteName)}</title>\n`;
  rss += `<link>${xmlEscape(origin)}</link>\n`;
  rss += `<description>${xmlEscape('Latest Sarkari Naukri, Results, Admit Cards and Yojana updates')}</description>\n`;
  rss += `<language>en-in</language>\n`;

  for (const p of posts.results) {
    const link = `${origin}/post/${p.slug}`;
    rss += `<item>\n<title>${xmlEscape(p.title)}</title>\n`;
    rss += `<link>${xmlEscape(link)}</link>\n`;
    rss += `<guid isPermaLink="true">${xmlEscape(link)}</guid>\n`;
    rss += `<description>${xmlEscape(p.excerpt || p.title)}</description>\n`;
    rss += `<pubDate>${new Date((p.published_at || p.created_at).replace(' ', 'T') + 'Z').toUTCString()}</pubDate>\n`;
    rss += `</item>\n`;
  }

  rss += `</channel></rss>`;
  return new Response(rss, {
    headers: { 'Content-Type': 'application/rss+xml; charset=utf-8', 'Cache-Control': 'public, max-age=1800' }
  });
}

async function getSetting(env, key) {
  const row = await env.DB.prepare('SELECT value FROM website_settings WHERE key = ?').bind(key).first();
  return row?.value || '';
}

export function injectPostMeta(html, post, { siteName, origin }) {
  const title = post.seo_title || `${post.title} - ${siteName}`;
  const desc = post.meta_description || post.excerpt || `${post.title} - ${siteName}`;
  const canonical = post.canonical_url || `${origin}/post/${post.slug}`;
  const image = post.featured_image || `${origin}/logo.svg`;

  const ld = {
    '@context': 'https://schema.org',
    '@type': 'Article',
    headline: post.title,
    description: desc,
    image: [image],
    datePublished: post.published_at || post.created_at,
    dateModified: post.updated_at,
    author: { '@type': 'Organization', name: siteName },
    publisher: {
      '@type': 'Organization',
      name: siteName,
      logo: { '@type': 'ImageObject', url: `${origin}/logo.svg` }
    },
    mainEntityOfPage: { '@type': 'WebPage', '@id': canonical }
  };

  const breadcrumb = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Home', item: `${origin}/` },
      ...(post.category_slug ? [{
        '@type': 'ListItem', position: 2, name: post.category_name, item: `${origin}/category/${post.category_slug}`
      }] : []),
      { '@type': 'ListItem', position: post.category_slug ? 3 : 2, name: post.title, item: canonical }
    ]
  };

  return html
    .replace(/<!--SEO_TITLE-->/g, escapeHtml(title))
    .replace(/<!--SEO_DESC-->/g, escapeHtml(desc))
    .replace(/<!--SEO_CANONICAL-->/g, escapeHtml(canonical))
    .replace(/<!--SEO_IMAGE-->/g, escapeHtml(image))
    .replace(/<!--SEO_JSONLD-->/g, jsonForScript([ld, breadcrumb]))
    .replace(/<!--SEO_ROBOTS-->/g, 'index,follow');
}

export function injectCategoryMeta(html, category, { siteName, origin }) {
  const title = category.seo_title || `${category.name} - ${siteName}`;
  const desc = category.meta_description || category.description || `${category.name} updates on ${siteName}`;
  const canonical = `${origin}/category/${category.slug}`;
  const image = `${origin}/logo.svg`;

  const ld = {
    '@context': 'https://schema.org',
    '@type': 'CollectionPage',
    name: category.name,
    description: desc,
    url: canonical,
    isPartOf: { '@type': 'WebSite', name: siteName, url: `${origin}/` }
  };

  const breadcrumb = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Home', item: `${origin}/` },
      { '@type': 'ListItem', position: 2, name: category.name, item: canonical }
    ]
  };

  return html
    .replace(/<!--SEO_TITLE-->/g, escapeHtml(title))
    .replace(/<!--SEO_DESC-->/g, escapeHtml(desc))
    .replace(/<!--SEO_CANONICAL-->/g, escapeHtml(canonical))
    .replace(/<!--SEO_IMAGE-->/g, escapeHtml(image))
    .replace(/<!--SEO_JSONLD-->/g, jsonForScript([ld, breadcrumb]))
    .replace(/<!--SEO_ROBOTS-->/g, 'index,follow');
}
