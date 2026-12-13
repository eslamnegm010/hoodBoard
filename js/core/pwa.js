(function (HB) {
  'use strict';

  let deferredPrompt = null;
  let initialized = false;

  function $(id) {
    return document.getElementById(id);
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
        if (HB.ui && HB.ui.toast && HB.i18n) {
          HB.ui.toast(HB.i18n.t('install.installedToast'), 'success');
        }
      }
    } catch (err) {
      console.warn('[HB.pwa] Install prompt failed:', err);
      openInstallModal();
    }
  }

  function registerServiceWorker() {
    if (!('serviceWorker' in navigator)) return;
    const proto = window.location && window.location.protocol;
    if (proto !== 'http:' && proto !== 'https:') return;
    navigator.serviceWorker.register('./sw.js').catch((err) => {
      console.warn('[HB.pwa] Service worker registration skipped:', err);
    });
  }

  function init() {
    if (initialized) return;
    initialized = true;

    registerServiceWorker();
    updateInstallButtonVisibility();
    updateThemeColorMeta(HB.state.theme);

    window.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault();
      deferredPrompt = e;
      updateInstallButtonVisibility();
    });

    window.addEventListener('appinstalled', () => {
      deferredPrompt = null;
      closeInstallModal();
      updateInstallButtonVisibility();
      if (HB.ui && HB.ui.toast && HB.i18n) {
        HB.ui.toast(HB.i18n.t('install.installedToast'), 'success');
      }
    });

    HB.bus.on('theme:changed', () => {
      updateThemeColorMeta(HB.state.theme);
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

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && modal && !modal.classList.contains('hidden')) {
        closeInstallModal();
      }
    });
  }

  HB.pwa = {
    init: init,
    openInstallModal: openInstallModal,
    closeInstallModal: closeInstallModal,
    triggerNativeInstall: triggerNativeInstall
  };
})(window.HB);
