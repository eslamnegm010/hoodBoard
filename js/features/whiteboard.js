/* ===== whiteboard.js ===== */
(function (HB) {
  'use strict';

  const BOARD_WIDTH = 1920;
  const BOARD_HEIGHT = 1080;
  const VALID_TEMPLATES = ['white', 'ruled', 'grid', 'dark'];
  const LIGHT_INK_HEXES = ['#FFFFFF', '#F8FAFC', '#FDE68A'];
  const DARK_INK_HEXES = ['#000000', '#111827', '#0E1015'];

  const templateCache = new Map();
  let _initialized = false;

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
    return VALID_TEMPLATES.includes(template) ? template : 'white';
  }

  function normalizeHex(color) {
    if (!color || typeof color !== 'string') return '';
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
    return cleaned;
  }

  function getTemplateLabel(template) {
    const tpl = normalizeTemplate(template);
    if (tpl === 'ruled') {
      return tr('whiteboard.templateRuled', 'صفحة مسطّرة', 'Ruled Paper');
    }
    if (tpl === 'grid') {
      return tr('whiteboard.templateGrid', 'شبكة هندسية', 'Grid Board');
    }
    if (tpl === 'dark') {
      return tr('whiteboard.templateDark', 'سبورة داكنة', 'Dark Board');
    }
    return tr('whiteboard.templateWhite', 'سبورة بيضاء', 'Whiteboard');
  }

  function drawRuledTemplate(ctx) {
    ctx.fillStyle = '#FFFDF8';
    ctx.fillRect(0, 0, BOARD_WIDTH, BOARD_HEIGHT);

    // Gentle top header margin line
    const topMarginY = 116;
    ctx.save();
    ctx.strokeStyle = '#CBD5E1';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, topMarginY);
    ctx.lineTo(BOARD_WIDTH, topMarginY);
    ctx.stroke();

    // Horizontal writing lines every 76px
    ctx.strokeStyle = '#CBD5E1';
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

  function drawGridTemplate(ctx) {
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, BOARD_WIDTH, BOARD_HEIGHT);

    ctx.save();

    // Minor architectural grid every 48px
    ctx.strokeStyle = '#E2E8F0';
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

    // Major architectural grid every 240px
    ctx.strokeStyle = '#CBD5E1';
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

  function drawDarkTemplate(ctx) {
    ctx.fillStyle = '#11151E';
    ctx.fillRect(0, 0, BOARD_WIDTH, BOARD_HEIGHT);

    ctx.save();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
    const step = 40;
    const radius = 1.5;
    for (let y = 20; y < BOARD_HEIGHT; y += step) {
      for (let x = 20; x < BOARD_WIDTH; x += step) {
        ctx.beginPath();
        ctx.arc(x, y, radius, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  function createBoardDataUrl(template) {
    const tpl = normalizeTemplate(template);
    if (templateCache.has(tpl)) {
      return templateCache.get(tpl);
    }

    const canvas = document.createElement('canvas');
    canvas.width = BOARD_WIDTH;
    canvas.height = BOARD_HEIGHT;
    const ctx = canvas.getContext('2d');

    if (tpl === 'ruled') {
      drawRuledTemplate(ctx);
    } else if (tpl === 'grid') {
      drawGridTemplate(ctx);
    } else if (tpl === 'dark') {
      drawDarkTemplate(ctx);
    } else {
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, BOARD_WIDTH, BOARD_HEIGHT);
    }

    const dataUrl = canvas.toDataURL('image/png');
    templateCache.set(tpl, dataUrl);
    return dataUrl;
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

  function applySmartInkAndTool(tpl) {
    const curHex = getActiveColorHex();
    if (tpl === 'dark') {
      if (DARK_INK_HEXES.includes(curHex)) {
        applyColor('#D4AF37');
      }
    } else if (LIGHT_INK_HEXES.includes(curHex)) {
      applyColor('#111827');
    }

    if (HB.state.activeTool === 'select' || HB.state.activeTool === 'hand') {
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

  async function addBlankSlide(template) {
    const tpl = normalizeTemplate(template);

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
    const templateLabel = getTemplateLabel(tpl);
    const dataUrl = createBoardDataUrl(tpl);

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
      boardTemplate: tpl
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

    applySmartInkAndTool(tpl);

    schedulePersist();
    if (HB.bus && typeof HB.bus.emit === 'function') {
      HB.bus.emit('slides:updated');
      HB.bus.emit('slide:changed', { index: insertedIndex });
      HB.bus.emit('state:changed');
    }

    if (HB.ui && typeof HB.ui.toast === 'function') {
      HB.ui.toast(
        tr('whiteboard.addedToast', 'تمت إضافة صفحة سبورة جديدة', 'Blank board page added'),
        'success'
      );
    }

    return newSlide;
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
      addBlankSlide('white');
    });
  }

  function init() {
    if (_initialized) return;
    _initialized = true;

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
        const item = e.target && e.target.closest ? e.target.closest('.wb-template-item[data-board-template]') : null;
        if (!item) return;
        e.stopPropagation();
        const tpl = item.getAttribute('data-board-template') || 'white';
        closeWhiteboardDropdown();
        addBlankSlide(tpl);
      });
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
  }

  HB.whiteboard = {
    init: init,
    addBlankSlide: addBlankSlide,
    createBoardDataUrl: createBoardDataUrl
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
