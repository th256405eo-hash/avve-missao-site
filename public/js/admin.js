/**
 * Painel Administrativo Oculto:
 * - Acesso discreto pelo cadeado no rodapé ou 5 cliques seguidos na logo do rodapé
 * - Autenticação via /api/auth (token Bearer em sessionStorage)
 * - Salvamento individual por item (evita erro 413 Payload Too Large na Vercel)
 * - Compressão automática de imagens (<= 120 KB)
 * - Backup & Restauração em JSON
 */
(function () {
  const TOKEN_KEY = 'avve_admin_token';

  let currentProdImage = '';
  let currentNewsImage = '';
  let uploadedNewsVideo = '';
  let videoUploading = false;
  let logoClicks = 0;
  let logoClickTimer = null;

  const $ = (id) => document.getElementById(id);

  function getToken() {
    return sessionStorage.getItem(TOKEN_KEY) || '';
  }

  function setToken(token) {
    if (token) sessionStorage.setItem(TOKEN_KEY, token);
    else sessionStorage.removeItem(TOKEN_KEY);
  }

  function showStatus(msg, isError = false) {
    const el = $('adminStatus');
    if (!el) return;
    el.textContent = msg;
    el.classList.toggle('is-error', isError);
    el.hidden = false;
    clearTimeout(el._timer);
    if (isError) return; // erros ficam visíveis até a próxima ação
    el._timer = setTimeout(() => {
      el.hidden = true;
    }, 5000);
  }

  async function apiPost(payload) {
    const res = await fetch('/api/content', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${getToken()}`
      },
      body: JSON.stringify(payload)
    });
    const data = await res.json().catch(() => ({}));
    if (res.status === 401) {
      setToken('');
      $('adminModal').hidden = true;
      $('loginModal').hidden = false;
      throw new Error('Sessão expirada. Faça login novamente.');
    }
    if (!res.ok) {
      throw new Error(data.error || 'Erro ao salvar no servidor.');
    }
    return data;
  }

  function openLoginOrAdmin() {
    if (getToken()) {
      openAdminPanel();
    } else {
      $('loginError').hidden = true;
      $('loginModal').hidden = false;
      $('loginUser').focus();
    }
  }

  function openAdminPanel() {
    $('loginModal').hidden = true;
    $('adminModal').hidden = false;
    syncAdminUI();
  }

  function syncAdminUI() {
    const state = window.AppState || {};
    const modeLabels = {
      supabase: 'Banco: Supabase Nuvem',
      firebase: 'Banco: Firebase Firestore',
      'local-json': 'Banco: Local (dev)',
      'vercel-fallback-readonly': 'Aviso: Configure Supabase/Firebase na Vercel'
    };
    const badge = $('storageModeBadge');
    if (badge) {
      badge.textContent = modeLabels[state.storageMode] || 'Conectado';
    }

    const dbWarning = $('dbWarning');
    if (dbWarning) {
      dbWarning.hidden = state.storageMode !== 'vercel-fallback-readonly';
    }

    renderAdminProducts();
    renderAdminNews();
    fillConfigForm();
    fillColorsForm();
  }

  function renderAdminProducts() {
    const container = $('adminProductsList');
    if (!container) return;
    const products = window.AppState?.products || [];
    if (!products.length) {
      container.innerHTML = '<p class="card-date">Nenhum produto cadastrado.</p>';
      return;
    }

    container.innerHTML = '';
    products.forEach((p) => {
      const row = document.createElement('div');
      row.className = 'admin-item';

      const info = document.createElement('div');
      info.className = 'admin-item-info';
      const title = document.createElement('strong');
      title.textContent = p.title;
      const meta = document.createElement('span');
      meta.textContent = `${p.category || 'AVVE Records'}${p.price ? ' • ' + p.price : ''}`;
      info.append(title, meta);

      const actions = document.createElement('div');
      actions.className = 'admin-item-actions';

      const editBtn = document.createElement('button');
      editBtn.type = 'button';
      editBtn.className = 'btn btn-glass btn-sm';
      editBtn.textContent = 'Editar';
      editBtn.addEventListener('click', () => loadProductIntoForm(p));

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'btn btn-danger btn-sm';
      delBtn.textContent = 'Excluir';
      delBtn.addEventListener('click', async () => {
        if (!confirm(`Excluir o produto "${p.title}"?`)) return;
        try {
          await apiPost({ action: 'delete_product', id: p.id });
          showStatus('Produto excluído com sucesso.');
          await window.refreshSiteContent();
        } catch (err) {
          showStatus(err.message, true);
        }
      });

      actions.append(editBtn, delBtn);
      row.append(info, actions);
      container.appendChild(row);
    });
  }

  function loadProductIntoForm(p) {
    $('prodId').value = p.id;
    $('prodTitle').value = p.title || '';
    $('prodCategory').value = p.category || 'AVVE Records';
    $('prodPrice').value = p.price || '';
    $('prodDesc').value = p.description || '';
    currentProdImage = p.image || '';
    if (currentProdImage) {
      $('prodImagePreview').src = currentProdImage;
      $('prodImagePreviewWrap').hidden = false;
    } else {
      $('prodImagePreviewWrap').hidden = true;
    }
    $('productFormTitle').textContent = 'Editar Produto';
    $('cancelProdEditBtn').hidden = false;
  }

  function resetProductForm() {
    $('productForm').reset();
    $('prodId').value = '';
    currentProdImage = '';
    $('prodImagePreviewWrap').hidden = true;
    $('productFormTitle').textContent = 'Adicionar Produto';
    $('cancelProdEditBtn').hidden = true;
  }

  function renderAdminNews() {
    const container = $('adminNewsList');
    if (!container) return;
    const news = window.AppState?.news || [];
    if (!news.length) {
      container.innerHTML = '<p class="card-date">Nenhuma publicação cadastrada.</p>';
      return;
    }

    container.innerHTML = '';
    news.forEach((n) => {
      const row = document.createElement('div');
      row.className = 'admin-item';

      const info = document.createElement('div');
      info.className = 'admin-item-info';
      const title = document.createElement('strong');
      title.textContent = n.title;
      const meta = document.createElement('span');
      meta.textContent = `${n.videoUrl ? '🎬 ' : ''}${n.tag || 'Novidade'}${n.date ? ' • ' + n.date : ''}`;
      info.append(title, meta);

      const actions = document.createElement('div');
      actions.className = 'admin-item-actions';

      const editBtn = document.createElement('button');
      editBtn.type = 'button';
      editBtn.className = 'btn btn-glass btn-sm';
      editBtn.textContent = 'Editar';
      editBtn.addEventListener('click', () => loadNewsIntoForm(n));

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'btn btn-danger btn-sm';
      delBtn.textContent = 'Excluir';
      delBtn.addEventListener('click', async () => {
        if (!confirm(`Excluir a publicação "${n.title}"?`)) return;
        try {
          await apiPost({ action: 'delete_news', id: n.id });
          showStatus('Publicação excluída.');
          await window.refreshSiteContent();
        } catch (err) {
          showStatus(err.message, true);
        }
      });

      actions.append(editBtn, delBtn);
      row.append(info, actions);
      container.appendChild(row);
    });
  }

  function loadNewsIntoForm(n) {
    $('newsId').value = n.id;
    $('newsTitle').value = n.title || '';
    $('newsTag').value = n.tag || 'Missão Sede de Deus';
    $('newsDate').value = n.date || '';
    $('newsSummary').value = n.summary || '';
    currentNewsImage = n.image || '';
    if (currentNewsImage) {
      $('newsImagePreview').src = currentNewsImage;
      $('newsImagePreviewWrap').hidden = false;
    } else {
      $('newsImagePreviewWrap').hidden = true;
    }
    const video = n.videoUrl || '';
    const isUploaded = video && !(window.VideoUtils?.parse(video)?.kind === 'iframe');
    uploadedNewsVideo = isUploaded ? video : '';
    $('newsVideoUrl').value = isUploaded ? '' : video;
    $('newsVideoInput').value = '';
    renderVideoPreview(video);
    $('newsFormTitle').textContent = 'Editar Publicação';
    $('cancelNewsEditBtn').hidden = false;
  }

  function resetNewsForm() {
    $('newsForm').reset();
    $('newsId').value = '';
    currentNewsImage = '';
    uploadedNewsVideo = '';
    renderVideoPreview('');
    $('newsVideoProgress').hidden = true;
    $('newsImagePreviewWrap').hidden = true;
    $('newsFormTitle').textContent = 'Nova Publicação';
    $('cancelNewsEditBtn').hidden = true;
  }

  function fillConfigForm() {
    const c = window.AppState?.config || {};
    $('cfgWhatsapp').value = c.whatsappNumber || '5537998369411';
    $('cfgIgMissao').value = c.instagramMissao || 'https://instagram.com/sedededeus.missao';
    $('cfgIgAvve').value = c.instagramAvve || 'https://instagram.com/avverecords';
    $('cfgAboutTitle').value = c.aboutTitle || '';
    $('cfgAboutLead').value = c.aboutLead || '';
    $('cfgAboutText').value = c.aboutText || '';
    $('cfgFounder1Bio').value = c.founder1Bio || '';
    $('cfgFounder2Bio').value = c.founder2Bio || '';
  }

  const COLOR_FIELDS = [
    ['clrBgDeep', 'bgDeep'],
    ['clrBgSurface', 'bgSurface'],
    ['clrBgCard', 'bgCard'],
    ['clrNavbarBg', 'navbarBg'],
    ['clrFooterBg', 'footerBg'],
    ['clrAccent', 'accent'],
    ['clrAccentLight', 'accentLight'],
    ['clrSilver', 'silver'],
    ['clrTextPrimary', 'textPrimary'],
    ['clrTextSecondary', 'textSecondary'],
    ['clrWhatsapp', 'whatsapp']
  ];

  function readColorsFromForm() {
    const out = {};
    COLOR_FIELDS.forEach(([inputId, key]) => {
      const el = $(inputId);
      if (el) out[key] = el.value;
    });
    return out;
  }

  function fillColorsForm(overrideColors) {
    const defaults = window.DEFAULT_THEME_COLORS || {};
    const saved = overrideColors || window.AppState?.config?.themeColors || {};
    const merged = { ...defaults, ...saved };
    COLOR_FIELDS.forEach(([inputId, key]) => {
      const el = $(inputId);
      if (!el || !merged[key]) return;
      el.value = merged[key];
      const hexLabel = document.querySelector(`[data-hex-for="${inputId}"]`);
      if (hexLabel) hexLabel.textContent = merged[key];
    });
  }

  function renderVideoPreview(url) {
    const wrap = $('newsVideoPreviewWrap');
    const box = $('newsVideoPreview');
    if (!wrap || !box) return;
    const html = url && window.VideoUtils ? window.VideoUtils.renderPlayer(url, '') : '';
    if (!html) {
      box.innerHTML = '';
      wrap.hidden = true;
      return;
    }
    box.innerHTML = html;
    wrap.hidden = false;
  }

  function getVideoDuration(file) {
    return new Promise((resolve) => {
      const v = document.createElement('video');
      v.preload = 'metadata';
      const objectUrl = URL.createObjectURL(file);
      v.onloadedmetadata = () => {
        URL.revokeObjectURL(objectUrl);
        resolve(v.duration || 0);
      };
      v.onerror = () => {
        URL.revokeObjectURL(objectUrl);
        resolve(0);
      };
      v.src = objectUrl;
    });
  }

  function uploadWithProgress(url, file, onProgress) {
    return new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open('PUT', url);
      xhr.setRequestHeader('Content-Type', file.type || 'video/mp4');
      xhr.setRequestHeader('x-upsert', 'false');
      xhr.upload.onprogress = (e) => {
        if (e.lengthComputable) onProgress(Math.round((e.loaded / e.total) * 100));
      };
      xhr.onload = () => {
        if (xhr.status >= 200 && xhr.status < 300) resolve();
        else reject(new Error(`Falha no envio do vídeo (${xhr.status}).`));
      };
      xhr.onerror = () => reject(new Error('Erro de conexão ao enviar o vídeo.'));
      xhr.send(file);
    });
  }

  async function handleVideoSelect(inputEl) {
    const file = inputEl.files?.[0];
    if (!file) return;

    const MAX_BYTES = 50 * 1024 * 1024;
    const MAX_SECONDS = 180;

    if (!file.type.startsWith('video/')) {
      showStatus('Selecione um arquivo de vídeo.', true);
      inputEl.value = '';
      return;
    }
    if (file.size > MAX_BYTES) {
      showStatus('Vídeo muito grande (máx. 50 MB). Dica: grave em 720p ou poste no YouTube/Instagram e cole o link.', true);
      inputEl.value = '';
      return;
    }
    const duration = await getVideoDuration(file);
    if (duration > MAX_SECONDS) {
      showStatus('Vídeo muito longo (máx. 3 minutos). Para vídeos maiores, use um link do YouTube.', true);
      inputEl.value = '';
      return;
    }

    const progress = $('newsVideoProgress');
    const bar = $('newsVideoProgressBar');
    const text = $('newsVideoProgressText');
    const saveBtn = $('saveNewsBtn');

    videoUploading = true;
    saveBtn.disabled = true;
    progress.hidden = false;
    bar.style.width = '0%';
    text.textContent = 'Preparando envio...';

    try {
      const res = await fetch('/api/upload-url', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${getToken()}`
        },
        body: JSON.stringify({ filename: file.name, contentType: file.type, size: file.size })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.uploadUrl) {
        throw new Error(data.error || 'Não foi possível preparar o envio do vídeo.');
      }

      await uploadWithProgress(data.uploadUrl, file, (pct) => {
        bar.style.width = `${pct}%`;
        text.textContent = `Enviando vídeo... ${pct}%`;
      });

      uploadedNewsVideo = data.publicUrl;
      $('newsVideoUrl').value = '';
      renderVideoPreview(uploadedNewsVideo);
      text.textContent = 'Vídeo enviado! Agora clique em "Publicar Novidade".';
      showStatus('Vídeo enviado com sucesso!');
    } catch (err) {
      progress.hidden = true;
      inputEl.value = '';
      showStatus(err.message, true);
    } finally {
      videoUploading = false;
      saveBtn.disabled = false;
    }
  }

  async function handleImageSelect(inputEl, previewImg, previewWrap, setter) {
    const file = inputEl.files?.[0];
    if (!file) return;
    try {
      showStatus('Comprimindo imagem para envio leve...');
      const { dataUrl, bytes } = await window.ImageCompressor.compressImageFile(file);
      setter(dataUrl);
      previewImg.src = dataUrl;
      previewWrap.hidden = false;
      showStatus(`Imagem otimizada (${Math.round(bytes / 1024)} KB).`);
    } catch (err) {
      showStatus(err.message, true);
    }
  }

  document.addEventListener('DOMContentLoaded', () => {
    // Atalhos secretos para abrir o painel
    $('secretLockBtn')?.addEventListener('click', openLoginOrAdmin);

    $('secretLogoTrigger')?.addEventListener('click', () => {
      logoClicks += 1;
      clearTimeout(logoClickTimer);
      logoClickTimer = setTimeout(() => {
        logoClicks = 0;
      }, 2200);
      if (logoClicks >= 5) {
        logoClicks = 0;
        openLoginOrAdmin();
      }
    });

    $('closeLoginModal')?.addEventListener('click', () => {
      $('loginModal').hidden = true;
    });

    $('closeAdminModal')?.addEventListener('click', () => {
      $('adminModal').hidden = true;
    });

    $('logoutBtn')?.addEventListener('click', () => {
      setToken('');
      $('adminModal').hidden = true;
    });

    // Login submit
    $('loginForm')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const errEl = $('loginError');
      errEl.hidden = true;
      const btn = $('loginSubmitBtn');
      btn.disabled = true;

      try {
        const res = await fetch('/api/auth', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            username: $('loginUser').value.trim(),
            password: $('loginPass').value
          })
        });
        const data = await res.json();
        if (!res.ok || !data.token) {
          throw new Error(data.error || 'Falha no login.');
        }
        setToken(data.token);
        $('loginForm').reset();
        openAdminPanel();
      } catch (err) {
        errEl.textContent = err.message;
        errEl.hidden = false;
      } finally {
        btn.disabled = false;
      }
    });

    // Abas do painel
    document.querySelectorAll('.admin-tab').forEach((tab) => {
      tab.addEventListener('click', () => {
        document.querySelectorAll('.admin-tab').forEach((t) => t.classList.remove('active'));
        document.querySelectorAll('.admin-pane').forEach((p) => p.classList.remove('active'));
        tab.classList.add('active');
        const target = $(`pane-${tab.dataset.adminTab}`);
        if (target) target.classList.add('active');
      });
    });

    // Upload e compressão de imagens
    $('prodImageInput')?.addEventListener('change', (e) =>
      handleImageSelect(e.target, $('prodImagePreview'), $('prodImagePreviewWrap'), (val) => {
        currentProdImage = val;
      })
    );
    $('removeProdImageBtn')?.addEventListener('click', () => {
      currentProdImage = '';
      $('prodImageInput').value = '';
      $('prodImagePreviewWrap').hidden = true;
    });

    $('newsImageInput')?.addEventListener('change', (e) =>
      handleImageSelect(e.target, $('newsImagePreview'), $('newsImagePreviewWrap'), (val) => {
        currentNewsImage = val;
      })
    );
    $('removeNewsImageBtn')?.addEventListener('click', () => {
      currentNewsImage = '';
      $('newsImageInput').value = '';
      $('newsImagePreviewWrap').hidden = true;
    });

    // Vídeos curtos / clipes
    $('newsVideoInput')?.addEventListener('change', (e) => handleVideoSelect(e.target));
    $('newsVideoUrl')?.addEventListener('input', (e) => {
      const val = e.target.value.trim();
      if (val) {
        uploadedNewsVideo = '';
        $('newsVideoInput').value = '';
        $('newsVideoProgress').hidden = true;
      }
      renderVideoPreview(val || uploadedNewsVideo);
    });
    $('removeNewsVideoBtn')?.addEventListener('click', () => {
      uploadedNewsVideo = '';
      $('newsVideoUrl').value = '';
      $('newsVideoInput').value = '';
      $('newsVideoProgress').hidden = true;
      renderVideoPreview('');
    });

    // CRUD Produto (salva item individualmente)
    $('productForm')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const id = $('prodId').value || `prod-${Date.now()}`;
      const existing = (window.AppState?.products || []).find((p) => p.id === id);
      const item = {
        id,
        title: $('prodTitle').value.trim(),
        category: $('prodCategory').value,
        price: $('prodPrice').value.trim(),
        description: $('prodDesc').value.trim(),
        image: currentProdImage,
        buyEnabled: true,
        createdAt: existing?.createdAt || new Date().toISOString()
      };

      try {
        await apiPost({ action: 'save_product', item });
        showStatus('Produto salvo com sucesso!');
        resetProductForm();
        await window.refreshSiteContent();
      } catch (err) {
        showStatus(err.message, true);
      }
    });

    $('cancelProdEditBtn')?.addEventListener('click', resetProductForm);

    // CRUD Novidade (salva item individualmente)
    $('newsForm')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (videoUploading) {
        showStatus('Aguarde o vídeo terminar de enviar.', true);
        return;
      }
      const id = $('newsId').value || `news-${Date.now()}`;
      const item = {
        id,
        title: $('newsTitle').value.trim(),
        tag: $('newsTag').value,
        date: $('newsDate').value.trim(),
        summary: $('newsSummary').value.trim(),
        image: currentNewsImage,
        videoUrl: $('newsVideoUrl').value.trim() || uploadedNewsVideo
      };

      try {
        await apiPost({ action: 'save_news', item });
        showStatus('Publicação salva com sucesso!');
        resetNewsForm();
        await window.refreshSiteContent();
      } catch (err) {
        showStatus(err.message, true);
      }
    });

    $('cancelNewsEditBtn')?.addEventListener('click', resetNewsForm);

    // Configurações institucionais e contato
    $('configForm')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const current = window.AppState?.config || {};
      const config = {
        ...current,
        whatsappNumber: $('cfgWhatsapp').value.replace(/\D/g, ''),
        instagramMissao: $('cfgIgMissao').value.trim(),
        instagramAvve: $('cfgIgAvve').value.trim(),
        aboutTitle: $('cfgAboutTitle').value.trim(),
        aboutLead: $('cfgAboutLead').value.trim(),
        aboutText: $('cfgAboutText').value.trim(),
        founder1Bio: $('cfgFounder1Bio').value.trim(),
        founder2Bio: $('cfgFounder2Bio').value.trim()
      };

      try {
        await apiPost({ action: 'save_config', config });
        showStatus('Textos e contatos atualizados!');
        await window.refreshSiteContent();
      } catch (err) {
        showStatus(err.message, true);
      }
    });

    // Cores & Visual (prévia ao vivo + salvar)
    COLOR_FIELDS.forEach(([inputId]) => {
      $(inputId)?.addEventListener('input', (e) => {
        const hexLabel = document.querySelector(`[data-hex-for="${inputId}"]`);
        if (hexLabel) hexLabel.textContent = e.target.value;
        if (window.applyThemeColors) {
          window.applyThemeColors(readColorsFromForm());
        }
      });
    });

    $('resetColorsBtn')?.addEventListener('click', () => {
      const defaults = window.DEFAULT_THEME_COLORS || {};
      fillColorsForm(defaults);
      if (window.applyThemeColors) window.applyThemeColors(defaults);
      showStatus('Prévia restaurada para o padrão. Clique em "Salvar Cores" para confirmar.');
    });

    $('colorsForm')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const current = window.AppState?.config || {};
      const config = {
        ...current,
        themeColors: readColorsFromForm()
      };

      try {
        await apiPost({ action: 'save_config', config });
        showStatus('Cores do site salvas com sucesso!');
        await window.refreshSiteContent();
      } catch (err) {
        showStatus(err.message, true);
      }
    });

    // Backup (Exportar JSON)
    $('backupDownloadBtn')?.addEventListener('click', () => {
      const s = window.AppState || {};
      const payload = {
        exportedAt: new Date().toISOString(),
        config: s.config || {},
        products: s.products || [],
        news: s.news || []
      };
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `avve-missao-backup-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      showStatus('Backup JSON baixado com sucesso!');
    });

    // Restaurar Backup (envia cada item individualmente para nunca dar erro 413)
    $('backupRestoreInput')?.addEventListener('change', async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      try {
        const text = await file.text();
        const backup = JSON.parse(text);
        if (!backup || typeof backup !== 'object') {
          throw new Error('Arquivo de backup inválido.');
        }

        if (!confirm('Deseja restaurar os dados deste backup? Os itens existentes com o mesmo ID serão atualizados.')) {
          e.target.value = '';
          return;
        }

        showStatus('Restaurando backup item por item...');
        if (backup.config) {
          await apiPost({ action: 'save_config', config: backup.config });
        }
        if (Array.isArray(backup.products)) {
          for (const item of backup.products) {
            if (item?.id && item?.title) {
              await apiPost({ action: 'save_product', item });
            }
          }
        }
        if (Array.isArray(backup.news)) {
          for (const item of backup.news) {
            if (item?.id && item?.title) {
              await apiPost({ action: 'save_news', item });
            }
          }
        }

        await window.refreshSiteContent();
        showStatus('Backup restaurado com sucesso!');
      } catch (err) {
        showStatus(err.message, true);
      } finally {
        e.target.value = '';
      }
    });

    window.addEventListener('site-content-updated', () => {
      if (!$('adminModal').hidden) {
        syncAdminUI();
      }
    });
  });
})();
