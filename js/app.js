/* ===== app.js ===== */
(function (HB) {
  'use strict';

  const SPLASH_MIN_MS = 480;
  const SPLASH_MAX_MS = 2600;
  const bootStartTs = performance.now ? performance.now() : Date.now();
  let splashDismissed = false;

  function dismissSplash() {
    if (splashDismissed) return;
    splashDismissed = true;
    const splash = document.getElementById('app-splash');
    if (!splash) return;
    const elapsed = (performance.now ? performance.now() : Date.now()) - bootStartTs;
    const wait = Math.max(0, SPLASH_MIN_MS - elapsed);
    setTimeout(() => {
      splash.classList.add('is-ready');
      setTimeout(() => {
        if (splash.parentNode) splash.parentNode.removeChild(splash);
      }, 480);
    }, wait);
  }

  // Safety fallback so slow CDNs never block app entry
  setTimeout(dismissSplash, SPLASH_MAX_MS);

  async function bootstrapApp() {
    let saved = null;
    try {
      if (HB.storage && typeof HB.storage.init === 'function') {
        await HB.storage.init();
      }
      if (HB.storage && typeof HB.storage.loadWorkspace === 'function') {
        saved = await HB.storage.loadWorkspace();
      }
    } catch (err) {
      console.warn('[HB] Storage bootstrap fallback:', err);
    }

    if (saved && typeof saved === 'object') {
      if (saved.lang === 'ar' || saved.lang === 'en') HB.state.lang = saved.lang;
      if (saved.theme === 'dark' || saved.theme === 'light') HB.state.theme = saved.theme;
      if (saved.viewMode === 'focus' || saved.viewMode === 'board') HB.state.viewMode = saved.viewMode;
      if (typeof saved.activeProjectId === 'string' && saved.activeProjectId) {
        HB.state.activeProjectId = saved.activeProjectId;
      }
      if (typeof saved.activeProjectName === 'string') {
        HB.state.activeProjectName = saved.activeProjectName;
      }
      if (typeof saved.activeProjectIsUntitled === 'boolean') {
        HB.state.activeProjectIsUntitled = saved.activeProjectIsUntitled;
      }
      if (saved.toolOptions && typeof saved.toolOptions === 'object') {
        HB.state.toolOptions = Object.assign({}, HB.state.toolOptions, saved.toolOptions);
      }
      if (Array.isArray(saved.slides)) {
        HB.state.slides = saved.slides;
      }
      if (typeof saved.activeSlideIndex === 'number') {
        HB.state.activeSlideIndex = Math.max(
          0,
          Math.min(saved.activeSlideIndex, Math.max(0, (HB.state.slides || []).length - 1))
        );
      }
    }

    if (HB.i18n && typeof HB.i18n.applyLanguage === 'function') {
      HB.i18n.applyLanguage(HB.state.lang);
    }
    if (HB.ui && typeof HB.ui.applyTheme === 'function') {
      HB.ui.applyTheme(HB.state.theme);
    }

    if (HB.canvas && typeof HB.canvas.init === 'function') {
      HB.canvas.init();
    }
    if (HB.timeline && typeof HB.timeline.init === 'function') {
      HB.timeline.init();
    }
    if (HB.slides && typeof HB.slides.init === 'function') {
      HB.slides.init();
    }
    if (HB.whiteboard && typeof HB.whiteboard.init === 'function') {
      HB.whiteboard.init();
    }
    if (HB.projects && typeof HB.projects.init === 'function') {
      HB.projects.init();
    }
    if (HB.pwa && typeof HB.pwa.init === 'function') {
      HB.pwa.init();
    }

    if (HB.slides && typeof HB.slides.updateStageVisibility === 'function') {
      HB.slides.updateStageVisibility();
    }
    if (HB.slides && typeof HB.slides.renderFilmstrip === 'function') {
      HB.slides.renderFilmstrip();
    }
    if (HB.slides && typeof HB.slides.updateSlideCounters === 'function') {
      HB.slides.updateSlideCounters();
    }

    if ((HB.state.slides || []).length > 0) {
      if (HB.canvas && typeof HB.canvas.loadSlide === 'function') {
        HB.canvas.loadSlide(HB.state.activeSlideIndex);
      }
      if (HB.state.viewMode === 'board' && HB.slides && typeof HB.slides.renderBoardMode === 'function') {
        HB.slides.renderBoardMode();
      }
    }

    if (HB.history && typeof HB.history.updateButtons === 'function') {
      HB.history.updateButtons();
    }
    if (HB.ui && typeof HB.ui.setSaveStatus === 'function') {
      HB.ui.setSaveStatus('saved');
    }
    if (HB.ui && typeof HB.ui.refreshIcons === 'function') {
      HB.ui.refreshIcons();
    }
    dismissSplash();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => {
      bootstrapApp();
    });
  } else {
    bootstrapApp();
  }
})(window.HB);
