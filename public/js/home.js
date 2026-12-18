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

      grid.innerHTML = posts.slice(0, 5).map(cardHtml).join('');
    });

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
    renderUpdatesBox([]);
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
        <div class="sr-lu-scrollbox">
          <ul class="updates-list">
            <li style="justify-content:center;color:#6b7280">No latest updates yet.</li>
          </ul>
        </div>
      </div>`;
    applyUpdatesScrollLayout(host);
    return;
  }

  const visible = updates.slice(0, 10);
  const items = visible.map(u => {
    const rawLink = (u.link || '').trim();
    const hasLink = rawLink && rawLink !== '#';
    const link = hasLink ? escapeHtml(rawLink) : '#';
    const isExternal = hasLink && /^https?:\/\//i.test(rawLink);
    const target = isExternal ? 'target="_blank" rel="noopener"' : '';
    const date = formatDate(u.updated_at || u.created_at || u.published_at || null);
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
      <div class="sr-lu-scrollbox" role="region" aria-label="Latest Updates">
        <ul class="updates-list">${items}</ul>
      </div>
      <div class="updates-bar">Showing ${visible.length} of ${updates.length} posts</div>
    </div>`;

  applyUpdatesScrollLayout(host);
  const box = host.querySelector('.sr-lu-scrollbox');
  if (box) startUpdatesAutoScroll(box);
}

function applyUpdatesScrollLayout(host) {
  const card = host.querySelector('.updates-card');
  const box = host.querySelector('.sr-lu-scrollbox');
  const list = host.querySelector('.updates-list');

  if (card) {
    card.style.display = 'flex';
    card.style.flexDirection = 'column';
    card.style.overflow = 'hidden';
  }

  if (box) {
    box.style.setProperty('height', '164px', 'important');
    box.style.setProperty('max-height', '164px', 'important');
    box.style.setProperty('min-height', '164px', 'important');
    box.style.setProperty('overflow-y', 'auto', 'important');
    box.style.setProperty('overflow-x', 'hidden', 'important');
    box.style.webkitOverflowScrolling = 'touch';
  }

  if (list) {
    list.style.setProperty('margin', '0', 'important');
    list.style.setProperty('padding', '0', 'important');
    list.style.setProperty('max-height', 'none', 'important');
    list.style.setProperty('overflow', 'visible', 'important');

    list.querySelectorAll('li').forEach((li) => {
      li.style.height = '41px';
      li.style.boxSizing = 'border-box';
      li.style.overflow = 'hidden';
    });
  }
}

function startUpdatesAutoScroll(box) {
  if (!box || box.dataset.autoScrollAttached === '1') return;
  box.dataset.autoScrollAttached = '1';

  const reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reduceMotion) return;

  let paused = false;
  let resumeTimer = null;
  let lastTime = 0;
  const speedPxPerSec = 22;

  const pauseTemporarily = (delayMs = 2500) => {
    paused = true;
    clearTimeout(resumeTimer);
    resumeTimer = setTimeout(() => {
      paused = false;
    }, delayMs);
  };

  box.addEventListener('mouseenter', () => {
    paused = true;
    clearTimeout(resumeTimer);
  });

  box.addEventListener('mouseleave', () => {
    paused = false;
  });

  box.addEventListener('focusin', () => {
    paused = true;
    clearTimeout(resumeTimer);
  });

  box.addEventListener('focusout', () => {
    paused = false;
  });

  box.addEventListener('pointerdown', () => pauseTemporarily(3500), { passive: true });
  box.addEventListener('wheel', () => pauseTemporarily(3500), { passive: true });
  box.addEventListener('touchstart', () => pauseTemporarily(3500), { passive: true });

  const step = (now) => {
    if (!lastTime) lastTime = now;
    const dt = (now - lastTime) / 1000;
    lastTime = now;

    const maxScroll = box.scrollHeight - box.clientHeight;
    if (!paused && maxScroll > 2) {
      box.scrollTop += speedPxPerSec * dt;
      if (box.scrollTop >= maxScroll - 1) {
        box.scrollTop = 0;
      }
    }
    requestAnimationFrame(
