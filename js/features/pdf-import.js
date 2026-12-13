/* ===== pdf-import.js ===== */
(function (HB) {
  'use strict';

  const PDFJS_WORKER_SRC =
    'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
  const MAX_PNG_DATAURL_BYTES = 2.5 * 1024 * 1024;
  const JPEG_FALLBACK_QUALITY = 0.93;
  const TARGET_LONG_EDGE_PX = 1920;
  const MIN_RENDER_SCALE = 1.25;
  const MAX_RENDER_SCALE = 2.2;

  function ensureWorkerSrc(pdfjsLib) {
    if (
      pdfjsLib &&
      pdfjsLib.GlobalWorkerOptions &&
      !pdfjsLib.GlobalWorkerOptions.workerSrc
    ) {
      pdfjsLib.GlobalWorkerOptions.workerSrc = PDFJS_WORKER_SRC;
    }
  }

  function isPdfFile(file) {
    return Boolean(
      file &&
        (file.type === 'application/pdf' || /\.pdf$/i.test(file.name || ''))
    );
  }

  async function readFileAsArrayBuffer(file) {
    if (typeof file.arrayBuffer === 'function') {
      return await file.arrayBuffer();
    }
    return await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = () =>
        reject(reader.error || new Error('Failed to read PDF file.'));
      reader.readAsArrayBuffer(file);
    });
  }

  async function openPdfDocument(pdfjsLib, arrayBuffer) {
    ensureWorkerSrc(pdfjsLib);

    let loadingTask = null;
    try {
      // Pass a cloned buffer on the worker attempt so worker transfer cannot
      // detach the original ArrayBuffer if we need to fall back cleanly.
      const workerData = new Uint8Array(arrayBuffer.slice(0));
      loadingTask = pdfjsLib.getDocument({ data: workerData });
      return await loadingTask.promise;
    } catch (workerErr) {
      if (loadingTask && typeof loadingTask.destroy === 'function') {
        try {
          await loadingTask.destroy();
        } catch (_) {
          // Ignore cleanup errors from a failed worker initialization.
        }
      }

      if (workerErr && workerErr.name === 'PasswordException') {
        throw workerErr;
      }

      const fallbackData = new Uint8Array(arrayBuffer);
      const fallbackTask = pdfjsLib.getDocument({
        data: fallbackData,
        disableWorker: true
      });
      return await fallbackTask.promise;
    }
  }

  function yieldFrame() {
    return new Promise((resolve) => setTimeout(resolve, 0));
  }

  function encodeCanvasToDataUrl(canvas) {
    const pngDataUrl = canvas.toDataURL('image/png');
    if (pngDataUrl.length > MAX_PNG_DATAURL_BYTES) {
      return canvas.toDataURL('image/jpeg', JPEG_FALLBACK_QUALITY);
    }
    return pngDataUrl;
  }

  async function renderPdfToSlides(file, onProgress) {
    const pdfjsLib = window.pdfjsLib;
    if (!pdfjsLib || typeof pdfjsLib.getDocument !== 'function') {
      throw new Error(
        'PDF.js library is not available. Please check your connection and try again.'
      );
    }

    if (!file) {
      throw new Error('No PDF file provided.');
    }

    const arrayBuffer = await readFileAsArrayBuffer(file);
    const pdf = await openPdfDocument(pdfjsLib, arrayBuffer);
    const baseName =
      (file.name || '').replace(/\.pdf$/i, '').trim() || 'PDF';
    const slides = [];

    try {
      const totalPages = pdf.numPages || 0;

      for (let pageNum = 1; pageNum <= totalPages; pageNum++) {
        if (typeof onProgress === 'function') {
          onProgress(pageNum, totalPages);
        }

        const page = await pdf.getPage(pageNum);
        const canvas = document.createElement('canvas');

        try {
          const baseVp = page.getViewport({ scale: 1 });
          const rawScale =
            TARGET_LONG_EDGE_PX /
            Math.max(baseVp.width, baseVp.height, 1);
          const scale = Math.max(
            Math.min(MAX_RENDER_SCALE, rawScale),
            MIN_RENDER_SCALE
          );
          const viewport = page.getViewport({ scale });

          const width = Math.max(1, Math.round(viewport.width));
          const height = Math.max(1, Math.round(viewport.height));
          canvas.width = width;
          canvas.height = height;

          const canvasContext = canvas.getContext('2d');
          if (!canvasContext) {
            throw new Error(
              'Unable to create 2D canvas context for PDF page rendering.'
            );
          }

          canvasContext.fillStyle = '#FFFFFF';
          canvasContext.fillRect(0, 0, width, height);

          await page.render({ canvasContext, viewport }).promise;

          const imageDataUrl = encodeCanvasToDataUrl(canvas);
          slides.push({
            id:
              'slide_' +
              Date.now() +
              '_' +
              pageNum +
              '_' +
              Math.random().toString(36).slice(2, 7),
            name: baseName + ' · ' + String(pageNum).padStart(2, '0'),
            imageDataUrl,
            width,
            height,
            fabricJson: null,
            steps: [],
            pinCounter: 0
          });
        } finally {
          canvas.width = 0;
          canvas.height = 0;
          if (typeof page.cleanup === 'function') {
            page.cleanup();
          }
        }

        await yieldFrame();
      }
    } finally {
      if (pdf && typeof pdf.destroy === 'function') {
        try {
          await pdf.destroy();
        } catch (_) {
          // Ignore document teardown errors.
        }
      }
    }

    return slides;
  }

  if (HB) {
    HB.pdfImport = {
      isPdfFile,
      renderPdfToSlides
    };
  }
})(window.HB);
