document.addEventListener('DOMContentLoaded', async () => {
  const params = new URLSearchParams(location.search);
  const q = (params.get('q') || '').trim();
  const input = document.getElementById('search-input');
  if (input) input.value = q;

  const resultsEl = document.getElementById('search-results');
  const titleEl = document.getElementById('search-title');

  if (!q) {
    titleEl.textContent = 'Search';
    resultsEl.innerHTML = '<p class="empty">Enter a keyword to search.</p>';
    return;
  }

  titleEl.textContent = `Search results for: ${q}`;

  try {
    const data = await fetchJSON(`/api/search?q=${encodeURIComponent(q)}`);
    if (!data.posts.length) {
      resultsEl.innerHTML = '<p class="empty">No results found.</p>';
      return;
    }
    resultsEl.innerHTML = `<div class="card-grid">${data.posts.map(p => `<article class="post-card">
      <h3><a href="/post/${encodeURIComponent(p.slug)}">${escapeHtml(p.title)}</a></h3>
      ${p.excerpt ? `<p class="excerpt">${escapeHtml(p.excerpt)}</p>` : ''}
      <div class="card-meta"><span>📅 ${escapeHtml(formatDate(p.published_at || p.created_at))}</span></div>
    </article>`).join('')}</div>`;
  } catch (e) {
    resultsEl.innerHTML = '<p class="empty">Search failed. Please try again.</p>';
  }
});
