(function(HB) {
  'use strict';

  HB._studio = HB._studio || {};

  const LASER_TTL_MS = 1500;

  let laserCanvas = null;
  let laserCtx = null;
  let spotlightEl = null;
  let spotlightWinEl = null;
  let spotlightHandleEl = null;

  let laserPoints = [];
  let laserStrokeId = 0;
  let isLaserDown = false;
  let laserPointerId = null;
  let laserHoverNorm = null;
  let laserRafId = null;

  let spotlightDragMode = null; // 'move' | 'resize' | null
  let spotlightPointerId = null;
  let spotlightCaptureEl = null;
  let spotlightDragStart = null;
  let spotlightOrig = null;

  let laserEventsBound = false;

  function clamp(val, min, max) {
    return Math.max(min, Math.min(max, val));
  }

  function isCoarsePointer() {
    return !!(window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
  }

  function isSpaceDown() {
    return !!(HB._studio && typeof HB._studio.isSpaceDown === 'function' && HB._studio.isSpaceDown());
  }

  function getStackEl() {
    if (HB._studio && typeof HB._studio.getStackEl === 'function') {
      const el = HB._studio.getStackEl();
      if (el) return el;
    }
    return document.getElementById('canvas-stack');
  }

  // =========================================================================
  // Laser Pointer Overlay
  // =========================================================================

  function resizeLaserOverlay(displayW, displayH) {
    if (!laserCanvas) {
      laserCanvas = document.getElementById('laser-canvas');
    }
    if (!laserCanvas) return;
    if (!laserCtx) {
      laserCtx = laserCanvas.getContext('2d');
    }
    if (!laserCtx) return;

    const dpr = window.devicePixelRatio || 1;
    laserCanvas.style.width = displayW + 'px';
    laserCanvas.style.height = displayH + 'px';
    laserCanvas.width = Math.max(1, Math.round(displayW * dpr));
    laserCanvas.height = Math.max(1, Math.round(displayH * dpr));
    laserCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function setLaserActive(isLaser) {
    if (!laserCanvas) {
      laserCanvas = document.getElementById('laser-canvas');
    }
    if (!laserCanvas) return;
    laserCanvas.style.pointerEvents = isLaser ? 'auto' : 'none';
    laserCanvas.style.touchAction = 'none';
    laserCanvas.style.cursor = isLaser ? 'crosshair' : 'default';
    if (!isLaser) {
      isLaserDown = false;
      laserPointerId = null;
      laserHoverNorm = null;
    }
  }

  function clearLaser() {
    laserPoints = [];
    isLaserDown = false;
    laserPointerId = null;
    laserHoverNorm = null;
    if (laserRafId) {
      cancelAnimationFrame(laserRafId);
      laserRafId = null;
    }
    if (laserCtx && laserCanvas) {
      const w = parseFloat(laserCanvas.style.width) || laserCanvas.width;
      const h = parseFloat(laserCanvas.style.height) || laserCanvas.height;
      laserCtx.clearRect(0, 0, w, h);
    }
  }

  function getLaserNormPoint(e) {
    if (!laserCanvas) return { x: 0, y: 0 };
    const rect = laserCanvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return { x: 0, y: 0 };
    return {
      x: clamp((e.clientX - rect.left) / rect.width, 0, 1),
      y: clamp((e.clientY - rect.top) / rect.height, 0, 1)
    };
  }

  function ensureLaserLoop() {
    if (laserRafId !== null) return;
    laserRafId = requestAnimationFrame(renderLaserFrame);
  }

  function renderLaserFrame() {
    laserRafId = null;
    if (!laserCtx || !laserCanvas) return;

    const w = parseFloat(laserCanvas.style.width) || 0;
    const h = parseFloat(laserCanvas.style.height) || 0;
    laserCtx.clearRect(0, 0, w, h);

    const now = performance.now();
    laserPoints = laserPoints.filter((p) => (now - p.t) < LASER_TTL_MS);

    if (laserPoints.length > 1) {
      laserCtx.save();
      laserCtx.lineCap = 'round';
      laserCtx.lineJoin = 'round';

      for (let i = 1; i < laserPoints.length; i++) {
        const p0 = laserPoints[i - 1];
        const p1 = laserPoints[i];
        if (p0.sid !== p1.sid) continue;

        const age = now - p1.t;
        const alpha = clamp(1 - age / LASER_TTL_MS, 0, 1);
        if (alpha <= 0) continue;

        const x0 = p0.x * w;
        const y0 = p0.y * h;
        const x1 = p1.x * w;
        const y1 = p1.y * h;

        // Outer crimson/amber glow
        laserCtx.beginPath();
        laserCtx.moveTo(x0, y0);
        laserCtx.lineTo(x1, y1);
        laserCtx.strokeStyle = 'rgba(239, 68, 68, ' + (alpha * 0.55).toFixed(3) + ')';
        laserCtx.lineWidth = 4 + 10 * alpha;
        laserCtx.shadowColor = '#EF4444';
        laserCtx.shadowBlur = 16 * alpha;
        laserCtx.stroke();

        // Bright core
        laserCtx.beginPath();
        laserCtx.moveTo(x0, y0);
        laserCtx.lineTo(x1, y1);
        laserCtx.strokeStyle = 'rgba(255, 245, 214, ' + (alpha * 0.95).toFixed(3) + ')';
        laserCtx.lineWidth = 1.5 + 3 * alpha;
        laserCtx.shadowColor = '#D4AF37';
        laserCtx.shadowBlur = 8 * alpha;
        laserCtx.stroke();
      }
      laserCtx.restore();
    }

    // Active tip or hover pointer dot
    const tip = isLaserDown && laserPoints.length
      ? laserPoints[laserPoints.length - 1]
      : (HB.state.activeTool === 'laser' ? laserHoverNorm : null);

    if (tip && w > 0 && h > 0) {
      const tx = tip.x * w;
      const ty = tip.y * h;
      laserCtx.save();
      laserCtx.beginPath();
      laserCtx.arc(tx, ty, isLaserDown ? 6 : 4.5, 0, Math.PI * 2);
      laserCtx.fillStyle = '#FFFFFF';
      laserCtx.shadowColor = '#EF4444';
      laserCtx.shadowBlur = isLaserDown ? 18 : 12;
      laserCtx.fill();

      laserCtx.beginPath();
      laserCtx.arc(tx, ty, isLaserDown ? 10 : 7, 0, Math.PI * 2);
      laserCtx.strokeStyle = 'rgba(239, 68, 68, 0.7)';
      laserCtx.lineWidth = 2;
      laserCtx.stroke();
      laserCtx.restore();
    }

    if (laserPoints.length > 0 || (HB.state.activeTool === 'laser' && laserHoverNorm)) {
      ensureLaserLoop();
    }
  }

  function initLaserEvents() {
    if (!laserCanvas || laserEventsBound) return;
    laserEventsBound = true;
    laserCtx = laserCanvas.getContext('2d');
    laserCanvas.style.touchAction = 'none';

    laserCanvas.addEventListener('pointerdown', (e) => {
      if (HB.state.activeTool !== 'laser' || isSpaceDown()) return;
      if (!e.isPrimary || e.button !== 0) return;
      e.preventDefault();
      isLaserDown = true;
      laserPointerId = e.pointerId;
      laserStrokeId++;
      if (laserCanvas.setPointerCapture) {
        try { laserCanvas.setPointerCapture(e.pointerId); } catch (_) {}
      }
      const pt = getLaserNormPoint(e);
      laserHoverNorm = pt;
      laserPoints.push({ x: pt.x, y: pt.y, t: performance.now(), sid: laserStrokeId });
      ensureLaserLoop();
    });

    laserCanvas.addEventListener('pointermove', (e) => {
      if (HB.state.activeTool !== 'laser') return;
      if (isLaserDown && laserPointerId !== null && e.pointerId !== laserPointerId) return;
      if (!isLaserDown && e.isPrimary === false) return;
      const pt = getLaserNormPoint(e);
      laserHoverNorm = pt;
      if (isLaserDown) {
        e.preventDefault();
        laserPoints.push({ x: pt.x, y: pt.y, t: performance.now(), sid: laserStrokeId });
      }
      ensureLaserLoop();
    });

    const stopLaser = (e) => {
      if (laserPointerId !== null && e && typeof e.pointerId === 'number' && e.pointerId !== laserPointerId) {
        return;
      }
      if (laserCanvas.releasePointerCapture && laserPointerId !== null) {
        try {
          if (laserCanvas.hasPointerCapture && laserCanvas.hasPointerCapture(laserPointerId)) {
            laserCanvas.releasePointerCapture(laserPointerId);
          }
        } catch (_) {}
      }
      isLaserDown = false;
      laserPointerId = null;
    };
    laserCanvas.addEventListener('pointerup', stopLaser);
    laserCanvas.addEventListener('pointercancel', stopLaser);
    laserCanvas.addEventListener('pointerleave', (e) => {
      if (isLaserDown && laserPointerId !== null && e.pointerId === laserPointerId) return;
      if (!e.isPrimary) return;
      isLaserDown = false;
      laserPointerId = null;
      laserHoverNorm = null;
    });
  }

  // =========================================================================
  // Spotlight / Focus Curtain Overlay
  // =========================================================================

  function startSpotlightDrag(mode, captureEl, e) {
    if (HB.state.activeTool !== 'spotlight' || isSpaceDown()) return;
    if (!e.isPrimary || e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();

    spotlightDragMode = mode;
    spotlightPointerId = e.pointerId;
    spotlightCaptureEl = captureEl;
    spotlightDragStart = { x: e.clientX, y: e.clientY };
    spotlightOrig = Object.assign({}, HB.state.spotlight);

    if (captureEl && captureEl.setPointerCapture) {
      try { captureEl.setPointerCapture(e.pointerId); } catch (_) {}
    }
  }

  function handleSpotlightPointerMove(e) {
    if (!spotlightDragMode || e.pointerId !== spotlightPointerId) return;
    const stackEl = getStackEl();
    if (!stackEl) return;
    const rect = stackEl.getBoundingClientRect();
    if (!rect.width || !rect.height) return;

    e.preventDefault();
    const dx = (e.clientX - spotlightDragStart.x) / rect.width;
    const dy = (e.clientY - spotlightDragStart.y) / rect.height;
    const sp = HB.state.spotlight;

    if (spotlightDragMode === 'move') {
      sp.x = clamp(spotlightOrig.x + dx, 0, 1 - spotlightOrig.w);
      sp.y = clamp(spotlightOrig.y + dy, 0, 1 - spotlightOrig.h);
    } else if (spotlightDragMode === 'resize') {
      sp.w = clamp(spotlightOrig.w + dx, 0.08, 1 - spotlightOrig.x);
      sp.h = clamp(spotlightOrig.h + dy, 0.08, 1 - spotlightOrig.y);
    }
    updateSpotlightDOM();
  }

  function handleSpotlightPointerEnd(e) {
    if (!spotlightDragMode) return;
    if (e && typeof e.pointerId === 'number' && spotlightPointerId !== null && e.pointerId !== spotlightPointerId) {
      return;
    }
    if (spotlightCaptureEl && spotlightPointerId !== null && spotlightCaptureEl.releasePointerCapture) {
      try {
        if (spotlightCaptureEl.hasPointerCapture && spotlightCaptureEl.hasPointerCapture(spotlightPointerId)) {
          spotlightCaptureEl.releasePointerCapture(spotlightPointerId);
        }
      } catch (_) {}
    }
    spotlightDragMode = null;
    spotlightPointerId = null;
    spotlightCaptureEl = null;
    spotlightDragStart = null;
    spotlightOrig = null;
    HB.bus.emit('state:changed');
  }

  function applySpotlightHandleStyle() {
    if (!spotlightHandleEl) return;
    const coarse = isCoarsePointer();
    if (coarse) {
      Object.assign(spotlightHandleEl.style, {
        width: '22px',
        height: '22px',
        padding: '11px',
        boxSizing: 'content-box',
        background: 'rgba(212, 175, 55, 0.18)',
        border: '1px solid rgba(212, 175, 55, 0.35)',
        boxShadow: 'none'
      });
      if (!spotlightHandleEl.firstElementChild) {
        const core = document.createElement('span');
        Object.assign(core.style, {
          display: 'block',
          width: '22px',
          height: '22px',
          borderRadius: '50%',
          background: '#D4AF37',
          border: '2px solid #0E1015',
          boxSizing: 'border-box',
          boxShadow: '0 2px 6px rgba(0, 0, 0, 0.55)',
          pointerEvents: 'none'
        });
        spotlightHandleEl.appendChild(core);
      }
    } else {
      spotlightHandleEl.innerHTML = '';
      Object.assign(spotlightHandleEl.style, {
        width: '14px',
        height: '14px',
        padding: '0',
        boxSizing: 'border-box',
        background: '#D4AF37',
        border: '2px solid #0E1015',
        boxShadow: '0 2px 6px rgba(0, 0, 0, 0.55)'
      });
    }
  }

  function ensureSpotlightDOM() {
    if (!spotlightEl) return;
    spotlightEl.style.touchAction = 'none';

    if (!spotlightWinEl) {
      spotlightEl.innerHTML = '';
      spotlightEl.style.direction = 'ltr';
      spotlightEl.style.overflow = 'hidden';

      spotlightWinEl = document.createElement('div');
      spotlightWinEl.className = 'hb-spotlight-window';
      Object.assign(spotlightWinEl.style, {
        position: 'absolute',
        boxSizing: 'border-box',
        boxShadow: '0 0 0 9999px rgba(5, 7, 11, 0.72)',
        border: '1.5px solid rgba(212, 175, 55, 0.82)',
        transition: 'border-radius 150ms ease',
        touchAction: 'none'
      });

      spotlightHandleEl = document.createElement('div');
      spotlightHandleEl.className = 'hb-spotlight-handle';
      Object.assign(spotlightHandleEl.style, {
        position: 'absolute',
        borderRadius: '50%',
        cursor: 'nwse-resize',
        zIndex: '2',
        touchAction: 'none'
      });
      applySpotlightHandleStyle();

      spotlightWinEl.appendChild(spotlightHandleEl);
      spotlightEl.appendChild(spotlightWinEl);

      spotlightWinEl.addEventListener('pointerdown', (e) => {
        if (e.target === spotlightHandleEl || spotlightHandleEl.contains(e.target)) return;
        startSpotlightDrag('move', spotlightWinEl, e);
      });

      spotlightHandleEl.addEventListener('pointerdown', (e) => {
        startSpotlightDrag('resize', spotlightHandleEl, e);
      });

      [spotlightWinEl, spotlightHandleEl].forEach((el) => {
        el.addEventListener('pointermove', (e) => {
          if (!spotlightDragMode || e.pointerId !== spotlightPointerId) return;
          e.stopPropagation();
          handleSpotlightPointerMove(e);
        });
        el.addEventListener('pointerup', (e) => {
          if (!spotlightDragMode || e.pointerId !== spotlightPointerId) return;
          e.stopPropagation();
          handleSpotlightPointerEnd(e);
        });
        el.addEventListener('pointercancel', (e) => {
          if (!spotlightDragMode || e.pointerId !== spotlightPointerId) return;
          e.stopPropagation();
          handleSpotlightPointerEnd(e);
        });
      });

      window.addEventListener('pointermove', handleSpotlightPointerMove);
      window.addEventListener('pointerup', handleSpotlightPointerEnd);
      window.addEventListener('pointercancel', handleSpotlightPointerEnd);
    }
  }

  function updateSpotlightDOM() {
    if (!spotlightEl) {
      spotlightEl = document.getElementById('spotlight-layer');
    }
    if (!spotlightEl) return;

    const sp = HB.state.spotlight;
    const active = !!(sp && sp.active && (HB.state.slides || []).length > 0);
    spotlightEl.classList.toggle('hidden', !active);
    if (!active) return;

    ensureSpotlightDOM();
    applySpotlightHandleStyle();

    const isSpotlightTool = HB.state.activeTool === 'spotlight';
    spotlightEl.style.pointerEvents = 'none';
    spotlightWinEl.style.pointerEvents = isSpotlightTool ? 'auto' : 'none';
    spotlightWinEl.style.cursor = isSpotlightTool ? 'move' : 'default';
    spotlightHandleEl.style.display = isSpotlightTool ? 'block' : 'none';

    spotlightWinEl.style.left = (sp.x * 100) + '%';
    spotlightWinEl.style.top = (sp.y * 100) + '%';
    spotlightWinEl.style.width = (sp.w * 100) + '%';
    spotlightWinEl.style.height = (sp.h * 100) + '%';

    const isCircle = sp.shape === 'circle';
    spotlightWinEl.style.borderRadius = isCircle ? '50%' : '12px';
    if (isCircle) {
      spotlightHandleEl.style.right = '12%';
      spotlightHandleEl.style.bottom = '12%';
      spotlightHandleEl.style.transform = 'translate(50%, 50%)';
    } else {
      const offset = isCoarsePointer() ? '-23px' : '-7px';
      spotlightHandleEl.style.right = offset;
      spotlightHandleEl.style.bottom = offset;
      spotlightHandleEl.style.transform = 'none';
    }
  }

  function init() {
    laserCanvas = document.getElementById('laser-canvas');
    spotlightEl = document.getElementById('spotlight-layer');
    initLaserEvents();
    updateSpotlightDOM();
  }

  HB._studio.overlays = {
    init: init,
    clearLaser: clearLaser,
    updateSpotlightDOM: updateSpotlightDOM,
    resizeLaserOverlay: resizeLaserOverlay,
    setLaserActive: setLaserActive
  };
})(window.HB);
