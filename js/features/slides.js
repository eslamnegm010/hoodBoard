/* ===== slides.js ===== */
(function (HB) {
  'use strict';

  let _initialized = false;
  let _dragDepth = 0;
  let _filmstripDragIdx = null;
  let _lightboxDragIdx = null;
  let _boardRenderGen = 0;
  let _lightboxRenderGen = 0;
  let _renamingSnapshotId = null;
  let _uiScaleFitTimer = null;

  const UI_SCALE_STORAGE_KEY = 'hb.uiScale';
  const VALID_UI_SCALES = [0.75, 0.85, 1, 1.15];

  const TOOL_HOTKEYS = {
    v: 'select',
    g: 'hand',
    l: 'laser',
    s: 'spotlight',
    p: 'pen',
    b: 'marker',
    h: 'highlighter',
    d: 'dashed',
    r: 'rect',
    o: 'ellipse',
    n: 'line',
    a: 'arrow',
    m: 'pin',
    k: 'stamp',
    x: 'redact',
    t: 'text',
    e: 'eraser'
  };

  const CODE_HOTKEYS = {
    KeyV: 'select',
    KeyG: 'hand',
    KeyL: 'laser',
    KeyS: 'spotlight',
    KeyP: 'pen',
    KeyB: 'marker',
    KeyH: 'highlighter',
    KeyD: 'dashed',
    KeyR: 'rect',
    KeyO: 'ellipse',
    KeyN: 'line',
    KeyA: 'arrow',
    KeyM: 'pin',
    KeyK: 'stamp',
    KeyX: 'redact',
    KeyT: 'text',
    KeyE: 'eraser'
  };

  function $(id) {
    return document.getElementById(id);
  }

  function t(key, fallback, vars) {
    if (HB.i18n && typeof HB.i18n.t === 'function') {
      const res = HB.i18n.t(key, vars);
      if (res && res !== key) return res;
    }
    let out = fallback || key;
    if (vars && typeof out === 'string') {
      Object.keys(vars).forEach((k) => {
        out = out.replace(new RegExp('\\{' + k + '\\}', 'g'), String(vars[k]));
      });
    }
    return out;
  }

  function toast(message, type) {
    if (HB.ui && typeof HB.ui.toast === 'function') {
      HB.ui.toast(message, type || 'info');
    }
  }

  async function confirmDialog(opts) {
    if (HB.ui && typeof HB.ui.confirm === 'function') {
      return HB.ui.confirm(opts);
    }
    return true;
  }

  function refreshIcons() {
    if (HB.ui && typeof HB.ui.refreshIcons === 'function') {
      HB.ui.refreshIcons();
    }
  }

  function pad2(n) {
    return String(n).padStart(2, '0');
  }

  function isTabletOverlayBreakpoint() {
    return window.innerWidth <= 1080;
  }

  function isFileDrag(e) {
    const dt = e.dataTransfer;
    if (!dt || !dt.types) return false;
    const types = Array.from(dt.types);
    if (types.some((tp) => tp.startsWith('text/hb-'))) return false;
    return types.includes('Files');
  }

  function isModalOpen(el) {
    return Boolean(el && !el.classList.contains('hidden') && el.getAttribute('aria-hidden') !== 'true');
  }

  function openModal(el) {
    if (!el) return;
    el.classList.remove('hidden');
    el.setAttribute('aria-hidden', 'false');
  }

  function closeModal(el) {
    if (!el) return;
    el.classList.add('hidden');
    el.setAttribute('aria-hidden', 'true');
  }

  function closeExportDropdown() {
    const dd = $('export-dropdown');
    if (dd) dd.classList.add('hidden');
    const btn = $('btn-export-menu');
    if (btn) btn.setAttribute('aria-expanded', 'false');
  }

  function toggleExportDropdown(force) {
    const dd = $('export-dropdown');
    if (!dd) return;
    const shouldOpen = typeof force === 'boolean' ? force : dd.classList.contains('hidden');
    dd.classList.toggle('hidden', !shouldOpen);
    const btn = $('btn-export-menu');
    if (btn) btn.setAttribute('aria-expanded', shouldOpen ? 'true' : 'false');
  }

  function readImageFile(file, fallbackIndex) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('Failed to read image file'));
      reader.onload = () => {
        const dataUrl = reader.result;
        const img = new Image();
        img.onload = () => {
          resolve({
            id: 'slide_' + Date.now() + '_' + Math.random().toString(36).slice(2, 8),
            name: (file.name || '').replace(/\.[^.]+$/, '') || 'Slide ' + fallbackIndex,
            imageDataUrl: dataUrl,
            width: img.naturalWidth || 1280,
            height: img.naturalHeight || 720,
            fabricJson: null,
            steps: [],
            pinCounter: 0
          });
        };
        img.onerror = () => reject(new Error('Invalid image data'));
        img.src = dataUrl;
      };
      reader.readAsDataURL(file);
    });
  }

  function updatePanelStates() {
    const filmstrip = $('filmstrip-panel');
    const btnFilm = $('btn-toggle-filmstrip');
    if (filmstrip) {
      filmstrip.classList.toggle('collapsed', !HB.state.filmstripOpen);
      filmstrip.dataset.open = HB.state.filmstripOpen ? 'true' : 'false';
    }
    document.body.classList.toggle('filmstrip-collapsed', !HB.state.filmstripOpen);
    if (btnFilm) {
      btnFilm.classList.toggle('active', HB.state.filmstripOpen);
      btnFilm.setAttribute('aria-expanded', HB.state.filmstripOpen ? 'true' : 'false');
    }

    const inspector = $('inspector-panel');
    const btnInsp = $('btn-toggle-inspector');
    if (inspector) {
      inspector.classList.toggle('collapsed', !HB.state.inspectorOpen);
      inspector.dataset.open = HB.state.inspectorOpen ? 'true' : 'false';
    }
    document.body.classList.toggle('inspector-collapsed', !HB.state.inspectorOpen);
    if (btnInsp) {
      btnInsp.classList.toggle('active', HB.state.inspectorOpen);
      btnInsp.setAttribute('aria-expanded', HB.state.inspectorOpen ? 'true' : 'false');
    }

    const backdrop = $('drawer-backdrop');
    if (backdrop) {
      const showBackdrop = isTabletOverlayBreakpoint() && (Boolean(HB.state.filmstripOpen) || Boolean(HB.state.inspectorOpen));
      backdrop.classList.toggle('hidden', !showBackdrop);
    }
  }

  function updateStageVisibility() {
    const hasSlides = (HB.state.slides || []).length > 0;
    const emptyEl = $('empty-state');
    const focusEl = $('focus-stage');
    const boardEl = $('board-stage');
    const dockEl = $('floating-dock');

    if (emptyEl) emptyEl.classList.toggle('hidden', hasSlides);
    if (focusEl) focusEl.classList.toggle('hidden', !hasSlides || HB.state.viewMode !== 'focus');
    if (boardEl) boardEl.classList.toggle('hidden', !hasSlides || HB.state.viewMode !== 'board');
    if (dockEl) dockEl.classList.toggle('hidden', !hasSlides);

    const btnFocus = $('btn-view-focus');
    const btnBoard = $('btn-view-board');
    if (btnFocus) btnFocus.classList.toggle('active', HB.state.viewMode === 'focus');
    if (btnBoard) btnBoard.classList.toggle('active', HB.state.viewMode === 'board');
  }

  function updateSlideCounters() {
    const total = (HB.state.slides || []).length;
    const cur = total > 0 ? HB.state.activeSlideIndex + 1 : 0;
    const text = total > 0 ? `${pad2(cur)} / ${pad2(total)}` : '0 / 0';

    const badge = $('slide-counter-badge');
    if (badge) badge.textContent = text;

    const zenBadge = $('zen-slide-counter');
    if (zenBadge) zenBadge.textContent = text;

    const atStart = total === 0 || HB.state.activeSlideIndex <= 0;
    const atEnd = total === 0 || HB.state.activeSlideIndex >= total - 1;

    const prevBtn = $('btn-prev-slide');
    const nextBtn = $('btn-next-slide');
    const zenPrev = $('zen-btn-prev');
    const zenNext = $('zen-btn-next');

    if (prevBtn) prevBtn.disabled = atStart;
    if (zenPrev) zenPrev.disabled = atStart;
    if (nextBtn) nextBtn.disabled = atEnd;
    if (zenNext) zenNext.disabled = atEnd;
  }

  function updateFilmstripStepBadges() {
    const list = $('filmstrip-list');
    if (!list) return;
    const slides = HB.state.slides || [];
    list.querySelectorAll('.filmstrip-item').forEach((item) => {
      const idx = parseInt(item.dataset.index, 10);
      const slide = slides[idx];
      if (!slide) return;
      const pill = item.querySelector('.filmstrip-steps-pill');
      if (pill) pill.textContent = String((slide.steps || []).length);
    });
  }

  function syncZenToolButtons() {
    const tool = HB.state.activeTool;
    const laserBtn = $('zen-btn-laser');
    const spotBtn = $('zen-btn-spotlight');
    const toolsBtn = $('zen-btn-tools');
    const toolsVisible = !document.body.classList.contains('zen-tools-hidden');
    if (laserBtn) laserBtn.classList.toggle('active', tool === 'laser');
    if (spotBtn) spotBtn.classList.toggle('active', tool === 'spotlight' || Boolean(HB.state.spotlight && HB.state.spotlight.active));
    if (toolsBtn) {
      toolsBtn.classList.toggle('active', toolsVisible);
      toolsBtn.setAttribute('aria-pressed', toolsVisible ? 'true' : 'false');
    }
  }

  function getFullscreenElement() {
    return document.fullscreenElement || document.webkitFullscreenElement || null;
  }

  function syncFullscreenButton() {
    const isFs = Boolean(getFullscreenElement());
    const fsBtn = $('zen-btn-fullscreen');
    if (fsBtn) {
      fsBtn.classList.toggle('active', isFs);
      fsBtn.setAttribute('aria-pressed', isFs ? 'true' : 'false');
    }
  }

  async function toggleFullscreen(force) {
    const isFs = Boolean(getFullscreenElement());
    const target = typeof force === 'boolean' ? force : !isFs;
    try {
      if (target && !isFs) {
        const root = document.documentElement;
        if (typeof root.requestFullscreen === 'function') {
          await root.requestFullscreen();
        } else if (typeof root.webkitRequestFullscreen === 'function') {
          await root.webkitRequestFullscreen();
        }
      } else if (!target && isFs) {
        if (typeof document.exitFullscreen === 'function') {
          await document.exitFullscreen();
        } else if (typeof document.webkitExitFullscreen === 'function') {
          await document.webkitExitFullscreen();
        }
      }
    } catch (err) {
      console.warn('[HB.slides] Fullscreen toggle failed:', err);
    } finally {
      syncFullscreenButton();
    }
  }

  function showImportOverlay(text, percent) {
    const overlay = $('export-overlay');
    const textEl = $('export-progress-text');
    const barEl = $('export-progress-bar');
    if (overlay) overlay.classList.remove('hidden');
    if (textEl && text !== undefined) textEl.textContent = text;
    if (barEl && percent !== undefined) {
      barEl.style.width = Math.max(0, Math.min(100, percent)) + '%';
    }
  }

  function hideImportOverlay() {
    const overlay = $('export-overlay');
    const barEl = $('export-progress-bar');
    if (overlay) overlay.classList.add('hidden');
    if (barEl) barEl.style.width = '0%';
  }

  function createBoardCardElement(slide, idx) {
    const lang = HB.state.lang === 'en' ? 'en' : 'ar';
    const card = document.createElement('article');
    card.className = 'board-card';
    if (idx === HB.state.activeSlideIndex) card.classList.add('active');
    card.dataset.index = String(idx);

    const header = document.createElement('div');
    header.className = 'board-card-header';

    const meta = document.createElement('div');
    meta.className = 'board-card-meta';

    const numBadge = document.createElement('span');
    numBadge.className = 'board-card-number';
    numBadge.textContent = pad2(idx + 1);

    const title = document.createElement('span');
    title.className = 'board-card-title';
    title.textContent = slide.name || (lang === 'ar' ? `شريحة ${idx + 1}` : `Slide ${idx + 1}`);

    const dims = document.createElement('span');
    dims.className = 'board-card-dims';
    const stepCount = (slide.steps || []).length;
    const stepsWord = t('board_steps_count', lang === 'ar' ? `${stepCount} خطوة` : `${stepCount} steps`, { count: stepCount });
    dims.textContent = `${slide.width}×${slide.height} · ${stepsWord}`;

    meta.append(numBadge, title, dims);

    const editBtn = document.createElement('button');
    editBtn.type = 'button';
    editBtn.className = 'board-edit-btn';
    editBtn.innerHTML = `<i data-lucide="pencil"></i><span>${t('board_edit_slide', lang === 'ar' ? 'تعديل الشريحة' : 'Edit Slide')}</span>`;
    editBtn.addEventListener('click', () => {
      slidesMod.selectSlide(idx);
      slidesMod.setViewMode('focus');
    });

    header.append(meta, editBtn);

    const body = document.createElement('div');
    body.className = 'board-card-preview';

    const img = document.createElement('img');
    img.className = 'board-slide-img';
    img.src = slide.imageDataUrl;
    img.alt = slide.name || `Slide ${idx + 1}`;
    img.style.aspectRatio = `${slide.width || 1280} / ${slide.height || 720}`;
    body.appendChild(img);

    card.append(header, body);
    return { card, img };
  }

  async function renderBoardMode() {
    const container = $('board-container');
    if (!container) return;

    const gen = ++_boardRenderGen;
    container.innerHTML = '';

    const slides = HB.state.slides || [];
    if (slides.length === 0) return;

    const entries = slides.map((slide, idx) => {
      const built = createBoardCardElement(slide, idx);
      container.appendChild(built.card);
      return { slide, img: built.img };
    });

    refreshIcons();

    if (!HB.canvas || typeof HB.canvas.renderSlideToDataURL !== 'function') return;

    for (let i = 0; i < entries.length; i++) {
      if (gen !== _boardRenderGen || HB.state.viewMode !== 'board') return;
      const { slide, img } = entries[i];
      const hasVisible = (slide.steps || []).some((s) => s.visible !== false);
      if (!hasVisible && !slide.fabricJson) continue;
      try {
        const dataUrl = await HB.canvas.renderSlideToDataURL(slide, 1);
        if (gen !== _boardRenderGen || HB.state.viewMode !== 'board') return;
        if (dataUrl) img.src = dataUrl;
      } catch (err) {
        console.warn('[HB.slides] Board preview render failed:', err);
      }
    }
  }

  async function renderLightboxGrid() {
    const grid = $('lightbox-grid');
    if (!grid) return;

    const gen = ++_lightboxRenderGen;
    grid.innerHTML = '';
    const slides = HB.state.slides || [];
    const lang = HB.state.lang === 'en' ? 'en' : 'ar';

    if (slides.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'lightbox-empty';
      empty.textContent = t('lightbox_empty', lang === 'ar' ? 'لا توجد شرائح بعد. أضف صوراً للبدء.' : 'No slides yet. Add images to get started.');
      grid.appendChild(empty);
      return;
    }

    const previewTargets = [];

    slides.forEach((slide, idx) => {
      const card = document.createElement('div');
      card.className = 'lightbox-card';
      if (idx === HB.state.activeSlideIndex) card.classList.add('active');
      card.dataset.index = String(idx);
      card.setAttribute('draggable', 'true');

      const thumbWrap = document.createElement('div');
      thumbWrap.className = 'lightbox-thumb-wrap';

      const img = document.createElement('img');
      img.className = 'lightbox-thumb';
      img.src = slide.imageDataUrl;
      img.alt = slide.name || `Slide ${idx + 1}`;

      const numBadge = document.createElement('span');
      numBadge.className = 'lightbox-num-badge';
      numBadge.textContent = pad2(idx + 1);

      const isPortrait = (slide.height || 0) > (slide.width || 0);
      const orientBadge = document.createElement('span');
      orientBadge.className = 'lightbox-orient-badge ' + (isPortrait ? 'is-portrait' : 'is-landscape');
      orientBadge.textContent = isPortrait
        ? t('orient_portrait', lang === 'ar' ? 'عمودي' : 'Portrait')
        : t('orient_landscape', lang === 'ar' ? 'أفقي' : 'Landscape');

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'lightbox-delete-btn';
      delBtn.title = t('delete_slide', lang === 'ar' ? 'حذف الشريحة' : 'Delete Slide');
      delBtn.innerHTML = '<i data-lucide="trash-2"></i>';
      delBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        slidesMod.deleteSlide(idx);
      });

      thumbWrap.append(img, numBadge, orientBadge, delBtn);

      const footer = document.createElement('div');
      footer.className = 'lightbox-card-footer';

      const title = document.createElement('span');
      title.className = 'lightbox-card-title';
      title.textContent = slide.name || (lang === 'ar' ? `شريحة ${idx + 1}` : `Slide ${idx + 1}`);

      const stepsBadge = document.createElement('span');
      stepsBadge.className = 'lightbox-steps-badge';
      const stepCount = (slide.steps || []).length;
      stepsBadge.textContent = t('board_steps_count', lang === 'ar' ? `${stepCount} خطوة` : `${stepCount} steps`, { count: stepCount });

      footer.append(title, stepsBadge);
      card.append(thumbWrap, footer);

      card.addEventListener('click', () => {
        slidesMod.selectSlide(idx);
        slidesMod.closeLightbox();
      });

      card.addEventListener('dragstart', (e) => {
        if (e.target && e.target.closest('button')) {
          e.preventDefault();
          return;
        }
        _lightboxDragIdx = idx;
        card.classList.add('dragging');
        if (e.dataTransfer) {
          e.dataTransfer.effectAllowed = 'move';
          e.dataTransfer.setData('text/hb-lightbox-index', String(idx));
        }
      });

      card.addEventListener('dragover', (e) => {
        if (_lightboxDragIdx === null) return;
        e.preventDefault();
        if (e.dataTransfer) e.dataTransfer.dropEffect = 'move';
        grid.querySelectorAll('.lightbox-card.drag-over').forEach((el) => {
          if (el !== card) el.classList.remove('drag-over');
        });
        if (_lightboxDragIdx !== idx) card.classList.add('drag-over');
      });

      card.addEventListener('dragleave', () => {
        card.classList.remove('drag-over');
      });

      card.addEventListener('drop', (e) => {
        if (_lightboxDragIdx === null) return;
        e.preventDefault();
        e.stopPropagation();
        card.classList.remove('drag-over');
        const fromIdx = _lightboxDragIdx;
        _lightboxDragIdx = null;
        if (fromIdx !== idx) {
          slidesMod.reorderSlides(fromIdx, idx);
        }
      });

      card.addEventListener('dragend', () => {
        _lightboxDragIdx = null;
        grid.querySelectorAll('.lightbox-card').forEach((el) => {
          el.classList.remove('dragging', 'drag-over');
        });
      });

      grid.appendChild(card);

      if ((slide.steps || []).some((s) => s.visible !== false)) {
        previewTargets.push({ slide, img });
      }
    });

    refreshIcons();

    if (HB.canvas && typeof HB.canvas.renderSlideToDataURL === 'function') {
      for (let i = 0; i < previewTargets.length; i++) {
        if (gen !== _lightboxRenderGen || !isModalOpen($('modal-lightbox'))) return;
        const { slide, img } = previewTargets[i];
        try {
          const url = await HB.canvas.renderSlideToDataURL(slide, 0.75);
          if (gen !== _lightboxRenderGen || !isModalOpen($('modal-lightbox'))) return;
          if (url) img.src = url;
        } catch (err) {
          console.warn('[HB.slides] Lightbox preview failed:', err);
        }
      }
    }
  }

  async function renderSnapshotsList() {
    const listEl = $('snapshots-list');
    if (!listEl) return;
    const lang = HB.state.lang === 'en' ? 'en' : 'ar';

    listEl.innerHTML = '';
    if (!HB.storage || typeof HB.storage.listSnapshots !== 'function') return;

    let snapshots = [];
    try {
      snapshots = await HB.storage.listSnapshots();
    } catch (err) {
      console.error('[HB.slides] Failed to list snapshots:', err);
    }

    if (!snapshots || snapshots.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'snapshots-empty';
      empty.textContent = t('snapshots_empty', lang === 'ar' ? 'لا توجد نسخ محفوظة بعد.' : 'No saved snapshots yet.');
      listEl.appendChild(empty);
      return;
    }

    const dtf = new Intl.DateTimeFormat(lang === 'ar' ? 'ar-SA' : 'en-US', {
      dateStyle: 'medium',
      timeStyle: 'short'
    });

    snapshots.forEach((snap) => {
      const row = document.createElement('div');
      row.className = 'snapshot-item';
      row.dataset.snapshotId = snap.id;

      const info = document.createElement('div');
      info.className = 'snapshot-info';

      if (_renamingSnapshotId === snap.id) {
        const renameForm = document.createElement('div');
        renameForm.className = 'snapshot-rename-row';

        const input = document.createElement('input');
        input.type = 'text';
        input.className = 'snapshot-rename-input';
        input.value = snap.name || '';

        const saveBtn = document.createElement('button');
        saveBtn.type = 'button';
        saveBtn.className = 'snapshot-btn snapshot-rename-save';
        saveBtn.innerHTML = '<i data-lucide="check"></i>';

        const cancelBtn = document.createElement('button');
        cancelBtn.type = 'button';
        cancelBtn.className = 'snapshot-btn snapshot-rename-cancel';
        cancelBtn.innerHTML = '<i data-lucide="x"></i>';

        const commitRename = async () => {
          const nextName = input.value.trim();
          _renamingSnapshotId = null;
          if (nextName && nextName !== snap.name) {
            await HB.storage.renameSnapshot(snap.id, nextName);
            toast(t('toast_snapshot_renamed', lang === 'ar' ? 'تمت إعادة تسمية النسخة' : 'Snapshot renamed'), 'success');
          }
          await renderSnapshotsList();
        };

        saveBtn.addEventListener('click', commitRename);
        cancelBtn.addEventListener('click', () => {
          _renamingSnapshotId = null;
          renderSnapshotsList();
        });
        input.addEventListener('keydown', (e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            commitRename();
          } else if (e.key === 'Escape') {
            e.preventDefault();
            e.stopPropagation();
            _renamingSnapshotId = null;
            renderSnapshotsList();
          }
        });

        renameForm.append(input, saveBtn, cancelBtn);
        info.appendChild(renameForm);
        setTimeout(() => {
          input.focus();
          input.select();
        }, 0);
      } else {
        const nameEl = document.createElement('div');
        nameEl.className = 'snapshot-name';
        nameEl.textContent = snap.name || (lang === 'ar' ? 'نسخة بدون اسم' : 'Untitled Snapshot');

        const metaEl = document.createElement('div');
        metaEl.className = 'snapshot-meta';
        const dateStr = snap.createdAt ? dtf.format(new Date(snap.createdAt)) : '';
        const slidesTxt = lang === 'ar' ? `${snap.slideCount || 0} شرائح` : `${snap.slideCount || 0} slides`;
        const stepsTxt = lang === 'ar' ? `${snap.stepCount || 0} خطوات` : `${snap.stepCount || 0} steps`;
        metaEl.textContent = [dateStr, slidesTxt, stepsTxt].filter(Boolean).join(' · ');

        info.append(nameEl, metaEl);
      }

      const actions = document.createElement('div');
      actions.className = 'snapshot-actions';

      const loadBtn = document.createElement('button');
      loadBtn.type = 'button';
      loadBtn.className = 'snapshot-btn snapshot-load-btn';
      loadBtn.title = t('snapshot_load', lang === 'ar' ? 'استعادة' : 'Load');
      loadBtn.innerHTML = `<i data-lucide="rotate-ccw"></i><span>${t('snapshot_load', lang === 'ar' ? 'استعادة' : 'Load')}</span>`;
      loadBtn.addEventListener('click', async () => {
        if (HB.timeline && typeof HB.timeline.stopReplayAndRestore === 'function') {
          HB.timeline.stopReplayAndRestore();
        }
        if (HB.canvas && typeof HB.canvas.persistActiveSlide === 'function') {
          HB.canvas.persistActiveSlide();
        }
        await HB.storage.loadSnapshot(snap.id);
        updateStageVisibility();
        slidesMod.renderFilmstrip();
        if (HB.state.viewMode === 'board') {
          renderBoardMode();
        }
        closeModal($('modal-snapshots'));
      });

      const renameBtn = document.createElement('button');
      renameBtn.type = 'button';
      renameBtn.className = 'snapshot-btn snapshot-rename-btn';
      renameBtn.title = t('snapshot_rename', lang === 'ar' ? 'إعادة تسمية' : 'Rename');
      renameBtn.innerHTML = '<i data-lucide="edit-2"></i>';
      renameBtn.addEventListener('click', () => {
        _renamingSnapshotId = snap.id;
        renderSnapshotsList();
      });

      const deleteBtn = document.createElement('button');
      deleteBtn.type = 'button';
      deleteBtn.className = 'snapshot-btn snapshot-delete-btn';
      deleteBtn.title = t('snapshot_delete', lang === 'ar' ? 'حذف' : 'Delete');
      deleteBtn.innerHTML = '<i data-lucide="trash-2"></i>';
      deleteBtn.addEventListener('click', async () => {
        const ok = await confirmDialog({
          title: t('confirm_delete_snapshot_title', lang === 'ar' ? 'حذف النسخة المحفوظة' : 'Delete Snapshot'),
          message: t('confirm_delete_snapshot_msg', lang === 'ar' ? `هل تريد حذف "${snap.name}"؟` : `Delete snapshot "${snap.name}"?`),
          confirmText: t('btn_delete', lang === 'ar' ? 'حذف' : 'Delete'),
          danger: true
        });
        if (!ok) return;
        await HB.storage.deleteSnapshot(snap.id);
        await renderSnapshotsList();
        toast(t('toast_snapshot_deleted', lang === 'ar' ? 'تم حذف النسخة' : 'Snapshot deleted'), 'info');
      });

      actions.append(loadBtn, renameBtn, deleteBtn);
      row.append(info, actions);
      listEl.appendChild(row);
    });

    refreshIcons();
  }

  function wireFileIngestion() {
    const fileInput = $('input-image-upload');
    const triggerUpload = () => {
      if (fileInput) fileInput.click();
    };

    if (fileInput) {
      fileInput.addEventListener('change', async () => {
        if (fileInput.files && fileInput.files.length > 0) {
          await slidesMod.addImageFiles(fileInput.files);
          fileInput.value = '';
        }
      });
    }

    const btnEmpty = $('btn-upload-empty');
    if (btnEmpty) btnEmpty.addEventListener('click', triggerUpload);

    const btnStrip = $('btn-add-images-strip');
    if (btnStrip) btnStrip.addEventListener('click', triggerUpload);

    const btnLightboxAdd = $('btn-lightbox-add');
    if (btnLightboxAdd) btnLightboxAdd.addEventListener('click', triggerUpload);

    const dropzone = $('dropzone-card');
    if (dropzone) {
      dropzone.addEventListener('dragover', (e) => {
        if (!isFileDrag(e)) return;
        e.preventDefault();
        dropzone.classList.add('drag-over');
      });
      dropzone.addEventListener('dragleave', () => {
        dropzone.classList.remove('drag-over');
      });
      dropzone.addEventListener('drop', async (e) => {
        if (!isFileDrag(e)) return;
        e.preventDefault();
        e.stopPropagation();
        dropzone.classList.remove('drag-over');
        _dragDepth = 0;
        const overlay = $('global-drop-overlay');
        if (overlay) overlay.classList.add('hidden');
        if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files.length > 0) {
          await slidesMod.addImageFiles(e.dataTransfer.files);
        }
      });
    }

    const overlay = $('global-drop-overlay');
    window.addEventListener('dragenter', (e) => {
      if (!isFileDrag(e)) return;
      e.preventDefault();
      _dragDepth++;
      if (overlay) overlay.classList.remove('hidden');
    });

    window.addEventListener('dragover', (e) => {
      if (!isFileDrag(e)) return;
      e.preventDefault();
      if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy';
    });

    window.addEventListener('dragleave', (e) => {
      if (!isFileDrag(e)) return;
      _dragDepth = Math.max(0, _dragDepth - 1);
      if (_dragDepth === 0 && overlay) {
        overlay.classList.add('hidden');
      }
    });

    window.addEventListener('drop', async (e) => {
      if (!isFileDrag(e)) return;
      e.preventDefault();
      _dragDepth = 0;
      if (overlay) overlay.classList.add('hidden');
      if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files.length > 0) {
        await slidesMod.addImageFiles(e.dataTransfer.files);
      }
    });
  }

  function wireHeaderAndStageControls() {
    const btnFilmstrip = $('btn-toggle-filmstrip');
    if (btnFilmstrip) {
      btnFilmstrip.addEventListener('click', () => {
        HB.state.filmstripOpen = !HB.state.filmstripOpen;
        if (HB.state.filmstripOpen && isTabletOverlayBreakpoint()) {
          HB.state.inspectorOpen = false;
        }
        updatePanelStates();
        if (!isTabletOverlayBreakpoint()) {
          setTimeout(() => HB.canvas && HB.canvas.fitToScreen && HB.canvas.fitToScreen(), 220);
        }
        HB.bus.emit('view:changed');
      });
    }

    const btnInspector = $('btn-toggle-inspector');
    if (btnInspector) {
      btnInspector.addEventListener('click', () => {
        HB.state.inspectorOpen = !HB.state.inspectorOpen;
        if (HB.state.inspectorOpen && isTabletOverlayBreakpoint()) {
          HB.state.filmstripOpen = false;
        }
        updatePanelStates();
        if (!isTabletOverlayBreakpoint()) {
          setTimeout(() => HB.canvas && HB.canvas.fitToScreen && HB.canvas.fitToScreen(), 220);
        }
        HB.bus.emit('view:changed');
      });
    }

    const drawerBackdrop = $('drawer-backdrop');
    if (drawerBackdrop) {
      drawerBackdrop.addEventListener('click', () => {
        HB.state.filmstripOpen = false;
        HB.state.inspectorOpen = false;
        updatePanelStates();
        HB.bus.emit('view:changed');
      });
    }

    const btnFocus = $('btn-view-focus');
    if (btnFocus) btnFocus.addEventListener('click', () => slidesMod.setViewMode('focus'));

    const btnBoard = $('btn-view-board');
    if (btnBoard) btnBoard.addEventListener('click', () => slidesMod.setViewMode('board'));

    const btnLightbox = $('btn-open-lightbox');
    if (btnLightbox) btnLightbox.addEventListener('click', () => slidesMod.openLightbox());

    const btnLightboxClose = $('btn-lightbox-close');
    if (btnLightboxClose) btnLightboxClose.addEventListener('click', () => slidesMod.closeLightbox());

    const modalLightbox = $('modal-lightbox');
    if (modalLightbox) {
      modalLightbox.addEventListener('click', (e) => {
        if (e.target === modalLightbox) slidesMod.closeLightbox();
      });
    }

    const btnUndo = $('btn-undo');
    if (btnUndo) btnUndo.addEventListener('click', () => HB.history && HB.history.undo && HB.history.undo());

    const btnRedo = $('btn-redo');
    if (btnRedo) btnRedo.addEventListener('click', () => HB.history && HB.history.redo && HB.history.redo());

    const btnResetSlide = $('btn-reset-slide');
    const promptResetSlide = async () => {
      if ((HB.state.slides || []).length === 0) return;
      const lang = HB.state.lang === 'en' ? 'en' : 'ar';
      const ok = await confirmDialog({
        title: t('confirm_reset_slide_title', lang === 'ar' ? 'مسح رسومات الشريحة' : 'Reset Current Slide'),
        message: t('confirm_reset_slide_msg', lang === 'ar' ? 'سيتم حذف جميع التعليقات والرسومات على هذه الشريحة فقط.' : 'All annotations on the current slide will be removed.'),
        confirmText: t('btn_reset', lang === 'ar' ? 'مسح' : 'Reset'),
        danger: true
      });
      if (!ok) return;
      if (HB.timeline && HB.timeline.stopReplayAndRestore) HB.timeline.stopReplayAndRestore();
      if (HB.canvas && HB.canvas.resetCurrentSlide) HB.canvas.resetCurrentSlide();
      toast(t('toast_slide_reset', lang === 'ar' ? 'تم مسح تعليقات الشريحة' : 'Slide annotations cleared'), 'info');
    };
    if (btnResetSlide) {
      btnResetSlide.addEventListener('click', promptResetSlide);
    }

    const btnResetAll = $('btn-reset-all');
    const promptResetAll = async () => {
      if ((HB.state.slides || []).length === 0) return;
      const lang = HB.state.lang === 'en' ? 'en' : 'ar';
      const ok = await confirmDialog({
        title: t('confirm_reset_all_title', lang === 'ar' ? 'مسح جميع الرسومات' : 'Reset All Slides'),
        message: t('confirm_reset_all_msg', lang === 'ar' ? 'سيتم حذف جميع التعليقات من كافة الشرائح مع الإبقاء على الصور.' : 'All annotations across every slide will be removed. Images will remain intact.'),
        confirmText: t('btn_reset_all', lang === 'ar' ? 'مسح الكل' : 'Reset All'),
        danger: true
      });
      if (!ok) return;
      if (HB.timeline && HB.timeline.stopReplayAndRestore) HB.timeline.stopReplayAndRestore();
      if (HB.canvas && HB.canvas.resetAllSlides) HB.canvas.resetAllSlides();
      if (HB.state.viewMode === 'board') renderBoardMode();
      toast(t('toast_all_reset', lang === 'ar' ? 'تم مسح التعليقات من جميع الشرائح' : 'All slide annotations cleared'), 'info');
    };
    if (btnResetAll) {
      btnResetAll.addEventListener('click', promptResetAll);
    }

    const btnTheme = $('btn-theme-toggle');
    if (btnTheme) {
      btnTheme.addEventListener('click', () => {
        const nextTheme = HB.state.theme === 'dark' ? 'light' : 'dark';
        if (HB.ui && HB.ui.applyTheme) HB.ui.applyTheme(nextTheme);
        HB.bus.emit('state:changed');
      });
    }

    const btnLangAr = $('btn-lang-ar');
    if (btnLangAr) {
      btnLangAr.addEventListener('click', () => {
        if (HB.i18n && HB.i18n.applyLanguage) HB.i18n.applyLanguage('ar');
        HB.bus.emit('state:changed');
      });
    }

    const btnLangEn = $('btn-lang-en');
    if (btnLangEn) {
      btnLangEn.addEventListener('click', () => {
        if (HB.i18n && HB.i18n.applyLanguage) HB.i18n.applyLanguage('en');
        HB.bus.emit('state:changed');
      });
    }

    const btnExportMenu = $('btn-export-menu');
    if (btnExportMenu) {
      btnExportMenu.addEventListener('click', (e) => {
        e.stopPropagation();
        toggleExportDropdown();
      });
    }

    document.addEventListener('click', (e) => {
      const dd = $('export-dropdown');
      const btn = $('btn-export-menu');
      if (dd && !dd.classList.contains('hidden')) {
        if (!dd.contains(e.target) && (!btn || !btn.contains(e.target))) {
          closeExportDropdown();
        }
      }
    });

    const btnExportPng = $('btn-export-png');
    if (btnExportPng) {
      btnExportPng.addEventListener('click', () => {
        closeExportDropdown();
        if (HB.exporter && typeof HB.exporter.exportCurrentPng === 'function') {
          HB.exporter.exportCurrentPng();
        }
      });
    }

    const btnExportPdf = $('btn-export-pdf');
    if (btnExportPdf) {
      btnExportPdf.addEventListener('click', () => {
        closeExportDropdown();
        if (HB.exporter && typeof HB.exporter.exportFullPdf === 'function') {
          HB.exporter.exportFullPdf();
        }
      });
    }

    const btnExportJson = $('btn-export-json');
    if (btnExportJson) {
      btnExportJson.addEventListener('click', () => {
        closeExportDropdown();
        if (HB.canvas && HB.canvas.persistActiveSlide) HB.canvas.persistActiveSlide();
        if (HB.storage && HB.storage.exportWorkspaceJson) HB.storage.exportWorkspaceJson();
      });
    }

    const btnImportJson = $('btn-import-json');
    const inputImportJson = $('input-import-json');
    if (btnImportJson && inputImportJson) {
      btnImportJson.addEventListener('click', () => {
        closeExportDropdown();
        inputImportJson.click();
      });
      inputImportJson.addEventListener('change', async () => {
        const file = inputImportJson.files && inputImportJson.files[0];
        inputImportJson.value = '';
        if (!file || !HB.storage || !HB.storage.importWorkspaceJson) return;
        try {
          if (HB.timeline && HB.timeline.stopReplayAndRestore) HB.timeline.stopReplayAndRestore();
          await HB.storage.importWorkspaceJson(file);
          if (HB.history && HB.history.clear) HB.history.clear();
          if (HB.i18n && HB.i18n.applyLanguage) HB.i18n.applyLanguage(HB.state.lang || 'ar');
          if (HB.ui && HB.ui.applyTheme) HB.ui.applyTheme(HB.state.theme || 'dark');
          updateStageVisibility();
          slidesMod.renderFilmstrip();
          if (HB.state.slides.length > 0 && HB.canvas && HB.canvas.loadSlide) {
            HB.canvas.loadSlide(HB.state.activeSlideIndex);
          }
          if (HB.state.viewMode === 'board') renderBoardMode();
          refreshIcons();
        } catch (err) {
          console.error('[HB.slides] JSON import error:', err);
          const lang = HB.state.lang === 'en' ? 'en' : 'ar';
          toast(t('toast_import_error', lang === 'ar' ? 'ملف العمل غير صالح' : 'Invalid workspace JSON file'), 'error');
        }
      });
    }

    const btnPrev = $('btn-prev-slide');
    if (btnPrev) btnPrev.addEventListener('click', () => slidesMod.selectSlide(HB.state.activeSlideIndex - 1));

    const btnNext = $('btn-next-slide');
    if (btnNext) btnNext.addEventListener('click', () => slidesMod.selectSlide(HB.state.activeSlideIndex + 1));

    const btnZoomIn = $('btn-zoom-in');
    if (btnZoomIn) {
      btnZoomIn.addEventListener('click', () => {
        if (HB.canvas && HB.canvas.setZoom) HB.canvas.setZoom((HB.state.zoom || 1) * 1.2);
      });
    }

    const btnZoomOut = $('btn-zoom-out');
    if (btnZoomOut) {
      btnZoomOut.addEventListener('click', () => {
        if (HB.canvas && HB.canvas.setZoom) HB.canvas.setZoom((HB.state.zoom || 1) / 1.2);
      });
    }

    const btnZoomFit = $('btn-zoom-fit');
    if (btnZoomFit) {
      btnZoomFit.addEventListener('click', () => {
        if (HB.canvas && HB.canvas.fitToScreen) HB.canvas.fitToScreen();
      });
    }

    const btnDemo = $('btn-load-demo');
    if (btnDemo) {
      btnDemo.addEventListener('click', async () => {
        if (!HB.i18n || typeof HB.i18n.getDemoSlides !== 'function') return;
        btnDemo.disabled = true;
        try {
          const demoSlides = await HB.i18n.getDemoSlides();
          if (Array.isArray(demoSlides) && demoSlides.length > 0) {
            HB.state.slides = demoSlides;
            HB.state.activeSlideIndex = 0;
            HB.state.viewMode = 'focus';
            updateStageVisibility();
            slidesMod.renderFilmstrip();
            if (HB.canvas && HB.canvas.loadSlide) HB.canvas.loadSlide(0);
            HB.bus.emit('slides:updated');
            HB.bus.emit('slide:changed');
            HB.bus.emit('state:changed');
            const lang = HB.state.lang === 'en' ? 'en' : 'ar';
            toast(t('toast_demo_loaded', lang === 'ar' ? 'تم تحميل العرض التجريبي' : 'Executive demo slides loaded'), 'success');
          }
        } catch (err) {
          console.error('[HB.slides] Demo load failed:', err);
        } finally {
          btnDemo.disabled = false;
        }
      });
    }

    // Zen mode controls
    const btnZen = $('btn-zen-mode');
    if (btnZen) btnZen.addEventListener('click', () => slidesMod.toggleZenMode());

    const zenExit = $('zen-btn-exit');
    if (zenExit) zenExit.addEventListener('click', () => slidesMod.toggleZenMode(false));

    const zenPrev = $('zen-btn-prev');
    if (zenPrev) zenPrev.addEventListener('click', () => slidesMod.selectSlide(HB.state.activeSlideIndex - 1));

    const zenNext = $('zen-btn-next');
    if (zenNext) zenNext.addEventListener('click', () => slidesMod.selectSlide(HB.state.activeSlideIndex + 1));

    const zenUndo = $('zen-btn-undo');
    if (zenUndo) {
      zenUndo.addEventListener('click', () => {
        if (HB.history && typeof HB.history.undo === 'function') {
          HB.history.undo();
        }
      });
    }

    const zenRedo = $('zen-btn-redo');
    if (zenRedo) {
      zenRedo.addEventListener('click', () => {
        if (HB.history && typeof HB.history.redo === 'function') {
          HB.history.redo();
        }
      });
    }

    const zenLaser = $('zen-btn-laser');
    if (zenLaser) {
      zenLaser.addEventListener('click', () => {
        if (!HB.canvas || !HB.canvas.setTool) return;
        HB.canvas.setTool(HB.state.activeTool === 'laser' ? 'select' : 'laser');
      });
    }

    const zenSpotlight = $('zen-btn-spotlight');
    if (zenSpotlight) {
      zenSpotlight.addEventListener('click', () => {
        if (!HB.canvas || !HB.canvas.setTool) return;
        const isSpot = HB.state.activeTool === 'spotlight' || Boolean(HB.state.spotlight && HB.state.spotlight.active);
        HB.canvas.setTool(isSpot ? 'select' : 'spotlight');
      });
    }

    const zenTools = $('zen-btn-tools');
    if (zenTools) {
      zenTools.addEventListener('click', () => {
        slidesMod.toggleZenTools();
      });
    }

    const zenFullscreen = $('zen-btn-fullscreen');
    if (zenFullscreen) {
      zenFullscreen.addEventListener('click', () => {
        toggleFullscreen();
      });
    }

    const zenHideHud = $('zen-btn-hide-hud');
    if (zenHideHud) {
      zenHideHud.addEventListener('click', () => {
        slidesMod.toggleZenHud(true);
      });
    }

    const zenHudRestore = $('zen-hud-restore');
    if (zenHudRestore) {
      zenHudRestore.addEventListener('click', () => {
        slidesMod.toggleZenHud(false);
      });
    }

    const onFullscreenChange = () => {
      syncFullscreenButton();
      if (HB.state.zenMode) {
        setTimeout(() => {
          requestAnimationFrame(() => {
            if (HB.canvas && typeof HB.canvas.fitToScreen === 'function') {
              HB.canvas.fitToScreen();
            }
          });
        }, 180);
      }
    };
    document.addEventListener('fullscreenchange', onFullscreenChange);
    document.addEventListener('webkitfullscreenchange', onFullscreenChange);

    // Snapshots modal
    const btnOpenSnaps = $('btn-open-snapshots');
    const modalSnaps = $('modal-snapshots');
    const openSnapshotsModal = () => {
      if (!modalSnaps) return;
      _renamingSnapshotId = null;
      openModal(modalSnaps);
      renderSnapshotsList();
    };
    if (btnOpenSnaps && modalSnaps) {
      btnOpenSnaps.addEventListener('click', openSnapshotsModal);
    }

    // Settings & Display Scale modal
    const btnOpenSettings = $('btn-open-settings');
    const btnCloseSettings = $('btn-settings-close');
    const modalSettings = $('modal-settings');

    if (btnOpenSettings && modalSettings) {
      btnOpenSettings.addEventListener('click', () => {
        syncSettingsModalState();
        openModal(modalSettings);
        refreshIcons();
      });
    }

    if (btnCloseSettings && modalSettings) {
      btnCloseSettings.addEventListener('click', () => closeModal(modalSettings));
    }

    if (modalSettings) {
      modalSettings.addEventListener('click', (e) => {
        if (e.target === modalSettings) closeModal(modalSettings);
      });
    }

    document.querySelectorAll('.ui-scale-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const val = parseFloat(btn.dataset.scale || '1');
        applyUiScale(val, true);
      });
    });

    const settingsThemeDark = $('settings-theme-dark');
    const settingsThemeLight = $('settings-theme-light');
    if (settingsThemeDark) {
      settingsThemeDark.addEventListener('click', () => {
        if (HB.ui && HB.ui.applyTheme) HB.ui.applyTheme('dark');
        HB.bus.emit('state:changed');
        syncSettingsModalState();
      });
    }
    if (settingsThemeLight) {
      settingsThemeLight.addEventListener('click', () => {
        if (HB.ui && HB.ui.applyTheme) HB.ui.applyTheme('light');
        HB.bus.emit('state:changed');
        syncSettingsModalState();
      });
    }

    const settingsLangAr = $('settings-lang-ar');
    const settingsLangEn = $('settings-lang-en');
    if (settingsLangAr) {
      settingsLangAr.addEventListener('click', () => {
        if (HB.i18n && HB.i18n.applyLanguage) HB.i18n.applyLanguage('ar');
        HB.bus.emit('state:changed');
        syncSettingsModalState();
      });
    }
    if (settingsLangEn) {
      settingsLangEn.addEventListener('click', () => {
        if (HB.i18n && HB.i18n.applyLanguage) HB.i18n.applyLanguage('en');
        HB.bus.emit('state:changed');
        syncSettingsModalState();
      });
    }

    const settingsBtnLightbox = $('settings-btn-lightbox');
    if (settingsBtnLightbox) {
      settingsBtnLightbox.addEventListener('click', () => {
        closeModal(modalSettings);
        slidesMod.openLightbox();
      });
    }

    const settingsBtnSnapshots = $('settings-btn-snapshots');
    if (settingsBtnSnapshots) {
      settingsBtnSnapshots.addEventListener('click', () => {
        closeModal(modalSettings);
        openSnapshotsModal();
      });
    }

    const settingsBtnResetSlide = $('settings-btn-reset-slide');
    if (settingsBtnResetSlide) {
      settingsBtnResetSlide.addEventListener('click', () => {
        closeModal(modalSettings);
        promptResetSlide();
      });
    }

    const settingsBtnResetAll = $('settings-btn-reset-all');
    if (settingsBtnResetAll) {
      settingsBtnResetAll.addEventListener('click', () => {
        closeModal(modalSettings);
        promptResetAll();
      });
    }

    const settingsBtnInstall = $('settings-btn-install');
    if (settingsBtnInstall) {
      settingsBtnInstall.addEventListener('click', () => {
        closeModal(modalSettings);
        if (HB.pwa && typeof HB.pwa.triggerNativeInstall === 'function') {
          HB.pwa.triggerNativeInstall();
        } else if (HB.pwa && typeof HB.pwa.openInstallModal === 'function') {
          HB.pwa.openInstallModal();
        }
      });
    }

    const btnCloseSnaps = $('btn-snapshots-close');
    if (btnCloseSnaps && modalSnaps) {
      btnCloseSnaps.addEventListener('click', () => closeModal(modalSnaps));
    }

    if (modalSnaps) {
      modalSnaps.addEventListener('click', (e) => {
        if (e.target === modalSnaps) closeModal(modalSnaps);
      });
    }

    const btnSaveSnap = $('btn-save-snapshot');
    const inputSnapName = $('input-snapshot-name');
    if (btnSaveSnap) {
      const doSaveSnapshot = async () => {
        if (!HB.storage || typeof HB.storage.saveSnapshot !== 'function') return;
        const lang = HB.state.lang === 'en' ? 'en' : 'ar';
        if (HB.canvas && HB.canvas.persistActiveSlide) HB.canvas.persistActiveSlide();
        let name = inputSnapName ? inputSnapName.value.trim() : '';
        if (!name) {
          const now = new Date();
          const timeTag = pad2(now.getHours()) + ':' + pad2(now.getMinutes());
          name = (lang === 'ar' ? 'نسخة ' : 'Snapshot ') + timeTag;
        }
        await HB.storage.saveSnapshot(name);
        if (inputSnapName) inputSnapName.value = '';
        await renderSnapshotsList();
        toast(t('toast_snapshot_saved', lang === 'ar' ? 'تم حفظ النسخة' : 'Snapshot saved'), 'success');
      };

      btnSaveSnap.addEventListener('click', doSaveSnapshot);
      if (inputSnapName) {
        inputSnapName.addEventListener('keydown', (e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            doSaveSnapshot();
          }
        });
      }
    }
  }

  function closeOpenStudioPopovers() {
    const popovers = Array.from(document.querySelectorAll('.studio-popover'));
    const anyOpen = popovers.some((el) => {
      if (el.classList.contains('hidden')) return false;
      return (
        el.classList.contains('visible') ||
        el.classList.contains('open') ||
        el.getAttribute('aria-hidden') === 'false'
      );
    });
    if (!anyOpen) return false;
    if (HB.timeline && typeof HB.timeline.closeSpeedPopover === 'function') {
      HB.timeline.closeSpeedPopover();
    }
    if (HB._studio && HB._studio.tools && typeof HB._studio.tools.closeAllPopovers === 'function') {
      HB._studio.tools.closeAllPopovers();
    } else {
      popovers.forEach((el) => {
        el.classList.remove('visible', 'open');
        el.classList.add('hidden');
        el.setAttribute('aria-hidden', 'true');
      });
    }
    return true;
  }

  function wireKeyboardShortcuts() {
    document.addEventListener('keydown', (e) => {
      const target = e.target;
      if (target) {
        const tag = target.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable) {
          if (e.key === 'Escape') {
            target.blur();
            if (target.closest && target.closest('.studio-popover')) {
              closeOpenStudioPopovers();
            }
          }
          return;
        }
      }

      const fabricCanvas = HB.canvas && HB.canvas.getFabricCanvas ? HB.canvas.getFabricCanvas() : null;
      const activeObj = fabricCanvas ? fabricCanvas.getActiveObject() : null;
      if (activeObj && activeObj.isEditing) {
        return;
      }

      const mod = e.ctrlKey || e.metaKey;

      if (mod && (e.key.toLowerCase() === 'd' || e.code === 'KeyD')) {
        e.preventDefault();
        if (HB.canvas && typeof HB.canvas.duplicateSelected === 'function') {
          HB.canvas.duplicateSelected();
        }
        return;
      }

      if (mod && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) {
          if (HB.history && HB.history.redo) HB.history.redo();
        } else {
          if (HB.history && HB.history.undo) HB.history.undo();
        }
        return;
      }

      if (mod && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        if (HB.history && HB.history.redo) HB.history.redo();
        return;
      }

      if (e.key === 'Tab') {
        e.preventDefault();
        slidesMod.toggleZenMode();
        return;
      }

      if (e.key === 'Escape') {
        if (closeOpenStudioPopovers()) {
          return;
        }
        const dd = $('export-dropdown');
        if (dd && !dd.classList.contains('hidden')) {
          closeExportDropdown();
          return;
        }
        const modalConfirm = $('modal-confirm');
        if (isModalOpen(modalConfirm)) {
          const cancelBtn = $('btn-confirm-cancel');
          if (cancelBtn) cancelBtn.click();
          return;
        }
        const modalProjects = $('modal-projects');
        if (isModalOpen(modalProjects)) {
          if (HB.projects && typeof HB.projects.closeModal === 'function') {
            HB.projects.closeModal();
          } else {
            closeModal(modalProjects);
          }
          return;
        }
        const modalSettings = $('modal-settings');
        if (isModalOpen(modalSettings)) {
          closeModal(modalSettings);
          return;
        }
        const modalSnaps = $('modal-snapshots');
        if (isModalOpen(modalSnaps)) {
          closeModal(modalSnaps);
          return;
        }
        const modalLightbox = $('modal-lightbox');
        if (isModalOpen(modalLightbox)) {
          slidesMod.closeLightbox();
          return;
        }
        if (HB.state.zenMode) {
          slidesMod.toggleZenMode(false);
          return;
        }
        if (HB.canvas && HB.canvas.setTool) {
          HB.canvas.setTool('select');
        }
        return;
      }

      if (mod || e.altKey) return;

      if (e.shiftKey && e.code === 'Space') {
        e.preventDefault();
        if (HB.timeline && HB.timeline.togglePlay) HB.timeline.togglePlay();
        return;
      }

      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        if (activeObj) return;
        const isRtl = document.documentElement.dir === 'rtl';
        const goNext = isRtl ? e.key === 'ArrowLeft' : e.key === 'ArrowRight';
        const delta = goNext ? 1 : -1;
        const nextIdx = HB.state.activeSlideIndex + delta;
        if (nextIdx >= 0 && nextIdx < (HB.state.slides || []).length) {
          e.preventDefault();
          slidesMod.selectSlide(nextIdx);
        }
        return;
      }

      if (e.key === '+' || e.key === '=') {
        e.preventDefault();
        if (HB.canvas && HB.canvas.setZoom) HB.canvas.setZoom((HB.state.zoom || 1) * 1.2);
        return;
      }

      if (e.key === '-' || e.key === '_') {
        e.preventDefault();
        if (HB.canvas && HB.canvas.setZoom) HB.canvas.setZoom((HB.state.zoom || 1) / 1.2);
        return;
      }

      if (e.key === '0') {
        e.preventDefault();
        if (HB.canvas && HB.canvas.fitToScreen) HB.canvas.fitToScreen();
        return;
      }

      const lower = (e.key || '').toLowerCase();
      if (HB.state.zenMode && !e.shiftKey) {
        if (lower === 'u' || e.code === 'KeyU') {
          e.preventDefault();
          slidesMod.toggleZenHud();
          return;
        }
        if (lower === 'f' || e.code === 'KeyF') {
          e.preventDefault();
          toggleFullscreen();
          return;
        }
      }

      const toolName = TOOL_HOTKEYS[lower] || CODE_HOTKEYS[e.code];
      if (toolName && HB.canvas && HB.canvas.setTool) {
        e.preventDefault();
        HB.canvas.setTool(toolName);
      }
    });
  }

  function normalizeUiScale(scaleVal) {
    const num = Number(scaleVal);
    if (!Number.isFinite(num)) return 1;
    let best = VALID_UI_SCALES[0];
    let bestDist = Math.abs(num - best);
    for (let i = 1; i < VALID_UI_SCALES.length; i++) {
      const dist = Math.abs(num - VALID_UI_SCALES[i]);
      if (dist < bestDist) {
        best = VALID_UI_SCALES[i];
        bestDist = dist;
      }
    }
    return best;
  }

  function syncSettingsModalState() {
    const curScale = normalizeUiScale(HB.state.uiScale || 1);
    document.querySelectorAll('.ui-scale-btn').forEach((btn) => {
      const val = parseFloat(btn.dataset.scale || '1');
      const isActive = Math.abs(val - curScale) < 0.01;
      btn.classList.toggle('active', isActive);
      btn.setAttribute('aria-pressed', isActive ? 'true' : 'false');
    });

    const isLight = HB.state.theme === 'light';
    const darkBtn = $('settings-theme-dark');
    const lightBtn = $('settings-theme-light');
    if (darkBtn) {
      darkBtn.classList.toggle('active', !isLight);
      darkBtn.setAttribute('aria-pressed', !isLight ? 'true' : 'false');
    }
    if (lightBtn) {
      lightBtn.classList.toggle('active', isLight);
      lightBtn.setAttribute('aria-pressed', isLight ? 'true' : 'false');
    }

    const isEn = HB.state.lang === 'en';
    const arBtn = $('settings-lang-ar');
    const enBtn = $('settings-lang-en');
    if (arBtn) {
      arBtn.classList.toggle('active', !isEn);
      arBtn.setAttribute('aria-pressed', !isEn ? 'true' : 'false');
    }
    if (enBtn) {
      enBtn.classList.toggle('active', isEn);
      enBtn.setAttribute('aria-pressed', isEn ? 'true' : 'false');
    }

    const headerInstall = $('btn-install-app');
    const settingsInstall = $('settings-btn-install');
    if (settingsInstall && headerInstall) {
      settingsInstall.classList.toggle('hidden', headerInstall.classList.contains('hidden'));
    }
  }

  function applyUiScale(scaleVal, persist = true) {
    const nextScale = normalizeUiScale(scaleVal);
    HB.state.uiScale = nextScale;
    document.documentElement.style.setProperty('--ui-scale', String(nextScale));

    document.querySelectorAll('.ui-scale-btn').forEach((btn) => {
      const val = parseFloat(btn.dataset.scale || '1');
      const isActive = Math.abs(val - nextScale) < 0.01;
      btn.classList.toggle('active', isActive);
      btn.setAttribute('aria-pressed', isActive ? 'true' : 'false');
    });

    if (persist) {
      try {
        localStorage.setItem(UI_SCALE_STORAGE_KEY, String(nextScale));
      } catch (err) {
        console.warn('[HB.slides] Unable to persist uiScale:', err);
      }
    }

    if (_uiScaleFitTimer) clearTimeout(_uiScaleFitTimer);
    _uiScaleFitTimer = setTimeout(() => {
      _uiScaleFitTimer = null;
      if (HB.canvas && typeof HB.canvas.fitToScreen === 'function') {
        HB.canvas.fitToScreen();
      }
    }, 60);
  }

  function initUiScale() {
    let savedRaw = null;
    try {
      savedRaw = localStorage.getItem(UI_SCALE_STORAGE_KEY);
    } catch (err) {
      savedRaw = null;
    }

    if (savedRaw !== null && savedRaw !== '') {
      const parsed = parseFloat(savedRaw);
      if (Number.isFinite(parsed)) {
        applyUiScale(parsed, false);
        return;
      }
    }

    const isCompactTouch = Boolean(
      window.matchMedia &&
      window.matchMedia('(pointer: coarse)').matches &&
      (window.innerWidth <= 960 || window.innerHeight <= 600)
    );
    applyUiScale(isCompactTouch ? 0.85 : 1, false);
  }

  const slidesMod = {
    init() {
      if (_initialized) return;
      _initialized = true;

      if (isTabletOverlayBreakpoint()) {
        HB.state.filmstripOpen = false;
        HB.state.inspectorOpen = false;
      }

      initUiScale();
      wireFileIngestion();
      wireHeaderAndStageControls();
      wireKeyboardShortcuts();
      updatePanelStates();
      syncSettingsModalState();

      window.addEventListener('resize', () => {
        if (isTabletOverlayBreakpoint() && HB.state.filmstripOpen && HB.state.inspectorOpen) {
          HB.state.inspectorOpen = false;
        }
        updatePanelStates();
      });

      HB.bus.on('steps:updated', () => {
        updateFilmstripStepBadges();
        if (HB.state.viewMode === 'board') {
          renderBoardMode();
        }
      });

      HB.bus.on('slides:updated', () => {
        updateStageVisibility();
        slidesMod.renderFilmstrip();
        if (isModalOpen($('modal-lightbox'))) renderLightboxGrid();
        if (HB.state.viewMode === 'board') renderBoardMode();
      });

      HB.bus.on('slide:changed', () => {
        updateSlideCounters();
        slidesMod.renderFilmstrip();
      });

      HB.bus.on('tool:changed', () => {
        syncZenToolButtons();
      });

      HB.bus.on('theme:changed', () => {
        syncSettingsModalState();
      });

      HB.bus.on('lang:changed', () => {
        syncSettingsModalState();
        slidesMod.renderFilmstrip();
        if (isModalOpen($('modal-lightbox'))) renderLightboxGrid();
        if (isModalOpen($('modal-snapshots'))) renderSnapshotsList();
        if (HB.state.viewMode === 'board') renderBoardMode();
      });
    },

    applyUiScale,
    updateStageVisibility,
    updateSlideCounters,
    renderBoardMode,

    async addImageFiles(fileList) {
      const files = Array.from(fileList || []).filter((f) => {
        if (!f) return false;
        if (HB.pdfImport && typeof HB.pdfImport.isPdfFile === 'function' && HB.pdfImport.isPdfFile(f)) {
          return true;
        }
        if (f.type && f.type.startsWith('image/')) return true;
        return /\.(png|jpe?g|webp|gif|svg|bmp|avif)$/i.test(f.name || '');
      });

      const lang = HB.state.lang === 'en' ? 'en' : 'ar';
      if (files.length === 0) {
        toast(t('toast_no_valid_images', lang === 'ar' ? 'يرجى اختيار ملفات صور صالحة' : 'Please select valid image files'), 'warning');
        return [];
      }

      const wasEmpty = (HB.state.slides || []).length === 0;
      const startNum = (HB.state.slides || []).length + 1;
      const added = [];
      let imageCount = 0;
      let pdfPageCount = 0;
      let pdfFailed = false;
      let imageFailed = false;

      for (let i = 0; i < files.length; i++) {
        const file = files[i];
        const isPdf = Boolean(HB.pdfImport && typeof HB.pdfImport.isPdfFile === 'function' && HB.pdfImport.isPdfFile(file));

        if (isPdf) {
          try {
            showImportOverlay(
              t('pdf_importing_progress', lang === 'ar' ? 'جاري استيراد صفحة PDF 1 من 1...' : 'Importing PDF page 1 of 1...', {
                current: 1,
                total: 1
              }),
              4
            );
            const pdfSlides = await HB.pdfImport.renderPdfToSlides(file, (cur, total) => {
              const safeTotal = Math.max(1, total || 1);
              const pct = Math.round((cur / safeTotal) * 100);
              showImportOverlay(
                t(
                  'pdf_importing_progress',
                  lang === 'ar'
                    ? `جاري استيراد صفحة PDF ${cur} من ${safeTotal}...`
                    : `Importing PDF page ${cur} of ${safeTotal}...`,
                  { current: cur, total: safeTotal }
                ),
                pct
              );
            });
            if (Array.isArray(pdfSlides) && pdfSlides.length > 0) {
              added.push(...pdfSlides);
              pdfPageCount += pdfSlides.length;
            }
          } catch (err) {
            console.error('[HB.slides] PDF import error:', err);
            pdfFailed = true;
            toast(t('toast_pdf_import_error', lang === 'ar' ? 'تعذر قراءة ملف PDF' : 'Failed to import PDF file'), 'error');
          } finally {
            hideImportOverlay();
          }
        } else {
          try {
            const slide = await readImageFile(file, startNum + added.length);
            added.push(slide);
            imageCount++;
          } catch (err) {
            console.error('[HB.slides] Image read error:', err);
            imageFailed = true;
          }
        }
      }

      if (added.length === 0) {
        if (!pdfFailed || imageFailed) {
          toast(t('toast_image_load_error', lang === 'ar' ? 'تعذر تحميل الصور المحددة' : 'Failed to load selected images'), 'error');
        }
        return [];
      }

      HB.state.slides = (HB.state.slides || []).concat(added);

      const firstFileName = files[0] && files[0].name ? files[0].name : '';
      if (firstFileName && HB.storage && typeof HB.storage.maybeAutoNameActiveProject === 'function') {
        HB.storage.maybeAutoNameActiveProject(firstFileName);
      }

      updateStageVisibility();

      if (wasEmpty) {
        HB.state.activeSlideIndex = 0;
        if (HB.canvas && typeof HB.canvas.loadSlide === 'function') {
          HB.canvas.loadSlide(0);
        }
      }

      slidesMod.renderFilmstrip();
      if (isModalOpen($('modal-lightbox'))) renderLightboxGrid();
      if (HB.state.viewMode === 'board') renderBoardMode();

      HB.bus.emit('slides:updated');
      if (wasEmpty) HB.bus.emit('slide:changed');
      HB.bus.emit('state:changed');

      if (pdfPageCount > 0) {
        toast(
          t('toast_pdf_imported', lang === 'ar' ? `تم استيراد ${pdfPageCount} صفحات من ملف PDF بنجاح` : `Imported ${pdfPageCount} page(s) from PDF`, {
            count: pdfPageCount
          }),
          'success'
        );
      }
      if (imageCount > 0) {
        toast(
          t('toast_images_added', lang === 'ar' ? `تمت إضافة ${imageCount} شريحة` : `Added ${imageCount} slide(s)`, { count: imageCount }),
          'success'
        );
      }
      return added;
    },

    selectSlide(index) {
      const slides = HB.state.slides || [];
      if (slides.length === 0) {
        updateStageVisibility();
        updateSlideCounters();
        return;
      }

      const clamped = Math.max(0, Math.min(index, slides.length - 1));
      if (HB.timeline && typeof HB.timeline.stopReplayAndRestore === 'function') {
        HB.timeline.stopReplayAndRestore();
      }
      if (HB.canvas && typeof HB.canvas.persistActiveSlide === 'function') {
        HB.canvas.persistActiveSlide();
      }

      HB.state.activeSlideIndex = clamped;
      if (HB.canvas && typeof HB.canvas.loadSlide === 'function') {
        HB.canvas.loadSlide(clamped);
      }

      slidesMod.renderFilmstrip();
      updateSlideCounters();
      HB.bus.emit('slide:changed');
      HB.bus.emit('state:changed');
    },

    reorderSlides(fromIdx, toIdx) {
      const slides = HB.state.slides || [];
      if (
        fromIdx === toIdx ||
        fromIdx < 0 ||
        toIdx < 0 ||
        fromIdx >= slides.length ||
        toIdx >= slides.length
      ) {
        return;
      }

      if (HB.timeline && typeof HB.timeline.stopReplayAndRestore === 'function') {
        HB.timeline.stopReplayAndRestore();
      }
      if (HB.canvas && typeof HB.canvas.persistActiveSlide === 'function') {
        HB.canvas.persistActiveSlide();
      }

      const [moved] = slides.splice(fromIdx, 1);
      slides.splice(toIdx, 0, moved);

      let active = HB.state.activeSlideIndex;
      if (active === fromIdx) {
        active = toIdx;
      } else if (fromIdx < active && toIdx >= active) {
        active--;
      } else if (fromIdx > active && toIdx <= active) {
        active++;
      }
      HB.state.activeSlideIndex = active;

      slidesMod.renderFilmstrip();
      updateSlideCounters();
      if (isModalOpen($('modal-lightbox'))) renderLightboxGrid();
      if (HB.state.viewMode === 'board') renderBoardMode();

      HB.bus.emit('slides:updated');
      HB.bus.emit('state:changed');
    },

    async deleteSlide(index) {
      const slides = HB.state.slides || [];
      if (index < 0 || index >= slides.length) return;

      const slide = slides[index];
      const lang = HB.state.lang === 'en' ? 'en' : 'ar';
      if (slide.steps && slide.steps.length > 0) {
        const ok = await confirmDialog({
          title: t('confirm_delete_slide_title', lang === 'ar' ? 'حذف الشريحة' : 'Delete Slide'),
          message: t(
            'confirm_delete_slide_msg',
            lang === 'ar'
              ? `تحتوي هذه الشريحة على ${slide.steps.length} خطوات تعليق. هل تريد حذفها؟`
              : `This slide has ${slide.steps.length} annotation step(s). Delete it?`,
            { count: slide.steps.length }
          ),
          confirmText: t('btn_delete', lang === 'ar' ? 'حذف' : 'Delete'),
          danger: true
        });
        if (!ok) return;
      }

      if (HB.timeline && typeof HB.timeline.stopReplayAndRestore === 'function') {
        HB.timeline.stopReplayAndRestore();
      }

      slides.splice(index, 1);

      if (slides.length === 0) {
        HB.state.activeSlideIndex = 0;
        const fc = HB.canvas && HB.canvas.getFabricCanvas ? HB.canvas.getFabricCanvas() : null;
        if (fc) {
          fc.clear();
          fc.renderAll();
        }
        updateStageVisibility();
        slidesMod.renderFilmstrip();
        updateSlideCounters();
        if (isModalOpen($('modal-lightbox'))) renderLightboxGrid();
        HB.bus.emit('slides:updated');
        HB.bus.emit('slide:changed');
        HB.bus.emit('state:changed');
        return;
      }

      if (index < HB.state.activeSlideIndex) {
        HB.state.activeSlideIndex--;
      } else if (index === HB.state.activeSlideIndex) {
        HB.state.activeSlideIndex = Math.min(index, slides.length - 1);
      }

      if (HB.canvas && typeof HB.canvas.loadSlide === 'function') {
        HB.canvas.loadSlide(HB.state.activeSlideIndex);
      }

      slidesMod.renderFilmstrip();
      updateSlideCounters();
      if (isModalOpen($('modal-lightbox'))) renderLightboxGrid();
      if (HB.state.viewMode === 'board') renderBoardMode();

      HB.bus.emit('slides:updated');
      HB.bus.emit('slide:changed');
      HB.bus.emit('state:changed');
    },

    renderFilmstrip() {
      const slides = HB.state.slides || [];
      const countEl = $('filmstrip-count');
      if (countEl) countEl.textContent = String(slides.length);

      const listEl = $('filmstrip-list');
      if (!listEl) return;

      const lang = HB.state.lang === 'en' ? 'en' : 'ar';
      listEl.innerHTML = '';

      slides.forEach((slide, idx) => {
        const item = document.createElement('div');
        item.className = 'filmstrip-item';
        if (idx === HB.state.activeSlideIndex) item.classList.add('active');
        item.dataset.index = String(idx);
        item.setAttribute('draggable', 'true');

        const thumbBox = document.createElement('div');
        thumbBox.className = 'filmstrip-thumb-box';

        const img = document.createElement('img');
        img.className = 'filmstrip-thumb';
        img.src = slide.imageDataUrl;
        img.alt = slide.name || `Slide ${idx + 1}`;
        img.loading = 'lazy';

        const num = document.createElement('span');
        num.className = 'filmstrip-number';
        num.textContent = pad2(idx + 1);

        const pill = document.createElement('span');
        pill.className = 'filmstrip-steps-pill';
        pill.textContent = String((slide.steps || []).length);

        thumbBox.append(img, num, pill);

        const footer = document.createElement('div');
        footer.className = 'filmstrip-item-footer';

        const title = document.createElement('span');
        title.className = 'filmstrip-title';
        title.textContent = slide.name || (lang === 'ar' ? `شريحة ${idx + 1}` : `Slide ${idx + 1}`);
        title.title = title.textContent;

        const actions = document.createElement('div');
        actions.className = 'filmstrip-actions';

        const btnUp = document.createElement('button');
        btnUp.type = 'button';
        btnUp.className = 'filmstrip-action-btn';
        btnUp.disabled = idx === 0;
        btnUp.title = t('slide_move_prev', lang === 'ar' ? 'تقديم' : 'Move Backward');
        btnUp.innerHTML = '<i data-lucide="chevron-up"></i>';
        btnUp.addEventListener('click', (e) => {
          e.stopPropagation();
          if (idx > 0) slidesMod.reorderSlides(idx, idx - 1);
        });

        const btnDown = document.createElement('button');
        btnDown.type = 'button';
        btnDown.className = 'filmstrip-action-btn';
        btnDown.disabled = idx === slides.length - 1;
        btnDown.title = t('slide_move_next', lang === 'ar' ? 'تأخير' : 'Move Forward');
        btnDown.innerHTML = '<i data-lucide="chevron-down"></i>';
        btnDown.addEventListener('click', (e) => {
          e.stopPropagation();
          if (idx < slides.length - 1) slidesMod.reorderSlides(idx, idx + 1);
        });

        const btnDel = document.createElement('button');
        btnDel.type = 'button';
        btnDel.className = 'filmstrip-action-btn filmstrip-delete-btn';
        btnDel.title = t('delete_slide', lang === 'ar' ? 'حذف الشريحة' : 'Delete Slide');
        btnDel.innerHTML = '<i data-lucide="trash-2"></i>';
        btnDel.addEventListener('click', (e) => {
          e.stopPropagation();
          slidesMod.deleteSlide(idx);
        });

        actions.append(btnUp, btnDown, btnDel);
        footer.append(title, actions);
        item.append(thumbBox, footer);

        item.addEventListener('click', () => {
          slidesMod.selectSlide(idx);
          if (isTabletOverlayBreakpoint() && HB.state.filmstripOpen) {
            HB.state.filmstripOpen = false;
            updatePanelStates();
            HB.bus.emit('view:changed');
          }
        });

        item.addEventListener('dragstart', (e) => {
          if (e.target && e.target.closest('button')) {
            e.preventDefault();
            return;
          }
          _filmstripDragIdx = idx;
          item.classList.add('dragging');
          if (e.dataTransfer) {
            e.dataTransfer.effectAllowed = 'move';
            e.dataTransfer.setData('text/hb-slide-index', String(idx));
          }
        });

        item.addEventListener('dragover', (e) => {
          if (_filmstripDragIdx === null) return;
          e.preventDefault();
          if (e.dataTransfer) e.dataTransfer.dropEffect = 'move';
          listEl.querySelectorAll('.filmstrip-item.drag-over').forEach((el) => {
            if (el !== item) el.classList.remove('drag-over');
          });
          if (_filmstripDragIdx !== idx) item.classList.add('drag-over');
        });

        item.addEventListener('dragleave', () => {
          item.classList.remove('drag-over');
        });

        item.addEventListener('drop', (e) => {
          if (_filmstripDragIdx === null) return;
          e.preventDefault();
          e.stopPropagation();
          item.classList.remove('drag-over');
          const fromIdx = _filmstripDragIdx;
          _filmstripDragIdx = null;
          if (fromIdx !== idx) {
            slidesMod.reorderSlides(fromIdx, idx);
          }
        });

        item.addEventListener('dragend', () => {
          _filmstripDragIdx = null;
          listEl.querySelectorAll('.filmstrip-item').forEach((el) => {
            el.classList.remove('dragging', 'drag-over');
          });
        });

        listEl.appendChild(item);
      });

      const activeItem = listEl.querySelector('.filmstrip-item.active');
      if (activeItem && typeof activeItem.scrollIntoView === 'function') {
        activeItem.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      }

      updateSlideCounters();
      refreshIcons();
    },

    openLightbox() {
      const modal = $('modal-lightbox');
      if (!modal) return;
      openModal(modal);
      renderLightboxGrid();
    },

    closeLightbox() {
      _lightboxRenderGen++;
      closeModal($('modal-lightbox'));
    },

    setViewMode(mode) {
      const targetMode = mode === 'board' ? 'board' : 'focus';
      if (HB.state.viewMode === 'focus' && targetMode === 'board') {
        if (HB.timeline && typeof HB.timeline.stopReplayAndRestore === 'function') {
          HB.timeline.stopReplayAndRestore();
        }
        if (HB.canvas && typeof HB.canvas.persistActiveSlide === 'function') {
          HB.canvas.persistActiveSlide();
        }
      }

      HB.state.viewMode = targetMode;
      updateStageVisibility();

      if (targetMode === 'board') {
        renderBoardMode();
      } else {
        _boardRenderGen++;
        requestAnimationFrame(() => {
          if (HB.canvas && typeof HB.canvas.fitToScreen === 'function') {
            HB.canvas.fitToScreen();
          }
        });
      }

      HB.bus.emit('view:changed');
      HB.bus.emit('state:changed');
    },

    toggleZenTools(force) {
      const canHide = Boolean(HB.state.zenMode);
      const hidden = canHide
        ? (typeof force === 'boolean' ? force : !document.body.classList.contains('zen-tools-hidden'))
        : false;
      document.body.classList.toggle('zen-tools-hidden', hidden);
      if (hidden) {
        closeOpenStudioPopovers();
      }
      syncZenToolButtons();
      setTimeout(() => {
        requestAnimationFrame(() => {
          if (HB.canvas && typeof HB.canvas.fitToScreen === 'function') {
            HB.canvas.fitToScreen();
          }
        });
      }, 160);
    },

    toggleZenHud(force) {
      const canHide = Boolean(HB.state.zenMode);
      const next = canHide
        ? (typeof force === 'boolean' ? force : !document.body.classList.contains('zen-hud-hidden'))
        : false;
      document.body.classList.toggle('zen-hud-hidden', next);
      const hideBtn = $('zen-btn-hide-hud');
      if (hideBtn) {
        hideBtn.classList.toggle('active', next);
        hideBtn.setAttribute('aria-pressed', next ? 'true' : 'false');
      }
      if (next && HB.timeline && typeof HB.timeline.closeSpeedPopover === 'function') {
        HB.timeline.closeSpeedPopover();
      }
      if (next) {
        closeOpenStudioPopovers();
      }
      setTimeout(() => {
        requestAnimationFrame(() => {
          if (HB.canvas && typeof HB.canvas.fitToScreen === 'function') {
            HB.canvas.fitToScreen();
          }
        });
      }, 180);
    },

    toggleZenMode(force) {
      const next = typeof force === 'boolean' ? force : !HB.state.zenMode;
      HB.state.zenMode = next;
      document.body.classList.toggle('zen-mode', next);
      if (HB.timeline && typeof HB.timeline.closeSpeedPopover === 'function') {
        HB.timeline.closeSpeedPopover();
      }
      closeOpenStudioPopovers();
      if (!next) {
        document.body.classList.remove('zen-hud-hidden');
        document.body.classList.remove('zen-tools-hidden');
        const hideBtn = $('zen-btn-hide-hud');
        if (hideBtn) {
          hideBtn.classList.remove('active');
          hideBtn.setAttribute('aria-pressed', 'false');
        }
        if (getFullscreenElement()) {
          toggleFullscreen(false);
        }
      }
      updateSlideCounters();
      syncZenToolButtons();
      syncFullscreenButton();
      if (HB.history && typeof HB.history.updateButtons === 'function') {
        HB.history.updateButtons();
      }
      if (HB.timeline && typeof HB.timeline.sync === 'function') {
        HB.timeline.sync();
      }
      setTimeout(() => {
        requestAnimationFrame(() => {
          if (HB.canvas && typeof HB.canvas.fitToScreen === 'function') {
            HB.canvas.fitToScreen();
          }
        });
      }, 180);
      HB.bus.emit('view:changed');
    }
  };

  HB.slides = slidesMod;
})(window.HB);
