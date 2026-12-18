document.addEventListener('DOMContentLoaded', async () => {
  try {
    const data = await fetchJSON('/api/home');

    const sections = [
      ['latest-jobs', 'grid-latest-jobs'],
      ['sarkari-results', 'grid-results'],
      ['admit-cards', 'grid-admit-card'],
      ['sarkari-yojana', 'grid-sarkari-yojana'],
      ['scholarships', 'grid-scholarship'],
      ['admissions', 'grid-admission'],
      ['upcoming-jobs', 'grid-upcoming-jobs'],
      ['private-jobs', 'grid-pvt-jobs'],
      ['answer-keys', 'grid-answer-key']
    ];

    const allPosts = [];

    sections.forEach(([key, gridId]) => {
      const posts = data[key] || [];
      allPosts.push(...posts);

      const grid = document.getElementById(gridId);
      if (!grid) return;

      if (!posts.length) {
        grid.innerHTML = '<p class="empty">No posts published yet.</p>';
        return;
      }

      grid.innerHTML = posts.slice(0, 6).map(cardHtml).join('');
    });

    // Agar latest_updates khali ho toh sabhi sections ke latest posts dikhao
    let updates = data.latest_updates || [];
    if (!updates.length && allPosts.length) {
      const seen = new Set();
      updates = allPosts
        .filter(p => p && p.slug && !seen.has(p.slug) && seen.add(p.slug))
        .sort((a, b) => new Date(b.published_at || b.created_at || 0) - new Date(a.published_at || a.created_at || 0))
        .slice(0, 10)
        .map(p => ({
          title: p.title,
          link: `/post/${encodeURIComponent((p.slug || '').trim())}`,
          created_at: p.published_at || p.created_at
        }));
    }

    renderUpdatesBox(updates);
  } catch (e) {
    console.error('home load failed:', e);
  }
});

function cardHtml(p) {
  const date = formatDate(p.published_at || p.created_at);
  const slug = encodeURIComponent((p.slug || '').trim());
  return `<article class="post-card">
    <div class="card-meta"><span>${escapeHtml(date)}</span></div>
    <h3><a href="/post/${slug}">${escapeHtml(p.title || '')}</a></h3>
  </article>`;
}

function renderUpdatesBox(updates) {
  const host =
    document.querySelector('.latest-updates .container') ||
    document.querySelector('.latest-updates') ||
    document.getElementById('latest-updates');

  if (!host) return;

  if (!updates.length) {
    host.innerHTML = `
      <div class="updates-card">
        <div class="updates-head">
          <span class="badge-upd">🔔 LATEST UPDATES</span>
        </div>
        <ul class="updates-list">
          <li style="justify-content:center;color:#6b7280">No latest updates yet.</li>
        </ul>
      </div>`;
    return;
  }

  const visible = updates.slice(0, 6);
  const items = visible.map(u => {
    const hasLink = u.link && u.link !== '#' && u.link !== '';
    const link = hasLink ? escapeHtml(u.link) : '#';
    const isExternal = hasLink && /^https?:\/\//i.test(u.link);
    const target = isExternal ? 'target="_blank" rel="noopener"' : '';
    const date = formatDate(u.updated_at || u.created_at || null);
    return `<li>
      <a href="${link}" ${target}>${escapeHtml(u.title || '')}</a>
      ${date ? `<span class="upd-date">${escapeHtml(date)}</span>` : ''}
    </li>`;
  }).join('');

  host.innerHTML = `
    <div class="updates-card">
      <div class="updates-head">
        <span class="badge-upd">🔔 LATEST UPDATES</span>
      </div>
      <ul class="updates-list">${items}</ul>
      <div class="updates-bar">Showing ${visible.length} of ${updates.length} posts</div>
    </div>`;
}
