(function () {
  'use strict';

  /* Configuration & Deck Detection */
  function detectFallbackId() {
    var path = (window.location && window.location.pathname) || '';
    var match = path.match(/([^/]+)\.html?$/i);
    return match ? match[1].toLowerCase() : 'deck';
  }

  var rawCfg = window.__DECK_CFG__ || {};
  var CFG = {
    id: rawCfg.id || detectFallbackId(),
    titleAr: rawCfg.titleAr || document.title || 'HoodBoard',
    titleEn: rawCfg.titleEn || 'HoodBoard',
    slideSelector: rawCfg.slideSelector || (document.querySelector('.slide') ? '.slide' : '.s'),
    activeClass: rawCfg.activeClass || (document.querySelector('.slide.active, .s.active') ? 'active' : 'on'),
    prevSelector: rawCfg.prevSelector || (document.querySelector('#prev') ? '#prev' : '#pv'),
    nextSelector: rawCfg.nextSelector || (document.querySelector('#next') ? '#next' : '#nx')
  };

  var KEYS = {
    pos: 'hb.deck.pos.' + CFG.id,
    draw: 'hb.deck.draw.' + CFG.id,
    mastery: 'hb.deck.mastery.' + CFG.id,
    notes: 'hb.deck.notes.' + CFG.id,
    scale: 'hb.deck.scale.' + CFG.id
  };

  var DB_NAME = 'HoodBoardDeckAudioDB';
  var DB_STORE = 'clips';
  var DB_VERSION = 1;

  var COLORS = [
    { id: 'gold', hex: '#D4AF37', label: 'ذهبي' },
    { id: 'cobalt', hex: '#2563EB', label: 'أزرق' },
    { id: 'crimson', hex: '#EF4444', label: 'أحمر' },
    { id: 'emerald', hex: '#10B981', label: 'أخضر' }
  ];

  var STROKE_SIZES = [
    { id: 'sm', label: 'S', pen: 3, hi: 16 },
    { id: 'md', label: 'M', pen: 6, hi: 26 },
    { id: 'lg', label: 'L', pen: 11, hi: 38 }
  ];

  var WORD_SELECTOR = '.word, .w, .ar, .chip, .wcard, .egcard, .wbox, .huge, .res';
  var MAX_STROKES_PER_SLIDE = 80;
  var MAX_DRAW_JSON_BYTES = 450000;

  var state = {
    currentSlide: 0,
    totalSlides: 0,
    mastery: {},
    notes: {},
    drawBySlide: {},
    audioKeys: new Set(),
    scale: 1,
    baseHtmlFont: 16,
    baseRootFont: 16,
    deckRoot: null,
    theme: 'dark',
    zen: false,
    drawActive: false,
    inkVisible: true,
    spotlightMode: false,
    spotlightOpen: false,
    spotlightWordKey: '',
    mapOpen: false,
    notesOpen: false
  };

  var drawState = {
    tool: 'pen',
    color: COLORS[0].hex,
    sizeIdx: 1,
    activeStroke: null,
    laserStrokes: [],
    rafId: 0
  };

  var spotTrace = {
    color: COLORS[0].hex,
    drawing: false,
    lastPt: null
  };

  var audioRuntime = {
    dbPromise: null,
    recorder: null,
    stream: null,
    chunks: [],
    recordingKey: null,
    player: null,
    playingUrl: null,
    playingKey: null
  };

  var dom = {};
  var toastTimer = 0;
  var noteSaveTimer = 0;
  var slideObserver = null;

  /* Storage Helpers */
  function loadJson(key, fallback) {
    try {
      var raw = localStorage.getItem(key);
      if (!raw) return fallback;
      var parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' ? parsed : fallback;
    } catch (_err) {
      return fallback;
    }
  }

  function saveJson(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
      return true;
    } catch (_err) {
      return false;
    }
  }

  function loadString(key) {
    try {
      return localStorage.getItem(key);
    } catch (_err) {
      return null;
    }
  }

  function saveString(key, value) {
    try {
      if (value === null || value === undefined || value === '') {
        localStorage.removeItem(key);
      } else {
        localStorage.setItem(key, String(value));
      }
      return true;
    } catch (_err) {
      return false;
    }
  }

  /* DOM & SVG Helpers */
  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = text;
    return node;
  }

  function makeSvg(pathD, viewBox, strokeWidth) {
    var ns = 'http://www.w3.org/2000/svg';
    var svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', viewBox || '0 0 24 24');
    svg.setAttribute('fill', 'none');
    svg.setAttribute('stroke', 'currentColor');
    svg.setAttribute('stroke-width', String(strokeWidth || 2));
    svg.setAttribute('stroke-linecap', 'round');
    svg.setAttribute('stroke-linejoin', 'round');
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('class', 'hbds-ic');
    var list = Array.isArray(pathD) ? pathD : [pathD];
    for (var i = 0; i < list.length; i++) {
      var p = document.createElementNS(ns, 'path');
      p.setAttribute('d', list[i]);
      svg.appendChild(p);
    }
    return svg;
  }

  function stopBubble(node) {
    if (!node) return;
    var evs = ['click', 'pointerdown', 'pointerup', 'touchstart', 'touchend'];
    for (var i = 0; i < evs.length; i++) {
      node.addEventListener(evs[i], function (e) {
        e.stopPropagation();
      });
    }
  }

  function showToast(msg) {
    if (!dom.toast) return;
    dom.toast.textContent = msg;
    dom.toast.classList.add('is-visible');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      dom.toast.classList.remove('is-visible');
    }, 2200);
  }

  /* IndexedDB Audio Storage */
  function openAudioDB() {
    if (audioRuntime.dbPromise) return audioRuntime.dbPromise;
    audioRuntime.dbPromise = new Promise(function (resolve, reject) {
      if (!window.indexedDB) {
        reject(new Error('IndexedDB unsupported'));
        return;
      }
      var req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = function () {
        var db = req.result;
        if (!db.objectStoreNames.contains(DB_STORE)) {
          db.createObjectStore(DB_STORE);
        }
      };
      req.onsuccess = function () {
        resolve(req.result);
      };
      req.onerror = function () {
        reject(req.error || new Error('IndexedDB open failed'));
      };
    });
    return audioRuntime.dbPromise;
  }

  function saveAudioClip(key, blob) {
    return openAudioDB().then(function (db) {
      return new Promise(function (resolve, reject) {
        var tx = db.transaction(DB_STORE, 'readwrite');
        tx.objectStore(DB_STORE).put(blob, key);
        tx.oncomplete = function () { resolve(); };
        tx.onerror = function () { reject(tx.error); };
      });
    });
  }

  function getAudioClip(key) {
    return openAudioDB().then(function (db) {
      return new Promise(function (resolve, reject) {
        var tx = db.transaction(DB_STORE, 'readonly');
        var req = tx.objectStore(DB_STORE).get(key);
        req.onsuccess = function () { resolve(req.result || null); };
        req.onerror = function () { reject(req.error); };
      });
    });
  }

  function deleteAudioClip(key) {
    return openAudioDB().then(function (db) {
      return new Promise(function (resolve, reject) {
        var tx = db.transaction(DB_STORE, 'readwrite');
        tx.objectStore(DB_STORE).delete(key);
        tx.oncomplete = function () { resolve(); };
        tx.onerror = function () { reject(tx.error); };
      });
    });
  }

  function listAudioKeys() {
    return openAudioDB().then(function (db) {
      return new Promise(function (resolve, reject) {
        var tx = db.transaction(DB_STORE, 'readonly');
        var req = tx.objectStore(DB_STORE).getAllKeys();
        req.onsuccess = function () { resolve(req.result || []); };
        req.onerror = function () { reject(req.error); };
      });
    });
  }

  function slideAudioKey(slideIdx) {
    return CFG.id + ':slide:' + slideIdx;
  }

  function wordAudioKey(slideIdx, wordKey) {
    return CFG.id + ':word:' + slideIdx + ':' + wordKey;
  }

  function buildWordKey(text) {
    var clean = String(text || '').replace(/\s+/g, ' ').trim();
    if (!clean) return 'item';
    return clean.slice(0, 48);
  }

  function syncAudioKeysFromDB() {
    var prefix = CFG.id + ':';
    listAudioKeys()
      .then(function (keys) {
        state.audioKeys.clear();
        for (var i = 0; i < keys.length; i++) {
          var k = String(keys[i]);
          if (k.indexOf(prefix) === 0) {
            state.audioKeys.add(k);
          }
        }
        updateAllAudioButtons();
        updateBarBadges();
        if (state.mapOpen) renderMapList();
      })
      .catch(function () {
        /* IndexedDB unavailable */
      });
  }

  function stopPlayingAudio() {
    if (audioRuntime.player) {
      audioRuntime.player.pause();
      audioRuntime.player = null;
    }
    if (audioRuntime.playingUrl) {
      URL.revokeObjectURL(audioRuntime.playingUrl);
      audioRuntime.playingUrl = null;
    }
    audioRuntime.playingKey = null;
    updateAllAudioButtons();
  }

  function stopRecordingIfActive(saveOnStop) {
    if (!audioRuntime.recorder) return;
    var rec = audioRuntime.recorder;
    if (saveOnStop) {
      if (rec.state !== 'inactive') {
        try { rec.stop(); } catch (_err) { /* ignore */ }
      }
      return;
    }
    rec.onstop = null;
    if (rec.state !== 'inactive') {
      try { rec.stop(); } catch (_err) { /* ignore */ }
    }
    if (audioRuntime.stream) {
      audioRuntime.stream.getTracks().forEach(function (t) { t.stop(); });
      audioRuntime.stream = null;
    }
    audioRuntime.recorder = null;
    audioRuntime.recordingKey = null;
    updateAllAudioButtons();
  }

  function toggleRecordingForKey(targetKey) {
    if (!targetKey) return;
    if (audioRuntime.recorder && audioRuntime.recordingKey === targetKey) {
      stopRecordingIfActive(true);
      return;
    }
    if (audioRuntime.recorder) {
      stopRecordingIfActive(false);
    }
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || typeof MediaRecorder === 'undefined') {
      showToast('التسجيل الصوتي غير مدعوم في هذا المتصفح');
      return;
    }
    stopPlayingAudio();

    navigator.mediaDevices.getUserMedia({ audio: true })
      .then(function (stream) {
        var mime = '';
        if (MediaRecorder.isTypeSupported) {
          if (MediaRecorder.isTypeSupported('audio/webm;codecs=opus')) mime = 'audio/webm;codecs=opus';
          else if (MediaRecorder.isTypeSupported('audio/webm')) mime = 'audio/webm';
          else if (MediaRecorder.isTypeSupported('audio/mp4')) mime = 'audio/mp4';
        }
        var recorder = mime ? new MediaRecorder(stream, { mimeType: mime }) : new MediaRecorder(stream);
        audioRuntime.stream = stream;
        audioRuntime.recorder = recorder;
        audioRuntime.chunks = [];
        audioRuntime.recordingKey = targetKey;

        recorder.ondataavailable = function (e) {
          if (e.data && e.data.size > 0) audioRuntime.chunks.push(e.data);
        };

        recorder.onstop = function () {
          var blobType = recorder.mimeType || mime || 'audio/webm';
          var blob = new Blob(audioRuntime.chunks, { type: blobType });
          if (stream) {
            stream.getTracks().forEach(function (t) { t.stop(); });
          }
          audioRuntime.stream = null;
          audioRuntime.recorder = null;
          audioRuntime.recordingKey = null;

          if (blob.size > 0) {
            saveAudioClip(targetKey, blob)
              .then(function () {
                state.audioKeys.add(targetKey);
                updateAllAudioButtons();
                updateBarBadges();
                if (state.mapOpen) renderMapList();
                showToast('تم حفظ التسجيل الصوتي');
              })
              .catch(function () {
                showToast('تعذر حفظ التسجيل الصوتي');
                updateAllAudioButtons();
              });
          } else {
            updateAllAudioButtons();
          }
        };

        recorder.start();
        updateAllAudioButtons();
      })
      .catch(function () {
        showToast('تعذر الوصول إلى الميكروفون');
      });
  }

  function playAudioForKey(targetKey) {
    if (!targetKey) return;
    if (audioRuntime.player && audioRuntime.playingKey === targetKey) {
      stopPlayingAudio();
      return;
    }
    stopPlayingAudio();
    getAudioClip(targetKey)
      .then(function (blob) {
        if (!blob) {
          showToast('لا يوجد تسجيل محفوظ');
          return;
        }
        var url = URL.createObjectURL(blob);
        var audio = new Audio(url);
        audioRuntime.player = audio;
        audioRuntime.playingUrl = url;
        audioRuntime.playingKey = targetKey;
        updateAllAudioButtons();
        audio.onended = stopPlayingAudio;
        audio.onerror = function () {
          stopPlayingAudio();
          showToast('تعذر تشغيل التسجيل');
        };
        audio.play().catch(function () {
          stopPlayingAudio();
        });
      })
      .catch(function () {
        showToast('تعذر تحميل التسجيل');
      });
  }

  function deleteAudioForKey(targetKey) {
    if (!targetKey) return;
    if (audioRuntime.playingKey === targetKey) stopPlayingAudio();
    deleteAudioClip(targetKey)
      .then(function () {
        state.audioKeys.delete(targetKey);
        updateAllAudioButtons();
        updateBarBadges();
        if (state.mapOpen) renderMapList();
        showToast('تم حذف التسجيل الصوتي');
      })
      .catch(function () {
        showToast('تعذر حذف التسجيل');
      });
  }

  function syncAudioControlGroup(recBtn, playBtn, delBtn, key) {
    if (!recBtn || !playBtn || !delBtn) return;
    var hasClip = state.audioKeys.has(key);
    var isRec = audioRuntime.recordingKey === key;
    var isPlay = audioRuntime.playingKey === key;

    recBtn.classList.toggle('is-recording', isRec);
    recBtn.textContent = isRec ? '⏹ إيقاف' : '🎙 تسجيل';
    playBtn.classList.toggle('is-playing', isPlay);
    playBtn.textContent = isPlay ? '⏸ إيقاف' : '▶ تشغيل';
    playBtn.disabled = !hasClip || isRec;
    delBtn.disabled = !hasClip || isRec;
  }

  function updateAllAudioButtons() {
    syncAudioControlGroup(
      dom.notesRecBtn,
      dom.notesPlayBtn,
      dom.notesDelAudioBtn,
      slideAudioKey(state.currentSlide)
    );
    if (state.spotlightOpen) {
      syncAudioControlGroup(
        dom.spotRecBtn,
        dom.spotPlayBtn,
        dom.spotDelAudioBtn,
        wordAudioKey(state.currentSlide, state.spotlightWordKey)
      );
    }
  }

  /* Slide Navigation Engine */
  function getSlides() {
    return Array.prototype.slice.call(document.querySelectorAll(CFG.slideSelector));
  }

  function getCurrentIndex() {
    var slides = getSlides();
    for (var i = 0; i < slides.length; i++) {
      if (slides[i].classList.contains(CFG.activeClass)) {
        return i;
      }
    }
    return 0;
  }

  function extractSlideTitle(slide, idx) {
    if (!slide) return 'شريحة ' + (idx + 1);
    var selectors = ['h1', 'h2', '.eyebrow', '.kicker', '.title', '.head'];
    for (var i = 0; i < selectors.length; i++) {
      var found = slide.querySelector(selectors[i]);
      if (found) {
        var txt = (found.textContent || '').replace(/\s+/g, ' ').trim();
        if (txt) return txt;
      }
    }
    return 'شريحة ' + (idx + 1);
  }

  function jumpToSlide(targetIdx) {
    var slides = getSlides();
    if (!slides.length) return;
    var clamped = Math.max(0, Math.min(slides.length - 1, Number(targetIdx) || 0));
    var current = getCurrentIndex();

    if (window.__deck && typeof window.__deck.go === 'function') {
      window.__deck.go(clamped);
    } else if (typeof window.show === 'function') {
      window.show(clamped);
    } else if (clamped !== current) {
      var stepSelector = clamped > current ? CFG.nextSelector : CFG.prevSelector;
      var stepBtn = document.querySelector(stepSelector);
      var steps = Math.abs(clamped - current);
      if (stepBtn) {
        for (var i = 0; i < steps; i++) {
          stepBtn.click();
        }
      } else {
        for (var j = 0; j < slides.length; j++) {
          slides[j].classList.toggle(CFG.activeClass, j === clamped);
        }
      }
    }

    var actualIdx = getCurrentIndex();
    saveString(KEYS.pos, String(actualIdx));
    handleSlideSync(actualIdx, true);
  }

  function handleSlideSync(nextIdx, forceRefresh) {
    var slides = getSlides();
    state.totalSlides = slides.length;
    var changed = state.currentSlide !== nextIdx;
    if (changed) {
      stopRecordingIfActive(false);
      stopPlayingAudio();
      state.currentSlide = nextIdx;
      saveString(KEYS.pos, String(nextIdx));
    }

    if (changed || forceRefresh) {
      redrawAnnotationCanvas();
      updateBarBadges();
      if (state.mapOpen) renderMapList();
      if (state.notesOpen) syncNotesDrawer();
    }
  }

  function observeSlides() {
    if (slideObserver) slideObserver.disconnect();
    var slides = getSlides();
    if (!slides.length || typeof MutationObserver === 'undefined') return;
    slideObserver = new MutationObserver(function () {
      var idx = getCurrentIndex();
      if (idx !== state.currentSlide) {
        handleSlideSync(idx, true);
      }
    });
    for (var i = 0; i < slides.length; i++) {
      slideObserver.observe(slides[i], { attributes: true, attributeFilter: ['class'] });
    }
  }

  /* Per-Slide Drawing & Laser Canvas */
  function getSlideStrokes(slideIdx) {
    var key = String(slideIdx);
    if (!Array.isArray(state.drawBySlide[key])) {
      state.drawBySlide[key] = [];
    }
    return state.drawBySlide[key];
  }

  function persistDrawings() {
    var cleaned = {};
    var keys = Object.keys(state.drawBySlide);
    for (var i = 0; i < keys.length; i++) {
      var k = keys[i];
      if (Array.isArray(state.drawBySlide[k]) && state.drawBySlide[k].length > 0) {
        cleaned[k] = state.drawBySlide[k].slice(-MAX_STROKES_PER_SLIDE);
      }
    }
    state.drawBySlide = cleaned;

    var json = JSON.stringify(cleaned);
    if (json.length > MAX_DRAW_JSON_BYTES) {
      var curKey = String(state.currentSlide);
      var allKeys = Object.keys(cleaned);
      for (var j = 0; j < allKeys.length && json.length > MAX_DRAW_JSON_BYTES; j++) {
        if (allKeys[j] !== curKey) {
          delete cleaned[allKeys[j]];
          json = JSON.stringify(cleaned);
        }
      }
    }
    saveJson(KEYS.draw, cleaned);
  }

  function resizeAnnotationCanvas() {
    if (!dom.drawCanvas) return;
    var dpr = window.devicePixelRatio || 1;
    dom.drawCanvas.width = Math.max(1, Math.floor(window.innerWidth * dpr));
    dom.drawCanvas.height = Math.max(1, Math.floor(window.innerHeight * dpr));
    redrawAnnotationCanvas();
  }

  function drawStrokePath(ctx, stroke, alphaMultiplier, vw, vh) {
    var pts = stroke.pts;
    if (!pts || !pts.length) return;
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = stroke.color;

    if (stroke.tool === 'highlighter') {
      ctx.globalAlpha = 0.34 * alphaMultiplier;
      ctx.lineWidth = stroke.size;
    } else if (stroke.tool === 'laser') {
      ctx.globalAlpha = alphaMultiplier;
      ctx.lineWidth = Math.max(5, stroke.size * 0.9);
      ctx.shadowColor = stroke.color;
      ctx.shadowBlur = 16;
    } else {
      ctx.globalAlpha = alphaMultiplier;
      ctx.lineWidth = stroke.size;
    }

    var x0 = pts[0].rx * vw;
    var y0 = pts[0].ry * vh;

    ctx.beginPath();
    if (pts.length === 1) {
      ctx.arc(x0, y0, ctx.lineWidth / 2, 0, Math.PI * 2);
      ctx.fillStyle = stroke.color;
      ctx.fill();
    } else {
      ctx.moveTo(x0, y0);
      for (var i = 1; i < pts.length - 1; i++) {
        var xi = pts[i].rx * vw;
        var yi = pts[i].ry * vh;
        var xn = pts[i + 1].rx * vw;
        var yn = pts[i + 1].ry * vh;
        ctx.quadraticCurveTo(xi, yi, (xi + xn) / 2, (yi + yn) / 2);
      }
      var last = pts[pts.length - 1];
      ctx.lineTo(last.rx * vw, last.ry * vh);
      ctx.stroke();
    }
    ctx.restore();
  }

  function redrawAnnotationCanvas() {
    if (!dom.drawCanvas) return;
    var ctx = dom.drawCanvas.getContext('2d');
    if (!ctx) return;
    var vw = window.innerWidth || 1;
    var vh = window.innerHeight || 1;
    var dpr = window.devicePixelRatio || 1;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, vw, vh);

    if (state.drawActive || state.inkVisible) {
      var slideStrokes = getSlideStrokes(state.currentSlide);
      for (var i = 0; i < slideStrokes.length; i++) {
        drawStrokePath(ctx, slideStrokes[i], 1, vw, vh);
      }
      if (drawState.activeStroke && drawState.activeStroke.tool !== 'laser') {
        drawStrokePath(ctx, drawState.activeStroke, 1, vw, vh);
      }
    }

    var now = performance.now();
    var remainingLaser = [];
    for (var j = 0; j < drawState.laserStrokes.length; j++) {
      var ls = drawState.laserStrokes[j];
      var lastPt = ls.pts[ls.pts.length - 1];
      var age = now - (lastPt ? lastPt.t : now);
      if (age < 1400) {
        var alpha = Math.max(0, 1 - age / 1400);
        drawStrokePath(ctx, ls, alpha, vw, vh);
        remainingLaser.push(ls);
      }
    }
    drawState.laserStrokes = remainingLaser;

    if (drawState.laserStrokes.length > 0) {
      drawState.rafId = requestAnimationFrame(redrawAnnotationCanvas);
    } else {
      drawState.rafId = 0;
    }
  }

  function scheduleLaserLoop() {
    if (!drawState.rafId) {
      drawState.rafId = requestAnimationFrame(redrawAnnotationCanvas);
    }
  }

  function toNormPoint(clientX, clientY, withTime) {
    var vw = window.innerWidth || 1;
    var vh = window.innerHeight || 1;
    var pt = {
      rx: Math.round((clientX / vw) * 10000) / 10000,
      ry: Math.round((clientY / vh) * 10000) / 10000
    };
    if (withTime) pt.t = performance.now();
    return pt;
  }

  function wireAnnotationCanvas() {
    var canvas = dom.drawCanvas;
    if (!canvas) return;

    canvas.addEventListener('click', function (e) {
      if (state.drawActive) {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
      }
    });

    canvas.addEventListener('touchstart', function (e) {
      if (state.drawActive) e.stopPropagation();
    }, { passive: true });

    canvas.addEventListener('touchend', function (e) {
      if (state.drawActive) e.stopPropagation();
    }, { passive: true });

    canvas.addEventListener('pointerdown', function (e) {
      if (!state.drawActive || (e.button && e.button !== 0)) return;
      e.preventDefault();
      e.stopPropagation();
      try { canvas.setPointerCapture(e.pointerId); } catch (_err) { /* ignore */ }

      var sz = STROKE_SIZES[drawState.sizeIdx] || STROKE_SIZES[1];
      var width = drawState.tool === 'highlighter' ? sz.hi : sz.pen;
      var color = drawState.tool === 'laser'
        ? (drawState.color === '#D4AF37' ? '#D4AF37' : '#EF4444')
        : drawState.color;
      var pt = toNormPoint(e.clientX, e.clientY, drawState.tool === 'laser');

      var stroke = {
        tool: drawState.tool,
        color: color,
        size: width,
        pts: [pt]
      };
      drawState.activeStroke = stroke;
      if (stroke.tool === 'laser') {
        drawState.laserStrokes.push(stroke);
        scheduleLaserLoop();
      }
      redrawAnnotationCanvas();
    });

    canvas.addEventListener('pointermove', function (e) {
      if (!drawState.activeStroke) return;
      e.stopPropagation();
      var pts = drawState.activeStroke.pts;
      var prev = pts[pts.length - 1];
      var vw = window.innerWidth || 1;
      var vh = window.innerHeight || 1;
      var dx = e.clientX - prev.rx * vw;
      var dy = e.clientY - prev.ry * vh;
      if (dx * dx + dy * dy < 5) return;

      pts.push(toNormPoint(e.clientX, e.clientY, drawState.activeStroke.tool === 'laser'));
      if (drawState.activeStroke.tool === 'laser') {
        scheduleLaserLoop();
      } else {
        redrawAnnotationCanvas();
      }
    });

    function finishStroke(e) {
      if (!drawState.activeStroke) return;
      if (e) e.stopPropagation();
      if (drawState.activeStroke.tool !== 'laser') {
        var list = getSlideStrokes(state.currentSlide);
        list.push(drawState.activeStroke);
        if (list.length > MAX_STROKES_PER_SLIDE) {
          list.splice(0, list.length - MAX_STROKES_PER_SLIDE);
        }
        persistDrawings();
        if (state.mapOpen) renderMapList();
      }
      drawState.activeStroke = null;
      redrawAnnotationCanvas();
    }

    canvas.addEventListener('pointerup', finishStroke);
    canvas.addEventListener('pointercancel', finishStroke);
  }

  function setDrawActive(active) {
    state.drawActive = !!active;
    if (state.drawActive) {
      closeDrawers();
      if (state.spotlightMode) setSpotlightMode(false);
    }
    document.body.classList.toggle('hbds-draw-on', state.drawActive);
    if (dom.drawDock) dom.drawDock.hidden = !state.drawActive;
    if (dom.btnDraw) dom.btnDraw.classList.toggle('is-active', state.drawActive);
    if (state.drawActive) {
      resizeAnnotationCanvas();
    } else {
      redrawAnnotationCanvas();
    }
  }

  function undoSlideStroke() {
    var list = getSlideStrokes(state.currentSlide);
    if (!list.length) {
      showToast('لا توجد خطوط للتراجع');
      return;
    }
    list.pop();
    persistDrawings();
    redrawAnnotationCanvas();
    if (state.mapOpen) renderMapList();
  }

  function clearSlideStrokes() {
    var list = getSlideStrokes(state.currentSlide);
    if (!list.length) {
      showToast('السبورة فارغة بالفعل');
      return;
    }
    state.drawBySlide[String(state.currentSlide)] = [];
    persistDrawings();
    redrawAnnotationCanvas();
    if (state.mapOpen) renderMapList();
    showToast('تم مسح رسومات الشريحة');
  }

  /* Word Spotlight Modal */
  function setSpotlightMode(active) {
    state.spotlightMode = !!active;
    if (state.spotlightMode && state.drawActive) {
      setDrawActive(false);
    }
    document.body.classList.toggle('hbds-spotlight-mode', state.spotlightMode);
    if (dom.btnSpotlight) dom.btnSpotlight.classList.toggle('is-active', state.spotlightMode);
    if (state.spotlightMode) {
      showToast('عدسة الكلمات مفعلة: اضغطي على أي كلمة لتكبيرها');
    }
  }

  function resizeSpotlightCanvas() {
    if (!dom.spotCanvas || !dom.spotTraceWrap) return;
    var rect = dom.spotTraceWrap.getBoundingClientRect();
    var dpr = window.devicePixelRatio || 1;
    dom.spotCanvas.width = Math.max(1, Math.floor(rect.width * dpr));
    dom.spotCanvas.height = Math.max(1, Math.floor(rect.height * dpr));
    var ctx = dom.spotCanvas.getContext('2d');
    if (ctx) {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
  }

  function clearSpotlightCanvas() {
    if (!dom.spotCanvas) return;
    var ctx = dom.spotCanvas.getContext('2d');
    if (ctx) {
      ctx.clearRect(0, 0, dom.spotCanvas.width, dom.spotCanvas.height);
    }
  }

  function wireSpotlightCanvas() {
    var canvas = dom.spotCanvas;
    if (!canvas) return;
    var ctx = canvas.getContext('2d');

    function getPt(e) {
      var r = canvas.getBoundingClientRect();
      return { x: e.clientX - r.left, y: e.clientY - r.top };
    }

    canvas.addEventListener('pointerdown', function (e) {
      if (e.button && e.button !== 0) return;
      e.stopPropagation();
      try { canvas.setPointerCapture(e.pointerId); } catch (_err) { /* ignore */ }
      spotTrace.drawing = true;
      spotTrace.lastPt = getPt(e);
    });

    canvas.addEventListener('pointermove', function (e) {
      if (!spotTrace.drawing || !ctx) return;
      e.stopPropagation();
      var pt = getPt(e);
      ctx.strokeStyle = spotTrace.color;
      ctx.lineWidth = e.pointerType === 'pen' ? 4.5 : 5.5;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(spotTrace.lastPt.x, spotTrace.lastPt.y);
      ctx.lineTo(pt.x, pt.y);
      ctx.stroke();
      spotTrace.lastPt = pt;
    });

    function endTrace(e) {
      if (e) e.stopPropagation();
      spotTrace.drawing = false;
      spotTrace.lastPt = null;
    }

    canvas.addEventListener('pointerup', endTrace);
    canvas.addEventListener('pointercancel', endTrace);
  }

  function cloneCleanWordHtml(sourceEl) {
    var clone = sourceEl.cloneNode(true);
    var overlays = clone.querySelectorAll('.ov');
    for (var i = 0; i < overlays.length; i++) {
      overlays[i].parentNode.removeChild(overlays[i]);
    }
    return clone.innerHTML;
  }

  function openSpotlightForElement(targetEl) {
    if (!targetEl || !dom.spotlight || !dom.spotWord) return;
    stopRecordingIfActive(false);
    stopPlayingAudio();
    clearSpotlightCanvas();

    var cs = window.getComputedStyle(targetEl);
    var rawText = (targetEl.textContent || '').replace(/\s+/g, ' ').trim();
    state.spotlightWordKey = buildWordKey(rawText);
    state.spotlightOpen = true;

    dom.spotWord.innerHTML = cloneCleanWordHtml(targetEl);
    dom.spotWord.style.fontFamily = cs.fontFamily || '';
    dom.spotWord.classList.toggle('is-long', rawText.length > 22);
    if (dom.spotBadge) {
      dom.spotBadge.textContent = 'شريحة ' + (state.currentSlide + 1) + ' · ' + (CFG.titleAr || 'HoodBoard');
    }

    dom.spotlight.hidden = false;
    updateAllAudioButtons();
    requestAnimationFrame(resizeSpotlightCanvas);
  }

  function closeSpotlight() {
    if (!state.spotlightOpen) return;
    stopRecordingIfActive(false);
    stopPlayingAudio();
    state.spotlightOpen = false;
    if (dom.spotlight) dom.spotlight.hidden = true;
  }

  /* Slide Map Drawer & Notes Drawer */
  function closeDrawers() {
    state.mapOpen = false;
    state.notesOpen = false;
    if (dom.mapDrawer) dom.mapDrawer.hidden = true;
    if (dom.notesDrawer) dom.notesDrawer.hidden = true;
    if (dom.drawerBackdrop) dom.drawerBackdrop.hidden = true;
    if (dom.btnMap) dom.btnMap.classList.remove('is-active');
    if (dom.btnNotes) dom.btnNotes.classList.remove('is-active');
  }

  function openMapDrawer() {
    var nextOpen = !state.mapOpen;
    closeDrawers();
    if (!nextOpen) return;
    if (state.drawActive) setDrawActive(false);
    state.mapOpen = true;
    if (dom.drawerBackdrop) dom.drawerBackdrop.hidden = false;
    if (dom.mapDrawer) dom.mapDrawer.hidden = false;
    if (dom.btnMap) dom.btnMap.classList.add('is-active');
    renderMapList();
    requestAnimationFrame(function () {
      var cur = dom.mapList && dom.mapList.querySelector('.hbds-map-item.is-current');
      if (cur && typeof cur.scrollIntoView === 'function') {
        cur.scrollIntoView({ block: 'nearest' });
      }
    });
  }

  function openNotesDrawer() {
    var nextOpen = !state.notesOpen;
    closeDrawers();
    if (!nextOpen) return;
    if (state.drawActive) setDrawActive(false);
    state.notesOpen = true;
    if (dom.drawerBackdrop) dom.drawerBackdrop.hidden = false;
    if (dom.notesDrawer) dom.notesDrawer.hidden = false;
    if (dom.btnNotes) dom.btnNotes.classList.add('is-active');
    syncNotesDrawer();
  }

  function renderMapList() {
    if (!dom.mapList) return;
    var slides = getSlides();
    state.totalSlides = slides.length;
    dom.mapList.innerHTML = '';

    var doneCount = 0;
    var reviewCount = 0;

    for (var i = 0; i < slides.length; i++) {
      var idx = i;
      var key = String(idx);
      var status = state.mastery[key] || null;
      if (status === 'done') doneCount++;
      else if (status === 'review') reviewCount++;

      var item = el('button', 'hbds-map-item');
      item.type = 'button';
      if (idx === state.currentSlide) item.classList.add('is-current');

      var num = el('span', 'hbds-map-num', String(idx + 1));
      var lbl = el('span', 'hbds-map-label', extractSlideTitle(slides[idx], idx));
      var meta = el('span', 'hbds-map-meta');

      var hasNote = typeof state.notes[key] === 'string' && state.notes[key].trim() !== '';
      var hasAudio = state.audioKeys.has(slideAudioKey(idx));
      var hasDraw = Array.isArray(state.drawBySlide[key]) && state.drawBySlide[key].length > 0;

      if (hasNote) {
        var noteIc = makeSvg(['M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z', 'M14 2v6h6', 'M8 13h8', 'M8 17h5']);
        noteIc.setAttribute('title', 'ملاحظة');
        meta.appendChild(noteIc);
      }
      if (hasAudio) {
        var audIc = makeSvg(['M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z', 'M19 10v2a7 7 0 0 1-14 0v-2']);
        audIc.setAttribute('title', 'تسجيل صوتي');
        meta.appendChild(audIc);
      }
      if (hasDraw) {
        var drawIc = makeSvg(['M12 19l7-7 3 3-7 7-3 0z', 'M18 13l-1.5-7.5L2 2l3.5 14.5L13 18l5-5z']);
        drawIc.setAttribute('title', 'رسومات');
        meta.appendChild(drawIc);
      }

      var statusDot = el('span', 'hbds-map-status-dot');
      if (status === 'done') statusDot.classList.add('is-done');
      else if (status === 'review') statusDot.classList.add('is-review');
      meta.appendChild(statusDot);

      item.append(num, lbl, meta);
      (function (target) {
        item.addEventListener('click', function () {
          jumpToSlide(target);
          closeDrawers();
        });
      })(idx);

      dom.mapList.appendChild(item);
    }

    if (dom.mapSub) {
      dom.mapSub.textContent =
        'تم الشرح: ' + doneCount + ' · مراجعة: ' + reviewCount + ' · الإجمالي: ' + slides.length;
    }
  }

  function syncNotesDrawer() {
    var key = String(state.currentSlide);
    var slides = getSlides();
    var slideTitle = extractSlideTitle(slides[state.currentSlide], state.currentSlide);

    if (dom.notesSub) {
      dom.notesSub.textContent = 'شريحة ' + (state.currentSlide + 1) + ' من ' + (slides.length || 1) + ' · ' + slideTitle;
    }

    var status = state.mastery[key] || null;
    if (dom.btnMarkDone) dom.btnMarkDone.classList.toggle('is-done', status === 'done');
    if (dom.btnMarkReview) dom.btnMarkReview.classList.toggle('is-review', status === 'review');

    if (dom.notesInput) {
      dom.notesInput.value = state.notes[key] || '';
    }
    updateAllAudioButtons();
  }

  function setSlideMastery(targetStatus) {
    var key = String(state.currentSlide);
    if (state.mastery[key] === targetStatus) {
      delete state.mastery[key];
    } else {
      state.mastery[key] = targetStatus;
    }
    saveJson(KEYS.mastery, state.mastery);
    updateBarBadges();
    syncNotesDrawer();
    if (state.mapOpen) renderMapList();
  }

  function saveCurrentSlideNote(showFeedback) {
    if (!dom.notesInput) return;
    var key = String(state.currentSlide);
    var val = dom.notesInput.value.trim();
    if (!val) {
      delete state.notes[key];
    } else {
      state.notes[key] = dom.notesInput.value;
    }
    saveJson(KEYS.notes, state.notes);
    updateBarBadges();
    if (state.mapOpen) renderMapList();
    if (showFeedback) {
      showToast(val ? 'تم حفظ الملاحظة' : 'تم مسح الملاحظة');
    }
  }

  /* Quiz Reset & Reveal Helpers on Active Slide */
  function resetCurrentSlideQuiz() {
    var slides = getSlides();
    var active = slides[state.currentSlide];
    if (!active) return;

    var statusClasses = ['ok', 'no', 'bad', 'good'];
    var marked = active.querySelectorAll('.ok, .no, .bad, .good');
    for (var i = 0; i < marked.length; i++) {
      for (var c = 0; c < statusClasses.length; c++) {
        marked[i].classList.remove(statusClasses[c]);
      }
    }

    var fbs = active.querySelectorAll('.fb');
    for (var j = 0; j < fbs.length; j++) {
      fbs[j].textContent = '';
      for (var d = 0; d < statusClasses.length; d++) {
        fbs[j].classList.remove(statusClasses[d]);
      }
    }

    var buttons = active.querySelectorAll('button[disabled]');
    for (var b = 0; b < buttons.length; b++) {
      buttons[b].disabled = false;
    }

    var doneEl = active.querySelector('#done') || document.getElementById('done');
    if (doneEl && (active.contains(doneEl) || marked.length > 0 || fbs.length > 0)) {
      doneEl.style.display = 'none';
    }

    showToast('تم إعادة الاختبار للشريحة الحالية');
  }

  function toggleRevealAllCurrentSlide() {
    var slides = getSlides();
    var active = slides[state.currentSlide];
    if (!active) return;

    var reveals = active.querySelectorAll('.reveal');
    var taps = active.querySelectorAll('.tap');

    if (!reveals.length && !taps.length) {
      showToast('لا توجد عناصر مخفية في هذه الشريحة');
      return;
    }

    var shouldOpen = false;
    for (var i = 0; i < reveals.length; i++) {
      if (reveals[i].classList.contains('hide')) {
        shouldOpen = true;
        break;
      }
    }
    if (!shouldOpen) {
      for (var j = 0; j < taps.length; j++) {
        if (!taps[j].classList.contains('open')) {
          shouldOpen = true;
          break;
        }
      }
    }

    for (var r = 0; r < reveals.length; r++) {
      if (shouldOpen) {
        reveals[r].classList.remove('hide');
      } else {
        reveals[r].classList.add('hide');
      }
    }
    for (var t = 0; t < taps.length; t++) {
      if (shouldOpen) {
        taps[t].classList.add('open');
        taps[t].classList.remove('hide');
      } else {
        taps[t].classList.remove('open');
      }
    }

    showToast(shouldOpen ? 'تم كشف جميع الإجابات' : 'تم إخفاء الإجابات');
  }

  /* Bar Badges, Scale & Theme */
  function updateBarBadges() {
    var slides = getSlides();
    var total = slides.length || 1;
    var cur = Math.min(total, state.currentSlide + 1);
    if (dom.mapCounter) {
      dom.mapCounter.textContent = cur + ' / ' + total;
    }

    var key = String(state.currentSlide);
    var status = state.mastery[key] || null;
    if (dom.barMasteryDot) {
      dom.barMasteryDot.classList.remove('is-done', 'is-review');
      if (status === 'done') {
        dom.barMasteryDot.classList.add('is-done');
        dom.barMasteryDot.hidden = false;
      } else if (status === 'review') {
        dom.barMasteryDot.classList.add('is-review');
        dom.barMasteryDot.hidden = false;
      } else {
        dom.barMasteryDot.hidden = true;
      }
    }

    var hasNote = typeof state.notes[key] === 'string' && state.notes[key].trim() !== '';
    var hasAudio = state.audioKeys.has(slideAudioKey(state.currentSlide));
    if (dom.barNoteDot) {
      dom.barNoteDot.hidden = !(hasNote || hasAudio);
    }
  }

  function findDeckRoot() {
    var slides = getSlides();
    if (!slides.length) return document.body;
    var parent = slides[0].parentElement;
    if (parent && parent !== document.documentElement) {
      return parent;
    }
    return document.body;
  }

  function applyScale(nextScale) {
    var clamped = Math.round(Math.min(1.25, Math.max(0.85, nextScale)) * 100) / 100;
    state.scale = clamped;
    saveString(KEYS.scale, String(clamped));

    if (Math.abs(clamped - 1) < 0.005) {
      document.documentElement.style.fontSize = '';
      if (state.deckRoot && state.deckRoot !== document.documentElement) {
        state.deckRoot.style.fontSize = '';
      }
    } else {
      document.documentElement.style.fontSize = (state.baseHtmlFont * clamped).toFixed(2) + 'px';
      if (state.deckRoot && state.deckRoot !== document.body && state.deckRoot !== document.documentElement) {
        state.deckRoot.style.fontSize = (state.baseRootFont * clamped).toFixed(2) + 'px';
      }
    }

    if (dom.scaleLabel) dom.scaleLabel.textContent = Math.round(clamped * 100) + '%';
    if (dom.btnScaleDown) dom.btnScaleDown.disabled = clamped <= 0.86;
    if (dom.btnScaleUp) dom.btnScaleUp.disabled = clamped >= 1.24;

    requestAnimationFrame(function () {
      window.dispatchEvent(new Event('resize'));
    });
  }

  function applyTheme(theme) {
    var normalized = (theme === 'light' || theme === 'warm') ? 'light' : 'dark';
    state.theme = normalized;
    if (normalized === 'light') {
      document.documentElement.setAttribute('data-hb-theme', 'light');
    } else {
      document.documentElement.setAttribute('data-hb-theme', 'dark');
    }
  }

  function setZenMode(active) {
    state.zen = !!active;
    if (state.zen) closeDrawers();
    if (dom.bar) dom.bar.hidden = state.zen;
    if (dom.zenRestore) dom.zenRestore.hidden = !state.zen;
  }

  function handleBackToHoodBoard() {
    if (window.parent && window.parent !== window) {
      try {
        window.parent.postMessage({ type: 'hb:close-lesson' }, '*');
        return;
      } catch (_err) {
        /* fallback below */
      }
    }
    if (window.history.length > 1) {
      window.history.back();
    } else {
      window.location.href = '../index.html';
    }
  }

  /* Build Studio DOM */
  function buildStudioUI() {
    var root = el('div');
    root.id = 'hbds-root';
    root.setAttribute('dir', 'rtl');

    /* Top Floating Pill */
    var bar = el('div');
    bar.id = 'hbds-bar';
    bar.setAttribute('dir', 'rtl');
    stopBubble(bar);

    var btnBack = el('button', 'hbds-bar-btn hbds-bar-btn-brand');
    btnBack.type = 'button';
    btnBack.setAttribute('aria-label', 'العودة إلى HoodBoard');
    btnBack.append(
      makeSvg(['M19 12H5', 'M12 19l7-7-7-7']),
      el('span', null, 'HoodBoard')
    );
    btnBack.addEventListener('click', handleBackToHoodBoard);

    var btnMap = el('button', 'hbds-bar-btn');
    btnMap.type = 'button';
    var mapBadge = el('span', 'hbds-badge');
    var mapCounter = el('span', null, '1 / 1');
    var barMasteryDot = el('span', 'hbds-dot');
    barMasteryDot.hidden = true;
    mapBadge.append(mapCounter, barMasteryDot);
    btnMap.append(
      makeSvg(['M4 6h16', 'M4 12h16', 'M4 18h16']),
      el('span', null, 'الشرائح'),
      mapBadge
    );
    btnMap.addEventListener('click', openMapDrawer);

    var btnDraw = el('button', 'hbds-bar-btn');
    btnDraw.type = 'button';
    btnDraw.append(
      makeSvg(['M12 19l7-7 3 3-7 7H12z', 'M18 13l-1.5-7.5L2 2l3.5 14.5L13 18l5-5z']),
      el('span', null, 'سبورة')
    );
    btnDraw.addEventListener('click', function () {
      setDrawActive(!state.drawActive);
    });

    var btnSpotlight = el('button', 'hbds-bar-btn');
    btnSpotlight.type = 'button';
    btnSpotlight.append(
      makeSvg(['M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16z', 'M21 21l-4.35-4.35']),
      el('span', null, 'عدسة')
    );
    btnSpotlight.addEventListener('click', function () {
      setSpotlightMode(!state.spotlightMode);
    });

    var btnNotes = el('button', 'hbds-bar-btn');
    btnNotes.type = 'button';
    var barNoteDot = el('span', 'hbds-dot is-note');
    barNoteDot.hidden = true;
    btnNotes.append(
      makeSvg(['M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z', 'M14 2v6h6', 'M8 13h8', 'M8 17h5']),
      el('span', null, 'ملاحظات'),
      barNoteDot
    );
    btnNotes.addEventListener('click', openNotesDrawer);

    var sep1 = el('span', 'hbds-sep');

    var scaleGroup = el('div', 'hbds-scale-group');
    var btnScaleDown = el('button', 'hbds-bar-btn hbds-bar-btn-icon', 'A−');
    btnScaleDown.type = 'button';
    btnScaleDown.title = 'تصغير الخط';
    btnScaleDown.addEventListener('click', function () {
      applyScale(state.scale - 0.05);
    });
    var scaleLabel = el('span', 'hbds-scale-label', '100%');
    var btnScaleUp = el('button', 'hbds-bar-btn hbds-bar-btn-icon', 'A+');
    btnScaleUp.type = 'button';
    btnScaleUp.title = 'تكبير الخط';
    btnScaleUp.addEventListener('click', function () {
      applyScale(state.scale + 0.05);
    });
    scaleGroup.append(btnScaleDown, scaleLabel, btnScaleUp);

    var sep2 = el('span', 'hbds-sep');

    var btnZen = el('button', 'hbds-bar-btn');
    btnZen.type = 'button';
    btnZen.append(
      makeSvg(['M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94', 'M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19', 'M1 1l22 22']),
      el('span', null, 'إخفاء')
    );
    btnZen.addEventListener('click', function () {
      setZenMode(true);
    });

    bar.append(btnBack, btnMap, btnDraw, btnSpotlight, btnNotes, sep1, scaleGroup, sep2, btnZen);

    /* Zen Restore Pill */
    var zenRestore = el('button');
    zenRestore.id = 'hbds-zen-restore';
    zenRestore.type = 'button';
    zenRestore.hidden = true;
    zenRestore.textContent = 'HB';
    zenRestore.title = 'إظهار شريط HoodBoard';
    stopBubble(zenRestore);
    zenRestore.addEventListener('click', function () {
      setZenMode(false);
    });

    /* Full-Viewport Drawing Canvas */
    var drawCanvas = document.createElement('canvas');
    drawCanvas.id = 'hbds-draw-canvas';

    /* Drawing Tool Dock */
    var drawDock = el('div');
    drawDock.id = 'hbds-draw-dock';
    drawDock.setAttribute('dir', 'rtl');
    drawDock.hidden = true;
    stopBubble(drawDock);

    var toolDefs = [
      { id: 'pen', label: 'قلم', icon: ['M12 19l7-7 3 3-7 7H12z', 'M18 13l-1.5-7.5L2 2l3.5 14.5L13 18l5-5z'] },
      { id: 'highlighter', label: 'تظليل', icon: ['M9 11l-6 6v3h3l6-6', 'M22 12l-4.6 4.6a2 2 0 0 1-2.8 0l-5.2-5.2a2 2 0 0 1 0-2.8L14 4'] },
      { id: 'laser', label: 'ليزر', icon: ['M12 2v4', 'M12 18v4', 'M4.93 4.93l2.83 2.83', 'M16.24 16.24l2.83 2.83', 'M2 12h4', 'M18 12h4'] }
    ];
    var toolBtns = [];
    toolDefs.forEach(function (t) {
      var tb = el('button', 'hbds-bar-btn');
      tb.type = 'button';
      tb.setAttribute('data-tool', t.id);
      if (t.id === drawState.tool) tb.classList.add('is-active');
      tb.append(makeSvg(t.icon), el('span', null, t.label));
      tb.addEventListener('click', function () {
        drawState.tool = t.id;
        for (var i = 0; i < toolBtns.length; i++) {
          toolBtns[i].classList.toggle('is-active', toolBtns[i].getAttribute('data-tool') === t.id);
        }
      });
      toolBtns.push(tb);
      drawDock.appendChild(tb);
    });

    drawDock.appendChild(el('span', 'hbds-sep'));

    var colorBtns = [];
    COLORS.forEach(function (c) {
      var cb = el('button', 'hbds-color-dot');
      cb.type = 'button';
      cb.style.backgroundColor = c.hex;
      cb.title = c.label;
      if (c.hex === drawState.color) cb.classList.add('is-active');
      cb.addEventListener('click', function () {
        drawState.color = c.hex;
        for (var i = 0; i < colorBtns.length; i++) {
          colorBtns[i].classList.toggle('is-active', colorBtns[i] === cb);
        }
      });
      colorBtns.push(cb);
      drawDock.appendChild(cb);
    });

    drawDock.appendChild(el('span', 'hbds-sep'));

    var sizeBtns = [];
    STROKE_SIZES.forEach(function (s, idx) {
      var sb = el('button', 'hbds-size-btn', s.label);
      sb.type = 'button';
      if (idx === drawState.sizeIdx) sb.classList.add('is-active');
      sb.addEventListener('click', function () {
        drawState.sizeIdx = idx;
        for (var i = 0; i < sizeBtns.length; i++) {
          sizeBtns[i].classList.toggle('is-active', i === idx);
        }
      });
      sizeBtns.push(sb);
      drawDock.appendChild(sb);
    });

    drawDock.appendChild(el('span', 'hbds-sep'));

    var btnInkVis = el('button', 'hbds-bar-btn');
    btnInkVis.type = 'button';
    btnInkVis.title = 'إظهار/إخفاء الحبر بعد الإغلاق';
    btnInkVis.classList.add('is-active');
    btnInkVis.append(makeSvg(['M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z', 'M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z']));
    btnInkVis.addEventListener('click', function () {
      state.inkVisible = !state.inkVisible;
      btnInkVis.classList.toggle('is-active', state.inkVisible);
      showToast(state.inkVisible ? 'سيبقى الحبر ظاهراً على الشريحة' : 'سيختفي الحبر عند إغلاق السبورة');
    });

    var btnUndo = el('button', 'hbds-bar-btn');
    btnUndo.type = 'button';
    btnUndo.append(makeSvg(['M3 7v6h6', 'M21 17a9 9 0 0 0-9-9 9 9 0 0 0-6 2.3L3 13']), el('span', null, 'تراجع'));
    btnUndo.addEventListener('click', undoSlideStroke);

    var btnClearSlide = el('button', 'hbds-bar-btn');
    btnClearSlide.type = 'button';
    btnClearSlide.append(makeSvg(['M3 6h18', 'M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6', 'M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2']), el('span', null, 'مسح'));
    btnClearSlide.addEventListener('click', clearSlideStrokes);

    var btnCloseDraw = el('button', 'hbds-dock-close', 'إغلاق');
    btnCloseDraw.type = 'button';
    btnCloseDraw.addEventListener('click', function () {
      setDrawActive(false);
    });

    drawDock.append(btnInkVis, btnUndo, btnClearSlide, btnCloseDraw);

    /* Drawer Backdrop */
    var drawerBackdrop = el('div', 'hbds-drawer-backdrop');
    drawerBackdrop.hidden = true;
    stopBubble(drawerBackdrop);
    drawerBackdrop.addEventListener('click', closeDrawers);

    /* Slide Map Drawer */
    var mapDrawer = el('div');
    mapDrawer.id = 'hbds-map-drawer';
    mapDrawer.setAttribute('dir', 'rtl');
    mapDrawer.setAttribute('role', 'dialog');
    mapDrawer.setAttribute('aria-label', 'خريطة الشرائح');
    mapDrawer.hidden = true;
    stopBubble(mapDrawer);

    var mapHead = el('div', 'hbds-drawer-head');
    var mapTitleWrap = el('div', 'hbds-drawer-title-wrap');
    var mapTitle = el('h3', 'hbds-drawer-title', CFG.titleAr || 'الشرائح');
    var mapSub = el('p', 'hbds-drawer-sub', '');
    mapTitleWrap.append(mapTitle, mapSub);
    var mapCloseBtn = el('button', 'hbds-close-btn');
    mapCloseBtn.type = 'button';
    mapCloseBtn.setAttribute('aria-label', 'إغلاق');
    mapCloseBtn.appendChild(makeSvg(['M18 6L6 18', 'M6 6l12 12']));
    mapCloseBtn.addEventListener('click', closeDrawers);
    mapHead.append(mapTitleWrap, mapCloseBtn);

    var mapBody = el('div', 'hbds-drawer-body');
    var mapList = el('div', 'hbds-map-list');
    mapBody.appendChild(mapList);
    mapDrawer.append(mapHead, mapBody);

    /* Teacher Notes & Mastery Drawer */
    var notesDrawer = el('div');
    notesDrawer.id = 'hbds-notes-drawer';
    notesDrawer.setAttribute('dir', 'rtl');
    notesDrawer.setAttribute('role', 'dialog');
    notesDrawer.setAttribute('aria-label', 'ملاحظات المعلم');
    notesDrawer.hidden = true;
    stopBubble(notesDrawer);

    var notesHead = el('div', 'hbds-drawer-head');
    var notesTitleWrap = el('div', 'hbds-drawer-title-wrap');
    var notesTitle = el('h3', 'hbds-drawer-title', 'ملاحظات المعلم والإتقان');
    var notesSub = el('p', 'hbds-drawer-sub', '');
    notesTitleWrap.append(notesTitle, notesSub);
    var notesCloseBtn = el('button', 'hbds-close-btn');
    notesCloseBtn.type = 'button';
    notesCloseBtn.setAttribute('aria-label', 'إغلاق');
    notesCloseBtn.appendChild(makeSvg(['M18 6L6 18', 'M6 6l12 12']));
    notesCloseBtn.addEventListener('click', closeDrawers);
    notesHead.append(notesTitleWrap, notesCloseBtn);

    var notesBody = el('div', 'hbds-drawer-body');

    /* Mastery Box */
    var masteryBox = el('div', 'hbds-section-box');
    masteryBox.appendChild(el('span', 'hbds-section-label', 'حالة إتقان الشريحة'));
    var masteryRow = el('div', 'hbds-btn-row');
    var btnMarkDone = el('button', 'hbds-pill-btn', '✓ تم الشرح');
    btnMarkDone.type = 'button';
    btnMarkDone.addEventListener('click', function () { setSlideMastery('done'); });
    var btnMarkReview = el('button', 'hbds-pill-btn', '★ يحتاج مراجعة');
    btnMarkReview.type = 'button';
    btnMarkReview.addEventListener('click', function () { setSlideMastery('review'); });
    masteryRow.append(btnMarkDone, btnMarkReview);
    masteryBox.appendChild(masteryRow);

    /* Private Note Box */
    var noteBox = el('div', 'hbds-section-box');
    noteBox.appendChild(el('span', 'hbds-section-label', 'ملاحظة خاصة بهذه الشريحة'));
    var notesInput = el('textarea', 'hbds-textarea');
    notesInput.id = 'hbds-notes-input';
    notesInput.setAttribute('dir', 'rtl');
    notesInput.setAttribute('placeholder', 'اكتبي ملاحظاتك لهذه الشريحة هنا...');
    notesInput.addEventListener('input', function () {
      clearTimeout(noteSaveTimer);
      noteSaveTimer = setTimeout(function () {
        saveCurrentSlideNote(false);
      }, 250);
    });
    var noteActions = el('div', 'hbds-btn-row');
    var btnSaveNote = el('button', 'hbds-pill-btn is-gold', 'حفظ الملاحظة');
    btnSaveNote.type = 'button';
    btnSaveNote.addEventListener('click', function () {
      saveCurrentSlideNote(true);
    });
    var btnClearNote = el('button', 'hbds-pill-btn', 'مسح');
    btnClearNote.type = 'button';
    btnClearNote.addEventListener('click', function () {
      notesInput.value = '';
      saveCurrentSlideNote(true);
    });
    noteActions.append(btnSaveNote, btnClearNote);
    noteBox.append(notesInput, noteActions);

    /* Slide Voice Clip Box */
    var slideAudioBox = el('div', 'hbds-section-box');
    slideAudioBox.appendChild(el('span', 'hbds-section-label', 'تسجيل صوتي للشريحة'));
    var slideAudioRow = el('div', 'hbds-btn-row');
    var notesRecBtn = el('button', 'hbds-pill-btn', '🎙 تسجيل');
    notesRecBtn.type = 'button';
    notesRecBtn.addEventListener('click', function () {
      toggleRecordingForKey(slideAudioKey(state.currentSlide));
    });
    var notesPlayBtn = el('button', 'hbds-pill-btn', '▶ تشغيل');
    notesPlayBtn.type = 'button';
    notesPlayBtn.addEventListener('click', function () {
      playAudioForKey(slideAudioKey(state.currentSlide));
    });
    var notesDelAudioBtn = el('button', 'hbds-pill-btn', 'حذف الصوت');
    notesDelAudioBtn.type = 'button';
    notesDelAudioBtn.addEventListener('click', function () {
      deleteAudioForKey(slideAudioKey(state.currentSlide));
    });
    slideAudioRow.append(notesRecBtn, notesPlayBtn, notesDelAudioBtn);
    slideAudioBox.appendChild(slideAudioRow);

    /* Slide Quiz & Reveal Helpers */
    var toolsBox = el('div', 'hbds-section-box');
    toolsBox.appendChild(el('span', 'hbds-section-label', 'أدوات التفاعل للشريحة الحالية'));
    var toolsRow = el('div', 'hbds-btn-row');
    var btnResetQuiz = el('button', 'hbds-pill-btn', '↻ إعادة الاختبار');
    btnResetQuiz.type = 'button';
    btnResetQuiz.addEventListener('click', resetCurrentSlideQuiz);
    var btnRevealAll = el('button', 'hbds-pill-btn', '👁 كشف الكل');
    btnRevealAll.type = 'button';
    btnRevealAll.addEventListener('click', toggleRevealAllCurrentSlide);
    toolsRow.append(btnResetQuiz, btnRevealAll);
    toolsBox.appendChild(toolsRow);

    notesBody.append(masteryBox, noteBox, slideAudioBox, toolsBox);
    notesDrawer.append(notesHead, notesBody);

    /* Giant Word Spotlight Modal */
    var spotlight = el('div');
    spotlight.id = 'hbds-spotlight';
    spotlight.setAttribute('dir', 'rtl');
    spotlight.setAttribute('role', 'dialog');
    spotlight.setAttribute('aria-modal', 'true');
    spotlight.setAttribute('aria-label', 'عدسة تكبير الكلمة');
    spotlight.hidden = true;
    stopBubble(spotlight);
    spotlight.addEventListener('click', function (e) {
      if (e.target === spotlight) closeSpotlight();
    });

    var spotCard = el('div', 'hbds-spot-card');
    var spotHead = el('div', 'hbds-spot-head');
    var spotBadge = el('span', 'hbds-spot-badge', 'عدسة الكلمة');
    var spotCloseBtn = el('button', 'hbds-close-btn');
    spotCloseBtn.type = 'button';
    spotCloseBtn.setAttribute('aria-label', 'إغلاق');
    spotCloseBtn.appendChild(makeSvg(['M18 6L6 18', 'M6 6l12 12']));
    spotCloseBtn.addEventListener('click', closeSpotlight);
    spotHead.append(spotBadge, spotCloseBtn);

    var spotWordStage = el('div', 'hbds-spot-word-stage');
    var spotWord = el('div', 'hbds-spot-word');
    spotWord.setAttribute('dir', 'rtl');
    spotWordStage.appendChild(spotWord);

    var spotTraceWrap = el('div', 'hbds-spot-trace-wrap');
    var spotTraceHint = el('span', 'hbds-spot-trace-hint', 'لوحة التتبع والكتابة');
    var spotTraceLine = el('span', 'hbds-spot-trace-line');
    var spotCanvas = document.createElement('canvas');
    spotCanvas.id = 'hbds-spot-canvas';
    spotTraceWrap.append(spotTraceHint, spotTraceLine, spotCanvas);

    var spotControls = el('div', 'hbds-spot-controls');
    var spotColors = el('div', 'hbds-spot-colors');
    var spotColorBtns = [];
    COLORS.forEach(function (c) {
      var cb = el('button', 'hbds-color-dot');
      cb.type = 'button';
      cb.style.backgroundColor = c.hex;
      cb.title = c.label;
      if (c.hex === spotTrace.color) cb.classList.add('is-active');
      cb.addEventListener('click', function () {
        spotTrace.color = c.hex;
        for (var i = 0; i < spotColorBtns.length; i++) {
          spotColorBtns[i].classList.toggle('is-active', spotColorBtns[i] === cb);
        }
      });
      spotColorBtns.push(cb);
      spotColors.appendChild(cb);
    });
    var spotClearBtn = el('button', 'hbds-pill-btn', 'مسح الرسم');
    spotClearBtn.type = 'button';
    spotClearBtn.addEventListener('click', clearSpotlightCanvas);
    spotColors.appendChild(spotClearBtn);

    var spotAudioRow = el('div', 'hbds-btn-row');
    var spotRecBtn = el('button', 'hbds-pill-btn', '🎙 تسجيل');
    spotRecBtn.type = 'button';
    spotRecBtn.addEventListener('click', function () {
      toggleRecordingForKey(wordAudioKey(state.currentSlide, state.spotlightWordKey));
    });
    var spotPlayBtn = el('button', 'hbds-pill-btn', '▶ تشغيل');
    spotPlayBtn.type = 'button';
    spotPlayBtn.addEventListener('click', function () {
      playAudioForKey(wordAudioKey(state.currentSlide, state.spotlightWordKey));
    });
    var spotDelAudioBtn = el('button', 'hbds-pill-btn', 'حذف');
    spotDelAudioBtn.type = 'button';
    spotDelAudioBtn.addEventListener('click', function () {
      deleteAudioForKey(wordAudioKey(state.currentSlide, state.spotlightWordKey));
    });
    spotAudioRow.append(spotRecBtn, spotPlayBtn, spotDelAudioBtn);

    spotControls.append(spotColors, spotAudioRow);
    spotCard.append(spotHead, spotWordStage, spotTraceWrap, spotControls);
    spotlight.appendChild(spotCard);

    /* Toast */
    var toast = el('div');
    toast.id = 'hbds-toast';
    toast.setAttribute('role', 'status');
    toast.setAttribute('aria-live', 'polite');

    root.append(bar, zenRestore, drawCanvas, drawDock, drawerBackdrop, mapDrawer, notesDrawer, spotlight, toast);
    document.body.appendChild(root);

    dom = {
      root: root,
      bar: bar,
      btnBack: btnBack,
      btnMap: btnMap,
      mapCounter: mapCounter,
      barMasteryDot: barMasteryDot,
      btnDraw: btnDraw,
      btnSpotlight: btnSpotlight,
      btnNotes: btnNotes,
      barNoteDot: barNoteDot,
      btnScaleDown: btnScaleDown,
      scaleLabel: scaleLabel,
      btnScaleUp: btnScaleUp,
      zenRestore: zenRestore,
      drawCanvas: drawCanvas,
      drawDock: drawDock,
      drawerBackdrop: drawerBackdrop,
      mapDrawer: mapDrawer,
      mapSub: mapSub,
      mapList: mapList,
      notesDrawer: notesDrawer,
      notesSub: notesSub,
      btnMarkDone: btnMarkDone,
      btnMarkReview: btnMarkReview,
      notesInput: notesInput,
      notesRecBtn: notesRecBtn,
      notesPlayBtn: notesPlayBtn,
      notesDelAudioBtn: notesDelAudioBtn,
      spotlight: spotlight,
      spotBadge: spotBadge,
      spotWord: spotWord,
      spotTraceWrap: spotTraceWrap,
      spotCanvas: spotCanvas,
      spotRecBtn: spotRecBtn,
      spotPlayBtn: spotPlayBtn,
      spotDelAudioBtn: spotDelAudioBtn,
      toast: toast
    };
  }

  /* Global Event Wiring */
  function wireGlobalEvents() {
    /* Capture-phase click handler for Word Spotlight Magnifier */
    document.addEventListener('click', function (e) {
      if (!state.spotlightMode || state.drawActive || state.spotlightOpen || state.mapOpen || state.notesOpen) {
        return;
      }
      var t = e.target;
      if (!t || typeof t.closest !== 'function') return;
      if (t.closest('#hbds-root')) return;

      var wordEl = t.closest(WORD_SELECTOR);
      if (!wordEl) return;

      var slide = wordEl.closest(CFG.slideSelector);
      if (!slide || !slide.classList.contains(CFG.activeClass)) return;

      e.preventDefault();
      e.stopPropagation();
      e.stopImmediatePropagation();
      openSpotlightForElement(wordEl);
    }, true);

    /* Capture-phase keyboard guard for inputs, Escape, and Spotlight */
    document.addEventListener('keydown', function (e) {
      var target = e.target;
      var inStudioInput = Boolean(
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT' || target.isContentEditable) &&
        target.closest &&
        target.closest('#hbds-root')
      );

      if (e.key === 'Escape') {
        if (state.spotlightOpen) {
          e.preventDefault();
          e.stopPropagation();
          e.stopImmediatePropagation();
          closeSpotlight();
          return;
        }
        if (state.notesOpen || state.mapOpen) {
          e.preventDefault();
          e.stopPropagation();
          e.stopImmediatePropagation();
          closeDrawers();
          return;
        }
        if (state.drawActive) {
          e.preventDefault();
          e.stopPropagation();
          e.stopImmediatePropagation();
          setDrawActive(false);
          return;
        }
        if (inStudioInput && target.blur) {
          target.blur();
          e.stopPropagation();
          e.stopImmediatePropagation();
          return;
        }
      }

      if (inStudioInput) {
        e.stopPropagation();
        e.stopImmediatePropagation();
        return;
      }

      if (state.spotlightOpen || state.mapOpen || state.notesOpen) {
        if (e.key === 'ArrowLeft' || e.key === 'ArrowRight' || e.key === 'ArrowUp' || e.key === 'ArrowDown' || e.key === ' ') {
          e.preventDefault();
          e.stopPropagation();
          e.stopImmediatePropagation();
        }
      }
    }, true);

    /* Touch swipe ONLY for shaddah deck */
    if (CFG.id === 'shaddah') {
      var swipeStart = null;
      document.addEventListener('touchstart', function (e) {
        if (state.drawActive || state.spotlightOpen || state.mapOpen || state.notesOpen) {
          swipeStart = null;
          return;
        }
        if (!e.touches || e.touches.length !== 1) {
          swipeStart = null;
          return;
        }
        var t = e.target;
        if (t && t.closest && t.closest('#hbds-root, input, textarea, select')) {
          swipeStart = null;
          return;
        }
        swipeStart = {
          x: e.touches[0].clientX,
          y: e.touches[0].clientY,
          t: Date.now()
        };
      }, { passive: true });

      document.addEventListener('touchend', function (e) {
        if (!swipeStart || !e.changedTouches || !e.changedTouches.length) return;
        var dx = e.changedTouches[0].clientX - swipeStart.x;
        var dy = e.changedTouches[0].clientY - swipeStart.y;
        var dt = Date.now() - swipeStart.t;
        swipeStart = null;

        if (Math.abs(dx) > 54 && Math.abs(dx) > Math.abs(dy) * 1.4 && dt < 700) {
          if (dx < 0) {
            jumpToSlide(getCurrentIndex() + 1);
          } else {
            jumpToSlide(getCurrentIndex() - 1);
          }
        }
      }, { passive: true });
    }

    /* Hashchange & Resize Listeners */
    window.addEventListener('hashchange', function () {
      requestAnimationFrame(function () {
        var idx = getCurrentIndex();
        if (idx !== state.currentSlide) {
          handleSlideSync(idx, true);
        }
      });
    });

    window.addEventListener('resize', function () {
      resizeAnnotationCanvas();
      if (state.spotlightOpen) resizeSpotlightCanvas();
    });

    window.addEventListener('orientationchange', function () {
      setTimeout(function () {
        resizeAnnotationCanvas();
        if (state.spotlightOpen) resizeSpotlightCanvas();
      }, 220);
    });

    /* Parent Theme Bridge */
    window.addEventListener('message', function (e) {
      if (!e || !e.data || typeof e.data !== 'object') return;
      if (e.data.type === 'hb:theme' || e.data.type === 'hb:set-theme') {
        applyTheme(e.data.theme);
      }
    });

    /* Step-by-step Back button handler for parent HoodBoard PWA */
    window.__hbHandleBack = function () {
      if (state.spotlightOpen) {
        closeSpotlight();
        return true;
      }
      if (state.mapOpen || state.notesOpen) {
        closeDrawers();
        return true;
      }
      if (state.drawActive) {
        setDrawActive(false);
        return true;
      }
      if (state.spotlightMode) {
        setSpotlightMode(false);
        return true;
      }
      if (state.zen) {
        state.zen = false;
        if (dom.bar) dom.bar.classList.remove('hbds-hidden');
        if (dom.zenRestore) dom.zenRestore.classList.add('hbds-hidden');
        return true;
      }
      if (state.currentSlide > 0) {
        jumpToSlide(state.currentSlide - 1);
        return true;
      }
      return false;
    };
  }

  /* Initialization */
  function init() {
    document.documentElement.setAttribute('data-hb-deck', cfg.id);
    state.deckRoot = findDeckRoot();
    state.baseHtmlFont = parseFloat(window.getComputedStyle(document.documentElement).fontSize) || 16;
    state.baseRootFont = parseFloat(window.getComputedStyle(state.deckRoot).fontSize) || 16;

    state.mastery = loadJson(KEYS.mastery, {});
    state.notes = loadJson(KEYS.notes, {});
    state.drawBySlide = loadJson(KEYS.draw, {});

    var params = new URLSearchParams(window.location.search);
    var qTheme = params.get('theme');
    applyTheme(qTheme || 'dark');

    buildStudioUI();
    wireAnnotationCanvas();
    wireSpotlightCanvas();
    wireGlobalEvents();
    observeSlides();

    var savedScale = parseFloat(loadString(KEYS.scale) || '1');
    if (!isNaN(savedScale) && savedScale >= 0.85 && savedScale <= 1.25) {
      applyScale(savedScale);
    } else {
      applyScale(1);
    }

    var slides = getSlides();
    state.totalSlides = slides.length;
    var initialIdx = getCurrentIndex();
    var savedPos = parseInt(loadString(KEYS.pos) || '', 10);
    if (!window.location.hash && !isNaN(savedPos) && savedPos >= 0 && savedPos < slides.length && savedPos !== initialIdx) {
      jumpToSlide(savedPos);
    } else {
      state.currentSlide = initialIdx;
      handleSlideSync(initialIdx, true);
    }

    resizeAnnotationCanvas();
    syncAudioKeysFromDB();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
