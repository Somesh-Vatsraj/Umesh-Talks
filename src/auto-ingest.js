import { slugify, nowIso, safeUrl } from './utils.js';

// यहाँ अपनी 3-4 सोर्स वेबसाइट्स की RSS/Feed URLs डालें
const SOURCE_FEEDS = [
  'https://onlineupdatestm.co.in/feed/',
];

const CATEGORY_ID_MAP = {
  'latest-jobs': 1,
  'sarkari-results': 2,
  'admit-cards': 3,
  'answer-keys': 4,
  'sarkari-yojana': 5,
  'scholarships': 6,
  'admissions': 7,
  'private-jobs': 8,
  'upcoming-jobs': 9,
  'documents': 10,
};

const MAX_ITEMS_PER_FEED = 2; // Free tier rate limit से बचने के लिए छोटा batch

function decodeEntities(str = '') {
  return String(str)
    .replace(/<![CDATA[|]]>/g, '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#039;/g, "'")
    .trim();
}

function extractItemsFromXml(xml = '') {
  const items = [];
  const matches = xml.match(/<item[\s\S]*?<\/item>/gi) || [];
  for (const block of matches) {
    const getTag = (tag) => {
      const m = block.match(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)<\\/${tag}>`, 'i'));
      return m ? decodeEntities(m[1]) : '';
    };
    const link = getTag('link');
    const title = getTag('title');
    const rawHtml = getTag('content:encoded') || getTag('description');
    if (link && title) {
      items.push({ title, link, rawHtml });
    }
  }
  return items;
}

function parseJsonSafe(rawText = '') {
  const cleaned = String(rawText)
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  return JSON.parse(cleaned);
}

async function rewriteWithGemini(apiKey, item) {
  const prompt = `
You are an editor for an Indian Sarkari Result, Admit Card & Jobs portal.
Rewrite the following post into clean, original Hindi/Hinglish HTML for a CMS.
Do NOT copy sentences verbatim; keep facts, dates, and official links accurate.
Return STRICT JSON only with keys:
{
  "title": "string",
  "slug": "string",
  "excerpt": "string",
  "content_html": "string",
  "category_slug": "latest-jobs|sarkari-results|admit-cards|answer-keys|sarkari-yojana|scholarships|admissions|private-jobs|upcoming-jobs|documents",
  "seo_title": "string",
  "meta_description": "string",
  "important_links": [{"label": "string", "url": "https://..."}]
}

Source Title: ${item.title}
Source URL: ${item.link}
Source HTML/Text: ${String(item.rawHtml || '').slice(0, 6000)}
`;

  const cleanKey = String(apiKey || '').trim();
  const isAqToken = cleanKey.startsWith('AQ.');
  const baseUrl = '[https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent](https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent)';
  const endpoint = isAqToken
    ? baseUrl
    : `${baseUrl}?key=${encodeURIComponent(cleanKey)}`;

  const headers = { 'Content-Type': 'application/json' };
  if (isAqToken) {
    headers['Authorization'] = `Bearer ${cleanKey}`;
  }

  const res = await fetch(endpoint, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: { responseMimeType: 'application/json' },
    }),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`Gemini error ${res.status}: ${errText.slice(0, 300)}`);
  }

  const data = await res.json();
  const text = data?.candidates?.[0]?.content?.parts?.[0]?.text || '{}';
  return parseJsonSafe(text);
}

async function ensureIngestTable(env) {
  await env.DB.prepare(
    `CREATE TABLE IF NOT EXISTS ingest_logs (
      source_url TEXT PRIMARY KEY,
      slug TEXT NOT NULL,
      created_at TEXT NOT NULL
    )`
  ).run();
}

async function isAlreadyIngested(env, sourceUrl, slug) {
  const byUrl = await env.DB.prepare(
    'SELECT source_url FROM ingest_logs WHERE source_url = ?'
  ).bind(sourceUrl).first();
  if (byUrl) return true;

  const bySlug = await env.DB.prepare(
    'SELECT id FROM posts WHERE LOWER(slug) = LOWER(?)'
  ).bind(slug).first();
  return Boolean(bySlug);
}

async function resolveCategoryId(env, categorySlug) {
  const normalized = slugify(categorySlug || 'latest-jobs');
  if (CATEGORY_ID_MAP[normalized]) {
    const row = await env.DB.prepare(
      'SELECT id FROM categories WHERE LOWER(slug) = LOWER(?)'
    ).bind(normalized).first();
    if (row?.id) return row.id;
  }
  const firstCat = await env.DB.prepare('SELECT id FROM categories ORDER BY id ASC LIMIT 1').first();
  return firstCat?.id || CATEGORY_ID_MAP[normalized] || 1;
}

async function insertPostDirect(env, payload) {
  const publishedAt = nowIso();
  const ins = await env.DB.prepare(
    `INSERT INTO posts (
      title, slug, excerpt, content_html, featured_image,
      status, published_at, primary_category_id, seo_title, meta_description
    ) VALUES (?, ?, ?, ?, ?, 'published', ?, ?, ?, ?)`
  ).bind(
    payload.title,
    payload.slug,
    payload.excerpt,
    payload.content_html,
    payload.featured_image,
    publishedAt,
    payload.primary_category_id,
    payload.seo_title,
    payload.meta_description
  ).run();

  const postId = ins.meta.last_row_id;

  await env.DB.prepare(
    'INSERT OR IGNORE INTO post_categories (post_id, category_id) VALUES (?, ?)'
  ).bind(postId, payload.primary_category_id).run();

  for (let i = 0; i < payload.important_links.length; i++) {
    const l = payload.important_links[i];
    await env.DB.prepare(
      'INSERT INTO important_links (post_id, label, url, sort_order) VALUES (?, ?, ?, ?)'
    ).bind(postId, l.label, l.url, i).run();
  }

  await env.DB.prepare(
    'INSERT OR IGNORE INTO ingest_logs (source_url, slug, created_at) VALUES (?, ?, ?)'
  ).bind(payload.source_url, payload.slug, publishedAt).run();

  return postId;
}

export async function runAutoIngest(env) {
  if (!env.GEMINI_API_KEY) {
    return { ok: false, error: 'GEMINI_API_KEY missing' };
  }

  await ensureIngestTable(env);

  const summary = {
    processed: 0,
    inserted: 0,
    skipped: 0,
    errors: [],
  };

  for (const feedUrl of SOURCE_FEEDS) {
    try {
      const res = await fetch(feedUrl, {
        headers: { 'User-Agent': 'Mozilla/5.0 (compatible; UmeshTalksBot/1.0)' },
      });
      if (!res.ok) {
        summary.errors.push({ feedUrl, error: `Feed HTTP ${res.status}` });
        continue;
      }

      const xml = await res.text();
      const items = extractItemsFromXml(xml).slice(0, MAX_ITEMS_PER_FEED);

      for (const item of items) {
        summary.processed++;
        const baseSlug = slugify(item.title).slice(0, 90) || `post-${Date.now()}`;

        if (await isAlreadyIngested(env, item.link, baseSlug)) {
          summary.skipped++;
          continue;
        }

        const rewritten = await rewriteWithGemini(env.GEMINI_API_KEY, item);
        const finalSlug = slugify(rewritten.slug || rewritten.title || baseSlug).slice(0, 90) || baseSlug;

        if (await isAlreadyIngested(env, item.link, finalSlug)) {
          summary.skipped++;
          continue;
        }

        const catId = await resolveCategoryId(env, rewritten.category_slug);
        const links = Array.isArray(rewritten.important_links)
          ? rewritten.important_links
              .map((l) => ({ label: String(l?.label || '').trim(), url: safeUrl(l?.url || '') }))
              .filter((l) => l.label && l.url)
          : [];

        const title = String(rewritten.title || item.title).trim();
        const excerpt = String(rewritten.excerpt || '').trim();
        const payload = {
          source_url: item.link,
          title,
          slug: finalSlug,
          excerpt,
          content_html: String(rewritten.content_html || '').trim(),
          featured_image: safeUrl(env.DEFAULT_FEATURED_IMAGE || ''),
          primary_category_id: catId,
          seo_title: String(rewritten.seo_title || title).trim(),
          meta_description: String(rewritten.meta_description || excerpt).trim(),
          important_links: links,
        };

        await insertPostDirect(env, payload);
        summary.inserted++;
      }
    } catch (err) {
      summary.errors.push({ feedUrl, error: err?.message || String(err) });
    }
  }

  return summary;
}
