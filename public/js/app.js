/**
 * Lógica pública do site: carregamento dinâmico, filtros, links de WhatsApp e animações.
 */
(function () {
  const state = {
    config: {
      whatsappNumber: '5537998369411',
      instagramMissao: 'https://instagram.com/sedededeus.missao',
      instagramAvve: 'https://instagram.com/avverecords'
    },
    products: [],
    news: [],
    storageMode: 'local',
    activeFilter: 'Todos'
  };

  window.AppState = state;

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function linkifyText(str) {
    const escaped = escapeHtml(str);
    return escaped.replace(
      /(https?:\/\/[^\s<]+)/g,
      '<a href="$1" target="_blank" rel="noopener noreferrer">$1</a>'
    );
  }

  function buildWhatsAppUrl(productTitle) {
    const rawNumber = String(state.config.whatsappNumber || '5537998369411').replace(/\D/g, '');
    const number = rawNumber || '5537998369411';
    const message = `Olá! Vi o produto ${productTitle} no site da AVVE Records e gostaria de mais informações para adquirir.`;
    return `https://wa.me/${number}?text=${encodeURIComponent(message)}`;
  }

  function applyConfig() {
    const c = state.config || {};
    const setText = (id, val) => {
      const el = document.getElementById(id);
      if (el && val) el.textContent = val;
    };

    setText('heroEyebrow', c.heroEyebrow);
    setText('heroTitle', c.heroTitle);
    setText('heroSubtitle', c.heroSubtitle);
    setText('aboutTitle', c.aboutTitle);
    setText('aboutLead', c.aboutLead);
    setText('aboutText', c.aboutText);
    setText('founder1Name', c.founder1Name);
    setText('founder1Role', c.founder1Role);
    setText('founder1Bio', c.founder1Bio);
    setText('founder2Name', c.founder2Name);
    setText('founder2Role', c.founder2Role);
    setText('founder2Bio', c.founder2Bio);

    const igMissao = c.instagramMissao || 'https://instagram.com/sedededeus.missao';
    const igAvve = c.instagramAvve || 'https://instagram.com/avverecords';
    ['heroIgMissao', 'cardIgMissao'].forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.href = igMissao;
    });
    ['heroIgAvve', 'cardIgAvve'].forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.href = igAvve;
    });
  }

  function renderProducts() {
    const grid = document.getElementById('productsGrid');
    if (!grid) return;

    const list =
      state.activeFilter === 'Todos'
        ? state.products
        : state.products.filter((p) => p.category === state.activeFilter);

    if (!list.length) {
      grid.innerHTML =
        '<div class="empty-state glass-card">Nenhum produto cadastrado nesta categoria ainda.</div>';
      return;
    }

    grid.innerHTML = list
      .map((item) => {
        const mediaHtml = item.image
          ? `<img src="${escapeHtml(item.image)}" alt="${escapeHtml(item.title)}" loading="lazy" />`
          : `<div class="card-placeholder">
               <img src="/assets/logo-avve.jpg" alt="AVVE Records" />
               <span>${escapeHtml(item.title)}</span>
             </div>`;

        const priceHtml = item.price
          ? `<span class="card-price">${escapeHtml(item.price)}</span>`
          : '';

        const buyBtnHtml =
          item.buyEnabled !== false
            ? `<a href="${buildWhatsAppUrl(item.title)}" target="_blank" rel="noopener noreferrer" class="btn btn-whatsapp btn-full">
                 Compre já
               </a>`
            : '';

        return `
          <article class="product-card glass-card">
            <div class="card-media">${mediaHtml}</div>
            <div class="card-body">
              <div class="card-meta">
                <span class="badge">${escapeHtml(item.category || 'AVVE Records')}</span>
                ${priceHtml}
              </div>
              <h3 class="card-title">${escapeHtml(item.title)}</h3>
              <p class="card-desc">${linkifyText(item.description)}</p>
              ${buyBtnHtml}
            </div>
          </article>
        `;
      })
      .join('');
  }

  function renderNews() {
    const grid = document.getElementById('newsGrid');
    if (!grid) return;

    if (!state.news.length) {
      grid.innerHTML =
        '<div class="empty-state glass-card">Nenhuma novidade publicada no momento.</div>';
      return;
    }

    grid.innerHTML = state.news
      .map((item) => {
        const mediaHtml = item.image
          ? `<img src="${escapeHtml(item.image)}" alt="${escapeHtml(item.title)}" loading="lazy" />`
          : `<div class="card-placeholder">
               <img src="/assets/logo-missao.svg" alt="Missão Sede de Deus" />
               <span>${escapeHtml(item.tag || 'Novidade')}</span>
             </div>`;

        return `
          <article class="news-card glass-card">
            <div class="card-media">${mediaHtml}</div>
            <div class="card-body">
              <div class="card-meta">
                <span class="badge">${escapeHtml(item.tag || 'Novidade')}</span>
                ${item.date ? `<span class="card-date">${escapeHtml(item.date)}</span>` : ''}
              </div>
              <h3 class="card-title">${escapeHtml(item.title)}</h3>
              <p class="card-desc">${linkifyText(item.summary)}</p>
            </div>
          </article>
        `;
      })
      .join('');
  }

  async function loadSiteContent() {
    try {
      const res = await fetch('/api/content', { cache: 'no-store' });
      if (!res.ok) throw new Error('Falha ao carregar conteúdo');
      const data = await res.json();
      state.config = { ...state.config, ...(data.config || {}) };
      state.products = Array.isArray(data.products) ? data.products : [];
      state.news = Array.isArray(data.news) ? data.news : [];
      state.storageMode = data.storageMode || 'local';

      applyConfig();
      renderProducts();
      renderNews();
      window.dispatchEvent(new CustomEvent('site-content-updated'));
    } catch (err) {
      console.error('[App] Erro ao carregar conteúdo:', err);
    }
  }

  window.refreshSiteContent = loadSiteContent;

  function initFilters() {
    const tabs = document.querySelectorAll('.filter-tab');
    tabs.forEach((tab) => {
      tab.addEventListener('click', () => {
        tabs.forEach((t) => {
          t.classList.remove('active');
          t.setAttribute('aria-selected', 'false');
        });
        tab.classList.add('active');
        tab.setAttribute('aria-selected', 'true');
        state.activeFilter = tab.dataset.filter || 'Todos';
        renderProducts();
      });
    });
  }

  function initNavigation() {
    const toggle = document.getElementById('menuToggle');
    const navLinks = document.getElementById('navLinks');
    if (toggle && navLinks) {
      toggle.addEventListener('click', () => {
        const isOpen = navLinks.classList.toggle('open');
        toggle.setAttribute('aria-expanded', String(isOpen));
      });
      navLinks.querySelectorAll('a').forEach((link) => {
        link.addEventListener('click', () => {
          navLinks.classList.remove('open');
          toggle.setAttribute('aria-expanded', 'false');
        });
      });
    }
  }

  function initRevealAnimations() {
    const elements = document.querySelectorAll('.reveal');
    if (!('IntersectionObserver' in window)) {
      elements.forEach((el) => el.classList.add('is-visible'));
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-visible');
            observer.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.12 }
    );

    elements.forEach((el) => observer.observe(el));
  }

  document.addEventListener('DOMContentLoaded', () => {
    const yearEl = document.getElementById('currentYear');
    if (yearEl) yearEl.textContent = String(new Date().getFullYear());

    initNavigation();
    initFilters();
    initRevealAnimations();
    loadSiteContent();
  });
})();
