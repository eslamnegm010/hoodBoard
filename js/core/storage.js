/* ===== storage.js ===== */
(function(HB) {
  'use strict';

  const DB_NAME = 'HoodBoardStudioDB';
  const DB_VERSION = 1;
  const STORE_WORKSPACE = 'workspace';
  const STORE_SNAPSHOTS = 'snapshots';
  const WORKSPACE_KEY = 'current';
  const AUTOSAVE_DELAY_MS = 600;

  let db = null;
  let initPromise = null;
  let idbAvailable = typeof window !== 'undefined' && !!window.indexedDB;
  let autoSaveTimer = null;

  // In-memory fallback when IndexedDB is blocked or unavailable
  let memWorkspace = null;
  const memSnapshots = new Map();

  function tr(key, arFallback, enFallback, vars) {
    if (HB.i18n && typeof HB.i18n.t === 'function') {
      const val = HB.i18n.t(key, vars);
      if (val && val !== key) return val;
    }
    let text = HB.state && HB.state.lang === 'en' ? enFallback : arFallback;
    if (vars && typeof vars === 'object') {
      Object.keys(vars).forEach(function(k) {
        text = text.replace(new RegExp('\\{' + k + '\\}', 'g'), String(vars[k]));
      });
    }
    return text;
  }

  function deepClone(val) {
    if (val === null || val === undefined) return val;
    if (typeof structuredClone === 'function') {
      try {
        return structuredClone(val);
      } catch (_) {
        // Fallback below if non-cloneable value slips in
      }
    }
    return JSON.parse(JSON.stringify(val));
  }

  function setSaveStatus(status) {
    if (HB.state) {
      HB.state.saveStatus = status;
    }
    if (HB.ui && typeof HB.ui.setSaveStatus === 'function') {
      HB.ui.setSaveStatus(status);
    }
  }

  function toast(message, type) {
    if (HB.ui && typeof HB.ui.toast === 'function') {
      HB.ui.toast(message, type || 'info');
    }
  }

  function clampSlideIndex(index, slides) {
    if (!Array.isArray(slides) || slides.length === 0) return 0;
    const n = Number(index);
    if (!Number.isFinite(n)) return 0;
    return Math.max(0, Math.min(Math.floor(n), slides.length - 1));
  }

  function sanitizeStep(step) {
    if (!step || typeof step !== 'object') return null;
    return {
      id: String(step.id || ('step_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6))),
      type: String(step.type || 'shape'),
      label: String(step.label || ''),
      visible: step.visible !== false
    };
  }

  function sanitizeSlide(slide, idx) {
    if (!slide || typeof slide !== 'object') return null;
    const steps = Array.isArray(slide.steps)
      ? slide.steps.map(sanitizeStep).filter(Boolean)
      : [];
    return {
      id: String(slide.id || ('slide_' + Date.now() + '_' + idx + '_' + Math.random().toString(36).slice(2, 6))),
      name: String(slide.name || ('Slide ' + (idx + 1))),
      imageDataUrl: typeof slide.imageDataUrl === 'string' ? slide.imageDataUrl : '',
      width: Number(slide.width) > 0 ? Number(slide.width) : 1280,
      height: Number(slide.height) > 0 ? Number(slide.height) : 720,
      fabricJson: slide.fabricJson && typeof slide.fabricJson === 'object' ? deepClone(slide.fabricJson) : null,
      steps: steps,
      pinCounter: Number.isFinite(Number(slide.pinCounter)) ? Number(slide.pinCounter) : 0
    };
  }

  function serializeSlides(slides) {
    if (!Array.isArray(slides)) return [];
    return slides.map(sanitizeSlide).filter(Boolean);
  }

  function generateSnapshotId() {
    return 'snap_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7);
  }

  function persistActiveSlideSafely() {
    if (HB.canvas && typeof HB.canvas.persistActiveSlide === 'function') {
      try {
        HB.canvas.persistActiveSlide();
      } catch (err) {
        console.warn('[HB.storage] persistActiveSlide failed:', err);
      }
    }
  }

  function reloadActiveSlideSafely(targetIndex) {
    if (HB.canvas && typeof HB.canvas.reloadActiveAnnotations === 'function') {
      HB.state.activeSlideIndex = targetIndex;
      HB.canvas.reloadActiveAnnotations();
      return;
    }
    if (HB.canvas && typeof HB.canvas.loadSlide === 'function') {
      const origPersist = HB.canvas.persistActiveSlide;
      HB.canvas.persistActiveSlide = function() {};
      try {
        HB.state.activeSlideIndex = targetIndex;
        HB.canvas.loadSlide(targetIndex, { skipPersist: true });
      } finally {
        HB.canvas.persistActiveSlide = origPersist;
      }
    }
  }

  function updateEmptyStateDom() {
    const hasSlides = Array.isArray(HB.state.slides) && HB.state.slides.length > 0;
    const emptyEl = document.getElementById('empty-state');
    const focusEl = document.getElementById('focus-stage');
    const boardEl = document.getElementById('board-stage');

    if (emptyEl) {
      emptyEl.classList.toggle('hidden', hasSlides);
    }
    if (focusEl) {
      focusEl.classList.toggle('hidden', !hasSlides || HB.state.viewMode === 'board');
    }
    if (boardEl) {
      boardEl.classList.toggle('hidden', !hasSlides || HB.state.viewMode !== 'board');
    }
  }

  function isQuotaError(err) {
    if (!err) return false;
    return err.name === 'QuotaExceededError' ||
      err.code === 22 ||
      err.code === 1014 ||
      String(err.message || '').toLowerCase().indexOf('quota') !== -1;
  }

  function handleStorageError(context, err) {
    console.warn('[HB.storage] ' + context + ':', err);
    setSaveStatus('error');
    if (isQuotaError(err)) {
      toast(
        tr(
          'storageQuotaExceeded',
          'تم تجاوز سعة التخزين المحلية. يرجى تصدير مساحة العمل (.json) أو حذف بعض اللقطات القديمة.',
          'Local storage quota exceeded. Please export your workspace (.json) or delete old snapshots.'
        ),
        'warning'
      );
    }
  }

  function init() {
    if (db) return Promise.resolve(db);
    if (initPromise) return initPromise;

    if (!idbAvailable) {
      console.warn('[HB.storage] IndexedDB is not available; using in-memory fallback.');
      setSaveStatus('error');
      return Promise.resolve(null);
    }

    initPromise = new Promise(function(resolve) {
      try {
        const request = window.indexedDB.open(DB_NAME, DB_VERSION);

        request.onupgradeneeded = function(event) {
          const database = event.target.result;
          if (!database.objectStoreNames.contains(STORE_WORKSPACE)) {
            database.createObjectStore(STORE_WORKSPACE, { keyPath: 'key' });
          }
          if (!database.objectStoreNames.contains(STORE_SNAPSHOTS)) {
            database.createObjectStore(STORE_SNAPSHOTS, { keyPath: 'id' });
          }
        };

        request.onsuccess = function(event) {
          db = event.target.result;
          db.onversionchange = function() {
            if (db) {
              db.close();
              db = null;
              initPromise = null;
            }
          };
          db.onclose = function() {
            db = null;
            initPromise = null;
          };
          idbAvailable = true;
          resolve(db);
        };

        request.onerror = function(event) {
          const err = event && event.target ? event.target.error : null;
          console.warn('[HB.storage] Failed to open IndexedDB, falling back to memory:', err);
          idbAvailable = false;
          db = null;
          initPromise = null;
          setSaveStatus('error');
          resolve(null);
        };

        request.onblocked = function() {
          console.warn('[HB.storage] IndexedDB open blocked by another tab.');
          setSaveStatus('error');
          resolve(null);
        };
      } catch (err) {
        console.warn('[HB.storage] IndexedDB exception during open:', err);
        idbAvailable = false;
        db = null;
        initPromise = null;
        setSaveStatus('error');
        resolve(null);
      }
    });

    return initPromise;
  }

  function runTx(storeName, mode, operation) {
    return init().then(function(database) {
      if (!database) {
        return { fallback: true };
      }
      return new Promise(function(resolve, reject) {
        try {
          const tx = database.transaction(storeName, mode);
          const store = tx.objectStore(storeName);
          const req = operation(store, tx);

          let resultValue;
          if (req) {
            req.onsuccess = function(e) {
              resultValue = e.target.result;
            };
          }

          tx.oncomplete = function() {
            resolve({ fallback: false, result: resultValue });
          };
          tx.onerror = function(e) {
            reject(e.target.error || tx.error || new Error('IndexedDB transaction failed'));
          };
          tx.onabort = function(e) {
            reject(e.target.error || tx.error || new Error('IndexedDB transaction aborted'));
          };
        } catch (err) {
          reject(err);
        }
      });
    });
  }

  function buildWorkspaceRecord() {
    return {
      key: WORKSPACE_KEY,
      updatedAt: Date.now(),
      lang: HB.state.lang || 'ar',
      theme: HB.state.theme || 'dark',
      viewMode: HB.state.viewMode || 'focus',
      activeSlideIndex: clampSlideIndex(HB.state.activeSlideIndex, HB.state.slides),
      toolOptions: deepClone(HB.state.toolOptions || {}),
      slides: serializeSlides(HB.state.slides)
    };
  }

  async function saveWorkspace() {
    persistActiveSlideSafely();
    const record = buildWorkspaceRecord();

    try {
      const res = await runTx(STORE_WORKSPACE, 'readwrite', function(store) {
        return store.put(record);
      });
      if (res.fallback) {
        memWorkspace = deepClone(record);
        setSaveStatus('error');
        return false;
      }
      memWorkspace = deepClone(record);
      setSaveStatus('saved');
      return true;
    } catch (err) {
      memWorkspace = deepClone(record);
      handleStorageError('saveWorkspace', err);
      return false;
    }
  }

  function scheduleAutoSave() {
    setSaveStatus('saving');
    if (autoSaveTimer) {
      clearTimeout(autoSaveTimer);
    }
    autoSaveTimer = setTimeout(function() {
      autoSaveTimer = null;
      saveWorkspace();
    }, AUTOSAVE_DELAY_MS);
  }

  async function loadWorkspace() {
    try {
      const res = await runTx(STORE_WORKSPACE, 'readonly', function(store) {
        return store.get(WORKSPACE_KEY);
      });
      if (res.fallback) {
        return memWorkspace ? deepClone(memWorkspace) : null;
      }
      return res.result || null;
    } catch (err) {
      console.warn('[HB.storage] loadWorkspace failed:', err);
      return memWorkspace ? deepClone(memWorkspace) : null;
    }
  }

  async function listSnapshots() {
    try {
      const res = await runTx(STORE_SNAPSHOTS, 'readonly', function(store) {
        return store.getAll();
      });
      const items = res.fallback
        ? Array.from(memSnapshots.values()).map(deepClone)
        : (Array.isArray(res.result) ? res.result : []);

      items.sort(function(a, b) {
        return (Number(b.createdAt) || 0) - (Number(a.createdAt) || 0);
      });
      return items;
    } catch (err) {
      console.warn('[HB.storage] listSnapshots failed:', err);
      return Array.from(memSnapshots.values())
        .map(deepClone)
        .sort(function(a, b) { return (Number(b.createdAt) || 0) - (Number(a.createdAt) || 0); });
    }
  }

  async function saveSnapshot(name) {
    persistActiveSlideSafely();

    const slidesCopy = serializeSlides(HB.state.slides);
    const slideCount = slidesCopy.length;
    const stepCount = slidesCopy.reduce(function(sum, s) {
      return sum + (Array.isArray(s.steps) ? s.steps.length : 0);
    }, 0);

    const trimmed = typeof name === 'string' ? name.trim() : '';
    const defaultName = tr(
      'defaultSnapshotName',
      'لقطة ' + new Date().toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' }),
      'Snapshot ' + new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })
    );

    const record = {
      id: generateSnapshotId(),
      name: trimmed || defaultName,
      createdAt: Date.now(),
      slideCount: slideCount,
      stepCount: stepCount,
      data: {
        activeSlideIndex: clampSlideIndex(HB.state.activeSlideIndex, slidesCopy),
        lang: HB.state.lang || 'ar',
        theme: HB.state.theme || 'dark',
        viewMode: HB.state.viewMode || 'focus',
        toolOptions: deepClone(HB.state.toolOptions || {}),
        slides: slidesCopy
      }
    };

    try {
      const res = await runTx(STORE_SNAPSHOTS, 'readwrite', function(store) {
        return store.put(record);
      });
      memSnapshots.set(record.id, deepClone(record));
      if (res.fallback) {
        toast(
          tr(
            'snapshotSavedMemoryOnly',
            'تم حفظ اللقطة مؤقتاً (التخزين المحلي غير متاح).',
            'Snapshot saved temporarily in memory (IndexedDB unavailable).'
          ),
          'warning'
        );
      }
      return deepClone(record);
    } catch (err) {
      handleStorageError('saveSnapshot', err);
      throw err;
    }
  }

  async function getSnapshotById(id) {
    if (!id) return null;
    try {
      const res = await runTx(STORE_SNAPSHOTS, 'readonly', function(store) {
        return store.get(id);
      });
      if (res.fallback) {
        return memSnapshots.has(id) ? deepClone(memSnapshots.get(id)) : null;
      }
      return res.result || null;
    } catch (err) {
      console.warn('[HB.storage] getSnapshotById failed:', err);
      return memSnapshots.has(id) ? deepClone(memSnapshots.get(id)) : null;
    }
  }

  async function loadSnapshot(id) {
    const snapshot = await getSnapshotById(id);
    if (!snapshot || !snapshot.data || !Array.isArray(snapshot.data.slides)) {
      toast(
        tr('snapshotNotFound', 'تعذر العثور على اللقطة المطلوبة.', 'Snapshot not found or corrupted.'),
        'error'
      );
      return null;
    }

    if (HB.timeline && typeof HB.timeline.stopReplayAndRestore === 'function') {
      HB.timeline.stopReplayAndRestore();
    }

    // Push current workspace state onto undo stack before replacing slides
    if (HB.state.slides.length > 0 && HB.history && typeof HB.history.captureSnapshot === 'function') {
      HB.history.captureSnapshot('snapshot-load');
    }

    const restoredSlides = serializeSlides(snapshot.data.slides);
    HB.state.slides = restoredSlides;
    HB.state.activeSlideIndex = clampSlideIndex(snapshot.data.activeSlideIndex, restoredSlides);

    if (snapshot.data.toolOptions && typeof snapshot.data.toolOptions === 'object') {
      HB.state.toolOptions = Object.assign({}, HB.state.toolOptions, deepClone(snapshot.data.toolOptions));
    }

    await saveWorkspace();

    if (HB.slides && typeof HB.slides.renderFilmstrip === 'function') {
      HB.slides.renderFilmstrip();
    }

    if (HB.state.slides.length > 0) {
      reloadActiveSlideSafely(HB.state.activeSlideIndex);
    } else {
      updateEmptyStateDom();
      if (HB.timeline && typeof HB.timeline.sync === 'function') {
        HB.timeline.sync();
      }
    }

    updateEmptyStateDom();
    HB.bus.emit('slides:updated');
    HB.bus.emit('slide:changed', { index: HB.state.activeSlideIndex });
    HB.bus.emit('steps:updated');

    toast(
      tr(
        'snapshotLoaded',
        'تمت استعادة اللقطة "' + snapshot.name + '" بنجاح.',
        'Restored snapshot "' + snapshot.name + '".',
        { name: snapshot.name }
      ),
      'success'
    );

    return snapshot;
  }

  async function deleteSnapshot(id) {
    if (!id) return;
    memSnapshots.delete(id);
    try {
      await runTx(STORE_SNAPSHOTS, 'readwrite', function(store) {
        return store.delete(id);
      });
    } catch (err) {
      console.warn('[HB.storage] deleteSnapshot failed:', err);
      throw err;
    }
  }

  async function renameSnapshot(id, newName) {
    const trimmed = typeof newName === 'string' ? newName.trim() : '';
    if (!id || !trimmed) return null;

    const existing = await getSnapshotById(id);
    if (!existing) return null;

    existing.name = trimmed;
    memSnapshots.set(id, deepClone(existing));

    try {
      await runTx(STORE_SNAPSHOTS, 'readwrite', function(store) {
        return store.put(existing);
      });
      return existing;
    } catch (err) {
      handleStorageError('renameSnapshot', err);
      throw err;
    }
  }

  function formatExportTimestamp(date) {
    const pad = function(n) { return String(n).padStart(2, '0'); };
    return (
      date.getFullYear() +
      pad(date.getMonth() + 1) +
      pad(date.getDate()) +
      '-' +
      pad(date.getHours()) +
      pad(date.getMinutes())
    );
  }

  async function exportWorkspaceJson() {
    persistActiveSlideSafely();

    let snapshots = [];
    try {
      snapshots = await listSnapshots();
    } catch (_) {
      snapshots = [];
    }

    const payload = {
      app: 'HoodBoard',
      version: 1,
      exportedAt: new Date().toISOString(),
      workspace: {
        lang: HB.state.lang || 'ar',
        theme: HB.state.theme || 'dark',
        viewMode: HB.state.viewMode || 'focus',
        activeSlideIndex: clampSlideIndex(HB.state.activeSlideIndex, HB.state.slides),
        toolOptions: deepClone(HB.state.toolOptions || {}),
        slides: serializeSlides(HB.state.slides)
      },
      snapshots: snapshots
    };

    const jsonStr = JSON.stringify(payload, null, 2);
    const blob = new Blob([jsonStr], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const filename = 'hoodboard-workspace-' + formatExportTimestamp(new Date()) + '.json';

    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    link.style.display = 'none';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);

    setTimeout(function() {
      URL.revokeObjectURL(url);
    }, 1000);

    toast(
      tr(
        'jsonExported',
        'تم تصدير ملف مساحة العمل بنجاح.',
        'Workspace JSON exported successfully.'
      ),
      'success'
    );
  }

  function readFileAsText(file) {
    return new Promise(function(resolve, reject) {
      const reader = new FileReader();
      reader.onload = function(e) {
        resolve(e.target.result);
      };
      reader.onerror = function() {
        reject(reader.error || new Error('Failed to read file'));
      };
      reader.readAsText(file, 'utf-8');
    });
  }

  async function importIncludedSnapshots(importedSnapshots) {
    if (!Array.isArray(importedSnapshots) || importedSnapshots.length === 0) return;

    const existingList = await listSnapshots();
    const existingIds = new Set(existingList.map(function(s) { return s.id; }));

    for (let i = 0; i < importedSnapshots.length; i++) {
      const snap = importedSnapshots[i];
      if (!snap || typeof snap !== 'object' || !snap.data || !Array.isArray(snap.data.slides)) {
        continue;
      }

      const slidesCopy = serializeSlides(snap.data.slides);
      const stepCount = slidesCopy.reduce(function(sum, s) {
        return sum + s.steps.length;
      }, 0);

      let snapId = typeof snap.id === 'string' && snap.id ? snap.id : generateSnapshotId();
      while (existingIds.has(snapId)) {
        snapId = generateSnapshotId();
      }
      existingIds.add(snapId);

      const cleanRecord = {
        id: snapId,
        name: String(snap.name || ('Imported Snapshot ' + (i + 1))),
        createdAt: Number(snap.createdAt) || Date.now(),
        slideCount: slidesCopy.length,
        stepCount: stepCount,
        data: {
          activeSlideIndex: clampSlideIndex(snap.data.activeSlideIndex, slidesCopy),
          lang: snap.data.lang === 'en' ? 'en' : 'ar',
          theme: snap.data.theme === 'light' ? 'light' : 'dark',
          viewMode: snap.data.viewMode === 'board' ? 'board' : 'focus',
          toolOptions: snap.data.toolOptions && typeof snap.data.toolOptions === 'object'
            ? deepClone(snap.data.toolOptions)
            : deepClone(HB.state.toolOptions || {}),
          slides: slidesCopy
        }
      };

      memSnapshots.set(cleanRecord.id, deepClone(cleanRecord));
      try {
        await runTx(STORE_SNAPSHOTS, 'readwrite', function(store) {
          return store.put(cleanRecord);
        });
      } catch (err) {
        console.warn('[HB.storage] Failed importing a snapshot:', err);
      }
    }
  }

  async function importWorkspaceJson(file) {
    if (!file) return false;

    let parsed;
    try {
      const text = await readFileAsText(file);
      parsed = JSON.parse(text);
    } catch (err) {
      console.warn('[HB.storage] Invalid JSON file:', err);
      toast(
        tr(
          'jsonImportInvalid',
          'ملف JSON غير صالح أو تالف.',
          'Invalid or malformed JSON file.'
        ),
        'error'
      );
      return false;
    }

    if (
      !parsed ||
      typeof parsed !== 'object' ||
      (parsed.app && parsed.app !== 'HoodBoard') ||
      !parsed.workspace ||
      typeof parsed.workspace !== 'object' ||
      !Array.isArray(parsed.workspace.slides)
    ) {
      toast(
        tr(
          'jsonImportInvalidStructure',
          'بنية ملف مساحة العمل غير صحيحة.',
          'Invalid HoodBoard workspace JSON structure.'
        ),
        'error'
      );
      return false;
    }

    if (HB.timeline && typeof HB.timeline.stopReplayAndRestore === 'function') {
      HB.timeline.stopReplayAndRestore();
    }

    const ws = parsed.workspace;
    const restoredSlides = serializeSlides(ws.slides);

    HB.state.lang = ws.lang === 'en' ? 'en' : 'ar';
    HB.state.theme = ws.theme === 'light' ? 'light' : 'dark';
    HB.state.viewMode = ws.viewMode === 'board' ? 'board' : 'focus';
    HB.state.slides = restoredSlides;
    HB.state.activeSlideIndex = clampSlideIndex(ws.activeSlideIndex, restoredSlides);

    if (ws.toolOptions && typeof ws.toolOptions === 'object') {
      HB.state.toolOptions = Object.assign({}, HB.state.toolOptions, deepClone(ws.toolOptions));
    }

    if (Array.isArray(parsed.snapshots)) {
      await importIncludedSnapshots(parsed.snapshots);
    }

    if (HB.history && typeof HB.history.clear === 'function') {
      HB.history.clear();
    }

    await saveWorkspace();

    if (HB.i18n && typeof HB.i18n.applyLanguage === 'function') {
      HB.i18n.applyLanguage(HB.state.lang);
    }
    if (HB.ui && typeof HB.ui.applyTheme === 'function') {
      HB.ui.applyTheme(HB.state.theme);
    }
    if (HB.slides && typeof HB.slides.setViewMode === 'function') {
      HB.slides.setViewMode(HB.state.viewMode);
    } else {
      updateEmptyStateDom();
    }
    if (HB.slides && typeof HB.slides.renderFilmstrip === 'function') {
      HB.slides.renderFilmstrip();
    }

    if (HB.state.slides.length > 0) {
      reloadActiveSlideSafely(HB.state.activeSlideIndex);
    } else {
      updateEmptyStateDom();
      if (HB.timeline && typeof HB.timeline.sync === 'function') {
        HB.timeline.sync();
      }
    }

    if (HB.history && typeof HB.history.syncBaseline === 'function') {
      HB.history.syncBaseline();
    }

    HB.bus.emit('slides:updated');
    HB.bus.emit('slide:changed', { index: HB.state.activeSlideIndex });
    HB.bus.emit('steps:updated');

    toast(
      tr(
        'jsonImported',
        'تم استيراد مساحة العمل بنجاح.',
        'Workspace imported successfully.'
      ),
      'success'
    );
    return true;
  }

  // Subscribe to workspace mutation events for debounced auto-save
  if (HB.bus && typeof HB.bus.on === 'function') {
    HB.bus.on('state:changed', function() {
      HB.storage.scheduleAutoSave();
    });
    HB.bus.on('steps:updated', function() {
      HB.storage.scheduleAutoSave();
    });
    HB.bus.on('slides:updated', function() {
      HB.storage.scheduleAutoSave();
    });
  }

  HB.storage = {
    init: init,
    saveWorkspace: saveWorkspace,
    scheduleAutoSave: scheduleAutoSave,
    loadWorkspace: loadWorkspace,
    listSnapshots: listSnapshots,
    saveSnapshot: saveSnapshot,
    loadSnapshot: loadSnapshot,
    deleteSnapshot: deleteSnapshot,
    renameSnapshot: renameSnapshot,
    exportWorkspaceJson: exportWorkspaceJson,
    importWorkspaceJson: importWorkspaceJson
  };
})(window.HB);
