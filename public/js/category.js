document.addEventListener('DOMContentLoaded', async () => {
  const slug = decodeURIComponent(location.pathname.split('/')[2] || '');
  const params = new URLSearchParams(location.search);
  let page = parseInt(params.get('page') || '1', 10);
  let search = params.get('search') || '';

  let category = window.__CATEGORY__?.category;
  let settings = window.__CATEGORY__?.settings || window.SITE?.settings || {};

  async function load() {
    if (!category) {
      try {
        const r = await fetchJSON(`/api/categories/${encodeURIComponent(slug)}`);
        category = r.category;
      } catch (e) {
        document.getElementById('category-grid').innerHTML = '<p class="empty">Category not found.</p>';
        return;
      }
    }

    document.title = (category.seo_title || category.name) + ' - ' + (settings.site_name || 'Umesh Talks');

    const titleEl = document.getElementById('cat-title');
    if (titleEl) titleEl.textContent = category.name;

    const descEl = document.getElementById('cat-desc');
    if (descEl) descEl.textContent = category.description || '';

    const bc = document.getElementById('breadcrumb-cat');
    if (bc) bc.textContent = category.name;

    const data = await fetchJSON(
      `/api/posts?category=${encodeURIComponent(slug)}&page=${page}&search=${encodeURIComponent(search)}`
    );

    renderPosts(data);
    renderRelatedCategories();
  }

  function renderPosts(data) {
    const grid = document.getElementById('category-grid');
    if (!data.posts.length) {
      grid.innerHTML = '<p class="empty">No posts found in this category.</p>';
    } else {
      grid.innerHTML = data.posts.map(p => `<article class="post-card">
        <h3><a href="/post/${encodeURIComponent(p.slug)}">${escapeHtml(p.title)}</a></h3>
        ${p.excerpt ? `<p class="excerpt">${escapeHtml(p.excerpt)}</p>` : ''}
        <div class="card-meta"><span>📅 ${escapeHtml(formatDate(p.published_at || p.created_at))}</span></div>
      </article>`).join('');
    }
    renderPagination(data.pagination);
  }

  function renderPagination(pg) {
    const el = document.getElementById('pagination');
    if (!el) return;
    if (pg.total_pages <= 1) { el.innerHTML = ''; return; }

    let html = '';
    for (let i = 1; i <= pg.total_pages; i++) {
      const u = new URL(location.href);
      u.searchParams.set('page', i);
      if (search) u.searchParams.set('search', search);
      else u.searchParams.delete('search');
      html += `<a class="page-link ${i === pg.page ? 'active' : ''}" href="${u.pathname + u.search}">${i}</a>`;
    }
    el.innerHTML = html;
  }

  async function renderRelatedCategories() {
    const el = document.getElementById('related-categories');
    if (!el) return;
    try {
      const data = await fetchJSON('/api/categories');
      const cats = (data.categories || []).filter(c => c.slug !== slug).slice(0, 10);
      el.innerHTML = cats.map(c =>
        `<li><a href="/category/${encodeURIComponent(c.slug)}">${escapeHtml(c.name)}</a></li>`
      ).join('');
    } catch (e) {}
  }

  const form = document.getElementById('cat-search');
  if (form) {
    form.addEventListener('submit', e => {
      e.preventDefault();
      search = e.target.q.value.trim();
      page = 1;
      const u = new URL(location.href);
      u.searchParams.set('page', 1);
      if (search) u.searchParams.set('search', search);
      else u.searchParams.delete('search');
      history.pushState({}, '', u);
      load();
    });
  }

  await load();
});
