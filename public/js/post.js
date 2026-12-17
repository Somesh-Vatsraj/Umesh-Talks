document.addEventListener('DOMContentLoaded', async () => {
  const slug = decodeURIComponent(location.pathname.split('/')[2] || '');
  let data = window.__POST_DATA__;

  if (!data) {
    try {
      data = await fetchJSON(`/api/posts/${encodeURIComponent(slug)}`);
    } catch (e) {
      document.getElementById('post-root').innerHTML = '<p class="empty">Post not found.</p>';
      return;
    }
  }

  const post = data.post;
  document.title = (post.seo_title || post.title) + ' - ' + (data.settings?.site_name || 'Umesh Talks');

  const metaDesc = document.querySelector('meta[name="description"]');
  if (metaDesc && post.meta_description) metaDesc.content = post.meta_description;

  document.getElementById('post-title').textContent = post.title;
  document.getElementById('post-date').textContent = formatDate(post.published_at || post.created_at);
  document.getElementById('post-updated').textContent = formatDate(post.updated_at);

  const catEl = document.getElementById('post-category');
  if (catEl) {
    catEl.innerHTML = post.category_slug
      ? `<a href="/category/${encodeURIComponent(post.category_slug)}">${escapeHtml(post.category_name || '')}</a>`
      : '';
  }

  const bcCat = document.getElementById('breadcrumb-cat');
  if (bcCat) {
    bcCat.innerHTML = post.category_slug
      ? `<a href="/category/${encodeURIComponent(post.category_slug)}">${escapeHtml(post.category_name || '')}</a>`
      : '';
  }

  const bcPost = document.getElementById('breadcrumb-post');
  if (bcPost) bcPost.textContent = post.title;

  const img = document.getElementById('post-image');
  if (post.featured_image) {
    img.src = post.featured_image;
    img.alt = post.title;
    img.hidden = false;
  } else {
    img.hidden = true;
  }

  const content = document.getElementById('post-content');
  content.innerHTML = post.content_html || `<p>${escapeHtml(post.excerpt || '')}</p>`;

  // Wrap tables for responsive scrolling
  content.querySelectorAll('table').forEach(t => {
    if (!t.parentElement.classList.contains('table-wrap')) {
      const w = document.createElement('div');
      w.className = 'table-wrap';
      t.parentNode.insertBefore(w, t);
      w.appendChild(t);
    }
  });

  const links = post.important_links || [];
  const linksEl = document.getElementById('important-links');
  if (links.length) {
    linksEl.innerHTML = `<h2>Important Links</h2>
      <div class="important-links">
        ${links.map(l => `<a class="btn btn-blue" href="${escapeHtml(l.url)}" target="_blank" rel="noopener nofollow">${escapeHtml(l.label)}</a>`).join('')}
      </div>`;
  } else {
    linksEl.innerHTML = '';
  }

  const rel = data.related || [];
  const relEl = document.getElementById('related-posts');
  if (rel.length) {
    relEl.innerHTML = `<h2>Related Posts</h2>
      <div class="card-grid">
        ${rel.map(p => `<article class="post-card">
          <h3><a href="/post/${encodeURIComponent(p.slug)}">${escapeHtml(p.title)}</a></h3>
          <div class="card-meta"><span>📅 ${escapeHtml(formatDate(p.published_at || p.created_at))}</span></div>
        </article>`).join('')}
      </div>`;
  } else {
    relEl.innerHTML = '';
  }
});
