/* ===== history.js ===== */
(function(HB) {
  'use strict';

  /**
   * HB.history — Lightweight Undo / Redo manager (max 60 entries).
   *
   * Uses a baseline-diff snapshot pattern (`lastCommittedState`):
   * - `captureSnapshot(label)` works seamlessly whether callers invoke it AFTER
   *   a mutation (`add-step`, `deleteStepById`, `reorderSteps`, `toggleStepVisibility`)
   *   OR right BEFORE a mutation (`resetCurrentSlide`, `resetAllSlides`, `loadSnapshot`)
   *   followed by `steps:updated` / `slides:updated`.
   * - Only `{ id, fabricJson, steps, pinCounter }` are deep-cloned and serialized.
   *   Heavy `imageDataUrl` strings are never cloned so history stays instant and low-memory.
   */

  const MAX_HISTORY = 60;
  const PENDING_TTL_MS = 3000;

  let undoStack = [];
  let redoStack = [];
  let lastCommittedState = null;
  let _isCapturing = false;
  let _isRestoring = false;
  let _pendingPreMutation = null;

  function tr(key, arFallback, enFallback) {
    if (HB.i18n && typeof HB.i18n.t === 'function') {
      const val = HB.i18n.t(key);
      if (val && val !== key) return val;
    }
    return HB.state && HB.state.lang === 'en' ? enFallback : arFallback;
  }

  function deepClone(val) {
    if (val === null || val === undefined) return val;
    if (typeof structuredClone === 'function') {
      try {
        return structuredClone(val);
      } catch (_) {
        // Fallback below
      }
    }
    return JSON.parse(JSON.stringify(val));
  }

  function clampSlideIndex(index, slides) {
    if (!Array.isArray(slides) || slides.length === 0) return 0;
    const n = Number(index);
    if (!Number.isFinite(n)) return 0;
    return Math.max(0, Math.min(Math.floor(n), slides.length - 1));
  }

  function persistActiveSlideSafely() {
    if (HB.canvas && typeof HB.canvas.persistActiveSlide === 'function') {
      try {
        HB.canvas.persistActiveSlide();
      } catch (err) {
        console.warn('[HB.history] persistActiveSlide failed:', err);
      }
    }
  }

  function reloadActiveSlideSafely(targetIndex) {
    if (!HB.canvas) return;
    if (typeof HB.canvas.reloadActiveAnnotations === 'function') {
      HB.state.activeSlideIndex = targetIndex;
      HB.canvas.reloadActiveAnnotations();
      return;
    }
    if (typeof HB.canvas.loadSlide === 'function') {
      const origPersist = HB.canvas.persistActiveSlide;
      HB.canvas.persistActiveSlide = function() {};
      try {
        HB.state.activeSlideIndex = targetIndex;
        HB.canvas.loadSlide(targetIndex, { skipPersist: true, fromHistory: true });
      } finally {
        HB.canvas.persistActiveSlide = origPersist;
      }
    }
  }

  function buildSlideStates(slides) {
    if (!Array.isArray(slides)) return [];
    return slides.map(function(s) {
      return {
        id: String(s.id),
        fabricJson: s.fabricJson ? deepClone(s.fabricJson) : null,
        steps: Array.isArray(s.steps) ? deepClone(s.steps) : [],
        pinCounter: Number(s.pinCounter) || 0
      };
    });
  }

  function buildSlideMetaRefs(slides) {
    const refs = {};
    if (!Array.isArray(slides)) return refs;
    for (let i = 0; i < slides.length; i++) {
      const s = slides[i];
      if (!s || !s.id) continue;
      // Store string reference only — never clone or stringify imageDataUrl
      refs[s.id] = {
        id: String(s.id),
        name: s.name || ('Slide ' + (i + 1)),
        imageDataUrl: s.imageDataUrl || '',
        width: s.width || 1280,
        height: s.height || 720
      };
    }
    return refs;
  }

  function buildCurrentSnapshot(label) {
    const slides = Array.isArray(HB.state.slides) ? HB.state.slides : [];
    const activeIndex = clampSlideIndex(HB.state.activeSlideIndex, slides);
    const activeSlide = slides[activeIndex];
    const slideStates = buildSlideStates(slides);
    const slideOrder = slides.map(function(s) { return String(s.id); });

    return {
      label: label || 'edit',
      activeSlideIndex: activeIndex,
      activeSlideId: activeSlide ? String(activeSlide.id) : null,
      slideOrder: slideOrder,
      slideStates: slideStates,
      slideMetaRefs: buildSlideMetaRefs(slides),
      serialized: JSON.stringify(slideStates)
    };
  }

  function sameOrder(a, b) {
    if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return false;
    for (let i = 0; i < a.length; i++) {
      if (a[i] !== b[i]) return false;
    }
    return true;
  }

  function pushToStack(stack, entry) {
    stack.push(entry);
    if (stack.length > MAX_HISTORY) {
      stack.shift();
    }
  }

  function syncBaseline() {
    if (_isCapturing || _isRestoring) return;
    lastCommittedState = buildCurrentSnapshot('baseline');
    _pendingPreMutation = null;
    updateButtons();
  }

  function captureSnapshot(label) {
    if (_isCapturing || _isRestoring) return false;
    _isCapturing = true;

    try {
      persistActiveSlideSafely();
      const current = buildCurrentSnapshot(label || 'edit');

      if (!lastCommittedState) {
        lastCommittedState = current;
        _pendingPreMutation = null;
        updateButtons();
        return false;
      }

      const annotationsChanged = current.serialized !== lastCommittedState.serialized;
      const orderChanged = !sameOrder(current.slideOrder, lastCommittedState.slideOrder);

      if (!annotationsChanged && !orderChanged) {
        // Likely called pre-mutation; remember label for immediate post-mutation event
        _pendingPreMutation = {
          label: label || 'edit',
          ts: Date.now()
        };
        return false;
      }

      const entry = {
        label: label || 'edit',
        activeSlideIndex: lastCommittedState.activeSlideIndex,
        activeSlideId: lastCommittedState.activeSlideId,
        slideOrder: lastCommittedState.slideOrder.slice(),
        slideStates: deepClone(lastCommittedState.slideStates),
        slideMetaRefs: lastCommittedState.slideMetaRefs,
        serialized: lastCommittedState.serialized
      };

      pushToStack(undoStack, entry);
      lastCommittedState = current;
      redoStack = [];
      _pendingPreMutation = null;
      updateButtons();
      return true;
    } finally {
      _isCapturing = false;
    }
  }

  function resolveTargetSlideIndex(snapshot) {
    const slides = HB.state.slides;
    if (!Array.isArray(slides) || slides.length === 0) return 0;

    if (snapshot.activeSlideId) {
      const idx = slides.findIndex(function(s) {
        return String(s.id) === String(snapshot.activeSlideId);
      });
      if (idx !== -1) return idx;
    }
    return clampSlideIndex(snapshot.activeSlideIndex, slides);
  }

  function applyStateSnapshot(snapshot) {
    const currentSlides = Array.isArray(HB.state.slides) ? HB.state.slides : [];
    const currentById = new Map();
    for (let i = 0; i < currentSlides.length; i++) {
      currentById.set(String(currentSlides[i].id), currentSlides[i]);
    }

    const currentOrder = currentSlides.map(function(s) { return String(s.id); });
    const targetOrder = Array.isArray(snapshot.slideOrder) ? snapshot.slideOrder : [];
    const structureChanged = !sameOrder(currentOrder, targetOrder);

    if (structureChanged && targetOrder.length > 0 && snapshot.slideMetaRefs) {
      // Reconstruct slides in targetOrder using existing slide objects or stored meta refs
      const rebuilt = [];
      const savedMap = new Map();
      snapshot.slideStates.forEach(function(st) {
        savedMap.set(String(st.id), st);
      });

      for (let i = 0; i < targetOrder.length; i++) {
        const sid = String(targetOrder[i]);
        const existing = currentById.get(sid);
        const saved = savedMap.get(sid);
        const meta = snapshot.slideMetaRefs[sid];

        if (existing) {
          if (saved) {
            existing.fabricJson = saved.fabricJson ? deepClone(saved.fabricJson) : null;
            existing.steps = Array.isArray(saved.steps) ? deepClone(saved.steps) : [];
            existing.pinCounter = Number(saved.pinCounter) || 0;
          }
          rebuilt.push(existing);
        } else if (meta) {
          rebuilt.push({
            id: sid,
            name: meta.name,
            imageDataUrl: meta.imageDataUrl,
            width: meta.width,
            height: meta.height,
            fabricJson: saved && saved.fabricJson ? deepClone(saved.fabricJson) : null,
            steps: saved && Array.isArray(saved.steps) ? deepClone(saved.steps) : [],
            pinCounter: saved ? (Number(saved.pinCounter) || 0) : 0
          });
        }
      }

      if (rebuilt.length > 0) {
        HB.state.slides = rebuilt;
        return true;
      }
    }

    // Standard in-place restoration matched by slide ID
    for (let i = 0; i < snapshot.slideStates.length; i++) {
      const saved = snapshot.slideStates[i];
      const target = currentById.get(String(saved.id));
      if (target) {
        target.fabricJson = saved.fabricJson ? deepClone(saved.fabricJson) : null;
        target.steps = Array.isArray(saved.steps) ? deepClone(saved.steps) : [];
        target.pinCounter = Number(saved.pinCounter) || 0;
      }
    }

    return structureChanged;
  }

  function restoreFromStack(sourceStack, oppositeStack, toastMessage) {
    if (sourceStack.length === 0 || _isRestoring) return false;

    if (HB.timeline && typeof HB.timeline.stopReplayAndRestore === 'function') {
      HB.timeline.stopReplayAndRestore();
    }

    _isRestoring = true;
    _pendingPreMutation = null;

    try {
      persistActiveSlideSafely();
      const prevActiveIndex = HB.state.activeSlideIndex;
      const currentSnapshot = buildCurrentSnapshot('redo');
      const targetSnapshot = sourceStack.pop();

      currentSnapshot.label = targetSnapshot.label;
      pushToStack(oppositeStack, currentSnapshot);

      const structureChanged = applyStateSnapshot(targetSnapshot);
      const targetIndex = resolveTargetSlideIndex(targetSnapshot);

      lastCommittedState = buildCurrentSnapshot('baseline');

      if (HB.state.slides.length > 0) {
        reloadActiveSlideSafely(targetIndex);
      } else {
        HB.state.activeSlideIndex = 0;
        if (HB.timeline && typeof HB.timeline.sync === 'function') {
          HB.timeline.sync();
        }
      }

      if (structureChanged && HB.slides && typeof HB.slides.renderFilmstrip === 'function') {
        HB.slides.renderFilmstrip();
      } else if (targetIndex !== prevActiveIndex && HB.slides && typeof HB.slides.renderFilmstrip === 'function') {
        HB.slides.renderFilmstrip();
      }

      if (structureChanged) {
        HB.bus.emit('slides:updated');
      }
      if (targetIndex !== prevActiveIndex || structureChanged) {
        HB.bus.emit('slide:changed', { index: targetIndex });
      }
      HB.bus.emit('steps:updated');
      HB.bus.emit('state:changed');

      updateButtons();

      if (HB.ui && typeof HB.ui.toast === 'function') {
        HB.ui.toast(toastMessage, 'info');
      }

      return true;
    } finally {
      _isRestoring = false;
    }
  }

  function undo() {
    return restoreFromStack(
      undoStack,
      redoStack,
      tr('toastUndone', 'تم التراجع', 'Undone')
    );
  }

  function redo() {
    return restoreFromStack(
      redoStack,
      undoStack,
      tr('toastRedone', 'تمت الإعادة', 'Redone')
    );
  }

  function clear() {
    undoStack = [];
    redoStack = [];
    _pendingPreMutation = null;
    syncBaseline();
    updateButtons();
  }

  function updateButtons() {
    const canUndo = undoStack.length > 0;
    const canRedo = redoStack.length > 0;
    const btnUndo = document.getElementById('btn-undo');
    const btnRedo = document.getElementById('btn-redo');
    const zenUndo = document.getElementById('zen-btn-undo');
    const zenRedo = document.getElementById('zen-btn-redo');
    if (btnUndo) {
      btnUndo.disabled = !canUndo;
    }
    if (btnRedo) {
      btnRedo.disabled = !canRedo;
    }
    if (zenUndo) {
      zenUndo.disabled = !canUndo;
    }
    if (zenRedo) {
      zenRedo.disabled = !canRedo;
    }
  }

  function hasFreshPendingPreMutation() {
    if (!_pendingPreMutation) return false;
    if (Date.now() - _pendingPreMutation.ts > PENDING_TTL_MS) {
      _pendingPreMutation = null;
      return false;
    }
    return true;
  }

  function handleStepsUpdated() {
    if (_isRestoring || _isCapturing) return;
    const label = hasFreshPendingPreMutation() ? _pendingPreMutation.label : 'edit';
    _pendingPreMutation = null;
    captureSnapshot(label);
  }

  function handleSlidesUpdated() {
    if (_isRestoring || _isCapturing) return;

    if (hasFreshPendingPreMutation()) {
      const label = _pendingPreMutation.label;
      _pendingPreMutation = null;
      captureSnapshot(label);
      return;
    }

    if (!lastCommittedState) {
      syncBaseline();
      return;
    }

    const slides = Array.isArray(HB.state.slides) ? HB.state.slides : [];
    const currentOrder = slides.map(function(s) { return String(s.id); });

    if (!sameOrder(currentOrder, lastCommittedState.slideOrder)) {
      // Structural slide addition/removal/reordering (not an annotation edit):
      // update baseline with new slide IDs without pushing a spurious undo step.
      lastCommittedState = buildCurrentSnapshot('baseline');
      updateButtons();
      return;
    }

    // Same slide order (e.g., resetAllSlides): capture any annotation diff
    captureSnapshot('slides-edit');
  }

  function handleStateChanged() {
    if (_isRestoring || _isCapturing) return;
    if (!hasFreshPendingPreMutation()) return;

    // Only capture here if annotations actually changed (e.g. toolOption edit on selected object)
    const label = _pendingPreMutation.label;
    persistActiveSlideSafely();
    const current = buildCurrentSnapshot(label);
    if (lastCommittedState && current.serialized !== lastCommittedState.serialized) {
      _pendingPreMutation = null;
      captureSnapshot(label);
    }
  }

  function init() {
    if (!lastCommittedState) {
      syncBaseline();
    }
    updateButtons();
  }

  if (HB.bus && typeof HB.bus.on === 'function') {
    HB.bus.on('steps:updated', handleStepsUpdated);
    HB.bus.on('slides:updated', handleSlidesUpdated);
    HB.bus.on('state:changed', handleStateChanged);
  }

  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', init);
    } else {
      init();
    }
  }

  HB.history = {
    init: init,
    captureSnapshot: captureSnapshot,
    syncBaseline: syncBaseline,
    undo: undo,
    redo: redo,
    clear: clear,
    updateButtons: updateButtons,
    canUndo: function() { return undoStack.length > 0; },
    canRedo: function() { return redoStack.length > 0; }
  };
})(window.HB);
