document.addEventListener('DOMContentLoaded', async () => {
  const safeFetch = typeof fetchJSON === 'function'
    ? fetchJSON
    : async (url) => {
        const res = await fetch(url, { cache: 'no-store' });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json();
      };

  const safeDate = typeof formatDate === 'function'
    ? formatDate
    : (v) => (v ? String(v).slice(0, 10) : '');

  const safeEsc = typeof escapeHtml === 'function'
    ? escapeHtml
    : (s) => String(s ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');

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

  try {
    const data = await safeFetch('/api/home');
    const allPosts = [];

    sections.forEach(([key, gridId]) => {
      const posts = Array.isArray(data?.[key]) ? data[key] : [];
      allPosts.push(...posts);

      const grid = document.getElementById(gridId);
      if (!grid) return;

      if (!posts.length) {
        grid.innerHTML = '<p class="empty">No posts published yet.</p>';
        return;
      }

      grid.innerHTML = posts.slice(0, 5).map((p) => {
        const date = safeDate(p.published_at || p.created_at);
        const slug = encodeURIComponent(String(p.slug || '').trim());
        return `<article class="post-card">
          <div class="card-meta"><span>${safeEsc(date)}</span></div>
          <h3><a href="/post/${slug}">${safeEsc(p.title || '')}</a></h3>
        </article>`;
      }).join('');
    });

    let updates = Array.isArray(data?.latest_updates) ? data.latest_updates : [];
    if (!updates.length && allPosts.length) {
      const seen = new Set();
      updates = allPosts
        .filter(p => p && p.slug && !seen.has(p.slug) && seen.add(p.slug))
        .sort((a, b) => new Date(b.published_at || b.created_at || 0) - new Date(a.published_at || a.created_at || 0))
        .slice(0, 10)
        .map(p => ({
          title: p.title,
          link: `/post/${encodeURIComponent(String(p.slug || '').trim())}`,
          created_at: p.published_at || p.created_at
        }));
    }

    renderUpdatesBox(updates, safeDate, safeEsc);
  } catch (e) {
    console.error('home load failed:', e);
    sections.forEach(([, gridId]) => {
      const grid = document.getElementById(gridId);
      if (grid && !grid.innerHTML.trim()) {
        grid.innerHTML = '<p class="empty">Unable to load posts right now.</p>';
      }
    });
    renderUpdatesBox([], safeDate, safeEsc);
  }
});

function renderUpdatesBox(updates, safeDate, safeEsc) {
  const host =
    document.querySelector('.latest-updates .container') ||
    document.querySelector('.latest-updates') ||
    document.getElementById('latest-updates');
  if (!host) return;

  if (!updates.length) {
    host.innerHTML = `
      <div class="updates-card">
        <div class="updates-head"><span class="badge-upd">🔔 LATEST UPDATES</span></div>
        <div class="sr-lu-scrollbox">
          <ul class="updates-list">
            <li style="justify-content:center;color:#6b7280">No latest updates yet.</li>
          </ul>
        </div>
      </div>`;
    applyInlineScrollBox(host);
    return;
  }

  const visible = updates.slice(0, 10);
  const items = visible.map(u => {
    const rawLink = String(u.link || '').trim();
    const hasLink = rawLink && rawLink !== '#';
    const href = hasLink ? safeEsc(rawLink) : '#';
    const isExternal = hasLink && /^https?:\/\//i.test(rawLink);
    const target = isExternal ? ' target="_blank" rel="noopener"' : '';
    const date = safeDate(u.updated_at || u.created_at || u.published_at || null);
    return `<li>
      <a href="${href}"${target}>${safeEsc(u.title || '')}</a>
      ${date ? `<span class="upd-date">${safeEsc(date)}</span>` : ''}
    </li>`;
  }).join('');

  host.innerHTML = `
    <div class="updates-card">
      <div class="updates-head"><span class="badge-upd">🔔 LATEST UPDATES</span></div>
      <div class="sr-lu-scrollbox" role="region" aria-label="Latest Updates">
        <ul class="updates-list">${items}</ul>
      </div>
      <div class="updates-bar">Showing ${visible.length} of ${updates.length} posts</div>
    </div>`;

  applyInlineScrollBox(host);
  const box = host.querySelector('.sr-lu-scrollbox');
  if (box) startUpdatesAutoScroll(box);
}

function applyInlineScrollBox(host) {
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
    box.style.setProperty('overflow-y', 'scroll', 'important');
    box.style.setProperty('overflow-x', 'hidden', 'important');
    box.style.setProperty('scrollbar-width', 'none', 'important');
    box.style.setProperty('-ms-overflow-style', 'none', 'important');
    box.style.webkitOverflowScrolling = 'touch';

    if (!document.getElementById('sr-lu-hide-sb')) {
      const s = document.createElement('style');
      s.id = 'sr-lu-hide-sb';
      s.textContent = '.sr-lu-scrollbox::-webkit-scrollbar{display:none;width:0;height:0;}';
      document.head.appendChild(s);
    }
  }

  if (list) {
    list.style.margin = '0';
    list.style.padding = '0';
    list.style.listStyle = 'none';
    list.style.maxHeight = 'none';
    list.style.overflow = 'visible';

    list.querySelectorAll('li').forEach((li) => {
      li.style.display = 'flex';
      li.style.alignItems = 'center';
      li.style.justifyContent = 'space-between';
      li.style.gap = '12px';
      li.style.height = '41px';
      li.style.boxSizing = 'border-box';
      li.style.overflow = 'hidden';
    });
  }
}

function startUpdatesAutoScroll(box) {
  if (!box || box.dataset.autoScrollAttached === '1') return;
  box.dataset.autoScrollAttached = '1';
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;

  let paused = false;
  let resumeTimer = null;
  let lastTime = 0;
  let pos = 0;
  const speedPxPerSec = 26;

  const pauseTemp = (ms = 3000) => {
    paused = true;
    clearTimeout(resumeTimer);
    resumeTimer = setTimeout(() => {
      pos = box.scrollTop;
      paused = false;
    }, ms);
  };

  box.addEventListener('mouseenter', () => { paused = true; clearTimeout(resumeTimer); });
  box.addEventListener('mouseleave', () => { pos = box.scrollTop; paused = false; });
  box.addEventListener('pointerdown', () => pauseTemp(3500), { passive: true });
  box.addEventListener('wheel', () => pauseTemp(3500), { passive: true });
  box.addEventListener('touchstart', () => pauseTemp(3500), { passive: true });

  const step = (now) => {
    if (!lastTime) lastTime = now;
    const dt = Math.min((now - lastTime) / 1000, 0.1);
    lastTime = now;

    const maxScroll = box.scrollHeight - box.clientHeight;
    if (!paused && maxScroll > 2) {
      pos += speedPxPerSec * dt;
      if (pos >= maxScroll) pos = 0;
      box.scrollTop = Math.round(pos);
    }
    requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}
