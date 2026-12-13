/* ===== timeline.js ===== */
(function (HB) {
  'use strict';

  const SPEED_LEVELS = [0.5, 0.75, 1, 1.5, 2, 3];
  const SPEED_INTERVAL_MS = {
    0.5: 1600,
    0.75: 1150,
    1: 850,
    1.5: 560,
    2: 380,
    3: 240
  };

  function getRevealAnimMs() {
    return Math.round(Math.max(130, Math.min(440, 280 / (HB.state.replay.speed || 1))));
  }

  const TOOL_ICON_MAP = {
    pen: 'pencil',
    marker: 'brush',
    highlighter: 'highlighter',
    dashed: 'minus',
    rect: 'square',
    ellipse: 'circle',
    triangle: 'triangle',
    diamond: 'diamond',
    line: 'slash',
    arrow: 'arrow-up-right',
    doubleArrow: 'move-horizontal',
    pin: 'map-pin',
    stamp: 'badge-check',
    redact: 'lock',
    text: 'type'
  };

  const TOOL_FALLBACK_LABELS = {
    ar: {
      pen: 'قلم حر',
      marker: 'قلم عريض',
      highlighter: 'تظليل',
      dashed: 'خط متقطع',
      rect: 'مستطيل',
      ellipse: 'دائرة / بيضاوي',
      triangle: 'مثلث',
      diamond: 'معين',
      line: 'خط مستقيم',
      arrow: 'سهم',
      doubleArrow: 'سهم مزدوج',
      pin: 'دبوس رقمي',
      stamp: 'ختم تنفيذي',
      redact: 'طمس / إخفاء',
      text: 'نص'
    },
    en: {
      pen: 'Pen',
      marker: 'Marker',
      highlighter: 'Highlighter',
      dashed: 'Dashed',
      rect: 'Rectangle',
      ellipse: 'Ellipse',
      triangle: 'Triangle',
      diamond: 'Diamond',
      line: 'Line',
      arrow: 'Arrow',
      doubleArrow: 'Double Arrow',
      pin: 'Numbered Pin',
      stamp: 'Stamp',
      redact: 'Redact',
      text: 'Text'
    }
  };

  let _playTimer = null;
  let _activeAnims = [];
  let _dragFromIndex = null;
  let _isScrubbing = false;
  let _initialized = false;
  let _speedAnchorBtn = null;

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

  function getActiveSlide() {
    const slides = HB.state.slides || [];
    return slides[HB.state.activeSlideIndex] || null;
  }

  function getCanvas() {
    if (HB.canvas && typeof HB.canvas.getFabricCanvas === 'function') {
      return HB.canvas.getFabricCanvas();
    }
    return null;
  }

  function getAnnotationObjects(canvas) {
    if (!canvas) return [];
    return canvas.getObjects().filter((obj) => obj && !obj._hbTransient);
  }

  function getVisibleSteps(slide) {
    const steps = slide && Array.isArray(slide.steps) ? slide.steps : [];
    return steps.filter((s) => s && s.visible !== false);
  }

  function formatStepNumber(num) {
    return String(num).padStart(2, '0');
  }

  function getToolLabel(type) {
    const lang = HB.state.lang === 'en' ? 'en' : 'ar';
    const fallback = (TOOL_FALLBACK_LABELS[lang] && TOOL_FALLBACK_LABELS[lang][type]) || type || 'Step';
    return t('tool_' + type, fallback);
  }

  function formatStepDisplayText(step) {
    const typeLabel = getToolLabel(step.type);
    const rawLabel = (step.label || '').trim();
    if (!rawLabel) return typeLabel;
    if (step.type === 'text') {
      const cleaned = rawLabel.replace(/\s+/g, ' ');
      const snippet = cleaned.length > 26 ? cleaned.slice(0, 26) + '...' : cleaned;
      if (snippet.toLowerCase() === typeLabel.toLowerCase()) return typeLabel;
      return `${typeLabel}: ${snippet}`;
    }
    if (step.type === 'pin') {
      if (rawLabel.startsWith('#')) return `${typeLabel} ${rawLabel}`;
      if (rawLabel.toLowerCase().includes(typeLabel.toLowerCase())) return rawLabel;
      return `${typeLabel} ${rawLabel}`;
    }
    if (step.type === 'stamp') {
      if (rawLabel.toLowerCase() === typeLabel.toLowerCase()) return typeLabel;
      return `${typeLabel}: ${rawLabel}`;
    }
    if (rawLabel.toLowerCase() === typeLabel.toLowerCase()) return typeLabel;
    return typeLabel;
  }

  function cancelAllAnimations() {
    while (_activeAnims.length > 0) {
      const anim = _activeAnims.pop();
      if (anim && typeof anim.cancel === 'function') {
        anim.cancel();
      }
    }
  }

  function restoreObjectOriginalProps(obj) {
    if (!obj) return;
    if (obj._hbOrigOpacity !== undefined) {
      obj.opacity = obj._hbOrigOpacity;
      delete obj._hbOrigOpacity;
    }
    if (obj._hbOrigScaleX !== undefined || obj._hbOrigScaleY !== undefined) {
      const center = obj._hbOrigCenter || obj.getCenterPoint();
      if (obj._hbOrigScaleX !== undefined) {
        obj.scaleX = obj._hbOrigScaleX;
        delete obj._hbOrigScaleX;
      }
      if (obj._hbOrigScaleY !== undefined) {
        obj.scaleY = obj._hbOrigScaleY;
        delete obj._hbOrigScaleY;
      }
      if (center && typeof obj.setPositionByOrigin === 'function') {
        obj.setPositionByOrigin(center, 'center', 'center');
      }
      delete obj._hbOrigCenter;
      if (typeof obj.setCoords === 'function') obj.setCoords();
    }
  }

  function updatePlayButtons(isPlaying) {
    const buttons = [$('btn-replay-toggle'), $('zen-btn-replay')];
    buttons.forEach((btn) => {
      if (!btn) return;
      btn.classList.toggle('is-playing', isPlaying);
      btn.setAttribute('aria-pressed', isPlaying ? 'true' : 'false');
      const existingIcon = btn.querySelector('svg, i[data-lucide]');
      if (existingIcon) {
        const icon = document.createElement('i');
        icon.setAttribute('data-lucide', isPlaying ? 'pause' : 'play');
        existingIcon.replaceWith(icon);
      }
    });
    if (HB.ui && typeof HB.ui.refreshIcons === 'function') {
      HB.ui.refreshIcons();
    }
  }

  function syncSpeedUI() {
    const speed = SPEED_LEVELS.includes(Number(HB.state.replay.speed))
      ? Number(HB.state.replay.speed)
      : 1;
    HB.state.replay.speed = speed;
    const label = `${speed}x`;

    const speedBtn = $('btn-replay-speed');
    if (speedBtn) speedBtn.textContent = label;

    const zenSpeedBtn = $('zen-btn-speed');
    if (zenSpeedBtn) zenSpeedBtn.textContent = label;

    const popover = $('popover-speed');
    if (popover) {
      popover.querySelectorAll('.speed-option-btn[data-speed]').forEach((btn) => {
        const isMatch = Number(btn.dataset.speed) === speed;
        btn.classList.toggle('active', isMatch);
        btn.setAttribute('aria-pressed', isMatch ? 'true' : 'false');
      });
    }
  }

  function closeSpeedPopover() {
    const popover = $('popover-speed');
    if (popover) {
      popover.classList.remove('visible', 'open');
      popover.classList.add('hidden');
      popover.setAttribute('aria-hidden', 'true');
    }
    [$('btn-replay-speed'), $('zen-btn-speed')].forEach((btn) => {
      if (btn) {
        btn.classList.remove('active');
        btn.setAttribute('aria-expanded', 'false');
      }
    });
    _speedAnchorBtn = null;
  }

  function positionSpeedPopover(anchorBtn) {
    const popover = $('popover-speed');
    if (!popover || !anchorBtn) return;
    const btnRect = anchorBtn.getBoundingClientRect();
    const bar = anchorBtn.closest('#timeline-bar, #zen-bar') || anchorBtn;
    const barRect = bar.getBoundingClientRect();

    const popW = popover.offsetWidth || 280;
    const idealLeft = btnRect.left + btnRect.width / 2 - popW / 2;
    const clampedLeft = Math.max(12, Math.min(idealLeft, Math.max(12, window.innerWidth - popW - 12)));
    const bottomPx = Math.max(12, Math.round(window.innerHeight - barRect.top + 10));

    popover.style.left = `${Math.round(clampedLeft)}px`;
    popover.style.right = 'auto';
    popover.style.bottom = `${bottomPx}px`;
  }

  function openSpeedPopover(anchorBtn) {
    const popover = $('popover-speed');
    if (!popover || !anchorBtn) return;

    if (HB._studio && HB._studio.tools && typeof HB._studio.tools.closeAllPopovers === 'function') {
      HB._studio.tools.closeAllPopovers();
    }

    _speedAnchorBtn = anchorBtn;
    syncSpeedUI();

    popover.classList.remove('hidden');
    popover.classList.add('visible');
    popover.setAttribute('aria-hidden', 'false');

    positionSpeedPopover(anchorBtn);

    [$('btn-replay-speed'), $('zen-btn-speed')].forEach((btn) => {
      if (!btn) return;
      const isActive = btn === anchorBtn;
      btn.classList.toggle('active', isActive);
      btn.setAttribute('aria-expanded', isActive ? 'true' : 'false');
    });
  }

  function toggleSpeedPopover(anchorBtn) {
    const popover = $('popover-speed');
    if (!popover) return;
    const isOpen = !popover.classList.contains('hidden');
    if (isOpen && _speedAnchorBtn === anchorBtn) {
      closeSpeedPopover();
      return;
    }
    openSpeedPopover(anchorBtn);
  }

  function updateReplayControlsUI(currentStep, totalVisible) {
    const safeTotal = Math.max(0, totalVisible || 0);
    const safeCur = Math.max(0, Math.min(currentStep || 0, safeTotal));
    HB.state.replay.currentStep = safeCur;

    const scrubber = $('timeline-scrubber');
    if (scrubber) {
      scrubber.max = String(safeTotal);
      scrubber.value = String(safeCur);
      scrubber.disabled = safeTotal === 0;
    }

    const zenScrubber = $('zen-scrubber');
    if (zenScrubber) {
      zenScrubber.max = String(safeTotal);
      zenScrubber.value = String(safeCur);
      zenScrubber.disabled = safeTotal === 0;
    }

    const labelText = `${safeCur} / ${safeTotal}`;
    const stepLabel = $('timeline-step-label');
    if (stepLabel) stepLabel.textContent = labelText;

    const zenStepLabel = $('zen-step-label');
    if (zenStepLabel) zenStepLabel.textContent = labelText;

    const prevBtn = $('btn-replay-prev');
    if (prevBtn) prevBtn.disabled = safeTotal === 0 || safeCur <= 0;

    const nextBtn = $('btn-replay-next');
    if (nextBtn) nextBtn.disabled = safeTotal === 0 || safeCur >= safeTotal;

    syncSpeedUI();
  }

  function highlightActiveReplayStep(stepCount) {
    const list = $('steps-list');
    if (!list) return;
    const slide = getActiveSlide();
    const visibleSteps = getVisibleSteps(slide);
    const activeStep = stepCount > 0 && stepCount <= visibleSteps.length ? visibleSteps[stepCount - 1] : null;
    const activeId = activeStep ? activeStep.id : null;

    list.querySelectorAll('.step-item').forEach((item) => {
      item.classList.toggle('replay-active', Boolean(activeId && item.dataset.stepId === activeId));
    });
  }

  function renderStepsList(slide) {
    const steps = slide && Array.isArray(slide.steps) ? slide.steps : [];
    const countEl = $('inspector-step-count');
    if (countEl) countEl.textContent = String(steps.length);

    const listEl = $('steps-list');
    const emptyEl = $('inspector-empty');
    if (!listEl) return;

    listEl.innerHTML = '';

    if (steps.length === 0) {
      if (emptyEl) emptyEl.classList.remove('hidden');
      return;
    }
    if (emptyEl) emptyEl.classList.add('hidden');

    const canvas = getCanvas();
    const selectedObj = canvas ? canvas.getActiveObject() : null;
    const selectedId = selectedObj && selectedObj.hbId ? selectedObj.hbId : null;

    const lang = HB.state.lang === 'en' ? 'en' : 'ar';
    const upTitle = t('step_move_up', lang === 'ar' ? 'تحريك لأعلى' : 'Move Up');
    const downTitle = t('step_move_down', lang === 'ar' ? 'تحريك لأسفل' : 'Move Down');
    const visTitle = t('step_toggle_visibility', lang === 'ar' ? 'إظهار / إخفاء' : 'Toggle Visibility');
    const delTitle = t('step_delete', lang === 'ar' ? 'حذف' : 'Delete');

    steps.forEach((step, idx) => {
      const item = document.createElement('div');
      item.className = 'step-item';
      if (step.visible === false) item.classList.add('is-hidden');
      if (selectedId && step.id === selectedId) item.classList.add('active');
      item.dataset.stepId = step.id;
      item.dataset.index = String(idx);
      item.setAttribute('draggable', 'true');

      const dragHandle = document.createElement('span');
      dragHandle.className = 'step-drag-handle';
      dragHandle.innerHTML = '<i data-lucide="grip-vertical"></i>';

      const numBadge = document.createElement('span');
      numBadge.className = 'step-number-badge';
      numBadge.textContent = formatStepNumber(idx + 1);

      const typeIcon = document.createElement('span');
      typeIcon.className = 'step-type-icon';
      const iconName = TOOL_ICON_MAP[step.type] || 'layers';
      typeIcon.innerHTML = `<i data-lucide="${iconName}"></i>`;

      const labelSpan = document.createElement('span');
      labelSpan.className = 'step-label';
      const displayText = formatStepDisplayText(step);
      labelSpan.textContent = displayText;
      labelSpan.title = step.label || displayText;

      const actions = document.createElement('div');
      actions.className = 'step-actions';

      const btnUp = document.createElement('button');
      btnUp.type = 'button';
      btnUp.className = 'step-action-btn step-move-up';
      btnUp.title = upTitle;
      btnUp.disabled = idx === 0;
      btnUp.innerHTML = '<i data-lucide="chevron-up"></i>';
      btnUp.addEventListener('click', (e) => {
        e.stopPropagation();
        if (idx > 0 && HB.canvas && typeof HB.canvas.reorderSteps === 'function') {
          HB.canvas.reorderSteps(idx, idx - 1);
        }
      });

      const btnDown = document.createElement('button');
      btnDown.type = 'button';
      btnDown.className = 'step-action-btn step-move-down';
      btnDown.title = downTitle;
      btnDown.disabled = idx === steps.length - 1;
      btnDown.innerHTML = '<i data-lucide="chevron-down"></i>';
      btnDown.addEventListener('click', (e) => {
        e.stopPropagation();
        if (idx < steps.length - 1 && HB.canvas && typeof HB.canvas.reorderSteps === 'function') {
          HB.canvas.reorderSteps(idx, idx + 1);
        }
      });

      const btnEye = document.createElement('button');
      btnEye.type = 'button';
      btnEye.className = 'step-action-btn step-toggle-vis';
      btnEye.title = visTitle;
      btnEye.innerHTML = `<i data-lucide="${step.visible === false ? 'eye-off' : 'eye'}"></i>`;
      btnEye.addEventListener('click', (e) => {
        e.stopPropagation();
        if (HB.canvas && typeof HB.canvas.toggleStepVisibility === 'function') {
          HB.canvas.toggleStepVisibility(step.id);
        }
      });

      const btnDel = document.createElement('button');
      btnDel.type = 'button';
      btnDel.className = 'step-action-btn step-delete';
      btnDel.title = delTitle;
      btnDel.innerHTML = '<i data-lucide="trash-2"></i>';
      btnDel.addEventListener('click', (e) => {
        e.stopPropagation();
        if (HB.canvas && typeof HB.canvas.deleteStepById === 'function') {
          HB.canvas.deleteStepById(step.id);
        }
      });

      actions.append(btnUp, btnDown, btnEye, btnDel);
      item.append(dragHandle, numBadge, typeIcon, labelSpan, actions);

      item.addEventListener('click', () => {
        if (HB.canvas && typeof HB.canvas.selectStepById === 'function') {
          HB.canvas.selectStepById(step.id);
        }
      });

      item.addEventListener('dragstart', (e) => {
        if (e.target && e.target.closest('button')) {
          e.preventDefault();
          return;
        }
        _dragFromIndex = idx;
        item.classList.add('dragging');
        if (e.dataTransfer) {
          e.dataTransfer.effectAllowed = 'move';
          e.dataTransfer.setData('text/hb-step-index', String(idx));
        }
      });

      item.addEventListener('dragover', (e) => {
        if (_dragFromIndex === null) return;
        e.preventDefault();
        if (e.dataTransfer) e.dataTransfer.dropEffect = 'move';
        listEl.querySelectorAll('.step-item.drag-over').forEach((el) => {
          if (el !== item) el.classList.remove('drag-over');
        });
        if (_dragFromIndex !== idx) {
          item.classList.add('drag-over');
        }
      });

      item.addEventListener('dragleave', () => {
        item.classList.remove('drag-over');
      });

      item.addEventListener('drop', (e) => {
        if (_dragFromIndex === null) return;
        e.preventDefault();
        e.stopPropagation();
        item.classList.remove('drag-over');
        const fromIdx = _dragFromIndex;
        _dragFromIndex = null;
        if (fromIdx !== idx && HB.canvas && typeof HB.canvas.reorderSteps === 'function') {
          HB.canvas.reorderSteps(fromIdx, idx);
        }
      });

      item.addEventListener('dragend', () => {
        _dragFromIndex = null;
        listEl.querySelectorAll('.step-item').forEach((el) => {
          el.classList.remove('dragging', 'drag-over');
        });
      });

      listEl.appendChild(item);
    });
  }

  function animateObjectReveal(canvas, obj) {
    if (!canvas || !obj) return;

    const origOpacity = obj._hbOrigOpacity !== undefined ? obj._hbOrigOpacity : (obj.opacity ?? 1);
    const origScaleX = obj._hbOrigScaleX !== undefined ? obj._hbOrigScaleX : (obj.scaleX || 1);
    const origScaleY = obj._hbOrigScaleY !== undefined ? obj._hbOrigScaleY : (obj.scaleY || 1);
    const center = obj._hbOrigCenter || obj.getCenterPoint();

    obj._hbOrigOpacity = origOpacity;
    obj._hbOrigScaleX = origScaleX;
    obj._hbOrigScaleY = origScaleY;
    obj._hbOrigCenter = center;

    obj.set({
      visible: true,
      opacity: 0,
      scaleX: origScaleX * 0.94,
      scaleY: origScaleY * 0.94
    });
    if (center && typeof obj.setPositionByOrigin === 'function') {
      obj.setPositionByOrigin(center, 'center', 'center');
    }
    if (typeof obj.setCoords === 'function') obj.setCoords();
    canvas.requestRenderAll();

    let cancelled = false;
    const animEntry = {
      cancel() {
        cancelled = true;
      }
    };
    _activeAnims.push(animEntry);

    if (window.fabric && fabric.util && typeof fabric.util.animate === 'function') {
      fabric.util.animate({
        startValue: 0,
        endValue: 1,
        duration: getRevealAnimMs(),
        easing: fabric.util.ease ? fabric.util.ease.easeOutCubic : undefined,
        abort() {
          return cancelled;
        },
        onChange(val) {
          if (cancelled) return;
          const factor = 0.94 + 0.06 * val;
          obj.set({
            opacity: origOpacity * val,
            scaleX: origScaleX * factor,
            scaleY: origScaleY * factor
          });
          if (center && typeof obj.setPositionByOrigin === 'function') {
            obj.setPositionByOrigin(center, 'center', 'center');
          }
          if (typeof obj.setCoords === 'function') obj.setCoords();
          canvas.requestRenderAll();
        },
        onComplete() {
          const idx = _activeAnims.indexOf(animEntry);
          if (idx !== -1) _activeAnims.splice(idx, 1);
          if (cancelled) return;
          restoreObjectOriginalProps(obj);
          obj.visible = true;
          canvas.requestRenderAll();
        }
      });
    } else {
      restoreObjectOriginalProps(obj);
      obj.visible = true;
      canvas.requestRenderAll();
    }
  }

  function applyStepVisibilityOnCanvas(stepCount, animateIndex) {
    const canvas = getCanvas();
    if (!canvas) return;
    const objects = getAnnotationObjects(canvas);

    let nonHiddenCounter = 0;
    objects.forEach((obj) => {
      if (obj.hbHidden === true) {
        obj.visible = false;
        return;
      }
      const orderIdx = nonHiddenCounter;
      nonHiddenCounter++;

      if (orderIdx < stepCount) {
        if (animateIndex !== undefined && orderIdx === animateIndex) {
          animateObjectReveal(canvas, obj);
        } else {
          restoreObjectOriginalProps(obj);
          obj.visible = true;
        }
      } else {
        if (obj._hbOrigOpacity === undefined) {
          obj._hbOrigOpacity = obj.opacity ?? 1;
        }
        obj.visible = false;
      }
    });

    if (stepCount < nonHiddenCounter && typeof canvas.discardActiveObject === 'function') {
      canvas.discardActiveObject();
    }
    canvas.requestRenderAll();
  }

  function clearPlayTimer() {
    if (_playTimer !== null) {
      clearTimeout(_playTimer);
      _playTimer = null;
    }
  }

  function finishPlaybackCleanly() {
    clearPlayTimer();
    HB.state.replay.playing = false;
    updatePlayButtons(false);

    const canvas = getCanvas();
    if (canvas) {
      canvas.selection = HB.state.activeTool === 'select';
      canvas.requestRenderAll();
    }

    const bar = $('timeline-bar');
    if (bar) {
      bar.classList.add('replay-complete');
      setTimeout(() => bar.classList.remove('replay-complete'), 1200);
    }
  }

  const timeline = {
    init() {
      if (_initialized) return;
      _initialized = true;

      const btnToggle = $('btn-replay-toggle');
      if (btnToggle) btnToggle.addEventListener('click', () => timeline.togglePlay());

      const zenToggle = $('zen-btn-replay');
      if (zenToggle) zenToggle.addEventListener('click', () => timeline.togglePlay());

      const btnPrev = $('btn-replay-prev');
      if (btnPrev) {
        btnPrev.addEventListener('click', () => {
          timeline.scrubTo(HB.state.replay.currentStep - 1);
        });
      }

      const btnNext = $('btn-replay-next');
      if (btnNext) {
        btnNext.addEventListener('click', () => {
          timeline.scrubTo(HB.state.replay.currentStep + 1);
        });
      }

      const btnSpeed = $('btn-replay-speed');
      if (btnSpeed) {
        btnSpeed.setAttribute('aria-haspopup', 'dialog');
        btnSpeed.setAttribute('aria-expanded', 'false');
        btnSpeed.addEventListener('click', (e) => {
          e.stopPropagation();
          toggleSpeedPopover(btnSpeed);
        });
      }

      const zenBtnSpeed = $('zen-btn-speed');
      if (zenBtnSpeed) {
        zenBtnSpeed.setAttribute('aria-haspopup', 'dialog');
        zenBtnSpeed.setAttribute('aria-expanded', 'false');
        zenBtnSpeed.addEventListener('click', (e) => {
          e.stopPropagation();
          toggleSpeedPopover(zenBtnSpeed);
        });
      }

      const popoverSpeed = $('popover-speed');
      if (popoverSpeed) {
        popoverSpeed.addEventListener('click', (e) => {
          const optBtn = e.target.closest('.speed-option-btn[data-speed]');
          if (!optBtn) return;
          timeline.setSpeed(Number(optBtn.dataset.speed));
          closeSpeedPopover();
        });
      }

      document.addEventListener('click', (e) => {
        const pop = $('popover-speed');
        if (!pop || pop.classList.contains('hidden')) return;
        if (
          e.target.closest('#popover-speed') ||
          e.target.closest('#btn-replay-speed') ||
          e.target.closest('#zen-btn-speed')
        ) {
          return;
        }
        closeSpeedPopover();
      });

      window.addEventListener('resize', () => {
        const pop = $('popover-speed');
        if (pop && !pop.classList.contains('hidden')) {
          if (_speedAnchorBtn) {
            positionSpeedPopover(_speedAnchorBtn);
          } else {
            closeSpeedPopover();
          }
        }
      });

      const wireScrubber = (el) => {
        if (!el) return;
        el.addEventListener('input', () => {
          _isScrubbing = true;
          timeline.scrubTo(parseInt(el.value, 10) || 0);
        });
        el.addEventListener('change', () => {
          _isScrubbing = false;
        });
      };

      wireScrubber($('timeline-scrubber'));
      wireScrubber($('zen-scrubber'));

      HB.bus.on('steps:updated', () => timeline.sync());
      HB.bus.on('slide:changed', () => timeline.sync());
      HB.bus.on('selection:changed', (payload) => {
        timeline.highlightSelected(payload ? payload.obj : null);
      });
      HB.bus.on('lang:changed', () => timeline.sync());

      timeline.sync();
    },

    sync() {
      const slide = getActiveSlide();
      renderStepsList(slide);

      const visibleSteps = getVisibleSteps(slide);
      const totalVisible = visibleSteps.length;

      let cur = HB.state.replay.currentStep;
      if (!HB.state.replay.playing && !_isScrubbing) {
        cur = totalVisible;
      } else {
        cur = Math.max(0, Math.min(cur, totalVisible));
      }

      updateReplayControlsUI(cur, totalVisible);
      updatePlayButtons(Boolean(HB.state.replay.playing));

      if (HB.ui && typeof HB.ui.refreshIcons === 'function') {
        HB.ui.refreshIcons();
      }
    },

    highlightSelected(obj) {
      const list = $('steps-list');
      if (!list) return;
      const targetId = obj && obj.hbId ? obj.hbId : null;

      let matched = null;
      list.querySelectorAll('.step-item').forEach((item) => {
        const isMatch = Boolean(targetId && item.dataset.stepId === targetId);
        item.classList.toggle('active', isMatch);
        if (isMatch) matched = item;
      });

      if (matched && typeof matched.scrollIntoView === 'function') {
        matched.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      }
    },

    scrubTo(stepCount) {
      clearPlayTimer();
      cancelAllAnimations();
      if (HB.state.replay.playing) {
        HB.state.replay.playing = false;
        updatePlayButtons(false);
      }

      const slide = getActiveSlide();
      const visibleSteps = getVisibleSteps(slide);
      const totalVisible = visibleSteps.length;
      const clamped = Math.max(0, Math.min(Number.isFinite(stepCount) ? stepCount : 0, totalVisible));

      applyStepVisibilityOnCanvas(clamped);
      updateReplayControlsUI(clamped, totalVisible);
      highlightActiveReplayStep(clamped);

      const canvas = getCanvas();
      if (canvas) {
        canvas.selection = clamped === totalVisible && HB.state.activeTool === 'select';
      }
    },

    play() {
      const slide = getActiveSlide();
      const visibleSteps = getVisibleSteps(slide);
      const totalVisible = visibleSteps.length;

      if (totalVisible === 0) {
        if (HB.ui && typeof HB.ui.toast === 'function') {
          const lang = HB.state.lang === 'en' ? 'en' : 'ar';
          HB.ui.toast(
            t('toast_no_steps', lang === 'ar' ? 'لا توجد خطوات للعرض في هذه الشريحة' : 'No steps to replay on this slide'),
            'info'
          );
        }
        return;
      }

      clearPlayTimer();
      cancelAllAnimations();

      let current = HB.state.replay.currentStep;
      if (current >= totalVisible) {
        current = 0;
        applyStepVisibilityOnCanvas(0);
        updateReplayControlsUI(0, totalVisible);
        highlightActiveReplayStep(0);
      }

      HB.state.replay.playing = true;
      updatePlayButtons(true);

      const canvas = getCanvas();
      if (canvas) {
        if (typeof canvas.discardActiveObject === 'function') canvas.discardActiveObject();
        canvas.selection = false;
        canvas.requestRenderAll();
      }

      const stepNext = () => {
        if (!HB.state.replay.playing) return;

        const latestSlide = getActiveSlide();
        const latestVisible = getVisibleSteps(latestSlide);
        const total = latestVisible.length;
        const nextStep = HB.state.replay.currentStep + 1;

        if (nextStep > total) {
          finishPlaybackCleanly();
          return;
        }

        applyStepVisibilityOnCanvas(nextStep, nextStep - 1);
        updateReplayControlsUI(nextStep, total);
        highlightActiveReplayStep(nextStep);

        if (nextStep >= total) {
          _playTimer = setTimeout(() => {
            finishPlaybackCleanly();
          }, getRevealAnimMs() + 60);
          return;
        }

        const interval = SPEED_INTERVAL_MS[HB.state.replay.speed] || 850;
        _playTimer = setTimeout(stepNext, interval);
      };

      const startDelay = current === 0 ? 180 : (SPEED_INTERVAL_MS[HB.state.replay.speed] || 850);
      _playTimer = setTimeout(stepNext, startDelay);
    },

    pause() {
      clearPlayTimer();
      cancelAllAnimations();
      HB.state.replay.playing = false;
      updatePlayButtons(false);

      const slide = getActiveSlide();
      const totalVisible = getVisibleSteps(slide).length;
      applyStepVisibilityOnCanvas(HB.state.replay.currentStep);

      const canvas = getCanvas();
      if (canvas && HB.state.replay.currentStep >= totalVisible) {
        canvas.selection = HB.state.activeTool === 'select';
      }
    },

    togglePlay() {
      if (HB.state.replay.playing) {
        timeline.pause();
      } else {
        timeline.play();
      }
    },

    stopReplayAndRestore() {
      clearPlayTimer();
      cancelAllAnimations();
      HB.state.replay.playing = false;
      _isScrubbing = false;
      updatePlayButtons(false);

      const canvas = getCanvas();
      if (canvas) {
        const objects = getAnnotationObjects(canvas);
        objects.forEach((obj) => {
          restoreObjectOriginalProps(obj);
          obj.visible = obj.hbHidden !== true;
        });
        canvas.selection = HB.state.activeTool === 'select';
        canvas.requestRenderAll();
      }

      const slide = getActiveSlide();
      const totalVisible = getVisibleSteps(slide).length;
      updateReplayControlsUI(totalVisible, totalVisible);
      highlightActiveReplayStep(0);
    },

    setSpeed(val) {
      const parsed = Number(val);
      const nextSpeed = SPEED_LEVELS.includes(parsed) ? parsed : 1;
      HB.state.replay.speed = nextSpeed;
      syncSpeedUI();
    },

    cycleSpeed() {
      const idx = SPEED_LEVELS.indexOf(HB.state.replay.speed);
      const nextIdx = idx === -1 ? 0 : (idx + 1) % SPEED_LEVELS.length;
      timeline.setSpeed(SPEED_LEVELS[nextIdx]);
    },

    closeSpeedPopover
  };

  HB.timeline = timeline;
})(window.HB);
