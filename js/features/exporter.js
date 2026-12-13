/* ===== exporter.js ===== */
(function (HB) {
  'use strict';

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

  function toast(message, type) {
    if (HB.ui && typeof HB.ui.toast === 'function') {
      HB.ui.toast(message, type || 'info');
    }
  }

  function pad2(n) {
    return String(n).padStart(2, '0');
  }

  function getDateStamp() {
    const d = new Date();
    return (
      d.getFullYear() +
      String(d.getMonth() + 1).padStart(2, '0') +
      String(d.getDate()).padStart(2, '0')
    );
  }

  function showExportOverlay(text, percent) {
    const overlay = $('export-overlay');
    const textEl = $('export-progress-text');
    const barEl = $('export-progress-bar');
    if (overlay) overlay.classList.remove('hidden');
    if (textEl && text !== undefined) textEl.textContent = text;
    if (barEl && percent !== undefined) {
      barEl.style.width = Math.max(0, Math.min(100, percent)) + '%';
    }
  }

  function hideExportOverlay() {
    const overlay = $('export-overlay');
    const barEl = $('export-progress-bar');
    if (overlay) overlay.classList.add('hidden');
    if (barEl) barEl.style.width = '0%';
  }

  function triggerDownload(url, filename) {
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  }

  const exporterMod = {
    async exportCurrentPng() {
      const slides = HB.state.slides || [];
      const activeSlide = slides[HB.state.activeSlideIndex];
      const lang = HB.state.lang === 'en' ? 'en' : 'ar';

      if (!activeSlide) {
        toast(t('toast_no_slides_export', lang === 'ar' ? 'لا توجد شريحة للتصدير' : 'No active slide to export'), 'warning');
        return;
      }

      if (!HB.canvas || typeof HB.canvas.renderSlideToDataURL !== 'function') {
        toast(t('toast_export_error', lang === 'ar' ? 'تعذر التصدير' : 'Export unavailable'), 'error');
        return;
      }

      if (HB.timeline && typeof HB.timeline.stopReplayAndRestore === 'function') {
        HB.timeline.stopReplayAndRestore();
      }
      if (HB.canvas && typeof HB.canvas.persistActiveSlide === 'function') {
        HB.canvas.persistActiveSlide();
      }

      try {
        showExportOverlay(t('export_rendering_png', lang === 'ar' ? 'جاري تصدير الصورة عالية الدقة...' : 'Rendering High-DPI PNG...'), 45);
        const dataUrl = await HB.canvas.renderSlideToDataURL(activeSlide, 2);
        showExportOverlay(t('export_complete', lang === 'ar' ? 'اكتمل التصدير!' : 'Export complete!'), 100);
        const filename = `hoodboard-slide-${pad2(HB.state.activeSlideIndex + 1)}.png`;
        triggerDownload(dataUrl, filename);
        toast(t('toast_png_exported', lang === 'ar' ? 'تم تصدير الشريحة بصيغة PNG' : 'Slide exported as PNG'), 'success');
      } catch (err) {
        console.error('[HB.exporter] PNG export failed:', err);
        toast(t('toast_export_error', lang === 'ar' ? 'حدث خطأ أثناء تصدير PNG' : 'Failed to export PNG'), 'error');
      } finally {
        setTimeout(hideExportOverlay, 250);
      }
    },

    async exportFullPdf() {
      const slides = HB.state.slides || [];
      const lang = HB.state.lang === 'en' ? 'en' : 'ar';

      if (slides.length === 0) {
        toast(t('toast_no_slides_export', lang === 'ar' ? 'لا توجد شرائح للتصدير' : 'No slides to export'), 'warning');
        return;
      }

      if (!window.jspdf || !window.jspdf.jsPDF) {
        toast(t('toast_jspdf_missing', lang === 'ar' ? 'مكتبة PDF غير متوفرة' : 'jsPDF library is unavailable'), 'error');
        return;
      }

      if (!HB.canvas || typeof HB.canvas.renderSlideToDataURL !== 'function') {
        toast(t('toast_export_error', lang === 'ar' ? 'تعذر التصدير' : 'Export unavailable'), 'error');
        return;
      }

      if (HB.timeline && typeof HB.timeline.stopReplayAndRestore === 'function') {
        HB.timeline.stopReplayAndRestore();
      }
      if (HB.canvas && typeof HB.canvas.persistActiveSlide === 'function') {
        HB.canvas.persistActiveSlide();
      }

      try {
        const { jsPDF } = window.jspdf;
        let pdf = null;
        const total = slides.length;

        for (let i = 0; i < total; i++) {
          const slide = slides[i];
          const pct = Math.round(((i + 1) / total) * 100);
          showExportOverlay(
            t('export_pdf_progress', lang === 'ar' ? `جاري تجهيز الشريحة ${i + 1} / ${total}` : `Rendering slide ${i + 1} / ${total}`, {
              current: i + 1,
              total
            }),
            pct
          );
          await new Promise((r) => setTimeout(r, 16));

          const w = Math.max(100, slide.width || 1280);
          const h = Math.max(100, slide.height || 720);
          const orientation = w >= h ? 'l' : 'p';
          const pageW = w * 0.75;
          const pageH = h * 0.75;

          const dataUrl = await HB.canvas.renderSlideToDataURL(slide, 1.5);

          if (!pdf) {
            pdf = new jsPDF({
              orientation,
              unit: 'pt',
              format: [pageW, pageH],
              compress: true
            });
          } else {
            pdf.addPage([pageW, pageH], orientation);
          }

          pdf.addImage(dataUrl, 'PNG', 0, 0, pageW, pageH, undefined, 'FAST');
        }

        if (pdf) {
          pdf.save(`hoodboard-presentation-${getDateStamp()}.pdf`);
          toast(t('toast_pdf_exported', lang === 'ar' ? 'تم تصدير العرض الكامل PDF' : 'Full presentation PDF exported'), 'success');
        }
      } catch (err) {
        console.error('[HB.exporter] PDF export failed:', err);
        toast(t('toast_export_error', lang === 'ar' ? 'حدث خطأ أثناء تصدير PDF' : 'Failed to export PDF'), 'error');
      } finally {
        setTimeout(hideExportOverlay, 250);
      }
    }
  };

  HB.exporter = exporterMod;
})(window.HB);
