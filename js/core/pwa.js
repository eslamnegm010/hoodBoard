(function (HB) {
  'use strict';

  const APP_VERSION = '1.13.0';
  const APP_BUILD = 13;
  const CHECK_THROTTLE_MS = 45000;
  const PERIODIC_CHECK_MS = 15 * 60 * 1000;

  let deferredPrompt = null;
  let initialized = false;
  let swRegistration = null;
  let updateAvailable = false;
  let remoteMeta = null;
  let bannerDismissed = false;
  let isChecking = false;
  let isApplying = false;
  let lastCheckAt = 0;

  function $(id) {
    return document.getElementById(id);
  }

  function t(key, vars) {
    return HB.i18n && HB.i18n.t ? HB.i18n.t(key, vars) : key;
  }

  function isHttpOrigin() {
    const proto = window.location && window.location.protocol;
    return proto === 'http:' || proto === 'https:';
  }

  function isStandaloneMode() {
    return (
      (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) ||
      window.navigator.standalone === true
    );
  }

  function isAppleTouchDevice() {
    const ua = navigator.userAgent || '';
    const isIosUa = /iPad|iPhone|iPod/.test(ua);
    const isIpadOs = navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1;
    return isIosUa || isIpadOs;
  }

  function updateThemeColorMeta(theme) {
    const meta = document.querySelector('meta[name="theme-color"]');
    if (!meta) return;
    meta.setAttribute('content', theme === 'light' ? '#F6F5F2' : '#0E1015');
  }

  function updateInstallButtonVisibility() {
    const btn = $('btn-install-app');
    if (!btn) return;
    btn.classList.toggle('hidden', isStandaloneMode());
  }

  function openInstallModal() {
    const modal = $('modal-install');
    if (!modal) return;
    const iosBlock = $('install-guide-ios');
    const genericBlock = $('install-guide-generic');
    const nativeBtn = $('btn-install-native');

    const hasNative = Boolean(deferredPrompt);
    const isIos = isAppleTouchDevice();

    if (nativeBtn) nativeBtn.classList.toggle('hidden', !hasNative);
    if (iosBlock) iosBlock.classList.toggle('hidden', !isIos && hasNative);
    if (genericBlock) genericBlock.classList.toggle('hidden', isIos || hasNative);

    modal.classList.remove('hidden');
    modal.setAttribute('aria-hidden', 'false');
    if (HB.ui && HB.ui.refreshIcons) HB.ui.refreshIcons();
  }

  function closeInstallModal() {
    const modal = $('modal-install');
    if (!modal) return;
    modal.classList.add('hidden');
    modal.setAttribute('aria-hidden', 'true');
  }

  async function triggerNativeInstall() {
    if (!deferredPrompt) {
      openInstallModal();
      return;
    }
    try {
      deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;
      if (choice && choice.outcome === 'accepted') {
        deferredPrompt = null;
        closeInstallModal();
        if (HB.ui && HB.ui.toast) {
          HB.ui.toast(t('install.installedToast'), 'success');
        }
      }
    } catch (err) {
      console.warn('[HB.pwa] Install prompt failed:', err);
      openInstallModal();
    }
  }

  function renderUpdateUI() {
    const versionBadge = $('settings-app-version');
    if (versionBadge) {
      versionBadge.textContent = 'v' + APP_VERSION;
    }

    const settingsBtn = $('btn-open-settings');
    if (settingsBtn) {
      settingsBtn.classList.toggle('has-update', updateAvailable);
    }

    const homePill = $('home-update-pill');
    const homePillText = $('home-update-pill-text');
    if (homePill) {
      homePill.classList.toggle('hidden', !updateAvailable);
    }
    if (homePillText && updateAvailable) {
      const verSuffix = remoteMeta && remoteMeta.version ? ' (v' + remoteMeta.version + ')' : '';
      homePillText.textContent = t('update.homeBadge') + verSuffix;
    }

    const checkBtn = $('settings-btn-check-update');
    const checkLabel = $('settings-check-update-label');
    if (checkBtn) {
      checkBtn.classList.toggle('is-checking', isChecking);
      checkBtn.classList.toggle('is-update-ready', updateAvailable && !isChecking);
      checkBtn.disabled = isChecking || isApplying;
    }
    if (checkLabel) {
      if (isApplying) {
        checkLabel.textContent = t('update.applying');
      } else if (isChecking) {
        checkLabel.textContent = t('update.checking');
      } else if (updateAvailable) {
        checkLabel.textContent = t('update.action');
      } else {
        checkLabel.textContent = t('update.checkBtn');
      }
    }

    const banner = $('pwa-update-banner');
    const titleEl = $('pwa-update-title');
    const noteEl = $('pwa-update-note');
    const applyBtn = $('btn-pwa-apply-update');
    const applyLabel = $('btn-pwa-apply-label');

    if (banner) {
      const shouldShowBanner = updateAvailable && !bannerDismissed;
      banner.classList.toggle('hidden', !shouldShowBanner);
      banner.setAttribute('aria-hidden', shouldShowBanner ? 'false' : 'true');
    }

    if (titleEl && updateAvailable) {
      if (remoteMeta && remoteMeta.version) {
        titleEl.textContent = t('update.availableVersion', { version: remoteMeta.version });
      } else {
        titleEl.textContent = t('update.available');
      }
    }

    if (noteEl) {
      const lang = HB.state && HB.state.lang === 'en' ? 'en' : 'ar';
      const noteText = remoteMeta ? (lang === 'en' ? remoteMeta.notesEn : remoteMeta.notesAr) : '';
      if (updateAvailable && noteText) {
        noteEl.textContent = noteText;
        noteEl.classList.remove('hidden');
      } else {
        noteEl.textContent = '';
        noteEl.classList.add('hidden');
      }
    }

    if (applyBtn) {
      applyBtn.disabled = isApplying;
      applyBtn.classList.toggle('is-applying', isApplying);
    }
    if (applyLabel) {
      applyLabel.textContent = isApplying ? t('update.applying') : t('update.action');
    }

    if (updateAvailable && HB.ui && HB.ui.refreshIcons) {
      HB.ui.refreshIcons();
    }
  }

  function notifyUpdateAvailable(meta, reopenBanner) {
    if (meta && typeof meta === 'object') {
      remoteMeta = meta;
    }
    const wasAlreadyAvailable = updateAvailable;
    updateAvailable = true;
    if (reopenBanner || !wasAlreadyAvailable) {
      bannerDismissed = false;
    }
    renderUpdateUI();
  }

  function dismissUpdateBanner() {
    bannerDismissed = true;
    renderUpdateUI();
  }

  async function fetchRemoteVersion() {
    if (!isHttpOrigin() || typeof fetch !== 'function') return null;
    try {
      const res = await fetch('./version.json?t=' + Date.now(), {
        cache: 'no-store',
        headers: { 'Cache-Control': 'no-cache' }
      });
      if (!res || !res.ok) return null;
      const data = await res.json();
      if (!data || typeof data !== 'object') return null;
      return data;
    } catch (err) {
      return null;
    }
  }

  async function checkForUpdates(options) {
    const manual = Boolean(options && options.manual);
    if (!isHttpOrigin()) {
      if (manual && HB.ui && HB.ui.toast) {
        HB.ui.toast(t('update.upToDate', { version: APP_VERSION }), 'info');
      }
      return false;
    }

    if (navigator.onLine === false) {
      if (manual && HB.ui && HB.ui.toast) {
        HB.ui.toast(t('update.offline'), 'warning');
      }
      return false;
    }

    const now = Date.now();
    if (!manual && now - lastCheckAt < CHECK_THROTTLE_MS) {
      return updateAvailable;
    }
    if (isChecking) return updateAvailable;

    lastCheckAt = now;
    isChecking = true;
    if (manual) renderUpdateUI();

    let foundUpdate = false;

    try {
      if (swRegistration && typeof swRegistration.update === 'function') {
        try {
          await swRegistration.update();
        } catch (err) {
          console.warn('[HB.pwa] Service worker update check skipped:', err);
        }
      }

      const remote = await fetchRemoteVersion();
      if (remote && Number(remote.build) > APP_BUILD) {
        foundUpdate = true;
        notifyUpdateAvailable(remote, manual);
      } else if (swRegistration && swRegistration.waiting && navigator.serviceWorker.controller) {
        if (remote && Number(remote.build) <= APP_BUILD) {
          swRegistration.waiting.postMessage({ type: 'SKIP_WAITING' });
        } else if (!remote) {
          foundUpdate = true;
          notifyUpdateAvailable(null, manual);
        }
      }
    } finally {
      isChecking = false;
      renderUpdateUI();
    }

    if (manual && !foundUpdate && HB.ui && HB.ui.toast) {
      HB.ui.toast(t('update.upToDate', { version: APP_VERSION }), 'success');
    }

    return foundUpdate;
  }

  async function applyUpdate() {
    if (isApplying) return;
    isApplying = true;
    renderUpdateUI();

    try {
      if (HB.storage && typeof HB.storage.saveWorkspace === 'function') {
        await HB.storage.saveWorkspace();
      }
    } catch (err) {
      console.warn('[HB.pwa] Pre-update workspace save warning:', err);
    }

    let reloaded = false;
    function reloadOnce() {
      if (reloaded) return;
      reloaded = true;
      window.location.reload();
    }

    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.addEventListener('controllerchange', reloadOnce, { once: true });
    }

    try {
      if (swRegistration && swRegistration.waiting) {
        swRegistration.waiting.postMessage({ type: 'SKIP_WAITING' });
      }
      if (typeof caches !== 'undefined' && caches.keys) {
        const keys = await caches.keys();
        await Promise.all(
          keys
            .filter((k) => k.indexOf('hoodboard-shell-') === 0)
            .map((k) => caches.delete(k))
        );
      }
    } catch (err) {
      console.warn('[HB.pwa] Cache refresh warning during update:', err);
    }

    setTimeout(reloadOnce, 650);
  }

  function handleWaitingWorker(worker) {
    if (!worker || !navigator.serviceWorker.controller) return;
    fetchRemoteVersion().then((remote) => {
      if (remote && Number(remote.build) <= APP_BUILD) {
        worker.postMessage({ type: 'SKIP_WAITING' });
      } else {
        notifyUpdateAvailable(remote, false);
      }
    });
  }

  function wireRegistrationUpdates(reg) {
    swRegistration = reg;

    if (reg.waiting && navigator.serviceWorker.controller) {
      handleWaitingWorker(reg.waiting);
    }

    reg.addEventListener('updatefound', () => {
      const installing = reg.installing;
      if (!installing) return;
      installing.addEventListener('statechange', () => {
        if (installing.state === 'installed' && navigator.serviceWorker.controller) {
          handleWaitingWorker(installing);
        }
      });
    });
  }

  function registerServiceWorker() {
    if (!('serviceWorker' in navigator) || !isHttpOrigin()) return;
    navigator.serviceWorker
      .register('./sw.js', { updateViaCache: 'none' })
      .then((reg) => {
        wireRegistrationUpdates(reg);
      })
      .catch((err) => {
        console.warn('[HB.pwa] Service worker registration skipped:', err);
      });
  }

  function init() {
    if (initialized) return;
    initialized = true;

    registerServiceWorker();
    updateInstallButtonVisibility();
    updateThemeColorMeta(HB.state.theme);
    renderUpdateUI();

    window.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault();
      deferredPrompt = e;
      updateInstallButtonVisibility();
    });

    window.addEventListener('appinstalled', () => {
      deferredPrompt = null;
      closeInstallModal();
      updateInstallButtonVisibility();
      if (HB.ui && HB.ui.toast) {
        HB.ui.toast(t('install.installedToast'), 'success');
      }
    });

    HB.bus.on('theme:changed', () => {
      updateThemeColorMeta(HB.state.theme);
    });

    HB.bus.on('lang:changed', () => {
      renderUpdateUI();
    });

    const installBtn = $('btn-install-app');
    if (installBtn) {
      installBtn.addEventListener('click', () => {
        if (deferredPrompt) {
          triggerNativeInstall();
        } else {
          openInstallModal();
        }
      });
    }

    const nativeBtn = $('btn-install-native');
    if (nativeBtn) {
      nativeBtn.addEventListener('click', triggerNativeInstall);
    }

    const closeBtn = $('btn-install-close');
    if (closeBtn) {
      closeBtn.addEventListener('click', closeInstallModal);
    }

    const modal = $('modal-install');
    if (modal) {
      modal.addEventListener('click', (e) => {
        if (e.target === modal) closeInstallModal();
      });
    }

    const applyBannerBtn = $('btn-pwa-apply-update');
    if (applyBannerBtn) {
      applyBannerBtn.addEventListener('click', applyUpdate);
    }

    const dismissBannerBtn = $('btn-pwa-dismiss-update');
    if (dismissBannerBtn) {
      dismissBannerBtn.addEventListener('click', dismissUpdateBanner);
    }

    const homePill = $('home-update-pill');
    if (homePill) {
      homePill.addEventListener('click', applyUpdate);
    }

    const settingsCheckBtn = $('settings-btn-check-update');
    if (settingsCheckBtn) {
      settingsCheckBtn.addEventListener('click', () => {
        if (updateAvailable) {
          applyUpdate();
        } else {
          checkForUpdates({ manual: true });
        }
      });
    }

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && modal && !modal.classList.contains('hidden')) {
        closeInstallModal();
      }
    });

    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') {
        checkForUpdates({ manual: false });
      }
    });

    window.addEventListener('online', () => {
      checkForUpdates({ manual: false });
    });

    setTimeout(() => {
      checkForUpdates({ manual: false });
    }, 1800);

    setInterval(() => {
      if (document.visibilityState === 'visible') {
        checkForUpdates({ manual: false });
      }
    }, PERIODIC_CHECK_MS);
  }

  HB.pwa = {
    version: APP_VERSION,
    build: APP_BUILD,
    init: init,
    openInstallModal: openInstallModal,
    closeInstallModal: closeInstallModal,
    triggerNativeInstall: triggerNativeInstall,
    checkForUpdates: checkForUpdates,
    applyUpdate: applyUpdate,
    hasUpdate: function () { return updateAvailable; }
  };
})(window.HB);
