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

  /* ------------------------------------------------------------------
   * Vídeos curtos / clipes: reconhece YouTube, Shorts, Instagram Reels,
   * TikTok, Vimeo e arquivos de vídeo diretos (MP4/WebM/MOV).
   * ------------------------------------------------------------------ */
  const VideoUtils = {
    parse(rawUrl) {
      const url = String(rawUrl || '').trim();
      if (!/^https?:\/\//i.test(url)) return null;
      let m;

      if ((m = url.match(/youtube\.com\/shorts\/([\w-]{6,})/i))) {
        return { kind: 'iframe', src: `https://www.youtube.com/embed/${m[1]}?rel=0`, vertical: true };
      }
      if (
        (m = url.match(/youtube\.com\/watch\?(?:.*&)?v=([\w-]{6,})/i)) ||
        (m = url.match(/youtu\.be\/([\w-]{6,})/i)) ||
        (m = url.match(/youtube\.com\/(?:embed|live)\/([\w-]{6,})/i))
      ) {
        return { kind: 'iframe', src: `https://www.youtube.com/embed/${m[1]}?rel=0`, vertical: false };
      }
      if ((m = url.match(/instagram\.com\/(?:[\w.]+\/)?(reels?|p|tv)\/([\w-]+)/i))) {
        const type = m[1].toLowerCase() === 'reels' ? 'reel' : m[1].toLowerCase();
        return { kind: 'iframe', src: `https://www.instagram.com/${type}/${m[2]}/embed/`, vertical: true, tall: true };
      }
      if ((m = url.match(/tiktok\.com\/@[\w.-]+\/video\/(\d+)/i))) {
        return { kind: 'iframe', src: `https://www.tiktok.com/embed/v2/${m[1]}`, vertical: true, tall: true };
      }
      if ((m = url.match(/vimeo\.com\/(?:video\/)?(\d+)/i))) {
        return { kind: 'iframe', src: `https://player.vimeo.com/video/${m[1]}`, vertical: false };
      }
      if (/\.(mp4|webm|mov|m4v|ogg)(\?|#|$)/i.test(url) || /\/storage\/v1\/object\/public\//i.test(url)) {
        return { kind: 'video', src: url, vertical: true };
      }
      return { kind: 'link', src: url };
    },

    renderPlayer(rawUrl, poster) {
      const info = VideoUtils.parse(rawUrl);
      if (!info) return '';
      const src = escapeHtml(info.src);

      if (info.kind === 'iframe') {
        const cls = info.tall ? 'video-frame is-tall' : info.vertical ? 'video-frame is-vertical' : 'video-frame';
        return `<div class="${cls}">
          <iframe src="${src}" loading="lazy" title="Vídeo" frameborder="0"
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
            allowfullscreen></iframe>
        </div>`;
      }
      if (info.kind === 'video') {
        const posterAttr = poster ? ` poster="${escapeHtml(poster)}"` : '';
        return `<div class="video-frame is-file">
          <video src="${src}" controls playsinline preload="metadata"${posterAttr}></video>
        </div>`;
      }
      return `<a class="btn btn-glass btn-sm video-link" href="${src}" target="_blank" rel="noopener noreferrer">▶ Assistir vídeo</a>`;
    }
  };

  window.VideoUtils = VideoUtils;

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

  function hexToRgba(hex, alpha) {
    const clean = String(hex || '').replace('#', '');
    if (!/^[0-9a-fA-F]{6}$/.test(clean)) return '';
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
  }

  const DEFAULT_THEME_COLORS = {
    bgDeep: '#06070a',
    bgSurface: '#0d1017',
    bgCard: '#12161f',
    navbarBg: '#06070a',
    footerBg: '#040508',
    accent: '#d4af37',
    accentLight: '#f3dc8d',
    silver: '#dce8f8',
    textPrimary: '#f5f3ee',
    textSecondary: '#b9c2d0',
    whatsapp: '#25d366'
  };

  function applyThemeColors(custom) {
    const c = { ...DEFAULT_THEME_COLORS, ...(custom || {}) };
    const root = document.documentElement.style;
    root.setProperty('--bg-deep', c.bgDeep);
    root.setProperty('--bg-surface', hexToRgba(c.bgSurface, 0.72) || c.bgSurface);
    root.setProperty('--bg-glass', hexToRgba(c.bgCard, 0.68) || c.bgCard);
    root.setProperty('--bg-glass-hover', hexToRgba(c.bgCard, 0.86) || c.bgCard);
    root.setProperty('--navbar-bg', hexToRgba(c.navbarBg, 0.82) || c.navbarBg);
    root.setProperty('--footer-bg', hexToRgba(c.footerBg, 0.92) || c.footerBg);
    root.setProperty('--gold', c.accent);
    root.setProperty('--border-gold', hexToRgba(c.accent, 0.35) || c.accent);
    root.setProperty('--gold-light', c.accentLight);
    root.setProperty('--silver', c.silver);
    root.setProperty('--text-primary', c.textPrimary);
    root.setProperty('--text-secondary', c.textSecondary);
    root.setProperty('--whatsapp-bg', c.whatsapp);
    root.setProperty('--whatsapp-bg-dark', c.whatsapp);
  }

  window.DEFAULT_THEME_COLORS = DEFAULT_THEME_COLORS;
  window.applyThemeColors = applyThemeColors;

  function applyConfig() {
    const c = state.config || {};
    applyThemeColors(c.themeColors);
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
        const videoInfo = item.videoUrl ? VideoUtils.parse(item.videoUrl) : null;
        const hasEmbeddedVideo = videoInfo && videoInfo.kind !== 'link';

        let mediaHtml;
        if (hasEmbeddedVideo) {
          mediaHtml = `<div class="card-media card-media-video">${VideoUtils.renderPlayer(item.videoUrl, item.image)}</div>`;
        } else if (item.image) {
          mediaHtml = `<div class="card-media"><img src="${escapeHtml(item.image)}" alt="${escapeHtml(item.title)}" loading="lazy" /></div>`;
        } else {
          mediaHtml = `<div class="card-media"><div class="card-placeholder">
               <img src="/assets/logo-missao.svg" alt="Missão Sede de Deus" />
               <span>${escapeHtml(item.tag || 'Novidade')}</span>
             </div></div>`;
        }

        const linkBtn = videoInfo && videoInfo.kind === 'link' ? VideoUtils.renderPlayer(item.videoUrl) : '';

        return `
          <article class="news-card glass-card">
            ${mediaHtml}
            <div class="card-body">
              <div class="card-meta">
                <span class="badge">${hasEmbeddedVideo ? '🎬 ' : ''}${escapeHtml(item.tag || 'Novidade')}</span>
                ${item.date ? `<span class="card-date">${escapeHtml(item.date)}</span>` : ''}
              </div>
              <h3 class="card-title">${escapeHtml(item.title)}</h3>
              <p class="card-desc">${linkifyText(item.summary)}</p>
              ${linkBtn}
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
