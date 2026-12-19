/* ===== whiteboard.js ===== */
(function (HB) {
  'use strict';

  const BOARD_WIDTH = 1920;
  const BOARD_HEIGHT = 1080;
  const COLOR_PREF_KEY = 'hb.whiteboard.color.v1';
  const VALID_TEMPLATES = ['solid', 'white', 'ruled', 'grid', 'dots', 'dark'];
  const MAX_CACHE_ENTRIES = 40;

  const templateCache = new Map();
  let _initialized = false;
  let _preferredColor = '#FFFFFF';

  function $(id) {
    return document.getElementById(id);
  }

  function tr(key, arFallback, enFallback) {
    if (HB.i18n && typeof HB.i18n.t === 'function') {
      const val = HB.i18n.t(key);
      if (val && val !== key) return val;
    }
    return HB.state && HB.state.lang === 'en' ? enFallback : arFallback;
  }

  function normalizeTemplate(template) {
    if (!VALID_TEMPLATES.includes(template)) return 'solid';
    if (template === 'white') return 'solid';
    if (template === 'dark') return 'dots';
    return template;
  }

  function normalizeHex(color) {
    if (!color || typeof color !== 'string') return '#FFFFFF';
    const cleaned = color.trim().toUpperCase();
    if (/^#[0-9A-F]{3}$/.test(cleaned)) {
      return (
        '#' +
        cleaned[1] + cleaned[1] +
        cleaned[2] + cleaned[2] +
        cleaned[3] + cleaned[3]
      );
    }
    if (/^#[0-9A-F]{6}$/.test(cleaned)) {
      return cleaned;
    }
    return '#FFFFFF';
  }

  function getLuminance(hex) {
    const clean = normalizeHex(hex).slice(1);
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    return 0.299 * r + 0.587 * g + 0.114 * b;
  }

  function isDarkColor(hex) {
    return getLuminance(hex) < 140;
  }

  function loadPreferredColor() {
    try {
      const saved = localStorage.getItem(COLOR_PREF_KEY);
      if (saved && /^#[0-9A-Fa-f]{6}$/.test(saved.trim())) {
        _preferredColor = saved.trim().toUpperCase();
      }
    } catch (_err) {
      // Ignore storage access errors
    }
  }

  function savePreferredColor(hex) {
    _preferredColor = normalizeHex(hex);
    try {
      localStorage.setItem(COLOR_PREF_KEY, _preferredColor);
    } catch (_err) {
      // Ignore storage access errors
    }
  }

  function getTemplateLabel(template, colorHex) {
    const tpl = normalizeTemplate(template);
    const dark = isDarkColor(colorHex || _preferredColor);
    if (tpl === 'ruled') {
      return tr('whiteboard.templateRuled', 'صفحة مسطّرة للكتابة', 'Ruled Writing Paper');
    }
    if (tpl === 'grid') {
      return tr('whiteboard.templateGrid', 'شبكة مربعات هندسية', 'Architectural Grid');
    }
    if (tpl === 'dots') {
      return tr('whiteboard.templateDots', 'سبورة منقّطة', 'Dotted Board');
    }
    if (dark) {
      return tr('whiteboard.templateDark', 'سبورة داكنة', 'Dark Board');
    }
    return tr('whiteboard.templateWhite', 'سبورة بيضاء', 'Whiteboard');
  }

  function drawRuledLines(ctx, darkBg) {
    const topMarginY = 116;
    ctx.save();
    ctx.strokeStyle = darkBg ? 'rgba(255, 255, 255, 0.22)' : 'rgba(15, 23, 42, 0.20)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, topMarginY);
    ctx.lineTo(BOARD_WIDTH, topMarginY);
    ctx.stroke();

    ctx.strokeStyle = darkBg ? 'rgba(255, 255, 255, 0.13)' : 'rgba(15, 23, 42, 0.13)';
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    for (let y = topMarginY + 76; y <= BOARD_HEIGHT - 44; y += 76) {
      const alignedY = y + 0.5;
      ctx.moveTo(0, alignedY);
      ctx.lineTo(BOARD_WIDTH, alignedY);
    }
    ctx.stroke();
    ctx.restore();
  }

  function drawGridLines(ctx, darkBg) {
    ctx.save();
    ctx.strokeStyle = darkBg ? 'rgba(255, 255, 255, 0.08)' : 'rgba(15, 23, 42, 0.08)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = 48; x < BOARD_WIDTH; x += 48) {
      if (x % 240 === 0) continue;
      const alignedX = x + 0.5;
      ctx.moveTo(alignedX, 0);
      ctx.lineTo(alignedX, BOARD_HEIGHT);
    }
    for (let y = 48; y < BOARD_HEIGHT; y += 48) {
      if (y % 240 === 0) continue;
      const alignedY = y + 0.5;
      ctx.moveTo(0, alignedY);
      ctx.lineTo(BOARD_WIDTH, alignedY);
    }
    ctx.stroke();

    ctx.strokeStyle = darkBg ? 'rgba(255, 255, 255, 0.17)' : 'rgba(15, 23, 42, 0.16)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    for (let x = 240; x < BOARD_WIDTH; x += 240) {
      const alignedX = x + 0.5;
      ctx.moveTo(alignedX, 0);
      ctx.lineTo(alignedX, BOARD_HEIGHT);
    }
    for (let y = 240; y < BOARD_HEIGHT; y += 240) {
      const alignedY = y + 0.5;
      ctx.moveTo(0, alignedY);
      ctx.lineTo(BOARD_WIDTH, alignedY);
    }
    ctx.stroke();
    ctx.restore();
  }

  function drawDotGrid(ctx, darkBg) {
    ctx.save();
    ctx.fillStyle = darkBg ? 'rgba(255, 255, 255, 0.14)' : 'rgba(15, 23, 42, 0.16)';
    const step = 40;
    const radius = 1.6;
    for (let y = 20; y < BOARD_HEIGHT; y += step) {
      for (let x = 20; x < BOARD_WIDTH; x += step) {
        ctx.beginPath();
        ctx.arc(x, y, radius, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  function createBoardDataUrl(template, bgColor) {
    const rawTpl = template || 'solid';
    let resolvedColor;
    if (bgColor) {
      resolvedColor = normalizeHex(bgColor);
    } else if (rawTpl === 'dark') {
      resolvedColor = '#11151E';
    } else if (rawTpl === 'white') {
      resolvedColor = '#FFFFFF';
    } else {
      resolvedColor = _preferredColor;
    }

    const tpl = normalizeTemplate(rawTpl);
    const cacheKey = tpl + ':' + resolvedColor;
    if (templateCache.has(cacheKey)) {
      return templateCache.get(cacheKey);
    }

    const canvas = document.createElement('canvas');
    canvas.width = BOARD_WIDTH;
    canvas.height = BOARD_HEIGHT;
    const ctx = canvas.getContext('2d');

    ctx.fillStyle = resolvedColor;
    ctx.fillRect(0, 0, BOARD_WIDTH, BOARD_HEIGHT);

    const darkBg = isDarkColor(resolvedColor);
    if (tpl === 'ruled') {
      drawRuledLines(ctx, darkBg);
    } else if (tpl === 'grid') {
      drawGridLines(ctx, darkBg);
    } else if (tpl === 'dots') {
      drawDotGrid(ctx, darkBg);
    }

    const dataUrl = canvas.toDataURL('image/png');
    if (templateCache.size >= MAX_CACHE_ENTRIES) {
      const oldestKey = templateCache.keys().next().value;
      templateCache.delete(oldestKey);
    }
    templateCache.set(cacheKey, dataUrl);
    return dataUrl;
  }

  function getActiveSlide() {
    const slides = HB.state && Array.isArray(HB.state.slides) ? HB.state.slides : [];
    const idx = HB.state && typeof HB.state.activeSlideIndex === 'number' ? HB.state.activeSlideIndex : -1;
    if (idx < 0 || idx >= slides.length) return null;
    return slides[idx] || null;
  }

  function getActiveColorHex() {
    const raw =
      (HB.state.toolOptions && HB.state.toolOptions.color) ||
      (HB.state.toolStyle && HB.state.toolStyle.color) ||
      '#D4AF37';
    return normalizeHex(raw);
  }

  function applyColor(hex) {
    if (HB.tools && typeof HB.tools.setColor === 'function') {
      HB.tools.setColor(hex);
      return;
    }
    if (HB.canvas && typeof HB.canvas.updateToolOption === 'function') {
      HB.canvas.updateToolOption('color', hex, { skipHistory: true });
      return;
    }
    if (HB._studio && HB._studio.tools && typeof HB._studio.tools.updateToolOption === 'function') {
      HB._studio.tools.updateToolOption('color', hex, { skipHistory: true });
      return;
    }
    if (HB.state.toolOptions) {
      HB.state.toolOptions.color = hex;
    }
    if (HB.state.toolStyle) {
      HB.state.toolStyle.color = hex;
    }
  }

  function applyTool(toolName) {
    if (HB.tools && typeof HB.tools.setTool === 'function') {
      HB.tools.setTool(toolName);
      return;
    }
    if (HB.canvas && typeof HB.canvas.setTool === 'function') {
      HB.canvas.setTool(toolName);
      return;
    }
    if (HB._studio && HB._studio.tools && typeof HB._studio.tools.setTool === 'function') {
      HB._studio.tools.setTool(toolName);
      return;
    }
    HB.state.activeTool = toolName;
  }

  function applySmartInkAndTool(boardHex, autoSelectPen) {
    const curInk = getActiveColorHex();
    const boardLum = getLuminance(boardHex);
    const inkLum = getLuminance(curInk);

    if (boardLum < 120 && inkLum < 95) {
      applyColor('#F8FAFC');
    } else if (boardLum >= 160 && inkLum > 205) {
      applyColor('#111827');
    }

    if (autoSelectPen && (HB.state.activeTool === 'select' || HB.state.activeTool === 'hand')) {
      applyTool('pen');
    }
  }

  function schedulePersist() {
    if (!HB.storage) return;
    if (typeof HB.storage.scheduleSave === 'function') {
      HB.storage.scheduleSave();
    } else if (typeof HB.storage.scheduleAutoSave === 'function') {
      HB.storage.scheduleAutoSave();
    }
  }

  function syncBoardColorUI() {
    const activeSlide = getActiveSlide();
    const isBoardActive = Boolean(activeSlide && activeSlide.isWhiteboard);
    const displayColor = normalizeHex(
      (isBoardActive && activeSlide.boardColor) ||
      (isBoardActive && activeSlide.boardTemplate === 'dark' ? '#11151E' : _preferredColor)
    );

    const headerDot = $('btn-whiteboard-color-dot');
    if (headerDot) {
      headerDot.style.backgroundColor = _preferredColor;
    }

    const stageSep = $('stage-board-bg-sep');
    const stageGroup = $('stage-board-bg-group');
    if (stageSep) stageSep.classList.toggle('hidden', !isBoardActive);
    if (stageGroup) stageGroup.classList.toggle('hidden', !isBoardActive);

    document.querySelectorAll('.wb-color-swatch[data-board-color]').forEach(function (btn) {
      const swColor = normalizeHex(btn.getAttribute('data-board-color'));
      const isMatch = swColor === (isBoardActive ? displayColor : _preferredColor);
      btn.classList.toggle('active', isMatch);
      btn.setAttribute('aria-pressed', isMatch ? 'true' : 'false');
    });

    document.querySelectorAll('.stage-bg-dot[data-board-color]').forEach(function (btn) {
      const swColor = normalizeHex(btn.getAttribute('data-board-color'));
      const isMatch = isBoardActive && swColor === displayColor;
      btn.classList.toggle('active', isMatch);
      btn.setAttribute('aria-pressed', isMatch ? 'true' : 'false');
    });

    const dropdownPicker = $('wb-custom-color-input');
    if (dropdownPicker) dropdownPicker.value = isBoardActive ? displayColor : _preferredColor;

    const stagePicker = $('stage-board-color-picker');
    if (stagePicker) stagePicker.value = displayColor;

    const dd = $('whiteboard-dropdown');
    if (dd) {
      dd.style.setProperty('--wb-preview-bg', _preferredColor);
      dd.style.setProperty(
        '--wb-preview-line',
        isDarkColor(_preferredColor) ? 'rgba(255, 255, 255, 0.34)' : 'rgba(15, 23, 42, 0.28)'
      );
    }
  }

  async function updateActiveBoardStyle(colorHex, templateOverride) {
    const slide = getActiveSlide();
    if (!slide || !slide.isWhiteboard) return false;

    const nextColor = normalizeHex(colorHex || slide.boardColor || _preferredColor);
    const nextTpl = normalizeTemplate(templateOverride || slide.boardTemplate || 'solid');

    if (HB.timeline && typeof HB.timeline.stopReplayAndRestore === 'function') {
      HB.timeline.stopReplayAndRestore();
    }
    if (HB.canvas && typeof HB.canvas.persistActiveSlide === 'function') {
      HB.canvas.persistActiveSlide();
    }
    if (HB.history) {
      if (typeof HB.history.pushSnapshot === 'function') {
        HB.history.pushSnapshot('Change Board Color');
      } else if (typeof HB.history.captureSnapshot === 'function') {
        HB.history.captureSnapshot('Change Board Color');
      }
    }

    savePreferredColor(nextColor);
    slide.boardColor = nextColor;
    slide.boardTemplate = nextTpl;
    slide.imageDataUrl = createBoardDataUrl(nextTpl, nextColor);

    if (HB.canvas && typeof HB.canvas.loadSlide === 'function') {
      await HB.canvas.loadSlide(HB.state.activeSlideIndex, { skipPersist: true });
    }
    if (HB.slides && typeof HB.slides.renderFilmstrip === 'function') {
      HB.slides.renderFilmstrip();
    }

    applySmartInkAndTool(nextColor, false);
    syncBoardColorUI();
    schedulePersist();

    if (HB.bus && typeof HB.bus.emit === 'function') {
      HB.bus.emit('slides:updated');
      HB.bus.emit('state:changed');
    }

    if (HB.ui && typeof HB.ui.toast === 'function') {
      HB.ui.toast(
        tr('whiteboard.colorChangedToast', 'تم تغيير لون السبورة مع الحفاظ على رسوماتك', 'Board color updated — annotations preserved'),
        'success'
      );
    }

    return true;
  }

  async function addBlankSlide(template, bgColor) {
    const rawTpl = template || 'solid';
    let resolvedColor;
    if (bgColor) {
      resolvedColor = normalizeHex(bgColor);
      savePreferredColor(resolvedColor);
    } else if (rawTpl === 'dark') {
      resolvedColor = '#11151E';
      savePreferredColor(resolvedColor);
    } else {
      resolvedColor = _preferredColor;
    }

    const tpl = normalizeTemplate(rawTpl);

    if (HB.timeline && typeof HB.timeline.stopReplayAndRestore === 'function') {
      HB.timeline.stopReplayAndRestore();
    }

    if (HB.canvas && typeof HB.canvas.persistActiveSlide === 'function') {
      HB.canvas.persistActiveSlide();
    }

    if (HB.history) {
      if (typeof HB.history.pushSnapshot === 'function') {
        HB.history.pushSnapshot('Add Whiteboard');
      } else if (typeof HB.history.captureSnapshot === 'function') {
        HB.history.captureSnapshot('Add Whiteboard');
      }
    }

    const slides = Array.isArray(HB.state.slides) ? HB.state.slides : (HB.state.slides = []);
    const nextNumber = slides.filter((s) => s && s.isWhiteboard).length + 1;
    const templateLabel = getTemplateLabel(tpl, resolvedColor);
    const dataUrl = createBoardDataUrl(tpl, resolvedColor);

    const newSlide = {
      id: 'slide_' + Date.now() + '_' + Math.random().toString(36).slice(2, 8),
      name: templateLabel + ' ' + nextNumber,
      imageDataUrl: dataUrl,
      width: BOARD_WIDTH,
      height: BOARD_HEIGHT,
      fabricJson: null,
      steps: [],
      pinCounter: 0,
      isWhiteboard: true,
      boardTemplate: tpl,
      boardColor: resolvedColor
    };

    let insertedIndex = 0;
    if (slides.length > 0 && HB.state.activeSlideIndex >= 0) {
      insertedIndex = Math.min(slides.length, HB.state.activeSlideIndex + 1);
      slides.splice(insertedIndex, 0, newSlide);
    } else {
      slides.push(newSlide);
      insertedIndex = 0;
    }

    HB.state.activeSlideIndex = insertedIndex;

    if (HB.storage && typeof HB.storage.maybeAutoNameActiveProject === 'function') {
      HB.storage.maybeAutoNameActiveProject(newSlide.name);
    }

    const switchedFromBoard = HB.state.viewMode === 'board';
    if (switchedFromBoard) {
      HB.state.viewMode = 'focus';
    }

    if (HB.slides) {
      if (typeof HB.slides.updateStageVisibility === 'function') {
        HB.slides.updateStageVisibility();
      }
      if (typeof HB.slides.renderFilmstrip === 'function') {
        HB.slides.renderFilmstrip();
      }
      if (typeof HB.slides.updateSlideCounters === 'function') {
        HB.slides.updateSlideCounters();
      }
    }

    if (HB.canvas && typeof HB.canvas.loadSlide === 'function') {
      await HB.canvas.loadSlide(insertedIndex);
    }

    if (switchedFromBoard) {
      requestAnimationFrame(function () {
        if (HB.canvas && typeof HB.canvas.fitToScreen === 'function') {
          HB.canvas.fitToScreen();
        }
      });
      if (HB.bus && typeof HB.bus.emit === 'function') {
        HB.bus.emit('view:changed');
      }
    }

    applySmartInkAndTool(resolvedColor, true);
    syncBoardColorUI();

    schedulePersist();
    if (HB.bus && typeof HB.bus.emit === 'function') {
      HB.bus.emit('slides:updated');
      HB.bus.emit('slide:changed', { index: insertedIndex });
      HB.bus.emit('state:changed');
    }

    if (HB.ui && typeof HB.ui.toast === 'function') {
      HB.ui.toast(
        tr('whiteboard.addedToast', 'تمت إضافة صفحة سبورة فارغة — جاهزة للكتابة', 'Blank board added — ready to draw'),
        'success'
      );
    }

    return newSlide;
  }

  async function setBoardColor(hex, opts) {
    const options = opts || {};
    const nextColor = normalizeHex(hex);
    savePreferredColor(nextColor);
    syncBoardColorUI();

    const activeSlide = getActiveSlide();
    if (activeSlide && activeSlide.isWhiteboard) {
      return updateActiveBoardStyle(nextColor, activeSlide.boardTemplate || 'solid');
    }

    if (options.createIfNotBoard) {
      return addBlankSlide('solid', nextColor);
    }
    return false;
  }

  function closeWhiteboardDropdown() {
    const dd = $('whiteboard-dropdown');
    if (dd) {
      dd.classList.add('hidden');
      dd.setAttribute('aria-hidden', 'true');
    }
    const btn = $('btn-whiteboard-menu');
    if (btn) {
      btn.setAttribute('aria-expanded', 'false');
    }
  }

  function closeExportDropdownIfOpen() {
    const exportDd = $('export-dropdown');
    if (exportDd && !exportDd.classList.contains('hidden')) {
      exportDd.classList.add('hidden');
    }
    const exportBtn = $('btn-export-menu');
    if (exportBtn) {
      exportBtn.setAttribute('aria-expanded', 'false');
    }
  }

  function toggleWhiteboardDropdown(force) {
    const dd = $('whiteboard-dropdown');
    if (!dd) return;
    const shouldOpen = typeof force === 'boolean' ? force : dd.classList.contains('hidden');
    if (shouldOpen) {
      closeExportDropdownIfOpen();
      syncBoardColorUI();
    }
    dd.classList.toggle('hidden', !shouldOpen);
    dd.setAttribute('aria-hidden', shouldOpen ? 'false' : 'true');
    const btn = $('btn-whiteboard-menu');
    if (btn) {
      btn.setAttribute('aria-expanded', shouldOpen ? 'true' : 'false');
    }
  }

  function wireQuickWhiteboardButton(id) {
    const el = $(id);
    if (!el) return;
    el.addEventListener('click', function () {
      closeWhiteboardDropdown();
      addBlankSlide('solid', _preferredColor);
    });
  }

  function init() {
    if (_initialized) return;
    _initialized = true;

    loadPreferredColor();

    wireQuickWhiteboardButton('btn-add-whiteboard');
    wireQuickWhiteboardButton('btn-open-whiteboard-empty');
    wireQuickWhiteboardButton('btn-add-whiteboard-strip');
    wireQuickWhiteboardButton('zen-btn-add-whiteboard');

    const menuBtn = $('btn-whiteboard-menu');
    if (menuBtn) {
      menuBtn.addEventListener('click', function (e) {
        e.stopPropagation();
        toggleWhiteboardDropdown();
      });
    }

    const dropdown = $('whiteboard-dropdown');
    if (dropdown) {
      dropdown.addEventListener('click', function (e) {
        const colorBtn = e.target && e.target.closest ? e.target.closest('.wb-color-swatch[data-board-color]') : null;
        if (colorBtn) {
          e.stopPropagation();
          const chosenHex = colorBtn.getAttribute('data-board-color');
          closeWhiteboardDropdown();
          setBoardColor(chosenHex, { createIfNotBoard: true });
          return;
        }

        const item = e.target && e.target.closest ? e.target.closest('.wb-template-item[data-board-template]') : null;
        if (!item) return;
        e.stopPropagation();
        const tpl = item.getAttribute('data-board-template') || 'solid';
        const forcedColor = item.getAttribute('data-board-color') || null;
        closeWhiteboardDropdown();
        addBlankSlide(tpl, forcedColor);
      });
    }

    const dropdownColorInput = $('wb-custom-color-input');
    if (dropdownColorInput) {
      dropdownColorInput.addEventListener('click', function (e) {
        e.stopPropagation();
      });
      dropdownColorInput.addEventListener('change', function (e) {
        e.stopPropagation();
        closeWhiteboardDropdown();
        setBoardColor(e.target.value, { createIfNotBoard: true });
      });
    }

    const stageGroup = $('stage-board-bg-group');
    if (stageGroup) {
      stageGroup.addEventListener('click', function (e) {
        const dot = e.target && e.target.closest ? e.target.closest('.stage-bg-dot[data-board-color]') : null;
        if (!dot) return;
        e.stopPropagation();
        const chosenHex = dot.getAttribute('data-board-color');
        setBoardColor(chosenHex, { createIfNotBoard: false });
      });
    }

    const stageColorInput = $('stage-board-color-picker');
    if (stageColorInput) {
      stageColorInput.addEventListener('change', function (e) {
        setBoardColor(e.target.value, { createIfNotBoard: false });
      });
    }

    if (HB.bus && typeof HB.bus.on === 'function') {
      HB.bus.on('slide:changed', syncBoardColorUI);
      HB.bus.on('slides:updated', syncBoardColorUI);
      HB.bus.on('project:changed', syncBoardColorUI);
      HB.bus.on('state:changed', syncBoardColorUI);
    }

    document.addEventListener('click', function (e) {
      const dd = $('whiteboard-dropdown');
      if (!dd || dd.classList.contains('hidden')) return;
      const btn = $('btn-whiteboard-menu');
      if (!dd.contains(e.target) && (!btn || !btn.contains(e.target))) {
        closeWhiteboardDropdown();
      }
    });

    document.addEventListener('keydown', function (e) {
      if (e.key !== 'Escape') return;
      const dd = $('whiteboard-dropdown');
      if (dd && !dd.classList.contains('hidden')) {
        closeWhiteboardDropdown();
      }
    });

    syncBoardColorUI();
  }

  HB.whiteboard = {
    init: init,
    addBlankSlide: addBlankSlide,
    setBoardColor: setBoardColor,
    updateActiveBoardStyle: updateActiveBoardStyle,
    createBoardDataUrl: createBoardDataUrl,
    syncBoardColorUI: syncBoardColorUI,
    getPreferredColor: function () { return _preferredColor; }
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function () {
      setTimeout(function () {
        if (!_initialized) init();
      }, 50);
    });
  } else {
    setTimeout(function () {
      if (!_initialized) init();
    }, 50);
  }
})(window.HB);
