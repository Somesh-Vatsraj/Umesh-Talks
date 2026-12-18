document.addEventListener('DOMContentLoaded', async () => {
  const parts = location.pathname.split('/').filter(Boolean);
  // /post/my-slug -> 'my-slug', /my-slug -> 'my-slug'
  const slug = decodeURIComponent(parts[parts.length - 1] || '');
  console.log('Slug:', slug);

  let data = window.__POST_DATA__;

  if (!data || (!data.post && !data.title)) {
    try {
      data = await fetchJSON(`/api/posts/${encodeURIComponent(slug)}`);
      console.log('API Data:', data);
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

  const setText = (id, text) => {
    const el = document.getElementById(id);
    if (el) el.textContent = text || '';
  };

  document.title = (post.seo_title || post.title) + ' - ' + (data.settings?.site_name || 'Umesh Talks');

  const metaDesc = document.querySelector('meta[name="description"]');
  if (metaDesc && post.meta_description) metaDesc.content = post.meta_description;

  setText('post-title', post.title);
  setText('post-date', formatDate(post.published_at || post.created_at));
  setText('post-updated', formatDate(post.updated_at));
  setText('breadcrumb-post', post.title);

  const catHtml = post.category_slug
    ? `<a href="/category/${encodeURIComponent(post.category_slug)}">${escapeHtml(post.category_name || '')}</a>`
    : '';

  const catEl = document.getElementById('post-category');
  if (catEl) catEl.innerHTML = catHtml;

  const bcCat = document.getElementById('breadcrumb-cat');
  if (bcCat) bcCat.innerHTML = catHtml;

  const img = document.getElementById('post-image');
  if (img) {
    if (post.featured_image) {
      img.src = post.featured_image;
      img.alt = post.title;
      img.hidden = false;
    } else {
      img.hidden = true;
    }
  }

  const content = document.getElementById('post-content');
  if (content) {
    content.innerHTML = post.content_html || `<p>${escapeHtml(post.excerpt || '')}</p>`;

    content.querySelectorAll('table').forEach(t => {
      if (!t.parentElement.classList.contains('table-wrap')) {
        const w = document.createElement('div');
        w.className = 'table-wrap';
        t.parentNode.insertBefore(w, t);
        w.appendChild(t);
      }
    });
  }

  const links = post.important_links || [];
  const linksEl = document.getElementById('important-links');
  if (linksEl) {
    linksEl.innerHTML = links.length
      ? `<h2>Important Links</h2>
        <div class="important-links">
          ${links.map(l => `<a class="btn btn-blue" href="${escapeHtml(l.url)}" target="_blank" rel="noopener nofollow">${escapeHtml(l.label)}</a>`).join('')}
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
            <h3><a href="/post/${encodeURIComponent(p.slug)}">${escapeHtml(p.title)}</a></h3>
            <div class="card-meta"><span>📅 ${escapeHtml(formatDate(p.published_at || p.created_at))}</span></div>
          </article>`).join('')}
        </div>`
      : '';
  }
});
