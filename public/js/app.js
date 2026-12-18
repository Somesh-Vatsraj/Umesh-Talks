(function () {
  const DEFAULT_NAV = [
    { label: 'Home', url: '/' },
    { label: 'Sarkari Yojana', url: '/category/sarkari-yojana' },
    { label: 'Sarkari Jobs', url: '/category/latest-jobs' },
    { label: 'PVT Jobs', url: '/category/private-jobs' },
    { label: 'Documents', url: '/category/documents' },
    { label: 'About Us', url: '/about' },
    { label: 'Contact Us', url: '/contact' }
  ];

  window.SITE = { settings: {}, nav: [] };

  async function fetchJSON(url, opts) {
    const res = await fetch(url, {
      headers: { Accept: 'application/json', ...(opts?.headers || {}) },
      ...opts
    });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    return res.json();
  }
  window.fetchJSON = fetchJSON;

  window.escapeHtml = function (s) {
    return String(s ?? '').replace(/[&<>"']/g, c => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[c]));
  };

  window.formatDate = function (d) {
    if (!d) return '';
    const dt = new Date(String(d).includes('T') ? d : String(d).replace(' ', 'T') + 'Z');
    if (isNaN(dt)) return d;
    return dt.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
  };

  function applySettings(s) {
    document.querySelectorAll('[data-setting]').forEach(el => {
      const k = el.getAttribute('data-setting');
      if (s[k] != null && s[k] !== '') {
        if (el.tagName === 'IMG') el.src = s[k];
        else el.textContent = s[k];
      }
    });

    if (s.logo_url) {
      document.querySelectorAll('#site-logo, .brand-logo').forEach(img => { img.src = s.logo_url; });
    }
    if (s.favicon_url) {
      let l = document.querySelector('link[rel="icon"]');
      if (!l) { l = document.createElement('link'); l.rel = 'icon'; document.head.appendChild(l); }
      l.href = s.favicon_url;
    }

    ['facebook', 'telegram', 'instagram', 'youtube', 'twitter'].forEach(k => {
      document.querySelectorAll(`[data-social="${k}"]`).forEach(a => {
        if (s[k]) a.href = s[k];
        else a.style.display = 'none';
      });
    });
  }

  /* ---------- Dynamic Footer Loader ---------- */
  async function loadFooter() {
    const placeholder = document.getElementById('footer-placeholder');
    if (!placeholder) return;
    try {
      const res = await fetch('/footer.html');
      if (!res.ok) throw new Error('HTTP ' + res.status);
      placeholder.innerHTML = await res.text();

      const y = document.getElementById('year');
      if (y) y.textContent = new Date().getFullYear();

      // Footer ke social links aur settings apply karne ke liye
      if (window.SITE?.settings) {
        applySettings(window.SITE.settings);
      }
    } catch (e) {
      console.error('Footer load karne mein error:', e);
    }
  }

  function renderNav(items) {
    const wrap = document.getElementById('nav-links');
    if (!wrap) return;
    const path = location.pathname.replace(/\/$/, '') || '/';
    wrap.innerHTML = items.map(it => {
      const active = it.url === '/'
        ? path === '/'
        : path.startsWith(it.url.replace(/\/$/, ''));
      return `<a href="${escapeHtml(it.url)}" class="${active ? 'active' : ''}">${escapeHtml(it.label)}</a>`;
    }).join('');
  }

  /* Screenshot search icon (magnifying glass SVG) */
  function styleSearchButtons() {
    const svg = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="7"></circle><line x1="21" y1="21" x2="16.65" y2="16.65"></line></svg>`;
    document.querySelectorAll('.search-form button').forEach(btn => {
      if (!btn.dataset.iconStyled) {
        btn.innerHTML = svg;
        btn.dataset.iconStyled = '1';
        btn.setAttribute('aria-label', 'Search');
      }
    });
  }

  /* ---------- Sidebar ---------- */
  function sidebarProfileHtml() {
    const s = window.SITE?.settings || {};
    const siteName = s.site_name || 'Umesh Talks';
    const logo = s.logo_url || '/logo.svg';
    return `
      <div class="sidebar-profile" style="margin-bottom:14px">
        <img src="${escapeHtml(logo)}" alt="${escapeHtml(siteName)}" loading="lazy">
        <h4>${escapeHtml(siteName)}</h4>
        <p>Your trusted source for Sarkari Naukri, Result, Admit Card, Answer Key and Sarkari Yojana updates.</p>
        <a class="join-btn join-telegram" href="${escapeHtml(s.telegram || '#')}" target="_blank" rel="noopener">Join Telegram</a>
        <a class="join-btn join-whatsapp" href="${escapeHtml(s.whatsapp || '#')}" target="_blank" rel="noopener">WhatsApp Channel</a>
      </div>`;
  }

  function sidebarJoinBoxesHtml() {
    const s = window.SITE?.settings || {};
    return `
      <div class="join-box" style="margin-bottom:14px">
        <h5>📲 Join WhatsApp Channel</h5>
        <a class="join-btn" href="${escapeHtml(s.whatsapp || '#')}" target="_blank" rel="noopener">Join Now</a>
      </div>
      <div class="join-box" style="margin-bottom:14px">
        <h5>✈️ Join Telegram Channel</h5>
        <a class="join-btn" href="${escapeHtml(s.telegram || '#')}" target="_blank" rel="noopener">Join Now</a>
      </div>`;
  }

  function buildSidebar() {
    const wrap = document.createElement('div');
    wrap.innerHTML = `
      ${sidebarProfileHtml()}
      ${sidebarJoinBoxesHtml()}
      <div class="sidebar-box">
        <h3>Categories</h3>
        <ul>
          <li><a href="/category/latest-jobs">Latest Jobs</a></li>
          <li><a href="/category/sarkari-results">Results</a></li>
          <li><a href="/category/admit-cards">Admit Card</a></li>
          <li><a href="/category/admissions">Admissions</a></li>
          <li><a href="/category/scholarships">Scholarship</a></li>
          <li><a href="/category/sarkari-yojana">Sarkari Yojana</a></li>
          <li><a href="/category/private-jobs">Private Jobs</a></li>
        </ul>
      </div>`;
    return wrap;
  }

  function injectSidebar() {
    const postRoot = document.getElementById('post-root');
    if (postRoot && !postRoot.closest('.post-page-card')) {
      const layout = document.createElement('div');
      layout.className = 'container post-layout';
      const card = document.createElement('div');
      card.className = 'post-page-card';

      postRoot.classList.remove('container');
      postRoot.style.padding = '0';

      postRoot.parentNode.insertBefore(layout, postRoot);
      card.appendChild(postRoot);
      layout.appendChild(card);
      layout.appendChild(buildSidebar());
    }

    const catLayout = document.querySelector('.category-layout');
    if (catLayout) {
      const aside = catLayout.querySelector('aside');
      if (aside && !aside.querySelector('.sidebar-profile')) {
        aside.insertAdjacentHTML('afterbegin', sidebarProfileHtml() + sidebarJoinBoxesHtml());
      }
    }
  }

  async function init() {
    try {
      const data = await fetchJSON('/api/settings');
      const s = data.settings || data;
      window.SITE.settings = s;
      applySettings(s);

      let nav = DEFAULT_NAV;
      if (s.nav_items) {
        try {
          const parsed = JSON.parse(s.nav_items);
          if (Array.isArray(parsed) && parsed.length) nav = parsed;
        } catch (e) {}
      }
      window.SITE.nav = nav;
      renderNav(nav);
    } catch (e) {
      renderNav(DEFAULT_NAV);
    }

    const toggle = document.getElementById('nav-toggle');
    const nav = document.getElementById('main-nav');
    if (toggle && nav) {
      toggle.addEventListener('click', () => {
        const open = nav.classList.toggle('open');
        toggle.setAttribute('aria-expanded', open);
      });
    }

    const y = document.getElementById('year');
    if (y) y.textContent = new Date().getFullYear();

    styleSearchButtons();
    injectSidebar();
    await loadFooter();
  }

  document.addEventListener('DOMContentLoaded', init);
})();
