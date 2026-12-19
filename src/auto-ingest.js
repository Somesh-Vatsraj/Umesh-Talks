// auto-ingest.js — Multi-site RSS/Sitemap -> Gemini Rewrite -> /api/admin/posts

const SOURCE_FEEDS = [
  'https://example-site-1.in/feed/',
  'https://example-site-2.in/feed/',
  'https://example-site-3.in/feed/',
];

const CATEGORY_ID_MAP = {
  'latest-jobs': 1,
  'sarkari-results': 2,
  'admit-cards': 3,
  'answer-keys': 4,
  'sarkari-yojana': 5,
  'scholarships': 6,
  'admissions': 7,
};

function slugify(str = '') {
  return String(str)
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-');
}

function extractItemsFromXml(xml) {
  const items = [];
  const matches = xml.match(/<item[\s\S]*?<\/item>/gi) || [];
  for (const block of matches) {
    const getTag = (tag) => {
      const m = block.match(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)<\\/${tag}>`, 'i'));
      return m ? m[1].replace(/<!\[CDATA\[|\]\]>/g, '').trim() : '';
    };
    const link = getTag('link');
    const title = getTag('title');
    const desc = getTag('description') || getTag('content:encoded');
    if (link && title) items.push({ title, link, rawHtml: desc });
  }
  return items;
}

async function rewriteWithGemini(apiKey, item) {
  const prompt = `
You are an editor for an Indian Sarkari Result & Jobs portal.
Rewrite the following post into clean, original Hindi/Hinglish HTML for a CMS.
Return STRICT JSON only with keys:
title, slug, excerpt, content_html, category_slug, seo_title, meta_description, important_links (array of {label, url}).

Source Title: ${item.title}
Source URL: ${item.link}
Source Content: ${item.rawHtml.slice(0, 6000)}
`;

  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(apiKey)}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: { responseMimeType: 'application/json' },
      }),
    }
  );

  if (!res.ok) {
    throw new Error(`Gemini error ${res.status}: ${await res.text()}`);
  }

  const data = await res.json();
  const text = data?.candidates?.[0]?.content?.parts?.[0]?.text || '{}';
  return JSON.parse(text);
}

export async function runAutoIngest(env) {
  const results = [];

  for (const feedUrl of SOURCE_FEEDS) {
    try {
      const feedRes = await fetch(feedUrl, { headers: { 'User-Agent': 'Mozilla/5.0' } });
      if (!feedRes.ok) continue;
      const xml = await feedRes.text();
      const items = extractItemsFromXml(xml).slice(0, 5);

      for (const item of items) {
        const rewritten = await rewriteWithGemini(env.GEMINI_API_KEY, item);
        const slug = slugify(rewritten.slug || rewritten.title || item.title);
        const catId = CATEGORY_ID_MAP[rewritten.category_slug] || 1;

        const payload = {
          title: rewritten.title || item.title,
          slug,
          excerpt: rewritten.excerpt || '',
          content_html: rewritten.content_html || '',
          featured_image: env.DEFAULT_FEATURED_IMAGE || '', // या /api/admin/upload से आया URL
          status: 'published',
          primary_category_id: catId,
          category_ids: [catId],
          seo_title: rewritten.seo_title || rewritten.title || item.title,
          meta_description: rewritten.meta_description || rewritten.excerpt || '',
          important_links: Array.isArray(rewritten.important_links) ? rewritten.important_links : [],
        };

        // Note: आपके handleApi में /api/admin/* requireAdmin से प्रोटेक्टेड है।
        // Cron से चलाने के लिए या तो internal helper savePost(env, payload, 1, null) कॉल करें
        // या admin cookie/token भेजें।
        const postRes = await fetch(`${env.SITE_BASE_URL}/api/admin/posts`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Cookie': env.ADMIN_SESSION_COOKIE || '',
          },
          body: JSON.stringify(payload),
        });

        const body = await postRes.json().catch(() => ({}));
        results.push({ feedUrl, slug, status: postRes.status, body });
      }
    } catch (err) {
      results.push({ feedUrl, error: err.message });
    }
  }

  return results;
}
