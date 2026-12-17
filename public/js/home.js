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

    renderTicker(data.latest_updates || []);
  } catch (e) {
    console.error(e);
  }
});

function cardHtml(p) {
  const date = formatDate(p.published_at || p.created_at);
  return `<article class="post-card">
    <h3><a href="/post/${encodeURIComponent(p.slug)}">${escapeHtml(p.title)}</a></h3>
    ${p.excerpt ? `<p class="excerpt">${escapeHtml(p.excerpt)}</p>` : ''}
    <div class="card-meta"><span>📅 ${escapeHtml(date)}</span></div>
  </article>`;
}

function renderTicker(updates) {
  const track = document.getElementById('ticker-track');
  if (!track) return;

  if (!updates.length) {
    track.innerHTML = '<span class="ticker-item">No updates yet.</span>';
    return;
  }

  const items = updates.map(u =>
    `<a class="ticker-item" href="${escapeHtml(u.link || '#')}" target="_blank" rel="noopener">${escapeHtml(u.title)}</a>`
  ).join('');

  track.innerHTML = items + items;
  const duration = Math.max(20, updates.length * 6);
  track.style.animationDuration = duration + 's';
}
