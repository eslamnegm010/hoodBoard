(function(HB) {
  'use strict';

  HB._studio = HB._studio || {};

  const MAX_LOGICAL_DIM = 1920;
  const MIN_ZOOM = 0.25;
  const MAX_ZOOM = 4.0;

  let canvas = null;
  let viewportEl = null;
  let stackEl = null;

  let baseW = 1280;
  let baseH = 720;
  let fitScale = 1;

  let loadedSlideId = null;
  let loadToken = 0;
  let activeSlideBgImg = null;
  const imageCache = new Map();

  let isInternalSync = false;
  let isSpaceDown = false;
  let isPanning = false;
  let panLast = { x: 0, y: 0 };
  let handPointerId = null;

  let isMultiTouchActive = false;
  let wasDrawingBeforeMultiTouch = false;
  let pinchState = null;
  let pinchRafPending = false;
  let committedZoom = 1;
  let lastViewportInnerW = 0;
  let lastViewportInnerH = 0;
  let singleTouchStart = null;
  let tapGesture = null;

  let resizeObserver = null;
  let initialized = false;

  const TAP_MAX_DURATION_MS = 260;
  const TAP_MAX_MOVE_PX = 14;

  // =========================================================================
  // Utilities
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

  function captureHistory(label) {
    if (HB.history && typeof HB.history.captureSnapshot === 'function') {
      HB.history.captureSnapshot(label);
    }
  }

  function debounce(fn, delay) {
    let timer = null;
    return function() {
      const args = arguments;
      clearTimeout(timer);
      timer = setTimeout(() => fn.apply(null, args), delay);
    };
  }

  function isEditableTarget(el) {
    if (!el) return false;
    const tag = el.tagName;
    return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || el.isContentEditable;
  }

  function getActiveSlide() {
    const slides = HB.state.slides;
    if (!Array.isArray(slides) || slides.length === 0) return null;
    const idx = clamp(HB.state.activeSlideIndex, 0, slides.length - 1);
    return slides[idx] || null;
  }

  function computeLogicalSize(natW, natH) {
    const w = Math.max(1, natW || 1280);
    const h = Math.max(1, natH || 720);
    const maxDim = Math.max(w, h);
    const scale = maxDim > MAX_LOGICAL_DIM ? (MAX_LOGICAL_DIM / maxDim) : 1;
    return {
      baseW: Math.round(w * scale),
      baseH: Math.round(h * scale)
    };
  }

  function loadImageElement(src) {
    if (!src) return Promise.reject(new Error('Missing image source'));
    const cached = imageCache.get(src);
    if (cached && cached.complete && cached.naturalWidth > 0) {
      return Promise.resolve(cached);
    }
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => {
        if (imageCache.size > 40) {
          const firstKey = imageCache.keys().next().value;
          imageCache.delete(firstKey);
        }
        imageCache.set(src, img);
        resolve(img);
      };
      img.onerror = (err) => reject(err);
      img.src = src;
    });
  }

  function emitStepsChanged(slideIndex) {
    const idx = typeof slideIndex === 'number' ? slideIndex : HB.state.activeSlideIndex;
    HB.bus.emit('steps:updated', { slideIndex: idx });
  }

  // =========================================================================
  // Layout, Zoom & Pan
  // =========================================================================

  function getViewportMetrics() {
    if (!viewportEl) {
      const w = window.innerWidth || 800;
      const h = window.innerHeight || 600;
      return {
        vw: w,
        vh: h,
        padLeft: 16,
        padRight: 16,
        padTop: 16,
        padBottom: 16,
        innerW: Math.max(120, w - 32),
        innerH: Math.max(120, h - 32),
        centerX: w / 2,
        centerY: h / 2
      };
    }

    const rect = viewportEl.getBoundingClientRect();
    const cs = window.getComputedStyle ? window.getComputedStyle(viewportEl) : null;
    const padLeft = cs ? (parseFloat(cs.paddingLeft) || 0) : 0;
    const padRight = cs ? (parseFloat(cs.paddingRight) || 0) : 0;
    const padTop = cs ? (parseFloat(cs.paddingTop) || 0) : 0;
    const padBottom = cs ? (parseFloat(cs.paddingBottom) || 0) : 0;

    const vw = viewportEl.clientWidth || rect.width || window.innerWidth || 800;
    const vh = viewportEl.clientHeight || rect.height || window.innerHeight || 600;
    const innerW = Math.max(120, vw - padLeft - padRight);
    const innerH = Math.max(120, vh - padTop - padBottom);

    return {
      vw: vw,
      vh: vh,
      padLeft: padLeft,
      padRight: padRight,
      padTop: padTop,
      padBottom: padBottom,
      innerW: innerW,
      innerH: innerH,
      centerX: rect.left + padLeft + innerW / 2,
      centerY: rect.top + padTop + innerH / 2
    };
  }

  function applyStackTransform(liveScale) {
    if (!stackEl) return;
    const pan = HB.state.pan || { x: 0, y: 0 };
    if (typeof liveScale === 'number' && Math.abs(liveScale - 1) > 0.0005) {
      stackEl.style.transform = 'translate3d(' + pan.x + 'px, ' + pan.y + 'px, 0) scale(' + liveScale + ')';
    } else {
      stackEl.style.transform = 'translate3d(' + pan.x + 'px, ' + pan.y + 'px, 0)';
    }
  }

  function updateZoomLabel() {
    const label = document.getElementById('zoom-label');
    if (label) {
      label.textContent = Math.round((HB.state.zoom || 1) * 100) + '%';
    }
  }

  function fitAndResizeCanvas() {
    if (!canvas || !viewportEl || !stackEl) return;

    const metrics = getViewportMetrics();
    lastViewportInnerW = metrics.innerW;
    lastViewportInnerH = metrics.innerH;

    fitScale = Math.min(metrics.innerW / baseW, metrics.innerH / baseH);
    const zoom = clamp(HB.state.zoom || 1, MIN_ZOOM, MAX_ZOOM);
    HB.state.zoom = zoom;
    committedZoom = zoom;

    const totalZoom = fitScale * zoom;
    const displayW = Math.max(1, Math.round(baseW * totalZoom));
    const displayH = Math.max(1, Math.round(baseH * totalZoom));

    stackEl.style.width = displayW + 'px';
    stackEl.style.height = displayH + 'px';

    canvas.setDimensions({ width: displayW, height: displayH });
    canvas.setZoom(totalZoom);
    canvas.calcOffset();
    canvas.requestRenderAll();

    if (HB._studio.overlays && typeof HB._studio.overlays.resizeLaserOverlay === 'function') {
      HB._studio.overlays.resizeLaserOverlay(displayW, displayH);
    }

    applyStackTransform(1);
    updateZoomLabel();

    if (HB._studio.overlays && typeof HB._studio.overlays.updateSpotlightDOM === 'function') {
      HB._studio.overlays.updateSpotlightDOM();
    }
  }

  function setZoom(newZoom) {
    HB.state.zoom = clamp(Number(newZoom) || 1, MIN_ZOOM, MAX_ZOOM);
    fitAndResizeCanvas();
  }

  function fitToScreen() {
    HB.state.zoom = 1;
    HB.state.pan = { x: 0, y: 0 };
    fitAndResizeCanvas();
  }

  // =========================================================================
  // Fabric Defaults & Persistence
  // =========================================================================

  function isCoarsePointer() {
    return !!(window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
  }

  function applyFabricControlDefaults() {
    const coarse = isCoarsePointer();
    fabric.Object.prototype.set({
      cornerColor: '#D4AF37',
      cornerStrokeColor: '#0E1015',
      borderColor: '#D4AF37',
      cornerStyle: 'circle',
      cornerSize: coarse ? 15 : 9,
      touchCornerSize: coarse ? 36 : 24,
      transparentCorners: false,
      padding: coarse ? 8 : 4,
      borderScaleFactor: 1.5
    });
  }

  function syncSlideStepsFromCanvas(slide) {
    if (!slide || !canvas) return;
    const getLabel = (HB._studio.tools && HB._studio.tools.getDefaultLabel)
      ? HB._studio.tools.getDefaultLabel
      : (type) => type;
    const objs = canvas.getObjects();
    slide.steps = objs.map((obj) => ({
      id: obj.hbId,
      type: obj.hbType || 'shape',
      label: obj.hbLabel || getLabel(obj.hbType || 'shape'),
      visible: !obj.hbHidden
    }));
  }

  function persistSlideById(slideId) {
    if (!canvas || !slideId) return;
    const slide = (HB.state.slides || []).find((s) => s.id === slideId);
    if (!slide) return;
    const serialized = canvas.getObjects().map((o) => o.toObject(HB.FABRIC_PROPS));
    slide.fabricJson = { objects: serialized };
    syncSlideStepsFromCanvas(slide);
  }

  function persistActiveSlide() {
    const slide = getActiveSlide();
    if (!slide || !canvas) return;
    loadedSlideId = slide.id;
    persistSlideById(slide.id);
  }

  // =========================================================================
  // Slide Loading
  // =========================================================================

  async function loadSlide(index, opts) {
    opts = opts || {};
    const token = ++loadToken;

    if (HB.timeline && typeof HB.timeline.stopReplayAndRestore === 'function') {
      HB.timeline.stopReplayAndRestore();
    }

    const slides = HB.state.slides || [];
    if (slides.length === 0) {
      loadedSlideId = null;
      activeSlideBgImg = null;
      if (canvas) {
        isInternalSync = true;
        canvas.discardActiveObject();
        canvas.getObjects().slice().forEach((o) => canvas.remove(o));
        canvas.setBackgroundImage(null, canvas.renderAll.bind(canvas));
        isInternalSync = false;
      }
      baseW = 1280;
      baseH = 720;
      fitAndResizeCanvas();
      if (HB._studio.overlays) {
        if (HB._studio.overlays.clearLaser) HB._studio.overlays.clearLaser();
        if (HB._studio.overlays.updateSpotlightDOM) HB._studio.overlays.updateSpotlightDOM();
      }
      if (HB._studio.tools && HB._studio.tools.syncSubbarUI) {
        HB._studio.tools.syncSubbarUI();
      }
      emitStepsChanged(-1);
      return;
    }

    const targetIdx = clamp(index, 0, slides.length - 1);
    const targetSlide = slides[targetIdx];

    if (!opts.skipPersist && loadedSlideId && loadedSlideId !== targetSlide.id) {
      persistSlideById(loadedSlideId);
    }

    HB.state.activeSlideIndex = targetIdx;
    loadedSlideId = targetSlide.id;

    let img;
    try {
      img = await loadImageElement(targetSlide.imageDataUrl);
    } catch (err) {
      console.error('[HB.canvas] Failed to load slide image:', err);
      if (HB.ui && HB.ui.toast) {
        HB.ui.toast(t('toast_image_error', 'Failed to load slide image'), 'error');
      }
      return;
    }

    if (token !== loadToken) return;

    activeSlideBgImg = img;
    const natW = img.naturalWidth || targetSlide.width || 1280;
    const natH = img.naturalHeight || targetSlide.height || 720;
    targetSlide.width = natW;
    targetSlide.height = natH;

    const dims = computeLogicalSize(natW, natH);
    baseW = dims.baseW;
    baseH = dims.baseH;

    if (!opts.preserveZoom) {
      HB.state.zoom = 1;
      HB.state.pan = { x: 0, y: 0 };
    }

    isInternalSync = true;
    canvas.discardActiveObject();
    canvas.getObjects().slice().forEach((o) => canvas.remove(o));

    fitAndResizeCanvas();

    const bgImg = new fabric.Image(img, {
      originX: 'left',
      originY: 'top',
      left: 0,
      top: 0,
      scaleX: baseW / natW,
      scaleY: baseH / natH,
      selectable: false,
      evented: false
    });
    canvas.setBackgroundImage(bgImg, () => {
      if (token === loadToken) canvas.requestRenderAll();
    });

    const jsonObjs = targetSlide.fabricJson && Array.isArray(targetSlide.fabricJson.objects)
      ? targetSlide.fabricJson.objects
      : [];

    if (jsonObjs.length > 0) {
      await new Promise((resolve) => {
        fabric.util.enlivenObjects(jsonObjs, (objects) => {
          if (token !== loadToken) return resolve();
          const tool = HB.state.activeTool;
          const isSelect = tool === 'select';
          const isEraserTool = tool === 'eraser';
          objects.forEach((obj) => {
            obj.visible = !obj.hbHidden;
            obj.selectable = isSelect;
            obj.evented = isSelect || isEraserTool;
            obj.setCoords();
            canvas.add(obj);
          });
          resolve();
        });
      });
    }

    if (token !== loadToken) return;

    isInternalSync = false;
    syncSlideStepsFromCanvas(targetSlide);
    if (HB._studio.tools && HB._studio.tools.applyToolToCanvas) {
      HB._studio.tools.applyToolToCanvas(HB.state.activeTool);
    }
    canvas.requestRenderAll();

    if (HB._studio.overlays) {
      if (HB._studio.overlays.clearLaser) HB._studio.overlays.clearLaser();
      if (HB._studio.overlays.updateSpotlightDOM) HB._studio.overlays.updateSpotlightDOM();
    }
    if (HB._studio.tools && HB._studio.tools.syncSubbarUI) {
      HB._studio.tools.syncSubbarUI();
    }

    if (!opts.fromHistory && HB.history && typeof HB.history.syncBaseline === 'function') {
      HB.history.syncBaseline();
    }

    emitStepsChanged(targetIdx);
    HB.bus.emit('slide:changed', { index: targetIdx, slide: targetSlide });
    HB.bus.emit('selection:changed', { obj: null });
  }

  // =========================================================================
  // Viewport Pan, Zoom, Space-Pan & Resize Handling
  // =========================================================================

  function initViewportPanZoomKeyboard() {
    if (!viewportEl) return;

    // Ctrl/Cmd + Wheel zoom
    viewportEl.addEventListener('wheel', (e) => {
      if (!(e.ctrlKey || e.metaKey)) return;
      e.preventDefault();

      const factor = e.deltaY < 0 ? 1.12 : 1 / 1.12;
      const oldZoom = HB.state.zoom || 1;
      const newZoom = clamp(oldZoom * factor, MIN_ZOOM, MAX_ZOOM);
      if (newZoom === oldZoom) return;

      const metrics = getViewportMetrics();
      const mx = e.clientX - metrics.centerX;
      const my = e.clientY - metrics.centerY;
      const pan = HB.state.pan || { x: 0, y: 0 };
      const ratio = newZoom / oldZoom;

      HB.state.pan = {
        x: Math.round(mx - (mx - pan.x) * ratio),
        y: Math.round(my - (my - pan.y) * ratio)
      };
      setZoom(newZoom);
    }, { passive: false });

    // Space + Drag or Middle-mouse Drag Panning (capture phase)
    viewportEl.addEventListener('mousedown', (e) => {
      if (e.button === 1 || (isSpaceDown && e.button === 0)) {
        e.preventDefault();
        e.stopPropagation();
        isPanning = true;
        panLast = { x: e.clientX, y: e.clientY };
        viewportEl.style.cursor = 'grabbing';
      }
    }, true);

    window.addEventListener('mousemove', (e) => {
      if (!isPanning || handPointerId !== null) return;
      const dx = e.clientX - panLast.x;
      const dy = e.clientY - panLast.y;
      panLast = { x: e.clientX, y: e.clientY };
      HB.state.pan.x += dx;
      HB.state.pan.y += dy;
      applyStackTransform();
    });

    window.addEventListener('mouseup', () => {
      if (!isPanning || handPointerId !== null) return;
      isPanning = false;
      viewportEl.style.cursor = (isSpaceDown || HB.state.activeTool === 'hand') ? 'grab' : '';
    });

    // Hand tool Pointer Events (1-finger / left-click / stylus drag panning)
    viewportEl.addEventListener('pointerdown', (e) => {
      if (HB.state.activeTool !== 'hand' || isSpaceDown || isMultiTouchActive) return;
      if (!e.isPrimary) return;
      if (e.pointerType === 'mouse' && e.button !== 0) return;

      e.preventDefault();
      e.stopPropagation();
      isPanning = true;
      handPointerId = e.pointerId;
      panLast = { x: e.clientX, y: e.clientY };
      viewportEl.style.cursor = 'grabbing';
      if (canvas && canvas.upperCanvasEl) {
        canvas.upperCanvasEl.style.cursor = 'grabbing';
      }
      if (viewportEl.setPointerCapture) {
        try { viewportEl.setPointerCapture(e.pointerId); } catch (_) {}
      }
    }, true);

    window.addEventListener('pointermove', (e) => {
      if (!isPanning || handPointerId === null || e.pointerId !== handPointerId) return;
      if (isMultiTouchActive) {
        isPanning = false;
        handPointerId = null;
        return;
      }
      e.preventDefault();
      const dx = e.clientX - panLast.x;
      const dy = e.clientY - panLast.y;
      panLast = { x: e.clientX, y: e.clientY };
      HB.state.pan.x += dx;
      HB.state.pan.y += dy;
      applyStackTransform();
    });

    const endHandPan = (e) => {
      if (handPointerId === null) return;
      if (e && typeof e.pointerId === 'number' && e.pointerId !== handPointerId) return;
      if (viewportEl && viewportEl.releasePointerCapture) {
        try {
          if (viewportEl.hasPointerCapture && viewportEl.hasPointerCapture(handPointerId)) {
            viewportEl.releasePointerCapture(handPointerId);
          }
        } catch (_) {}
      }
      isPanning = false;
      handPointerId = null;
      const isHand = HB.state.activeTool === 'hand';
      const nextCursor = (isSpaceDown || isHand) ? 'grab' : '';
      viewportEl.style.cursor = nextCursor;
      if (canvas && canvas.upperCanvasEl && isHand) {
        canvas.upperCanvasEl.style.cursor = 'grab';
      }
    };

    window.addEventListener('pointerup', endHandPan);
    window.addEventListener('pointercancel', endHandPan);

    window.addEventListener('keydown', (e) => {
      const activeObj = canvas ? canvas.getActiveObject() : null;
      const isEditingText = !!(activeObj && activeObj.isEditing);
      if (isEditableTarget(document.activeElement) || isEditingText) return;

      if (e.code === 'Space' && !isSpaceDown) {
        e.preventDefault();
        isSpaceDown = true;
        viewportEl.style.cursor = 'grab';
        if (canvas) {
          canvas.isDrawingMode = false;
          canvas.selection = false;
          canvas.defaultCursor = 'grab';
        }
      }
    });

    window.addEventListener('keyup', (e) => {
      if (e.code === 'Space' && isSpaceDown) {
        isSpaceDown = false;
        isPanning = false;
        handPointerId = null;
        viewportEl.style.cursor = HB.state.activeTool === 'hand' ? 'grab' : '';
        if (HB._studio.tools && HB._studio.tools.applyToolToCanvas) {
          HB._studio.tools.applyToolToCanvas(HB.state.activeTool);
        }
      }
    });

    window.addEventListener('blur', () => {
      if (isSpaceDown || isPanning || handPointerId !== null) {
        isSpaceDown = false;
        isPanning = false;
        handPointerId = null;
        viewportEl.style.cursor = HB.state.activeTool === 'hand' ? 'grab' : '';
        if (HB._studio.tools && HB._studio.tools.applyToolToCanvas) {
          HB._studio.tools.applyToolToCanvas(HB.state.activeTool);
        }
      }
    });

    // Resize handling (only refit when viewport dimensions truly changed and not actively pinching)
    const debouncedResize = debounce(() => {
      if (pinchState) return;
      if (HB.state.viewMode !== 'focus' || (HB.state.slides || []).length === 0) return;
      const metrics = getViewportMetrics();
      if (
        Math.abs(metrics.innerW - lastViewportInnerW) < 2 &&
        Math.abs(metrics.innerH - lastViewportInnerH) < 2
      ) {
        return;
      }
      fitAndResizeCanvas();
    }, 60);

    window.addEventListener('resize', debouncedResize);

    if (typeof ResizeObserver === 'function') {
      resizeObserver = new ResizeObserver(debouncedResize);
      resizeObserver.observe(viewportEl);
    }

    initMultiTouchGestures();
  }

  function cancelActiveCanvasGesture() {
    if (!canvas) return;
    if (handPointerId !== null) {
      isPanning = false;
      handPointerId = null;
    }
    if (canvas.isDrawingMode) {
      wasDrawingBeforeMultiTouch = true;
      canvas.isDrawingMode = false;
    }
    if (canvas._isCurrentlyDrawing) {
      canvas._isCurrentlyDrawing = false;
      if (canvas.freeDrawingBrush && Array.isArray(canvas.freeDrawingBrush._points)) {
        canvas.freeDrawingBrush._points.length = 0;
      }
      if (canvas.contextTop) {
        canvas.clearContext(canvas.contextTop);
      }
    }
    if (HB._studio.tools && typeof HB._studio.tools.cancelActiveGesture === 'function') {
      HB._studio.tools.cancelActiveGesture();
    }
    canvas.requestRenderAll();
  }

  function restoreDrawingModeAfterMultiTouch() {
    if (!wasDrawingBeforeMultiTouch) return;
    wasDrawingBeforeMultiTouch = false;
    if (!canvas || isSpaceDown) return;
    const tool = HB.state.activeTool;
    const isBrush = tool === 'pen' || tool === 'marker' || tool === 'highlighter' || tool === 'dashed';
    canvas.isDrawingMode = isBrush;
  }

  function schedulePinchFrame() {
    if (pinchRafPending) return;
    pinchRafPending = true;
    requestAnimationFrame(() => {
      pinchRafPending = false;
      if (!pinchState) return;
      const baseCommitted = committedZoom || 1;
      const liveScale = (HB.state.zoom || 1) / baseCommitted;
      applyStackTransform(liveScale);
      updateZoomLabel();
    });
  }

  function commitPinchZoom() {
    if (!pinchState) return;
    const hadZoomOrPanChange = pinchState.changed;
    pinchState = null;
    if (hadZoomOrPanChange) {
      fitAndResizeCanvas();
    } else {
      applyStackTransform(1);
    }
  }

  function initPinchState(touches) {
    if (!stackEl || touches.length < 2) return;
    const t0 = touches[0];
    const t1 = touches[1];
    const dist = Math.hypot(t1.clientX - t0.clientX, t1.clientY - t0.clientY);
    const midX = (t0.clientX + t1.clientX) / 2;
    const midY = (t0.clientY + t1.clientY) / 2;
    const startPanX = (HB.state.pan && HB.state.pan.x) || 0;
    const startPanY = (HB.state.pan && HB.state.pan.y) || 0;
    const metrics = getViewportMetrics();

    pinchState = {
      startDist: dist,
      startZoom: HB.state.zoom || 1,
      startPanX: startPanX,
      startPanY: startPanY,
      startMidX: midX,
      startMidY: midY,
      originX: metrics.centerX,
      originY: metrics.centerY,
      changed: false
    };
  }

  function recordTapTouches(touches) {
    if (!tapGesture) return;
    for (let i = 0; i < touches.length; i++) {
      const t = touches[i];
      if (!tapGesture.startPoints.has(t.identifier)) {
        tapGesture.startPoints.set(t.identifier, { x: t.clientX, y: t.clientY });
      }
    }
  }

  function validateTapMovement(touchList) {
    if (!tapGesture || tapGesture.invalid) return;
    for (let i = 0; i < touchList.length; i++) {
      const t = touchList[i];
      const start = tapGesture.startPoints.get(t.identifier);
      if (!start) continue;
      if (Math.hypot(t.clientX - start.x, t.clientY - start.y) >= TAP_MAX_MOVE_PX) {
        tapGesture.invalid = true;
        return;
      }
    }
  }

  function initMultiTouchGestures() {
    if (!viewportEl) return;
    viewportEl.style.touchAction = 'none';

    viewportEl.addEventListener('touchstart', (e) => {
      if (HB.state.viewMode !== 'focus' || (HB.state.slides || []).length === 0) return;

      const count = e.touches.length;
      const now = performance.now();

      if (count === 1) {
        const t0 = e.touches[0];
        singleTouchStart = {
          id: t0.identifier,
          time: now,
          x: t0.clientX,
          y: t0.clientY,
          moved: false
        };
        return;
      }

      if (count >= 2) {
        e.preventDefault();
        isMultiTouchActive = true;
        cancelActiveCanvasGesture();

        if (count === 2) {
          initPinchState(e.touches);
          const fromRecentSingle = singleTouchStart &&
            !singleTouchStart.moved &&
            (now - singleTouchStart.time) <= 140;

          if (!tapGesture) {
            tapGesture = {
              count: 2,
              startTime: fromRecentSingle ? singleTouchStart.time : now,
              startPoints: new Map(),
              invalid: !!(singleTouchStart && !fromRecentSingle)
            };
            if (singleTouchStart && fromRecentSingle) {
              tapGesture.startPoints.set(singleTouchStart.id, {
                x: singleTouchStart.x,
                y: singleTouchStart.y
              });
            }
          }
          recordTapTouches(e.touches);
        } else if (count === 3) {
          pinchState = null;
          if (!tapGesture) {
            tapGesture = {
              count: 3,
              startTime: now,
              startPoints: new Map(),
              invalid: false
            };
          } else if ((now - tapGesture.startTime) <= 150 && !tapGesture.invalid) {
            tapGesture.count = 3;
          } else {
            tapGesture.invalid = true;
          }
          recordTapTouches(e.touches);
        } else if (tapGesture) {
          tapGesture.invalid = true;
        }
      }
    }, { passive: false });

    viewportEl.addEventListener('touchmove', (e) => {
      if (HB.state.viewMode !== 'focus' || (HB.state.slides || []).length === 0) return;

      if (e.touches.length === 1 && singleTouchStart && !isMultiTouchActive) {
        const t0 = e.touches[0];
        if (t0.identifier === singleTouchStart.id) {
          if (Math.hypot(t0.clientX - singleTouchStart.x, t0.clientY - singleTouchStart.y) >= TAP_MAX_MOVE_PX) {
            singleTouchStart.moved = true;
          }
        }
        return;
      }

      if (isMultiTouchActive || e.touches.length >= 2) {
        e.preventDefault();
        validateTapMovement(e.touches);

        if (e.touches.length === 2 && pinchState) {
          const t0 = e.touches[0];
          const t1 = e.touches[1];
          const curDist = Math.hypot(t1.clientX - t0.clientX, t1.clientY - t0.clientY);
          const curMidX = (t0.clientX + t1.clientX) / 2;
          const curMidY = (t0.clientY + t1.clientY) / 2;

          const scaleFactor = pinchState.startDist > 4 ? (curDist / pinchState.startDist) : 1;
          const newZoom = clamp(pinchState.startZoom * scaleFactor, MIN_ZOOM, MAX_ZOOM);
          const ratio = newZoom / pinchState.startZoom;

          const startOffsetX = pinchState.startMidX - pinchState.originX;
          const startOffsetY = pinchState.startMidY - pinchState.originY;

          HB.state.zoom = newZoom;
          HB.state.pan = {
            x: Math.round(curMidX - pinchState.originX - (startOffsetX - pinchState.startPanX) * ratio),
            y: Math.round(curMidY - pinchState.originY - (startOffsetY - pinchState.startPanY) * ratio)
          };
          pinchState.changed = true;

          schedulePinchFrame();
        }
      }
    }, { passive: false });

    const handleTouchEndOrCancel = (e) => {
      if (e.type === 'touchcancel' && tapGesture) {
        tapGesture.invalid = true;
      } else {
        validateTapMovement(e.changedTouches);
      }

      if (e.touches.length < 2 && pinchState) {
        commitPinchZoom();
      }

      if (e.touches.length === 0) {
        const completedTap = tapGesture;
        const wasMulti = isMultiTouchActive;

        tapGesture = null;
        singleTouchStart = null;
        isMultiTouchActive = false;
        commitPinchZoom();

        restoreDrawingModeAfterMultiTouch();

        if (
          wasMulti &&
          completedTap &&
          !completedTap.invalid &&
          (performance.now() - completedTap.startTime) <= TAP_MAX_DURATION_MS
        ) {
          if (completedTap.count === 2 && HB.history && typeof HB.history.undo === 'function') {
            HB.history.undo();
          } else if (completedTap.count === 3 && HB.history && typeof HB.history.redo === 'function') {
            HB.history.redo();
          }
        }
      } else if (isMultiTouchActive) {
        e.preventDefault();
      }
    };

    viewportEl.addEventListener('touchend', handleTouchEndOrCancel, { passive: false });
    viewportEl.addEventListener('touchcancel', handleTouchEndOrCancel, { passive: false });
  }

  // =========================================================================
  // Step Management & Offscreen Renderer
  // =========================================================================

  function selectStepById(stepId) {
    if (!canvas || !stepId) return;
    const obj = canvas.getObjects().find((o) => o.hbId === stepId);
    if (!obj) return;

    if (HB.state.activeTool !== 'select' && HB._studio.tools && HB._studio.tools.setTool) {
      HB._studio.tools.setTool('select');
    }
    if (!obj.visible) return;

    obj.set({ selectable: true, evented: true });
    canvas.setActiveObject(obj);
    canvas.requestRenderAll();
    if (HB._studio.tools) {
      if (HB._studio.tools.syncOptionsFromObject) HB._studio.tools.syncOptionsFromObject(obj);
      if (HB._studio.tools.syncSubbarUI) HB._studio.tools.syncSubbarUI();
    }
    HB.bus.emit('selection:changed', { obj: obj });
  }

  function toggleStepVisibility(stepId) {
    if (!canvas || !stepId) return;
    const obj = canvas.getObjects().find((o) => o.hbId === stepId);
    if (!obj) return;

    obj.hbHidden = !obj.hbHidden;
    obj.visible = !obj.hbHidden;
    if (obj.hbHidden && canvas.getActiveObject() === obj) {
      canvas.discardActiveObject();
    }
    canvas.requestRenderAll();

    persistActiveSlide();
    captureHistory('Toggle Visibility');
    emitStepsChanged();
    HB.bus.emit('state:changed');
  }

  function deleteStepById(stepId) {
    if (!canvas || !stepId) return;
    const obj = canvas.getObjects().find((o) => o.hbId === stepId);
    if (!obj) return;

    if (canvas.getActiveObject() === obj) {
      canvas.discardActiveObject();
    }
    isInternalSync = true;
    canvas.remove(obj);
    isInternalSync = false;
    canvas.requestRenderAll();

    persistActiveSlide();
    captureHistory('Delete Step');
    emitStepsChanged();
    HB.bus.emit('selection:changed', { obj: null });
    HB.bus.emit('state:changed');
  }

  function reorderSteps(fromIdx, toIdx) {
    if (!canvas) return;
    const objs = canvas.getObjects();
    if (fromIdx < 0 || fromIdx >= objs.length || toIdx < 0 || toIdx >= objs.length || fromIdx === toIdx) {
      return;
    }
    const obj = objs[fromIdx];
    canvas.moveTo(obj, toIdx);
    canvas.requestRenderAll();

    persistActiveSlide();
    captureHistory('Reorder Steps');
    emitStepsChanged();
    HB.bus.emit('state:changed');
  }

  function resetCurrentSlide() {
    const slide = getActiveSlide();
    if (!slide || !canvas) return;

    if (HB.timeline && typeof HB.timeline.stopReplayAndRestore === 'function') {
      HB.timeline.stopReplayAndRestore();
    }

    isInternalSync = true;
    canvas.discardActiveObject();
    canvas.getObjects().slice().forEach((o) => canvas.remove(o));
    isInternalSync = false;

    slide.fabricJson = { objects: [] };
    slide.steps = [];
    slide.pinCounter = 0;

    canvas.requestRenderAll();
    captureHistory('Reset Slide');
    emitStepsChanged();
    HB.bus.emit('selection:changed', { obj: null });
    HB.bus.emit('state:changed');
  }

  function resetAllSlides() {
    if (HB.timeline && typeof HB.timeline.stopReplayAndRestore === 'function') {
      HB.timeline.stopReplayAndRestore();
    }

    (HB.state.slides || []).forEach((s) => {
      s.fabricJson = { objects: [] };
      s.steps = [];
      s.pinCounter = 0;
    });

    if (canvas) {
      isInternalSync = true;
      canvas.discardActiveObject();
      canvas.getObjects().slice().forEach((o) => canvas.remove(o));
      isInternalSync = false;
      canvas.requestRenderAll();
    }

    captureHistory('Reset All Slides');
    emitStepsChanged();
    HB.bus.emit('slides:updated');
    HB.bus.emit('selection:changed', { obj: null });
    HB.bus.emit('state:changed');
  }

  function getFabricCanvas() {
    return canvas;
  }

  async function renderSlideToDataURL(slide, multiplier) {
    if (!slide || !slide.imageDataUrl) return '';
    const mult = clamp(Number(multiplier) || 1, 0.2, 4);

    if (canvas && slide === getActiveSlide()) {
      persistActiveSlide();
    }

    const img = await loadImageElement(slide.imageDataUrl);
    const natW = img.naturalWidth || slide.width || 1280;
    const natH = img.naturalHeight || slide.height || 720;
    const dims = computeLogicalSize(natW, natH);

    const staticCanvas = new fabric.StaticCanvas(null, {
      width: dims.baseW,
      height: dims.baseH,
      enableRetinaScaling: false,
      renderOnAddRemove: false
    });

    try {
      const bg = new fabric.Image(img, {
        originX: 'left',
        originY: 'top',
        left: 0,
        top: 0,
        scaleX: dims.baseW / natW,
        scaleY: dims.baseH / natH
      });
      await new Promise((resolve) => {
        staticCanvas.setBackgroundImage(bg, resolve);
      });

      const rawObjs = slide.fabricJson && Array.isArray(slide.fabricJson.objects)
        ? slide.fabricJson.objects.filter((o) => !o.hbHidden)
        : [];

      if (rawObjs.length > 0) {
        await new Promise((resolve) => {
          fabric.util.enlivenObjects(rawObjs, (enlivened) => {
            enlivened.forEach((obj) => {
              obj.visible = true;
              staticCanvas.add(obj);
            });
            resolve();
          });
        });
      }

      staticCanvas.renderAll();
      return staticCanvas.toDataURL({
        format: 'png',
        multiplier: mult
      });
    } finally {
      staticCanvas.dispose();
    }
  }

  // =========================================================================
  // Initialization & Internal Bridge
  // =========================================================================

  function init() {
    if (initialized) return;
    initialized = true;

    viewportEl = document.getElementById('canvas-viewport');
    stackEl = document.getElementById('canvas-stack');

    applyFabricControlDefaults();

    canvas = new fabric.Canvas('fabric-canvas', {
      preserveObjectStacking: true,
      enableRetinaScaling: true,
      selection: true,
      uniformScaling: false
    });

    if (HB._studio.overlays && typeof HB._studio.overlays.init === 'function') {
      HB._studio.overlays.init();
    }
    if (HB._studio.tools && typeof HB._studio.tools.initEvents === 'function') {
      HB._studio.tools.initEvents();
    }
    if (HB._studio.tools && typeof HB._studio.tools.wireDockAndSubbar === 'function') {
      HB._studio.tools.wireDockAndSubbar();
    }

    initViewportPanZoomKeyboard();

    if (HB._studio.tools) {
      if (typeof HB._studio.tools.syncDockUI === 'function') HB._studio.tools.syncDockUI();
      if (typeof HB._studio.tools.syncSubbarUI === 'function') HB._studio.tools.syncSubbarUI();
    }

    HB.bus.on('view:changed', () => {
      if (HB.state.viewMode === 'focus' && (HB.state.slides || []).length > 0) {
        requestAnimationFrame(() => {
          setTimeout(fitAndResizeCanvas, 40);
        });
      }
    });

    HB.bus.on('slides:updated', () => {
      if (HB._studio.tools && typeof HB._studio.tools.syncSubbarUI === 'function') {
        HB._studio.tools.syncSubbarUI();
      }
    });

    HB.bus.on('lang:changed', () => {
      if (HB._studio.tools && typeof HB._studio.tools.syncSubbarUI === 'function') {
        HB._studio.tools.syncSubbarUI();
      }
    });

    HB.bus.on('tool:changed', (payload) => {
      if (!viewportEl) return;
      const activeTool = (payload && payload.tool) || HB.state.activeTool;
      viewportEl.style.cursor = (activeTool === 'hand' || isSpaceDown) ? 'grab' : '';
    });

    // Smooth re-fit on tablet/mobile Portrait <-> Landscape rotation
    const handleOrientationRefit = () => {
      if (HB.state.viewMode !== 'focus' || (HB.state.slides || []).length === 0) return;
      setTimeout(() => {
        fitAndResizeCanvas();
      }, 120);
      setTimeout(() => {
        fitAndResizeCanvas();
      }, 340);
    };
    window.addEventListener('orientationchange', handleOrientationRefit);
    if (window.visualViewport && typeof window.visualViewport.addEventListener === 'function') {
      window.visualViewport.addEventListener('resize', () => {
        if (pinchState) return;
        if (HB.state.viewMode === 'focus' && (HB.state.slides || []).length > 0) {
          requestAnimationFrame(() => {
            if (pinchState) return;
            const metrics = getViewportMetrics();
            if (
              Math.abs(metrics.innerW - lastViewportInnerW) >= 2 ||
              Math.abs(metrics.innerH - lastViewportInnerH) >= 2
            ) {
              fitAndResizeCanvas();
            }
          });
        }
      });
    }
  }

  Object.assign(HB._studio, {
    getCanvas: function() { return canvas; },
    getViewportEl: function() { return viewportEl; },
    getStackEl: function() { return stackEl; },
    getActiveSlide: getActiveSlide,
    getActiveSlideBgImg: function() { return activeSlideBgImg; },
    getLogicalSize: function() { return { baseW: baseW, baseH: baseH }; },
    isSpaceDown: function() { return isSpaceDown; },
    isPanning: function() { return isPanning; },
    isMultiTouch: function() { return isMultiTouchActive; },
    isInternalSync: function() { return isInternalSync; },
    setInternalSync: function(val) { isInternalSync = !!val; },
    persistActiveSlide: persistActiveSlide,
    captureHistory: captureHistory,
    syncSlideStepsFromCanvas: syncSlideStepsFromCanvas,
    emitStepsChanged: emitStepsChanged
  });

  HB.canvas = {
    init: init,
    loadSlide: loadSlide,
    persistActiveSlide: persistActiveSlide,
    setTool: function(toolName) {
      if (HB._studio.tools && typeof HB._studio.tools.setTool === 'function') {
        HB._studio.tools.setTool(toolName);
      }
    },
    updateToolOption: function(key, value, opts) {
      if (HB._studio.tools && typeof HB._studio.tools.updateToolOption === 'function') {
        HB._studio.tools.updateToolOption(key, value, opts);
      }
    },
    setZoom: setZoom,
    fitToScreen: fitToScreen,
    selectStepById: selectStepById,
    toggleStepVisibility: toggleStepVisibility,
    deleteStepById: deleteStepById,
    reorderSteps: reorderSteps,
    resetCurrentSlide: resetCurrentSlide,
    resetAllSlides: resetAllSlides,
    getFabricCanvas: getFabricCanvas,
    renderSlideToDataURL: renderSlideToDataURL,
    duplicateSelected: function() {
      if (HB._studio.tools && typeof HB._studio.tools.duplicateSelected === 'function') {
        return HB._studio.tools.duplicateSelected();
      }
      return false;
    }
  };
})(window.HB);
