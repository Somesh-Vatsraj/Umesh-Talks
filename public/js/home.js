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

    sections.forEach(([key, gridId]) => {
      const posts = data[key] || [];
      const grid = document.getElementById(gridId);
      if (!grid) return;

      if (!posts.length) {
        grid.innerHTML = '<p class="empty">No posts published yet.</p>';
        return;
      }
      grid.innerHTML = posts.map(cardHtml).join('');
    });

    renderUpdatesBox(data.latest_updates || []);
  } catch (e) {
    console.error('home load failed:', e);
  }
});

/* ---------- post card ---------- */
function cardHtml(p) {
  const date = formatDate(p.published_at || p.created_at);
  return `<article class="post-card">
    <h3><a href="/post/${encodeURIComponent(p.slug)}">${escapeHtml(p.title)}</a></h3>
    ${p.excerpt ? `<p class="excerpt">${escapeHtml(p.excerpt)}</p>` : ''}
    <div class="card-meta"><span>${escapeHtml(date)}</span></div>
  </article>`;
}

/* ---------- Latest Updates box (screenshot style) ---------- */
function renderUpdatesBox(updates) {
  const host = document.querySelector('.latest-updates .container');
  if (!host) return;

  if (!updates.length) {
    host.innerHTML = `
      <div class="updates-card">
        <div class="updates-head">
          <span class="badge-upd">🔥 LATEST UPDATES</span>
          <span>0 Updates</span>
        </div>
        <ul class="updates-list">
          <li style="padding:14px;color:#6b7280;text-align:center;justify-content:center">
            No latest updates yet.
          </li>
        </ul>
      </div>`;
    return;
  }

  const items = updates.map(u => {
    const hasLink = u.link && u.link !== '#' && u.link !== '';
    const link = hasLink ? escapeHtml(u.link) : '#';
    const target = hasLink ? 'target="_blank" rel="noopener"' : '';
    const date = formatDate(u.updated_at || u.created_at || null);
    const dateHtml = date ? `<span class="upd-date">${escapeHtml(date)}</span>` : '';

    return `<li>
      <a href="${link}" ${target}>${escapeHtml(u.title)}</a>
      ${dateHtml}
    </li>`;
  }).join('');

  host.innerHTML = `
    <div class="updates-card">
      <div class="updates-head">
        <span class="badge-upd">🔥 LATEST UPDATES</span>
        <span>${updates.length} Updates</span>
      </div>
      <ul class="updates-list">${items}</ul>
      <div class="updates-bar">Showing ${updates.length} latest updates</div>
    </div>`;
}