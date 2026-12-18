document.addEventListener('DOMContentLoaded', async () => {
  injectLatestUpdatesCss();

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

function injectLatestUpdatesCss() {
  if (document.getElementById('sr-lu-scrollbox-style')) return;

  const style = document.createElement('style');
  style.id = 'sr-lu-scrollbox-style';
  style.textContent = `
    .updates-card {
      display: flex;
      flex-direction: column;
      overflow: hidden;
      border: 1px solid #e5e7eb;
      border-radius: 6px;
      background: #ffffff;
    }

    .updates-head {
      background: #0b5a36;
      color: #ffffff;
      padding: 10px 14px;
      font-weight: 700;
      flex-shrink: 0;
    }

    .sr-lu-scrollbox {
      height: 164px !important;
      max-height: 164px !important;
      min-height: 164px !important;
      overflow-y: auto !important;
      overflow-x: hidden !important;
      scrollbar-width: thin;
      scrollbar-color: #0b5a36 #f1f5f9;
      -webkit-overflow-scrolling: touch;
    }

    .sr-lu-scrollbox::-webkit-scrollbar {
      width: 7px;
    }

    .sr-lu-scrollbox::-webkit-scrollbar-track {
      background: #f1f5f9;
    }

    .sr-lu-scrollbox::-webkit-scrollbar-thumb {
      background: #0b5a36;
      border-radius: 8px;
    }

    .sr-lu-scrollbox::-webkit-scrollbar-thumb:hover {
      background: #084227;
    }

    .updates-list {
      margin: 0 !important;
      padding: 0 !important;
      list-style: none !important;
      max-height: none !important;
      overflow: visible !important;
    }

    .updates-list li {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      height: 41px;
      box-sizing: border-box;
      padding: 8px 14px !important;
      line-height: 1.3;
      border-bottom: 1px solid #e5e7eb;
    }

    .updates-list li:last-child {
      border-bottom: none;
    }

    .updates-list a {
      color: #0f3d91;
      text-decoration: none;
      font-weight: 500;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }

    .updates-list a:hover {
      text-decoration: underline;
    }

    .upd-date {
      color: #6b7280;
      font-size: 12px;
      white-space: nowrap;
      flex-shrink: 0;
    }

    .updates-bar {
      background: #e5a93c;
      color: #111827;
      text-align: center;
      font-weight: 600;
      font-size: 13px;
      padding: 7px 12px;
      flex-shrink: 0;
    }
  `;
  document.head.appendChild(style);
}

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

  const box = host.querySelector('.sr-lu-scrollbox');
  if (box) startUpdatesAutoScroll(box);
}

function startUpdatesAutoScroll(box) {
  if (!box || box.dataset.autoScrollAttached === '1') return;
  box.dataset.autoScrollAttached = '1';

  const reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reduceMotion) return;

  let paused = false;
  let resumeTimer = null;
  let rafId = null;
  let lastTime = 0;
  const speedPxPerSec = 22; // speed adjust karna ho to 15-35 rakhein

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
    rafId = requestAnimationFrame(step);
  };

  rafId = requestAnimationFrame(step);
}
