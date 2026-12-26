(function () {
  'use strict';

  var CFG = window.__CFG__ || {
    notes: 'lesson.notes.v1',
    sel: 'lesson.sel.v1',
    file: 'lesson'
  };
  var LABELS = window.__LABELS__ || {};
  var MASTER_KEY = CFG.notes.indexOf('.notes.') !== -1
    ? CFG.notes.replace('.notes.', '.mastery.')
    : CFG.file + '.mastery.v1';
  var PREFS_KEY = 'hb.curriculum.prefs.v1';
  var SEC_KEY = 'hb.curriculum.sec.' + CFG.file;

  var DB_NAME = 'HoodBoardLessonAudioDB';
  var DB_STORE = 'clips';
  var DB_VERSION = 1;

  var COLORS = [
    { id: 'gold', hex: '#D4AF37', label: 'ذهبي' },
    { id: 'cobalt', hex: '#2563EB', label: 'أزرق' },
    { id: 'crimson', hex: '#EF4444', label: 'أحمر' },
    { id: 'emerald', hex: '#10B981', label: 'أخضر' }
  ];

  var STROKE_SIZES = [
    { id: 'sm', pen: 3, hi: 14, dot: 6, label: 'رفيع' },
    { id: 'md', pen: 6, hi: 22, dot: 10, label: 'متوسط' },
    { id: 'lg', pen: 11, hi: 34, dot: 14, label: 'سميك' }
  ];

  var state = {
    notes: {},
    selectedId: null,
    mastery: {},
    audioKeys: new Set(),
    viewMode: 'slides',
    tapMode: 'select',
    quizActive: false,
    drawActive: false,
    zen: false,
    theme: 'warm',
    fontScale: 1,
    filter: 'all',
    activeSecIdx: 0,
    editingNoteId: null
  };

  var spotlight = {
    open: false,
    sectionCells: [],
    index: 0,
    id: null,
    chainCells: [],
    chainRevealedUpTo: 0,
    penColor: COLORS[0].hex,
    drawing: false,
    lastPt: null
  };

  var drawState = {
    tool: 'pen',
    color: COLORS[0].hex,
    sizeIdx: 1,
    strokes: [],
    laserStrokes: [],
    activeStroke: null,
    rafId: 0
  };

  var audioRuntime = {
    dbPromise: null,
    recorder: null,
    stream: null,
    chunks: [],
    recordingCellId: null,
    player: null,
    playingUrl: null
  };

  var dom = {};
  var sections = [];
  var allCells = [];
  var cellById = new Map();
  var toastTimer = 0;
  var fitRaf = 0;
  var lastTapInfo = { id: null, time: 0 };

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

  function showToast(msg) {
    if (!dom.toast) return;
    dom.toast.textContent = msg;
    dom.toast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      dom.toast.classList.remove('show');
    }, 2300);
  }

  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = text;
    return node;
  }

  function cloneCellContentInto(targetEl, cellId) {
    var cell = cellById.get(cellId);
    if (cell) {
      targetEl.innerHTML = cell.innerHTML;
    } else {
      targetEl.textContent = LABELS[cellId] || cellId || '';
    }
  }

  function audioKeyForCell(cellId) {
    return CFG.file + '::' + cellId;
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
        var store = tx.objectStore(DB_STORE);
        store.put(blob, key);
        tx.oncomplete = function () { resolve(); };
        tx.onerror = function () { reject(tx.error); };
      });
    });
  }

  function getAudioClip(key) {
    return openAudioDB().then(function (db) {
      return new Promise(function (resolve, reject) {
        var tx = db.transaction(DB_STORE, 'readonly');
        var store = tx.objectStore(DB_STORE);
        var req = store.get(key);
        req.onsuccess = function () { resolve(req.result || null); };
        req.onerror = function () { reject(req.error); };
      });
    });
  }

  function deleteAudioClip(key) {
    return openAudioDB().then(function (db) {
      return new Promise(function (resolve, reject) {
        var tx = db.transaction(DB_STORE, 'readwrite');
        var store = tx.objectStore(DB_STORE);
        store.delete(key);
        tx.oncomplete = function () { resolve(); };
        tx.onerror = function () { reject(tx.error); };
      });
    });
  }

  function listAudioKeys() {
    return openAudioDB().then(function (db) {
      return new Promise(function (resolve, reject) {
        var tx = db.transaction(DB_STORE, 'readonly');
        var store = tx.objectStore(DB_STORE);
        var req = store.getAllKeys();
        req.onsuccess = function () { resolve(req.result || []); };
        req.onerror = function () { reject(req.error); };
      });
    });
  }

  function syncAudioKeysFromDB() {
    var prefix = CFG.file + '::';
    listAudioKeys()
      .then(function (keys) {
        state.audioKeys.clear();
        for (var i = 0; i < keys.length; i++) {
          var k = String(keys[i]);
          if (k.indexOf(prefix) === 0) {
            state.audioKeys.add(k.slice(prefix.length));
          }
        }
        allCells.forEach(function (cell) {
          var id = cell.getAttribute('data-id');
          cell.classList.toggle('hb-has-audio', state.audioKeys.has(id));
        });
        if (spotlight.open) {
          updateSpotlightAudioButtons();
        }
      })
      .catch(function () {
        /* IndexedDB unavailable in restricted context */
      });
  }

  /* Responsive Text Fitting */
  function fitAll() {
    cancelAnimationFrame(fitRaf);
    fitRaf = requestAnimationFrame(function () {
      var texts = document.querySelectorAll('.cell .t.nw');
      for (var i = 0; i < texts.length; i++) {
        texts[i].style.fontSize = '';
      }
      for (var j = 0; j < texts.length; j++) {
        var t = texts[j];
        var cell = t.parentElement;
        if (!cell || cell.offsetParent === null) continue;
        var avail = cell.clientWidth - 10;
        if (avail <= 8) continue;
        var sw = t.scrollWidth;
        if (sw > avail) {
          var currentSize = parseFloat(getComputedStyle(t).fontSize);
          if (currentSize > 0) {
            var nextSize = Math.max(11, currentSize * (avail / sw));
            t.style.fontSize = nextSize.toFixed(2) + 'px';
          }
        }
      }
    });
  }

  /* Preferences & Theme */
  function loadPrefs() {
    var prefs = loadJson(PREFS_KEY, {});
    if (prefs.theme === 'dark' || prefs.theme === 'warm') state.theme = prefs.theme;
    if (typeof prefs.fontScale === 'number') {
      state.fontScale = Math.min(1.45, Math.max(0.85, prefs.fontScale));
    }
    if (prefs.viewMode === 'slides' || prefs.viewMode === 'all') {
      state.viewMode = prefs.viewMode;
    }
    if (typeof prefs.zen === 'boolean') state.zen = prefs.zen;

    var params = new URLSearchParams(window.location.search);
    var qTheme = params.get('theme');
    if (qTheme === 'dark' || qTheme === 'warm' || qTheme === 'light') {
      state.theme = qTheme === 'dark' ? 'dark' : 'warm';
    }

    var savedSec = parseInt(loadString(SEC_KEY) || '0', 10);
    if (!isNaN(savedSec) && savedSec >= 0 && savedSec < sections.length) {
      state.activeSecIdx = savedSec;
    }
  }

  function savePrefs() {
    saveJson(PREFS_KEY, {
      theme: state.theme,
      fontScale: state.fontScale,
      viewMode: state.viewMode,
      zen: state.zen
    });
  }

  function applyTheme(theme) {
    state.theme = theme === 'dark' ? 'dark' : 'warm';
    if (state.theme === 'dark') {
      document.documentElement.setAttribute('data-lesson-theme', 'dark');
    } else {
      document.documentElement.removeAttribute('data-lesson-theme');
    }
    var metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute('content', state.theme === 'dark' ? '#0E111A' : '#FFF7EA');
    }
    if (dom.btnTheme) {
      dom.btnTheme.textContent = state.theme === 'dark' ? '☀️ نهاري' : '🌙 ليلي';
      dom.btnTheme.classList.toggle('is-active', state.theme === 'dark');
    }
    savePrefs();
  }

  function applyFontScale(nextScale) {
    state.fontScale = Math.round(Math.min(1.45, Math.max(0.85, nextScale)) * 100) / 100;
    document.documentElement.style.setProperty('--hb-font-scale', String(state.fontScale));
    if (dom.btnFontMinus) dom.btnFontMinus.disabled = state.fontScale <= 0.86;
    if (dom.btnFontPlus) dom.btnFontPlus.disabled = state.fontScale >= 1.44;
    savePrefs();
    fitAll();
  }

  function applyZenMode(active) {
    state.zen = !!active;
    document.body.classList.toggle('hb-lesson-zen', state.zen);
    if (dom.btnZen) dom.btnZen.classList.toggle('is-active', state.zen);
    savePrefs();
  }

  function applyViewMode(mode) {
    state.viewMode = mode === 'all' ? 'all' : 'slides';
    document.body.classList.toggle('hb-mode-slides', state.viewMode === 'slides');
    if (dom.btnViewSlides) dom.btnViewSlides.classList.toggle('is-active', state.viewMode === 'slides');
    if (dom.btnViewAll) dom.btnViewAll.classList.toggle('is-active', state.viewMode === 'all');
    savePrefs();
    updateSectionFocusUI();
    fitAll();
  }

  function applyTapMode(mode) {
    state.tapMode = mode;
    if (dom.tapSegBtns) {
      dom.tapSegBtns.forEach(function (btn) {
        btn.classList.toggle('is-active', btn.getAttribute('data-tap') === mode);
      });
    }
  }

  function applyQuizMode(active) {
    state.quizActive = !!active;
    document.body.classList.toggle('hb-quiz-active', state.quizActive);
    if (!state.quizActive) {
      allCells.forEach(function (c) { c.classList.remove('hb-revealed'); });
    }
    if (dom.btnQuiz) {
      dom.btnQuiz.classList.toggle('is-active', state.quizActive);
      dom.btnQuiz.setAttribute('aria-pressed', state.quizActive ? 'true' : 'false');
    }
  }

  /* Build Studio Chrome & Modals */
  function buildStudioUI() {
    var page = document.querySelector('.page');
    var hero = document.querySelector('.hero');
    var main = document.querySelector('main');
    var h1 = hero ? hero.querySelector('h1') : null;
    var lessonTitle = h1 ? h1.textContent.trim() : document.title;

    /* Sticky Top Bar */
    var topbar = el('header', 'hb-lesson-topbar');
    var inner = el('div', 'hb-topbar-inner');

    var backBtn = el('button', 'hb-back-btn', '← العودة');
    backBtn.type = 'button';
    backBtn.setAttribute('aria-label', 'العودة إلى السبورة');
    backBtn.addEventListener('click', handleBackClick);

    var titleEl = el('h2', 'hb-topbar-title', lessonTitle);

    /* View Toggle */
    var viewSeg = el('div', 'hb-seg');
    var btnSlides = el('button', 'hb-seg-btn', 'شرائح');
    btnSlides.type = 'button';
    btnSlides.addEventListener('click', function () { applyViewMode('slides'); });
    var btnAll = el('button', 'hb-seg-btn', 'الكل');
    btnAll.type = 'button';
    btnAll.addEventListener('click', function () { applyViewMode('all'); });
    viewSeg.append(btnSlides, btnAll);

    /* Tap Mode Segmented Pill */
    var tapSeg = el('div', 'hb-seg');
    var tapModes = [
      { id: 'select', label: 'تحديد' },
      { id: 'zoom', label: 'تكبير' },
      { id: 'mastered', label: 'متقَن ✓' },
      { id: 'review', label: 'مراجعة ★' }
    ];
    var tapBtns = [];
    tapModes.forEach(function (m) {
      var b = el('button', 'hb-seg-btn', m.label);
      b.type = 'button';
      b.setAttribute('data-tap', m.id);
      b.addEventListener('click', function () { applyTapMode(m.id); });
      tapBtns.push(b);
      tapSeg.appendChild(b);
    });

    /* Action Toggles */
    var toolsGroup = el('div', 'hb-topbar-group');

    var btnQuiz = el('button', 'hb-tb-btn', '؟ اختبار');
    btnQuiz.type = 'button';
    btnQuiz.setAttribute('data-quiz', 'on');
    btnQuiz.setAttribute('aria-pressed', 'false');
    btnQuiz.addEventListener('click', function () {
      applyQuizMode(!state.quizActive);
      showToast(state.quizActive ? 'تم تفعيل وضع الاختبار — اضغطي على البطاقة لكشفها' : 'تم إيقاف وضع الاختبار');
    });

    var btnDraw = el('button', 'hb-tb-btn', '✏️ سبورة');
    btnDraw.type = 'button';
    btnDraw.setAttribute('data-draw', 'on');
    btnDraw.addEventListener('click', function () {
      toggleDrawMode(!state.drawActive);
    });

    var btnFontMinus = el('button', 'hb-tb-btn', 'A−');
    btnFontMinus.type = 'button';
    btnFontMinus.setAttribute('aria-label', 'تصغير الخط');
    btnFontMinus.addEventListener('click', function () { applyFontScale(state.fontScale - 0.1); });

    var btnFontPlus = el('button', 'hb-tb-btn', 'A+');
    btnFontPlus.type = 'button';
    btnFontPlus.setAttribute('aria-label', 'تكبير الخط');
    btnFontPlus.addEventListener('click', function () { applyFontScale(state.fontScale + 0.1); });

    var btnTheme = el('button', 'hb-tb-btn', '🌙 ليلي');
    btnTheme.type = 'button';
    btnTheme.addEventListener('click', function () {
      applyTheme(state.theme === 'dark' ? 'warm' : 'dark');
    });

    var btnZen = el('button', 'hb-tb-btn', '⛶ تركيز');
    btnZen.type = 'button';
    btnZen.addEventListener('click', function () {
      applyZenMode(!state.zen);
    });

    toolsGroup.append(btnQuiz, btnDraw, btnFontMinus, btnFontPlus, btnTheme, btnZen);
    inner.append(backBtn, titleEl, viewSeg, tapSeg, toolsGroup);
    topbar.appendChild(inner);
    document.body.insertBefore(topbar, document.body.firstChild);

    /* Section Navigation + Progress Deck */
    var deck = el('div', 'hb-studio-deck');
    var secNav = el('nav', 'hb-sec-nav');
    secNav.setAttribute('aria-label', 'أقسام الدرس');

    var secPills = [];
    sections.forEach(function (sec, idx) {
      var titleNode = sec.querySelector('.sec-title');
      var secTitle = titleNode ? titleNode.textContent.trim() : String(idx + 1);
      var pill = el('button', 'hb-sec-pill');
      pill.type = 'button';
      var numBadge = el('span', 'hb-sec-num', String(idx + 1));
      var lbl = el('span', '', secTitle);
      var dot = el('span', 'hb-sec-dot');
      pill.append(numBadge, lbl, dot);
      pill.addEventListener('click', function () {
        setActiveSection(idx, true);
      });
      secNav.appendChild(pill);
      secPills.push({ pill: pill, dot: dot, title: secTitle });
    });

    var progWrap = el('div', 'hb-progress-wrap');
    var progStats = el('div', 'hb-progress-stats');
    var progTrack = el('div', 'hb-progress-track');
    var fillM = el('div', 'hb-progress-fill-mastered');
    var fillR = el('div', 'hb-progress-fill-review');
    progTrack.append(fillM, fillR);

    var statBadges = el('div', 'hb-stat-badges');
    var statM = el('span', 'hb-stat-m', '✓ 0');
    var statR = el('span', 'hb-stat-r', '★ 0');
    var statTotal = el('span', '', '/ ' + allCells.length);
    statBadges.append(statM, statR, statTotal);
    progStats.append(progTrack, statBadges);

    var filterWrap = el('div', 'hb-filter-chips');
    var filters = [
      { id: 'all', label: 'الكل' },
      { id: 'review', label: 'للمراجعة ★' },
      { id: 'unmastered', label: 'غير متقن' }
    ];
    var filterBtns = [];
    filters.forEach(function (f) {
      var fb = el('button', 'hb-filter-chip', f.label);
      fb.type = 'button';
      fb.setAttribute('data-filter', f.id);
      fb.addEventListener('click', function () { applyFilter(f.id); });
      filterBtns.push(fb);
      filterWrap.appendChild(fb);
    });

    progWrap.append(progStats, filterWrap);

    /* Inline Quiz Action Bar (Reveal All, Hide All, Random Card) */
    var quizBar = el('div', 'hb-quiz-bar');
    var quizLbl = el('span', 'hb-quiz-bar-label', 'وضع الاختبار نشط — اضغط على أي بطاقة لكشفها');
    var quizActions = el('div', 'hb-quiz-bar-actions');

    var btnRevealAll = el('button', 'hb-tb-btn', 'إظهار الكل');
    btnRevealAll.type = 'button';
    btnRevealAll.addEventListener('click', function () {
      var target = state.viewMode === 'slides' && sections[state.activeSecIdx]
        ? sections[state.activeSecIdx].querySelectorAll('.cell[data-id]')
        : allCells;
      for (var r = 0; r < target.length; r++) target[r].classList.add('hb-revealed');
    });

    var btnHideAll = el('button', 'hb-tb-btn', 'إخفاء الكل');
    btnHideAll.type = 'button';
    btnHideAll.addEventListener('click', function () {
      var target = state.viewMode === 'slides' && sections[state.activeSecIdx]
        ? sections[state.activeSecIdx].querySelectorAll('.cell[data-id]')
        : allCells;
      for (var h = 0; h < target.length; h++) target[h].classList.remove('hb-revealed');
    });

    var btnRandomQuiz = el('button', 'hb-tb-btn', '🎲 بطاقة عشوائية');
    btnRandomQuiz.type = 'button';
    btnRandomQuiz.addEventListener('click', function () {
      var sec = sections[state.activeSecIdx];
      var pool = sec ? Array.prototype.slice.call(sec.querySelectorAll('.cell[data-id]')) : allCells;
      if (!pool.length) return;
      var chosen = pool[Math.floor(Math.random() * pool.length)];
      if (chosen) openSpotlight(chosen.getAttribute('data-id'));
    });

    quizActions.append(btnRevealAll, btnHideAll, btnRandomQuiz);
    quizBar.append(quizLbl, quizActions);

    deck.append(secNav, progWrap, quizBar);
    if (page && main) {
      page.insertBefore(deck, main);
    }

    /* Section Pager */
    var pager = el('div', 'hb-sec-pager');
    var btnPrevSec = el('button', 'hb-pager-btn');
    btnPrevSec.type = 'button';
    var prevSpan = el('span', '', '→ السابق');
    btnPrevSec.appendChild(prevSpan);
    btnPrevSec.addEventListener('click', function () {
      if (state.activeSecIdx > 0) setActiveSection(state.activeSecIdx - 1, true);
    });

    var pagerCounter = el('div', 'hb-pager-counter', '1 / ' + sections.length);

    var btnNextSec = el('button', 'hb-pager-btn');
    btnNextSec.type = 'button';
    var nextSpan = el('span', '', 'التالي ←');
    btnNextSec.appendChild(nextSpan);
    btnNextSec.addEventListener('click', function () {
      if (state.activeSecIdx < sections.length - 1) setActiveSection(state.activeSecIdx + 1, true);
    });

    pager.append(btnPrevSec, pagerCounter, btnNextSec);
    if (page && main && main.nextSibling) {
      page.insertBefore(pager, main.nextSibling);
    } else if (page) {
      page.appendChild(pager);
    }

    /* Spotlight Flashcard Modal */
    var spBackdrop = el('div', 'hb-spotlight-backdrop');
    spBackdrop.hidden = true;
    var spCard = el('div', 'hb-spotlight-card');
    spCard.setAttribute('role', 'dialog');
    spCard.setAttribute('aria-modal', 'true');
    spCard.setAttribute('aria-label', 'بطاقة العرض المكبرة');

    var spHead = el('div', 'hb-spotlight-head');
    var spMeta = el('div', 'hb-spotlight-meta');
    var spSecBadge = el('span', 'hb-spotlight-sec-badge');
    var spCounter = el('span', 'hb-spotlight-counter');
    spMeta.append(spSecBadge, spCounter);
    var spClose = el('button', 'hb-spotlight-close', '×');
    spClose.type = 'button';
    spClose.setAttribute('aria-label', 'إغلاق');
    spClose.addEventListener('click', closeSpotlight);
    spHead.append(spMeta, spClose);

    var spStage = el('div', 'hb-spotlight-stage');
    var spWord = el('div', 'hb-spotlight-word');
    var spCanvas = el('canvas', 'hb-spotlight-draw-canvas');
    spStage.append(spWord, spCanvas);

    var spPenBar = el('div', 'hb-spotlight-penbar');
    var spColorWrap = el('div', 'hb-pen-colors');
    var spColorBtns = [];
    COLORS.forEach(function (c, i) {
      var dotBtn = el('button', 'hb-color-dot' + (i === 0 ? ' is-active' : ''));
      dotBtn.type = 'button';
      dotBtn.style.backgroundColor = c.hex;
      dotBtn.setAttribute('aria-label', c.label);
      dotBtn.addEventListener('click', function () {
        spotlight.penColor = c.hex;
        spColorBtns.forEach(function (b) { b.classList.remove('is-active'); });
        dotBtn.classList.add('is-active');
      });
      spColorBtns.push(dotBtn);
      spColorWrap.appendChild(dotBtn);
    });
    var spClearCanvasBtn = el('button', 'hb-sp-btn', 'مسح الرسم');
    spClearCanvasBtn.type = 'button';
    spClearCanvasBtn.addEventListener('click', clearSpotlightCanvas);
    spPenBar.append(spColorWrap, spClearCanvasBtn);

    var spChainBar = el('div', 'hb-chain-bar');
    spChainBar.hidden = true;

    var spActions = el('div', 'hb-spotlight-actions');
    var spNav = el('div', 'hb-spotlight-nav');
    var spPrevBtn = el('button', 'hb-sp-nav-btn', '→ السابق');
    spPrevBtn.type = 'button';
    spPrevBtn.addEventListener('click', function () { stepSpotlight(-1); });
    var spNextBtn = el('button', 'hb-sp-nav-btn', 'التالي ←');
    spNextBtn.type = 'button';
    spNextBtn.addEventListener('click', function () { stepSpotlight(1); });
    var spRandBtn = el('button', 'hb-sp-nav-btn', '🎲');
    spRandBtn.type = 'button';
    spRandBtn.setAttribute('aria-label', 'بطاقة عشوائية');
    spRandBtn.addEventListener('click', pickRandomSpotlight);
    spNav.append(spPrevBtn, spRandBtn, spNextBtn);

    var spTools = el('div', 'hb-spotlight-tools');
    var spMasterBtn = el('button', 'hb-sp-btn', '✓ متقَن');
    spMasterBtn.type = 'button';
    spMasterBtn.addEventListener('click', function () {
      if (spotlight.id) toggleMasteryState(spotlight.id, 'mastered');
    });

    var spReviewBtn = el('button', 'hb-sp-btn', '★ مراجعة');
    spReviewBtn.type = 'button';
    spReviewBtn.addEventListener('click', function () {
      if (spotlight.id) toggleMasteryState(spotlight.id, 'review');
    });

    var spNoteBtn = el('button', 'hb-sp-btn', '📝 ملاحظة');
    spNoteBtn.type = 'button';
    spNoteBtn.addEventListener('click', function () {
      if (spotlight.id) openNoteModal(spotlight.id);
    });

    var spRecBtn = el('button', 'hb-sp-btn', '🎙️ تسجيل');
    spRecBtn.type = 'button';
    spRecBtn.addEventListener('click', toggleRecordingForSpotlight);

    var spPlayBtn = el('button', 'hb-sp-btn', '🔊 تشغيل');
    spPlayBtn.type = 'button';
    spPlayBtn.addEventListener('click', playSpotlightAudio);

    var spDelAudioBtn = el('button', 'hb-sp-btn', '✕');
    spDelAudioBtn.type = 'button';
    spDelAudioBtn.setAttribute('aria-label', 'حذف التسجيل');
    spDelAudioBtn.addEventListener('click', deleteSpotlightAudio);

    spTools.append(spMasterBtn, spReviewBtn, spNoteBtn, spRecBtn, spPlayBtn, spDelAudioBtn);
    spActions.append(spNav, spTools);
    spCard.append(spHead, spStage, spPenBar, spChainBar, spActions);
    spBackdrop.appendChild(spCard);
    document.body.appendChild(spBackdrop);

    /* Full-Screen Live Annotation Overlay */
    var drawCanvas = el('canvas', 'hb-draw-canvas');
    var drawDock = el('div', 'hb-draw-dock');
    drawDock.hidden = true;

    var toolBtns = [];
    [
      { id: 'pen', label: '✏️ قلم' },
      { id: 'highlighter', label: '🖍️ تظليل' },
      { id: 'laser', label: '🔴 ليزر' }
    ].forEach(function (t, i) {
      var tb = el('button', 'hb-tb-btn' + (i === 0 ? ' is-active' : ''), t.label);
      tb.type = 'button';
      tb.addEventListener('click', function () {
        drawState.tool = t.id;
        toolBtns.forEach(function (b) { b.classList.remove('is-active'); });
        tb.classList.add('is-active');
      });
      toolBtns.push(tb);
      drawDock.appendChild(tb);
    });

    drawDock.appendChild(el('span', 'hb-dock-sep'));

    var dockColorWrap = el('div', 'hb-pen-colors');
    var dockColorBtns = [];
    COLORS.forEach(function (c, i) {
      var db = el('button', 'hb-color-dot' + (i === 0 ? ' is-active' : ''));
      db.type = 'button';
      db.style.backgroundColor = c.hex;
      db.setAttribute('aria-label', c.label);
      db.addEventListener('click', function () {
        drawState.color = c.hex;
        dockColorBtns.forEach(function (b) { b.classList.remove('is-active'); });
        db.classList.add('is-active');
      });
      dockColorBtns.push(db);
      dockColorWrap.appendChild(db);
    });
    drawDock.appendChild(dockColorWrap);
    drawDock.appendChild(el('span', 'hb-dock-sep'));

    var sizeBtns = [];
    STROKE_SIZES.forEach(function (sz, i) {
      var sb = el('button', 'hb-size-btn' + (i === 1 ? ' is-active' : ''));
      sb.type = 'button';
      sb.setAttribute('aria-label', sz.label);
      var dot = el('span');
      dot.style.width = sz.dot + 'px';
      dot.style.height = sz.dot + 'px';
      sb.appendChild(dot);
      sb.addEventListener('click', function () {
        drawState.sizeIdx = i;
        sizeBtns.forEach(function (b) { b.classList.remove('is-active'); });
        sb.classList.add('is-active');
      });
      sizeBtns.push(sb);
      drawDock.appendChild(sb);
    });

    drawDock.appendChild(el('span', 'hb-dock-sep'));

    var undoBtn = el('button', 'hb-tb-btn', '↶ تراجع');
    undoBtn.type = 'button';
    undoBtn.addEventListener('click', function () {
      if (drawState.strokes.length) {
        drawState.strokes.pop();
        redrawAnnotationCanvas();
      }
    });

    var clearDrawBtn = el('button', 'hb-tb-btn', 'مسح');
    clearDrawBtn.type = 'button';
    clearDrawBtn.addEventListener('click', function () {
      drawState.strokes = [];
      drawState.laserStrokes = [];
      redrawAnnotationCanvas();
    });

    var doneDrawBtn = el('button', 'hb-dock-done', 'تم ✓');
    doneDrawBtn.type = 'button';
    doneDrawBtn.addEventListener('click', function () {
      toggleDrawMode(false);
    });

    drawDock.append(undoBtn, clearDrawBtn, doneDrawBtn);
    document.body.appendChild(drawCanvas);
    document.body.appendChild(drawDock);

    dom = {
      btnViewSlides: btnSlides,
      btnViewAll: btnAll,
      tapSegBtns: tapBtns,
      btnQuiz: btnQuiz,
      btnDraw: btnDraw,
      btnFontMinus: btnFontMinus,
      btnFontPlus: btnFontPlus,
      btnTheme: btnTheme,
      btnZen: btnZen,
      secNav: secNav,
      secPills: secPills,
      fillM: fillM,
      fillR: fillR,
      statM: statM,
      statR: statR,
      filterBtns: filterBtns,
      btnPrevSec: btnPrevSec,
      prevSpan: prevSpan,
      btnNextSec: btnNextSec,
      nextSpan: nextSpan,
      pagerCounter: pagerCounter,
      spBackdrop: spBackdrop,
      spCard: spCard,
      spSecBadge: spSecBadge,
      spCounter: spCounter,
      spStage: spStage,
      spWord: spWord,
      spCanvas: spCanvas,
      spChainBar: spChainBar,
      spPrevBtn: spPrevBtn,
      spNextBtn: spNextBtn,
      spRandBtn: spRandBtn,
      spMasterBtn: spMasterBtn,
      spReviewBtn: spReviewBtn,
      spNoteBtn: spNoteBtn,
      spRecBtn: spRecBtn,
      spPlayBtn: spPlayBtn,
      spDelAudioBtn: spDelAudioBtn,
      drawCanvas: drawCanvas,
      drawDock: drawDock,
      bar: document.getElementById('bar'),
      barNote: document.getElementById('barNote'),
      btnNote: document.getElementById('btnNote'),
      btnClear: document.getElementById('btnClear'),
      btnPanel: document.getElementById('btnPanel'),
      btnPanelFoot: document.getElementById('btnPanelFoot'),
      modalNote: document.getElementById('modalNote'),
      sheetCell: document.getElementById('sheetCell'),
      noteInput: document.getElementById('noteInput'),
      warn: document.getElementById('warn'),
      btnSave: document.getElementById('btnSave'),
      btnDel: document.getElementById('btnDel'),
      btnCancel: document.getElementById('btnCancel'),
      modalPanel: document.getElementById('modalPanel'),
      notesList: document.getElementById('notesList'),
      btnExport: document.getElementById('btnExport'),
      btnImport: document.getElementById('btnImport'),
      btnClose: document.getElementById('btnClose'),
      modalImport: document.getElementById('modalImport'),
      importText: document.getElementById('importText'),
      btnImportFile: document.getElementById('btnImportFile'),
      btnImportPaste: document.getElementById('btnImportPaste'),
      btnImportCancel: document.getElementById('btnImportCancel'),
      fileIn: document.getElementById('fileIn'),
      toast: document.getElementById('toast')
    };
  }

  function handleBackClick() {
    if (window.parent && window.parent !== window) {
      window.parent.postMessage({ type: 'hb:close-lesson' }, '*');
      return;
    }
    if (window.history.length > 1) {
      window.history.back();
    } else {
      window.location.href = '../index.html';
    }
  }

  /* Section Navigation & Progress */
  function setActiveSection(idx, shouldScroll) {
    if (idx < 0 || idx >= sections.length) return;
    state.activeSecIdx = idx;
    saveString(SEC_KEY, String(idx));
    updateSectionFocusUI();
    fitAll();
    if (shouldScroll) {
      if (state.viewMode === 'slides') {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      } else {
        sections[idx].scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }
  }

  function updateSectionFocusUI() {
    sections.forEach(function (sec, idx) {
      sec.classList.toggle('hb-sec-active', idx === state.activeSecIdx);
    });
    if (dom.secPills) {
      dom.secPills.forEach(function (item, idx) {
        var active = idx === state.activeSecIdx;
        item.pill.classList.toggle('is-active', active);
        if (active && item.pill.scrollIntoView) {
          item.pill.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
        }
      });
    }
    if (dom.pagerCounter) {
      dom.pagerCounter.textContent = (state.activeSecIdx + 1) + ' / ' + sections.length;
    }
    if (dom.btnPrevSec) {
      dom.btnPrevSec.disabled = state.activeSecIdx <= 0;
      dom.prevSpan.textContent = state.activeSecIdx > 0
        ? '→ ' + dom.secPills[state.activeSecIdx - 1].title
        : '→ السابق';
    }
    if (dom.btnNextSec) {
      dom.btnNextSec.disabled = state.activeSecIdx >= sections.length - 1;
      dom.nextSpan.textContent = state.activeSecIdx < sections.length - 1
        ? dom.secPills[state.activeSecIdx + 1].title + ' ←'
        : 'التالي ←';
    }
  }

  function applyFilter(filterId) {
    state.filter = filterId;
    if (dom.filterBtns) {
      dom.filterBtns.forEach(function (b) {
        b.classList.toggle('is-active', b.getAttribute('data-filter') === filterId);
      });
    }
    allCells.forEach(function (cell) {
      var id = cell.getAttribute('data-id');
      var status = state.mastery[id] || null;
      var dim = false;
      if (filterId === 'review') dim = status !== 'review';
      else if (filterId === 'unmastered') dim = status === 'mastered';
      cell.classList.toggle('hb-filtered-out', dim);
    });
  }

  function syncMasteryAndProgressUI() {
    var total = allCells.length || 1;
    var mCount = 0;
    var rCount = 0;

    allCells.forEach(function (cell) {
      var id = cell.getAttribute('data-id');
      var status = state.mastery[id] || null;
      cell.classList.toggle('hb-mastered', status === 'mastered');
      cell.classList.toggle('hb-review', status === 'review');
      if (status === 'mastered') mCount++;
      else if (status === 'review') rCount++;
    });

    if (dom.fillM) dom.fillM.style.width = ((mCount / total) * 100).toFixed(1) + '%';
    if (dom.fillR) dom.fillR.style.width = ((rCount / total) * 100).toFixed(1) + '%';
    if (dom.statM) dom.statM.textContent = '✓ ' + mCount;
    if (dom.statR) dom.statR.textContent = '★ ' + rCount;

    sections.forEach(function (sec, idx) {
      var cells = sec.querySelectorAll('.cell[data-id]');
      var sm = 0;
      var sr = 0;
      for (var i = 0; i < cells.length; i++) {
        var st = state.mastery[cells[i].getAttribute('data-id')];
        if (st === 'mastered') sm++;
        else if (st === 'review') sr++;
      }
      var dot = dom.secPills[idx] && dom.secPills[idx].dot;
      if (dot) {
        dot.classList.toggle('is-complete', cells.length > 0 && sm === cells.length);
        dot.classList.toggle('is-partial', (sm > 0 && sm < cells.length) || sr > 0);
      }
    });

    applyFilter(state.filter);
    if (spotlight.open && spotlight.id) {
      var curStatus = state.mastery[spotlight.id] || null;
      dom.spMasterBtn.classList.toggle('is-mastered', curStatus === 'mastered');
      dom.spReviewBtn.classList.toggle('is-review', curStatus === 'review');
    }
  }

  function toggleMasteryState(id, targetStatus) {
    if (state.mastery[id] === targetStatus) {
      delete state.mastery[id];
    } else {
      state.mastery[id] = targetStatus;
    }
    saveJson(MASTER_KEY, state.mastery);
    syncMasteryAndProgressUI();
  }

  /* Selection & Bottom Bar */
  function syncSelectionUI() {
    if (state.selectedId && !cellById.has(state.selectedId)) {
      state.selectedId = null;
    }
    allCells.forEach(function (cell) {
      var id = cell.getAttribute('data-id');
      var on = id === state.selectedId;
      cell.classList.toggle('is-on', on);
      cell.setAttribute('aria-pressed', on ? 'true' : 'false');
    });

    var hasSel = Boolean(state.selectedId);
    document.body.classList.toggle('has-bar', hasSel);
    if (dom.bar) dom.bar.hidden = !hasSel;
    if (hasSel) {
      var note = state.notes[state.selectedId] || '';
      if (dom.barNote) {
        dom.barNote.textContent = note;
        dom.barNote.hidden = !note;
      }
      if (dom.btnNote) dom.btnNote.hidden = false;
      if (dom.btnClear) dom.btnClear.hidden = false;
      if (dom.btnPanel) dom.btnPanel.hidden = false;
    }
  }

  function syncNotesOnCells() {
    allCells.forEach(function (cell) {
      var id = cell.getAttribute('data-id');
      cell.classList.toggle('has-note', Boolean(state.notes[id]));
    });
    syncSelectionUI();
    if (spotlight.open && spotlight.id && dom.spNoteBtn) {
      var hasN = Boolean(state.notes[spotlight.id]);
      dom.spNoteBtn.textContent = hasN ? '📝 تعديل الملاحظة' : '📝 ملاحظة';
    }
  }

  /* Original Modals: Note, Notes Panel, Import/Export */
  function openNoteModal(id) {
    if (!dom.modalNote) return;
    state.editingNoteId = id;
    cloneCellContentInto(dom.sheetCell, id);
    dom.noteInput.value = state.notes[id] || '';
    dom.btnDel.hidden = !state.notes[id];
    dom.warn.hidden = true;
    dom.warn.textContent = '';
    dom.modalNote.hidden = false;
    setTimeout(function () {
      dom.noteInput.focus();
    }, 30);
  }

  function closeNoteModal() {
    if (!dom.modalNote) return;
    dom.modalNote.hidden = true;
    state.editingNoteId = null;
  }

  function renderNotesPanel() {
    if (!dom.notesList) return;
    dom.notesList.innerHTML = '';
    var keys = Object.keys(state.notes).filter(function (k) {
      return typeof state.notes[k] === 'string' && state.notes[k].trim() !== '';
    });

    if (keys.length === 0) {
      dom.notesList.appendChild(el('p', 'notes-empty', 'لا توجد ملاحظات محفوظة بعد.'));
      return;
    }

    keys.forEach(function (id) {
      var card = el('div', 'note-card');
      var lbl = el('span', 'lbl');
      cloneCellContentInto(lbl, id);
      var txt = el('span', 'txt', state.notes[id]);
      var delBtn = el('button', 'x', '×');
      delBtn.type = 'button';
      delBtn.setAttribute('aria-label', 'حذف');
      delBtn.addEventListener('click', function (e) {
        e.stopPropagation();
        delete state.notes[id];
        saveJson(CFG.notes, state.notes);
        syncNotesOnCells();
        renderNotesPanel();
        showToast('تم حذف الملاحظة');
      });

      card.addEventListener('click', function () {
        var cell = cellById.get(id);
        if (cell) {
          var sec = cell.closest('.sec');
          var secIdx = sections.indexOf(sec);
          if (secIdx !== -1) setActiveSection(secIdx, false);
          state.selectedId = id;
          saveString(CFG.sel, id);
          syncSelectionUI();
          closeNotesPanel();
          setTimeout(function () {
            cell.scrollIntoView({ behavior: 'smooth', block: 'center' });
          }, 50);
        }
      });

      card.append(lbl, txt, delBtn);
      dom.notesList.appendChild(card);
    });
  }

  function openNotesPanel() {
    if (!dom.modalPanel) return;
    renderNotesPanel();
    dom.modalPanel.hidden = false;
  }

  function closeNotesPanel() {
    if (dom.modalPanel) dom.modalPanel.hidden = true;
  }

  function exportBackup() {
    var payload = {
      lesson: CFG.file,
      version: 2,
      exportedAt: new Date().toISOString(),
      notes: state.notes,
      mastery: state.mastery
    };
    var blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = CFG.file + '-notes.json';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
    showToast('تم تصدير الملاحظات والتقدم');
  }

  function importJsonText(raw) {
    var text = (raw || '').trim();
    if (!text) {
      showToast('أدخلي كود الملاحظات أولاً');
      return;
    }
    var parsed;
    try {
      parsed = JSON.parse(text);
    } catch (_err) {
      showToast('صيغة JSON غير صالحة');
      return;
    }
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      showToast('بيانات الاستيراد غير صالحة');
      return;
    }

    var importedNotes = 0;
    var importedMastery = 0;

    if (parsed.notes && typeof parsed.notes === 'object') {
      Object.keys(parsed.notes).forEach(function (k) {
        if (typeof parsed.notes[k] === 'string' && parsed.notes[k].trim()) {
          state.notes[k] = parsed.notes[k].trim();
          importedNotes++;
        }
      });
      if (parsed.mastery && typeof parsed.mastery === 'object') {
        Object.keys(parsed.mastery).forEach(function (k) {
          var v = parsed.mastery[k];
          if (v === 'mastered' || v === 'review') {
            state.mastery[k] = v;
            importedMastery++;
          }
        });
      }
    } else {
      Object.keys(parsed).forEach(function (k) {
        if (typeof parsed[k] === 'string' && parsed[k].trim()) {
          state.notes[k] = parsed[k].trim();
          importedNotes++;
        }
      });
    }

    saveJson(CFG.notes, state.notes);
    saveJson(MASTER_KEY, state.mastery);
    syncNotesOnCells();
    syncMasteryAndProgressUI();
    renderNotesPanel();
    dom.modalImport.hidden = true;
    showToast('تم الاستيراد (' + importedNotes + ' ملاحظة' + (importedMastery ? ' · ' + importedMastery + ' تقييم' : '') + ')');
  }

  function wireOriginalModals() {
    if (dom.btnClear) {
      dom.btnClear.addEventListener('click', function () {
        state.selectedId = null;
        saveString(CFG.sel, null);
        syncSelectionUI();
      });
    }
    if (dom.btnNote) {
      dom.btnNote.addEventListener('click', function () {
        if (state.selectedId) openNoteModal(state.selectedId);
      });
    }
    if (dom.btnPanel) dom.btnPanel.addEventListener('click', openNotesPanel);
    if (dom.btnPanelFoot) dom.btnPanelFoot.addEventListener('click', openNotesPanel);

    if (dom.btnSave) {
      dom.btnSave.addEventListener('click', function () {
        var id = state.editingNoteId;
        if (!id) return;
        var val = dom.noteInput.value.trim();
        if (!val) {
          if (state.notes[id]) {
            delete state.notes[id];
          } else {
            dom.warn.textContent = 'اكتبي ملاحظة أولاً أو اضغطي إلغاء.';
            dom.warn.hidden = false;
            return;
          }
        } else {
          state.notes[id] = val;
        }
        if (!saveJson(CFG.notes, state.notes)) {
          dom.warn.textContent = 'تعذر الحفظ في ذاكرة المتصفح.';
          dom.warn.hidden = false;
          return;
        }
        syncNotesOnCells();
        closeNoteModal();
        showToast(val ? 'تم حفظ الملاحظة' : 'تم حذف الملاحظة');
      });
    }

    if (dom.btnDel) {
      dom.btnDel.addEventListener('click', function () {
        var id = state.editingNoteId;
        if (!id) return;
        delete state.notes[id];
        saveJson(CFG.notes, state.notes);
        syncNotesOnCells();
        closeNoteModal();
        showToast('تم حذف الملاحظة');
      });
    }

    if (dom.btnCancel) dom.btnCancel.addEventListener('click', closeNoteModal);
    if (dom.modalNote) {
      dom.modalNote.addEventListener('click', function (e) {
        if (e.target === dom.modalNote) closeNoteModal();
      });
    }

    if (dom.btnClose) dom.btnClose.addEventListener('click', closeNotesPanel);
    if (dom.modalPanel) {
      dom.modalPanel.addEventListener('click', function (e) {
        if (e.target === dom.modalPanel) closeNotesPanel();
      });
    }

    if (dom.btnExport) dom.btnExport.addEventListener('click', exportBackup);
    if (dom.btnImport) {
      dom.btnImport.addEventListener('click', function () {
        dom.importText.value = '';
        dom.modalImport.hidden = false;
        setTimeout(function () { dom.importText.focus(); }, 30);
      });
    }
    if (dom.btnImportCancel) {
      dom.btnImportCancel.addEventListener('click', function () {
        dom.modalImport.hidden = true;
      });
    }
    if (dom.modalImport) {
      dom.modalImport.addEventListener('click', function (e) {
        if (e.target === dom.modalImport) dom.modalImport.hidden = true;
      });
    }
    if (dom.btnImportFile && dom.fileIn) {
      dom.btnImportFile.addEventListener('click', function () {
        dom.fileIn.value = '';
        dom.fileIn.click();
      });
      dom.fileIn.addEventListener('change', function () {
        var file = dom.fileIn.files && dom.fileIn.files[0];
        if (!file) return;
        var reader = new FileReader();
        reader.onload = function () {
          importJsonText(String(reader.result || ''));
        };
        reader.onerror = function () {
          showToast('تعذر قراءة الملف');
        };
        reader.readAsText(file);
      });
    }
    if (dom.btnImportPaste) {
      dom.btnImportPaste.addEventListener('click', function () {
        importJsonText(dom.importText.value);
      });
    }
  }

  /* Spotlight Flashcard Controller */
  function resizeSpotlightCanvas() {
    if (!dom.spCanvas || !dom.spStage) return;
    var rect = dom.spStage.getBoundingClientRect();
    var dpr = window.devicePixelRatio || 1;
    dom.spCanvas.width = Math.max(1, Math.floor(rect.width * dpr));
    dom.spCanvas.height = Math.max(1, Math.floor(rect.height * dpr));
    var ctx = dom.spCanvas.getContext('2d');
    if (ctx) {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
  }

  function clearSpotlightCanvas() {
    if (!dom.spCanvas) return;
    var ctx = dom.spCanvas.getContext('2d');
    if (ctx) {
      ctx.clearRect(0, 0, dom.spCanvas.width, dom.spCanvas.height);
    }
  }

  function wireSpotlightCanvas() {
    var canvas = dom.spCanvas;
    if (!canvas) return;
    var ctx = canvas.getContext('2d');

    function getPos(e) {
      var r = canvas.getBoundingClientRect();
      return { x: e.clientX - r.left, y: e.clientY - r.top };
    }

    canvas.addEventListener('pointerdown', function (e) {
      if (e.button && e.button !== 0) return;
      canvas.setPointerCapture(e.pointerId);
      spotlight.drawing = true;
      spotlight.lastPt = getPos(e);
    });

    canvas.addEventListener('pointermove', function (e) {
      if (!spotlight.drawing || !ctx) return;
      var pt = getPos(e);
      ctx.strokeStyle = spotlight.penColor;
      ctx.lineWidth = e.pointerType === 'pen' ? 4.5 : 5.5;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(spotlight.lastPt.x, spotlight.lastPt.y);
      ctx.lineTo(pt.x, pt.y);
      ctx.stroke();
      spotlight.lastPt = pt;
    });

    function endDraw() {
      spotlight.drawing = false;
      spotlight.lastPt = null;
    }

    canvas.addEventListener('pointerup', endDraw);
    canvas.addEventListener('pointercancel', endDraw);
  }

  function renderChainBar() {
    var bar = dom.spChainBar;
    if (!bar) return;
    bar.innerHTML = '';
    if (!spotlight.chainCells.length) {
      bar.hidden = true;
      return;
    }
    bar.hidden = false;

    spotlight.chainCells.forEach(function (c, i) {
      var cid = c.getAttribute('data-id');
      var unlocked = i <= spotlight.chainRevealedUpTo;
      var btn = el('button', 'hb-chain-step');
      btn.type = 'button';
      if (cid === spotlight.id) btn.classList.add('is-active');
      if (unlocked) {
        cloneCellContentInto(btn, cid);
        btn.addEventListener('click', function () {
          loadSpotlightCell(cid, true);
        });
      } else {
        btn.classList.add('is-locked');
        btn.textContent = (i + 1) + ' • ؟';
        btn.addEventListener('click', function () {
          spotlight.chainRevealedUpTo = i;
          loadSpotlightCell(cid, true);
        });
      }
      bar.appendChild(btn);
    });

    if (spotlight.chainRevealedUpTo < spotlight.chainCells.length - 1) {
      var nextStepBtn = el('button', 'hb-chain-next-btn', 'الخطوة التالية ←');
      nextStepBtn.type = 'button';
      nextStepBtn.addEventListener('click', function () {
        var nextIdx = Math.min(spotlight.chainCells.length - 1, spotlight.chainRevealedUpTo + 1);
        spotlight.chainRevealedUpTo = nextIdx;
        var nextCid = spotlight.chainCells[nextIdx].getAttribute('data-id');
        loadSpotlightCell(nextCid, true);
      });
      bar.appendChild(nextStepBtn);
    }
  }

  function loadSpotlightCell(cellId, preserveChain) {
    var cell = cellById.get(cellId);
    if (!cell) return;

    stopRecordingIfActive(false);
    stopPlayingAudio();
    clearSpotlightCanvas();

    var sec = cell.closest('.sec');
    var secCells = sec ? Array.prototype.slice.call(sec.querySelectorAll('.cell[data-id]')) : allCells;
    var secTitleEl = sec ? sec.querySelector('.sec-title') : null;

    spotlight.sectionCells = secCells;
    spotlight.index = Math.max(0, secCells.indexOf(cell));
    spotlight.id = cellId;

    if (!preserveChain) {
      var chainEl = cell.closest('.chain');
      if (chainEl) {
        spotlight.chainCells = Array.prototype.slice.call(chainEl.querySelectorAll('.cell[data-id]'));
        spotlight.chainRevealedUpTo = Math.max(0, spotlight.chainCells.indexOf(cell));
      } else {
        spotlight.chainCells = [];
        spotlight.chainRevealedUpTo = 0;
      }
    }

    cloneCellContentInto(dom.spWord, cellId);
    var txtLen = (cell.textContent || '').trim().length;
    var isLong = cell.classList.contains('ayah') || txtLen > 10;
    dom.spWord.classList.toggle('is-long', isLong);

    dom.spSecBadge.textContent = secTitleEl ? secTitleEl.textContent.trim() : '';
    dom.spCounter.textContent = (spotlight.index + 1) + ' / ' + spotlight.sectionCells.length;
    dom.spPrevBtn.disabled = spotlight.index <= 0;
    dom.spNextBtn.disabled = spotlight.index >= spotlight.sectionCells.length - 1;

    var curStatus = state.mastery[cellId] || null;
    dom.spMasterBtn.classList.toggle('is-mastered', curStatus === 'mastered');
    dom.spReviewBtn.classList.toggle('is-review', curStatus === 'review');
    dom.spNoteBtn.textContent = state.notes[cellId] ? '📝 تعديل الملاحظة' : '📝 ملاحظة';

    renderChainBar();
    updateSpotlightAudioButtons();

    requestAnimationFrame(resizeSpotlightCanvas);
  }

  function openSpotlight(cellId) {
    if (!dom.spBackdrop) return;
    spotlight.open = true;
    dom.spBackdrop.hidden = false;
    loadSpotlightCell(cellId, false);
  }

  function closeSpotlight() {
    if (!spotlight.open) return;
    stopRecordingIfActive(false);
    stopPlayingAudio();
    spotlight.open = false;
    dom.spBackdrop.hidden = true;
  }

  function stepSpotlight(delta) {
    if (!spotlight.open || !spotlight.sectionCells.length) return;
    var nextIdx = spotlight.index + delta;
    if (nextIdx < 0 || nextIdx >= spotlight.sectionCells.length) return;
    var nextCell = spotlight.sectionCells[nextIdx];
    loadSpotlightCell(nextCell.getAttribute('data-id'), false);
  }

  function pickRandomSpotlight() {
    if (!spotlight.sectionCells.length) return;
    if (spotlight.sectionCells.length === 1) {
      loadSpotlightCell(spotlight.sectionCells[0].getAttribute('data-id'), false);
      return;
    }
    var candidates = spotlight.sectionCells.filter(function (c, i) {
      return i !== spotlight.index;
    });
    var unmastered = candidates.filter(function (c) {
      return state.mastery[c.getAttribute('data-id')] !== 'mastered';
    });
    var pool = unmastered.length ? unmastered : candidates;
    var chosen = pool[Math.floor(Math.random() * pool.length)];
    loadSpotlightCell(chosen.getAttribute('data-id'), false);
  }

  /* Spotlight Voice Recorder & Player */
  function updateSpotlightAudioButtons() {
    if (!spotlight.id) return;
    var hasClip = state.audioKeys.has(spotlight.id);
    var isRec = audioRuntime.recordingCellId === spotlight.id;
    dom.spRecBtn.classList.toggle('is-recording', isRec);
    dom.spRecBtn.textContent = isRec ? '⏹️ إيقاف' : '🎙️ تسجيل';
    dom.spPlayBtn.disabled = !hasClip || isRec;
    dom.spDelAudioBtn.disabled = !hasClip || isRec;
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
    if (dom.spPlayBtn) dom.spPlayBtn.classList.remove('is-playing');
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
    audioRuntime.recordingCellId = null;
    updateSpotlightAudioButtons();
  }

  function toggleRecordingForSpotlight() {
    if (!spotlight.id) return;
    if (audioRuntime.recorder && audioRuntime.recordingCellId === spotlight.id) {
      stopRecordingIfActive(true);
      return;
    }
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || typeof MediaRecorder === 'undefined') {
      showToast('التسجيل الصوتي غير مدعوم في هذا المتصفح');
      return;
    }
    stopPlayingAudio();
    var targetId = spotlight.id;

    navigator.mediaDevices.getUserMedia({ audio: true })
      .then(function (stream) {
        if (!spotlight.open || spotlight.id !== targetId) {
          stream.getTracks().forEach(function (t) { t.stop(); });
          return;
        }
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
        audioRuntime.recordingCellId = targetId;

        recorder.ondataavailable = function (e) {
          if (e.data && e.data.size > 0) audioRuntime.chunks.push(e.data);
        };

        recorder.onstop = function () {
          var blobType = recorder.mimeType || mime || 'audio/webm';
          var blob = new Blob(audioRuntime.chunks, { type: blobType });
          if (stream) stream.getTracks().forEach(function (t) { t.stop(); });
          audioRuntime.stream = null;
          audioRuntime.recorder = null;
          audioRuntime.recordingCellId = null;

          if (blob.size > 0) {
            saveAudioClip(audioKeyForCell(targetId), blob)
              .then(function () {
                state.audioKeys.add(targetId);
                var c = cellById.get(targetId);
                if (c) c.classList.add('hb-has-audio');
                updateSpotlightAudioButtons();
                showToast('تم حفظ التسجيل الصوتي');
              })
              .catch(function () {
                showToast('تعذر حفظ التسجيل الصوتي');
                updateSpotlightAudioButtons();
              });
          } else {
            updateSpotlightAudioButtons();
          }
        };

        recorder.start();
        updateSpotlightAudioButtons();
      })
      .catch(function () {
        showToast('لم يتم السماح بالوصول للميكروفون');
      });
  }

  function playSpotlightAudio() {
    if (!spotlight.id) return;
    if (audioRuntime.player) {
      stopPlayingAudio();
      return;
    }
    var targetId = spotlight.id;
    getAudioClip(audioKeyForCell(targetId))
      .then(function (blob) {
        if (!blob) {
          showToast('لا يوجد تسجيل محفوظ لهذه البطاقة');
          return;
        }
        var url = URL.createObjectURL(blob);
        var audio = new Audio(url);
        audioRuntime.player = audio;
        audioRuntime.playingUrl = url;
        dom.spPlayBtn.classList.add('is-playing');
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

  function deleteSpotlightAudio() {
    if (!spotlight.id) return;
    var targetId = spotlight.id;
    stopPlayingAudio();
    deleteAudioClip(audioKeyForCell(targetId))
      .then(function () {
        state.audioKeys.delete(targetId);
        var c = cellById.get(targetId);
        if (c) c.classList.remove('hb-has-audio');
        updateSpotlightAudioButtons();
        showToast('تم حذف التسجيل الصوتي');
      })
      .catch(function () {
        showToast('تعذر حذف التسجيل');
      });
  }

  /* Full-Screen Live Annotation Canvas */
  function resizeAnnotationCanvas() {
    if (!dom.drawCanvas) return;
    var dpr = window.devicePixelRatio || 1;
    dom.drawCanvas.width = Math.max(1, Math.floor(window.innerWidth * dpr));
    dom.drawCanvas.height = Math.max(1, Math.floor(window.innerHeight * dpr));
    redrawAnnotationCanvas();
  }

  function drawStrokePath(ctx, stroke, alphaMultiplier) {
    var pts = stroke.points;
    if (!pts || pts.length === 0) return;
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
      ctx.shadowBlur = 14;
    } else {
      ctx.globalAlpha = alphaMultiplier;
      ctx.lineWidth = stroke.size;
    }

    ctx.beginPath();
    if (pts.length === 1) {
      ctx.arc(pts[0].x, pts[0].y, ctx.lineWidth / 2, 0, Math.PI * 2);
      ctx.fillStyle = stroke.color;
      ctx.fill();
    } else {
      ctx.moveTo(pts[0].x, pts[0].y);
      for (var i = 1; i < pts.length; i++) {
        ctx.lineTo(pts[i].x, pts[i].y);
      }
      ctx.stroke();
    }
    ctx.restore();
  }

  function redrawAnnotationCanvas() {
    if (!dom.drawCanvas) return;
    var ctx = dom.drawCanvas.getContext('2d');
    if (!ctx) return;
    var dpr = window.devicePixelRatio || 1;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);

    for (var i = 0; i < drawState.strokes.length; i++) {
      drawStrokePath(ctx, drawState.strokes[i], 1);
    }
    if (drawState.activeStroke && drawState.activeStroke.tool !== 'laser') {
      drawStrokePath(ctx, drawState.activeStroke, 1);
    }

    var now = performance.now();
    var remainingLaser = [];
    for (var j = 0; j < drawState.laserStrokes.length; j++) {
      var ls = drawState.laserStrokes[j];
      var lastPt = ls.points[ls.points.length - 1];
      var age = now - (lastPt ? lastPt.t : now);
      if (age < 1500) {
        var alpha = Math.max(0, 1 - age / 1500);
        drawStrokePath(ctx, ls, alpha);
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

  function wireAnnotationCanvas() {
    var canvas = dom.drawCanvas;
    if (!canvas) return;

    canvas.addEventListener('pointerdown', function (e) {
      if (!state.drawActive || (e.button && e.button !== 0)) return;
      canvas.setPointerCapture(e.pointerId);
      var sz = STROKE_SIZES[drawState.sizeIdx] || STROKE_SIZES[1];
      var width = drawState.tool === 'highlighter' ? sz.hi : sz.pen;
      var stroke = {
        tool: drawState.tool,
        color: drawState.tool === 'laser' ? '#EF4444' : drawState.color,
        size: width,
        points: [{ x: e.clientX, y: e.clientY, t: performance.now() }]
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
      drawState.activeStroke.points.push({ x: e.clientX, y: e.clientY, t: performance.now() });
      if (drawState.activeStroke.tool === 'laser') {
        scheduleLaserLoop();
      } else {
        redrawAnnotationCanvas();
      }
    });

    function finishStroke() {
      if (!drawState.activeStroke) return;
      if (drawState.activeStroke.tool !== 'laser') {
        drawState.strokes.push(drawState.activeStroke);
      }
      drawState.activeStroke = null;
      redrawAnnotationCanvas();
    }

    canvas.addEventListener('pointerup', finishStroke);
    canvas.addEventListener('pointercancel', finishStroke);
  }

  function toggleDrawMode(active) {
    state.drawActive = !!active;
    document.body.classList.toggle('hb-draw-active', state.drawActive);
    if (dom.drawDock) dom.drawDock.hidden = !state.drawActive;
    if (dom.btnDraw) dom.btnDraw.classList.toggle('is-active', state.drawActive);
    if (state.drawActive) resizeAnnotationCanvas();
  }

  /* Grid Interaction & Spotlight Gestures */
  function wireInteractions() {
    var main = document.querySelector('main');
    if (main) {
      main.addEventListener('click', function (e) {
        var cell = e.target.closest('.cell[data-id]');
        if (!cell) return;
        var id = cell.getAttribute('data-id');

        if (state.quizActive && !cell.classList.contains('hb-revealed')) {
          cell.classList.add('hb-revealed');
          return;
        }

        if (state.tapMode === 'zoom') {
          openSpotlight(id);
        } else if (state.tapMode === 'mastered') {
          toggleMasteryState(id, 'mastered');
        } else if (state.tapMode === 'review') {
          toggleMasteryState(id, 'review');
        } else {
          state.selectedId = state.selectedId === id ? null : id;
          saveString(CFG.sel, state.selectedId);
          syncSelectionUI();
        }
      });

      main.addEventListener('dblclick', function (e) {
        var cell = e.target.closest('.cell[data-id]');
        if (!cell) return;
        openSpotlight(cell.getAttribute('data-id'));
      });

      main.addEventListener('pointerup', function (e) {
        if (e.pointerType === 'mouse') return;
        var cell = e.target.closest('.cell[data-id]');
        if (!cell) return;
        var id = cell.getAttribute('data-id');
        var now = Date.now();
        if (lastTapInfo.id === id && now - lastTapInfo.time < 320) {
          lastTapInfo.id = null;
          lastTapInfo.time = 0;
          openSpotlight(id);
        } else {
          lastTapInfo.id = id;
          lastTapInfo.time = now;
        }
      });
    }

    if (dom.spBackdrop) {
      dom.spBackdrop.addEventListener('click', function (e) {
        if (e.target === dom.spBackdrop) closeSpotlight();
      });
    }

    /* Swipe navigation on Spotlight card outside drawing canvas */
    if (dom.spCard) {
      var swipeStart = null;
      dom.spCard.addEventListener('touchstart', function (e) {
        if (e.target === dom.spCanvas || e.touches.length !== 1) {
          swipeStart = null;
          return;
        }
        swipeStart = { x: e.touches[0].clientX, y: e.touches[0].clientY };
      }, { passive: true });

      dom.spCard.addEventListener('touchend', function (e) {
        if (!swipeStart || !e.changedTouches.length) return;
        var dx = e.changedTouches[0].clientX - swipeStart.x;
        var dy = e.changedTouches[0].clientY - swipeStart.y;
        swipeStart = null;
        if (Math.abs(dx) > 56 && Math.abs(dx) > Math.abs(dy) * 1.5) {
          /* In RTL: swiping right advances next or swiping left advances next */
          if (dx > 0) stepSpotlight(1);
          else stepSpotlight(-1);
        }
      }, { passive: true });
    }

    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') {
        if (dom.modalImport && !dom.modalImport.hidden) dom.modalImport.hidden = true;
        else if (dom.modalNote && !dom.modalNote.hidden) closeNoteModal();
        else if (dom.modalPanel && !dom.modalPanel.hidden) closeNotesPanel();
        else if (spotlight.open) closeSpotlight();
        else if (state.drawActive) toggleDrawMode(false);
        return;
      }
      if (spotlight.open && (!dom.modalNote || dom.modalNote.hidden)) {
        if (e.key === 'ArrowLeft') {
          e.preventDefault();
          stepSpotlight(1);
        } else if (e.key === 'ArrowRight') {
          e.preventDefault();
          stepSpotlight(-1);
        }
      }
    });

    window.addEventListener('resize', function () {
      fitAll();
      if (spotlight.open) resizeSpotlightCanvas();
      resizeAnnotationCanvas();
    });

    window.addEventListener('orientationchange', function () {
      setTimeout(function () {
        fitAll();
        if (spotlight.open) resizeSpotlightCanvas();
        resizeAnnotationCanvas();
      }, 240);
    });

    window.addEventListener('message', function (e) {
      if (!e || !e.data || typeof e.data !== 'object') return;
      if (e.data.type === 'hb:set-theme') {
        applyTheme(e.data.theme === 'dark' ? 'dark' : 'warm');
      }
    });
  }

  /* Initialization */
  function init() {
    sections = Array.prototype.slice.call(document.querySelectorAll('main > .sec'));
    allCells = Array.prototype.slice.call(document.querySelectorAll('.cell[data-id]'));
    allCells.forEach(function (cell) {
      cellById.set(cell.getAttribute('data-id'), cell);
    });

    state.notes = loadJson(CFG.notes, {});
    var rawSel = loadString(CFG.sel);
    if (rawSel) {
      try {
        var parsedSel = JSON.parse(rawSel);
        if (Array.isArray(parsedSel) && parsedSel.length) {
          state.selectedId = String(parsedSel[parsedSel.length - 1]);
        } else if (typeof parsedSel === 'string') {
          state.selectedId = parsedSel;
        } else {
          state.selectedId = rawSel;
        }
      } catch (_err) {
        state.selectedId = rawSel;
      }
    } else {
      state.selectedId = null;
    }
    state.mastery = loadJson(MASTER_KEY, {});

    loadPrefs();
    buildStudioUI();
    wireOriginalModals();
    wireSpotlightCanvas();
    wireAnnotationCanvas();
    wireInteractions();

    applyTheme(state.theme);
    applyFontScale(state.fontScale);
    applyZenMode(state.zen);
    applyViewMode(state.viewMode);
    applyTapMode('select');
    applyQuizMode(false);

    syncNotesOnCells();
    syncMasteryAndProgressUI();
    resizeAnnotationCanvas();
    syncAudioKeysFromDB();
    fitAll();
    if (document.fonts && document.fonts.ready && typeof document.fonts.ready.then === 'function') {
      document.fonts.ready.then(fitAll);
    }

    /* Step-by-step Back button handler for parent HoodBoard PWA */
    window.__hbHandleBack = function () {
      if (spotlight && spotlight.open) {
        closeSpotlight();
        return true;
      }
      var noteModal = document.getElementById('modal');
      if (noteModal && noteModal.classList.contains('open')) {
        closeNoteModal();
        return true;
      }
      var notesPanel = document.getElementById('notes-panel');
      if (notesPanel && notesPanel.classList.contains('open')) {
        closeNotesPanel();
        return true;
      }
      if (state.drawActive) {
        var drawBtn = document.getElementById('hb-draw-toggle');
        if (drawBtn) drawBtn.click();
        return true;
      }
      if (state.zen) {
        applyZenMode(false);
        return true;
      }
      return false;
    };
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
