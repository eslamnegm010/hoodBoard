/* ===== storage.js ===== */
(function(HB) {
  'use strict';

  const DB_NAME = 'HoodBoardStudioDB';
  const DB_VERSION = 2;
  const STORE_WORKSPACE = 'workspace';
  const STORE_SNAPSHOTS = 'snapshots';
  const PROJECTS_STORE = 'projects';
  const WORKSPACE_KEY = 'current';
  const AUTOSAVE_DELAY_MS = 600;
  const COVER_THUMB_MAX_DIM = 360;
  const COVER_THUMB_QUALITY = 0.78;

  let db = null;
  let initPromise = null;
  let idbAvailable = typeof window !== 'undefined' && !!window.indexedDB;
  let autoSaveTimer = null;
  let suppressAutoSave = false;

  // In-memory fallback when IndexedDB is blocked or unavailable
  let memWorkspace = null;
  const memSnapshots = new Map();
  const memoryProjects = new Map();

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

  function generateProjectId() {
    return 'proj_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7);
  }

  function computeStepCount(slides) {
    if (!Array.isArray(slides)) return 0;
    return slides.reduce(function(sum, s) {
      return sum + (Array.isArray(s && s.steps) ? s.steps.length : 0);
    }, 0);
  }

  function createCoverThumb(dataUrl) {
    if (!dataUrl || typeof dataUrl !== 'string') {
      return Promise.resolve('');
    }
    if (
      typeof Image === 'undefined' ||
      typeof document === 'undefined' ||
      typeof document.createElement !== 'function'
    ) {
      return Promise.resolve(dataUrl);
    }

    return new Promise(function(resolve) {
      try {
        const img = new Image();
        img.onload = function() {
          try {
            const natW = img.naturalWidth || img.width || COVER_THUMB_MAX_DIM;
            const natH = img.naturalHeight || img.height || COVER_THUMB_MAX_DIM;
            const scale = Math.min(
              1,
              COVER_THUMB_MAX_DIM / Math.max(1, natW),
              COVER_THUMB_MAX_DIM / Math.max(1, natH)
            );
            const targetW = Math.max(1, Math.round(natW * scale));
            const targetH = Math.max(1, Math.round(natH * scale));
            const canvas = document.createElement('canvas');
            canvas.width = targetW;
            canvas.height = targetH;
            const ctx = canvas.getContext && canvas.getContext('2d');
            if (!ctx) {
              resolve(dataUrl);
              return;
            }
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(0, 0, targetW, targetH);
            ctx.drawImage(img, 0, 0, targetW, targetH);
            const thumb = canvas.toDataURL('image/jpeg', COVER_THUMB_QUALITY);
            resolve(thumb || dataUrl);
          } catch (_) {
            resolve(dataUrl);
          }
        };
        img.onerror = function() {
          resolve(dataUrl);
        };
        img.src = dataUrl;
      } catch (_) {
        resolve(dataUrl);
      }
    });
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
          if (!database.objectStoreNames.contains(PROJECTS_STORE)) {
            database.createObjectStore(PROJECTS_STORE, { keyPath: 'id' });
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

  function toProjectSummary(proj) {
    if (!proj || typeof proj !== 'object') return null;
    const slides = Array.isArray(proj.slides) ? proj.slides : [];
    const slideCount = Number.isFinite(Number(proj.slideCount))
      ? Number(proj.slideCount)
      : slides.length;
    const stepCount = Number.isFinite(Number(proj.stepCount))
      ? Number(proj.stepCount)
      : computeStepCount(slides);
    return {
      id: String(proj.id),
      name: String(proj.name || ''),
      isUntitled: !!proj.isUntitled,
      createdAt: Number(proj.createdAt) || 0,
      updatedAt: Number(proj.updatedAt) || 0,
      slideCount: slideCount,
      stepCount: stepCount,
      coverThumb: typeof proj.coverThumb === 'string' ? proj.coverThumb : ''
    };
  }

  async function getProjectById(id) {
    if (!id) return null;
    try {
      const res = await runTx(PROJECTS_STORE, 'readonly', function(store) {
        return store.get(id);
      });
      if (res.fallback) {
        return memoryProjects.has(id) ? deepClone(memoryProjects.get(id)) : null;
      }
      return res.result || null;
    } catch (err) {
      console.warn('[HB.storage] getProjectById failed:', err);
      return memoryProjects.has(id) ? deepClone(memoryProjects.get(id)) : null;
    }
  }

  async function putProjectRecord(record) {
    if (!record || !record.id) return false;
    memoryProjects.set(record.id, deepClone(record));
    const res = await runTx(PROJECTS_STORE, 'readwrite', function(store) {
      return store.put(record);
    });
    return !res.fallback;
  }

  async function putWorkspaceRecord(record) {
    memWorkspace = deepClone(record);
    return runTx(STORE_WORKSPACE, 'readwrite', function(store) {
      return store.put(record);
    });
  }

  function buildWorkspaceRecord() {
    const slides = serializeSlides(HB.state.slides);
    const activeId = HB.state.activeProjectId || generateProjectId();
    if (!HB.state.activeProjectId) {
      HB.state.activeProjectId = activeId;
    }
    const activeName = typeof HB.state.activeProjectName === 'string' ? HB.state.activeProjectName : '';
    const isUntitled = typeof HB.state.activeProjectIsUntitled === 'boolean'
      ? HB.state.activeProjectIsUntitled
      : !activeName;

    return {
      key: WORKSPACE_KEY,
      updatedAt: Date.now(),
      activeProjectId: activeId,
      activeProjectName: activeName,
      activeProjectIsUntitled: isUntitled,
      lang: HB.state.lang || 'ar',
      theme: HB.state.theme || 'dark',
      viewMode: HB.state.viewMode || 'focus',
      activeSlideIndex: clampSlideIndex(HB.state.activeSlideIndex, slides),
      toolOptions: deepClone(HB.state.toolOptions || {}),
      slides: slides
    };
  }

  async function saveWorkspace() {
    if (autoSaveTimer) {
      clearTimeout(autoSaveTimer);
      autoSaveTimer = null;
    }
    persistActiveSlideSafely();
    const record = buildWorkspaceRecord();

    try {
      const wsRes = await putWorkspaceRecord(record);
      const projId = record.activeProjectId;
      const existingProj = projId ? await getProjectById(projId) : null;

      if (record.slides.length > 0 || existingProj) {
        const firstSlideImg = record.slides.length > 0 ? record.slides[0].imageDataUrl : '';
        let coverThumb = '';
        if (firstSlideImg) {
          const existingFirstImg = existingProj && Array.isArray(existingProj.slides) && existingProj.slides[0]
            ? existingProj.slides[0].imageDataUrl
            : '';
          if (existingProj && existingProj.coverThumb && existingFirstImg === firstSlideImg) {
            coverThumb = existingProj.coverThumb;
          } else {
            coverThumb = await createCoverThumb(firstSlideImg);
          }
        }

        const projName = record.activeProjectName || (existingProj && existingProj.name) || '';
        const projRecord = {
          id: projId,
          name: projName,
          isUntitled: !!record.activeProjectIsUntitled,
          createdAt: existingProj && Number(existingProj.createdAt) ? Number(existingProj.createdAt) : record.updatedAt,
          updatedAt: record.updatedAt,
          slideCount: record.slides.length,
          stepCount: computeStepCount(record.slides),
          coverThumb: coverThumb,
          activeSlideIndex: record.activeSlideIndex,
          slides: deepClone(record.slides)
        };

        await putProjectRecord(projRecord);
      }

      if (wsRes.fallback) {
        setSaveStatus('error');
        return false;
      }
      setSaveStatus('saved');
      return true;
    } catch (err) {
      memWorkspace = deepClone(record);
      handleStorageError('saveWorkspace', err);
      return false;
    }
  }

  function scheduleAutoSave() {
    if (suppressAutoSave) return;
    setSaveStatus('saving');
    if (autoSaveTimer) {
      clearTimeout(autoSaveTimer);
    }
    autoSaveTimer = setTimeout(function() {
      autoSaveTimer = null;
      saveWorkspace();
    }, AUTOSAVE_DELAY_MS);
  }

  async function listProjects() {
    try {
      const database = await init();
      if (!database) {
        return Array.from(memoryProjects.values())
          .map(toProjectSummary)
          .filter(Boolean)
          .sort(function(a, b) { return (b.updatedAt || 0) - (a.updatedAt || 0); });
      }

      const summaries = await new Promise(function(resolve, reject) {
        try {
          const tx = database.transaction(PROJECTS_STORE, 'readonly');
          const store = tx.objectStore(PROJECTS_STORE);
          const list = [];

          if (typeof store.openCursor === 'function') {
            const req = store.openCursor();
            req.onsuccess = function(e) {
              const cursor = e.target.result;
              if (cursor) {
                const summary = toProjectSummary(cursor.value);
                if (summary) list.push(summary);
                cursor.continue();
              }
            };
          } else {
            const req = store.getAll();
            req.onsuccess = function(e) {
              const rows = Array.isArray(e.target.result) ? e.target.result : [];
              for (let i = 0; i < rows.length; i++) {
                const summary = toProjectSummary(rows[i]);
                if (summary) list.push(summary);
              }
            };
          }

          tx.oncomplete = function() {
            resolve(list);
          };
          tx.onerror = function(e) {
            reject(e.target.error || tx.error || new Error('Failed to list projects'));
          };
          tx.onabort = function(e) {
            reject(e.target.error || tx.error || new Error('List projects transaction aborted'));
          };
        } catch (err) {
          reject(err);
        }
      });

      summaries.sort(function(a, b) {
        return (b.updatedAt || 0) - (a.updatedAt || 0);
      });
      return summaries;
    } catch (err) {
      console.warn('[HB.storage] listProjects failed:', err);
      return Array.from(memoryProjects.values())
        .map(toProjectSummary)
        .filter(Boolean)
        .sort(function(a, b) { return (b.updatedAt || 0) - (a.updatedAt || 0); });
    }
  }

  async function ensureActiveProject(saved) {
    const projects = await listProjects();

    if (projects.length > 0 && saved && typeof saved.activeProjectId === 'string' && saved.activeProjectId) {
      const matched = await getProjectById(saved.activeProjectId);
      if (matched) {
        const projSlides = serializeSlides(matched.slides || []);
        const activeIdx = clampSlideIndex(matched.activeSlideIndex, projSlides);
        const projName = typeof matched.name === 'string' ? matched.name : '';
        const isUntitled = !!matched.isUntitled;

        saved.activeProjectId = matched.id;
        saved.activeProjectName = projName;
        saved.activeProjectIsUntitled = isUntitled;
        saved.slides = projSlides;
        saved.activeSlideIndex = activeIdx;

        HB.state.activeProjectId = matched.id;
        HB.state.activeProjectName = projName;
        HB.state.activeProjectIsUntitled = isUntitled;
        return saved;
      }
    }

    if (saved && Array.isArray(saved.slides) && saved.slides.length > 0) {
      // Seamless migration of existing workspace slides into a project record
      const migratedSlides = serializeSlides(saved.slides);
      const firstSlideName = migratedSlides[0] && typeof migratedSlides[0].name === 'string'
        ? migratedSlides[0].name.trim()
        : '';
      const projName = (typeof saved.activeProjectName === 'string' && saved.activeProjectName.trim())
        ? saved.activeProjectName.trim()
        : (firstSlideName || 'HoodBoard Project');
      const projId = (typeof saved.activeProjectId === 'string' && saved.activeProjectId)
        ? saved.activeProjectId
        : generateProjectId();
      const now = Date.now();
      const coverThumb = migratedSlides[0] && migratedSlides[0].imageDataUrl
        ? await createCoverThumb(migratedSlides[0].imageDataUrl)
        : '';
      const activeIdx = clampSlideIndex(saved.activeSlideIndex, migratedSlides);

      const migratedProject = {
        id: projId,
        name: projName,
        isUntitled: false,
        createdAt: Number(saved.updatedAt) || now,
        updatedAt: now,
        slideCount: migratedSlides.length,
        stepCount: computeStepCount(migratedSlides),
        coverThumb: coverThumb,
        activeSlideIndex: activeIdx,
        slides: deepClone(migratedSlides)
      };

      await putProjectRecord(migratedProject);

      saved.activeProjectId = projId;
      saved.activeProjectName = projName;
      saved.activeProjectIsUntitled = false;
      saved.slides = migratedSlides;
      saved.activeSlideIndex = activeIdx;

      await putWorkspaceRecord(Object.assign({}, saved, {
        key: WORKSPACE_KEY,
        updatedAt: now
      }));

      HB.state.activeProjectId = projId;
      HB.state.activeProjectName = projName;
      HB.state.activeProjectIsUntitled = false;
      return saved;
    }

    const freshId = (saved && typeof saved.activeProjectId === 'string' && saved.activeProjectId)
      ? saved.activeProjectId
      : generateProjectId();
    const freshName = saved && typeof saved.activeProjectName === 'string' ? saved.activeProjectName : '';
    const freshUntitled = saved && typeof saved.activeProjectIsUntitled === 'boolean'
      ? saved.activeProjectIsUntitled
      : !freshName;

    HB.state.activeProjectId = freshId;
    HB.state.activeProjectName = freshName;
    HB.state.activeProjectIsUntitled = freshUntitled;

    if (saved && typeof saved === 'object') {
      saved.activeProjectId = freshId;
      saved.activeProjectName = freshName;
      saved.activeProjectIsUntitled = freshUntitled;
      if (!Array.isArray(saved.slides)) saved.slides = [];
      return saved;
    }

    return null;
  }

  async function loadWorkspace() {
    let saved = null;
    try {
      const res = await runTx(STORE_WORKSPACE, 'readonly', function(store) {
        return store.get(WORKSPACE_KEY);
      });
      if (res.fallback) {
        saved = memWorkspace ? deepClone(memWorkspace) : null;
      } else {
        saved = res.result || null;
      }
    } catch (err) {
      console.warn('[HB.storage] loadWorkspace failed:', err);
      saved = memWorkspace ? deepClone(memWorkspace) : null;
    }

    try {
      return await ensureActiveProject(saved);
    } catch (err) {
      console.warn('[HB.storage] ensureActiveProject failed:', err);
      return saved;
    }
  }

  async function createNewProject(customName) {
    if (Array.isArray(HB.state.slides) && HB.state.slides.length > 0) {
      await saveWorkspace();
    }

    if (autoSaveTimer) {
      clearTimeout(autoSaveTimer);
      autoSaveTimer = null;
    }

    if (HB.timeline && typeof HB.timeline.stopReplayAndRestore === 'function') {
      HB.timeline.stopReplayAndRestore();
    }

    const newId = generateProjectId();
    const cleanName = typeof customName === 'string' ? customName.trim() : '';
    const isUntitled = !cleanName;

    HB.state.activeProjectId = newId;
    HB.state.activeProjectName = cleanName;
    HB.state.activeProjectIsUntitled = isUntitled;
    HB.state.slides = [];
    HB.state.activeSlideIndex = 0;

    suppressAutoSave = true;
    try {
      if (HB.canvas && typeof HB.canvas.loadSlide === 'function') {
        await HB.canvas.loadSlide(0, { skipPersist: true });
      }
      if (HB.history && typeof HB.history.clear === 'function') {
        HB.history.clear();
      }
      await saveWorkspace();
      updateEmptyStateDom();
      HB.bus.emit('project:changed', {
        id: newId,
        name: cleanName,
        isUntitled: isUntitled
      });
      HB.bus.emit('slides:updated');
      HB.bus.emit('steps:updated');
    } finally {
      suppressAutoSave = false;
    }

    return {
      id: newId,
      name: HB.state.activeProjectName
    };
  }

  async function openProject(id) {
    if (!id) return null;

    if (id === HB.state.activeProjectId) {
      const current = await getProjectById(id);
      return current || {
        id: HB.state.activeProjectId,
        name: HB.state.activeProjectName,
        isUntitled: HB.state.activeProjectIsUntitled,
        slides: HB.state.slides,
        activeSlideIndex: HB.state.activeSlideIndex
      };
    }

    if (HB.state.activeProjectId) {
      await saveWorkspace();
    }

    if (autoSaveTimer) {
      clearTimeout(autoSaveTimer);
      autoSaveTimer = null;
    }

    const proj = await getProjectById(id);
    if (!proj) {
      toast(
        tr('projectNotFound', 'تعذر العثور على المشروع المطلوب.', 'Project not found.'),
        'error'
      );
      return null;
    }

    if (HB.timeline && typeof HB.timeline.stopReplayAndRestore === 'function') {
      HB.timeline.stopReplayAndRestore();
    }

    const slidesCopy = serializeSlides(proj.slides || []);
    const targetIdx = clampSlideIndex(proj.activeSlideIndex, slidesCopy);

    HB.state.activeProjectId = proj.id;
    HB.state.activeProjectName = typeof proj.name === 'string' ? proj.name : '';
    HB.state.activeProjectIsUntitled = !!proj.isUntitled;
    HB.state.slides = slidesCopy;
    HB.state.activeSlideIndex = targetIdx;

    suppressAutoSave = true;
    try {
      const pointerRes = await putWorkspaceRecord(buildWorkspaceRecord());
      setSaveStatus(pointerRes.fallback ? 'error' : 'saved');

      if (HB.history && typeof HB.history.clear === 'function') {
        HB.history.clear();
      }
      if (HB.canvas && typeof HB.canvas.loadSlide === 'function') {
        await HB.canvas.loadSlide(HB.state.activeSlideIndex, { skipPersist: true });
      }
      updateEmptyStateDom();
      if (HB.history && typeof HB.history.syncBaseline === 'function') {
        HB.history.syncBaseline();
      }

      HB.bus.emit('project:changed', {
        id: proj.id,
        name: HB.state.activeProjectName,
        isUntitled: HB.state.activeProjectIsUntitled
      });
      HB.bus.emit('slides:updated');
      HB.bus.emit('slide:changed', { index: HB.state.activeSlideIndex });
      HB.bus.emit('steps:updated');
    } finally {
      suppressAutoSave = false;
    }

    return proj;
  }

  async function renameProject(id, newName) {
    const trimmed = typeof newName === 'string' ? newName.trim() : '';
    if (!id || !trimmed) return null;

    const existing = await getProjectById(id);
    const now = Date.now();

    if (existing) {
      existing.name = trimmed;
      existing.isUntitled = false;
      existing.updatedAt = now;
      await putProjectRecord(existing);
    }

    if (id === HB.state.activeProjectId) {
      HB.state.activeProjectName = trimmed;
      HB.state.activeProjectIsUntitled = false;
      await putWorkspaceRecord(buildWorkspaceRecord());
      HB.bus.emit('project:changed', {
        id: id,
        name: trimmed,
        isUntitled: false
      });
    }

    if (existing) {
      return toProjectSummary(existing);
    }
    if (id === HB.state.activeProjectId) {
      return {
        id: id,
        name: trimmed,
        isUntitled: false,
        updatedAt: now
      };
    }
    return null;
  }

  async function duplicateProject(id) {
    if (!id) return null;
    if (id === HB.state.activeProjectId) {
      await saveWorkspace();
    }

    const source = await getProjectById(id);
    if (!source) return null;

    const now = Date.now();
    const isEn = HB.state && HB.state.lang === 'en';
    const suffix = isEn ? ' (Copy)' : ' (نسخة)';
    const fallbackBase = isEn ? 'Untitled Project' : 'مشروع بدون عنوان';
    const baseName = (typeof source.name === 'string' && source.name.trim())
      ? source.name.trim()
      : fallbackBase;
    const slidesCopy = serializeSlides(source.slides || []);

    const dupRecord = {
      id: generateProjectId(),
      name: baseName + suffix,
      isUntitled: false,
      createdAt: now,
      updatedAt: now,
      slideCount: slidesCopy.length,
      stepCount: computeStepCount(slidesCopy),
      coverThumb: typeof source.coverThumb === 'string' ? source.coverThumb : '',
      activeSlideIndex: clampSlideIndex(source.activeSlideIndex, slidesCopy),
      slides: slidesCopy
    };

    await putProjectRecord(dupRecord);
    return toProjectSummary(dupRecord);
  }

  async function deleteProject(id) {
    if (!id) return false;
    memoryProjects.delete(id);

    try {
      await runTx(PROJECTS_STORE, 'readwrite', function(store) {
        return store.delete(id);
      });
    } catch (err) {
      console.warn('[HB.storage] deleteProject failed:', err);
      throw err;
    }

    if (id === HB.state.activeProjectId) {
      if (autoSaveTimer) {
        clearTimeout(autoSaveTimer);
        autoSaveTimer = null;
      }
      // Clear activeProjectId before switching so openProject/createNewProject does not re-save the deleted project
      HB.state.activeProjectId = null;
      HB.state.slides = [];

      const remaining = await listProjects();
      if (remaining.length > 0) {
        await openProject(remaining[0].id);
      } else {
        await createNewProject();
      }
    } else {
      HB.bus.emit('project:changed', { deletedId: id });
    }

    return true;
  }

  function maybeAutoNameActiveProject(suggestedName) {
    if (!HB.state || !HB.state.activeProjectIsUntitled) return false;
    if (typeof suggestedName !== 'string' || !suggestedName.trim()) return false;

    const cleaned = suggestedName.trim().replace(/\.[^/.]+$/, '').trim();
    if (!cleaned) return false;

    HB.state.activeProjectName = cleaned;
    HB.state.activeProjectIsUntitled = false;
    HB.bus.emit('project:changed', {
      id: HB.state.activeProjectId,
      name: cleaned,
      isUntitled: false
    });
    scheduleAutoSave();
    return true;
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
    ensureActiveProject: ensureActiveProject,
    listProjects: listProjects,
    createNewProject: createNewProject,
    openProject: openProject,
    renameProject: renameProject,
    duplicateProject: duplicateProject,
    deleteProject: deleteProject,
    maybeAutoNameActiveProject: maybeAutoNameActiveProject,
    listSnapshots: listSnapshots,
    saveSnapshot: saveSnapshot,
    loadSnapshot: loadSnapshot,
    deleteSnapshot: deleteSnapshot,
    renameSnapshot: renameSnapshot,
    exportWorkspaceJson: exportWorkspaceJson,
    importWorkspaceJson: importWorkspaceJson
  };
})(window.HB);
