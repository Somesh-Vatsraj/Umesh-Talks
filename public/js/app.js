/* ===== Auto-inject right sidebar (screenshot style) ===== */
(function injectSidebar() {
  function buildSidebar() {
    const wrap = document.createElement('aside');
    wrap.className = 'sidebar-wrap';
    const s = window.SITE?.settings || {};
    const siteName = s.site_name || 'Umesh Talks';
    const logo = s.logo_url || '/logo.svg';

    wrap.innerHTML = `
      <div class="sidebar-profile">
        <img src="${logo}" alt="${siteName}">
        <h4>${siteName}</h4>
        <p>Your trusted source for Sarkari Naukri, Results, Admit Card, Answer Key and Sarkari Yojana updates.</p>
        <a class="join-btn join-telegram" href="${s.telegram || '#'}" target="_blank" rel="noopener">Join Telegram</a>
        <a class="join-btn join-whatsapp" href="${s.whatsapp || '#'}" target="_blank" rel="noopener">WhatsApp Channel</a>
      </div>

      <div class="join-box">
        <h5>📲 Join WhatsApp Channel</h5>
        <a class="join-btn" href="${s.whatsapp || '#'}" target="_blank" rel="noopener">Join Now</a>
      </div>

      <div class="join-box">
        <h5>✈️ Join Telegram Channel</h5>
        <a class="join-btn" href="${s.telegram || '#'}" target="_blank" rel="noopener">Join Now</a>
      </div>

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
      </div>
    `;
    return wrap;
  }

  document.addEventListener('DOMContentLoaded', () => {
    // Post page
    const postRoot = document.getElementById('post-root');
    if (postRoot && !document.querySelector('.post-layout')) {
      const container = postRoot.parentElement; // .container
      const layout = document.createElement('div');
      layout.className = 'container post-layout';

      const card = document.createElement('div');
      card.className = 'post-page-card';
      container.insertBefore(layout, postRoot);
      card.appendChild(postRoot);
      layout.appendChild(card);
      layout.appendChild(buildSidebar());

      // Related posts full width container stays after layout
    }

    // Category page
    const catLayout = document.querySelector('.category-layout');
    if (catLayout && !catLayout.querySelector('.sidebar-wrap')) {
      const oldAside = catLayout.querySelector('aside');
      if (oldAside) oldAside.remove();
      catLayout.appendChild(buildSidebar());
    }
  });
})();
