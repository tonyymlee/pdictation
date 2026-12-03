    // =========================================================================
    // 互動式矩形裁切視窗（支援手機返回鍵關閉裁切預覽而不離開網站）
    // =========================================================================
    let activeCropId = null;
    let activeCropImg = null;
    let activeCropRect = null;
    let activeCropFilter = 'bw';
    let dragMode = null;
    let dragStartPos = null;
    let dragStartRect = null;

    const cropFilterOrder = ['bw', 'none', 'enhance'];
    const cropFilterLabels = { bw: '黑白', none: '原圖', enhance: '增亮' };
    let cropFrameAction = 'auto'; // 'auto' | 'full'

    function syncCropFilterButtons() {
      if (cropFilterCycleBtn) {
        cropFilterCycleBtn.textContent = cropFilterLabels[activeCropFilter] || '黑白';
      }
      if (cropFrameCycleBtn) {
        cropFrameCycleBtn.textContent = cropFrameAction === 'auto' ? '自動偵測' : '還原全圖';
      }
    }

    if (cropFilterCycleBtn) {
      cropFilterCycleBtn.addEventListener('click', () => {
        const i = cropFilterOrder.indexOf(activeCropFilter);
        activeCropFilter = cropFilterOrder[(i + 1) % cropFilterOrder.length];
        syncCropFilterButtons();
        drawCropEditor(); // 即時預覽濾鏡
      });
    }

    if (cropFrameCycleBtn) {
      cropFrameCycleBtn.addEventListener('click', () => {
        if (!activeCropImg) return;
        if (cropFrameAction === 'auto') {
          const detected = detectDocumentRect(activeCropImg);
          if (detected) {
            activeCropRect = detected;
          } else {
            activeCropRect = { left: 0, top: 0, right: 1, bottom: 1 };
            showStatus('此圖片已是滿版或無明顯邊框，已保留全圖。', 'info');
          }
          cropFrameAction = 'full';
        } else {
          activeCropRect = { left: 0, top: 0, right: 1, bottom: 1 };
          cropFrameAction = 'auto';
        }
        syncCropFilterButtons();
        drawCropEditor();
      });
    }

    function drawCropEditor() {
      if (!activeCropImg || !activeCropRect) return;
      const wrapRect = cropCanvasWrap.getBoundingClientRect();
      const availW = Math.max(200, wrapRect.width - 24);
      const availH = Math.max(200, wrapRect.height - 24);
      const imgRatio = activeCropImg.naturalWidth / activeCropImg.naturalHeight;

      let drawW = availW;
      let drawH = drawW / imgRatio;
      if (drawH > availH) {
        drawH = availH;
        drawW = drawH * imgRatio;
      }

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      cropCanvas.style.width = `${Math.round(drawW)}px`;
      cropCanvas.style.height = `${Math.round(drawH)}px`;
      cropCanvas.width = Math.round(drawW * dpr);
      cropCanvas.height = Math.round(drawH * dpr);

      const ctx = cropCanvas.getContext('2d');
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      // 即時濾鏡預覽
      if (activeCropFilter === 'bw') {
        ctx.filter = 'grayscale(1) contrast(1.12) brightness(1.02)';
      } else if (activeCropFilter === 'enhance') {
        ctx.filter = 'brightness(1.18) contrast(1.12) saturate(1.05)';
      } else {
        ctx.filter = 'none';
      }
      ctx.drawImage(activeCropImg, 0, 0, drawW, drawH);
      ctx.filter = 'none';

      const x0 = activeCropRect.left * drawW;
      const y0 = activeCropRect.top * drawH;
      const x1 = activeCropRect.right * drawW;
      const y1 = activeCropRect.bottom * drawH;
      const rw = x1 - x0;
      const rh = y1 - y0;

      ctx.save();
      ctx.fillStyle = 'rgba(15, 23, 42, 0.58)';
      ctx.beginPath();
      ctx.rect(0, 0, drawW, drawH);
      ctx.rect(x0, y0, rw, rh);
      ctx.fill('evenodd');
      ctx.restore();

      ctx.save();
      ctx.strokeStyle = '#34d399';
      ctx.lineWidth = 2.5;
      ctx.strokeRect(x0, y0, rw, rh);

      ctx.strokeStyle = 'rgba(52, 211, 153, 0.35)';
      ctx.lineWidth = 1;
      for (const t of [1 / 3, 2 / 3]) {
        ctx.beginPath();
        ctx.moveTo(x0 + rw * t, y0);
        ctx.lineTo(x0 + rw * t, y1);
        ctx.stroke();

        ctx.beginPath();
        ctx.moveTo(x0, y0 + rh * t);
        ctx.lineTo(x1, y0 + rh * t);
        ctx.stroke();
      }
      ctx.restore();

      const handles = [
        { key: 'tl', x: x0, y: y0 },
        { key: 'tr', x: x1, y: y0 },
        { key: 'br', x: x1, y: y1 },
        { key: 'bl', x: x0, y: y1 }
      ];

      handles.forEach((h) => {
        const isDragging = dragMode === h.key;
        ctx.save();
        ctx.beginPath();
        ctx.arc(h.x, h.y, isDragging ? 15 : 12, 0, Math.PI * 2);
        ctx.fillStyle = isDragging ? 'rgba(99, 102, 241, 0.95)' : 'rgba(16, 185, 129, 0.92)';
        ctx.fill();
        ctx.lineWidth = 2.5;
        ctx.strokeStyle = '#ffffff';
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(h.x, h.y, 2.5, 0, Math.PI * 2);
        ctx.fillStyle = '#ffffff';
        ctx.fill();
        ctx.restore();
      });
    }

    function setPhotoEditInfo(pageElId, fileElId, itemId) {
      const idx = images.findIndex((i) => i.id === itemId);
      const pageEl = document.getElementById(pageElId);
      const fileEl = document.getElementById(fileElId);
      if (idx === -1) {
        if (pageEl) pageEl.textContent = '';
        if (fileEl) fileEl.textContent = '';
        return;
      }
      const item = images[idx];
      if (pageEl) pageEl.textContent = `（第 ${idx + 1} / ${images.length} 頁）`;
      if (fileEl) {
        const name = (item.name || '未命名').trim();
        const size = (item.width && item.height) ? ` · ${item.width}×${item.height}` : '';
        fileEl.textContent = `${name}${size}`;
      }
    }

    async function openCropModal(itemId) {
      const item = images.find((i) => i.id === itemId);
      if (!item) return;

      setPhotoEditInfo('cropPageInfo', 'cropFileInfo', itemId);

      activeCropId = itemId;
      activeCropFilter = item.scanFilter || globalScanFilter;
      cropFrameAction = 'auto';
      syncCropFilterButtons();

      cropModal.classList.remove('hidden');
      pushHistoryLayer('crop');

      // 預覽含目前旋轉角度
      activeCropImg = await loadImageWithRotation(item.originalDataUrl, item.rotation || 0);

      // 已旋轉預覽時，裁切框以旋轉後影像為準（重新偵測較合理）
      if (item.cropRect && !(item.rotation % 360)) {
        activeCropRect = { ...item.cropRect };
      } else {
        const detected = detectDocumentRect(activeCropImg);
        activeCropRect = detected || { left: 0.02, top: 0.02, right: 0.98, bottom: 0.98 };
      }

      requestAnimationFrame(drawCropEditor);
    }

    function closeCropModal(fromPopstate = false) {
      closeModalByLayer('crop', fromPopstate);
    }

    function getPointerNormPos(e) {
      const rect = cropCanvas.getBoundingClientRect();
      const x = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
      const y = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
      return { x, y, px: e.clientX - rect.left, py: e.clientY - rect.top, w: rect.width, h: rect.height };
    }

    cropCanvas.addEventListener('pointerdown', (e) => {
      if (!activeCropRect) return;
      const pos = getPointerNormPos(e);
      const handles = [
        { key: 'tl', x: activeCropRect.left * pos.w, y: activeCropRect.top * pos.h },
        { key: 'tr', x: activeCropRect.right * pos.w, y: activeCropRect.top * pos.h },
        { key: 'br', x: activeCropRect.right * pos.w, y: activeCropRect.bottom * pos.h },
        { key: 'bl', x: activeCropRect.left * pos.w, y: activeCropRect.bottom * pos.h }
      ];

      let closest = null;
      let minDist = 42;
      for (const h of handles) {
        const d = Math.hypot(h.x - pos.px, h.y - pos.py);
        if (d < minDist) {
          minDist = d;
          closest = h.key;
        }
      }

      if (closest) {
        dragMode = closest;
      } else if (
        pos.x >= activeCropRect.left && pos.x <= activeCropRect.right &&
        pos.y >= activeCropRect.top && pos.y <= activeCropRect.bottom
      ) {
        dragMode = 'move';
        dragStartPos = { x: pos.x, y: pos.y };
        dragStartRect = { ...activeCropRect };
      }

      if (dragMode) {
        cropCanvas.setPointerCapture(e.pointerId);
        drawCropEditor();
      }
    });

    cropCanvas.addEventListener('pointermove', (e) => {
      if (!dragMode || !activeCropRect) return;
      const pos = getPointerNormPos(e);
      const minSize = 0.08;

      if (dragMode === 'tl') {
        activeCropRect.left = Math.min(pos.x, activeCropRect.right - minSize);
        activeCropRect.top = Math.min(pos.y, activeCropRect.bottom - minSize);
      } else if (dragMode === 'tr') {
        activeCropRect.right = Math.max(pos.x, activeCropRect.left + minSize);
        activeCropRect.top = Math.min(pos.y, activeCropRect.bottom - minSize);
      } else if (dragMode === 'br') {
        activeCropRect.right = Math.max(pos.x, activeCropRect.left + minSize);
        activeCropRect.bottom = Math.max(pos.y, activeCropRect.top + minSize);
      } else if (dragMode === 'bl') {
        activeCropRect.left = Math.min(pos.x, activeCropRect.right - minSize);
        activeCropRect.bottom = Math.max(pos.y, activeCropRect.top + minSize);
      } else if (dragMode === 'move' && dragStartPos && dragStartRect) {
        const dx = pos.x - dragStartPos.x;
        const dy = pos.y - dragStartPos.y;
        const rw = dragStartRect.right - dragStartRect.left;
        const rh = dragStartRect.bottom - dragStartRect.top;
        const newLeft = Math.max(0, Math.min(1 - rw, dragStartRect.left + dx));
        const newTop = Math.max(0, Math.min(1 - rh, dragStartRect.top + dy));
        activeCropRect = {
          left: newLeft,
          top: newTop,
          right: newLeft + rw,
          bottom: newTop + rh
        };
      }

      drawCropEditor();
    });

    cropCanvas.addEventListener('pointerup', (e) => {
      if (dragMode) {
        dragMode = null;
        try { cropCanvas.releasePointerCapture(e.pointerId); } catch (_) {}
        drawCropEditor();
      }
    });

    cropCanvas.addEventListener('pointercancel', () => {
      dragMode = null;
      drawCropEditor();
    });

    window.addEventListener('resize', () => {
      if (!cropModal.classList.contains('hidden')) drawCropEditor();
      if (!liveCameraModal.classList.contains('hidden')) syncLiveA4Frame();
    });

    closeCropModalBtn.addEventListener('click', () => closeCropModal(false));

    // Esc 鍵關閉相機、裁切、分享、相簿或離開確認視窗
    document.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape') return;
      if (exitConfirmOpen) {
        hideExitConfirm();
        armBackTrap();
      } else if (!liveCameraModal.classList.contains('hidden')) {
        closeLiveCameraModal();
      } else if (!cropModal.classList.contains('hidden')) {
        closeCropModal(false);
      } else if (drawModal && !drawModal.classList.contains('hidden')) {
        closeDrawModal(false);
      } else if (!galleryModal.classList.contains('hidden')) {
        closeGalleryModal();
      }
    });

    if (cropApplyBtn) cropApplyBtn.addEventListener('click', () => {
      if (!activeCropId || !activeCropImg || !activeCropRect) return;
      const idx = images.findIndex((i) => i.id === activeCropId);
      if (idx === -1) return;

      const isFullFrame =
        activeCropRect.left <= 0.005 &&
        activeCropRect.top <= 0.005 &&
        activeCropRect.right >= 0.995 &&
        activeCropRect.bottom >= 0.995;

      const cropRectToUse = isFullFrame ? null : { ...activeCropRect };
      // activeCropImg 已含旋轉預覽，直接處理後寫回
      const processed = processImageWithRectAndFilter(
        activeCropImg,
        cropRectToUse,
        activeCropFilter,
        globalBrightness + (images[idx].brightnessOffset || 0),
        globalSharpness,
        getTextBrightnessOffset()
      );

      if (processed) {
        images[idx].dataUrl = processed.dataUrl;
        images[idx].width = processed.width;
        images[idx].height = processed.height;
        images[idx].scanFilter = activeCropFilter;
        images[idx].isCropped = !isFullFrame;
        // 旋轉已燒進 activeCropImg.src（未套濾鏡的原色底圖），保留 cropRect 讓之後切換「原圖 / 黑白」仍可套用裁切框！
        images[idx].rotation = 0;
        images[idx].cropRect = cropRectToUse;
        if (activeCropImg.src) {
          images[idx].originalDataUrl = activeCropImg.src;
        }
      }

      invalidatePdfCache();
      renderGrid();
      closeCropModal(false);
      showStatus('已更新矩形裁切與掃描效果。', 'success');
    });

    // =========================================================================
    // 畫筆／橡皮擦（塗白遮蓋、標記），套用後寫回該頁 dataUrl
    // =========================================================================
    let drawActiveId = null;
    let drawBaseImg = null;
    let drawTool = 'eraser'; // 預設橡皮擦（塗白）
    let drawColor = '#000000';
    let drawBrush = 16;
    let drawPainting = false;
    let drawLastX = 0;
    let drawLastY = 0;
    let drawUndoStack = [];
    const DRAW_UNDO_MAX = 12;

    function syncDrawToolUI() {
      document.querySelectorAll('.draw-tool-btn').forEach((btn) => {
        const on = btn.getAttribute('data-draw-tool') === drawTool;
        btn.className = on
          ? 'draw-tool-btn touch-btn px-3 py-1.5 rounded-xl text-xs font-bold border border-cyan-400 bg-cyan-400 text-slate-900'
          : 'draw-tool-btn touch-btn px-3 py-1.5 rounded-xl text-xs font-bold border border-slate-600 bg-slate-800 text-slate-200';
      });
      // 畫筆與文字可用顏色
      const colorOn = drawTool === 'pen' || drawTool === 'text';
      if (drawColorRow) {
        drawColorRow.style.opacity = colorOn ? '1' : '0.35';
        drawColorRow.style.pointerEvents = colorOn ? 'auto' : 'none';
      }
      const textRow = document.getElementById('drawTextRow');
      if (textRow) {
        textRow.classList.toggle('hidden', drawTool !== 'text');
      }
      if (drawCanvas) {
        drawCanvas.style.cursor = drawTool === 'text' ? 'text' : 'crosshair';
      }
    }

    function hslToHex(h, s, l) {
      s /= 100; l /= 100;
      const c = (1 - Math.abs(2 * l - 1)) * s;
      const x = c * (1 - Math.abs((h / 60) % 2 - 1));
      const m = l - c / 2;
      let r = 0, g = 0, b = 0;
      if (h < 60) { r = c; g = x; }
      else if (h < 120) { r = x; g = c; }
      else if (h < 180) { g = c; b = x; }
      else if (h < 240) { g = x; b = c; }
      else if (h < 300) { r = x; b = c; }
      else { r = c; b = x; }
      const to = (n) => Math.round((n + m) * 255).toString(16).padStart(2, '0');
      return `#${to(r)}${to(g)}${to(b)}`;
    }

    function updateDrawColorFromSliders() {
      const h = Number(drawHueSlider && drawHueSlider.value) || 0;
      const l = Number(drawLightSlider && drawLightSlider.value);
      const light = Number.isFinite(l) ? l : 0;
      // 明度 0 = 黑；中間用高彩度；100 = 白
      const sat = light <= 0 || light >= 100 ? 0 : 100;
      drawColor = hslToHex(h, sat, light);
      if (drawColorPreview) drawColorPreview.style.background = drawColor;
      if (drawColorHex) drawColorHex.textContent = drawColor;
      if (drawColorPicker) drawColorPicker.value = drawColor;
      if (drawLightVal) drawLightVal.textContent = `${light}%`;
      if (activeTextBox) activeTextBox.style.color = drawColor;
    }

    function syncDrawColorUI() {
      updateDrawColorFromSliders();
    }

    let drawExistingOverlayImg = null;

    function pushDrawUndo() {
      if (!drawCanvas) return;
      try {
        drawUndoStack.push(drawCanvas.toDataURL('image/png'));
        if (drawUndoStack.length > DRAW_UNDO_MAX) drawUndoStack.shift();
      } catch (_) {}
    }

    function fitDrawCanvas(clearInk = false) {
      if (!drawBaseImg || !drawCanvas || !drawCanvasWrap) return;
      const wrap = drawCanvasWrap.getBoundingClientRect();
      const availW = Math.max(180, wrap.width - 12);
      const availH = Math.max(180, wrap.height - 12);
      const ratio = drawBaseImg.naturalWidth / drawBaseImg.naturalHeight;
      let w = availW;
      let h = w / ratio;
      if (h > availH) {
        h = availH;
        w = h * ratio;
      }
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      if (drawBgCanvas) {
        drawBgCanvas.style.width = `${Math.round(w)}px`;
        drawBgCanvas.style.height = `${Math.round(h)}px`;
        drawBgCanvas.width = Math.round(w * dpr);
        drawBgCanvas.height = Math.round(h * dpr);
        const bgCtx = drawBgCanvas.getContext('2d');
        bgCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
        bgCtx.fillStyle = '#ffffff';
        bgCtx.fillRect(0, 0, w, h);
        bgCtx.drawImage(drawBaseImg, 0, 0, w, h);
      }

      drawCanvas.style.width = `${Math.round(w)}px`;
      drawCanvas.style.height = `${Math.round(h)}px`;
      drawCanvas.width = Math.round(w * dpr);
      drawCanvas.height = Math.round(h * dpr);
      const ctx = drawCanvas.getContext('2d');
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);
      if (!clearInk && drawExistingOverlayImg) {
        ctx.drawImage(drawExistingOverlayImg, 0, 0, w, h);
      }
    }

    async function openDrawModal(itemId) {
      const item = images.find((i) => i.id === itemId);
      if (!item || !drawModal) return;
      setPhotoEditInfo('drawPageInfo', 'drawFileInfo', itemId);
      drawActiveId = itemId;
      drawTool = 'eraser';
      drawBrush = Number(drawBrushSize && drawBrushSize.value) || 16;
      drawUndoStack = [];
      clearDrawTextOverlays();
      syncDrawToolUI();
      syncDrawColorUI();
      if (drawBrushSizeVal) drawBrushSizeVal.textContent = String(drawBrush);

      // 載入未含塗鴉的底圖 + 既有塗鴉透明層（若有）
      const rot = item.rotation || 0;
      const origRotImg = await loadImageWithRotation(item.originalDataUrl, rot);
      const baseProcessed = processImageWithRectAndFilter(
        origRotImg,
        rot ? null : item.cropRect,
        item.scanFilter || globalScanFilter,
        globalBrightness + (item.brightnessOffset || 0),
        globalSharpness,
        getTextBrightnessOffset(),
        null
      );
      drawBaseImg = await loadImageElement(baseProcessed ? baseProcessed.dataUrl : item.dataUrl);
      drawExistingOverlayImg = item.drawOverlayDataUrl ? await loadImageWithRotation(item.drawOverlayDataUrl, rot) : null;

      drawModal.classList.remove('hidden');
      pushHistoryLayer('draw');
      requestAnimationFrame(() => {
        fitDrawCanvas(false);
        pushDrawUndo();
      });
    }

    function closeDrawModal(fromPopstate = false) {
      closeModalByLayer('draw', fromPopstate);
    }

    function getDrawPos(e) {
      const rect = drawCanvas.getBoundingClientRect();
      const clientX = e.touches ? e.touches[0].clientX : e.clientX;
      const clientY = e.touches ? e.touches[0].clientY : e.clientY;
      return {
        x: clientX - rect.left,
        y: clientY - rect.top
      };
    }

    function drawStroke(x0, y0, x1, y1) {
      const ctx = drawCanvas.getContext('2d');
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.lineWidth = drawBrush;
      if (drawTool === 'eraser') {
        ctx.globalCompositeOperation = 'source-over';
        ctx.strokeStyle = '#ffffff';
      } else {
        ctx.globalCompositeOperation = 'source-over';
        ctx.strokeStyle = drawColor;
      }
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.lineTo(x1, y1);
      ctx.stroke();
    }

    const drawTextOverlay = document.getElementById('drawTextOverlay');
    const drawStage = document.getElementById('drawStage');
    let activeTextBox = null;

    function clearDrawTextOverlays() {
      if (drawTextOverlay) drawTextOverlay.innerHTML = '';
      activeTextBox = null;
    }

    function commitAllTextBoxesToCanvas() {
      if (!drawCanvas || !drawTextOverlay) return;
      const boxes = Array.from(drawTextOverlay.querySelectorAll('.draw-text-box'));
      if (boxes.length === 0) return;
      pushDrawUndo();
      const canvasRect = drawCanvas.getBoundingClientRect();
      const ctx = drawCanvas.getContext('2d');
      boxes.forEach((box) => {
        const content = (box.innerText || '').replace(/\u00a0/g, ' ').trim();
        if (!content) return;
        const br = box.getBoundingClientRect();
        const x = br.left - canvasRect.left + 8; // padding
        const y = br.top - canvasRect.top + 6;
        const fontSize = parseFloat(box.style.fontSize) || Math.max(12, Math.round(drawBrush * 1.4));
        const color = box.style.color || drawColor || '#000000';
        ctx.save();
        ctx.globalCompositeOperation = 'source-over';
        ctx.font = `bold ${fontSize}px "Noto Sans TC", "Inter", sans-serif`;
        ctx.textBaseline = 'top';
        ctx.lineJoin = 'round';
        const lines = content.split('\n');
        const lineH = fontSize * 1.25;
        lines.forEach((line, i) => {
          const ly = y + i * lineH;
          ctx.lineWidth = Math.max(2, fontSize * 0.12);
          ctx.strokeStyle = 'rgba(255,255,255,0.9)';
          ctx.strokeText(line, x, ly);
          ctx.fillStyle = color;
          ctx.fillText(line, x, ly);
        });
        ctx.restore();
      });
      clearDrawTextOverlays();
    }

    function createTextBoxAt(x, y) {
      if (!drawTextOverlay) return;
      // 先提交上一個未完成的文字框
      if (drawTextOverlay.querySelector('.draw-text-wrap')) {
        commitAllTextBoxesToCanvas();
      }

      let fontSize = Math.max(14, Math.round(drawBrush * 1.5));
      const wrap = document.createElement('div');
      wrap.className = 'draw-text-wrap';
      wrap.style.cssText = [
        'position:absolute',
        `left:${Math.max(0, x)}px`,
        `top:${Math.max(0, y)}px`,
        'pointer-events:auto',
        'z-index:5'
      ].join(';');

      const box = document.createElement('div');
      box.className = 'draw-text-box';
      box.contentEditable = 'true';
      box.spellcheck = false;
      box.setAttribute('data-placeholder', '輸入文字');
      box.style.cssText = [
        `font-size:${fontSize}px`,
        'font-weight:700',
        'font-family:"Noto Sans TC",Inter,sans-serif',
        `color:${drawColor || '#000000'}`,
        'line-height:1.25',
        'min-width:3em',
        'min-height:1.2em',
        'max-width:70vw',
        'padding:6px 8px',
        'margin:0',
        'border:2px solid #3b82f6',
        'border-radius:4px',
        'background:rgba(255,255,255,0.2)',
        'outline:none',
        'white-space:pre-wrap',
        'word-break:break-word',
        'cursor:text',
        'user-select:text',
        '-webkit-user-select:text'
      ].join(';');

      // 左上：拖曳移動
      const moveHandle = document.createElement('div');
      moveHandle.className = 'draw-text-move';
      moveHandle.title = '拖曳移動';
      moveHandle.style.cssText = 'position:absolute;left:-10px;top:-10px;width:20px;height:20px;border-radius:999px;background:#3b82f6;border:2px solid #fff;cursor:grab;touch-action:none;z-index:7;';
      moveHandle.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        e.stopPropagation();
        const startX = e.clientX;
        const startY = e.clientY;
        const origL = parseFloat(wrap.style.left) || 0;
        const origT = parseFloat(wrap.style.top) || 0;
        const onMove = (ev) => {
          wrap.style.left = `${Math.max(0, origL + (ev.clientX - startX))}px`;
          wrap.style.top = `${Math.max(0, origT + (ev.clientY - startY))}px`;
        };
        const onUp = () => {
          window.removeEventListener('pointermove', onMove);
          window.removeEventListener('pointerup', onUp);
        };
        window.addEventListener('pointermove', onMove);
        window.addEventListener('pointerup', onUp);
      });

      // 右下：拖曳縮放字級（像截圖的角落把手）
      const resizeHandle = document.createElement('div');
      resizeHandle.className = 'draw-text-handle';
      resizeHandle.title = '拖曳調整大小';
      resizeHandle.innerHTML = '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.5"><path d="M21 15v6h-6M21 21L14 14M3 9V3h6M3 3l7 7"/></svg>';
      resizeHandle.style.cssText = 'position:absolute;right:-12px;bottom:-12px;width:24px;height:24px;border-radius:999px;background:#3b82f6;border:2px solid #fff;cursor:nwse-resize;touch-action:none;z-index:7;display:flex;align-items:center;justify-content:center;';
      resizeHandle.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        e.stopPropagation();
        const startX = e.clientX;
        const startY = e.clientY;
        const startSize = parseFloat(box.style.fontSize) || fontSize;
        const onMove = (ev) => {
          // 向右下拖 = 放大；向左上 = 縮小
          const delta = ((ev.clientX - startX) + (ev.clientY - startY)) / 2;
          const next = Math.max(12, Math.min(120, Math.round(startSize + delta * 0.35)));
          fontSize = next;
          box.style.fontSize = `${next}px`;
          if (drawBrushSize) {
            // 粗細滑桿同步大約值
            const approx = Math.round(next / 1.5);
            if (approx >= 4 && approx <= 80) {
              drawBrush = approx;
              drawBrushSize.value = String(approx);
              if (drawBrushSizeVal) drawBrushSizeVal.textContent = String(approx);
            }
          }
        };
        const onUp = () => {
          window.removeEventListener('pointermove', onMove);
          window.removeEventListener('pointerup', onUp);
        };
        window.addEventListener('pointermove', onMove);
        window.addEventListener('pointerup', onUp);
      });

      wrap.appendChild(box);
      wrap.appendChild(moveHandle);
      wrap.appendChild(resizeHandle);
      drawTextOverlay.appendChild(wrap);
      activeTextBox = box;

      setTimeout(() => {
        box.focus();
        const sel = window.getSelection();
        const range = document.createRange();
        range.selectNodeContents(box);
        range.collapse(false);
        sel.removeAllRanges();
        sel.addRange(range);
      }, 40);
    }

    function onDrawStart(e) {
      if (!drawCanvas || drawModal.classList.contains('hidden')) return;
      // 點在文字框／把手上則不處理畫布
      if (e.target && e.target.closest && e.target.closest('.draw-text-wrap')) return;
      e.preventDefault();
      const p = getDrawPos(e);
      if (drawTool === 'text') {
        createTextBoxAt(p.x, p.y);
        drawPainting = false;
        return;
      }
      // 切換其他工具前先把文字燒進畫布
      if (drawTextOverlay && drawTextOverlay.querySelector('.draw-text-box')) {
        commitAllTextBoxesToCanvas();
      }
      pushDrawUndo();
      drawPainting = true;
      drawLastX = p.x;
      drawLastY = p.y;
      drawStroke(p.x, p.y, p.x + 0.01, p.y + 0.01);
    }

    function onDrawMove(e) {
      if (!drawPainting) return;
      e.preventDefault();
      const p = getDrawPos(e);
      drawStroke(drawLastX, drawLastY, p.x, p.y);
      drawLastX = p.x;
      drawLastY = p.y;
    }

    function onDrawEnd(e) {
      if (!drawPainting) return;
      e.preventDefault();
      drawPainting = false;
    }

    if (drawCanvas) {
      drawCanvas.addEventListener('pointerdown', onDrawStart);
      drawCanvas.addEventListener('pointermove', onDrawMove);
      drawCanvas.addEventListener('pointerup', onDrawEnd);
      drawCanvas.addEventListener('pointercancel', onDrawEnd);
      drawCanvas.addEventListener('pointerleave', onDrawEnd);
    }

    document.querySelectorAll('.draw-tool-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        drawTool = btn.getAttribute('data-draw-tool') || 'pen';
        syncDrawToolUI();
      });
    });

    const drawHueSlider = document.getElementById('drawHueSlider');
    const drawLightSlider = document.getElementById('drawLightSlider');
    const drawLightVal = document.getElementById('drawLightVal');
    const drawColorPicker = document.getElementById('drawColorPicker');
    const drawColorPreview = document.getElementById('drawColorPreview');
    const drawColorHex = document.getElementById('drawColorHex');

    function onDrawColorSliderInput() {
      if (drawTool !== 'text') drawTool = 'pen';
      syncDrawToolUI();
      updateDrawColorFromSliders();
    }

    if (drawHueSlider) drawHueSlider.addEventListener('input', onDrawColorSliderInput);
    if (drawLightSlider) drawLightSlider.addEventListener('input', onDrawColorSliderInput);
    if (drawColorPicker) {
      drawColorPicker.addEventListener('input', () => {
        drawColor = drawColorPicker.value || '#000000';
        if (drawTool !== 'text') drawTool = 'pen';
        syncDrawToolUI();
        if (drawColorPreview) drawColorPreview.style.background = drawColor;
        if (drawColorHex) drawColorHex.textContent = drawColor;
      });
    }

    if (drawBrushSize) {
      drawBrushSize.addEventListener('input', () => {
        drawBrush = Number(drawBrushSize.value) || 16;
        if (drawBrushSizeVal) drawBrushSizeVal.textContent = String(drawBrush);
        if (activeTextBox) {
          activeTextBox.style.fontSize = `${Math.max(14, Math.round(drawBrush * 1.5))}px`;
        }
      });
    }

    // 完成目前文字框 → 燒進畫布
    const drawTextCommitBtn = document.getElementById('drawTextCommitBtn');
    if (drawTextCommitBtn) {
      drawTextCommitBtn.addEventListener('click', () => {
        commitAllTextBoxesToCanvas();
        showStatus('文字已寫入照片。', 'success');
      });
    }

    if (drawUndoBtn) {
      drawUndoBtn.addEventListener('click', () => {
        if (drawUndoStack.length < 2) return;
        drawUndoStack.pop();
        const prev = drawUndoStack[drawUndoStack.length - 1];
        const img = new Image();
        img.onload = () => {
          const rect = drawCanvas.getBoundingClientRect();
          const dpr = Math.min(window.devicePixelRatio || 1, 2);
          const ctx = drawCanvas.getContext('2d');
          ctx.setTransform(1, 0, 0, 1, 0, 0);
          ctx.clearRect(0, 0, drawCanvas.width, drawCanvas.height);
          ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
          ctx.drawImage(img, 0, 0, rect.width, rect.height);
        };
        img.src = prev;
      });
    }

    if (drawClearBtn) {
      drawClearBtn.addEventListener('click', () => {
        if (!drawBaseImg) return;
        clearDrawTextOverlays();
        drawExistingOverlayImg = null;
        pushDrawUndo();
        fitDrawCanvas(true);
      });
    }

    if (closeDrawModalBtn) closeDrawModalBtn.addEventListener('click', () => closeDrawModal(false));
    if (drawCancelBtn) drawCancelBtn.addEventListener('click', () => closeDrawModal(false));

    if (drawApplyBtn) {
      drawApplyBtn.addEventListener('click', async () => {
        if (!drawActiveId || !drawCanvas) return;
        const idx = images.findIndex((i) => i.id === drawActiveId);
        if (idx === -1) return;
        try {
          commitAllTextBoxesToCanvas();
          const overlayDataUrl = drawCanvas.toDataURL('image/png');
          const rot = images[idx].rotation || 0;
          const origRotImg = await loadImageWithRotation(images[idx].originalDataUrl, rot);
          if (rot) {
            images[idx].originalDataUrl = origRotImg.src;
            images[idx].cropRect = null;
            images[idx].rotation = 0;
          }
          images[idx].drawOverlayDataUrl = overlayDataUrl;
          const overlayEl = await loadImageElement(overlayDataUrl);
          const processed = processImageWithRectAndFilter(
            origRotImg,
            images[idx].cropRect,
            images[idx].scanFilter || globalScanFilter,
            globalBrightness + (images[idx].brightnessOffset || 0),
            globalSharpness,
            getTextBrightnessOffset(),
            overlayEl
          );
          if (processed) {
            images[idx].dataUrl = processed.dataUrl;
            images[idx].width = processed.width;
            images[idx].height = processed.height;
          }
          invalidatePdfCache();
          renderGrid();
          closeDrawModal(false);
          showStatus('已套用畫筆／橡皮擦到此頁。', 'success');
        } catch (err) {
          console.error(err);
          showStatus('套用失敗，請再試一次。', 'error');
        }
      });
    }

    window.addEventListener('resize', () => {
      if (drawModal && !drawModal.classList.contains('hidden') && drawBaseImg) {
        // 視窗改變時重繪基底（不保留未套用筆跡，避免錯位）
        fitDrawCanvas();
      }
    });


    pageSizeSelect.addEventListener('change', () => {
      syncCycleButtonsUI();
      invalidatePdfCache();
    });

    // =========================================================================
    // 拖曳排序
    // =========================================================================
    function initSortable() {
      if (sortableInstance) sortableInstance.destroy();
      sortableInstance = new Sortable(imageGrid, {
        animation: 180,
        draggable: '.page-card',
        handle: '.drag-handle',
        ghostClass: 'sortable-ghost',
        chosenClass: 'sortable-chosen',
        dragClass: 'sortable-drag',
        // 手機上用 fallback 才能穩定拖曳
        forceFallback: true,
        fallbackOnBody: true,
        fallbackTolerance: 4,
        fallbackClass: 'sortable-fallback',
        delay: 120,
        delayOnTouchOnly: true,
        touchStartThreshold: 5,
        preventOnFilter: false,
        onEnd: function (evt) {
          const oldIndex = evt.oldIndex;
          const newIndex = evt.newIndex;
          if (oldIndex !== undefined && newIndex !== undefined && oldIndex !== newIndex) {
            const [moved] = images.splice(oldIndex, 1);
            images.splice(newIndex, 0, moved);
            invalidatePdfCache();
            renderGrid();
          }
        }
      });
    }

