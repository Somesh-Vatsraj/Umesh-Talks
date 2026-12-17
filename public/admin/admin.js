(function () {
  const state = { admin: null, csrf: '', settings: {} };
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];

  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[c]));

  const fv = (form, name) => form.querySelector(`[name="${name}"]`)?.value ?? '';

  function slugify(s) {
    return String(s || '').trim().toLowerCase()
      .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  }

  async function api(path, opts = {}) {
    const headers = { Accept: 'application/json', ...(opts.headers || {}) };
    if (opts.body && !(opts.body instanceof FormData)) {
      headers['Content-Type'] = 'application/json';
    }
    const method = (opts.method || 'GET').toUpperCase();
    if (state.csrf && ['POST', 'PUT', 'PATCH', 'DELETE'].includes(method)) {
      headers['X-CSRF-Token'] = state.csrf;
    }

    const res = await fetch(path, {
      ...opts,
      headers,
      credentials: 'include'
    });

    const data = await res.json().catch(() => ({}));
    if (res.status === 401) {
      location.href = '/admin/login';
      throw new Error('Unauthorized');
    }
    if (!res.ok) throw new Error(data.error || 'Request failed');
    return data;
  }

  function go(path) {
    history.pushState({}, '', path);
    route();
  }

  document.addEventListener('click', e => {
    const a = e.target.closest('[data-link]');
    if (a) {
      e.preventDefault();
      go(a.getAttribute('href'));
    }
  });

  async function boot() {
    try {
      const me = await api('/api/admin/me');
      state.admin = me.admin;
      state.csrf = me.csrf_token;
    } catch (e) {
      return;
    }
    renderShell();
    window.addEventListener('popstate', route);
    route();
  }

  function renderShell() {
    const app = document.getElementById('admin-app');
    app.innerHTML = `
      <div class="admin-layout">
        <aside class="admin-sidebar" id="admin-sidebar">
          <div class="sidebar-brand">
            <img src="/logo.svg" alt="">
            <span>Umesh Talks</span>
          </div>
          <nav class="sidebar-nav">
            <a class="side-link" href="/admin" data-link>Dashboard</a>
            <a class="side-link" href="/admin/posts/new" data-link>Add New Post</a>
            <a class="side-link" href="/admin/posts" data-link>All Posts</a>
            <a class="side-link" href="/admin/categories" data-link>Categories</a>
            <a class="side-link" href="/admin/updates" data-link>Latest Updates</a>
            <a class="side-link" href="/admin/media" data-link>Media Library</a>
            <a class="side-link" href="/admin/seo" data-link>SEO Settings</a>
            <a class="side-link" href="/admin/settings" data-link>Website Settings</a>
            <a class="side-link" href="/admin/nav" data-link>Navigation Menu</a>
          </nav>
          <div class="sidebar-footer">
            <button class="btn btn-danger" id="logout-btn" style="width:100%">Logout</button>
          </div>
        </aside>

        <div class="admin-main">
          <header class="admin-topbar">
            <button class="mobile-menu-btn" id="mobile-menu-btn">☰</button>
            <h1>Admin Panel</h1>
            <span>${esc(state.admin.username)}</span>
          </header>
          <div class="admin-content" id="admin-main"></div>
        </div>
      </div>`;

    $('#logout-btn').onclick = async () => {
      try { await api('/api/admin/logout', { method: 'POST' }); } catch (e) {}
      location.href = '/admin/login';
    };

    const sidebar = $('#admin-sidebar');
    const backdrop = document.createElement('div');
    backdrop.className = 'sidebar-backdrop';
    backdrop.style.display = 'none';
    document.body.appendChild(backdrop);

    $('#mobile-menu-btn').onclick = () => {
      const open = sidebar.classList.toggle('open');
      backdrop.style.display = open ? 'block' : 'none';
    };
    backdrop.onclick = () => {
      sidebar.classList.remove('open');
      backdrop.style.display = 'none';
    };
    $$('.side-link').forEach(a => a.addEventListener('click', () => {
      sidebar.classList.remove('open');
      backdrop.style.display = 'none';
    }));
  }

  function route() {
    const path = location.pathname;
    const main = $('#admin-main');
    if (!main) return;

    $$('.side-link').forEach(a => {
      const href = a.getAttribute('href');
      a.classList.toggle('active', href === path || (href !== '/admin' && path.startsWith(href)));
    });

    if (path === '/admin' || path === '/admin/') return renderDashboard(main);
    if (path === '/admin/posts') return renderPosts(main);
    if (path === '/admin/posts/new') return renderPostEditor(main, null);
    const m = path.match(/^\/admin\/posts\/(\d+)\/edit$/);
    if (m) return renderPostEditor(main, m[1]);
    if (path === '/admin/categories') return renderCategories(main);
    if (path === '/admin/updates') return renderUpdates(main);
    if (path === '/admin/media') return renderMedia(main);
    if (path === '/admin/settings') return renderSettings(main);
    if (path === '/admin/seo') return renderSeo(main);
    if (path === '/admin/nav') return renderNavSettings(main);

    main.innerHTML = '<div class="panel"><h2>Not found</h2></div>';
  }

  /* ============ DASHBOARD ============ */
  async function renderDashboard(main) {
    main.innerHTML = '<div class="panel"><p>Loading...</p></div>';
    const data = await api('/api/admin/dashboard');

    main.innerHTML = `
      <div class="page-head">
        <h1>Dashboard</h1>
        <a class="btn btn-primary" href="/admin/posts/new" data-link>+ Add New Post</a>
      </div>
      <div class="stat-grid">
        <div class="stat-card"><span>Total Posts</span><strong>${data.total_posts}</strong></div>
        <div class="stat-card"><span>Published Posts</span><strong>${data.published_posts}</strong></div>
        <div class="stat-card"><span>Draft Posts</span><strong>${data.draft_posts}</strong></div>
        <div class="stat-card"><span>Total Categories</span><strong>${data.total_categories}</strong></div>
      </div>
      <div class="panel">
        <h2>Recent Posts</h2>
        <div class="table-wrap">
          <table class="admin-table">
            <thead><tr><th>Title</th><th>Category</th><th>Status</th><th>Date</th></tr></thead>
            <tbody>
              ${(data.recent_posts || []).map(p => `<tr>
                <td><strong>${esc(p.title)}</strong></td>
                <td>${esc(p.category_name || '-')}</td>
                <td><span class="badge ${esc(p.status)}">${esc(p.status)}</span></td>
                <td>${esc((p.published_at || p.created_at || '').slice(0, 10))}</td>
              </tr>`).join('') || '<tr><td colspan="4">No posts yet.</td></tr>'}
            </tbody>
          </table>
        </div>
      </div>`;
  }

  /* ============ POSTS LIST ============ */
  async function renderPosts(main) {
    const params = new URLSearchParams(location.search);
    let page = parseInt(params.get('page') || '1', 10);
    let status = params.get('status') || '';
    let search = params.get('search') || '';

    main.innerHTML = `
      <div class="page-head">
        <h1>All Posts</h1>
        <a class="btn btn-primary" href="/admin/posts/new" data-link>+ Add New Post</a>
      </div>
      <div class="panel">
        <form id="post-filter" class="link-row" style="margin-bottom:12px">
          <input name="search" placeholder="Search title..." value="${esc(search)}">
          <select name="status" style="max-width:160px">
            <option value="">All Status</option>
            <option value="published" ${status === 'published' ? 'selected' : ''}>Published</option>
            <option value="draft" ${status === 'draft' ? 'selected' : ''}>Draft</option>
            <option value="scheduled" ${status === 'scheduled' ? 'selected' : ''}>Scheduled</option>
          </select>
          <button class="btn btn-primary" type="submit">Filter</button>
        </form>
        <div class="table-wrap">
          <table class="admin-table">
            <thead><tr><th>Title</th><th>Category</th><th>Status</th><th>Date</th><th>Actions</th></tr></thead>
            <tbody id="posts-tbody"></tbody>
          </table>
        </div>
        <div class="pagination" id="posts-pagination"></div>
      </div>`;

    async function load() {
      const data = await api(`/api/admin/posts?page=${page}&status=${encodeURIComponent(status)}&search=${encodeURIComponent(search)}`);
      const tbody = $('#posts-tbody');
      tbody.innerHTML = (data.posts || []).map(p => `<tr>
        <td><strong>${esc(p.title)}</strong><br><small>${esc(p.slug)}</small></td>
        <td>${esc(p.category_name || '-')}</td>
        <td><span class="badge ${esc(p.status)}">${esc(p.status)}</span></td>
        <td>${esc((p.published_at || p.created_at || '').slice(0, 10))}</td>
        <td>
          <a class="btn btn-sm" href="/admin/posts/${p.id}/edit" data-link>Edit</a>
          <button class="btn btn-sm btn-danger del-post" data-id="${p.id}">Delete</button>
          <a class="btn btn-sm" href="/post/${encodeURIComponent(p.slug)}" target="_blank">View</a>
        </td>
      </tr>`).join('') || '<tr><td colspan="5">No posts found.</td></tr>';

      tbody.querySelectorAll('.del-post').forEach(btn => {
        btn.onclick = async () => {
          if (!confirm('Delete this post?')) return;
          await api(`/api/admin/posts/${btn.dataset.id}`, { method: 'DELETE' });
          load();
        };
      });

      renderPagination($('#posts-pagination'), data.pagination);
    }

    $('#post-filter').onsubmit = e => {
      e.preventDefault();
      search = fv(e.target, 'search').trim();
      status = fv(e.target, 'status');
      page = 1;
      load();
    };

    await load();
  }

  function renderPagination(container, pg) {
    if (!container) return;
    if (!pg || pg.total_pages <= 1) { container.innerHTML = ''; return; }
    let html = '';
    for (let i = 1; i <= pg.total_pages; i++) {
      html += `<a class="page-link ${i === pg.page ? 'active' : ''}" href="javascript:void(0)" data-page="${i}">${i}</a>`;
    }
    container.innerHTML = html;
    container.querySelectorAll('[data-page]').forEach(a => {
      a.onclick = () => {
        const p = parseInt(a.dataset.page, 10);
        if (p !== pg.page) {
          const u = new URL(location.href);
          u.searchParams.set('page', p);
          history.replaceState({}, '', u);
          route();
        }
      };
    });
  }

  /* ============ POST EDITOR ============ */
  async function renderPostEditor(main, id) {
    main.innerHTML = '<div class="panel"><p>Loading...</p></div>';

    const [catsData, postData] = await Promise.all([
      api('/api/admin/categories'),
      id ? api(`/api/admin/posts/${id}`) : Promise.resolve(null)
    ]);

    const categories = catsData.categories || [];
    const post = postData?.post || null;
    const selectedCatIds = postData?.category_ids || [];
    const links = postData?.important_links || [];

    const linkRowHtml = (label = '', url = '') => `
      <div class="link-row">
        <input class="link-label" placeholder="Label (e.g. Apply Online)" value="${esc(label)}">
        <input class="link-url" placeholder="https://..." value="${esc(url)}">
        <button type="button" class="btn btn-sm btn-danger remove-link">×</button>
      </div>`;

    const catChecks = categories.map(c => `
      <label><input type="checkbox" value="${c.id}" ${selectedCatIds.includes(c.id) ? 'checked' : ''}> ${esc(c.name)}</label>
    `).join('');

    const primaryOpts = categories.map(c => `
      <option value="${c.id}" ${post?.primary_category_id === c.id ? 'selected' : ''}>${esc(c.name)}</option>
    `).join('');

    const linksHtml = (links.length ? links : [{ label: '', url: '' }])
      .map(l => linkRowHtml(l.label, l.url)).join('');

    main.innerHTML = `
      <div class="page-head">
        <h1>${id ? 'Edit Post' : 'Add New Post'}</h1>
        <a class="btn" href="/admin/posts" data-link>← Back to Posts</a>
      </div>

      <form id="post-form" class="panel form-grid">
        <div class="form-row">
          <label>Title *</label>
          <input name="title" value="${esc(post?.title || '')}" required>
        </div>

        <div class="form-row">
          <label>Slug (leave blank to auto-generate)</label>
          <input name="slug" value="${esc(post?.slug || '')}" placeholder="auto">
        </div>

        <div class="form-row">
          <label>Excerpt</label>
          <textarea name="excerpt" rows="2">${esc(post?.excerpt || '')}</textarea>
        </div>

        <div class="form-row">
          <label>Content</label>
          <div class="editor-toolbar">
            <button type="button" data-cmd="bold"><b>B</b></button>
            <button type="button" data-cmd="italic"><i>I</i></button>
            <button type="button" data-cmd="formatBlock" data-value="<h2>">H2</button>
            <button type="button" data-cmd="formatBlock" data-value="<h3>">H3</button>
            <button type="button" data-cmd="insertUnorderedList">UL</button>
            <button type="button" data-cmd="insertOrderedList">OL</button>
            <button type="button" data-cmd="createLink">Link</button>
            <button type="button" data-cmd="insertTable">Table</button>
            <button type="button" id="toggle-html">Switch to HTML</button>
          </div>
          <div id="editor-visual" contenteditable="true" class="editor-area">${post?.content_html || ''}</div>
          <textarea id="editor-html" class="editor-area" hidden>${esc(post?.content_html || '')}</textarea>
        </div>

        <div class="form-row">
          <label>Featured Image URL</label>
          <input type="url" name="featured_image" id="featured_image" value="${esc(post?.featured_image || '')}">
          <input type="file" id="featured_upload" accept="image/*">
          <div id="featured_preview">
            ${post?.featured_image ? `<img src="${esc(post.featured_image)}" style="max-width:200px;border-radius:8px;margin-top:8px">` : ''}
          </div>
        </div>

        <div class="form-row">
          <label>Categories</label>
          <div class="checkbox-grid" id="category-checks">${catChecks}</div>
        </div>

        <div class="form-row">
          <label>Primary Category</label>
          <select name="primary_category_id">
            <option value="">— Select —</option>
            ${primaryOpts}
          </select>
        </div>

        <div class="form-row" style="flex-direction:row;align-items:center;gap:8px">
          <input type="checkbox" name="is_featured" id="is_featured" ${post?.is_featured ? 'checked' : ''}>
          <label for="is_featured">Featured post</label>
        </div>

        <div class="form-row">
          <label>Status</label>
          <select name="status">
            <option value="draft" ${post?.status === 'draft' || !post ? 'selected' : ''}>Draft</option>
            <option value="published" ${post?.status === 'published' ? 'selected' : ''}>Published</option>
            <option value="scheduled" ${post?.status === 'scheduled' ? 'selected' : ''}>Scheduled</option>
          </select>
        </div>

        <div class="form-row">
          <label>Publish Date (for scheduled posts)</label>
          <input type="datetime-local" name="published_at" value="${post?.published_at ? post.published_at.replace(' ', 'T').slice(0, 16) : ''}">
        </div>

        <div class="form-row">
          <label>SEO Title</label>
          <input name="seo_title" value="${esc(post?.seo_title || '')}">
        </div>

        <div class="form-row">
          <label>Meta Description</label>
          <textarea name="meta_description" rows="2">${esc(post?.meta_description || '')}</textarea>
        </div>

        <div class="form-row">
          <label>Canonical URL (optional)</label>
          <input name="canonical_url" value="${esc(post?.canonical_url || '')}">
        </div>

        <div class="form-row">
          <label>Important Links</label>
          <div id="links-repeater">${linksHtml}</div>
          <button type="button" class="btn btn-sm" id="add-link">+ Add Link</button>
        </div>

        <div class="form-actions">
          <button type="submit" class="btn btn-primary">Save Post</button>
          <a href="/admin/posts" data-link class="btn">Cancel</a>
        </div>
      </form>`;

    const visual = $('#editor-visual');
    const htmlArea = $('#editor-html');
    const toggleBtn = $('#toggle-html');
    let htmlMode = false;

    // Toolbar
    $$('.editor-toolbar [data-cmd]').forEach(btn => {
      btn.onclick = () => {
        visual.focus();
        const cmd = btn.dataset.cmd;
        const value = btn.dataset.value || null;

        if (cmd === 'createLink') {
          const url = prompt('Link URL');
          if (url) document.execCommand('createLink', false, url);
        } else if (cmd === 'insertTable') {
          document.execCommand('insertHTML', false,
            '<table><thead><tr><th>Column 1</th><th>Column 2</th></tr></thead><tbody><tr><td>Data 1</td><td>Data 2</td></tr></tbody></table><p><br></p>'
          );
        } else if (cmd === 'formatBlock') {
          document.execCommand('formatBlock', false, value);
        } else {
          document.execCommand(cmd, false, null);
        }
      };
    });

    toggleBtn.onclick = () => {
      htmlMode = !htmlMode;
      if (htmlMode) {
        htmlArea.value = visual.innerHTML;
        visual.hidden = true;
        htmlArea.hidden = false;
        toggleBtn.textContent = 'Switch to Visual';
      } else {
        visual.innerHTML = htmlArea.value;
        htmlArea.hidden = true;
        visual.hidden = false;
        toggleBtn.textContent = 'Switch to HTML';
      }
    };

    // Featured image upload
    $('#featured_upload').onchange = async e => {
      const file = e.target.files[0];
      if (!file) return;
      try {
        const fd = new FormData();
        fd.append('file', file);
        const data = await api('/api/admin/upload', { method: 'POST', body: fd });
        const url = data.media.url;
        $('#featured_image').value = url;
        $('#featured_preview').innerHTML = `<img src="${url}" style="max-width:200px;border-radius:8px;margin-top:8px">`;
      } catch (ex) {
        alert('Upload failed: ' + ex.message);
      }
    };

    // Links repeater
    const repeater = $('#links-repeater');
    $('#add-link').onclick = () => {
      repeater.insertAdjacentHTML('beforeend', linkRowHtml());
      bindRemoveLinks();
    };
    function bindRemoveLinks() {
      repeater.querySelectorAll('.remove-link').forEach(btn => {
        btn.onclick = () => btn.closest('.link-row').remove();
      });
    }
    bindRemoveLinks();

    // Save
    $('#post-form').onsubmit = async e => {
      e.preventDefault();
      const form = e.target;

      const content = htmlMode ? htmlArea.value : visual.innerHTML;
      const categoryIds = $$('#category-checks input:checked').map(c => parseInt(c.value, 10));
      const importantLinks = $$('#links-repeater .link-row').map(row => ({
        label: row.querySelector('.link-label').value.trim(),
        url: row.querySelector('.link-url').value.trim()
      })).filter(l => l.label && l.url);

      const payload = {
        title: fv(form, 'title').trim(),
        slug: fv(form, 'slug').trim(),
        excerpt: fv(form, 'excerpt').trim(),
        content_html: content,
        featured_image: fv(form, 'featured_image').trim(),
        status: fv(form, 'status'),
        published_at: fv(form, 'published_at') || null,
        is_featured: form.querySelector('#is_featured').checked ? 1 : 0,
        seo_title: fv(form, 'seo_title').trim(),
        meta_description: fv(form, 'meta_description').trim(),
        canonical_url: fv(form, 'canonical_url').trim(),
        primary_category_id: fv(form, 'primary_category_id') ? parseInt(fv(form, 'primary_category_id'), 10) : null,
        category_ids: categoryIds,
        important_links: importantLinks
      };

      try {
        if (id) {
          await api(`/api/admin/posts/${id}`, { method: 'PUT', body: JSON.stringify(payload) });
        } else {
          await api('/api/admin/posts', { method: 'POST', body: JSON.stringify(payload) });
        }
        go('/admin/posts');
      } catch (ex) {
        alert('Save failed: ' + ex.message);
      }
    };
  }

  /* ============ CATEGORIES ============ */
  async function renderCategories(main) {
    main.innerHTML = '<div class="panel"><p>Loading...</p></div>';
    const data = await api('/api/admin/categories');
    const cats = data.categories || [];

    main.innerHTML = `
      <div class="page-head"><h1>Categories</h1></div>
      <div class="panel">
        <h2 id="cat-form-title">Add Category</h2>
        <form id="cat-form" class="form-grid">
          <input type="hidden" name="id">
          <div class="form-row"><label>Name *</label><input name="name" required></div>
          <div class="form-row"><label>Slug</label><input name="slug" placeholder="auto"></div>
          <div class="form-row"><label>Description</label><textarea name="description" rows="2"></textarea></div>
          <div class="form-row"><label>SEO Title</label><input name="seo_title"></div>
          <div class="form-row"><label>Meta Description</label><textarea name="meta_description" rows="2"></textarea></div>
          <div class="form-actions">
            <button class="btn btn-primary" type="submit">Save Category</button>
            <button class="btn" type="button" id="cat-reset">Reset</button>
          </div>
        </form>
      </div>
      <div class="panel">
        <div class="table-wrap">
          <table class="admin-table">
            <thead><tr><th>Name</th><th>Slug</th><th>Posts</th><th>Actions</th></tr></thead>
            <tbody>
              ${cats.map(c => `<tr>
                <td><strong>${esc(c.name)}</strong></td>
                <td>${esc(c.slug)}</td>
                <td>${c.post_count || 0}</td>
                <td>
                  <button class="btn btn-sm edit-cat" data-id="${c.id}">Edit</button>
                  <button class="btn btn-sm btn-danger del-cat" data-id="${c.id}">Delete</button>
                </td>
              </tr>`).join('') || '<tr><td colspan="4">No categories.</td></tr>'}
            </tbody>
          </table>
        </div>
      </div>`;

    const form = $('#cat-form');

    function resetForm() {
      form.reset();
      form.querySelector('[name="id"]').value = '';
      $('#cat-form-title').textContent = 'Add Category';
    }
    $('#cat-reset').onclick = resetForm;

    form.onsubmit = async e => {
      e.preventDefault();
      const id = fv(form, 'id');
      const payload = {
        name: fv(form, 'name').trim(),
        slug: fv(form, 'slug').trim(),
        description: fv(form, 'description').trim(),
        seo_title: fv(form, 'seo_title').trim(),
        meta_description: fv(form, 'meta_description').trim()
      };
      try {
        if (id) {
          await api(`/api/admin/categories/${id}`, { method: 'PUT', body: JSON.stringify(payload) });
        } else {
          await api('/api/admin/categories', { method: 'POST', body: JSON.stringify(payload) });
        }
        renderCategories(main);
      } catch (ex) {
        alert(ex.message);
      }
    };

    main.querySelectorAll('.edit-cat').forEach(btn => {
      btn.onclick = () => {
        const c = cats.find(x => x.id === parseInt(btn.dataset.id, 10));
        if (!c) return;
        form.querySelector('[name="id"]').value = c.id;
        form.querySelector('[name="name"]').value = c.name || '';
        form.querySelector('[name="slug"]').value = c.slug || '';
        form.querySelector('[name="description"]').value = c.description || '';
        form.querySelector('[name="seo_title"]').value = c.seo_title || '';
        form.querySelector('[name="meta_description"]').value = c.meta_description || '';
        $('#cat-form-title').textContent = 'Edit Category';
        window.scrollTo(0, 0);
      };
    });

    main.querySelectorAll('.del-cat').forEach(btn => {
      btn.onclick = async () => {
        if (!confirm('Delete this category? Posts will remain but lose this category.')) return;
        await api(`/api/admin/categories/${btn.dataset.id}`, { method: 'DELETE' });
        renderCategories(main);
      };
    });
  }

  /* ============ UPDATES ============ */
  async function renderUpdates(main) {
    main.innerHTML = '<div class="panel"><p>Loading...</p></div>';
    const data = await api('/api/admin/updates');
    const updates = data.updates || [];

    main.innerHTML = `
      <div class="page-head"><h1>Latest Updates</h1></div>
      <div class="panel">
        <h2 id="upd-form-title">Add Update</h2>
        <form id="upd-form" class="form-grid">
          <input type="hidden" name="id">
          <div class="form-row"><label>Title *</label><input name="title" required></div>
          <div class="form-row"><label>Link</label><input name="link" placeholder="https://..."></div>
          <div class="form-row"><label>Sort Order</label><input type="number" name="sort_order" value="0"></div>
          <div class="form-row" style="flex-direction:row;align-items:center;gap:8px">
            <input type="checkbox" name="is_active" id="upd-active" checked>
            <label for="upd-active">Active</label>
          </div>
          <div class="form-actions">
            <button class="btn btn-primary" type="submit">Save Update</button>
            <button class="btn" type="button" id="upd-reset">Reset</button>
          </div>
        </form>
      </div>
      <div class="panel">
        <div class="table-wrap">
          <table class="admin-table">
            <thead><tr><th>Title</th><th>Link</th><th>Active</th><th>Order</th><th>Actions</th></tr></thead>
            <tbody>
              ${updates.map(u => `<tr>
                <td><strong>${esc(u.title)}</strong></td>
                <td>${esc(u.link || '')}</td>
                <td>${u.is_active ? 'Yes' : 'No'}</td>
                <td>${u.sort_order}</td>
                <td>
                  <button class="btn btn-sm edit-upd" data-id="${u.id}">Edit</button>
                  <button class="btn btn-sm btn-danger del-upd" data-id="${u.id}">Delete</button>
                </td>
              </tr>`).join('') || '<tr><td colspan="5">No updates.</td></tr>'}
            </tbody>
          </table>
        </div>
      </div>`;

    const form = $('#upd-form');
    function resetForm() {
      form.reset();
      form.querySelector('[name="id"]').value = '';
      form.querySelector('#upd-active').checked = true;
      $('#upd-form-title').textContent = 'Add Update';
    }
    $('#upd-reset').onclick = resetForm;

    form.onsubmit = async e => {
      e.preventDefault();
      const id = fv(form, 'id');
      const payload = {
        title: fv(form, 'title').trim(),
        link: fv(form, 'link').trim(),
        sort_order: parseInt(fv(form, 'sort_order') || '0', 10) || 0,
        is_active: form.querySelector('#upd-active').checked ? 1 : 0
      };
      try {
        if (id) {
          await api(`/api/admin/latest-updates/${id}`, { method: 'PUT', body: JSON.stringify(payload) });
        } else {
          await api('/api/admin/latest-updates', { method: 'POST', body: JSON.stringify(payload) });
        }
        renderUpdates(main);
      } catch (ex) { alert(ex.message); }
    };

    main.querySelectorAll('.edit-upd').forEach(btn => {
      btn.onclick = () => {
        const u = updates.find(x => x.id === parseInt(btn.dataset.id, 10));
        if (!u) return;
        form.querySelector('[name="id"]').value = u.id;
        form.querySelector('[name="title"]').value = u.title || '';
        form.querySelector('[name="link"]').value = u.link || '';
        form.querySelector('[name="sort_order"]').value = u.sort_order || 0;
        form.querySelector('#upd-active').checked = !!u.is_active;
        $('#upd-form-title').textContent = 'Edit Update';
        window.scrollTo(0, 0);
      };
    });

    main.querySelectorAll('.del-upd').forEach(btn => {
      btn.onclick = async () => {
        if (!confirm('Delete this update?')) return;
        await api(`/api/admin/latest-updates/${btn.dataset.id}`, { method: 'DELETE' });
        renderUpdates(main);
      };
    });
  }

  /* ============ MEDIA ============ */
  async function renderMedia(main) {
    main.innerHTML = '<div class="panel"><p>Loading...</p></div>';
    const data = await api('/api/admin/media');
    const media = data.media || [];

    main.innerHTML = `
      <div class="page-head"><h1>Media Library</h1></div>
      <div class="panel">
        <input type="file" id="media-upload" accept="image/*">
        <span id="media-upload-status" style="margin-left:10px;font-size:12px"></span>
      </div>
      <div class="panel">
        <div class="media-grid">
          ${media.map(m => `<div class="media-item">
            <img src="${esc(m.url)}" alt="${esc(m.alt_text || '')}" loading="lazy">
            <div class="media-meta">
              <div>${esc(m.filename || '')}</div>
              <button class="btn btn-sm copy-url" data-url="${esc(m.url)}">Copy URL</button>
              <button class="btn btn-sm btn-danger del-media" data-id="${m.id}">Delete</button>
            </div>
          </div>`).join('') || '<p>No media uploaded yet.</p>'}
        </div>
      </div>`;

    $('#media-upload').onchange = async e => {
      const file = e.target.files[0];
      if (!file) return;
      const status = $('#media-upload-status');
      status.textContent = 'Uploading...';
      try {
        const fd = new FormData();
        fd.append('file', file);
        await api('/api/admin/upload', { method: 'POST', body: fd });
        status.textContent = 'Uploaded!';
        renderMedia(main);
      } catch (ex) {
        status.textContent = 'Failed: ' + ex.message;
      }
    };

    main.querySelectorAll('.copy-url').forEach(btn => {
      btn.onclick = async () => {
        try { await navigator.clipboard.writeText(btn.dataset.url); btn.textContent = 'Copied!'; }
        catch (e) { prompt('Copy URL:', btn.dataset.url); }
      };
    });

    main.querySelectorAll('.del-media').forEach(btn => {
      btn.onclick = async () => {
        if (!confirm('Delete this media record? The image on ImgBB will remain.')) return;
        await api(`/api/admin/media/${btn.dataset.id}`, { method: 'DELETE' });
        renderMedia(main);
      };
    });
  }

  /* ============ SETTINGS ============ */
  async function renderSettings(main) {
    main.innerHTML = '<div class="panel"><p>Loading...</p></div>';
    const data = await api('/api/admin/settings');
    const s = data.settings || {};

    const fields = [
      ['site_name', 'Website Name'],
      ['tagline', 'Tagline'],
      ['logo_url', 'Logo URL'],
      ['favicon_url', 'Favicon URL'],
      ['description', 'Website Description'],
      ['footer_about', 'Footer About Text'],
      ['contact_email', 'Contact Email'],
      ['contact_phone', 'Contact Phone'],
      ['contact_address', 'Contact Address'],
      ['facebook', 'Facebook URL'],
      ['telegram', 'Telegram URL'],
      ['instagram', 'Instagram URL'],
      ['youtube', 'YouTube URL'],
      ['twitter', 'Twitter / X URL']
    ];

    main.innerHTML = `
      <div class="page-head"><h1>Website Settings</h1></div>
      <form id="settings-form" class="panel form-grid">
        ${fields.map(([k, label]) => `
          <div class="form-row">
            <label>${label}</label>
            <input name="${k}" value="${esc(s[k] || '')}">
          </div>`).join('')}
        <div class="form-actions">
          <button class="btn btn-primary" type="submit">Save Settings</button>
        </div>
      </form>`;

    $('#settings-form').onsubmit = async e => {
      e.preventDefault();
      const form = e.target;
      const payload = {};
      fields.forEach(([k]) => { payload[k] = fv(form, k); });
      try {
        await api('/api/admin/settings', { method: 'PUT', body: JSON.stringify(payload) });
        alert('Settings saved.');
      } catch (ex) { alert(ex.message); }
    };
  }

  /* ============ SEO SETTINGS ============ */
  async function renderSeo(main) {
    main.innerHTML = '<div class="panel"><p>Loading...</p></div>';
    const data = await api('/api/admin/settings');
    const s = data.settings || {};

    main.innerHTML = `
      <div class="page-head"><h1>SEO Settings</h1></div>
      <form id="seo-form" class="panel form-grid">
        <div class="form-row"><label>Default SEO Title</label><input name="seo_title" value="${esc(s.seo_title || '')}"></div>
        <div class="form-row"><label>Default SEO Description</label><textarea name="seo_description" rows="3">${esc(s.seo_description || '')}</textarea></div>
        <div class="form-row"><label>Google Search Console Verification Code</label><input name="google_site_verification" value="${esc(s.google_site_verification || '')}"></div>
        <div class="form-actions"><button class="btn btn-primary" type="submit">Save SEO Settings</button></div>
      </form>`;

    $('#seo-form').onsubmit = async e => {
      e.preventDefault();
      const form = e.target;
      try {
        await api('/api/admin/settings', {
          method: 'PUT',
          body: JSON.stringify({
            seo_title: fv(form, 'seo_title'),
            seo_description: fv(form, 'seo_description'),
            google_site_verification: fv(form, 'google_site_verification')
          })
        });
        alert('SEO settings saved.');
      } catch (ex) { alert(ex.message); }
    };
  }

  /* ============ NAVIGATION ============ */
  async function renderNavSettings(main) {
    main.innerHTML = '<div class="panel"><p>Loading...</p></div>';
    const data = await api('/api/admin/settings');
    const s = data.settings || {};

    main.innerHTML = `
      <div class="page-head"><h1>Navigation Menu</h1></div>
      <form id="nav-form" class="panel form-grid">
        <div class="form-row">
          <label>Navigation Items (JSON array of {label, url})</label>
          <textarea name="nav_items" rows="10">${esc(s.nav_items || '[]')}</textarea>
        </div>
        <div class="form-actions"><button class="btn btn-primary" type="submit">Save Navigation</button></div>
      </form>`;

    $('#nav-form').onsubmit = async e => {
      e.preventDefault();
      const val = fv(e.target, 'nav_items');
      try {
        const parsed = JSON.parse(val);
        if (!Array.isArray(parsed)) throw new Error('Must be a JSON array');
        await api('/api/admin/settings', {
          method: 'PUT',
          body: JSON.stringify({ nav_items: JSON.stringify(parsed) })
        });
        alert('Navigation saved.');
      } catch (ex) { alert('Invalid JSON: ' + ex.message); }
    };
  }

  boot();
})();
