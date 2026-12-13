(function(HB) {
  'use strict';

  HB._studio = HB._studio || {};

  let isDrawingShape = false;
  let drawStart = null;
  let previewObj = null;

  let isErasing = false;
  let erasedInStroke = 0;

  let eventsBound = false;
  let dockWired = false;
  let subbarDismissed = false;

  const SHAPE_TOOLS = ['rect', 'ellipse', 'triangle', 'diamond', 'line', 'arrow', 'doubleArrow'];
  const CLOSED_SHAPE_TOOLS = ['rect', 'ellipse', 'triangle', 'diamond'];
  const BRUSH_TOOLS = ['pen', 'marker', 'highlighter', 'dashed'];

  const SHAPE_ICON_MAP = {
    rect: 'square',
    ellipse: 'circle',
    triangle: 'triangle',
    diamond: 'diamond',
    line: 'slash',
    arrow: 'arrow-up-right',
    doubleArrow: 'move-horizontal'
  };

  const STAMP_CONFIGS = {
    check: { symbol: '✓', color: '#10B981', labelKey: 'stamp_check', fallback: 'Approved' },
    cross: { symbol: '✕', color: '#EF4444', labelKey: 'stamp_cross', fallback: 'Rejected' },
    star:  { symbol: '★', color: '#D4AF37', labelKey: 'stamp_star',  fallback: 'Priority' },
    alert: { symbol: '!', color: '#F59E0B', labelKey: 'stamp_alert', fallback: 'Attention' }
  };

  const DEFAULT_PEN_PRESETS = [
    { tool: 'pen', color: '#D4AF37', strokeWidth: 4, opacity: 1, strokeStyle: 'solid' },
    { tool: 'marker', color: '#3B82F6', strokeWidth: 10, opacity: 0.92, strokeStyle: 'solid' },
    { tool: 'highlighter', color: '#F59E0B', strokeWidth: 16, opacity: 0.35, strokeStyle: 'solid' }
  ];

  // =========================================================================
  // Local Utilities & Studio Bridge Accessors
  // =========================================================================

  function clamp(val, min, max) {
    return Math.max(min, Math.min(max, val));
  }

  function t(key, fallback) {
    if (HB.i18n && typeof HB.i18n.t === 'function') {
      const res = HB.i18n.t(key);
      if (res && res !== key) return res;
    }
    return fallback;
  }

  function hexToRgba(color, alpha) {
    if (!color) return 'rgba(212, 175, 55, ' + alpha + ')';
    const str = String(color).trim();
    if (str.startsWith('rgba(') || str.startsWith('rgb(')) {
      const m = str.match(/[\d.]+/g);
      if (m && m.length >= 3) {
        return 'rgba(' + m[0] + ', ' + m[1] + ', ' + m[2] + ', ' + alpha + ')';
      }
    }
    let hex = str.replace('#', '');
    if (hex.length === 3) {
      hex = hex[0] + hex[0] + hex[1] + hex[1] + hex[2] + hex[2];
    }
    if (hex.length !== 6) return 'rgba(212, 175, 55, ' + alpha + ')';
    const r = parseInt(hex.slice(0, 2), 16);
    const g = parseInt(hex.slice(2, 4), 16);
    const b = parseInt(hex.slice(4, 6), 16);
    return 'rgba(' + r + ', ' + g + ', ' + b + ', ' + alpha + ')';
  }

  function extractRgbaAlpha(color) {
    if (!color) return 1;
    const str = String(color).trim();
    if (str.startsWith('rgba(')) {
      const m = str.match(/[\d.]+/g);
      if (m && m.length >= 4) {
        const a = parseFloat(m[3]);
        if (Number.isFinite(a)) return clamp(a, 0.15, 1);
      }
    }
    return 1;
  }

  function normalizeHexInput(str) {
    if (!str) return null;
    const cleaned = String(str).trim().replace(/^#/, '');
    if (/^[0-9a-fA-F]{6}$/.test(cleaned)) {
      return '#' + cleaned.toUpperCase();
    }
    if (/^[0-9a-fA-F]{3}$/.test(cleaned)) {
      return ('#' + cleaned[0] + cleaned[0] + cleaned[1] + cleaned[1] + cleaned[2] + cleaned[2]).toUpperCase();
    }
    return null;
  }

  function colorToHex(color) {
    if (!color || color === 'transparent') return (HB.state.toolOptions.color || '#D4AF37').toUpperCase();
    const str = String(color).trim();
    if (str.startsWith('#')) {
      if (str.length === 4) {
        return ('#' + str[1] + str[1] + str[2] + str[2] + str[3] + str[3]).toUpperCase();
      }
      return str.slice(0, 7).toUpperCase();
    }
    const m = str.match(/[\d.]+/g);
    if (m && m.length >= 3) {
      const toHex = (n) => clamp(Math.round(Number(n)), 0, 255).toString(16).padStart(2, '0');
      return ('#' + toHex(m[0]) + toHex(m[1]) + toHex(m[2])).toUpperCase();
    }
    return (HB.state.toolOptions.color || '#D4AF37').toUpperCase();
  }

  function isLightColor(color) {
    const hex = colorToHex(color).replace('#', '');
    const r = parseInt(hex.slice(0, 2), 16);
    const g = parseInt(hex.slice(2, 4), 16);
    const b = parseInt(hex.slice(4, 6), 16);
    const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
    return lum > 0.6;
  }

  function getContrastColor(color) {
    return isLightColor(color) ? '#0E1015' : '#FFFFFF';
  }

  function getBackdropColor(color) {
    return isLightColor(color)
      ? 'rgba(14, 16, 21, 0.86)'
      : 'rgba(248, 250, 252, 0.92)';
  }

  function isEditableTarget(el) {
    if (!el) return false;
    const tag = el.tagName;
    return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || el.isContentEditable;
  }

  function isArabicFont(fontFamily) {
    return /Cairo|Tajawal|IBM Plex Sans Arabic|Amiri/i.test(fontFamily || '');
  }

  function getStrokeDashArray(style, sw) {
    const width = clamp(Number(sw) || 4, 1, 84);
    if (style === 'dashed') return [width * 2.8, width * 1.8];
    if (style === 'dotted') return [width * 0.6, width * 2];
    return null;
  }

  function getFillMode(opts) {
    if (!opts) return 'none';
    if (opts.fillMode === 'solid' || opts.fillMode === 'translucent' || opts.fillMode === 'none') {
      return opts.fillMode;
    }
    return opts.fillEnabled ? 'translucent' : 'none';
  }

  function getShapeFillValue(fillMode, color) {
    if (fillMode === 'solid') return color;
    if (fillMode === 'translucent') return hexToRgba(color, 0.22);
    return 'transparent';
  }

  function getOpacityOption() {
    const raw = HB.state.toolOptions.opacity;
    return clamp(raw === undefined || raw === null ? 1 : Number(raw), 0.15, 1);
  }

  function getPenPresets() {
    const cur = HB.state.toolOptions.penPresets;
    if (!Array.isArray(cur) || cur.length < 3) {
      HB.state.toolOptions.penPresets = DEFAULT_PEN_PRESETS.map((p) => Object.assign({}, p));
    }
    return HB.state.toolOptions.penPresets;
  }

  function getCanvas() {
    return HB._studio.getCanvas ? HB._studio.getCanvas() : null;
  }

  function getActiveSlide() {
    return HB._studio.getActiveSlide ? HB._studio.getActiveSlide() : null;
  }

  function getActiveSlideBgImg() {
    return HB._studio.getActiveSlideBgImg ? HB._studio.getActiveSlideBgImg() : null;
  }

  function getLogicalSize() {
    return HB._studio.getLogicalSize ? HB._studio.getLogicalSize() : { baseW: 1280, baseH: 720 };
  }

  function isSpaceDown() {
    return !!(HB._studio.isSpaceDown && HB._studio.isSpaceDown());
  }

  function isPanning() {
    return !!(HB._studio.isPanning && HB._studio.isPanning());
  }

  function isMultiTouch() {
    return !!(HB._studio.isMultiTouch && HB._studio.isMultiTouch());
  }

  function isInternalSync() {
    return !!(HB._studio.isInternalSync && HB._studio.isInternalSync());
  }

  function setInternalSync(val) {
    if (HB._studio.setInternalSync) {
      HB._studio.setInternalSync(val);
    }
  }

  function persistActiveSlide() {
    if (HB._studio.persistActiveSlide) {
      HB._studio.persistActiveSlide();
    }
  }

  function captureHistory(label) {
    if (HB._studio.captureHistory) {
      HB._studio.captureHistory(label);
    }
  }

  function emitStepsChanged() {
    if (HB._studio.emitStepsChanged) {
      HB._studio.emitStepsChanged();
    } else {
      HB.bus.emit('steps:updated', { slideIndex: HB.state.activeSlideIndex });
    }
  }

  // =========================================================================
  // Object Tagging & Labels
  // =========================================================================

  function tagObject(obj, type, label, extra) {
    obj.set(Object.assign({
      hbId: 'step_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
      hbType: type,
      hbLabel: label || type,
      hbHidden: false,
      hbCreatedAt: Date.now()
    }, extra || {}));
    return obj;
  }

  function getDefaultLabel(type) {
    const map = {
      pen: t('tool_pen', 'Pen'),
      marker: t('tool_marker', 'Marker'),
      highlighter: t('tool_highlighter', 'Highlighter'),
      dashed: t('tool_dashed', 'Dashed'),
      rect: t('tool_rect', 'Rectangle'),
      ellipse: t('tool_ellipse', 'Ellipse'),
      triangle: t('tool_triangle', 'Triangle'),
      diamond: t('tool_diamond', 'Diamond'),
      line: t('tool_line', 'Line'),
      arrow: t('tool_arrow', 'Arrow'),
      doubleArrow: t('tool_doubleArrow', 'Double Arrow'),
      pin: t('tool_pin', 'Pin'),
      stamp: t('tool_stamp', 'Stamp'),
      redact: t('tool_redact', 'Redact'),
      text: t('tool_text', 'Text')
    };
    return map[type] || type;
  }

  // =========================================================================
  // Popover Management
  // =========================================================================

  function isPopoverOpen(el) {
    if (!el || el.classList.contains('hidden')) return false;
    return (
      el.classList.contains('visible') ||
      el.classList.contains('open') ||
      el.getAttribute('aria-hidden') === 'false'
    );
  }

  function setTriggerExpanded(btnId, expanded) {
    const btn = document.getElementById(btnId);
    if (btn) btn.setAttribute('aria-expanded', expanded ? 'true' : 'false');
  }

  function closeAllPopovers() {
    ['popover-shapes', 'popover-stamps', 'popover-colors'].forEach((id) => {
      const el = document.getElementById(id);
      if (!el) return;
      el.classList.remove('visible', 'open');
      el.classList.add('hidden');
      el.setAttribute('aria-hidden', 'true');
    });
    setTriggerExpanded('btn-shapes-popover', false);
    setTriggerExpanded('btn-stamps-popover', false);
    setTriggerExpanded('btn-open-color-popover', false);
  }

  function openPopover(popoverId, triggerId) {
    const el = document.getElementById(popoverId);
    if (!el) return;
    closeAllPopovers();
    el.classList.remove('hidden');
    el.classList.add('visible', 'open');
    el.setAttribute('aria-hidden', 'false');
    if (triggerId) setTriggerExpanded(triggerId, true);
    if (popoverId === 'popover-colors') {
      renderRecentColors();
      syncColorUI();
    }
  }

  function togglePopover(popoverId, triggerId) {
    const el = document.getElementById(popoverId);
    if (!el) return;
    if (isPopoverOpen(el)) {
      closeAllPopovers();
    } else {
      openPopover(popoverId, triggerId);
    }
  }

  function updateShapesPopoverButtonIcon(shape) {
    const btn = document.getElementById('btn-shapes-popover');
    if (!btn) return;
    const iconName = SHAPE_ICON_MAP[shape] || 'square';
    const existing = btn.querySelector('.dock-tool-icon, svg:not(.popover-caret):not(.dock-caret), i[data-lucide]:not(.popover-caret):not(.dock-caret)');
    if (existing) {
      const icon = document.createElement('i');
      if (existing.classList && existing.classList.contains('dock-tool-icon')) {
        icon.className = 'dock-tool-icon';
      }
      icon.setAttribute('data-lucide', iconName);
      existing.replaceWith(icon);
      if (HB.ui && typeof HB.ui.refreshIcons === 'function') {
        HB.ui.refreshIcons();
      }
    }
  }

  // =========================================================================
  // Color Studio & Recent Colors
  // =========================================================================

  function recordRecentColor(color) {
    const hex = colorToHex(color);
    if (!hex) return;
    const list = Array.isArray(HB.state.toolOptions.recentColors)
      ? HB.state.toolOptions.recentColors.slice()
      : [];
    const filtered = list.filter((c) => colorToHex(c) !== hex);
    filtered.unshift(hex);
    HB.state.toolOptions.recentColors = filtered.slice(0, 6);
    renderRecentColors();
  }

  function renderRecentColors() {
    const grid = document.getElementById('recent-colors-grid');
    if (!grid) return;
    const recents = Array.isArray(HB.state.toolOptions.recentColors)
      ? HB.state.toolOptions.recentColors
      : [];
    const currentHex = colorToHex(HB.state.toolOptions.color);

    grid.innerHTML = '';
    recents.slice(0, 6).forEach((hex) => {
      const normalized = colorToHex(hex);
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'popover-swatch recent-color-swatch';
      if (normalized === currentHex) btn.classList.add('active');
      btn.dataset.color = normalized;
      btn.style.backgroundColor = normalized;
      btn.setAttribute('aria-label', normalized);
      btn.title = normalized;
      grid.appendChild(btn);
    });
  }

  function syncColorUI() {
    const opts = HB.state.toolOptions;
    const currentHex = colorToHex(opts.color);
    const op = getOpacityOption();

    document.querySelectorAll('#subbar-colors .color-swatch, #popover-colors .popover-swatch').forEach((sw) => {
      const match = sw.dataset.color && colorToHex(sw.dataset.color) === currentHex;
      sw.classList.toggle('active', Boolean(match));
    });

    const activePreview = document.getElementById('active-color-preview');
    if (activePreview) activePreview.style.backgroundColor = currentHex;

    document.querySelectorAll('.dock-color-dot').forEach((dot) => {
      dot.style.backgroundColor = currentHex;
    });

    const customColorEl = document.getElementById('input-custom-color');
    if (customColorEl) customColorEl.value = currentHex;

    const hexInput = document.getElementById('input-hex-color');
    if (hexInput && document.activeElement !== hexInput) {
      hexInput.value = currentHex;
    }

    const hexLabel = document.getElementById('color-popover-hex-label');
    if (hexLabel) hexLabel.textContent = currentHex;

    const opacityInput = document.getElementById('input-opacity');
    if (opacityInput) {
      const maxAttr = parseFloat(opacityInput.max);
      opacityInput.value = maxAttr > 1.5
        ? String(Math.round(op * 100))
        : String(Number(op.toFixed(2)));
    }

    const opacityVal = document.getElementById('opacity-val');
    if (opacityVal) opacityVal.textContent = Math.round(op * 100) + '%';
  }

  function selectColor(color, opts) {
    opts = opts || {};
    const hex = colorToHex(color);
    if (!opts.skipHistory) {
      recordRecentColor(hex);
    }
    updateToolOption('color', hex, opts);
  }

  // =========================================================================
  // Brush & Tool Management
  // =========================================================================

  function configureBrushForTool(tool) {
    const canvas = getCanvas();
    if (!canvas) return;
    const opts = HB.state.toolOptions;
    const sw = clamp(Number(opts.strokeWidth) || 4, 1, 24);
    const op = getOpacityOption();
    const color = opts.color || '#D4AF37';

    const brush = new fabric.PencilBrush(canvas);
    brush.strokeLineCap = 'round';
    brush.strokeLineJoin = 'round';

    if (tool === 'highlighter') {
      brush.color = hexToRgba(color, clamp(0.34 * op, 0.12, 0.85));
      brush.width = Math.max(18, sw * 3.5);
      brush.decimate = 3;
    } else if (tool === 'marker') {
      brush.color = hexToRgba(color, op);
      brush.width = Math.max(8, sw * 1.8);
      brush.decimate = 1;
    } else {
      brush.color = op < 1 ? hexToRgba(color, op) : color;
      brush.width = sw;
      brush.decimate = 2;
    }
    canvas.freeDrawingBrush = brush;
  }

  function applyToolToCanvas(tool) {
    const canvas = getCanvas();
    if (!canvas) return;

    const spaceHeld = isSpaceDown();
    const isBrush = BRUSH_TOOLS.includes(tool);
    const isSelect = tool === 'select';
    const isHand = tool === 'hand';
    const isEraserTool = tool === 'eraser';
    const isLaser = tool === 'laser';

    canvas.isDrawingMode = isBrush && !spaceHeld;
    canvas.selection = isSelect && !spaceHeld;

    if (isBrush) {
      configureBrushForTool(tool);
    }

    if (!isSelect && canvas.getActiveObject()) {
      canvas.discardActiveObject();
    }

    canvas.getObjects().forEach((obj) => {
      obj.selectable = isSelect;
      obj.evented = isSelect || isEraserTool;
    });

    if (isHand || spaceHeld) {
      canvas.defaultCursor = 'grab';
      canvas.hoverCursor = 'grab';
    } else if (isSelect) {
      canvas.defaultCursor = 'default';
      canvas.hoverCursor = 'move';
    } else if (isEraserTool) {
      canvas.defaultCursor = 'crosshair';
      canvas.hoverCursor = 'not-allowed';
    } else if (tool === 'text') {
      canvas.defaultCursor = 'text';
      canvas.hoverCursor = 'text';
    } else if (tool === 'spotlight') {
      canvas.defaultCursor = 'default';
      canvas.hoverCursor = 'default';
    } else {
      canvas.defaultCursor = 'crosshair';
      canvas.hoverCursor = 'crosshair';
    }

    if (HB._studio.overlays && typeof HB._studio.overlays.setLaserActive === 'function') {
      HB._studio.overlays.setLaserActive(isLaser);
    }
    if (HB._studio.overlays && typeof HB._studio.overlays.updateSpotlightDOM === 'function') {
      HB._studio.overlays.updateSpotlightDOM();
    }
    canvas.requestRenderAll();
  }

  function setTool(toolName) {
    if (!toolName) return;

    const canvas = getCanvas();
    if (canvas) {
      const active = canvas.getActiveObject();
      if (active && active.isEditing && typeof active.exitEditing === 'function') {
        active.exitEditing();
      }
    }

    if (SHAPE_TOOLS.includes(toolName)) {
      HB.state.toolOptions.activeShape = toolName;
      updateShapesPopoverButtonIcon(toolName);
    }

    if (toolName === 'spotlight') {
      if (HB.state.activeTool === 'spotlight' && HB.state.spotlight.active) {
        HB.state.spotlight.active = false;
        HB.state.activeTool = 'select';
      } else {
        HB.state.spotlight.active = true;
        HB.state.activeTool = 'spotlight';
      }
    } else {
      HB.state.activeTool = toolName;
    }

    applyToolToCanvas(HB.state.activeTool);
    syncDockUI();
    syncSubbarUI();

    HB.bus.emit('tool:changed', {
      tool: HB.state.activeTool,
      options: HB.state.toolOptions
    });
  }

  // =========================================================================
  // Object Creation Helpers (Shapes, Arrows, Stamps, Pin, Redact, Text, Eraser)
  // =========================================================================

  function buildDiamondPolygon(left, top, width, height, styleOpts) {
    const w = Math.max(2, width);
    const h = Math.max(2, height);
    const pts = [
      { x: left + w / 2, y: top },
      { x: left + w, y: top + h / 2 },
      { x: left + w / 2, y: top + h },
      { x: left, y: top + h / 2 }
    ];
    return new fabric.Polygon(pts, Object.assign({
      strokeLineJoin: 'round',
      objectCaching: false
    }, styleOpts || {}));
  }

  function buildArrowGroup(x1, y1, x2, y2, color, strokeWidth, dashArr, opacity, strokeStyle) {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const len = Math.hypot(dx, dy);
    const angleRad = Math.atan2(dy, dx);
    const sw = clamp(Number(strokeWidth) || 4, 1, 24);
    const headSize = Math.min(Math.max(12, sw * 3.4), Math.max(12, len * 0.55));
    const headLen = headSize * 1.15;

    const pullback = Math.min(len * 0.5, headLen * 0.72);
    const sx2 = x2 - Math.cos(angleRad) * pullback;
    const sy2 = y2 - Math.sin(angleRad) * pullback;

    const line = new fabric.Line([x1, y1, sx2, sy2], {
      stroke: color,
      strokeWidth: sw,
      strokeLineCap: 'round',
      strokeDashArray: dashArr || null,
      originX: 'center',
      originY: 'center'
    });

    const deg = (angleRad * 180) / Math.PI + 90;
    const triangle = new fabric.Triangle({
      width: headSize,
      height: headLen,
      fill: color,
      stroke: color,
      strokeWidth: 1,
      left: x2,
      top: y2,
      originX: 'center',
      originY: 'top',
      angle: deg
    });

    return new fabric.Group([line, triangle], {
      opacity: opacity === undefined ? 1 : opacity,
      hbArrowHead: true,
      hbStrokeStyle: strokeStyle || 'solid'
    });
  }

  function buildDoubleArrowGroup(x1, y1, x2, y2, color, strokeWidth, dashArr, opacity, strokeStyle) {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const len = Math.hypot(dx, dy);
    const angleRad = Math.atan2(dy, dx);
    const sw = clamp(Number(strokeWidth) || 4, 1, 24);
    const headSize = Math.min(Math.max(12, sw * 3.4), Math.max(10, len * 0.34));
    const headLen = headSize * 1.15;

    const pullback = Math.min(len * 0.35, headLen * 0.72);
    const sx1 = x1 + Math.cos(angleRad) * pullback;
    const sy1 = y1 + Math.sin(angleRad) * pullback;
    const sx2 = x2 - Math.cos(angleRad) * pullback;
    const sy2 = y2 - Math.sin(angleRad) * pullback;

    const line = new fabric.Line([sx1, sy1, sx2, sy2], {
      stroke: color,
      strokeWidth: sw,
      strokeLineCap: 'round',
      strokeDashArray: dashArr || null,
      originX: 'center',
      originY: 'center'
    });

    const degEnd = (angleRad * 180) / Math.PI + 90;
    const headEnd = new fabric.Triangle({
      width: headSize,
      height: headLen,
      fill: color,
      stroke: color,
      strokeWidth: 1,
      left: x2,
      top: y2,
      originX: 'center',
      originY: 'top',
      angle: degEnd
    });

    const degStart = (angleRad * 180) / Math.PI - 90;
    const headStart = new fabric.Triangle({
      width: headSize,
      height: headLen,
      fill: color,
      stroke: color,
      strokeWidth: 1,
      left: x1,
      top: y1,
      originX: 'center',
      originY: 'top',
      angle: degStart
    });

    return new fabric.Group([line, headEnd, headStart], {
      opacity: opacity === undefined ? 1 : opacity,
      hbArrowHead: true,
      hbStrokeStyle: strokeStyle || 'solid'
    });
  }

  function placePinAt(pt) {
    const canvas = getCanvas();
    const slide = getActiveSlide();
    if (!slide || !canvas) return;

    const opts = HB.state.toolOptions;
    let maxExisting = 0;
    canvas.getObjects().forEach((o) => {
      if (o.hbType === 'pin' && typeof o.hbPinNumber === 'number') {
        maxExisting = Math.max(maxExisting, o.hbPinNumber);
      }
    });
    const nextNum = Math.max(slide.pinCounter || 0, maxExisting) + 1;
    slide.pinCounter = nextNum;

    const sw = clamp(Number(opts.strokeWidth) || 4, 1, 24);
    const radius = Math.round(clamp(14 + sw * 0.7, 15, 24));
    const color = opts.color || '#D4AF37';
    const op = getOpacityOption();

    const halo = new fabric.Circle({
      radius: radius + 4,
      fill: hexToRgba(color, 0.2),
      stroke: hexToRgba(color, 0.52),
      strokeWidth: 1.5,
      originX: 'center',
      originY: 'center'
    });

    const core = new fabric.Circle({
      radius: radius,
      fill: color,
      stroke: '#0E1015',
      strokeWidth: 2,
      originX: 'center',
      originY: 'center',
      shadow: new fabric.Shadow({
        color: 'rgba(0, 0, 0, 0.45)',
        blur: 8,
        offsetX: 0,
        offsetY: 3
      })
    });

    const numText = new fabric.Text(String(nextNum), {
      fontFamily: 'Inter, Cairo, sans-serif',
      fontSize: Math.round(radius * 0.96),
      fontWeight: '700',
      fill: getContrastColor(color),
      originX: 'center',
      originY: 'center',
      top: 1
    });

    const group = new fabric.Group([halo, core, numText], {
      left: pt.x,
      top: pt.y,
      originX: 'center',
      originY: 'center',
      opacity: op,
      selectable: false,
      evented: false
    });

    tagObject(group, 'pin', '#' + nextNum, { hbPinNumber: nextNum });
    canvas.add(group);
    group.setCoords();
    canvas.requestRenderAll();

    persistActiveSlide();
    captureHistory('Pin #' + nextNum);
    emitStepsChanged();
    HB.bus.emit('state:changed');
  }

  function placeStampAt(pt) {
    const canvas = getCanvas();
    if (!canvas) return;

    const opts = HB.state.toolOptions;
    const stampType = STAMP_CONFIGS[opts.activeStamp] ? opts.activeStamp : 'check';
    const cfg = STAMP_CONFIGS[stampType];
    const sw = clamp(Number(opts.strokeWidth) || 4, 1, 24);
    const radius = Math.round(clamp(18 + sw * 0.65, 18, 28));
    const color = cfg.color;
    const op = getOpacityOption();

    const halo = new fabric.Circle({
      radius: radius + 5,
      fill: hexToRgba(color, 0.2),
      stroke: hexToRgba(color, 0.52),
      strokeWidth: 1.5,
      originX: 'center',
      originY: 'center'
    });

    const core = new fabric.Circle({
      radius: radius,
      fill: color,
      stroke: '#0E1015',
      strokeWidth: 2,
      originX: 'center',
      originY: 'center',
      shadow: new fabric.Shadow({
        color: 'rgba(0, 0, 0, 0.42)',
        blur: 10,
        offsetX: 0,
        offsetY: 3
      })
    });

    const symbolText = new fabric.Text(cfg.symbol, {
      fontFamily: 'Inter, Cairo, sans-serif',
      fontSize: Math.round(radius * 1.05),
      fontWeight: '700',
      fill: getContrastColor(color),
      originX: 'center',
      originY: 'center',
      top: 1
    });

    const group = new fabric.Group([halo, core, symbolText], {
      left: pt.x,
      top: pt.y,
      originX: 'center',
      originY: 'center',
      opacity: op,
      selectable: false,
      evented: false
    });

    const labelText = t(cfg.labelKey, cfg.fallback) + ' ' + cfg.symbol;
    tagObject(group, 'stamp', labelText, { hbStampType: stampType });
    canvas.add(group);
    group.setCoords();
    canvas.requestRenderAll();

    persistActiveSlide();
    captureHistory('Stamp ' + cfg.symbol);
    emitStepsChanged();
    HB.bus.emit('state:changed');
  }

  function createBlurredRedactImage(left, top, width, height) {
    return new Promise((resolve) => {
      const w = Math.max(1, Math.round(width));
      const h = Math.max(1, Math.round(height));
      const activeSlideBgImg = getActiveSlideBgImg();
      const size = getLogicalSize();
      const baseW = size.baseW;
      const baseH = size.baseH;

      if (!activeSlideBgImg || !activeSlideBgImg.naturalWidth) {
        resolve(null);
        return;
      }

      try {
        const natW = activeSlideBgImg.naturalWidth;
        const natH = activeSlideBgImg.naturalHeight;
        const scaleX = natW / baseW;
        const scaleY = natH / baseH;

        const pad = 20;
        const padNatX = pad * scaleX;
        const padNatY = pad * scaleY;

        const rawSx = left * scaleX;
        const rawSy = top * scaleY;
        const rawSw = width * scaleX;
        const rawSh = height * scaleY;

        const sx = clamp(rawSx - padNatX, 0, natW - 1);
        const sy = clamp(rawSy - padNatY, 0, natH - 1);
        const ex = clamp(rawSx + rawSw + padNatX, sx + 1, natW);
        const ey = clamp(rawSy + rawSh + padNatY, sy + 1, natH);
        const sw = ex - sx;
        const sh = ey - sy;

        const leftRatio = (rawSx - sx) / sw;
        const topRatio = (rawSy - sy) / sh;
        const widthRatio = rawSw / sw;
        const heightRatio = rawSh / sh;

        const workW = Math.max(1, Math.round(w / Math.max(0.1, widthRatio)));
        const workH = Math.max(1, Math.round(h / Math.max(0.1, heightRatio)));

        const workCanvas = document.createElement('canvas');
        workCanvas.width = workW;
        workCanvas.height = workH;
        const workCtx = workCanvas.getContext('2d');

        if ('filter' in workCtx) {
          workCtx.filter = 'blur(12px)';
          workCtx.drawImage(activeSlideBgImg, sx, sy, sw, sh, 0, 0, workW, workH);
          workCtx.filter = 'none';
        } else {
          const tiny = document.createElement('canvas');
          tiny.width = Math.max(2, Math.round(workW / 12));
          tiny.height = Math.max(2, Math.round(workH / 12));
          const tCtx = tiny.getContext('2d');
          tCtx.drawImage(activeSlideBgImg, sx, sy, sw, sh, 0, 0, tiny.width, tiny.height);
          workCtx.imageSmoothingEnabled = true;
          workCtx.drawImage(tiny, 0, 0, tiny.width, tiny.height, 0, 0, workW, workH);
        }

        const outCanvas = document.createElement('canvas');
        outCanvas.width = w;
        outCanvas.height = h;
        const outCtx = outCanvas.getContext('2d');
        outCtx.drawImage(
          workCanvas,
          leftRatio * workW,
          topRatio * workH,
          widthRatio * workW,
          heightRatio * workH,
          0,
          0,
          w,
          h
        );

        outCtx.fillStyle = 'rgba(14, 16, 21, 0.22)';
        outCtx.fillRect(0, 0, w, h);

        const dataUrl = outCanvas.toDataURL('image/png');
        fabric.Image.fromURL(dataUrl, (imgObj) => {
          resolve(imgObj);
        });
      } catch (err) {
        console.warn('[HB.canvas] Blur redact fallback:', err);
        resolve(null);
      }
    });
  }

  function createPixelatedRedactImage(left, top, width, height) {
    return new Promise((resolve) => {
      const w = Math.max(1, Math.round(width));
      const h = Math.max(1, Math.round(height));
      const activeSlideBgImg = getActiveSlideBgImg();
      const size = getLogicalSize();
      const baseW = size.baseW;
      const baseH = size.baseH;

      if (!activeSlideBgImg || !activeSlideBgImg.naturalWidth) {
        resolve(null);
        return;
      }

      try {
        const natW = activeSlideBgImg.naturalWidth;
        const natH = activeSlideBgImg.naturalHeight;
        const scaleX = natW / baseW;
        const scaleY = natH / baseH;

        const sx = clamp(left * scaleX, 0, natW - 1);
        const sy = clamp(top * scaleY, 0, natH - 1);
        const sw = clamp(width * scaleX, 1, natW - sx);
        const sh = clamp(height * scaleY, 1, natH - sy);

        const blockSize = 12;
        const tinyW = Math.max(2, Math.round(w / blockSize));
        const tinyH = Math.max(2, Math.round(h / blockSize));

        const tinyCanvas = document.createElement('canvas');
        tinyCanvas.width = tinyW;
        tinyCanvas.height = tinyH;
        const tinyCtx = tinyCanvas.getContext('2d');
        tinyCtx.imageSmoothingEnabled = true;
        tinyCtx.drawImage(activeSlideBgImg, sx, sy, sw, sh, 0, 0, tinyW, tinyH);

        const outCanvas = document.createElement('canvas');
        outCanvas.width = w;
        outCanvas.height = h;
        const outCtx = outCanvas.getContext('2d');
        outCtx.imageSmoothingEnabled = false;
        outCtx.mozImageSmoothingEnabled = false;
        outCtx.webkitImageSmoothingEnabled = false;
        outCtx.drawImage(tinyCanvas, 0, 0, tinyW, tinyH, 0, 0, w, h);

        outCtx.fillStyle = 'rgba(14, 16, 21, 0.12)';
        outCtx.fillRect(0, 0, w, h);

        const dataUrl = outCanvas.toDataURL('image/png');
        fabric.Image.fromURL(dataUrl, (imgObj) => {
          resolve(imgObj);
        });
      } catch (err) {
        console.warn('[HB.canvas] Pixelate redact fallback:', err);
        resolve(null);
      }
    });
  }

  async function finalizeRedactBox(left, top, width, height) {
    const canvas = getCanvas();
    if (!canvas) return;
    const size = getLogicalSize();
    const baseW = size.baseW;
    const baseH = size.baseH;

    const clLeft = clamp(left, 0, baseW - 2);
    const clTop = clamp(top, 0, baseH - 2);
    const clW = clamp(width, 4, baseW - clLeft);
    const clH = clamp(height, 4, baseH - clTop);

    const style = HB.state.toolOptions.redactStyle || 'blur';
    const label = t('tool_redact', 'Redact') + ' (' + style + ')';
    let obj = null;

    if (style === 'blur') {
      obj = await createBlurredRedactImage(clLeft, clTop, clW, clH);
    } else if (style === 'pixelate') {
      obj = await createPixelatedRedactImage(clLeft, clTop, clW, clH);
    }

    if (obj) {
      obj.set({
        left: clLeft,
        top: clTop,
        scaleX: clW / (obj.width || clW),
        scaleY: clH / (obj.height || clH),
        stroke: 'rgba(212, 175, 55, 0.35)',
        strokeWidth: 1,
        strokeUniform: true,
        selectable: false,
        evented: false
      });
    } else {
      obj = new fabric.Rect({
        left: clLeft,
        top: clTop,
        width: clW,
        height: clH,
        rx: 4,
        ry: 4,
        fill: style === 'solid' ? '#0B0D12' : 'rgba(20, 24, 34, 0.86)',
        stroke: 'rgba(255, 255, 255, 0.16)',
        strokeWidth: 1,
        selectable: false,
        evented: false
      });
    }

    tagObject(obj, 'redact', label, { hbRedactStyle: style });
    canvas.add(obj);
    obj.setCoords();
    canvas.requestRenderAll();

    persistActiveSlide();
    captureHistory('Redact');
    emitStepsChanged();
    HB.bus.emit('state:changed');
  }

  function placeTextBoxAt(pt) {
    const canvas = getCanvas();
    if (!canvas) return;
    const opts = HB.state.toolOptions;
    const color = opts.color || '#D4AF37';
    const fontFamily = opts.fontFamily || 'Cairo';
    const useRtl = isArabicFont(fontFamily) || HB.state.lang === 'ar';
    const hasBackdrop = !!opts.textBackdrop;
    const op = getOpacityOption();

    const textObj = new fabric.IText('', {
      left: pt.x,
      top: pt.y,
      fontFamily: fontFamily,
      fontSize: clamp(Number(opts.fontSize) || 28, 12, 120),
      fontWeight: opts.fontBold ? '700' : '400',
      fontStyle: opts.fontItalic ? 'italic' : 'normal',
      underline: !!opts.fontUnderline,
      textAlign: opts.textAlign || (useRtl ? 'right' : 'left'),
      direction: useRtl ? 'rtl' : 'ltr',
      fill: color,
      opacity: op,
      backgroundColor: hasBackdrop ? getBackdropColor(color) : '',
      padding: hasBackdrop ? 8 : 4,
      editable: true,
      selectable: true,
      evented: true
    });

    tagObject(textObj, 'text', t('tool_text', 'Text'), {
      hbBackdrop: hasBackdrop
    });

    setInternalSync(true);
    canvas.add(textObj);
    canvas.setActiveObject(textObj);
    textObj.enterEditing();
    textObj.selectAll();
    setInternalSync(false);
    canvas.requestRenderAll();
  }

  function eraseAtEvent(domEvent) {
    const canvas = getCanvas();
    if (!canvas) return;
    const target = canvas.findTarget(domEvent, false);
    if (target && target.hbId) {
      canvas.remove(target);
      erasedInStroke++;
      canvas.requestRenderAll();
    }
  }

  function cancelActiveGesture() {
    const canvas = getCanvas();
    if (isDrawingShape && previewObj && canvas) {
      setInternalSync(true);
      canvas.remove(previewObj);
      setInternalSync(false);
      canvas.requestRenderAll();
    }
    isDrawingShape = false;
    drawStart = null;
    previewObj = null;
    isErasing = false;
    erasedInStroke = 0;
  }

  // =========================================================================
  // Selected Object Quick Actions (Delete, Duplicate, Layer Z-Order)
  // =========================================================================

  function deleteSelectedObjects() {
    const c = getCanvas();
    const activeObj = c ? c.getActiveObject() : null;
    if (!c || !activeObj) return false;

    if (activeObj.isEditing && typeof activeObj.exitEditing === 'function') {
      activeObj.exitEditing();
    }

    setInternalSync(true);
    if (activeObj.type === 'activeSelection') {
      const items = activeObj.getObjects().slice();
      c.discardActiveObject();
      items.forEach((item) => c.remove(item));
    } else {
      c.discardActiveObject();
      c.remove(activeObj);
    }
    setInternalSync(false);
    c.requestRenderAll();

    persistActiveSlide();
    captureHistory('Delete');
    emitStepsChanged();
    syncSubbarUI();
    HB.bus.emit('selection:changed', { obj: null });
    HB.bus.emit('state:changed');
    return true;
  }

  function assignCloneIdentity(cloned, slide, canvas) {
    const newId = 'step_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7);
    const extra = {
      hbId: newId,
      hbCreatedAt: Date.now(),
      hbHidden: false
    };

    if (cloned.hbType === 'pin') {
      let maxExisting = 0;
      canvas.getObjects().forEach((o) => {
        if (o.hbType === 'pin' && typeof o.hbPinNumber === 'number') {
          maxExisting = Math.max(maxExisting, o.hbPinNumber);
        }
      });
      const nextNum = Math.max(slide ? (slide.pinCounter || 0) : 0, maxExisting) + 1;
      if (slide) slide.pinCounter = nextNum;
      extra.hbPinNumber = nextNum;
      extra.hbLabel = '#' + nextNum;
      if (typeof cloned.getObjects === 'function') {
        const children = cloned.getObjects();
        if (children[2] && typeof children[2].set === 'function') {
          children[2].set({ text: String(nextNum) });
          cloned.dirty = true;
        }
      }
    }

    cloned.set(extra);
  }

  function cloneSingleObjectAsync(obj) {
    return new Promise((resolve) => {
      obj.clone((cloned) => {
        resolve(cloned || null);
      }, HB.FABRIC_PROPS);
    });
  }

  async function duplicateSelectedObjects() {
    const c = getCanvas();
    const activeObj = c ? c.getActiveObject() : null;
    if (!c || !activeObj) return false;

    if (activeObj.isEditing && typeof activeObj.exitEditing === 'function') {
      activeObj.exitEditing();
    }

    const slide = getActiveSlide();

    if (activeObj.type === 'activeSelection') {
      const items = activeObj.getObjects().slice();
      if (items.length === 0) return false;

      setInternalSync(true);
      c.discardActiveObject();

      const clones = [];
      for (let i = 0; i < items.length; i++) {
        const cloned = await cloneSingleObjectAsync(items[i]);
        if (!cloned) continue;
        assignCloneIdentity(cloned, slide, c);
        cloned.set({
          left: (cloned.left || 0) + 22,
          top: (cloned.top || 0) + 22,
          selectable: true,
          evented: true
        });
        c.add(cloned);
        cloned.setCoords();
        clones.push(cloned);
      }

      if (clones.length === 1) {
        c.setActiveObject(clones[0]);
      } else if (clones.length > 1) {
        const sel = new fabric.ActiveSelection(clones, { canvas: c });
        c.setActiveObject(sel);
      }
      setInternalSync(false);
    } else {
      const cloned = await cloneSingleObjectAsync(activeObj);
      if (!cloned) return false;

      setInternalSync(true);
      assignCloneIdentity(cloned, slide, c);
      cloned.set({
        left: (cloned.left || 0) + 22,
        top: (cloned.top || 0) + 22,
        selectable: true,
        evented: true
      });
      c.discardActiveObject();
      c.add(cloned);
      cloned.setCoords();
      c.setActiveObject(cloned);
      setInternalSync(false);
    }

    if (HB.state.activeTool !== 'select') {
      HB.state.activeTool = 'select';
      applyToolToCanvas('select');
      syncDockUI();
    }

    c.requestRenderAll();
    const newActive = c.getActiveObject() || null;

    persistActiveSlide();
    captureHistory('Duplicate');
    emitStepsChanged();
    syncSubbarUI();
    HB.bus.emit('selection:changed', { obj: newActive });
    HB.bus.emit('state:changed');
    return true;
  }

  function bringSelectedForward() {
    const c = getCanvas();
    const activeObj = c ? c.getActiveObject() : null;
    if (!c || !activeObj) return false;

    const objs = c.getObjects();
    if (activeObj.type === 'activeSelection') {
      const items = activeObj.getObjects().slice();
      items.sort((a, b) => objs.indexOf(b) - objs.indexOf(a));
      items.forEach((item) => c.bringForward(item));
    } else {
      c.bringForward(activeObj);
    }

    activeObj.setCoords();
    c.requestRenderAll();
    persistActiveSlide();
    captureHistory('Bring Forward');
    emitStepsChanged();
    HB.bus.emit('state:changed');
    return true;
  }

  function sendSelectedBackward() {
    const c = getCanvas();
    const activeObj = c ? c.getActiveObject() : null;
    if (!c || !activeObj) return false;

    const objs = c.getObjects();
    if (activeObj.type === 'activeSelection') {
      const items = activeObj.getObjects().slice();
      items.sort((a, b) => objs.indexOf(a) - objs.indexOf(b));
      items.forEach((item) => c.sendBackwards(item));
    } else {
      c.sendBackwards(activeObj);
    }

    activeObj.setCoords();
    c.requestRenderAll();
    persistActiveSlide();
    captureHistory('Send Backward');
    emitStepsChanged();
    HB.bus.emit('state:changed');
    return true;
  }

  // =========================================================================
  // Fabric Canvas Event Wiring & Object Deletion
  // =========================================================================

  function initEvents() {
    const canvas = getCanvas();
    if (!canvas || eventsBound) return;
    eventsBound = true;

    canvas.on('path:created', (opt) => {
      if (isInternalSync() || !opt || !opt.path) return;
      if (isMultiTouch()) {
        setInternalSync(true);
        canvas.remove(opt.path);
        setInternalSync(false);
        canvas.requestRenderAll();
        return;
      }
      const path = opt.path;
      const tool = HB.state.activeTool;
      const opts = HB.state.toolOptions;
      const sw = clamp(Number(opts.strokeWidth) || 4, 1, 24);
      const op = getOpacityOption();
      const color = opts.color || '#D4AF37';
      const style = opts.strokeStyle || 'solid';

      if (tool === 'dashed') {
        const actualSw = path.strokeWidth || sw;
        path.set({
          stroke: color,
          opacity: op,
          strokeDashArray: [actualSw * 2.8, actualSw * 1.8],
          strokeLineCap: 'round',
          hbStrokeStyle: 'dashed'
        });
      } else if (tool === 'marker') {
        const actualSw = path.strokeWidth || Math.max(8, sw * 1.8);
        path.set({
          stroke: hexToRgba(color, op),
          opacity: 1,
          strokeDashArray: getStrokeDashArray(style, actualSw),
          strokeLineCap: 'round',
          hbStrokeStyle: style
        });
      } else if (tool === 'highlighter') {
        path.set({
          stroke: hexToRgba(color, 0.34),
          opacity: op,
          strokeLineCap: 'round'
        });
      } else {
        const actualSw = path.strokeWidth || sw;
        path.set({
          stroke: color,
          opacity: op,
          strokeDashArray: getStrokeDashArray(style, actualSw),
          strokeLineCap: 'round',
          hbStrokeStyle: style
        });
      }

      path.set({
        selectable: false,
        evented: false
      });

      const hbType = (tool === 'marker' || tool === 'highlighter' || tool === 'dashed') ? tool : 'pen';
      tagObject(path, hbType, getDefaultLabel(hbType));
      path.setCoords();
      canvas.requestRenderAll();

      persistActiveSlide();
      captureHistory(getDefaultLabel(hbType));
      emitStepsChanged();
      HB.bus.emit('state:changed');
    });

    canvas.on('mouse:down', (opt) => {
      if (isSpaceDown() || isPanning() || isMultiTouch()) return;
      if (opt.e && opt.e.button === 1) return;

      const tool = HB.state.activeTool;
      if (tool === 'hand') return;

      const pt = canvas.getPointer(opt.e);

      if (tool === 'pin') {
        placePinAt(pt);
        return;
      }

      if (tool === 'stamp') {
        placeStampAt(pt);
        return;
      }

      if (tool === 'text') {
        const activeObj = canvas.getActiveObject();
        if (activeObj && activeObj.isEditing) {
          activeObj.exitEditing();
          canvas.discardActiveObject();
          canvas.requestRenderAll();
          return;
        }
        placeTextBoxAt(pt);
        return;
      }

      if (tool === 'eraser') {
        isErasing = true;
        erasedInStroke = 0;
        eraseAtEvent(opt.e);
        return;
      }

      const isShapeTool = SHAPE_TOOLS.includes(tool) || tool === 'redact';
      if (!isShapeTool) return;

      isDrawingShape = true;
      drawStart = { x: pt.x, y: pt.y };
      const opts = HB.state.toolOptions;
      const color = opts.color || '#D4AF37';
      const sw = clamp(Number(opts.strokeWidth) || 4, 1, 24);
      const fillMode = getFillMode(opts);
      const fill = getShapeFillValue(fillMode, color);
      const strokeStyle = opts.strokeStyle || 'solid';
      const dashArr = getStrokeDashArray(strokeStyle, sw);
      const op = getOpacityOption();

      setInternalSync(true);
      if (tool === 'rect') {
        previewObj = new fabric.Rect({
          left: pt.x,
          top: pt.y,
          width: 1,
          height: 1,
          rx: 4,
          ry: 4,
          stroke: color,
          strokeWidth: sw,
          strokeDashArray: dashArr,
          fill: fill,
          opacity: op,
          hbFillMode: fillMode,
          hbStrokeStyle: strokeStyle,
          selectable: false,
          evented: false
        });
      } else if (tool === 'ellipse') {
        previewObj = new fabric.Ellipse({
          left: pt.x,
          top: pt.y,
          rx: 1,
          ry: 1,
          stroke: color,
          strokeWidth: sw,
          strokeDashArray: dashArr,
          fill: fill,
          opacity: op,
          hbFillMode: fillMode,
          hbStrokeStyle: strokeStyle,
          selectable: false,
          evented: false
        });
      } else if (tool === 'triangle') {
        previewObj = new fabric.Triangle({
          left: pt.x,
          top: pt.y,
          width: 1,
          height: 1,
          stroke: color,
          strokeWidth: sw,
          strokeDashArray: dashArr,
          strokeLineJoin: 'round',
          fill: fill,
          opacity: op,
          hbFillMode: fillMode,
          hbStrokeStyle: strokeStyle,
          selectable: false,
          evented: false
        });
      } else if (tool === 'diamond') {
        previewObj = buildDiamondPolygon(pt.x, pt.y, 2, 2, {
          stroke: color,
          strokeWidth: sw,
          strokeDashArray: dashArr,
          fill: fill,
          opacity: op,
          hbFillMode: fillMode,
          hbStrokeStyle: strokeStyle,
          selectable: false,
          evented: false
        });
      } else if (tool === 'line') {
        previewObj = new fabric.Line([pt.x, pt.y, pt.x, pt.y], {
          stroke: color,
          strokeWidth: sw,
          strokeDashArray: dashArr,
          strokeLineCap: 'round',
          opacity: op,
          hbStrokeStyle: strokeStyle,
          selectable: false,
          evented: false
        });
      } else if (tool === 'arrow') {
        previewObj = buildArrowGroup(pt.x, pt.y, pt.x + 1, pt.y, color, sw, dashArr, op, strokeStyle);
        previewObj.set({ selectable: false, evented: false });
      } else if (tool === 'doubleArrow') {
        previewObj = buildDoubleArrowGroup(pt.x, pt.y, pt.x + 1, pt.y, color, sw, dashArr, op, strokeStyle);
        previewObj.set({ selectable: false, evented: false });
      } else if (tool === 'redact') {
        previewObj = new fabric.Rect({
          left: pt.x,
          top: pt.y,
          width: 1,
          height: 1,
          rx: 4,
          ry: 4,
          fill: 'rgba(14, 16, 21, 0.45)',
          stroke: '#D4AF37',
          strokeWidth: 1.5,
          strokeDashArray: [6, 4],
          selectable: false,
          evented: false
        });
      }

      if (previewObj) {
        canvas.add(previewObj);
      }
      setInternalSync(false);
    });

    canvas.on('mouse:move', (opt) => {
      if (isMultiTouch()) return;
      const tool = HB.state.activeTool;

      if (tool === 'eraser' && isErasing) {
        eraseAtEvent(opt.e);
        return;
      }

      if (!isDrawingShape || !drawStart || !previewObj) return;
      const pt = canvas.getPointer(opt.e);
      const opts = HB.state.toolOptions;
      const color = opts.color || '#D4AF37';
      const sw = clamp(Number(opts.strokeWidth) || 4, 1, 24);
      const fillMode = getFillMode(opts);
      const fill = getShapeFillValue(fillMode, color);
      const strokeStyle = opts.strokeStyle || 'solid';
      const dashArr = getStrokeDashArray(strokeStyle, sw);
      const op = getOpacityOption();

      if (tool === 'rect' || tool === 'redact' || tool === 'triangle') {
        const left = Math.min(drawStart.x, pt.x);
        const top = Math.min(drawStart.y, pt.y);
        const w = Math.max(1, Math.abs(pt.x - drawStart.x));
        const h = Math.max(1, Math.abs(pt.y - drawStart.y));
        previewObj.set({ left: left, top: top, width: w, height: h });
      } else if (tool === 'ellipse') {
        const left = Math.min(drawStart.x, pt.x);
        const top = Math.min(drawStart.y, pt.y);
        const rx = Math.max(0.5, Math.abs(pt.x - drawStart.x) / 2);
        const ry = Math.max(0.5, Math.abs(pt.y - drawStart.y) / 2);
        previewObj.set({ left: left, top: top, rx: rx, ry: ry });
      } else if (tool === 'diamond') {
        const left = Math.min(drawStart.x, pt.x);
        const top = Math.min(drawStart.y, pt.y);
        const w = Math.max(2, Math.abs(pt.x - drawStart.x));
        const h = Math.max(2, Math.abs(pt.y - drawStart.y));
        setInternalSync(true);
        canvas.remove(previewObj);
        previewObj = buildDiamondPolygon(left, top, w, h, {
          stroke: color,
          strokeWidth: sw,
          strokeDashArray: dashArr,
          fill: fill,
          opacity: op,
          hbFillMode: fillMode,
          hbStrokeStyle: strokeStyle,
          selectable: false,
          evented: false
        });
        canvas.add(previewObj);
        setInternalSync(false);
      } else if (tool === 'line') {
        previewObj.set({ x2: pt.x, y2: pt.y });
      } else if (tool === 'arrow') {
        setInternalSync(true);
        canvas.remove(previewObj);
        previewObj = buildArrowGroup(drawStart.x, drawStart.y, pt.x, pt.y, color, sw, dashArr, op, strokeStyle);
        previewObj.set({ selectable: false, evented: false });
        canvas.add(previewObj);
        setInternalSync(false);
      } else if (tool === 'doubleArrow') {
        setInternalSync(true);
        canvas.remove(previewObj);
        previewObj = buildDoubleArrowGroup(drawStart.x, drawStart.y, pt.x, pt.y, color, sw, dashArr, op, strokeStyle);
        previewObj.set({ selectable: false, evented: false });
        canvas.add(previewObj);
        setInternalSync(false);
      }

      previewObj.setCoords();
      canvas.requestRenderAll();
    });

    canvas.on('mouse:up', (opt) => {
      const tool = HB.state.activeTool;

      if (tool === 'eraser' && isErasing) {
        isErasing = false;
        if (erasedInStroke > 0) {
          erasedInStroke = 0;
          persistActiveSlide();
          captureHistory('Erase');
          emitStepsChanged();
          HB.bus.emit('state:changed');
        }
        return;
      }

      if (!isDrawingShape) return;
      isDrawingShape = false;

      const pt = canvas.getPointer(opt.e);
      const dist = drawStart ? Math.hypot(pt.x - drawStart.x, pt.y - drawStart.y) : 0;
      const obj = previewObj;
      const start = drawStart;
      previewObj = null;
      drawStart = null;

      if (!obj || dist < 4) {
        if (obj) {
          setInternalSync(true);
          canvas.remove(obj);
          setInternalSync(false);
          canvas.requestRenderAll();
        }
        return;
      }

      if (tool === 'redact') {
        const left = Math.min(start.x, pt.x);
        const top = Math.min(start.y, pt.y);
        const w = Math.abs(pt.x - start.x);
        const h = Math.abs(pt.y - start.y);
        setInternalSync(true);
        canvas.remove(obj);
        setInternalSync(false);
        canvas.requestRenderAll();
        if (w >= 8 && h >= 8) {
          finalizeRedactBox(left, top, w, h);
        }
        return;
      }

      tagObject(obj, tool, getDefaultLabel(tool));
      obj.setCoords();
      canvas.requestRenderAll();

      persistActiveSlide();
      captureHistory(getDefaultLabel(tool));
      emitStepsChanged();
      HB.bus.emit('state:changed');
    });

    // Text editing lifecycle
    canvas.on('text:changed', (opt) => {
      const target = opt.target;
      if (!target || target.type !== 'i-text') return;
      const hasArabic = /[\u0600-\u06FF]/.test(target.text || '');
      if (hasArabic && target.direction !== 'rtl') {
        target.set({ direction: 'rtl' });
      }
    });

    canvas.on('text:editing:exited', (opt) => {
      const target = opt.target;
      if (!target || target.hbType !== 'text') return;
      const trimmed = (target.text || '').trim();
      if (!trimmed) {
        setInternalSync(true);
        canvas.remove(target);
        setInternalSync(false);
        canvas.requestRenderAll();
        persistActiveSlide();
        emitStepsChanged();
        return;
      }
      const hasArabic = /[\u0600-\u06FF]/.test(trimmed);
      target.set({
        direction: hasArabic ? 'rtl' : 'ltr',
        hbLabel: trimmed.slice(0, 24),
        selectable: HB.state.activeTool === 'select',
        evented: HB.state.activeTool === 'select' || HB.state.activeTool === 'eraser'
      });
      target.setCoords();
      canvas.requestRenderAll();

      persistActiveSlide();
      captureHistory('Text');
      emitStepsChanged();
      HB.bus.emit('state:changed');
    });

    // Object modifications
    canvas.on('object:modified', () => {
      if (isInternalSync() || isDrawingShape) return;
      persistActiveSlide();
      captureHistory('Modify');
      emitStepsChanged();
      HB.bus.emit('state:changed');
    });

    // Selection sync
    const handleSelection = () => {
      const active = canvas.getActiveObject() || null;
      syncOptionsFromObject(active);
      syncSubbarUI();
      HB.bus.emit('selection:changed', { obj: active });
    };

    canvas.on('selection:created', handleSelection);
    canvas.on('selection:updated', handleSelection);
    canvas.on('selection:cleared', () => {
      syncSubbarUI();
      HB.bus.emit('selection:changed', { obj: null });
    });

    // Delete / Backspace object deletion
    window.addEventListener('keydown', (e) => {
      const c = getCanvas();
      const activeObj = c ? c.getActiveObject() : null;
      const isEditingText = !!(activeObj && activeObj.isEditing);
      if (isEditableTarget(document.activeElement) || isEditingText) return;

      if (e.key === 'Delete' || e.key === 'Backspace') {
        if (!c || HB.state.activeTool !== 'select' || !activeObj) return;
        e.preventDefault();
        deleteSelectedObjects();
      }
    });
  }

  // =========================================================================
  // Tool Options, Selection Sync & Contextual Sub-bar
  // =========================================================================

  function getObjectTypeForUI(obj) {
    if (!obj) return null;
    if (obj.type === 'activeSelection') return 'multi';
    if (obj.hbType) return obj.hbType;
    if (obj.type === 'i-text' || obj.type === 'text') return 'text';
    if (obj.type === 'rect') return 'rect';
    if (obj.type === 'ellipse') return 'ellipse';
    if (obj.type === 'triangle') return 'triangle';
    if (obj.type === 'polygon') return 'diamond';
    if (obj.type === 'line') return 'line';
    return 'pen';
  }

  function inferStrokeStyleFromDash(obj) {
    if (obj.hbStrokeStyle) return obj.hbStrokeStyle;
    if (!Array.isArray(obj.strokeDashArray) || obj.strokeDashArray.length < 2) return 'solid';
    return obj.strokeDashArray[0] <= obj.strokeDashArray[1] * 0.6 ? 'dotted' : 'dashed';
  }

  function inferFillModeFromObj(obj) {
    if (obj.hbFillMode) return obj.hbFillMode;
    if (!obj.fill || obj.fill === 'transparent') return 'none';
    const alpha = extractRgbaAlpha(obj.fill);
    return alpha < 0.9 ? 'translucent' : 'solid';
  }

  function syncOptionsFromObject(obj) {
    if (!obj || obj.type === 'activeSelection') return;
    const opts = HB.state.toolOptions;
    const uiType = getObjectTypeForUI(obj);

    if (uiType === 'marker') {
      if (obj.stroke) {
        opts.color = colorToHex(obj.stroke);
        opts.opacity = clamp(extractRgbaAlpha(obj.stroke) * (obj.opacity ?? 1), 0.15, 1);
      }
      if (obj.strokeWidth) opts.strokeWidth = Math.round(clamp(obj.strokeWidth / 1.8, 1, 24));
      opts.strokeStyle = inferStrokeStyleFromDash(obj);
      return;
    }

    opts.opacity = clamp(Number(obj.opacity ?? 1), 0.15, 1);

    if (uiType === 'text') {
      if (obj.fill) opts.color = colorToHex(obj.fill);
      if (obj.fontFamily) opts.fontFamily = obj.fontFamily;
      if (obj.fontSize) opts.fontSize = Math.round(obj.fontSize);
      opts.fontBold = obj.fontWeight === 'bold' || Number(obj.fontWeight) >= 700;
      opts.fontItalic = obj.fontStyle === 'italic';
      opts.fontUnderline = !!obj.underline;
      if (obj.textAlign) opts.textAlign = obj.textAlign;
      opts.textBackdrop = !!obj.hbBackdrop;
    } else if (CLOSED_SHAPE_TOOLS.includes(uiType)) {
      if (obj.stroke) opts.color = colorToHex(obj.stroke);
      if (obj.strokeWidth) opts.strokeWidth = Math.round(obj.strokeWidth);
      opts.fillMode = inferFillModeFromObj(obj);
      opts.fillEnabled = opts.fillMode !== 'none';
      opts.strokeStyle = inferStrokeStyleFromDash(obj);
    } else if (uiType === 'pen' || uiType === 'dashed' || uiType === 'line') {
      if (obj.stroke) opts.color = colorToHex(obj.stroke);
      if (obj.strokeWidth) opts.strokeWidth = Math.round(obj.strokeWidth);
      opts.strokeStyle = inferStrokeStyleFromDash(obj);
    } else if (uiType === 'highlighter') {
      if (obj.stroke) opts.color = colorToHex(obj.stroke);
      if (obj.strokeWidth) opts.strokeWidth = Math.round(clamp(obj.strokeWidth / 3.5, 1, 24));
    } else if ((uiType === 'arrow' || uiType === 'doubleArrow') && typeof obj.getObjects === 'function') {
      const children = obj.getObjects();
      if (children[0]) {
        if (children[0].stroke) opts.color = colorToHex(children[0].stroke);
        if (children[0].strokeWidth) opts.strokeWidth = Math.round(children[0].strokeWidth);
        opts.strokeStyle = obj.hbStrokeStyle || inferStrokeStyleFromDash(children[0]);
      }
    } else if ((uiType === 'pin' || uiType === 'stamp') && typeof obj.getObjects === 'function') {
      const children = obj.getObjects();
      if (children[1] && children[1].fill) {
        opts.color = colorToHex(children[1].fill);
      }
    } else if (uiType === 'redact') {
      opts.redactStyle = obj.hbRedactStyle || 'blur';
    }
  }

  function applyOptionToSingleObject(obj, key, value) {
    if (!obj) return false;
    const uiType = getObjectTypeForUI(obj);

    if (key === 'opacity') {
      const op = clamp(Number(value) || 1, 0.15, 1);
      if (uiType === 'marker') {
        const hex = colorToHex(obj.stroke);
        obj.set({ stroke: hexToRgba(hex, op), opacity: 1 });
        return true;
      }
      obj.set({ opacity: op });
      return true;
    }

    if (key === 'color') {
      if (uiType === 'text') {
        obj.set({ fill: value });
        if (obj.hbBackdrop) {
          obj.set({ backgroundColor: getBackdropColor(value) });
        }
        return true;
      }
      if (CLOSED_SHAPE_TOOLS.includes(uiType)) {
        const fm = inferFillModeFromObj(obj);
        obj.set({
          stroke: value,
          fill: getShapeFillValue(fm, value)
        });
        return true;
      }
      if (uiType === 'pen' || uiType === 'dashed' || uiType === 'line') {
        obj.set({ stroke: value });
        return true;
      }
      if (uiType === 'marker') {
        const alpha = extractRgbaAlpha(obj.stroke);
        obj.set({ stroke: hexToRgba(value, alpha) });
        return true;
      }
      if (uiType === 'highlighter') {
        obj.set({ stroke: hexToRgba(value, 0.34) });
        return true;
      }
      if ((uiType === 'arrow' || uiType === 'doubleArrow') && typeof obj.getObjects === 'function') {
        const children = obj.getObjects();
        if (children[0]) children[0].set({ stroke: value });
        for (let i = 1; i < children.length; i++) {
          if (children[i]) children[i].set({ fill: value, stroke: value });
        }
        obj.dirty = true;
        return true;
      }
      if ((uiType === 'pin' || uiType === 'stamp') && typeof obj.getObjects === 'function') {
        const children = obj.getObjects();
        if (children[0]) children[0].set({ fill: hexToRgba(value, 0.2), stroke: hexToRgba(value, 0.52) });
        if (children[1]) children[1].set({ fill: value });
        if (children[2]) children[2].set({ fill: getContrastColor(value) });
        obj.dirty = true;
        return true;
      }
      return false;
    }

    if (key === 'strokeWidth') {
      const sw = clamp(Number(value) || 4, 1, 24);
      if (CLOSED_SHAPE_TOOLS.includes(uiType) || uiType === 'line' || uiType === 'pen') {
        const style = inferStrokeStyleFromDash(obj);
        obj.set({
          strokeWidth: sw,
          strokeDashArray: getStrokeDashArray(style, sw)
        });
        return true;
      }
      if (uiType === 'marker') {
        const actualSw = Math.max(8, sw * 1.8);
        const style = inferStrokeStyleFromDash(obj);
        obj.set({
          strokeWidth: actualSw,
          strokeDashArray: getStrokeDashArray(style, actualSw)
        });
        return true;
      }
      if (uiType === 'dashed') {
        obj.set({
          strokeWidth: sw,
          strokeDashArray: [sw * 2.8, sw * 1.8],
          hbStrokeStyle: 'dashed'
        });
        return true;
      }
      if (uiType === 'highlighter') {
        obj.set({ strokeWidth: Math.max(18, sw * 3.5) });
        return true;
      }
      if ((uiType === 'arrow' || uiType === 'doubleArrow') && typeof obj.getObjects === 'function') {
        const children = obj.getObjects();
        if (children[0]) {
          const style = obj.hbStrokeStyle || inferStrokeStyleFromDash(children[0]);
          children[0].set({
            strokeWidth: sw,
            strokeDashArray: getStrokeDashArray(style, sw)
          });
        }
        obj.dirty = true;
        return true;
      }
      return false;
    }

    if (key === 'strokeStyle') {
      const style = value || 'solid';
      if (CLOSED_SHAPE_TOOLS.includes(uiType) || uiType === 'line' || uiType === 'pen' || uiType === 'marker' || uiType === 'dashed') {
        const actualSw = obj.strokeWidth || 4;
        obj.set({
          strokeDashArray: getStrokeDashArray(style, actualSw),
          hbStrokeStyle: style
        });
        return true;
      }
      if ((uiType === 'arrow' || uiType === 'doubleArrow') && typeof obj.getObjects === 'function') {
        const children = obj.getObjects();
        if (children[0]) {
          const actualSw = children[0].strokeWidth || 4;
          children[0].set({
            strokeDashArray: getStrokeDashArray(style, actualSw)
          });
        }
        obj.set({ hbStrokeStyle: style });
        obj.dirty = true;
        return true;
      }
      return false;
    }

    if (key === 'fillMode') {
      if (CLOSED_SHAPE_TOOLS.includes(uiType)) {
        const strokeColor = obj.stroke || HB.state.toolOptions.color || '#D4AF37';
        obj.set({
          fill: getShapeFillValue(value, strokeColor),
          hbFillMode: value
        });
        return true;
      }
      return false;
    }

    if (key === 'fillEnabled') {
      if (CLOSED_SHAPE_TOOLS.includes(uiType)) {
        const strokeColor = obj.stroke || HB.state.toolOptions.color || '#D4AF37';
        const fm = value ? 'translucent' : 'none';
        obj.set({
          fill: getShapeFillValue(fm, strokeColor),
          hbFillMode: fm
        });
        return true;
      }
      return false;
    }

    if (uiType === 'text') {
      if (key === 'fontFamily') {
        const useRtl = isArabicFont(value) || /[\u0600-\u06FF]/.test(obj.text || '');
        obj.set({ fontFamily: value, direction: useRtl ? 'rtl' : 'ltr' });
        return true;
      }
      if (key === 'fontSize') {
        obj.set({ fontSize: clamp(Number(value) || 28, 12, 120) });
        return true;
      }
      if (key === 'fontBold') {
        obj.set({ fontWeight: value ? '700' : '400' });
        return true;
      }
      if (key === 'fontItalic') {
        obj.set({ fontStyle: value ? 'italic' : 'normal' });
        return true;
      }
      if (key === 'fontUnderline') {
        obj.set({ underline: !!value });
        return true;
      }
      if (key === 'textAlign') {
        obj.set({ textAlign: value });
        return true;
      }
      if (key === 'textBackdrop') {
        const col = obj.fill || HB.state.toolOptions.color || '#D4AF37';
        obj.set({
          hbBackdrop: !!value,
          backgroundColor: value ? getBackdropColor(col) : '',
          padding: value ? 8 : 4
        });
        return true;
      }
    }

    return false;
  }

  function updateToolOption(key, value, opts) {
    opts = opts || {};
    HB.state.toolOptions[key] = value;
    if (key === 'fillMode') {
      HB.state.toolOptions.fillEnabled = value !== 'none';
    } else if (key === 'fillEnabled') {
      HB.state.toolOptions.fillMode = value ? 'translucent' : 'none';
    }

    const canvas = getCanvas();
    const tool = HB.state.activeTool;
    if (canvas && BRUSH_TOOLS.includes(tool)) {
      configureBrushForTool(tool);
    }

    let modifiedSelection = false;
    if (canvas) {
      const activeObj = canvas.getActiveObject();
      if (activeObj) {
        if (activeObj.type === 'activeSelection') {
          activeObj.getObjects().forEach((child) => {
            if (applyOptionToSingleObject(child, key, value)) {
              modifiedSelection = true;
            }
          });
        } else {
          modifiedSelection = applyOptionToSingleObject(activeObj, key, value);
        }

        if (modifiedSelection) {
          activeObj.setCoords();
          canvas.requestRenderAll();
          if (!opts.skipHistory) {
            persistActiveSlide();
            captureHistory('Update Style');
            emitStepsChanged();
            HB.bus.emit('state:changed');
          }
        }
      }
    }

    syncSubbarUI();
    HB.bus.emit('tool:changed', {
      tool: HB.state.activeTool,
      options: HB.state.toolOptions
    });
  }

  function syncDockUI() {
    const activeTool = HB.state.activeTool;
    const isShapeActive = SHAPE_TOOLS.includes(activeTool);

    document.querySelectorAll('#floating-dock .dock-btn').forEach((btn) => {
      let isMatch = btn.dataset.tool === activeTool;
      if (btn.id === 'btn-shapes-popover') {
        isMatch = isShapeActive;
      } else if (btn.id === 'btn-stamps-popover') {
        isMatch = activeTool === 'stamp';
      }
      btn.classList.toggle('active', isMatch);
      btn.setAttribute('aria-pressed', isMatch ? 'true' : 'false');
    });

    const activeShape = isShapeActive ? activeTool : (HB.state.toolOptions.activeShape || 'rect');
    document.querySelectorAll('#popover-shapes .popover-tool-btn[data-shape]').forEach((btn) => {
      const match = btn.dataset.shape === activeShape;
      btn.classList.toggle('active', match);
      btn.setAttribute('aria-pressed', match ? 'true' : 'false');
    });

    const activeStamp = HB.state.toolOptions.activeStamp || 'check';
    document.querySelectorAll('#popover-stamps .popover-stamp-btn[data-stamp]').forEach((btn) => {
      const match = btn.dataset.stamp === activeStamp;
      btn.classList.toggle('active', match);
      btn.setAttribute('aria-pressed', match ? 'true' : 'false');
    });
  }

  function setGroupVisible(id, visible) {
    const el = document.getElementById(id);
    if (!el) return;
    el.classList.toggle('hidden', !visible);
  }

  function syncPresetsUI() {
    const opts = HB.state.toolOptions;
    const presets = getPenPresets();
    const activeIdx = clamp(parseInt(opts.activePresetIndex, 10) || 0, 0, presets.length - 1);

    document.querySelectorAll('#subbar-presets .preset-chip[data-preset]').forEach((chip) => {
      const idx = parseInt(chip.dataset.preset, 10);
      const preset = presets[idx];
      if (preset) {
        const dot = chip.querySelector('.preset-dot');
        if (dot) {
          dot.style.backgroundColor = colorToHex(preset.color);
        }
      }
      const isMatch = idx === activeIdx;
      chip.classList.toggle('active', isMatch);
      chip.setAttribute('aria-pressed', isMatch ? 'true' : 'false');
    });
  }

  function syncSubbarUI() {
    const subbar = document.getElementById('context-subbar');
    if (!subbar) return;

    const canvas = getCanvas();
    const hasSlides = (HB.state.slides || []).length > 0;
    const activeTool = HB.state.activeTool;
    const activeObj = canvas ? canvas.getActiveObject() : null;

    let effectiveType = null;
    if (activeTool !== 'select') {
      effectiveType = activeTool;
    } else if (activeObj) {
      effectiveType = getObjectTypeForUI(activeObj);
    }

    const hasActiveSelection = Boolean(activeObj);
    const canShow =
      hasSlides &&
      effectiveType &&
      effectiveType !== 'laser' &&
      effectiveType !== 'eraser' &&
      effectiveType !== 'hand';
    const shouldShow = Boolean(canShow && !subbarDismissed);

    subbar.classList.remove('hidden');
    subbar.classList.toggle('visible', shouldShow);
    subbar.setAttribute('aria-hidden', shouldShow ? 'false' : 'true');

    const reopenBtn = document.getElementById('btn-reopen-subbar');
    if (reopenBtn) {
      reopenBtn.classList.toggle('hidden', !(canShow && subbarDismissed));
      const reopenDot = document.getElementById('reopen-subbar-dot');
      if (reopenDot) {
        reopenDot.style.backgroundColor = colorToHex(HB.state.toolOptions.color);
      }
    }

    syncColorUI();
    syncPresetsUI();

    if (!shouldShow) {
      setGroupVisible('subbar-object-actions', false);
      setGroupVisible('subbar-delete-group', false);
      return;
    }

    const showPresets = BRUSH_TOOLS.includes(effectiveType) && !hasActiveSelection;
    const showColors = [
      'pen', 'marker', 'highlighter', 'dashed',
      'rect', 'ellipse', 'triangle', 'diamond', 'line', 'arrow', 'doubleArrow',
      'pin', 'stamp', 'text', 'multi'
    ].includes(effectiveType);
    const showStroke = [
      'pen', 'marker', 'highlighter', 'dashed',
      'rect', 'ellipse', 'triangle', 'diamond', 'line', 'arrow', 'doubleArrow',
      'pin', 'stamp', 'multi'
    ].includes(effectiveType);
    const showDash = [
      'pen', 'marker', 'dashed',
      'rect', 'ellipse', 'triangle', 'diamond', 'line', 'arrow', 'doubleArrow',
      'multi'
    ].includes(effectiveType);
    const showFill = CLOSED_SHAPE_TOOLS.includes(effectiveType);
    const showRedact = effectiveType === 'redact';
    const showSpotlight = effectiveType === 'spotlight';
    const showText = effectiveType === 'text';

    setGroupVisible('subbar-presets', showPresets);
    setGroupVisible('subbar-colors', showColors);
    setGroupVisible('subbar-stroke-group', showStroke);
    setGroupVisible('subbar-dash-group', showDash);
    setGroupVisible('subbar-fill-group', showFill);
    setGroupVisible('subbar-redact-group', showRedact);
    setGroupVisible('subbar-spotlight-group', showSpotlight);
    setGroupVisible('subbar-text-group', showText);
    setGroupVisible('subbar-object-actions', hasActiveSelection);
    setGroupVisible('subbar-delete-group', hasActiveSelection);

    const opts = HB.state.toolOptions;
    const sw = Math.round(Number(opts.strokeWidth) || 4);

    const strokeInput = document.getElementById('input-stroke-width');
    const strokeVal = document.getElementById('stroke-width-val');
    if (strokeInput) strokeInput.value = String(sw);
    if (strokeVal) strokeVal.textContent = sw + 'px';

    document.querySelectorAll('#subbar-stroke-group .stroke-preset-btn[data-width]').forEach((btn) => {
      const w = Number(btn.dataset.width);
      const match = w === sw;
      btn.classList.toggle('active', match);
      btn.setAttribute('aria-pressed', match ? 'true' : 'false');
    });

    const curDash = effectiveType === 'dashed' && !activeObj ? 'dashed' : (opts.strokeStyle || 'solid');
    const btnSolid = document.getElementById('btn-stroke-solid');
    const btnDashed = document.getElementById('btn-stroke-dashed');
    const btnDotted = document.getElementById('btn-stroke-dotted');
    if (btnSolid) btnSolid.classList.toggle('active', curDash === 'solid');
    if (btnDashed) btnDashed.classList.toggle('active', curDash === 'dashed');
    if (btnDotted) btnDotted.classList.toggle('active', curDash === 'dotted');

    const curFill = getFillMode(opts);
    const btnFillNone = document.getElementById('btn-fill-none');
    const btnFillTrans = document.getElementById('btn-fill-translucent');
    const btnFillSolid = document.getElementById('btn-fill-solid');
    if (btnFillNone) btnFillNone.classList.toggle('active', curFill === 'none');
    if (btnFillTrans) btnFillTrans.classList.toggle('active', curFill === 'translucent');
    if (btnFillSolid) btnFillSolid.classList.toggle('active', curFill === 'solid');

    const fillBtn = document.getElementById('btn-fill-toggle');
    if (fillBtn) {
      fillBtn.classList.toggle('active', curFill !== 'none');
      fillBtn.setAttribute('aria-pressed', curFill !== 'none' ? 'true' : 'false');
    }

    const redactStyle = opts.redactStyle || 'blur';
    const redactBlur = document.getElementById('btn-redact-blur');
    const redactPixelate = document.getElementById('btn-redact-pixelate');
    const redactSolid = document.getElementById('btn-redact-solid');
    if (redactBlur) redactBlur.classList.toggle('active', redactStyle === 'blur');
    if (redactPixelate) redactPixelate.classList.toggle('active', redactStyle === 'pixelate');
    if (redactSolid) redactSolid.classList.toggle('active', redactStyle === 'solid');

    const spRect = document.getElementById('btn-spotlight-rect');
    const spCircle = document.getElementById('btn-spotlight-circle');
    const spShape = HB.state.spotlight && HB.state.spotlight.shape;
    if (spRect) spRect.classList.toggle('active', spShape !== 'circle');
    if (spCircle) spCircle.classList.toggle('active', spShape === 'circle');

    const fontSel = document.getElementById('select-font-family');
    if (fontSel && opts.fontFamily) fontSel.value = opts.fontFamily;

    const fontSizeInput = document.getElementById('input-font-size');
    if (fontSizeInput) fontSizeInput.value = String(opts.fontSize || 28);

    const boldBtn = document.getElementById('btn-font-bold');
    const italicBtn = document.getElementById('btn-font-italic');
    const underlineBtn = document.getElementById('btn-font-underline');
    if (boldBtn) boldBtn.classList.toggle('active', !!opts.fontBold);
    if (italicBtn) italicBtn.classList.toggle('active', !!opts.fontItalic);
    if (underlineBtn) underlineBtn.classList.toggle('active', !!opts.fontUnderline);

    const alignRight = document.getElementById('btn-align-right');
    const alignCenter = document.getElementById('btn-align-center');
    const alignLeft = document.getElementById('btn-align-left');
    if (alignRight) alignRight.classList.toggle('active', opts.textAlign === 'right');
    if (alignCenter) alignCenter.classList.toggle('active', opts.textAlign === 'center');
    if (alignLeft) alignLeft.classList.toggle('active', opts.textAlign === 'left');

    const backdropBtn = document.getElementById('btn-text-backdrop');
    if (backdropBtn) backdropBtn.classList.toggle('active', !!opts.textBackdrop);
  }

  function applyPenPreset(index) {
    const presets = getPenPresets();
    const idx = clamp(parseInt(index, 10) || 0, 0, presets.length - 1);
    const preset = presets[idx];
    if (!preset) return;

    const opts = HB.state.toolOptions;
    opts.activePresetIndex = idx;
    opts.color = colorToHex(preset.color);
    opts.strokeWidth = clamp(Number(preset.strokeWidth) || 4, 1, 24);
    opts.opacity = clamp(preset.opacity === undefined ? 1 : Number(preset.opacity), 0.15, 1);
    opts.strokeStyle = preset.strokeStyle || 'solid';

    setTool(preset.tool || 'pen');
    HB.bus.emit('state:changed');
  }

  function saveCurrentToActivePreset() {
    const opts = HB.state.toolOptions;
    const presets = getPenPresets();
    const idx = clamp(parseInt(opts.activePresetIndex, 10) || 0, 0, presets.length - 1);
    const curTool = HB.state.activeTool;
    const drawTool = BRUSH_TOOLS.includes(curTool) ? curTool : (presets[idx].tool || 'pen');

    presets[idx] = {
      tool: drawTool,
      color: colorToHex(opts.color),
      strokeWidth: clamp(Number(opts.strokeWidth) || 4, 1, 24),
      opacity: getOpacityOption(),
      strokeStyle: opts.strokeStyle || 'solid'
    };

    syncPresetsUI();
    HB.bus.emit('state:changed');
    if (HB.ui && typeof HB.ui.toast === 'function') {
      const fallback = HB.state.lang === 'en' ? 'Pen preset saved' : 'تم حفظ الإعداد السريع';
      HB.ui.toast(t('toast_preset_saved', fallback), 'success');
    }
  }

  function wireDockAndSubbar() {
    if (dockWired) return;
    dockWired = true;

    // Dock buttons (clicking an already-active tool toggles the style sub-bar)
    const dock = document.getElementById('floating-dock');
    if (dock) {
      dock.addEventListener('click', (e) => {
        const trigger = e.target.closest('#btn-shapes-popover, #btn-stamps-popover');
        if (trigger) return;
        const btn = e.target.closest('.dock-btn');
        if (!btn || !btn.dataset.tool) return;
        const clickedTool = btn.dataset.tool;
        closeAllPopovers();
        if (
          clickedTool === HB.state.activeTool &&
          clickedTool !== 'select' &&
          clickedTool !== 'hand' &&
          clickedTool !== 'laser' &&
          clickedTool !== 'eraser'
        ) {
          subbarDismissed = !subbarDismissed;
          syncSubbarUI();
          return;
        }
        subbarDismissed = false;
        setTool(clickedTool);
      });
    }

    const btnCloseSubbar = document.getElementById('btn-close-subbar');
    if (btnCloseSubbar) {
      btnCloseSubbar.addEventListener('click', () => {
        subbarDismissed = true;
        closeAllPopovers();
        syncSubbarUI();
      });
    }

    const btnReopenSubbar = document.getElementById('btn-reopen-subbar');
    if (btnReopenSubbar) {
      btnReopenSubbar.addEventListener('click', () => {
        subbarDismissed = false;
        syncSubbarUI();
      });
    }

    // Popover triggers
    const btnShapesPopover = document.getElementById('btn-shapes-popover');
    if (btnShapesPopover) {
      btnShapesPopover.addEventListener('click', (e) => {
        e.stopPropagation();
        togglePopover('popover-shapes', 'btn-shapes-popover');
      });
    }

    const btnStampsPopover = document.getElementById('btn-stamps-popover');
    if (btnStampsPopover) {
      btnStampsPopover.addEventListener('click', (e) => {
        e.stopPropagation();
        togglePopover('popover-stamps', 'btn-stamps-popover');
      });
    }

    const btnOpenColorPopover = document.getElementById('btn-open-color-popover');
    if (btnOpenColorPopover) {
      btnOpenColorPopover.addEventListener('click', (e) => {
        e.stopPropagation();
        togglePopover('popover-colors', 'btn-open-color-popover');
      });
    }

    // Shapes popover selection
    const popoverShapes = document.getElementById('popover-shapes');
    if (popoverShapes) {
      popoverShapes.addEventListener('click', (e) => {
        e.stopPropagation();
        const btn = e.target.closest('.popover-tool-btn[data-shape]');
        if (!btn || !btn.dataset.shape) return;
        HB.state.toolOptions.activeShape = btn.dataset.shape;
        setTool(btn.dataset.shape);
        updateShapesPopoverButtonIcon(btn.dataset.shape);
        closeAllPopovers();
      });
    }

    // Stamps popover selection
    const popoverStamps = document.getElementById('popover-stamps');
    if (popoverStamps) {
      popoverStamps.addEventListener('click', (e) => {
        e.stopPropagation();
        const btn = e.target.closest('.popover-stamp-btn[data-stamp]');
        if (!btn || !btn.dataset.stamp) return;
        HB.state.toolOptions.activeStamp = btn.dataset.stamp;
        setTool('stamp');
        closeAllPopovers();
      });
    }

    // Color Studio popover controls
    const popoverColors = document.getElementById('popover-colors');
    if (popoverColors) {
      popoverColors.addEventListener('click', (e) => {
        e.stopPropagation();
        const sw = e.target.closest('.popover-swatch[data-color]');
        if (!sw || !sw.dataset.color) return;
        selectColor(sw.dataset.color);
      });
    }

    const hexInput = document.getElementById('input-hex-color');
    if (hexInput) {
      hexInput.addEventListener('input', (e) => {
        const parsed = normalizeHexInput(e.target.value);
        if (parsed) {
          selectColor(parsed, { skipHistory: true });
        }
      });
      const commitHex = () => {
        const parsed = normalizeHexInput(hexInput.value);
        if (parsed) {
          selectColor(parsed);
        } else {
          hexInput.value = colorToHex(HB.state.toolOptions.color);
        }
      };
      hexInput.addEventListener('change', commitHex);
      hexInput.addEventListener('blur', commitHex);
    }

    const opacityInput = document.getElementById('input-opacity');
    if (opacityInput) {
      const readOpacity = (el) => {
        const raw = parseFloat(el.value);
        const maxAttr = parseFloat(el.max);
        if (maxAttr > 1.5 || raw > 1) return clamp(raw / 100, 0.15, 1);
        return clamp(raw, 0.15, 1);
      };
      opacityInput.addEventListener('input', (e) => {
        updateToolOption('opacity', readOpacity(e.target), { skipHistory: true });
      });
      opacityInput.addEventListener('change', (e) => {
        updateToolOption('opacity', readOpacity(e.target));
      });
    }

    // Close popovers when clicking outside
    document.addEventListener('click', (e) => {
      if (
        e.target.closest('.studio-popover') ||
        e.target.closest('#btn-shapes-popover') ||
        e.target.closest('#btn-stamps-popover') ||
        e.target.closest('#btn-open-color-popover')
      ) {
        return;
      }
      closeAllPopovers();
    });

    // Sub-bar Pen Presets
    const presetsGroup = document.getElementById('subbar-presets');
    if (presetsGroup) {
      presetsGroup.addEventListener('click', (e) => {
        const chip = e.target.closest('.preset-chip[data-preset]');
        if (!chip) return;
        applyPenPreset(chip.dataset.preset);
      });
    }
    const btnSavePreset = document.getElementById('btn-save-preset');
    if (btnSavePreset) {
      btnSavePreset.addEventListener('click', () => {
        saveCurrentToActivePreset();
      });
    }

    // Color swatches in sub-bar
    const colorsGroup = document.getElementById('subbar-colors');
    if (colorsGroup) {
      colorsGroup.addEventListener('click', (e) => {
        const sw = e.target.closest('.color-swatch[data-color]');
        if (!sw || !sw.dataset.color) return;
        selectColor(sw.dataset.color);
      });
    }

    const customColor = document.getElementById('input-custom-color');
    if (customColor) {
      customColor.addEventListener('input', (e) => {
        selectColor(e.target.value, { skipHistory: true });
      });
      customColor.addEventListener('change', (e) => {
        selectColor(e.target.value);
      });
    }

    // Stroke width & preset dots
    const strokeGroup = document.getElementById('subbar-stroke-group');
    if (strokeGroup) {
      strokeGroup.addEventListener('click', (e) => {
        const presetBtn = e.target.closest('.stroke-preset-btn[data-width]');
        if (!presetBtn) return;
        const w = clamp(Number(presetBtn.dataset.width) || 4, 1, 24);
        updateToolOption('strokeWidth', w);
      });
    }

    const strokeInput = document.getElementById('input-stroke-width');
    if (strokeInput) {
      strokeInput.addEventListener('input', (e) => {
        updateToolOption('strokeWidth', Number(e.target.value), { skipHistory: true });
      });
      strokeInput.addEventListener('change', (e) => {
        updateToolOption('strokeWidth', Number(e.target.value));
      });
    }

    // Stroke dash style
    const dashGroup = document.getElementById('subbar-dash-group');
    if (dashGroup) {
      dashGroup.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-stroke-style]');
        if (!btn || !btn.dataset.strokeStyle) return;
        updateToolOption('strokeStyle', btn.dataset.strokeStyle);
      });
    }

    // Fill mode (plus legacy toggle fallback)
    const fillGroup = document.getElementById('subbar-fill-group');
    if (fillGroup) {
      fillGroup.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-fill-mode]');
        if (!btn || !btn.dataset.fillMode) return;
        updateToolOption('fillMode', btn.dataset.fillMode);
      });
    }
    const fillBtn = document.getElementById('btn-fill-toggle');
    if (fillBtn) {
      fillBtn.addEventListener('click', () => {
        const nextMode = getFillMode(HB.state.toolOptions) === 'none' ? 'translucent' : 'none';
        updateToolOption('fillMode', nextMode);
      });
    }

    // Redact style
    const redactBlur = document.getElementById('btn-redact-blur');
    const redactPixelate = document.getElementById('btn-redact-pixelate');
    const redactSolid = document.getElementById('btn-redact-solid');
    if (redactBlur) {
      redactBlur.addEventListener('click', () => updateToolOption('redactStyle', 'blur'));
    }
    if (redactPixelate) {
      redactPixelate.addEventListener('click', () => updateToolOption('redactStyle', 'pixelate'));
    }
    if (redactSolid) {
      redactSolid.addEventListener('click', () => updateToolOption('redactStyle', 'solid'));
    }

    // Spotlight controls
    const spRect = document.getElementById('btn-spotlight-rect');
    const spCircle = document.getElementById('btn-spotlight-circle');
    const spClose = document.getElementById('btn-spotlight-close');
    if (spRect) {
      spRect.addEventListener('click', () => {
        HB.state.spotlight.shape = 'rect';
        HB.state.spotlight.active = true;
        if (HB._studio.overlays && HB._studio.overlays.updateSpotlightDOM) {
          HB._studio.overlays.updateSpotlightDOM();
        }
        syncSubbarUI();
        HB.bus.emit('state:changed');
      });
    }
    if (spCircle) {
      spCircle.addEventListener('click', () => {
        HB.state.spotlight.shape = 'circle';
        HB.state.spotlight.active = true;
        if (HB._studio.overlays && HB._studio.overlays.updateSpotlightDOM) {
          HB._studio.overlays.updateSpotlightDOM();
        }
        syncSubbarUI();
        HB.bus.emit('state:changed');
      });
    }
    if (spClose) {
      spClose.addEventListener('click', () => {
        HB.state.spotlight.active = false;
        if (HB._studio.overlays && HB._studio.overlays.updateSpotlightDOM) {
          HB._studio.overlays.updateSpotlightDOM();
        }
        if (HB.state.activeTool === 'spotlight') {
          setTool('select');
        } else {
          syncSubbarUI();
        }
        HB.bus.emit('state:changed');
      });
    }

    // Text controls
    const fontSel = document.getElementById('select-font-family');
    if (fontSel) {
      fontSel.addEventListener('change', (e) => updateToolOption('fontFamily', e.target.value));
    }
    const fontSize = document.getElementById('input-font-size');
    if (fontSize) {
      fontSize.addEventListener('input', (e) => {
        updateToolOption('fontSize', Number(e.target.value), { skipHistory: true });
      });
      fontSize.addEventListener('change', (e) => {
        updateToolOption('fontSize', Number(e.target.value));
      });
    }
    const btnFontDec = document.getElementById('btn-font-dec');
    if (btnFontDec) {
      btnFontDec.addEventListener('click', () => {
        const cur = Number(HB.state.toolOptions.fontSize) || 28;
        updateToolOption('fontSize', clamp(cur - 4, 12, 120));
      });
    }
    const btnFontInc = document.getElementById('btn-font-inc');
    if (btnFontInc) {
      btnFontInc.addEventListener('click', () => {
        const cur = Number(HB.state.toolOptions.fontSize) || 28;
        updateToolOption('fontSize', clamp(cur + 4, 12, 120));
      });
    }

    const boldBtn = document.getElementById('btn-font-bold');
    if (boldBtn) {
      boldBtn.addEventListener('click', () => updateToolOption('fontBold', !HB.state.toolOptions.fontBold));
    }
    const italicBtn = document.getElementById('btn-font-italic');
    if (italicBtn) {
      italicBtn.addEventListener('click', () => updateToolOption('fontItalic', !HB.state.toolOptions.fontItalic));
    }
    const underlineBtn = document.getElementById('btn-font-underline');
    if (underlineBtn) {
      underlineBtn.addEventListener('click', () => updateToolOption('fontUnderline', !HB.state.toolOptions.fontUnderline));
    }
    const alignRight = document.getElementById('btn-align-right');
    const alignCenter = document.getElementById('btn-align-center');
    const alignLeft = document.getElementById('btn-align-left');
    if (alignRight) alignRight.addEventListener('click', () => updateToolOption('textAlign', 'right'));
    if (alignCenter) alignCenter.addEventListener('click', () => updateToolOption('textAlign', 'center'));
    if (alignLeft) alignLeft.addEventListener('click', () => updateToolOption('textAlign', 'left'));

    const backdropBtn = document.getElementById('btn-text-backdrop');
    if (backdropBtn) {
      backdropBtn.addEventListener('click', () => updateToolOption('textBackdrop', !HB.state.toolOptions.textBackdrop));
    }

    // Selected object quick actions
    const btnObjDuplicate = document.getElementById('btn-obj-duplicate');
    if (btnObjDuplicate) {
      btnObjDuplicate.addEventListener('click', () => {
        duplicateSelectedObjects();
      });
    }
    const btnObjFront = document.getElementById('btn-obj-front');
    if (btnObjFront) {
      btnObjFront.addEventListener('click', () => {
        bringSelectedForward();
      });
    }
    const btnObjBack = document.getElementById('btn-obj-back');
    if (btnObjBack) {
      btnObjBack.addEventListener('click', () => {
        sendSelectedBackward();
      });
    }

    const btnDeleteSelected = document.getElementById('btn-delete-selected');
    if (btnDeleteSelected) {
      btnDeleteSelected.addEventListener('click', () => {
        deleteSelectedObjects();
      });
    }

    // Stage zoom buttons
    const btnZoomOut = document.getElementById('btn-zoom-out');
    const btnZoomIn = document.getElementById('btn-zoom-in');
    const btnZoomFit = document.getElementById('btn-zoom-fit');
    if (btnZoomOut) {
      btnZoomOut.addEventListener('click', () => {
        if (HB.canvas && HB.canvas.setZoom) HB.canvas.setZoom((HB.state.zoom || 1) / 1.2);
      });
    }
    if (btnZoomIn) {
      btnZoomIn.addEventListener('click', () => {
        if (HB.canvas && HB.canvas.setZoom) HB.canvas.setZoom((HB.state.zoom || 1) * 1.2);
      });
    }
    if (btnZoomFit) {
      btnZoomFit.addEventListener('click', () => {
        if (HB.canvas && HB.canvas.fitToScreen) HB.canvas.fitToScreen();
      });
    }

    updateShapesPopoverButtonIcon(HB.state.toolOptions.activeShape || 'rect');
    renderRecentColors();
  }

  HB._studio.tools = {
    initEvents: initEvents,
    wireDockAndSubbar: wireDockAndSubbar,
    setTool: setTool,
    applyToolToCanvas: applyToolToCanvas,
    updateToolOption: updateToolOption,
    syncDockUI: syncDockUI,
    syncSubbarUI: syncSubbarUI,
    syncOptionsFromObject: syncOptionsFromObject,
    cancelActiveGesture: cancelActiveGesture,
    duplicateSelected: duplicateSelectedObjects,
    closeAllPopovers: closeAllPopovers,
    tagObject: tagObject,
    getDefaultLabel: getDefaultLabel
  };
})(window.HB);
