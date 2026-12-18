document.addEventListener('DOMContentLoaded', async () => {
  const parts = location.pathname.split('/').filter(Boolean);
  const slug = decodeURIComponent(parts[parts.length - 1] || '').trim();

  let data = window.__POST_DATA__;

  if (!data || (!data.post && !data.title)) {
    try {
      data = await fetchJSON(`/api/posts/${encodeURIComponent(slug)}`);
    } catch (e) {
      console.error('Fetch error:', e);
      const root = document.getElementById('post-root');
      if (root) root.innerHTML = '<p class="empty">Post not found.</p>';
      return;
    }
  }

  const post = data.post || data;
  if (!post || !post.title) {
    console.error('Invalid post data:', data);
    return;
  }

  const origin = window.location.origin;
  const pageUrl = origin + window.location.pathname;
  const settings = data.settings || window.SITE?.settings || {};
  const siteName =
    settings.site_name ||
    document.title.split('-').pop()?.trim() ||
    window.location.hostname ||
    'Umesh Talks';

  const toAbsUrl = (u) => {
    if (!u) return origin + '/logo.svg';
    return /^https?:\/\//i.test(u) ? u : origin + (u.startsWith('/') ? u : '/' + u);
  };

  const isSafeUrl = (u) => {
    if (!u) return false;
    try {
      const parsed = new URL(u, origin);
      return parsed.protocol === 'http:' || parsed.protocol === 'https:';
    } catch {
      return false;
    }
  };

  const setText = (id, text) => {
    const el = document.getElementById(id);
    if (el) el.textContent = text || '';
  };

  const upsertMeta = (attr, key, value) => {
    if (!value) return;
    let el = document.querySelector(`meta[${attr}="${key}"]`);
    if (!el) {
      el = document.createElement('meta');
      el.setAttribute(attr, key);
      document.head.appendChild(el);
    }
    el.setAttribute('content', value);
  };

  const pageTitle = (post.seo_title || post.title) + ' - ' + siteName;
  const description =
    post.meta_description ||
    post.excerpt ||
    `${post.title} - Latest update on ${siteName}.`;
  const imageAbs = toAbsUrl(post.featured_image || settings.logo_url);

  document.title = pageTitle;

  let canonical = document.querySelector('link[rel="canonical"]');
  if (!canonical) {
    canonical = document.createElement('link');
    canonical.rel = 'canonical';
    document.head.appendChild(canonical);
  }
  canonical.href = pageUrl;

  upsertMeta('name', 'description', description);
  upsertMeta('name', 'author', siteName);
  upsertMeta('property', 'og:type', 'article');
  upsertMeta('property', 'og:site_name', siteName);
  upsertMeta('property', 'og:title', post.seo_title || post.title);
  upsertMeta('property', 'og:description', description);
  upsertMeta('property', 'og:url', pageUrl);
  upsertMeta('property', 'og:image', imageAbs);
  upsertMeta('name', 'twitter:card', 'summary_large_image');
  upsertMeta('name', 'twitter:title', post.seo_title || post.title);
  upsertMeta('name', 'twitter:description', description);
  upsertMeta('name', 'twitter:image', imageAbs);

  setText('post-title', post.title);
  setText('post-date', formatDate(post.published_at || post.created_at));
  setText('post-updated', formatDate(post.updated_at));
  setText('breadcrumb-post', post.title);

  const catHtml = post.category_slug
    ? `<a href="/category/${encodeURIComponent(post.category_slug)}">${escapeHtml(post.category_name || post.category_slug)}</a>`
    : '';

  const catEl = document.getElementById('post-category');
  if (catEl) catEl.innerHTML = catHtml;

  const bcCat = document.getElementById('breadcrumb-cat');
  if (bcCat) bcCat.innerHTML = catHtml;

  const img = document.getElementById('post-image');
  if (img) {
    if (post.featured_image && isSafeUrl(post.featured_image)) {
      img.src = post.featured_image;
      img.alt = post.title;
      img.loading = 'eager';
      img.hidden = false;
    } else {
      img.hidden = true;
    }
  }

  const content = document.getElementById('post-content');
  if (content) {
    content.innerHTML = post.content_html || `<p>${escapeHtml(post.excerpt || '')}</p>`;

    content.querySelectorAll('table').forEach(t => {
      if (!t.parentElement?.classList.contains('table-wrap')) {
        const w = document.createElement('div');
        w.className = 'table-wrap';
        t.parentNode.insertBefore(w, t);
        w.appendChild(t);
      }
    });

    content.querySelectorAll('img').forEach(i => {
      if (!i.hasAttribute('loading')) i.setAttribute('loading', 'lazy');
      if (!i.getAttribute('alt')) i.setAttribute('alt', post.title);
    });
  }

  const links = (post.important_links || []).filter(l => l && l.url && isSafeUrl(l.url));
  const linksEl = document.getElementById('important-links');
  if (linksEl) {
    linksEl.innerHTML = links.length
      ? `<h2>Important Links</h2>
        <div class="important-links">
          ${links.map(l => `<a class="btn btn-blue" href="${escapeHtml(l.url)}" target="_blank" rel="noopener nofollow">${escapeHtml(l.label || 'Open Link')}</a>`).join('')}
        </div>`
      : '';
  }

  const rel = data.related || [];
  const relEl = document.getElementById('related-posts');
  if (relEl) {
    relEl.innerHTML = rel.length
      ? `<h2>Related Posts</h2>
        <div class="card-grid">
          ${rel.map(p => `<article class="post-card">
            <h3><a href="/post/${encodeURIComponent((p.slug || '').trim())}">${escapeHtml(p.title)}</a></h3>
            <div class="card-meta"><span>📅 ${escapeHtml(formatDate(p.published_at || p.created_at))}</span></div>
          </article>`).join('')}
        </div>`
      : '';
  }

  // Article + Breadcrumb Schema for SEO
  let schemaEl = document.getElementById('post-schema-ld');
  if (!schemaEl) {
    schemaEl = document.createElement('script');
    schemaEl.type = 'application/ld+json';
    schemaEl.id = 'post-schema-ld';
    document.head.appendChild(schemaEl);
  }

  const breadcrumbItems = [
    { '@type': 'ListItem', position: 1, name: 'Home', item: origin + '/' }
  ];
  if (post.category_slug) {
    breadcrumbItems.push({
      '@type': 'ListItem',
      position: 2,
      name: post.category_name || post.category_slug,
      item: `${origin}/category/${encodeURIComponent(post.category_slug)}`
    });
  }
  breadcrumbItems.push({
    '@type': 'ListItem',
    position: breadcrumbItems.length + 1,
    name: post.title,
    item: pageUrl
  });

  const articleSchema = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'NewsArticle',
        headline: post.title,
        description,
        image: [imageAbs],
        datePublished: post.published_at || post.created_at || undefined,
        dateModified: post.updated_at || post.published_at || post.created_at || undefined,
        mainEntityOfPage: { '@type': 'WebPage', '@id': pageUrl },
        publisher: {
          '@type': 'Organization',
          name: siteName,
          logo: { '@type': 'ImageObject', url: toAbsUrl(settings.logo_url) }
        }
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: breadcrumbItems
      }
    ]
  };
  schemaEl.textContent = JSON.stringify(articleSchema);
});
