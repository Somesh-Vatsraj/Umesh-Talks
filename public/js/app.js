(function () {
  const DEFAULT_NAV = [
    { label: 'Home', url: '/' },
    { label: 'Sarkari Yojana', url: '/category/sarkari-yojana' },
    { label: 'Sarkari Jobs', url: '/category/latest-jobs' },
    { label: 'Pvt Jobs', url: '/category/private-jobs' },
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

    const fa = document.querySelector('[data-setting="footer_about"]');
    if (fa && s.footer_about) fa.textContent = s.footer_about;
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
  }

  document.addEventListener('DOMContentLoaded', init);
})();
