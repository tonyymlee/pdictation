    // =========================================================================
    // 自訂相簿瀏覽（格線 + 編號選取，類似系統相簿 UI）
    // =========================================================================
    function openGalleryModal() {
      galleryModal.classList.remove('hidden');
      pushHistoryLayer('gallery');
      renderGalleryGrid();
    }

    function closeGalleryModal() {
      closeModalByLayer('gallery', false);
    }

    // 必須在同一個使用者手勢內同步呼叫 click()，不可 setTimeout，否則手機無法開啟相簿
    // 每次動態建立「無 capture」的 input，避免系統選單出現相機／偏向拍照
    // accept 含 PDF，讓「檔案」選單會列出 PDF
    function pickGalleryPhotos() {
      try {
        // image/* + PDF → Samsung 等系統常見選單：相機 / 我的檔案 / 檔案（且檔案內可見 PDF）
        if (galleryFileInput) {
          galleryFileInput.removeAttribute('capture');
          try { galleryFileInput.capture = undefined; } catch (_) {}
          galleryFileInput.setAttribute('accept', 'image/*,application/pdf,.pdf');
          galleryFileInput.multiple = true;
        }

        const input = document.createElement('input');
        input.type = 'file';
        input.multiple = true;
        input.accept = 'image/*,application/pdf,.pdf';
        input.removeAttribute('capture');
        input.style.cssText = 'position:fixed;top:0;left:0;width:1px;height:1px;opacity:0;pointer-events:none;z-index:-1;';
        input.setAttribute('aria-hidden', 'true');
        input.tabIndex = -1;

        const cleanup = () => {
          try { input.remove(); } catch (_) {}
        };

        input.addEventListener('change', async () => {
          try {
            if (input.files && input.files.length > 0) {
              if (galleryModal.classList.contains('hidden')) {
                openGalleryModal();
              }
              await addFilesToGallery(input.files);
            }
          } finally {
            cleanup();
          }
        });

        // 取消選擇時也清掉節點（部分瀏覽器不會觸發 change）
        input.addEventListener('cancel', cleanup);
        setTimeout(cleanup, 120000);

        document.body.appendChild(input);
        input.click();
      } catch (err) {
        console.error('無法開啟相簿選擇:', err);
        // 後備：用頁面上的 galleryFileInput
        try {
          if (galleryFileInput) {
            galleryFileInput.removeAttribute('capture');
            galleryFileInput.value = '';
            galleryFileInput.click();
          }
        } catch (err2) {
          showStatus('無法開啟相簿，請再試一次。', 'error');
        }
      }
    }

    function renderGalleryGrid() {
      const hasItems = galleryItems.length > 0;
      galleryEmpty.classList.toggle('hidden', hasItems);
      galleryFooter.classList.toggle('hidden', !hasItems);
      galleryGrid.innerHTML = '';

      galleryItems.forEach((item) => {
        const selIdx = gallerySelectedIds.indexOf(item.id);
        const isSelected = selIdx !== -1;
        const cell = document.createElement('button');
        cell.type = 'button';
        cell.dataset.galleryId = item.id;
        cell.className = 'relative aspect-square overflow-hidden bg-slate-200 dark:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-inset focus:ring-indigo-500';
        cell.innerHTML = `
          <img src="${item.dataUrl}" alt="" class="w-full h-full object-cover select-none pointer-events-none" draggable="false" />
          <span class="absolute top-1.5 left-1.5 w-6 h-6 rounded-full flex items-center justify-center text-[11px] font-bold shadow-sm ${
            isSelected
              ? 'bg-indigo-600 text-white'
              : 'bg-black/25 border-2 border-white/90 text-transparent'
          }">${isSelected ? (selIdx + 1) : ''}</span>
        `;
        cell.addEventListener('click', () => toggleGallerySelect(item.id));
        galleryGrid.appendChild(cell);
      });

      const n = gallerySelectedIds.length;
      gallerySelectedCount.textContent = String(n);
      galleryConfirmBtn.disabled = n === 0;
    }

    function toggleGallerySelect(id) {
      const idx = gallerySelectedIds.indexOf(id);
      if (idx === -1) {
        gallerySelectedIds.push(id);
      } else {
        gallerySelectedIds.splice(idx, 1);
      }
      renderGalleryGrid();
    }

    async function addFilesToGallery(fileList) {
      const raw = Array.from(fileList || []);
      if (raw.length === 0) return;

      // 寬鬆過濾：有 image MIME、副檔名是圖片、或 type 空白（部分手機相簿）
      const files = raw.filter((f) => {
        const t = (f.type || '').toLowerCase();
        const n = (f.name || '').toLowerCase();
        if (t.startsWith('image/') || t === 'application/pdf') return true;
        if (!t && f.size > 0) return true;
        return /\.(jpe?g|png|webp|gif|bmp|heic|heif|tif|tiff|pdf)$/i.test(n);
      });

      if (files.length === 0) {
        showStatus('請選擇圖片或 PDF 檔案。', 'error');
        return;
      }

      showStatus(`正在載入 ${files.length} 張照片到相簿...`, 'info');

      let ok = 0;
      for (const file of files) {
        try {
          if ((file.type || '').toLowerCase() === 'application/pdf' || /\.pdf$/i.test(file.name || '')) {
            const pages = await expandPdfToPageImages(file);
            for (const page of pages) {
              const id = 'gal_' + Date.now() + '_' + Math.random().toString(36).substring(2, 8);
              galleryItems.push({ id: id, name: page.name, dataUrl: page.dataUrl, rawPdfPageDataUrl: page.rawPdfPageDataUrl || page.dataUrl, isPdfPage: true });
              ok++;
            }
            continue;
          }
          const dataUrl = await readFileAsDataURL(file);
          if (!dataUrl || typeof dataUrl !== 'string') continue;
          const id = 'gal_' + Date.now() + '_' + Math.random().toString(36).substring(2, 8);
          galleryItems.push({
            id,
            name: file.name || `照片_${galleryItems.length + 1}.jpg`,
            dataUrl
          });
          gallerySelectedIds.push(id);
          ok++;
        } catch (err) {
          console.error('載入相簿圖片失敗:', err);
        }
      }

      renderGalleryGrid();

      if (ok > 0) {
        showStatus(`已載入 ${ok} 張，請勾選後按「確認加入」。`, 'success');
      } else {
        showStatus('無法讀取所選圖片，請再試一次。', 'error');
      }
    }

    async function confirmGallerySelection() {
      if (gallerySelectedIds.length === 0) return;

      const selected = gallerySelectedIds
        .map((id) => galleryItems.find((g) => g.id === id))
        .filter(Boolean);

      // 轉成 File-like 流程：直接走既有 handleFiles 邏輯需要 File，這裡改為自行加入
      const wasEmpty = images.length === 0;
      showStatus(
        autoCropEnabled
          ? `正在載入並自動矩形裁切 ${selected.length} 張圖片...`
          : `正在載入 ${selected.length} 張圖片...`,
        'info'
      );

      let croppedCount = 0;
      for (const item of selected) {
        try {
          const originalDataUrl = item.dataUrl;
          const imgEl = await loadImageElement(originalDataUrl);

          let cropRect = null;
          let cropQuad = null;
          let isCropped = false;
          if (autoCropEnabled && !item.isPdfPage) {
            if (perspectiveCorrectEnabled && typeof detectDocumentQuad === 'function') {
              const q = detectDocumentQuad(imgEl);
              if (q && !isRectQuad(q)) {
                cropQuad = q;
                cropRect = quadToBoundingRect(q);
                isCropped = true;
                croppedCount++;
              }
            }
            if (!isCropped) {
              const detected = detectDocumentRect(imgEl);
              if (detected) {
                cropRect = detected;
                isCropped = true;
                croppedCount++;
              }
            }
          }

          const processed = processImageWithRectAndFilter(
            imgEl,
            cropRect,
            globalScanFilter,
            globalBrightness,
            globalSharpness,
            getTextBrightnessOffset(),
            null,
            cropQuad
          );

          images.push({
            id: 'img_' + Date.now() + '_' + Math.random().toString(36).substring(2, 8),
            name: item.name,
            originalDataUrl,
            rawPdfPageDataUrl: item.rawPdfPageDataUrl || (item.isPdfPage ? originalDataUrl : null),
            isPdfPage: Boolean(item.isPdfPage),
            dataUrl: processed ? processed.dataUrl : originalDataUrl,
            rotation: 0,
            width: processed ? processed.width : imgEl.naturalWidth,
            height: processed ? processed.height : imgEl.naturalHeight,
            cropRect,
            cropQuad,
            isCropped,
            scanFilter: globalScanFilter,
            scanFilterCustom: false,
            brightnessOffset: 0
          });
          const lastGalImg = images[images.length - 1];
          if (lastGalImg && typeof handwritingReplaceEnabled !== 'undefined' && handwritingReplaceEnabled && typeof replaceHandwritingWithComputerText === 'function') {
            try {
              const hwRes = await replaceHandwritingWithComputerText(lastGalImg.dataUrl, (msg) => showStatus(msg, 'info'));
              if (hwRes && hwRes.dataUrl && hwRes.replacedCount > 0) {
                lastGalImg.dataUrl = hwRes.dataUrl;
                lastGalImg.originalDataUrl = hwRes.dataUrl;
                lastGalImg.cropRect = null;
                lastGalImg.cropQuad = null;
                const hwImg = await loadImageElement(hwRes.dataUrl);
                lastGalImg.width = hwImg.naturalWidth || lastGalImg.width;
                lastGalImg.height = hwImg.naturalHeight || lastGalImg.height;
              }
            } catch (hwErr) {
              console.warn('相簿手寫字跡覆寫略過:', hwErr);
            }
          }
        } catch (err) {
          console.error('加入圖片失敗:', err);
        }
      }

      // 清空相簿暫存並關閉
      galleryItems = [];
      gallerySelectedIds = [];
      closeGalleryModal();
      invalidatePdfCache();
      renderGrid();

      if (wasEmpty && images.length > 0) {
        detectFirstLineLanguage(images[0].dataUrl);
      }

      if (autoCropEnabled && croppedCount > 0) {
        showStatus(`已加入 ${selected.length} 張圖片（自動矩形裁切 ${croppedCount} 張）。`, 'success');
      } else {
        showStatus(`已加入 ${selected.length} 張圖片。`, 'success');
      }
    }

    galleryBackBtn.addEventListener('click', closeGalleryModal);
    galleryAddMoreBtn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      pickGalleryPhotos();
    });
    galleryEmptyPickBtn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      pickGalleryPhotos();
    });
    galleryConfirmBtn.addEventListener('click', (e) => {
      e.preventDefault();
      confirmGallerySelection();
    });

    galleryFileInput.addEventListener('change', async (e) => {
      const files = e.target.files;
      if (!files || files.length === 0) return;
      // 確保相簿畫面已開啟
      if (galleryModal.classList.contains('hidden')) {
        openGalleryModal();
      }
      await addFilesToGallery(files);
      try { galleryFileInput.value = ''; } catch (_) {}
    });

    // =========================================================================
    // 檔案上傳與拍照事件
    // =========================================================================
    const pdfOnlyInput = document.getElementById('pdfOnlyInput');

    async function openPdfOnlyPicker() {
      // 優先使用 File System Access API（若瀏覽器支援），可強制系統資料夾只顯示 .pdf 檔案
      if (typeof window.showOpenFilePicker === 'function') {
        try {
          const handles = await window.showOpenFilePicker({
            multiple: true,
            excludeAcceptAllOption: true,
            types: [
              {
                description: 'PDF 文件 (*.pdf)',
                accept: { 'application/pdf': ['.pdf'] }
              }
            ]
          });
          if (handles && handles.length > 0) {
            const files = await Promise.all(handles.map((h) => h.getFile()));
            await handleDirectPdfFiles(files);
          }
          return;
        } catch (err) {
          if (err && err.name === 'AbortError') return;
        }
      }
      if (pdfOnlyInput) {
        try { pdfOnlyInput.removeAttribute('capture'); } catch (_) {}
        pdfOnlyInput.setAttribute('accept', 'application/pdf');
        pdfOnlyInput.value = '';
        pdfOnlyInput.click();
      }
    }

    browseBtn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (directPdfMergeMode) {
        openPdfOnlyPicker();
        return;
      }
      // accept 含 PDF，讓系統「檔案」選單會列出 PDF
      try { fileInput.removeAttribute('capture'); } catch (_) {}
      fileInput.setAttribute('accept', 'image/*,application/pdf,.pdf');
      fileInput.value = '';
      fileInput.click();
    });
    cameraBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      openLiveCameraModal();
    });
    addMoreBtn.addEventListener('click', (e) => {
      e.preventDefault();
      if (directPdfMergeMode) {
        openPdfOnlyPicker();
        return;
      }
      try { fileInput.removeAttribute('capture'); } catch (_) {}
      fileInput.setAttribute('accept', 'image/*,application/pdf,.pdf');
      fileInput.value = '';
      fileInput.click();
    });

    dropZone.addEventListener('click', (e) => {
      if (!e.target.closest('button') && !e.target.closest('.no-drop-click')) {
        if (directPdfMergeMode) {
          openPdfOnlyPicker();
          return;
        }
        try { fileInput.removeAttribute('capture'); } catch (_) {}
        fileInput.setAttribute('accept', 'image/*,application/pdf,.pdf');
        fileInput.value = '';
        fileInput.click();
      }
    });

    if (pdfOnlyInput) {
      pdfOnlyInput.addEventListener('change', (e) => {
        handleDirectPdfFiles(e.target.files);
        try { pdfOnlyInput.value = ''; } catch (_) {}
      });
    }

    // 保留舊 fileInput 供相容（若有外部觸發）
    fileInput.addEventListener('change', (e) => {
      if (directPdfMergeMode) {
        handleDirectPdfFiles(e.target.files);
      } else {
        handleFiles(e.target.files);
      }
      try { fileInput.value = ''; } catch (_) {}
    });

    cameraInput.addEventListener('change', (e) => {
      handleFiles(e.target.files);
      try { cameraInput.value = ''; } catch (_) {}
    });

    dropZone.addEventListener('dragover', (e) => {
      e.preventDefault();
      dropZone.classList.add('drag-over');
    });

    dropZone.addEventListener('dragleave', () => {
      dropZone.classList.remove('drag-over');
    });

    dropZone.addEventListener('drop', (e) => {
      e.preventDefault();
      dropZone.classList.remove('drag-over');
      if (directPdfMergeMode) {
        handleDirectPdfFiles(e.dataTransfer.files);
      } else {
        handleFiles(e.dataTransfer.files);
      }
    });

    // 尺寸按鈕已移除

    clearAllBtn.addEventListener('click', () => {
      images = [];
      directPdfFiles = [];
      filenameManuallyEdited = false;
      const resetSubj = (typeof DEFAULT_APP_CONFIG !== 'undefined' && DEFAULT_APP_CONFIG.defaultSubject) || 'C';
      const resetItem = (typeof DEFAULT_APP_CONFIG !== 'undefined' && DEFAULT_APP_CONFIG.defaultItem) || '中默';
      const resetNum = (typeof DEFAULT_APP_CONFIG !== 'undefined' && DEFAULT_APP_CONFIG.defaultNum) || '1';
      const resetTag = (typeof DEFAULT_APP_CONFIG !== 'undefined' && DEFAULT_APP_CONFIG.defaultEndTag) || '';
      pdfFilenameInput.value = `${defaultFilePrefix}${resetItem}${resetNum}${resetTag ? '_' + resetTag : ''}`;
      showFilenameShortcuts(resetSubj);
      if (typeof highlightActiveMainShortcut === 'function') highlightActiveMainShortcut(resetSubj, resetItem);
      if (typeof syncEndTagButtons === 'function') syncEndTagButtons();
      invalidatePdfCache();
      renderGrid();
      showStatus(directPdfMergeMode ? '已清除所有 PDF 檔案。' : '已清除所有圖片。', 'info');
    });

    // =========================================================================
    // 圖片載入、自動矩形裁切與預覽格線
    // =========================================================================
    function invalidatePdfCache() {
      lastGeneratedBlob = null;
      // share removed
    }

    function readFileAsDataURL(file) {
      return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = reject;
        reader.readAsDataURL(file);
      });
    }

    function isPdfFile(file) {
      const t = (file.type || '').toLowerCase();
      const n = (file.name || '').toLowerCase();
      return t === 'application/pdf' || n.endsWith('.pdf');
    }

    function isImageFile(file) {
      const t = (file.type || '').toLowerCase();
      const n = (file.name || '').toLowerCase();
      if (t.startsWith('image/')) return true;
      return /\.(jpe?g|png|webp|gif|bmp|heic|heif|tif|tiff)$/i.test(n);
    }

    async function expandPdfToPageImages(file) {
      if (typeof pdfjsLib === 'undefined') {
        throw new Error('PDF.js 未載入');
      }
      try {
        pdfjsLib.GlobalWorkerOptions.workerSrc =
          'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
      } catch (_) {}

      const data = await file.arrayBuffer();
      const pdf = await pdfjsLib.getDocument({ data }).promise;
      const base = (file.name || 'document').replace(/\.pdf$/i, '');
      const pages = [];
      const maxPages = pdf.numPages;

      for (let i = 1; i <= maxPages; i++) {
        showStatus('正在讀取 PDF 第 ' + i + ' / ' + maxPages + ' 頁…', 'info');
        const page = await pdf.getPage(i);
        const unscaled = page.getViewport({ scale: 1 });
        const scale = Math.min(2.5, 2000 / Math.max(unscaled.width, unscaled.height));
        const viewport = page.getViewport({ scale });
        const canvas = document.createElement('canvas');
        canvas.width = Math.floor(viewport.width);
        canvas.height = Math.floor(viewport.height);
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        await page.render({ canvasContext: ctx, viewport }).promise;
        const rawDataUrl = canvas.toDataURL('image/jpeg', 0.92);
        let finalPageUrl = rawDataUrl;
        if (typeof watermarkMode !== 'undefined' && watermarkMode === 'remove' && typeof removeWatermarkFromPdfPageImage === 'function') {
          try {
            showStatus('正在移除 PDF 第 ' + i + ' / ' + maxPages + ' 頁水印…', 'info');
            const cleaned = await removeWatermarkFromPdfPageImage(rawDataUrl);
            if (cleaned && cleaned.dataUrl) finalPageUrl = cleaned.dataUrl;
          } catch (wmErr) {
            console.warn('移除 PDF 水印失敗:', wmErr);
          }
        }
        pages.push({
          name: base + '_p' + i + '.jpg',
          dataUrl: finalPageUrl,
          rawPdfPageDataUrl: rawDataUrl,
          isPdfPage: true,
          width: canvas.width,
          height: canvas.height
        });
        canvas.width = 0;
        canvas.height = 0;
      }
      return pages;
    }

    async function pushProcessedImageFromDataUrl(originalDataUrl, name, skipAutoCrop = false) {
      const imgEl = await loadImageElement(originalDataUrl);
      let cropRect = null;
      let cropQuad = null;
      let isCropped = false;
      if (autoCropEnabled && !skipAutoCrop) {
        if (perspectiveCorrectEnabled && typeof detectDocumentQuad === 'function') {
          const q = detectDocumentQuad(imgEl);
          if (q && !isRectQuad(q)) {
            cropQuad = q;
            cropRect = quadToBoundingRect(q);
            isCropped = true;
          }
        }
        if (!isCropped) {
          const detected = detectDocumentRect(imgEl);
          if (detected) {
            cropRect = detected;
            isCropped = true;
          }
        }
      }
      const processed = processImageWithRectAndFilter(
        imgEl,
        cropRect,
        globalScanFilter,
        globalBrightness,
        globalSharpness,
        getTextBrightnessOffset(),
        null,
        cropQuad
      );
      images.push({
        id: 'img_' + Date.now() + '_' + Math.random().toString(36).substring(2, 8),
        name: name || ('掃描_' + (images.length + 1) + '.jpg'),
        originalDataUrl,
        dataUrl: processed ? processed.dataUrl : originalDataUrl,
        rotation: 0,
        width: processed ? processed.width : imgEl.naturalWidth,
        height: processed ? processed.height : imgEl.naturalHeight,
        cropRect,
        cropQuad,
        isCropped,
        scanFilter: globalScanFilter,
        scanFilterCustom: false,
        brightnessOffset: 0
      });
      const lastImg = images[images.length - 1];
      if (lastImg && typeof handwritingReplaceEnabled !== 'undefined' && handwritingReplaceEnabled && typeof replaceHandwritingWithComputerText === 'function') {
        try {
          const hwRes = await replaceHandwritingWithComputerText(lastImg.dataUrl, (msg) => showStatus(msg, 'info'));
          if (hwRes && hwRes.dataUrl && hwRes.replacedCount > 0) {
            lastImg.dataUrl = hwRes.dataUrl;
            lastImg.originalDataUrl = hwRes.dataUrl;
            lastImg.cropRect = null;
            lastImg.cropQuad = null;
            const hwImg = await loadImageElement(hwRes.dataUrl);
            lastImg.width = hwImg.naturalWidth || lastImg.width;
            lastImg.height = hwImg.naturalHeight || lastImg.height;
          }
        } catch (hwErr) {
          console.warn('手寫字跡覆寫略過:', hwErr);
        }
      }
      return isCropped;
    }

    async function handleFiles(fileList) {
      const raw = Array.from(fileList || []);
      const files = raw.filter((f) => isImageFile(f) || isPdfFile(f));
      if (files.length === 0) {
        showStatus('請選擇圖片（JPG、PNG…）或 PDF 檔案。', 'error');
        return;
      }

      const wasEmpty = images.length === 0;
      showStatus('正在載入檔案…', 'info');

      let added = 0;
      let croppedCount = 0;
      let pdfPages = 0;

      for (const file of files) {
        try {
          if (isPdfFile(file)) {
            const pages = await expandPdfToPageImages(file);
            for (const page of pages) {
              await pushProcessedImageFromDataUrl(page.dataUrl, page.name, true);
              const addedPage = images[images.length - 1];
              if (addedPage) {
                addedPage.isPdfPage = true;
                addedPage.rawPdfPageDataUrl = page.rawPdfPageDataUrl || page.dataUrl;
              }
              added++;
              pdfPages++;
            }
          } else {
            const originalDataUrl = await readFileAsDataURL(file);
            const cropped = await pushProcessedImageFromDataUrl(
              originalDataUrl,
              file.name || ('掃描_' + (images.length + 1) + '.jpg')
            );
            if (cropped) croppedCount++;
            added++;
          }
        } catch (err) {
          console.error('載入失敗:', err);
          showStatus('無法載入「' + (file.name || '檔案') + '」', 'error');
        }
      }

      invalidatePdfCache();
      renderGrid();

      if (wasEmpty && images.length > 0) {
        detectFirstLineLanguage(images[0].dataUrl);
      }

      if (added === 0) {
        showStatus('沒有成功加入任何頁面。', 'error');
      } else if (pdfPages > 0) {
        showStatus('已加入 ' + added + ' 頁（含 PDF ' + pdfPages + ' 頁）。', 'success');
      } else if (autoCropEnabled && croppedCount > 0) {
        showStatus('已加入 ' + added + ' 張圖片（自動裁切 ' + croppedCount + ' 張）。', 'success');
      } else {
        showStatus('已加入 ' + added + ' 張圖片。', 'success');
      }
    }


    function formatFileSizeShort(bytes) {
      if (!bytes || bytes <= 0) return '0 KB';
      if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
      return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
    }

    async function buildPdfFirstPageThumb(arrayBuffer) {
      if (typeof pdfjsLib === 'undefined') return null;
      try {
        pdfjsLib.GlobalWorkerOptions.workerSrc =
          'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
        const copyBuf = arrayBuffer.slice(0);
        const pdf = await pdfjsLib.getDocument({ data: copyBuf }).promise;
        const pageCount = pdf.numPages || 1;
        const page = await pdf.getPage(1);
        const unscaled = page.getViewport({ scale: 1 });
        const scale = Math.min(1.0, 420 / Math.max(unscaled.width, unscaled.height));
        const viewport = page.getViewport({ scale });
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(40, Math.floor(viewport.width));
        canvas.height = Math.max(40, Math.floor(viewport.height));
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        await page.render({ canvasContext: ctx, viewport }).promise;
        const thumbDataUrl = canvas.toDataURL('image/jpeg', 0.72);
        canvas.width = 0;
        canvas.height = 0;
        return { pageCount, thumbDataUrl };
      } catch (err) {
        console.warn('產生 PDF 封面縮圖失敗:', err);
        return { pageCount: 0, thumbDataUrl: null };
      }
    }

    async function handleDirectPdfFiles(fileList) {
      const raw = Array.from(fileList || []);
      const pdfs = raw.filter((f) => isPdfFile(f));
      if (pdfs.length === 0) {
        showStatus('請選擇 PDF 檔案（.pdf）。', 'error');
        return;
      }

      showStatus(`正在載入 ${pdfs.length} 個 PDF 檔案…`, 'info');
      let added = 0;
      for (const file of pdfs) {
        try {
          const arrayBuffer = await file.arrayBuffer();
          const info = await buildPdfFirstPageThumb(arrayBuffer);
          const pCount = (info && info.pageCount) || 0;
          const rawThumb = (info && info.thumbDataUrl) || null;
          let displayThumb = rawThumb;
          if (rawThumb && typeof watermarkMode !== 'undefined' && watermarkMode === 'remove' && typeof removeWatermarkFromPdfPageImage === 'function') {
            try {
              const cleanedThumb = await removeWatermarkFromPdfPageImage(rawThumb);
              if (cleanedThumb && cleanedThumb.dataUrl) displayThumb = cleanedThumb.dataUrl;
            } catch (_) {}
          }
          directPdfFiles.push({
            id: 'pdf_' + Date.now() + '_' + Math.random().toString(36).substring(2, 8),
            name: file.name || `文件_${directPdfFiles.length + 1}.pdf`,
            size: file.size || arrayBuffer.byteLength || 0,
            pageCount: pCount,
            pageOrder: Array.from({ length: Math.max(0, pCount) }, (_, idx) => idx),
            pageRotations: new Array(Math.max(0, pCount)).fill(0),
            pageOverlays: new Array(Math.max(0, pCount)).fill(null).map(() => []),
            pageThumbs: pCount > 0 && info && info.thumbDataUrl ? [info.thumbDataUrl] : [],
            arrayBuffer,
            rawThumbDataUrl: rawThumb,
            thumbDataUrl: displayThumb
          });
          added++;
        } catch (err) {
          console.error('載入 PDF 失敗:', err);
          showStatus(`無法載入「${file.name || 'PDF'}」`, 'error');
        }
      }

      invalidatePdfCache();
      renderGrid();
      if (added > 0) {
        showStatus(`已加入 ${added} 個 PDF 檔案（直接合併，不轉 JPG）。`, 'success');
      }
    }

    function updatePdfPageCount() {
      if (directPdfMergeMode) {
        const hasPdfs = directPdfFiles.length > 0;
        const totalFiles = directPdfFiles.length;
        const totalPages = directPdfFiles.reduce((sum, f) => sum + (f.pageCount || 0), 0);

        convertBtn.disabled = !hasPdfs || isConverting;
        headerConvertBtn.disabled = !hasPdfs || isConverting;
        if (headerExportJpgBtn) headerExportJpgBtn.disabled = true;
        mobileConvertBtn.disabled = !hasPdfs || isConverting;
        if (mobileExportJpgBtn) mobileExportJpgBtn.disabled = true;

        const headerConvertText = document.getElementById('headerConvertText');
        if (headerConvertText) headerConvertText.textContent = '合併 PDF';
        if (mobileConvertText) mobileConvertText.textContent = '合併 PDF';

        if (hasPdfs) {
          headerCountBadge.textContent = totalFiles;
          headerCountBadge.classList.remove('hidden');
          mobileCountBadge.textContent = totalFiles;
          mobileCountBadge.classList.remove('hidden');
          convertBtnText.textContent = `合併 ${totalFiles} 個 PDF（共 ${totalPages || totalFiles} 頁）`;
        } else {
          headerCountBadge.classList.add('hidden');
          mobileCountBadge.classList.add('hidden');
          convertBtnText.textContent = '合併 PDF';
        }
        return;
      }

      const targetList = (typeof getTargetExportImages === 'function') ? getTargetExportImages() : images;
      const hasImages = images.length > 0 && targetList.length > 0;
      const totalPdfPages = targetList.length;

      convertBtn.disabled = !hasImages || isConverting;
      headerConvertBtn.disabled = !hasImages || isConverting;
      if (headerExportJpgBtn) headerExportJpgBtn.disabled = !hasImages || isConverting;
      mobileConvertBtn.disabled = !hasImages || isConverting;
      if (mobileExportJpgBtn) mobileExportJpgBtn.disabled = !hasImages || isConverting;

      const headerConvertText = document.getElementById('headerConvertText');
      if (headerConvertText) headerConvertText.textContent = '建立 PDF';

      if (hasImages) {
        headerCountBadge.textContent = totalPdfPages;
        headerCountBadge.classList.remove('hidden');
        if (headerJpgCountBadge) {
          headerJpgCountBadge.textContent = totalPdfPages;
          headerJpgCountBadge.classList.remove('hidden');
        }
        mobileCountBadge.textContent = totalPdfPages;
        mobileCountBadge.classList.remove('hidden');
        if (mobileJpgCountBadge) {
          mobileJpgCountBadge.textContent = totalPdfPages;
          mobileJpgCountBadge.classList.remove('hidden');
        }
        convertBtnText.textContent = `合併 ${totalPdfPages} 頁並下載 PDF`;
        mobileConvertText.textContent = '建立 PDF';
        if (mobileExportJpgText) mobileExportJpgText.textContent = '匯出 JPG';
      } else {
        headerCountBadge.classList.add('hidden');
        if (headerJpgCountBadge) headerJpgCountBadge.classList.add('hidden');
        mobileCountBadge.classList.add('hidden');
        if (mobileJpgCountBadge) mobileJpgCountBadge.classList.add('hidden');
        convertBtnText.textContent = '合併並下載 PDF';
        mobileConvertText.textContent = '建立 PDF';
        if (mobileExportJpgText) mobileExportJpgText.textContent = '匯出 JPG';
      }
    }

    function escapeHtml(str) {
      return str.replace(/[&<>"']/g, (m) => ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;'
      }[m]));
    }

    function renderDirectPdfGrid() {
      const hasPdfs = directPdfFiles.length > 0;
      workspaceHeader.classList.toggle('hidden', !hasPdfs);
      clearAllBtn.classList.toggle('hidden', !hasPdfs);
      emptyStateHint.classList.toggle('hidden', hasPdfs);
      const totalPages = directPdfFiles.reduce((sum, f) => sum + (f.pageCount || 0), 0);
      imageCount.textContent = totalPages ? `${directPdfFiles.length} 份 PDF / 共 ${totalPages}` : `${directPdfFiles.length}`;

      imageGrid.innerHTML = '';

      directPdfFiles.forEach((pdfItem, index) => {
        const card = document.createElement('div');
        card.dataset.id = pdfItem.id;
        card.className = 'page-card group bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden shadow-sm hover:border-indigo-300 dark:hover:border-indigo-700 transition-all animate-fade-in flex flex-col';

        const rots = Array.isArray(pdfItem.pageRotations) ? pdfItem.pageRotations : [];
        const ovs = Array.isArray(pdfItem.pageOverlays) ? pdfItem.pageOverlays : [];
        const rotatedCount = rots.filter((r) => ((r || 0) % 360) !== 0).length;
        const pastedPageCount = ovs.filter((arr) => Array.isArray(arr) && arr.length > 0).length;
        const pOrder = Array.isArray(pdfItem.pageOrder) && pdfItem.pageOrder.length > 0 ? pdfItem.pageOrder : [0];
        const firstOrigIdx = pOrder[0] ?? 0;
        const firstRot = (rots[firstOrigIdx] || 0) % 360;

        const previewHtml = pdfItem.thumbDataUrl
          ? `<img src="${pdfItem.thumbDataUrl}" alt="${escapeHtml(pdfItem.name)}" class="max-w-full max-h-full object-contain select-none pointer-events-none rounded shadow-xs transition-transform duration-200" style="transform: rotate(${firstRot}deg);" />`
          : `<div class="flex flex-col items-center justify-center text-rose-500">
               <svg class="w-12 h-12" fill="none" stroke="currentColor" stroke-width="1.8" viewBox="0 0 24 24">
                 <path stroke-linecap="round" stroke-linejoin="round" d="M7 21h10a2 2 0 002-2V9.414a1 1 0 00-.293-.707l-5.414-5.414A1 1 0 0012.586 3H7a2 2 0 00-2 2v14a2 2 0 002 2z" />
               </svg>
               <span class="text-xs font-extrabold mt-1">PDF</span>
             </div>`;

        card.innerHTML = `
          <div data-action="pdf-pages" data-id="${pdfItem.id}" class="relative aspect-[4/3] bg-slate-100 dark:bg-slate-950 flex items-center justify-center overflow-hidden p-2 cursor-pointer" title="點擊檢視並旋轉個別頁面">
            ${previewHtml}
            <div class="absolute top-2 left-2 flex items-center gap-1 flex-wrap">
              <span class="bg-slate-900/80 text-white text-[11px] font-bold px-2 py-0.5 rounded-lg backdrop-blur-xs">
                #${index + 1}
              </span>
              ${pdfItem.pageCount ? `<span class="bg-indigo-600/90 text-white text-[10px] font-semibold px-1.5 py-0.5 rounded-md">${pdfItem.pageCount} 頁</span>` : ''}
              ${rotatedCount > 0 ? `<span class="bg-amber-500/95 text-slate-950 text-[10px] font-bold px-1.5 py-0.5 rounded-md">已旋轉 ${rotatedCount} 頁</span>` : ''}
              ${pastedPageCount > 0 ? `<span class="bg-cyan-400/95 text-slate-950 text-[10px] font-bold px-1.5 py-0.5 rounded-md">已貼圖 ${pastedPageCount} 頁</span>` : ''}
            </div>
            <button
              type="button"
              class="drag-handle absolute top-2 right-2 w-10 h-10 rounded-xl bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-300 dark:border-slate-600 flex items-center justify-center cursor-grab active:cursor-grabbing shadow-md"
              title="按住拖曳排序"
              aria-label="按住拖曳排序"
            >
              <svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" d="M4 8h16M4 16h16" />
              </svg>
            </button>
          </div>

          <div class="p-3 flex items-center justify-between gap-2 border-t border-slate-100 dark:border-slate-800">
            <div class="min-w-0">
              <p class="text-xs font-semibold text-slate-800 dark:text-slate-100 truncate" title="${escapeHtml(pdfItem.name)}">${escapeHtml(pdfItem.name)}</p>
              <p class="text-[11px] text-slate-400 dark:text-slate-500 mt-0.5">${pdfItem.pageCount ? `${pdfItem.pageCount} 頁 • ` : ''}${formatFileSizeShort(pdfItem.size)} • 原始 PDF 直合</p>
            </div>

            <div class="flex items-center gap-1 shrink-0">
              <button
                type="button"
                data-action="pdf-pages"
                data-id="${pdfItem.id}"
                class="w-8 h-8 rounded-lg bg-slate-100 hover:bg-indigo-50 dark:bg-slate-800 dark:hover:bg-indigo-950/70 text-slate-600 hover:text-indigo-600 dark:text-slate-300 dark:hover:text-indigo-400 flex items-center justify-center transition-colors"
                title="旋轉個別頁面"
                aria-label="旋轉個別頁面"
              >
                <svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
                </svg>
              </button>
              <button
                type="button"
                data-action="pdf-move-up"
                data-id="${pdfItem.id}"
                class="w-8 h-8 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 flex items-center justify-center transition-colors"
                title="上移"
                aria-label="上移"
              >
                <svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round" d="M5 15l7-7 7 7" />
                </svg>
              </button>
              <button
                type="button"
                data-action="pdf-move-down"
                data-id="${pdfItem.id}"
                class="w-8 h-8 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 flex items-center justify-center transition-colors"
                title="下移"
                aria-label="下移"
              >
                <svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round" d="M19 9l-7 7-7-7" />
                </svg>
              </button>
              <button
                type="button"
                data-action="pdf-delete"
                data-id="${pdfItem.id}"
                class="w-8 h-8 rounded-lg bg-slate-100 hover:bg-rose-50 dark:bg-slate-800 dark:hover:bg-rose-950/60 text-slate-600 hover:text-rose-600 dark:text-slate-300 dark:hover:text-rose-400 flex items-center justify-center transition-colors"
                title="移除此 PDF"
                aria-label="移除此 PDF"
              >
                <svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                </svg>
              </button>
            </div>
          </div>
        `;

        imageGrid.appendChild(card);
      });

      initSortable();
      updatePdfPageCount();
    }

    function renderGrid() {
      if (directPdfMergeMode) {
        renderDirectPdfGrid();
        return;
      }
      const hasImages = images.length > 0;
      workspaceHeader.classList.toggle('hidden', !hasImages);
      clearAllBtn.classList.toggle('hidden', !hasImages);
      emptyStateHint.classList.toggle('hidden', hasImages);
      imageCount.textContent = images.length;

      imageGrid.innerHTML = '';

      images.forEach((item, index) => {
        const card = document.createElement('div');
        card.dataset.id = item.id;
        card.className = 'page-card group bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden shadow-sm hover:border-indigo-300 dark:hover:border-indigo-700 transition-all animate-fade-in flex flex-col';

        card.innerHTML = `
          <div data-action="edit-preview" data-id="${item.id}" class="relative aspect-[4/3] bg-slate-100 dark:bg-slate-950 flex items-center justify-center overflow-hidden p-2 cursor-pointer" title="點擊開啟裁切視窗">
            <img
              src="${item.dataUrl}"
              alt="${escapeHtml(item.name)}"
              class="max-w-full max-h-full object-contain transition-transform duration-200 select-none pointer-events-none"
              style="transform: rotate(${item.rotation}deg);"
            />
            <div class="absolute top-2 left-2 flex items-center gap-1">
              <span class="bg-slate-900/80 text-white text-[11px] font-bold px-2 py-0.5 rounded-lg backdrop-blur-xs">
                第 ${index + 1} 頁
              </span>
              ${item.isCropped ? '<span class="bg-emerald-600/90 text-white text-[10px] font-semibold px-1.5 py-0.5 rounded-md">已裁切</span>' : ''}
            </div>
            ${((typeof pageNumberMode !== 'undefined' ? pageNumberMode !== 'none' : showPageNumbers)) ? `<span class="absolute bottom-2 right-2 bg-white/95 text-slate-900 border border-slate-300 text-[8.5px] font-semibold px-1.5 py-0.5 rounded shadow-xs pointer-events-none">Page ${index + 1}/${images.length}</span>` : ''}
            ${(typeof noteEnabled !== 'undefined' && noteEnabled && (typeof getActiveNoteText === 'function' ? getActiveNoteText() : (typeof noteText !== 'undefined' ? noteText : ''))) ? `<span class="absolute bottom-2 left-2 bg-white/95 text-slate-900 border border-slate-300 text-[8.5px] font-semibold px-1.5 py-0.5 rounded shadow-xs pointer-events-none">${escapeHtml(typeof getActiveNoteText === 'function' ? getActiveNoteText() : noteText)}</span>` : ''}
            <button
              type="button"
              data-action="dim"
              data-id="${item.id}"
              class="absolute top-2 right-[52px] w-8 h-8 rounded-lg border flex items-center justify-center shadow-xs transition-colors ${item.brightnessOffset === -18 ? 'bg-amber-500/20 border-amber-400 text-amber-400' : 'bg-white/90 dark:bg-slate-800/90 text-amber-500 dark:text-amber-400 border-slate-200 dark:border-slate-700 hover:bg-amber-50 dark:hover:bg-slate-700'}"
              title="${item.brightnessOffset === -18 ? '已降低亮度 18%（點擊還原）' : '降低此頁亮度 18%'}"
              aria-label="降低此頁亮度 18%"
            >
              <svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" d="M12 3v1m0 16v1m9-9h-1M4 12H3m15.364 6.364l-.707-.707M6.343 6.343l-.707-.707m12.728 0l-.707.707M6.343 17.657l-.707.707M16 12a4 4 0 11-8 0 4 4 0 018 0z" />
              </svg>
            </button>
            <button
              type="button"
              class="drag-handle absolute top-2 right-2 w-10 h-10 rounded-xl bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-300 dark:border-slate-600 flex items-center justify-center cursor-grab active:cursor-grabbing shadow-md"
              title="按住拖曳排序"
              aria-label="按住拖曳排序"
            >
              <svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" d="M4 8h16M4 16h16" />
              </svg>
            </button>
            <button
              type="button"
              data-action="toggle-filter"
              data-id="${item.id}"
              class="absolute top-[52px] right-2 w-10 h-7 rounded-lg border text-[11px] font-bold flex items-center justify-center shadow-sm transition-colors ${item.scanFilterCustom ? 'bg-indigo-600 border-indigo-500 text-white' : 'bg-white/95 dark:bg-slate-800/95 text-slate-700 dark:text-slate-200 border-slate-300 dark:border-slate-600 hover:bg-slate-100 dark:hover:bg-slate-700'}"
              title="切換此頁黑白 / 原圖（僅影響此頁；預設跟隨全域設定）"
              aria-label="切換此頁黑白或原圖"
            >
              ${{ none_bw: '原黑', none: '原圖', bw: '黑白', color_bw: '彩黑', color: '彩圖', raw: '原始' }[item.scanFilter || globalScanFilter] || '原黑'}
            </button>
          </div>

          <div class="p-3 flex items-center justify-between gap-2 border-t border-slate-100 dark:border-slate-800">
            <div class="min-w-0">
              <p class="text-xs font-semibold text-slate-800 dark:text-slate-100 truncate" title="${escapeHtml(item.name)}">${escapeHtml(item.name)}</p>
              <p class="text-[11px] text-slate-400 dark:text-slate-500 mt-0.5">${item.width} × ${item.height}px${item.rotation ? ` • 旋轉 ${item.rotation}°` : ''}</p>
            </div>

            <div class="flex items-center gap-1 shrink-0">
              <button
                type="button"
                data-action="move-up"
                data-id="${item.id}"
                class="w-8 h-8 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 flex items-center justify-center transition-colors disabled:opacity-30"
                title="上移一頁"
                aria-label="上移一頁"
              >
                <svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round" d="M5 15l7-7 7 7" />
                </svg>
              </button>
              <button
                type="button"
                data-action="move-down"
                data-id="${item.id}"
                class="w-8 h-8 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 flex items-center justify-center transition-colors disabled:opacity-30"
                title="下移一頁"
                aria-label="下移一頁"
              >
                <svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round" d="M19 9l-7 7-7-7" />
                </svg>
              </button>
              <button
                type="button"
                data-action="copy-photo"
                data-id="${item.id}"
                class="w-8 h-8 rounded-lg bg-slate-100 hover:bg-emerald-50 dark:bg-slate-800 dark:hover:bg-emerald-950/60 text-slate-600 hover:text-emerald-600 dark:text-slate-300 dark:hover:text-emerald-400 flex items-center justify-center transition-colors"
                title="複製此頁已裁切圖片"
                aria-label="複製此頁已裁切圖片"
              >
                <svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round" d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z" />
                </svg>
              </button>
              <button
                type="button"
                data-action="crop"
                data-id="${item.id}"
                class="w-8 h-8 rounded-lg bg-slate-100 hover:bg-emerald-50 dark:bg-slate-800 dark:hover:bg-emerald-950/70 text-slate-600 hover:text-emerald-600 dark:text-slate-300 dark:hover:text-emerald-400 flex items-center justify-center transition-colors"
                title="矩形裁切與邊框調整"
                aria-label="矩形裁切與邊框調整"
              >
                <svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round" d="M6 2v14a2 2 0 002 2h14M18 22V8a2 2 0 00-2-2H2" />
                </svg>
              </button>

              <button
                type="button"
                data-action="draw"
                data-id="${item.id}"
                class="w-8 h-8 rounded-lg bg-slate-100 hover:bg-cyan-50 dark:bg-slate-800 dark:hover:bg-cyan-950/50 text-slate-600 hover:text-cyan-500 dark:text-slate-300 dark:hover:text-cyan-300 flex items-center justify-center transition-colors"
                title="畫筆 / 橡皮擦"
                aria-label="畫筆與橡皮擦"
              >
                <svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round" d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z" />
                </svg>
              </button>

              <button
                type="button"
                data-action="rotate"
                data-id="${item.id}"
                class="w-8 h-8 rounded-lg bg-slate-100 hover:bg-indigo-50 dark:bg-slate-800 dark:hover:bg-indigo-950/70 text-slate-600 hover:text-indigo-600 dark:text-slate-300 dark:hover:text-indigo-400 flex items-center justify-center transition-colors"
                title="順時針旋轉 90°"
                aria-label="順時針旋轉 90 度"
              >
                <svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
                </svg>
              </button>

              <button
                type="button"
                data-action="delete"
                data-id="${item.id}"
                class="w-8 h-8 rounded-lg bg-slate-100 hover:bg-rose-50 dark:bg-slate-800 dark:hover:bg-rose-950/60 text-slate-600 hover:text-rose-600 dark:text-slate-300 dark:hover:text-rose-400 flex items-center justify-center transition-colors"
                title="移除此頁"
                aria-label="移除此頁"
              >
                <svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                </svg>
              </button>
            </div>
          </div>
        `;

        imageGrid.appendChild(card);
      });

      initSortable();
      updatePdfPageCount();
    }

    let activePdfPagesId = null;
    let activePdfPagesToken = 0;

    function closePdfPagesModal() {
      activePdfPagesId = null;
      activePdfPagesToken++;
      closeModalByLayer('pdfPages', false);
      renderGrid();
    }

    function normalizeAngleDeg(deg) {
      let d = Number(deg) || 0;
      while (d > 180) d -= 360;
      while (d <= -180) d += 360;
      return Math.round(d);
    }

    function renderOverlayBadgesHtml(overlays) {
      if (!Array.isArray(overlays) || overlays.length === 0) return '';
      return overlays.map((ov) => {
        const left = Math.max(0, Math.min(95, Number(ov.xPct) || 0));
        const top = Math.max(0, Math.min(95, Number(ov.yPct) || 0));
        const width = Math.max(5, Math.min(100, Number(ov.wPct) || 35));
        const rotDeg = Number(ov.rotDeg) || 0;
        const transformStyle = rotDeg !== 0 ? `transform:rotate(${rotDeg}deg);transform-origin:center center;` : '';
        return `<img src="${ov.dataUrl}" alt="" style="position:absolute;left:${left}%;top:${top}%;width:${width}%;height:auto;pointer-events:none;user-select:none;${transformStyle}" />`;
      }).join('');
    }

    let pdfPagesSortable = null;

    function ensurePdfItemPageArrays(pdfItem) {
      const total = pdfItem.pageCount || (pdfItem.pageRotations ? pdfItem.pageRotations.length : 0);
      if (!Array.isArray(pdfItem.pageRotations) || pdfItem.pageRotations.length < total) {
        const nextRots = new Array(total).fill(0);
        if (Array.isArray(pdfItem.pageRotations)) {
          pdfItem.pageRotations.forEach((v, idx) => { if (idx < total) nextRots[idx] = v || 0; });
        }
        pdfItem.pageRotations = nextRots;
      }
      if (!Array.isArray(pdfItem.pageOverlays) || pdfItem.pageOverlays.length < total) {
        const nextOvs = new Array(total).fill(null).map(() => []);
        if (Array.isArray(pdfItem.pageOverlays)) {
          pdfItem.pageOverlays.forEach((v, idx) => { if (idx < total && Array.isArray(v)) nextOvs[idx] = v; });
        }
        pdfItem.pageOverlays = nextOvs;
      }
      if (!Array.isArray(pdfItem.pageOrder) || pdfItem.pageOrder.length !== total) {
        const valid = Array.isArray(pdfItem.pageOrder)
          ? pdfItem.pageOrder.filter((n) => Number.isInteger(n) && n >= 0 && n < total)
          : [];
        const seen = new Set(valid);
        for (let k = 0; k < total; k++) {
          if (!seen.has(k)) valid.push(k);
        }
        pdfItem.pageOrder = valid.slice(0, total);
      }
      if (!Array.isArray(pdfItem.pageThumbs)) pdfItem.pageThumbs = [];
      return total;
    }

    function movePdfSubpageToPos(fromPos, toPos) {
      if (!activePdfPagesId) return;
      const pdfItem = directPdfFiles.find((f) => f.id === activePdfPagesId);
      if (!pdfItem) return;
      ensurePdfItemPageArrays(pdfItem);
      const a = Number(fromPos);
      const b = Number(toPos);
      if (!Number.isInteger(a) || !Number.isInteger(b)) return;
      if (a === b || a < 0 || a >= pdfItem.pageOrder.length || b < 0 || b >= pdfItem.pageOrder.length) return;
      const [moved] = pdfItem.pageOrder.splice(a, 1);
      pdfItem.pageOrder.splice(b, 0, moved);
      invalidatePdfCache();
      renderPdfPagesGrid(pdfItem);
    }

    function swapPdfSubpageOrder(curPos, delta) {
      const pos = Number(curPos);
      const step = Number(delta);
      if (!Number.isInteger(pos) || !Number.isInteger(step)) return;
      movePdfSubpageToPos(pos, pos + step);
    }

    let subpagePointerDrag = null;

    function attachSubpageDragHandle(dragBtn, cardEl, getCurPos) {
      if (!dragBtn || !cardEl) return;
      dragBtn.addEventListener('pointerdown', (e) => {
        if (e.button !== undefined && e.button !== 0 && e.pointerType === 'mouse') return;
        e.preventDefault();
        e.stopPropagation();
        const startPos = getCurPos();
        const rect = cardEl.getBoundingClientRect();
        const ghost = document.createElement('div');
        ghost.style.cssText = [
          'position:fixed',
          `left:${rect.left}px`,
          `top:${rect.top}px`,
          `width:${rect.width}px`,
          `height:${rect.height}px`,
          'z-index:90',
          'pointer-events:none',
          'opacity:0.85',
          'transform:scale(1.03)',
          'box-shadow:0 12px 28px rgba(0,0,0,0.55)',
          'border-radius:12px',
          'overflow:hidden'
        ].join(';');
        ghost.innerHTML = cardEl.innerHTML;
        document.body.appendChild(ghost);
        cardEl.style.opacity = '0.35';

        subpagePointerDrag = {
          startPos,
          ghost,
          cardEl,
          offsetX: e.clientX - rect.left,
          offsetY: e.clientY - rect.top,
          hoverPos: startPos
        };
      });
    }

    if (!window.__pdfSubpageDragBound) {
      window.__pdfSubpageDragBound = true;
      window.addEventListener('pointermove', (e) => {
        if (!subpagePointerDrag) return;
        e.preventDefault();
        const { ghost, offsetX, offsetY } = subpagePointerDrag;
        ghost.style.left = `${e.clientX - offsetX}px`;
        ghost.style.top = `${e.clientY - offsetY}px`;

        const gridEl = document.getElementById('pdfPagesGrid');
        if (!gridEl) return;
        const cards = Array.from(gridEl.querySelectorAll('.pdf-subpage-card'));
        let targetPos = subpagePointerDrag.startPos;
        for (let i = 0; i < cards.length; i++) {
          const r = cards[i].getBoundingClientRect();
          if (e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom) {
            targetPos = i;
            break;
          }
        }
        subpagePointerDrag.hoverPos = targetPos;
        cards.forEach((c, idx) => {
          c.classList.toggle('ring-2', idx === targetPos && idx !== subpagePointerDrag.startPos);
          c.classList.toggle('ring-cyan-400', idx === targetPos && idx !== subpagePointerDrag.startPos);
        });
      }, { passive: false });

      const finishSubpageDrag = () => {
        if (!subpagePointerDrag) return;
        const { startPos, hoverPos, ghost, cardEl } = subpagePointerDrag;
        subpagePointerDrag = null;
        try { ghost.remove(); } catch (_) {}
        if (cardEl) cardEl.style.opacity = '';
        const gridEl = document.getElementById('pdfPagesGrid');
        if (gridEl) {
          gridEl.querySelectorAll('.pdf-subpage-card').forEach((c) => {
            c.classList.remove('ring-2', 'ring-cyan-400');
          });
        }
        if (hoverPos !== undefined && hoverPos !== startPos) {
          movePdfSubpageToPos(startPos, hoverPos);
        }
      };

      window.addEventListener('pointerup', finishSubpageDrag);
      window.addEventListener('pointercancel', finishSubpageDrag);
    }

    function initPdfPagesSortable(pdfItem) {
      const gridEl = document.getElementById('pdfPagesGrid');
      if (!gridEl || typeof Sortable === 'undefined') return;
      if (pdfPagesSortable) {
        try { pdfPagesSortable.destroy(); } catch (_) {}
        pdfPagesSortable = null;
      }
      pdfPagesSortable = new Sortable(gridEl, {
        animation: 160,
        draggable: '.pdf-subpage-card',
        handle: '.pdf-subpage-drag',
        forceFallback: true,
        fallbackOnBody: true,
        fallbackTolerance: 4,
        delay: 100,
        delayOnTouchOnly: true,
        onEnd: function (evt) {
          if (!activePdfPagesId) return;
          const item = directPdfFiles.find((f) => f.id === activePdfPagesId);
          if (!item) return;
          ensurePdfItemPageArrays(item);
          const oldIdx = evt.oldIndex;
          const newIdx = evt.newIndex;
          if (oldIdx !== undefined && newIdx !== undefined && oldIdx !== newIdx) {
            const [moved] = item.pageOrder.splice(oldIdx, 1);
            item.pageOrder.splice(newIdx, 0, moved);
            invalidatePdfCache();
            renderPdfPagesGrid(item);
          }
        }
      });
    }

    function renderPdfPagesGrid(pdfItem) {
      const gridEl = document.getElementById('pdfPagesGrid');
      const countEl = document.getElementById('pdfPagesModalCount');
      const titleEl = document.getElementById('pdfPagesModalTitle');
      if (!gridEl || !pdfItem) return;

      const total = ensurePdfItemPageArrays(pdfItem);
      const order = pdfItem.pageOrder;

      if (titleEl) titleEl.textContent = pdfItem.name || '';
      if (countEl) countEl.textContent = total ? `（共 ${total} 頁）` : '';

      gridEl.innerHTML = '';
      for (let pos = 0; pos < order.length; pos++) {
        const origIdx = order[pos];
        const rot = (pdfItem.pageRotations[origIdx] || 0) % 360;
        const thumb = pdfItem.pageThumbs[origIdx] || null;
        const overlays = Array.isArray(pdfItem.pageOverlays[origIdx]) ? pdfItem.pageOverlays[origIdx] : [];
        const cell = document.createElement('div');
        cell.dataset.origPageIdx = String(origIdx);
        cell.className = 'pdf-subpage-card bg-slate-900 border border-slate-800 rounded-xl overflow-hidden flex flex-col';
        cell.innerHTML = `
          <div class="relative aspect-[3/4] bg-slate-950 flex items-center justify-center overflow-hidden p-2">
            ${thumb
              ? `<div class="relative inline-flex items-center justify-center max-w-full max-h-full transition-transform duration-200" style="transform: rotate(${rot}deg);">
                   <img src="${thumb}" alt="第 ${pos + 1} 頁" class="block max-w-full max-h-full object-contain rounded select-none pointer-events-none" />
                   ${renderOverlayBadgesHtml(overlays)}
                 </div>`
              : `<span class="text-xs text-slate-500">載入第 ${pos + 1} 頁…</span>`
            }
            <span class="absolute top-1.5 left-1.5 bg-slate-900/85 text-white text-[10px] font-bold px-1.5 py-0.5 rounded-md">
              第 ${pos + 1} 頁${origIdx !== pos ? ` (原#${origIdx + 1})` : ''}
            </span>
            <div class="absolute top-1.5 right-1.5 flex items-center gap-1">
              ${overlays.length > 0 ? `<span class="bg-cyan-400 text-slate-950 text-[10px] font-bold px-1.5 py-0.5 rounded-md">貼圖 ${overlays.length}</span>` : ''}
              ${rot !== 0 ? `<span class="bg-amber-500 text-slate-950 text-[10px] font-bold px-1.5 py-0.5 rounded-md">${rot}°</span>` : ''}
              <button
                type="button"
                style="touch-action:none;-webkit-user-select:none;user-select:none;"
                class="pdf-subpage-drag w-8 h-8 rounded-lg bg-slate-800/95 text-slate-200 border border-slate-600 flex items-center justify-center cursor-grab active:cursor-grabbing shadow-sm"
                title="按住拖曳調整頁序"
                aria-label="按住拖曳調整頁序"
              >
                <svg class="w-3.5 h-3.5 pointer-events-none" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round" d="M4 8h16M4 16h16" />
                </svg>
              </button>
            </div>
          </div>
          <div class="p-2 border-t border-slate-800 space-y-1.5">
            <div class="flex items-center justify-between gap-1">
              <button
                type="button"
                data-pdf-page-paste="${origIdx}"
                class="touch-btn flex-1 px-2 py-1 rounded-lg bg-slate-800 hover:bg-cyan-500/20 text-cyan-300 border border-cyan-500/40 text-xs font-semibold inline-flex items-center justify-center gap-1 transition-colors"
                title="新增並貼上圖片至此頁"
              >
                <svg class="w-3.5 h-3.5 shrink-0" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round" d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
                </svg>
                <span>貼圖</span>
              </button>
              <button
                type="button"
                data-pdf-page-rotate="${origIdx}"
                class="touch-btn flex-1 px-2 py-1 rounded-lg bg-slate-800 hover:bg-indigo-600 text-slate-200 hover:text-white text-xs font-semibold inline-flex items-center justify-center gap-1 transition-colors"
                title="順時針旋轉 90°"
              >
                <svg class="w-3.5 h-3.5 shrink-0" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
                </svg>
                <span>旋轉</span>
              </button>
            </div>
            <div class="flex items-center justify-between gap-1">
              <button
                type="button"
                data-pdf-page-move="${pos}:-1"
                ${pos === 0 ? 'disabled' : ''}
                class="pdf-move-up-btn touch-btn flex-1 px-2 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-35 text-slate-300 text-[11px] font-semibold transition-colors"
                title="向前移動一頁"
              >
                ↑ 前移
              </button>
              <button
                type="button"
                data-pdf-page-move="${pos}:1"
                ${pos === order.length - 1 ? 'disabled' : ''}
                class="pdf-move-down-btn touch-btn flex-1 px-2 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-35 text-slate-300 text-[11px] font-semibold transition-colors"
                title="向後移動一頁"
              >
                ↓ 後移
              </button>
            </div>
          </div>
        `;
        const curPosCapture = pos;
        const dragBtn = cell.querySelector('.pdf-subpage-drag');
        attachSubpageDragHandle(dragBtn, cell, () => curPosCapture);

        const upBtn = cell.querySelector('.pdf-move-up-btn');
        const downBtn = cell.querySelector('.pdf-move-down-btn');
        if (upBtn && curPosCapture > 0) {
          upBtn.addEventListener('click', (ev) => {
            ev.preventDefault();
            ev.stopPropagation();
            swapPdfSubpageOrder(curPosCapture, -1);
          });
        }
        if (downBtn && curPosCapture < order.length - 1) {
          downBtn.addEventListener('click', (ev) => {
            ev.preventDefault();
            ev.stopPropagation();
            swapPdfSubpageOrder(curPosCapture, 1);
          });
        }
        gridEl.appendChild(cell);
      }
      initPdfPagesSortable(pdfItem);
    }

    const pdfPagesAllCycleAngles = [0, 90, 270];
    let pdfPagesAllCycleIdx = 0;

    function syncPdfPagesAllBtnLabel() {
      const btn = document.getElementById('pdfPagesResetAllBtn');
      if (!btn) return;
      const deg = pdfPagesAllCycleAngles[pdfPagesAllCycleIdx] ?? 0;
      btn.textContent = `全部 ${deg}°`;
    }

    async function openPdfPagesModal(pdfId) {
      const pdfItem = directPdfFiles.find((f) => f.id === pdfId);
      const modalEl = document.getElementById('pdfPagesModal');
      if (!pdfItem || !modalEl) return;

      activePdfPagesId = pdfId;
      pdfPagesAllCycleIdx = 0;
      syncPdfPagesAllBtnLabel();
      const myToken = ++activePdfPagesToken;
      modalEl.classList.remove('hidden');
      pushHistoryLayer('pdfPages');
      renderPdfPagesGrid(pdfItem);

      if (typeof pdfjsLib === 'undefined') return;
      try {
        pdfjsLib.GlobalWorkerOptions.workerSrc =
          'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
        const copyBuf = pdfItem.arrayBuffer.slice(0);
        const pdfDoc = await pdfjsLib.getDocument({ data: copyBuf }).promise;
        const total = pdfDoc.numPages || pdfItem.pageCount || 0;
        if (!pdfItem.pageCount) pdfItem.pageCount = total;
        ensurePdfItemPageArrays(pdfItem);
        if (!Array.isArray(pdfItem.pageThumbs)) pdfItem.pageThumbs = [];

        for (let p = 1; p <= total; p++) {
          if (activePdfPagesToken !== myToken || activePdfPagesId !== pdfId) return;
          if (pdfItem.pageThumbs[p - 1]) continue;
          const page = await pdfDoc.getPage(p);
          const unscaled = page.getViewport({ scale: 1 });
          const scale = Math.min(1.0, 360 / Math.max(unscaled.width, unscaled.height));
          const viewport = page.getViewport({ scale });
          const canvas = document.createElement('canvas');
          canvas.width = Math.max(40, Math.floor(viewport.width));
          canvas.height = Math.max(40, Math.floor(viewport.height));
          const ctx = canvas.getContext('2d');
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          await page.render({ canvasContext: ctx, viewport }).promise;
          pdfItem.pageThumbs[p - 1] = canvas.toDataURL('image/jpeg', 0.72);
          canvas.width = 0;
          canvas.height = 0;
          if (activePdfPagesToken === myToken && activePdfPagesId === pdfId) {
            renderPdfPagesGrid(pdfItem);
          }
        }
      } catch (err) {
        console.warn('載入 PDF 單頁縮圖失敗:', err);
      }
    }

    // =========================================================================
    // 合併 PDF 單頁貼上圖片編輯器（選擇圖片 / 剪貼簿貼上 / 拖曳定位 / 自由縮放與任意角度旋轉）
    // =========================================================================
    let pasteEditorPdfId = null;
    let pasteEditorPageIdx = -1;
    let pasteEditorDraftOverlays = []; // [{ id, dataUrl, xPct, yPct, wPct, rotDeg }]
    let pasteEditorSelectedId = null;
    let pasteDragState = null;

    const pdfPagePasteModal = document.getElementById('pdfPagePasteModal');
    const pdfPastePageInfo = document.getElementById('pdfPastePageInfo');
    const pdfPasteBgImg = document.getElementById('pdfPasteBgImg');
    const pdfPasteOverlayLayer = document.getElementById('pdfPasteOverlayLayer');
    const pdfPasteImgInput = document.getElementById('pdfPasteImgInput');
    const pdfPastePickImgBtn = document.getElementById('pdfPastePickImgBtn');
    const pdfPasteClipboardBtn = document.getElementById('pdfPasteClipboardBtn');
    const pdfPasteRemoveSelectedBtn = document.getElementById('pdfPasteRemoveSelectedBtn');
    const pdfPasteSizeRow = document.getElementById('pdfPasteSizeRow');
    const pdfPasteScaleSlider = document.getElementById('pdfPasteScaleSlider');
    const pdfPasteScaleVal = document.getElementById('pdfPasteScaleVal');
    const pdfPasteRotateRow = document.getElementById('pdfPasteRotateRow');
    const pdfPasteRotateSlider = document.getElementById('pdfPasteRotateSlider');
    const pdfPasteRotateVal = document.getElementById('pdfPasteRotateVal');
    const pdfPasteRotateResetBtn = document.getElementById('pdfPasteRotateResetBtn');
    const closePdfPasteModalBtn = document.getElementById('closePdfPasteModalBtn');
    const pdfPasteCancelBtn = document.getElementById('pdfPasteCancelBtn');
    const pdfPasteApplyBtn = document.getElementById('pdfPasteApplyBtn');

    function syncPasteSelectionControls() {
      const sel = pasteEditorDraftOverlays.find((o) => o.id === pasteEditorSelectedId) || null;
      if (pdfPasteRemoveSelectedBtn) {
        pdfPasteRemoveSelectedBtn.classList.toggle('hidden', !sel);
      }
      if (pdfPasteSizeRow) {
        pdfPasteSizeRow.classList.toggle('hidden', !sel);
      }
      if (pdfPasteRotateRow) {
        pdfPasteRotateRow.classList.toggle('hidden', !sel);
      }
      if (sel && pdfPasteScaleSlider && pdfPasteScaleVal) {
        const w = Math.round(sel.wPct || 40);
        pdfPasteScaleSlider.value = String(w);
        pdfPasteScaleVal.textContent = `${w}%`;
      }
      if (sel && pdfPasteRotateSlider && pdfPasteRotateVal) {
        const deg = normalizeAngleDeg(sel.rotDeg || 0);
        pdfPasteRotateSlider.value = String(deg);
        pdfPasteRotateVal.textContent = `${deg}°`;
      }
    }

    function renderPdfPasteOverlays() {
      if (!pdfPasteOverlayLayer) return;
      pdfPasteOverlayLayer.innerHTML = '';
      pasteEditorDraftOverlays.forEach((ov) => {
        const isSel = ov.id === pasteEditorSelectedId;
        const rotDeg = normalizeAngleDeg(ov.rotDeg || 0);
        const wrap = document.createElement('div');
        wrap.dataset.ovId = ov.id;
        wrap.style.cssText = `position:absolute;left:${ov.xPct}%;top:${ov.yPct}%;width:${ov.wPct}%;transform:rotate(${rotDeg}deg);transform-origin:center center;touch-action:none;cursor:move;`;
        wrap.className = isSel
          ? 'ring-2 ring-cyan-400 shadow-lg rounded-xs'
          : 'ring-1 ring-white/50 rounded-xs';

        const handlesHtml = isSel
          ? `<div data-ov-rotate="${ov.id}" title="拖曳自由旋轉任意角度" style="position:absolute;left:50%;top:-26px;transform:translateX(-50%);width:24px;height:24px;border-radius:999px;background:#f59e0b;border:2px solid #ffffff;cursor:grab;touch-action:none;z-index:8;display:flex;align-items:center;justify-content:center;box-shadow:0 2px 6px rgba(0,0,0,0.45);">
               <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#0f172a" stroke-width="2.6"><path stroke-linecap="round" stroke-linejoin="round" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"/></svg>
             </div>
             <div style="position:absolute;left:50%;top:-6px;width:2px;height:6px;background:#f59e0b;transform:translateX(-50%);pointer-events:none;"></div>
             <div data-ov-resize="${ov.id}" title="拖曳調整大小" style="position:absolute;right:-11px;bottom:-11px;width:24px;height:24px;border-radius:999px;background:#06b6d4;border:2px solid #ffffff;cursor:nwse-resize;touch-action:none;z-index:8;display:flex;align-items:center;justify-content:center;box-shadow:0 2px 6px rgba(0,0,0,0.45);">
               <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#0f172a" stroke-width="2.6"><path d="M21 15v6h-6M21 21L14 14M3 9V3h6M3 3l7 7"/></svg>
             </div>`
          : '';

        wrap.innerHTML = `<img src="${ov.dataUrl}" alt="" class="block w-full h-auto pointer-events-none select-none" draggable="false" />${handlesHtml}`;
        pdfPasteOverlayLayer.appendChild(wrap);
      });
      syncPasteSelectionControls();
    }

    function addOverlayDataUrlToDraft(dataUrl) {
      if (!dataUrl) return;
      const newOv = {
        id: 'ov_' + Date.now() + '_' + Math.random().toString(36).substring(2, 7),
        dataUrl,
        xPct: 25,
        yPct: 25,
        wPct: 40,
        rotDeg: 0
      };
      pasteEditorDraftOverlays.push(newOv);
      pasteEditorSelectedId = newOv.id;
      renderPdfPasteOverlays();
    }

    function closePdfPasteModal() {
      pasteEditorPdfId = null;
      pasteEditorPageIdx = -1;
      pasteEditorDraftOverlays = [];
      pasteEditorSelectedId = null;
      pasteDragState = null;
      closeModalByLayer('pdfPagePaste', false);
    }

    async function openPdfPagePasteModal(pdfId, pageIdx) {
      const pdfItem = directPdfFiles.find((f) => f.id === pdfId);
      if (!pdfItem || !pdfPagePasteModal) return;

      pasteEditorPdfId = pdfId;
      pasteEditorPageIdx = pageIdx;
      const existing = (Array.isArray(pdfItem.pageOverlays) && Array.isArray(pdfItem.pageOverlays[pageIdx]))
        ? pdfItem.pageOverlays[pageIdx]
        : [];
      pasteEditorDraftOverlays = existing.map((o) => Object.assign({ rotDeg: 0 }, o));
      pasteEditorSelectedId = pasteEditorDraftOverlays.length > 0
        ? pasteEditorDraftOverlays[pasteEditorDraftOverlays.length - 1].id
        : null;

      if (pdfPastePageInfo) {
        pdfPastePageInfo.textContent = `（第 ${pageIdx + 1} / ${pdfItem.pageCount || '?'} 頁）`;
      }

      const pasteEmojiBar = document.getElementById('pdfPasteEmojiPickerBar');
      if (pasteEmojiBar) pasteEmojiBar.classList.add('hidden');
      pdfPagePasteModal.classList.remove('hidden');
      pushHistoryLayer('pdfPagePaste');

      const rot = ((Array.isArray(pdfItem.pageRotations) ? pdfItem.pageRotations[pageIdx] : 0) || 0) % 360;
      let bgUrl = (Array.isArray(pdfItem.pageThumbs) && pdfItem.pageThumbs[pageIdx]) || '';
      if (typeof pdfjsLib !== 'undefined') {
        try {
          pdfjsLib.GlobalWorkerOptions.workerSrc =
            'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
          const copyBuf = pdfItem.arrayBuffer.slice(0);
          const pdfDoc = await pdfjsLib.getDocument({ data: copyBuf }).promise;
          const page = await pdfDoc.getPage(pageIdx + 1);
          const baseVp = page.getViewport({ scale: 1 });
          const scale = Math.min(2.0, 1200 / Math.max(baseVp.width, baseVp.height));
          const vp = page.getViewport({ scale, rotation: (page.rotate + rot) % 360 });
          const canvas = document.createElement('canvas');
          canvas.width = Math.max(60, Math.floor(vp.width));
          canvas.height = Math.max(60, Math.floor(vp.height));
          const ctx = canvas.getContext('2d');
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          await page.render({ canvasContext: ctx, viewport: vp }).promise;
          bgUrl = canvas.toDataURL('image/jpeg', 0.85);
          canvas.width = 0;
          canvas.height = 0;
        } catch (err) {
          console.warn('產生貼圖背景預覽失敗:', err);
        }
      }
      if (pdfPasteBgImg) {
        pdfPasteBgImg.src = bgUrl;
      }
      renderPdfPasteOverlays();
    }

    let pastePinchState = null;
    const pasteActivePointers = new Map();

    if (pdfPasteOverlayLayer) {
      pdfPasteOverlayLayer.addEventListener('pointerdown', (e) => {
        const rotateHandle = e.target.closest('[data-ov-rotate]');
        if (rotateHandle) {
          e.preventDefault();
          e.stopPropagation();
          const ovId = rotateHandle.getAttribute('data-ov-rotate');
          pasteEditorSelectedId = ovId;
          renderPdfPasteOverlays();
          const ov = pasteEditorDraftOverlays.find((o) => o.id === ovId);
          const boxEl = pdfPasteOverlayLayer.querySelector(`[data-ov-id="${ovId}"]`);
          if (!ov || !boxEl) return;
          const boxRect = boxEl.getBoundingClientRect();
          const cx = boxRect.left + boxRect.width / 2;
          const cy = boxRect.top + boxRect.height / 2;
          const startPointerAngle = Math.atan2(e.clientY - cy, e.clientX - cx) * (180 / Math.PI);
          pasteDragState = {
            mode: 'rotate',
            ovId,
            centerX: cx,
            centerY: cy,
            startPointerAngle,
            origRotDeg: normalizeAngleDeg(ov.rotDeg || 0)
          };
          return;
        }

        const resizeHandle = e.target.closest('[data-ov-resize]');
        if (resizeHandle) {
          e.preventDefault();
          e.stopPropagation();
          const ovId = resizeHandle.getAttribute('data-ov-resize');
          pasteEditorSelectedId = ovId;
          renderPdfPasteOverlays();
          const ov = pasteEditorDraftOverlays.find((o) => o.id === ovId);
          if (!ov) return;
          const rect = pdfPasteOverlayLayer.getBoundingClientRect();
          pasteDragState = {
            mode: 'resize',
            ovId,
            startX: e.clientX,
            startY: e.clientY,
            origXPct: ov.xPct,
            origYPct: ov.yPct,
            origWPct: ov.wPct || 40,
            stageW: Math.max(1, rect.width),
            stageH: Math.max(1, rect.height)
          };
          return;
        }

        const box = e.target.closest('[data-ov-id]');
        if (!box) return;
        e.preventDefault();
        const ovId = box.getAttribute('data-ov-id');
        pasteEditorSelectedId = ovId;
        renderPdfPasteOverlays();
        const ov = pasteEditorDraftOverlays.find((o) => o.id === ovId);
        if (!ov) return;
        const rect = pdfPasteOverlayLayer.getBoundingClientRect();

        pasteActivePointers.set(e.pointerId, { x: e.clientX, y: e.clientY, ovId });
        if (pasteActivePointers.size === 2) {
          const pts = Array.from(pasteActivePointers.values());
          const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
          const angle = Math.atan2(pts[1].y - pts[0].y, pts[1].x - pts[0].x) * (180 / Math.PI);
          pastePinchState = {
            ovId,
            startDist: Math.max(10, dist),
            startAngle: angle,
            origWPct: ov.wPct || 40,
            origXPct: ov.xPct,
            origRotDeg: normalizeAngleDeg(ov.rotDeg || 0)
          };
          pasteDragState = null;
          return;
        }

        pasteDragState = {
          mode: 'move',
          ovId,
          startX: e.clientX,
          startY: e.clientY,
          origXPct: ov.xPct,
          origYPct: ov.yPct,
          origWPct: ov.wPct || 40,
          stageW: Math.max(1, rect.width),
          stageH: Math.max(1, rect.height)
        };
      });

      window.addEventListener('pointermove', (e) => {
        if (pasteActivePointers.has(e.pointerId)) {
          const prev = pasteActivePointers.get(e.pointerId);
          pasteActivePointers.set(e.pointerId, { x: e.clientX, y: e.clientY, ovId: prev.ovId });
        }

        if (pastePinchState && pasteActivePointers.size >= 2) {
          const ov = pasteEditorDraftOverlays.find((o) => o.id === pastePinchState.ovId);
          if (!ov) return;
          const pts = Array.from(pasteActivePointers.values());
          const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
          const angle = Math.atan2(pts[1].y - pts[0].y, pts[1].x - pts[0].x) * (180 / Math.PI);
          const scale = dist / pastePinchState.startDist;
          const nextW = Math.max(8, Math.min(100, pastePinchState.origWPct * scale));
          const nextRot = normalizeAngleDeg(pastePinchState.origRotDeg + (angle - pastePinchState.startAngle));
          ov.wPct = nextW;
          ov.rotDeg = nextRot;
          if (ov.xPct + ov.wPct > 100) ov.xPct = Math.max(0, 100 - ov.wPct);
          const el = pdfPasteOverlayLayer.querySelector(`[data-ov-id="${ov.id}"]`);
          if (el) {
            el.style.width = `${ov.wPct}%`;
            el.style.left = `${ov.xPct}%`;
            el.style.transform = `rotate(${ov.rotDeg}deg)`;
          }
          syncPasteSelectionControls();
          return;
        }

        if (!pasteDragState) return;
        const ov = pasteEditorDraftOverlays.find((o) => o.id === pasteDragState.ovId);
        if (!ov) return;

        if (pasteDragState.mode === 'rotate') {
          const curAngle = Math.atan2(e.clientY - pasteDragState.centerY, e.clientX - pasteDragState.centerX) * (180 / Math.PI);
          const nextRot = normalizeAngleDeg(pasteDragState.origRotDeg + (curAngle - pasteDragState.startPointerAngle));
          ov.rotDeg = nextRot;
          const el = pdfPasteOverlayLayer.querySelector(`[data-ov-id="${ov.id}"]`);
          if (el) {
            el.style.transform = `rotate(${ov.rotDeg}deg)`;
          }
          syncPasteSelectionControls();
          return;
        }

        if (pasteDragState.mode === 'resize') {
          const dxPct = ((e.clientX - pasteDragState.startX) / pasteDragState.stageW) * 100;
          const nextW = Math.max(8, Math.min(100 - ov.xPct, pasteDragState.origWPct + dxPct));
          ov.wPct = nextW;
          const el = pdfPasteOverlayLayer.querySelector(`[data-ov-id="${ov.id}"]`);
          if (el) {
            el.style.width = `${ov.wPct}%`;
          }
          syncPasteSelectionControls();
          return;
        }

        const dxPct = ((e.clientX - pasteDragState.startX) / pasteDragState.stageW) * 100;
        const dyPct = ((e.clientY - pasteDragState.startY) / pasteDragState.stageH) * 100;
        ov.xPct = Math.max(0, Math.min(100 - ov.wPct, pasteDragState.origXPct + dxPct));
        ov.yPct = Math.max(0, Math.min(95, pasteDragState.origYPct + dyPct));
        const el = pdfPasteOverlayLayer.querySelector(`[data-ov-id="${ov.id}"]`);
        if (el) {
          el.style.left = `${ov.xPct}%`;
          el.style.top = `${ov.yPct}%`;
        }
      });

      const endPastePointer = (e) => {
        pasteActivePointers.delete(e.pointerId);
        if (pasteActivePointers.size < 2) {
          pastePinchState = null;
        }
        pasteDragState = null;
      };
      window.addEventListener('pointerup', endPastePointer);
      window.addEventListener('pointercancel', endPastePointer);
    }

    if (pdfPasteScaleSlider) {
      pdfPasteScaleSlider.addEventListener('input', () => {
        const ov = pasteEditorDraftOverlays.find((o) => o.id === pasteEditorSelectedId);
        if (!ov) return;
        const w = Math.max(8, Math.min(100, Number(pdfPasteScaleSlider.value) || 40));
        ov.wPct = w;
        if (ov.xPct + ov.wPct > 100) ov.xPct = Math.max(0, 100 - ov.wPct);
        if (pdfPasteScaleVal) pdfPasteScaleVal.textContent = `${w}%`;
        const el = pdfPasteOverlayLayer && pdfPasteOverlayLayer.querySelector(`[data-ov-id="${ov.id}"]`);
        if (el) {
          el.style.width = `${ov.wPct}%`;
          el.style.left = `${ov.xPct}%`;
        }
      });
    }

    if (pdfPasteRotateSlider) {
      pdfPasteRotateSlider.addEventListener('input', () => {
        const ov = pasteEditorDraftOverlays.find((o) => o.id === pasteEditorSelectedId);
        if (!ov) return;
        const deg = normalizeAngleDeg(pdfPasteRotateSlider.value);
        ov.rotDeg = deg;
        if (pdfPasteRotateVal) pdfPasteRotateVal.textContent = `${deg}°`;
        const el = pdfPasteOverlayLayer && pdfPasteOverlayLayer.querySelector(`[data-ov-id="${ov.id}"]`);
        if (el) {
          el.style.transform = `rotate(${deg}deg)`;
        }
      });
    }

    if (pdfPasteRotateResetBtn) {
      pdfPasteRotateResetBtn.addEventListener('click', () => {
        const ov = pasteEditorDraftOverlays.find((o) => o.id === pasteEditorSelectedId);
        if (!ov) return;
        ov.rotDeg = 0;
        syncPasteSelectionControls();
        const el = pdfPasteOverlayLayer && pdfPasteOverlayLayer.querySelector(`[data-ov-id="${ov.id}"]`);
        if (el) {
          el.style.transform = 'rotate(0deg)';
        }
      });
    }

    if (pdfPasteRemoveSelectedBtn) {
      pdfPasteRemoveSelectedBtn.addEventListener('click', () => {
        if (!pasteEditorSelectedId) return;
        pasteEditorDraftOverlays = pasteEditorDraftOverlays.filter((o) => o.id !== pasteEditorSelectedId);
        pasteEditorSelectedId = pasteEditorDraftOverlays.length > 0
          ? pasteEditorDraftOverlays[pasteEditorDraftOverlays.length - 1].id
          : null;
        renderPdfPasteOverlays();
      });
    }

    if (pdfPastePickImgBtn && pdfPasteImgInput) {
      pdfPastePickImgBtn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        pdfPasteImgInput.value = '';
        pdfPasteImgInput.click();
      });

      pdfPasteImgInput.addEventListener('change', async (e) => {
        const file = e.target.files && e.target.files[0];
        if (!file) return;
        try {
          const dataUrl = await readFileAsDataURL(file);
          addOverlayDataUrlToDraft(dataUrl);
        } catch (err) {
          showStatus('讀取圖片失敗，請重試。', 'error');
        } finally {
          try { pdfPasteImgInput.value = ''; } catch (_) {}
        }
      });
    }


    const pdfPasteEmojiBtn = document.getElementById('pdfPasteEmojiBtn');
    const pdfPasteEmojiPickerBar = document.getElementById('pdfPasteEmojiPickerBar');
    const pdfPasteEmojiList = document.getElementById('pdfPasteEmojiList');

    if (pdfPasteEmojiList) {
      const emojiPool = (typeof COMMON_PHOTO_EMOJIS !== 'undefined' && Array.isArray(COMMON_PHOTO_EMOJIS))
        ? COMMON_PHOTO_EMOJIS
        : ['😀','😂','😍','🤩','😎','🥳','👍','👏','❤️','⭐','🌟','✨','🎉','🔥','💯','✅','❌','📌','📝','📚','🎓','🏆','🥇','🌈'];
      pdfPasteEmojiList.innerHTML = emojiPool
        .map((em) => `<button type="button" data-pdf-paste-emoji="${em}" class="touch-btn w-9 h-9 rounded-lg bg-slate-800 hover:bg-slate-700 active:scale-95 text-xl flex items-center justify-center transition-transform" title="貼上 ${em}">${em}</button>`)
        .join('');

      pdfPasteEmojiList.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-pdf-paste-emoji]');
        if (!btn) return;
        e.preventDefault();
        e.stopPropagation();
        const em = btn.getAttribute('data-pdf-paste-emoji');
        if (!em) return;
        let emUrl = null;
        if (typeof renderEmojiToDataUrl === 'function') {
          emUrl = renderEmojiToDataUrl(em);
        } else {
          const c = document.createElement('canvas');
          c.width = 256;
          c.height = 256;
          const ctx = c.getContext('2d');
          ctx.font = '196px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(em, 128, 136);
          emUrl = c.toDataURL('image/png');
          c.width = 0;
          c.height = 0;
        }
        addOverlayDataUrlToDraft(emUrl);
      });
    }

    if (pdfPasteEmojiBtn) {
      pdfPasteEmojiBtn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (pdfPasteEmojiPickerBar) {
          pdfPasteEmojiPickerBar.classList.toggle('hidden');
        }
      });
    }

    if (pdfPasteClipboardBtn) {
      pdfPasteClipboardBtn.addEventListener('click', async () => {
        if (navigator.clipboard && typeof navigator.clipboard.read === 'function') {
          try {
            const clipItems = await navigator.clipboard.read();
            for (const clipItem of clipItems) {
              const imgType = clipItem.types.find((t) => t.startsWith('image/'));
              if (imgType) {
                const blob = await clipItem.getType(imgType);
                const dataUrl = await readFileAsDataURL(blob);
                addOverlayDataUrlToDraft(dataUrl);
                showStatus('已從剪貼簿貼上圖片！', 'success');
                return;
              }
            }
            showStatus('剪貼簿中沒有圖片，請先複製圖片或按「選擇圖片」。', 'info');
            return;
          } catch (err) {
            console.warn('讀取剪貼簿失敗:', err);
          }
        }
        showStatus('請按 Ctrl+V / 長按貼上圖片，或點擊「選擇圖片」。', 'info');
      });
    }

    window.addEventListener('paste', async (e) => {
      if (!pdfPagePasteModal || pdfPagePasteModal.classList.contains('hidden')) return;
      const items = e.clipboardData && e.clipboardData.items;
      if (!items) return;
      for (const it of items) {
        if (it.type && it.type.startsWith('image/')) {
          const file = it.getAsFile();
          if (file) {
            e.preventDefault();
            const dataUrl = await readFileAsDataURL(file);
            addOverlayDataUrlToDraft(dataUrl);
            showStatus('已貼上圖片！', 'success');
            return;
          }
        }
      }
    });

    if (closePdfPasteModalBtn) closePdfPasteModalBtn.addEventListener('click', closePdfPasteModal);
    if (pdfPasteCancelBtn) pdfPasteCancelBtn.addEventListener('click', closePdfPasteModal);
    if (pdfPasteApplyBtn) {
      pdfPasteApplyBtn.addEventListener('click', () => {
        const pdfItem = directPdfFiles.find((f) => f.id === pasteEditorPdfId);
        if (pdfItem && pasteEditorPageIdx >= 0) {
          if (!Array.isArray(pdfItem.pageOverlays)) {
            pdfItem.pageOverlays = new Array(pdfItem.pageCount || 0).fill(null).map(() => []);
          }
          pdfItem.pageOverlays[pasteEditorPageIdx] = pasteEditorDraftOverlays.map((o) => Object.assign({}, o));
          invalidatePdfCache();
          if (activePdfPagesId === pdfItem.id) {
            renderPdfPagesGrid(pdfItem);
          }
          showStatus(`已將 ${pasteEditorDraftOverlays.length} 張貼圖套用至第 ${pasteEditorPageIdx + 1} 頁。`, 'success');
        }
        closePdfPasteModal();
      });
    }

    const pdfPagesGridEl = document.getElementById('pdfPagesGrid');
    const closePdfPagesModalBtn = document.getElementById('closePdfPagesModalBtn');
    const pdfPagesDoneBtn = document.getElementById('pdfPagesDoneBtn');
    const pdfPagesResetAllBtn = document.getElementById('pdfPagesResetAllBtn');

    if (pdfPagesGridEl) {
      pdfPagesGridEl.addEventListener('click', (e) => {
        const moveBtn = e.target.closest('[data-pdf-page-move]');
        if (moveBtn && activePdfPagesId) {
          const spec = String(moveBtn.getAttribute('data-pdf-page-move') || '').split(':');
          const curPos = Number(spec[0]);
          const delta = Number(spec[1]);
          const pdfItem = directPdfFiles.find((f) => f.id === activePdfPagesId);
          if (pdfItem && Array.isArray(pdfItem.pageOrder) && Number.isFinite(curPos) && Number.isFinite(delta)) {
            const targetPos = curPos + delta;
            if (targetPos >= 0 && targetPos < pdfItem.pageOrder.length) {
              const tmp = pdfItem.pageOrder[curPos];
              pdfItem.pageOrder[curPos] = pdfItem.pageOrder[targetPos];
              pdfItem.pageOrder[targetPos] = tmp;
              invalidatePdfCache();
              renderPdfPagesGrid(pdfItem);
            }
          }
          return;
        }
        const pasteBtn = e.target.closest('[data-pdf-page-paste]');
        if (pasteBtn && activePdfPagesId) {
          const pageIdx = Number(pasteBtn.getAttribute('data-pdf-page-paste'));
          if (Number.isFinite(pageIdx) && pageIdx >= 0) {
            openPdfPagePasteModal(activePdfPagesId, pageIdx);
          }
          return;
        }
        const rotBtn = e.target.closest('[data-pdf-page-rotate]');
        if (!rotBtn || !activePdfPagesId) return;
        const pageIdx = Number(rotBtn.getAttribute('data-pdf-page-rotate'));
        const pdfItem = directPdfFiles.find((f) => f.id === activePdfPagesId);
        if (!pdfItem || !Number.isFinite(pageIdx) || pageIdx < 0) return;
        if (!Array.isArray(pdfItem.pageRotations)) {
          pdfItem.pageRotations = new Array(pdfItem.pageCount || 0).fill(0);
        }
        pdfItem.pageRotations[pageIdx] = ((pdfItem.pageRotations[pageIdx] || 0) + 90) % 360;
        invalidatePdfCache();
        renderPdfPagesGrid(pdfItem);
      });
    }
    if (closePdfPagesModalBtn) closePdfPagesModalBtn.addEventListener('click', closePdfPagesModal);
    if (pdfPagesDoneBtn) pdfPagesDoneBtn.addEventListener('click', closePdfPagesModal);
    if (pdfPagesResetAllBtn) {
      pdfPagesResetAllBtn.addEventListener('click', () => {
        if (!activePdfPagesId) return;
        const pdfItem = directPdfFiles.find((f) => f.id === activePdfPagesId);
        if (!pdfItem) return;
        pdfPagesAllCycleIdx = (pdfPagesAllCycleIdx + 1) % pdfPagesAllCycleAngles.length;
        const targetDeg = pdfPagesAllCycleAngles[pdfPagesAllCycleIdx];
        pdfItem.pageRotations = new Array(pdfItem.pageCount || 0).fill(targetDeg);
        syncPdfPagesAllBtnLabel();
        invalidatePdfCache();
        renderPdfPagesGrid(pdfItem);
      });
    }

    imageGrid.addEventListener('click', async (e) => {
      if (e.target.closest('.drag-handle')) return;
      const actionEl = e.target.closest('[data-action]');
      if (!actionEl) return;
      const { action, id } = actionEl.dataset;

      if (action === 'pdf-pages') {
        openPdfPagesModal(id);
        return;
      }

      if (action === 'pdf-move-up' || action === 'pdf-move-down' || action === 'pdf-delete') {
        const pIdx = directPdfFiles.findIndex((f) => f.id === id);
        if (pIdx === -1) return;
        if (action === 'pdf-move-up' && pIdx > 0) {
          const tmp = directPdfFiles[pIdx - 1];
          directPdfFiles[pIdx - 1] = directPdfFiles[pIdx];
          directPdfFiles[pIdx] = tmp;
          invalidatePdfCache();
          renderGrid();
        } else if (action === 'pdf-move-down' && pIdx < directPdfFiles.length - 1) {
          const tmp = directPdfFiles[pIdx + 1];
          directPdfFiles[pIdx + 1] = directPdfFiles[pIdx];
          directPdfFiles[pIdx] = tmp;
          invalidatePdfCache();
          renderGrid();
        } else if (action === 'pdf-delete') {
          directPdfFiles.splice(pIdx, 1);
          invalidatePdfCache();
          renderGrid();
        }
        return;
      }

      const idx = images.findIndex((i) => i.id === id);
      if (idx === -1) return;

      if (action === 'toggle-filter') {
        const item = images[idx];
        const cycle = ['none_bw', 'none', 'bw', 'color_bw', 'color', 'raw'];
        const labels = { none_bw: '原黑', none: '原圖', bw: '黑白', color_bw: '彩黑', color: '彩圖', raw: '原始' };
        const curMode = item.scanFilter || globalScanFilter;
        const nextMode = cycle[(cycle.indexOf(curMode) + 1) % cycle.length];
        item.scanFilter = nextMode;
        item.scanFilterCustom = nextMode !== globalScanFilter;
        try {
          const imgEl = await loadImageElement(item.originalDataUrl);
          const overlayEl = item.drawOverlayDataUrl ? await loadImageElement(item.drawOverlayDataUrl) : null;
          const processed = processImageWithRectAndFilter(
            imgEl,
            item.cropRect,
            nextMode,
            globalBrightness + (item.brightnessOffset || 0),
            globalSharpness,
            getTextBrightnessOffset(),
            overlayEl,
            item.cropQuad || null
          );
          if (processed) {
            item.dataUrl = processed.dataUrl;
            item.width = processed.width;
            item.height = processed.height;
          }
          invalidatePdfCache();
          renderGrid();
          showStatus(
            `第 ${idx + 1} 頁已切換為「${labels[nextMode] || '黑白'}」${item.scanFilterCustom ? '（此頁獨立設定）' : '（已跟隨全域設定）'}。`,
            'info'
          );
        } catch (err) {
          console.error('切換單頁黑白/原圖失敗:', err);
        }
      } else if (action === 'dim') {
        const item = images[idx];
        item.brightnessOffset = item.brightnessOffset === -18 ? 0 : -18;
        const effectiveBrightness = globalBrightness + item.brightnessOffset;
        const mode = item.scanFilter || globalScanFilter;
        try {
          const imgEl = await loadImageElement(item.originalDataUrl);
          const overlayEl = item.drawOverlayDataUrl ? await loadImageElement(item.drawOverlayDataUrl) : null;
          const processed = processImageWithRectAndFilter(imgEl, item.cropRect, mode, effectiveBrightness, globalSharpness, getTextBrightnessOffset(), overlayEl, item.cropQuad || null);
          if (processed) {
            item.dataUrl = processed.dataUrl;
            item.width = processed.width;
            item.height = processed.height;
          }
          invalidatePdfCache();
          renderGrid();
          showStatus(
            item.brightnessOffset === -18
              ? `第 ${idx + 1} 頁亮度已降低 18%（目前 ${effectiveBrightness > 0 ? '+' : ''}${effectiveBrightness}%）。`
              : `第 ${idx + 1} 頁已還原預設亮度。`,
            'info'
          );
        } catch (err) {
          console.error('調整單頁亮度失敗:', err);
        }
      } else if (action === 'move-up') {
        const i = images.findIndex((x) => x.id === id);
        if (i > 0) {
          const t = images[i - 1];
          images[i - 1] = images[i];
          images[i] = t;
          invalidatePdfCache();
          renderGrid();
        }
      } else if (action === 'move-down') {
        const i = images.findIndex((x) => x.id === id);
        if (i >= 0 && i < images.length - 1) {
          const t = images[i + 1];
          images[i + 1] = images[i];
          images[i] = t;
          invalidatePdfCache();
          renderGrid();
        }
      } else if (action === 'copy-photo') {
        const item = images[idx];
        const dataUrlToFileSync = (dataUrl, fileName) => {
          const parts = String(dataUrl || '').split(',');
          if (parts.length < 2) return null;
          const mimeMatch = parts[0].match(/data:([^;]+);base64/i);
          const mime = mimeMatch ? mimeMatch[1] : 'image/jpeg';
          const binStr = atob(parts[1]);
          const len = binStr.length;
          const bytes = new Uint8Array(len);
          for (let k = 0; k < len; k++) bytes[k] = binStr.charCodeAt(k);
          return new File([bytes], fileName, { type: mime });
        };

        try {
          const rot = ((item.rotation || 0) % 360 + 360) % 360;
          const baseName = (typeof getSanitizedFilename === 'function' ? getSanitizedFilename() : 'scan') || 'scan';
          const ext = (item.dataUrl || '').startsWith('data:image/png') ? 'png' : 'jpg';
          const fileName = `${baseName}_p${idx + 1}.${ext}`;

          // Mobile devices: call navigator.share() synchronously before any await so Android/Samsung Internet preserves user gesture!
          if (typeof isMobileDevice !== 'undefined' && isMobileDevice && typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
            let shareFile = null;
            if (rot === 0 && (item.dataUrl || '').startsWith('data:image/')) {
              shareFile = dataUrlToFileSync(item.dataUrl, fileName);
            }
            if (shareFile && (!navigator.canShare || navigator.canShare({ files: [shareFile] }))) {
              try {
                await navigator.share({ files: [shareFile], title: shareFile.name });
                showStatus(`已分享第 ${idx + 1} 頁圖片。`, 'success');
                return;
              } catch (shareErr) {
                if (shareErr && shareErr.name === 'AbortError') return;
              }
            }
          }

          const rotImg = await loadImageWithRotation(item.dataUrl || item.originalDataUrl, rot);
          const c = document.createElement('canvas');
          c.width = rotImg.naturalWidth || item.width || 100;
          c.height = rotImg.naturalHeight || item.height || 100;
          const ctx = c.getContext('2d');
          ctx.drawImage(rotImg, 0, 0, c.width, c.height);

          // Mobile fallback when image was rotated (needed async canvas rotation): prepare File and show tap-to-share toast so gesture is fresh
          if (typeof isMobileDevice !== 'undefined' && isMobileDevice && typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
            const jpgBlob = await new Promise((resolve) => {
              if (c.toBlob) c.toBlob((b) => resolve(b), 'image/jpeg', 0.92);
              else resolve(null);
            });
            c.width = 0;
            c.height = 0;
            if (jpgBlob) {
              const rotFile = new File([jpgBlob], `${baseName}_p${idx + 1}.jpg`, { type: 'image/jpeg' });
              if (!navigator.canShare || navigator.canShare({ files: [rotFile] })) {
                if (statusMessage) {
                  statusMessage.className = 'text-xs font-semibold text-center py-2.5 px-3.5 rounded-xl fixed bottom-24 left-1/2 -translate-x-1/2 z-[70] max-w-sm w-[90%] shadow-lg bg-emerald-600 text-white flex items-center justify-between gap-2';
                  statusMessage.innerHTML = `<span>第 ${idx + 1} 頁圖片已備妥</span><button type="button" id="tapToShareSingleImgBtn" class="px-3 py-1 rounded-lg bg-white text-emerald-800 font-bold text-xs shrink-0">分享 / 傳送</button>`;
                  statusMessage.classList.remove('hidden');
                  const btn = document.getElementById('tapToShareSingleImgBtn');
                  if (btn) {
                    btn.onclick = async () => {
                      statusMessage.classList.add('hidden');
                      try {
                        await navigator.share({ files: [rotFile], title: rotFile.name });
                      } catch (_) {}
                    };
                  }
                  return;
                }
              }
            }
          }

          const pngBlob = await new Promise((resolve) => {
            if (c.toBlob) c.toBlob((b) => resolve(b), 'image/png');
            else resolve(null);
          });
          c.width = 0;
          c.height = 0;

          let copied = false;
          if (pngBlob && navigator.clipboard && typeof ClipboardItem !== 'undefined' && typeof navigator.clipboard.write === 'function') {
            try {
              await navigator.clipboard.write([new ClipboardItem({ 'image/png': pngBlob })]);
              copied = true;
            } catch (_) {}
          }
          if (copied) {
            showStatus(`已複製第 ${idx + 1} 頁已裁切圖片到剪貼簿。`, 'success');
          } else {
            showStatus('此瀏覽器不支援直接複製圖片到剪貼簿，請改用「匯出 JPG」。', 'info');
          }
        } catch (err) {
          console.error('複製／分享圖片失敗:', err);
          showStatus('複製圖片失敗，請再試一次。', 'error');
        }
      } else if (action === 'edit-preview') {
        openCropModal(id);
      } else if (action === 'draw') {
        openDrawModal(id);
      } else if (action === 'crop') {
        openCropModal(id);
      } else if (action === 'rotate') {
        images[idx].rotation = (images[idx].rotation + 90) % 360;
        invalidatePdfCache();
        renderGrid();
      } else if (action === 'delete') {
        images.splice(idx, 1);
        invalidatePdfCache();
        renderGrid();
      }
    });

    // =========================================================================
