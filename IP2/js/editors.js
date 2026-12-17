    // =========================================================================
    // 互動式矩形／四邊形透視裁切視窗（支援手機返回鍵關閉裁切預覽而不離開網站）
    // =========================================================================
    let activeCropId = null;
    let activeCropImg = null;
    let activeCropQuad = null; // { tl:{x,y}, tr:{x,y}, br:{x,y}, bl:{x,y} }
    let activeCropFilter = 'bw';
    let dragMode = null;
    let dragStartPos = null;
    let dragStartQuad = null;
    let cropDraftOverlays = []; // [{ id, img, dataUrl, xPct, yPct, wPct, rotDeg }]
    let cropSelectedOverlayId = null;
    let cropOverlayDrag = null; // { id, startX, startY, origXPct, origYPct }

    const cropFilterOrder = ['none_bw', 'none', 'bw', 'color_bw', 'color', 'raw', 'enhance'];
    const cropFilterLabels = { none_bw: '原黑', none: '原圖', bw: '黑白', color_bw: '彩黑', color: '彩圖', raw: '原始', enhance: '增亮' };
    let cropFrameAction = 'auto'; // 'auto' | 'full'

    function getFullQuad() {
      return {
        tl: { x: 0, y: 0 },
        tr: { x: 1, y: 0 },
        br: { x: 1, y: 1 },
        bl: { x: 0, y: 1 }
      };
    }

    function cloneQuad(q) {
      return {
        tl: { x: q.tl.x, y: q.tl.y },
        tr: { x: q.tr.x, y: q.tr.y },
        br: { x: q.br.x, y: q.br.y },
        bl: { x: q.bl.x, y: q.bl.y }
      };
    }

    function pointInQuad(px, py, q) {
      const pts = [q.tl, q.tr, q.br, q.bl];
      let inside = false;
      for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
        const xi = pts[i].x, yi = pts[i].y;
        const xj = pts[j].x, yj = pts[j].y;
        const intersect = ((yi > py) !== (yj > py)) &&
          (px < (xj - xi) * (py - yi) / ((yj - yi) || 1e-12) + xi);
        if (intersect) inside = !inside;
      }
      return inside;
    }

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
          let detectedQuad = null;
          if (perspectiveCorrectEnabled && typeof detectDocumentQuad === 'function') {
            detectedQuad = detectDocumentQuad(activeCropImg);
          }
          if (!detectedQuad) {
            const detected = detectDocumentRect(activeCropImg);
            if (detected) detectedQuad = rectToQuad(detected);
          }
          if (detectedQuad) {
            activeCropQuad = detectedQuad;
          } else {
            activeCropQuad = getFullQuad();
            showStatus('此圖片已是滿版或無明顯邊框，已保留全圖。', 'info');
          }
          cropFrameAction = 'full';
        } else {
          activeCropQuad = getFullQuad();
          cropFrameAction = 'auto';
        }
        syncCropFilterButtons();
        drawCropEditor();
      });
    }

    function drawCropEditor() {
      if (!activeCropImg || !activeCropQuad) return;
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
      cropCanvas.style.touchAction = 'none';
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

      // 若有手繪塗鴉層，先於編輯畫布預覽顯示
      const curEditItem = images.find((i) => i.id === activeCropId);
      if (curEditItem && curEditItem.rawDrawOverlayImg) {
        ctx.drawImage(curEditItem.rawDrawOverlayImg, 0, 0, drawW, drawH);
      }

      // 繪製貼圖圖層（直接在貼圖上顯示旋轉與縮放圓形按鈕）
      if (Array.isArray(cropDraftOverlays) && cropDraftOverlays.length > 0) {
        for (const ov of cropDraftOverlays) {
          if (!ov || !ov.img) continue;
          const ow = drawW * ((Number(ov.wPct) || 35) / 100);
          const aspect = (ov.img.naturalHeight || 1) / Math.max(1, ov.img.naturalWidth || 1);
          const oh = ow * aspect;
          const ox = drawW * ((Number(ov.xPct) || 25) / 100);
          const oy = drawH * ((Number(ov.yPct) || 25) / 100);
          const cx = ox + ow / 2;
          const cy = oy + oh / 2;
          const deg = Number(ov.rotDeg) || 0;
          const isSel = ov.id === cropSelectedOverlayId;

          ctx.save();
          ctx.translate(cx, cy);
          if (deg !== 0) ctx.rotate((deg * Math.PI) / 180);
          ctx.drawImage(ov.img, -ow / 2, -oh / 2, ow, oh);

          if (isSel) {
            // 外框
            ctx.strokeStyle = '#22d3ee';
            ctx.lineWidth = 2.5;
            ctx.strokeRect(-ow / 2, -oh / 2, ow, oh);

            // 上方正中旋轉按鈕（琥珀色圓鈕）
            const rotKnobY = -oh / 2 - 22;
            ctx.strokeStyle = '#f59e0b';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(0, -oh / 2);
            ctx.lineTo(0, rotKnobY);
            ctx.stroke();

            ctx.beginPath();
            ctx.arc(0, rotKnobY, 12, 0, Math.PI * 2);
            ctx.fillStyle = '#f59e0b';
            ctx.fill();
            ctx.lineWidth = 2;
            ctx.strokeStyle = '#ffffff';
            ctx.stroke();

            // 旋轉箭頭圖示
            ctx.strokeStyle = '#0f172a';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.arc(0, rotKnobY, 5.2, -Math.PI * 0.75, Math.PI * 0.65);
            ctx.stroke();
            ctx.beginPath();
            ctx.moveTo(3.5, rotKnobY - 5.5);
            ctx.lineTo(5.8, rotKnobY - 2.5);
            ctx.lineTo(2.4, rotKnobY - 2.2);
            ctx.stroke();

            // 右下角調整大小按鈕（青藍色圓鈕）
            const resKnobX = ow / 2;
            const resKnobY = oh / 2;
            ctx.beginPath();
            ctx.arc(resKnobX, resKnobY, 12, 0, Math.PI * 2);
            ctx.fillStyle = '#06b6d4';
            ctx.fill();
            ctx.lineWidth = 2;
            ctx.strokeStyle = '#ffffff';
            ctx.stroke();

            // 雙向縮放斜箭頭圖示
            ctx.strokeStyle = '#0f172a';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(resKnobX - 4.5, resKnobY - 4.5);
            ctx.lineTo(resKnobX + 4.5, resKnobY + 4.5);
            ctx.moveTo(resKnobX + 1.2, resKnobY + 4.5);
            ctx.lineTo(resKnobX + 4.5, resKnobY + 4.5);
            ctx.lineTo(resKnobX + 4.5, resKnobY + 1.2);
            ctx.moveTo(resKnobX - 1.2, resKnobY - 4.5);
            ctx.lineTo(resKnobX - 4.5, resKnobY - 4.5);
            ctx.lineTo(resKnobX - 4.5, resKnobY - 1.2);
            ctx.stroke();
          }
          ctx.restore();
        }
      }

      const tl = { x: activeCropQuad.tl.x * drawW, y: activeCropQuad.tl.y * drawH };
      const tr = { x: activeCropQuad.tr.x * drawW, y: activeCropQuad.tr.y * drawH };
      const br = { x: activeCropQuad.br.x * drawW, y: activeCropQuad.br.y * drawH };
      const bl = { x: activeCropQuad.bl.x * drawW, y: activeCropQuad.bl.y * drawH };

      ctx.save();
      ctx.fillStyle = 'rgba(15, 23, 42, 0.58)';
      ctx.beginPath();
      ctx.rect(0, 0, drawW, drawH);
      ctx.moveTo(tl.x, tl.y);
      ctx.lineTo(tr.x, tr.y);
      ctx.lineTo(br.x, br.y);
      ctx.lineTo(bl.x, bl.y);
      ctx.closePath();
      ctx.fill('evenodd');
      ctx.restore();

      ctx.save();
      ctx.strokeStyle = '#34d399';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(tl.x, tl.y);
      ctx.lineTo(tr.x, tr.y);
      ctx.lineTo(br.x, br.y);
      ctx.lineTo(bl.x, bl.y);
      ctx.closePath();
      ctx.stroke();

      // 三等分透視參考線
      ctx.strokeStyle = 'rgba(52, 211, 153, 0.35)';
      ctx.lineWidth = 1;
      const lerpPt = (p1, p2, t) => ({ x: p1.x + (p2.x - p1.x) * t, y: p1.y + (p2.y - p1.y) * t });
      for (const t of [1 / 3, 2 / 3]) {
        const topP = lerpPt(tl, tr, t);
        const botP = lerpPt(bl, br, t);
        ctx.beginPath();
        ctx.moveTo(topP.x, topP.y);
        ctx.lineTo(botP.x, botP.y);
        ctx.stroke();

        const leftP = lerpPt(tl, bl, t);
        const rightP = lerpPt(tr, br, t);
        ctx.beginPath();
        ctx.moveTo(leftP.x, leftP.y);
        ctx.lineTo(rightP.x, rightP.y);
        ctx.stroke();
      }
      ctx.restore();

      const handles = [
        { key: 'tl', x: tl.x, y: tl.y },
        { key: 'tr', x: tr.x, y: tr.y },
        { key: 'br', x: br.x, y: br.y },
        { key: 'bl', x: bl.x, y: bl.y }
      ];

      handles.forEach((h) => {
        const isDragging = dragMode === h.key;
        const r = isDragging ? 15 : 12;
        const hx = Math.max(r + 1, Math.min(drawW - r - 1, h.x));
        const hy = Math.max(r + 1, Math.min(drawH - r - 1, h.y));
        ctx.save();
        ctx.beginPath();
        ctx.arc(hx, hy, r, 0, Math.PI * 2);
        ctx.fillStyle = isDragging ? 'rgba(99, 102, 241, 0.95)' : 'rgba(16, 185, 129, 0.92)';
        ctx.fill();
        ctx.lineWidth = 2.5;
        ctx.strokeStyle = '#ffffff';
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(hx, hy, 2.5, 0, Math.PI * 2);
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

    async function buildCombinedOverlayDataUrl(baseWidth, baseHeight, rawDrawUrl, overlaysArr) {
      const hasRawDraw = !!rawDrawUrl;
      const list = Array.isArray(overlaysArr) ? overlaysArr : [];
      if (!hasRawDraw && list.length === 0) return null;

      const maxDim = 2200;
      const scale = Math.min(1, maxDim / Math.max(1, baseWidth, baseHeight));
      const w = Math.max(1, Math.round(baseWidth * scale));
      const h = Math.max(1, Math.round(baseHeight * scale));

      const ovCanvas = document.createElement('canvas');
      ovCanvas.width = w;
      ovCanvas.height = h;
      const ovCtx = ovCanvas.getContext('2d');
      baseWidth = w;
      baseHeight = h;

      if (hasRawDraw) {
        try {
          const prevDrawImg = await loadImageWithRotation(rawDrawUrl, 0);
          ovCtx.drawImage(prevDrawImg, 0, 0, baseWidth, baseHeight);
        } catch (_) {}
      }

      for (const ov of list) {
        if (!ov) continue;
        let ovImg = ov.img;
        if ((!ovImg || !ovImg.complete || !ovImg.naturalWidth) && ov.dataUrl) {
          try {
            ovImg = await loadImageElement(ov.dataUrl);
            ov.img = ovImg;
          } catch (_) {}
        }
        if (!ovImg || !ovImg.naturalWidth) continue;

        const ow = baseWidth * ((Number(ov.wPct) || 35) / 100);
        const aspect = (ovImg.naturalHeight || 1) / Math.max(1, ovImg.naturalWidth || 1);
        const oh = ow * aspect;
        const ox = baseWidth * ((Number(ov.xPct) || 25) / 100);
        const oy = baseHeight * ((Number(ov.yPct) || 25) / 100);
        const cx = ox + ow / 2;
        const cy = oy + oh / 2;
        const deg = Number(ov.rotDeg) || 0;

        ovCtx.save();
        ovCtx.translate(cx, cy);
        if (deg !== 0) ovCtx.rotate((deg * Math.PI) / 180);
        ovCtx.drawImage(ovImg, -ow / 2, -oh / 2, ow, oh);
        ovCtx.restore();
      }

      const outUrl = ovCanvas.toDataURL('image/png');
      ovCanvas.width = 0;
      ovCanvas.height = 0;
      return outUrl;
    }

    async function openCropModal(itemId) {
      const item = images.find((i) => i.id === itemId);
      if (!item) return;

      setPhotoEditInfo('cropPageInfo', 'cropFileInfo', itemId);

      activeCropId = itemId;
      activeCropFilter = item.scanFilter || globalScanFilter;
      cropDraftOverlays = [];
      cropSelectedOverlayId = null;
      cropOverlayDrag = null;

      // 預覽含目前旋轉角度
      const rotDeg = ((item.rotation || 0) % 360 + 360) % 360;
      activeCropImg = await loadImageWithRotation(item.originalDataUrl, rotDeg);

      item.rawDrawOverlayImg = null;
      if (item.rawDrawOverlayDataUrl) {
        try {
          item.rawDrawOverlayImg = await loadImageWithRotation(item.rawDrawOverlayDataUrl, rotDeg);
        } catch (_) {}
      }

      // 還原先前已貼上的 Emoji / 貼圖，讓重新開啟編輯視窗時可繼續移動、縮放、旋轉或刪除
      if (Array.isArray(item.cropOverlays) && item.cropOverlays.length > 0) {
        const rad = (rotDeg * Math.PI) / 180;
        const cosR = Math.cos(rad);
        const sinR = Math.sin(rad);
        for (const savedOv of item.cropOverlays) {
          if (!savedOv || !savedOv.dataUrl) continue;
          try {
            const ovImg = await loadImageElement(savedOv.dataUrl);
            let xPct = Number(savedOv.xPct) || 25;
            let yPct = Number(savedOv.yPct) || 25;
            let wPct = Number(savedOv.wPct) || 35;
            let ovRot = Number(savedOv.rotDeg) || 0;

            if (rotDeg !== 0 && activeCropImg && activeCropImg.naturalWidth && activeCropImg.naturalHeight) {
              const aspect = (ovImg.naturalHeight || 1) / Math.max(1, ovImg.naturalWidth || 1);
              const swap = rotDeg === 90 || rotDeg === 270;
              const unrotW = swap ? activeCropImg.naturalHeight : activeCropImg.naturalWidth;
              const unrotH = swap ? activeCropImg.naturalWidth : activeCropImg.naturalHeight;
              const owPx = unrotW * (wPct / 100);
              const ohPx = owPx * aspect;
              const cxNorm = (xPct / 100) + (owPx / 2) / unrotW;
              const cyNorm = (yPct / 100) + (ohPx / 2) / unrotH;
              const dx = cxNorm - 0.5;
              const dy = cyNorm - 0.5;
              const rcx = 0.5 + dx * cosR - dy * sinR;
              const rcy = 0.5 + dx * sinR + dy * cosR;
              wPct = (owPx / activeCropImg.naturalWidth) * 100;
              xPct = (rcx - (owPx / 2) / activeCropImg.naturalWidth) * 100;
              yPct = (rcy - (ohPx / 2) / activeCropImg.naturalHeight) * 100;
              ovRot = (ovRot + rotDeg) % 360;
            }

            cropDraftOverlays.push({
              id: savedOv.id || ('cov_' + Date.now() + '_' + Math.random().toString(36).substring(2, 7)),
              img: ovImg,
              dataUrl: savedOv.dataUrl,
              xPct,
              yPct,
              wPct,
              rotDeg: ovRot
            });
          } catch (_) {}
        }
        if (cropDraftOverlays.length > 0) {
          cropSelectedOverlayId = cropDraftOverlays[cropDraftOverlays.length - 1].id;
        }
      }

      const cpToolbar = document.getElementById('cropPasteToolbar');
      if (cpToolbar) cpToolbar.classList.toggle('hidden', cropDraftOverlays.length === 0);
      const ceBar = document.getElementById('cropEmojiPickerBar');
      if (ceBar) ceBar.classList.add('hidden');
      syncCropPasteControls();

      cropModal.classList.remove('hidden');
      pushHistoryLayer('crop');

      if (item.cropQuad && !(item.rotation % 360)) {
        activeCropQuad = cloneQuad(item.cropQuad);
        cropFrameAction = 'full';
      } else if (item.cropRect && !(item.rotation % 360)) {
        activeCropQuad = rectToQuad(item.cropRect);
        cropFrameAction = 'full';
      } else {
        // 未裁切（含「裁切」關閉、已還原全圖，或從 PDF 匯入的 A4 頁面）：預設維持滿版全圖框，不強制自動縮框
        activeCropQuad = getFullQuad();
        cropFrameAction = 'auto';
      }
      syncCropFilterButtons();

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

    function getCropOverlayGeometry(ov, stageW, stageH) {
      const ow = stageW * ((Number(ov.wPct) || 35) / 100);
      const aspect = (ov.img.naturalHeight || 1) / Math.max(1, ov.img.naturalWidth || 1);
      const oh = ow * aspect;
      const ox = stageW * ((Number(ov.xPct) || 25) / 100);
      const oy = stageH * ((Number(ov.yPct) || 25) / 100);
      const cx = ox + ow / 2;
      const cy = oy + oh / 2;
      const deg = Number(ov.rotDeg) || 0;
      const rad = (deg * Math.PI) / 180;
      const cosR = Math.cos(rad);
      const sinR = Math.sin(rad);
      const localToStage = (lx, ly) => ({
        x: cx + lx * cosR - ly * sinR,
        y: cy + lx * sinR + ly * cosR
      });
      const stageToLocal = (sx, sy) => {
        const dx = sx - cx;
        const dy = sy - cy;
        return {
          x: dx * cosR + dy * sinR,
          y: -dx * sinR + dy * cosR
        };
      };
      return {
        ow, oh, ox, oy, cx, cy, deg,
        rotKnob: localToStage(0, -oh / 2 - 22),
        resKnob: localToStage(ow / 2, oh / 2),
        stageToLocal
      };
    }

    const cropActivePointers = new Map();
    let cropOverlayPinch = null;

    cropCanvas.addEventListener('pointerdown', (e) => {
      if (!activeCropQuad) return;
      const pos = getPointerNormPos(e);
      cropActivePointers.set(e.pointerId, { px: pos.px, py: pos.py });

      // 1) 優先檢查目前選取貼圖上的直接控制按鈕（上方旋轉鈕、右下縮放鈕）
      if (cropSelectedOverlayId && Array.isArray(cropDraftOverlays)) {
        const selOv = cropDraftOverlays.find((o) => o.id === cropSelectedOverlayId);
        if (selOv && selOv.img) {
          const geom = getCropOverlayGeometry(selOv, pos.w, pos.h);
          if (Math.hypot(geom.rotKnob.x - pos.px, geom.rotKnob.y - pos.py) <= 28) {
            dragMode = 'overlay-rotate';
            const startAng = Math.atan2(pos.py - geom.cy, pos.px - geom.cx) * (180 / Math.PI);
            cropOverlayDrag = {
              id: selOv.id,
              cx: geom.cx,
              cy: geom.cy,
              startAng,
              origDeg: geom.deg
            };
            cropCanvas.setPointerCapture(e.pointerId);
            drawCropEditor();
            return;
          }
          if (Math.hypot(geom.resKnob.x - pos.px, geom.resKnob.y - pos.py) <= 28) {
            dragMode = 'overlay-resize';
            const startDist = Math.max(12, Math.hypot(pos.px - geom.cx, pos.py - geom.cy));
            cropOverlayDrag = {
              id: selOv.id,
              cx: geom.cx,
              cy: geom.cy,
              startDist,
              origWPct: Number(selOv.wPct) || 35
            };
            cropCanvas.setPointerCapture(e.pointerId);
            drawCropEditor();
            return;
          }
        }
      }

      // 2) 雙指同時按在畫布且有貼圖時：直接雙指縮放與旋轉貼圖
      if (cropActivePointers.size === 2 && cropSelectedOverlayId && Array.isArray(cropDraftOverlays)) {
        const selOv = cropDraftOverlays.find((o) => o.id === cropSelectedOverlayId);
        if (selOv) {
          const pts = Array.from(cropActivePointers.values());
          const dist = Math.max(10, Math.hypot(pts[1].px - pts[0].px, pts[1].py - pts[0].py));
          const ang = Math.atan2(pts[1].py - pts[0].py, pts[1].px - pts[0].px) * (180 / Math.PI);
          dragMode = 'overlay-pinch';
          cropOverlayPinch = {
            id: selOv.id,
            startDist: dist,
            startAng: ang,
            origWPct: Number(selOv.wPct) || 35,
            origDeg: Number(selOv.rotDeg) || 0
          };
          return;
        }
      }

      // 3) 檢查是否點中任一貼圖本體（拖曳移動）
      let hitOverlay = null;
      if (Array.isArray(cropDraftOverlays) && cropDraftOverlays.length > 0) {
        for (let i = cropDraftOverlays.length - 1; i >= 0; i--) {
          const ov = cropDraftOverlays[i];
          if (!ov || !ov.img) continue;
          const geom = getCropOverlayGeometry(ov, pos.w, pos.h);
          const loc = geom.stageToLocal(pos.px, pos.py);
          if (Math.abs(loc.x) <= geom.ow / 2 + 6 && Math.abs(loc.y) <= geom.oh / 2 + 6) {
            hitOverlay = ov;
            break;
          }
        }
      }

      if (hitOverlay) {
        cropSelectedOverlayId = hitOverlay.id;
        syncCropPasteControls();
        dragMode = 'overlay';
        cropOverlayDrag = {
          id: hitOverlay.id,
          startX: pos.x,
          startY: pos.y,
          origXPct: hitOverlay.xPct,
          origYPct: hitOverlay.yPct
        };
        cropCanvas.setPointerCapture(e.pointerId);
        drawCropEditor();
        return;
      }

      // 4) 檢查四角裁切控點與裁切框移動
      const handles = [
        { key: 'tl', x: activeCropQuad.tl.x * pos.w, y: activeCropQuad.tl.y * pos.h },
        { key: 'tr', x: activeCropQuad.tr.x * pos.w, y: activeCropQuad.tr.y * pos.h },
        { key: 'br', x: activeCropQuad.br.x * pos.w, y: activeCropQuad.br.y * pos.h },
        { key: 'bl', x: activeCropQuad.bl.x * pos.w, y: activeCropQuad.bl.y * pos.h }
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
      } else if (pointInQuad(pos.x, pos.y, activeCropQuad)) {
        dragMode = 'move';
        dragStartPos = { x: pos.x, y: pos.y };
        dragStartQuad = cloneQuad(activeCropQuad);
      }

      if (dragMode) {
        cropCanvas.setPointerCapture(e.pointerId);
        drawCropEditor();
      }
    });

    cropCanvas.addEventListener('pointermove', (e) => {
      if (!activeCropQuad) return;
      const pos = getPointerNormPos(e);
      if (cropActivePointers.has(e.pointerId)) {
        cropActivePointers.set(e.pointerId, { px: pos.px, py: pos.py });
      }

      if (dragMode === 'overlay-pinch' && cropOverlayPinch && cropActivePointers.size >= 2) {
        const ov = cropDraftOverlays.find((o) => o.id === cropOverlayPinch.id);
        if (ov) {
          const pts = Array.from(cropActivePointers.values());
          const dist = Math.max(10, Math.hypot(pts[1].px - pts[0].px, pts[1].py - pts[0].py));
          const ang = Math.atan2(pts[1].py - pts[0].py, pts[1].px - pts[0].px) * (180 / Math.PI);
          ov.wPct = Math.max(8, Math.min(100, cropOverlayPinch.origWPct * (dist / cropOverlayPinch.startDist)));
          let d = Math.round(cropOverlayPinch.origDeg + (ang - cropOverlayPinch.startAng));
          while (d > 180) d -= 360;
          while (d <= -180) d += 360;
          ov.rotDeg = d;
          drawCropEditor();
        }
        return;
      }

      if (!dragMode) return;
      const minSize = 0.08;

      if (dragMode === 'overlay-rotate' && cropOverlayDrag) {
        const ov = cropDraftOverlays.find((o) => o.id === cropOverlayDrag.id);
        if (ov) {
          const curAng = Math.atan2(pos.py - cropOverlayDrag.cy, pos.px - cropOverlayDrag.cx) * (180 / Math.PI);
          let d = Math.round(cropOverlayDrag.origDeg + (curAng - cropOverlayDrag.startAng));
          while (d > 180) d -= 360;
          while (d <= -180) d += 360;
          ov.rotDeg = d;
        }
      } else if (dragMode === 'overlay-resize' && cropOverlayDrag) {
        const ov = cropDraftOverlays.find((o) => o.id === cropOverlayDrag.id);
        if (ov) {
          const curDist = Math.max(8, Math.hypot(pos.px - cropOverlayDrag.cx, pos.py - cropOverlayDrag.cy));
          const scale = curDist / cropOverlayDrag.startDist;
          ov.wPct = Math.max(8, Math.min(100, cropOverlayDrag.origWPct * scale));
        }
      } else if (dragMode === 'overlay' && cropOverlayDrag) {
        const ov = cropDraftOverlays.find((o) => o.id === cropOverlayDrag.id);
        if (ov) {
          const dxPct = (pos.x - cropOverlayDrag.startX) * 100;
          const dyPct = (pos.y - cropOverlayDrag.startY) * 100;
          ov.xPct = Math.max(-20, Math.min(95, cropOverlayDrag.origXPct + dxPct));
          ov.yPct = Math.max(-20, Math.min(95, cropOverlayDrag.origYPct + dyPct));
        }
      } else if (dragMode === 'move' && dragStartPos && dragStartQuad) {
        const minX = Math.min(dragStartQuad.tl.x, dragStartQuad.tr.x, dragStartQuad.br.x, dragStartQuad.bl.x);
        const maxX = Math.max(dragStartQuad.tl.x, dragStartQuad.tr.x, dragStartQuad.br.x, dragStartQuad.bl.x);
        const minY = Math.min(dragStartQuad.tl.y, dragStartQuad.tr.y, dragStartQuad.br.y, dragStartQuad.bl.y);
        const maxY = Math.max(dragStartQuad.tl.y, dragStartQuad.tr.y, dragStartQuad.br.y, dragStartQuad.bl.y);
        const dx = Math.max(-minX, Math.min(1 - maxX, pos.x - dragStartPos.x));
        const dy = Math.max(-minY, Math.min(1 - maxY, pos.y - dragStartPos.y));
        activeCropQuad = {
          tl: { x: dragStartQuad.tl.x + dx, y: dragStartQuad.tl.y + dy },
          tr: { x: dragStartQuad.tr.x + dx, y: dragStartQuad.tr.y + dy },
          br: { x: dragStartQuad.br.x + dx, y: dragStartQuad.br.y + dy },
          bl: { x: dragStartQuad.bl.x + dx, y: dragStartQuad.bl.y + dy }
        };
      } else if (perspectiveCorrectEnabled) {
        // 4 角點獨立移動（支援梯形／斜拍透視拉正）
        if (dragMode === 'tl') {
          activeCropQuad.tl.x = Math.min(pos.x, activeCropQuad.tr.x - minSize, activeCropQuad.br.x - minSize);
          activeCropQuad.tl.y = Math.min(pos.y, activeCropQuad.bl.y - minSize, activeCropQuad.br.y - minSize);
        } else if (dragMode === 'tr') {
          activeCropQuad.tr.x = Math.max(pos.x, activeCropQuad.tl.x + minSize, activeCropQuad.bl.x + minSize);
          activeCropQuad.tr.y = Math.min(pos.y, activeCropQuad.br.y - minSize, activeCropQuad.bl.y - minSize);
        } else if (dragMode === 'br') {
          activeCropQuad.br.x = Math.max(pos.x, activeCropQuad.bl.x + minSize, activeCropQuad.tl.x + minSize);
          activeCropQuad.br.y = Math.max(pos.y, activeCropQuad.tr.y + minSize, activeCropQuad.tl.y + minSize);
        } else if (dragMode === 'bl') {
          activeCropQuad.bl.x = Math.min(pos.x, activeCropQuad.br.x - minSize, activeCropQuad.tr.x - minSize);
          activeCropQuad.bl.y = Math.max(pos.y, activeCropQuad.tl.y + minSize, activeCropQuad.tr.y + minSize);
        }
      } else {
        // 關閉透視校正時，維持平行矩形拖曳
        if (dragMode === 'tl') {
          const nx = Math.min(pos.x, activeCropQuad.tr.x - minSize);
          const ny = Math.min(pos.y, activeCropQuad.bl.y - minSize);
          activeCropQuad.tl = { x: nx, y: ny };
          activeCropQuad.bl.x = nx;
          activeCropQuad.tr.y = ny;
        } else if (dragMode === 'tr') {
          const nx = Math.max(pos.x, activeCropQuad.tl.x + minSize);
          const ny = Math.min(pos.y, activeCropQuad.br.y - minSize);
          activeCropQuad.tr = { x: nx, y: ny };
          activeCropQuad.br.x = nx;
          activeCropQuad.tl.y = ny;
        } else if (dragMode === 'br') {
          const nx = Math.max(pos.x, activeCropQuad.bl.x + minSize);
          const ny = Math.max(pos.y, activeCropQuad.tr.y + minSize);
          activeCropQuad.br = { x: nx, y: ny };
          activeCropQuad.tr.x = nx;
          activeCropQuad.bl.y = ny;
        } else if (dragMode === 'bl') {
          const nx = Math.min(pos.x, activeCropQuad.br.x - minSize);
          const ny = Math.max(pos.y, activeCropQuad.tl.y + minSize);
          activeCropQuad.bl = { x: nx, y: ny };
          activeCropQuad.tl.x = nx;
          activeCropQuad.br.y = ny;
        }
      }

      drawCropEditor();
    });

    const endCropPointer = (e) => {
      cropActivePointers.delete(e.pointerId);
      if (cropActivePointers.size < 2) {
        cropOverlayPinch = null;
      }
      if (dragMode) {
        dragMode = null;
        cropOverlayDrag = null;
        try { cropCanvas.releasePointerCapture(e.pointerId); } catch (_) {}
        drawCropEditor();
      }
    };

    cropCanvas.addEventListener('pointerup', endCropPointer);
    cropCanvas.addEventListener('pointercancel', endCropPointer);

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

    const cropPasteBtn = document.getElementById('cropPasteBtn');
    const cropPasteToolbar = document.getElementById('cropPasteToolbar');
    const cropPasteImgInput = document.getElementById('cropPasteImgInput');
    const cropPastePickBtn = document.getElementById('cropPastePickBtn');
    const cropPasteClipBtn = document.getElementById('cropPasteClipBtn');
    const cropPasteDelBtn = document.getElementById('cropPasteDelBtn');
    function syncCropPasteControls() {
      const sel = cropDraftOverlays.find((o) => o.id === cropSelectedOverlayId) || null;
      if (cropPasteDelBtn) cropPasteDelBtn.classList.toggle('hidden', !sel);
    }

    async function addImageToCropModal(dataUrl) {
      if (!dataUrl || typeof dataUrl !== 'string') return;
      try {
        const ovImg = await loadImageElement(dataUrl);
        const newOv = {
          id: 'cov_' + Date.now() + '_' + Math.random().toString(36).substring(2, 7),
          img: ovImg,
          dataUrl,
          xPct: 25,
          yPct: 25,
          wPct: 35,
          rotDeg: 0
        };
        cropDraftOverlays.push(newOv);
        cropSelectedOverlayId = newOv.id;
        if (cropPasteToolbar) cropPasteToolbar.classList.remove('hidden');
        syncCropPasteControls();
        drawCropEditor();
        showStatus('已加入貼圖，可拖曳位置或調整寬度與角度。', 'success');
      } catch (err) {
        console.error('載入貼圖失敗:', err);
      }
    }

    if (cropPasteBtn) {
      cropPasteBtn.addEventListener('click', async (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (cropPasteToolbar) {
          cropPasteToolbar.classList.toggle('hidden');
        }
        if (cropDraftOverlays.length === 0 && navigator.clipboard && typeof navigator.clipboard.read === 'function') {
          try {
            const clipItems = await navigator.clipboard.read();
            for (const clipItem of clipItems) {
              const imgType = clipItem.types.find((t) => t.startsWith('image/'));
              if (imgType) {
                const blob = await clipItem.getType(imgType);
                const reader = new FileReader();
                reader.onload = () => addImageToCropModal(reader.result);
                reader.readAsDataURL(blob);
                return;
              }
            }
          } catch (_) {}
        }
      });
    }

    if (cropPastePickBtn && cropPasteImgInput) {
      cropPastePickBtn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        cropPasteImgInput.value = '';
        cropPasteImgInput.click();
      });
      cropPasteImgInput.addEventListener('change', (e) => {
        const f = e.target.files && e.target.files[0];
        if (!f) return;
        const reader = new FileReader();
        reader.onload = () => addImageToCropModal(reader.result);
        reader.readAsDataURL(f);
      });
    }

    if (cropPasteClipBtn) {
      cropPasteClipBtn.addEventListener('click', async (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (navigator.clipboard && typeof navigator.clipboard.read === 'function') {
          try {
            const clipItems = await navigator.clipboard.read();
            for (const clipItem of clipItems) {
              const imgType = clipItem.types.find((t) => t.startsWith('image/'));
              if (imgType) {
                const blob = await clipItem.getType(imgType);
                const reader = new FileReader();
                reader.onload = () => addImageToCropModal(reader.result);
                reader.readAsDataURL(blob);
                return;
              }
            }
          } catch (_) {}
        }
        showStatus('請按 Ctrl+V / 長按貼上圖片，或點「選擇圖片」。', 'info');
      });
    }

    window.addEventListener('paste', (e) => {
      if (!cropModal || cropModal.classList.contains('hidden')) return;
      const items = e.clipboardData && e.clipboardData.items;
      if (!items) return;
      for (const it of items) {
        if (it.type && it.type.startsWith('image/')) {
          const f = it.getAsFile();
          if (f) {
            e.preventDefault();
            const reader = new FileReader();
            reader.onload = () => addImageToCropModal(reader.result);
            reader.readAsDataURL(f);
            return;
          }
        }
      }
    });


    const cropEmojiBtn = document.getElementById('cropEmojiBtn');
    const cropEmojiPickerBar = document.getElementById('cropEmojiPickerBar');
    const cropEmojiList = document.getElementById('cropEmojiList');

    const COMMON_PHOTO_EMOJIS = [
      '😀', '😃', '😄', '😁', '😆', '😅', '🤣', '😂', '🙂', '🙃', '😉', '😊', '😇', '🥰', '😍', '🤩',
      '😘', '😗', '☺️', '😚', '😙', '🥲', '😋', '😛', '😜', '🤪', '😝', '🤑', '🤗', '🤭', '🤫', '🤔',
      '🤐', '🤨', '😐', '😑', '😶', '😏', '😒', '🙄', '😬', '🤥', '😌', '😔', '😪', '🤤', '😴', '😷',
      '🤒', '🤕', '🤢', '🤮', '🤧', '🥵', '🥶', '🥴', '😵', '🤯', '🤠', '🥳', '🥸', '😎', '🤓', '🧐',
      '😕', '😟', '🙁', '☹️', '😮', '😯', '😲', '😳', '🥺', '😦', '😧', '😨', '😰', '😥', '😢', '😭',
      '😱', '😖', '😣', '😞', '😓', '😩', '😫', '🥱', '😤', '😡', '😠', '🤬', '😈', '👿', '💀', '☠️',
      '💩', '🤡', '👹', '👺', '👻', '👽', '👾', '🤖', '😺', '😸', '😹', '😻', '😼', '😽', '🙀', '😿',
      '😾', '🙈', '🙉', '🙊', '💋', '💌', '💘', '💝', '💖', '💗', '💓', '💞', '💕', '💟', '❣️', '💔',
      '❤️', '🧡', '💛', '💚', '💙', '💜', '🤎', '🖤', '🤍', '💯', '💢', '💥', '💫', '💦', '💨', '🕳️',
      '💬', '👁️‍🗨️', '🗨️', '🗯️', '💭', '💤', '👋', '🤚', '🖐️', '✋', '🖖', '👌', '🤌', '🤏', '✌️', '🤞',
      '🤟', '🤘', '🤙', '👈', '👉', '👆', '🖕', '👇', '☝️', '👍', '👎', '✊', '👊', '🤛', '🤜', '👏',
      '🙌', '👐', '🤲', '🤝', '🙏', '✍️', '💅', '🤳', '💪', '🦾', '🦿', '🦵', '🦶', '👂', '🦻', '👃',
      '🧠', '🫀', '🫁', '🦷', '🦴', '👀', '👁️', '👅', '👄', '👶', '🧒', '👦', '👧', '🧑', '👱', '👨',
      '🧔', '👩', '🧓', '👴', '👵', '🙍', '🙎', '🙅', '🙆', '💁', '🙋', '🧏', '🙇', '🤦', '🤷', '👮',
      '🕵️', '💂', '🥷', '👷', '🤴', '👸', '👳', '👲', '🐶', '🐱', '🐭', '🐹', '🐰', '🦊', '🐻', '🐼',
      '🐻‍❄️', '🐨', '🐯', '🦁', '🐮', '🐷', '🐽', '🐸', '🐵', '🐔', '🐧', '🐦', '🐤', '🐣', '🐥', '🦆',
      '🦅', '🦉', '🦇', '🐺', '🐗', '🐴', '🦄', '🐝', '🪱', '🐛', '🦋', '🐌', '🐞', '🐜', '🪰', '🪲',
      '🪳', '🦟', '🦗', '🕷️', '🕸️', '🦂', '🐢', '🐍', '🦎', '🦖', '🦕', '🐙', '🦑', '🦐', '🦞', '🦀',
      '🐡', '🐠', '🐟', '🐬', '🐳', '🐋', '🦈', '🐊', '🐅', '🐆', '🦓', '🦍', '🦧', '🦣', '🐘', '🦛',
      '🦏', '🐪', '🐫', '🦒', '🦘', '🦬', '🐃', '🐂', '💐', '🌸', '💮', '🏵️', '🌹', '🥀', '🌺', '🌻',
      '🌼', '🌷', '🌱', '🪴', '🌲', '🌳', '🌴', '🌵', '🌾', '🌿', '☘️', '🍀', '🍁', '🍂', '🍃', '🌍',
      '🌎', '🌏', '🌐', '🌑', '🌒', '🌓', '🌔', '🌕', '🌖', '🌗', '🌘', '🌙', '🌚', '🌛', '🌜', '☀️',
      '🌝', '🌞', '🪐', '⭐', '🌟', '🌠', '🌌', '☁️', '⛅', '⛈️', '🌤️', '🌥️', '🌦️', '🌧️', '🌨️', '🌩️',
      '🌪️', '🌫️', '🌬️', '🌀', '🌈', '🌂', '☂️', '☔', '⛱️', '⚡', '❄️', '☃️', '⛄', '☄️', '🔥', '💧',
      '🌊', '🍏', '🍎', '🍐', '🍊', '🍋', '🍌', '🍉', '🍇', '🍓', '🫐', '🍈', '🍒', '🍑', '🥭', '🍍',
      '🥥', '🥝', '🍅', '🍆', '🥑', '🥦', '🥬', '🥒', '🌶️', '🫑', '🌽', '🥕', '🫒', '🧄', '🧅', '🥔',
      '🍠', '🥐', '🥯', '🍞', '🥖', '🥨', '🧀', '🥚', '🍳', '🧈', '🥞', '🧇', '🥓', '🥩', '🍗', '🍖',
      '🌭', '🍔', '🍟', '🍕', '🫓', '🥪', '🥙', '🧆', '🌮', '🌯', '🫔', '🥗', '🥘', '🫕', '🥫', '🍝',
      '🍜', '🍲', '🍛', '🍣', '🍱', '🥟', '🦪', '🍤', '🍙', '🍚', '🍘', '🍥', '🥠', '🥮', '🍢', '🍡',
      '🍧', '🍨', '🍦', '🥧', '🧁', '🍰', '🎂', '🍮', '🍭', '🍬', '🍫', '🍿', '🍩', '🍪', '🌰', '🥜',
      '⚽', '🏀', '🏈', '⚾', '🥎', '🎾', '🏐', '🏉', '🥏', '🎱', '🪀', '🏓', '🏸', '🏒', '🏑', '🥍',
      '🏏', '🪃', '🥅', '⛳', '🪁', '🏹', '🎣', '🤿', '🥊', '🥋', '🎽', '🛹', '🛼', '🛷', '⛸️', '🥌',
      '🎿', '⛷️', '🏂', '🪂', '🏋️', '🤼', '🤸', '⛹️', '🤺', '🤾', '🏌️', '🏇', '🧘', '🏄', '🏊', '🤽',
      '🚣', '🧗', '🚵', '🚴', '🏆', '🥇', '🥈', '🥉', '🏅', '🎖️', '🎗️', '🎫', '🎟️', '🎪', '🎭', '🎨',
      '🎬', '🎤', '🎧', '🎼', '🎹', '🥁', '🪘', '🎷', '🎺', '🪗', '🎸', '🪕', '🎻', '🎲', '♟️', '🎯',
      '🎳', '🎮', '🎰', '🧩', '🚗', '🚕', '🚙', '🚌', '🚎', '🏎️', '🚓', '🚑', '🚒', '🚐', '🛻', '🚚',
      '🚛', '🚜', '🛵', '🏍️', '🚲', '🛴', '🚨', '🚔', '🚍', '🚘', '🚖', '✈️', '🛫', '🛬', '🚀', '🛸',
      '🚁', '🛶', '⛵', '🚤', '🛳️', '⛴️', '🚢', '⚓', '⛽', '🚧', '🚦', '🚥', '🗺️', '🗿', '🗽', '🗼',
      '🏰', '🏯', '🏟️', '🎡', '🎢', '🎠', '⛲', '🏖️', '🏝️', '🏜️', '🌋', '⛰️', '🏔️', '🗻', '🎉', '🎊',
      '🎈', '🎁', '🎀', '🪄', '🪅', '🪆', '🧸', '🖼️', '🛍️', '🛒', '💡', '🔦', '🏮', '🪔', '📔', '📕',
      '📖', '📗', '📘', '📙', '📚', '📓', '📒', '📃', '📜', '📄', '📰', '🗞️', '📑', '🔖', '🏷️', '💰',
      '🪙', '💴', '💵', '💶', '💷', '💸', '💳', '🧾', '✉️', '📧', '📨', '📩', '📤', '📥', '📦', '📫',
      '📪', '📬', '📭', '📮', '🗳️', '✏️', '✒️', '🖋️', '🖊️', '🖌️', '🖍️', '📝', '💼', '📁', '📂', '🗂️',
      '📅', '📆', '🗒️', '🗓️', '📇', '📈', '📉', '📊', '📋', '📌', '📍', '📎', '🖇️', '📏', '📐', '✂️',
      '🗃️', '🗄️', '🗑️', '🔒', '🔓', '🔏', '🔐', '🔑', '🗝️', '🔨', '🪓', '⛏️', '⚒️', '🛠️', '🗡️', '⚔️',
      '🛡️', '🔧', '🪛', '🔩', '⚙️', '🗜️', '⚖️', '🦯', '🔗', '⛓️', '🪝', '🧰', '🧲', '🪜', '✅', '☑️',
      '✔️', '❌', '❎', '➕', '➖', '➗', '✖️', '♾️', '‼️', '⁉️', '❓', '❔', '❕', '❗', '〰️', '💱',
      '💲', '⚕️', '♻️', '⚜️', '🔱', '📛', '🔰', '⭕', '✴️', '✳️', '❇️', '💠', 'Ⓜ️', '🏧', '🚾', '♿',
      '🅿️', '🈳', '🈂️', '🛂', '🛃', '🛄', '🛅', '🚹', '🚺', '🚼', '⚧️', '🚻', '🚮', '🎦', '📶', '🈁',
      '🔣', 'ℹ️', '🔤', '🔡', '🔠', '🆖', '🆗', '🆙', '🆒', '🆕', '🆓', '0️⃣', '1️⃣', '2️⃣', '3️⃣', '4️⃣',
      '5️⃣', '6️⃣', '7️⃣', '8️⃣', '9️⃣', '🔟', '🔢', '#️⃣', '*️⃣', '⏏️', '▶️', '⏸️', '⏯️', '⏹️', '⏺️', '⏭️',
      '⏮️', '⏩', '⏪', '⏫', '⏬', '◀️', '🔼', '🔽', '➡️', '⬅️', '⬆️', '⬇️', '↗️', '↘️', '↙️', '↖️',
      '↕️', '↔️', '↪️', '↩️', '⤴️', '⤵️', '🔀', '🔁', '🔂', '🔄', '🔃', '🎵', '🎶'
    ];

    function renderEmojiToDataUrl(emojiChar) {
      const size = 256;
      const c = document.createElement('canvas');
      c.width = size;
      c.height = size;
      const ctx = c.getContext('2d');
      ctx.clearRect(0, 0, size, size);
      ctx.font = '196px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(emojiChar, size / 2, size / 2 + 8);
      const url = c.toDataURL('image/png');
      c.width = 0;
      c.height = 0;
      return url;
    }

    if (cropEmojiList) {
      cropEmojiList.innerHTML = COMMON_PHOTO_EMOJIS
        .map((em) => `<button type="button" data-crop-emoji="${em}" class="touch-btn w-9 h-9 rounded-lg bg-slate-800 hover:bg-slate-700 active:scale-95 text-xl flex items-center justify-center transition-transform" title="貼上 ${em}">${em}</button>`)
        .join('');

      cropEmojiList.addEventListener('click', async (e) => {
        const btn = e.target.closest('[data-crop-emoji]');
        if (!btn) return;
        e.preventDefault();
        e.stopPropagation();
        const em = btn.getAttribute('data-crop-emoji');
        if (!em) return;
        const emDataUrl = renderEmojiToDataUrl(em);
        await addImageToCropModal(emDataUrl);
      });
    }

    if (cropEmojiBtn) {
      cropEmojiBtn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (cropEmojiPickerBar) {
          cropEmojiPickerBar.classList.toggle('hidden');
        }
        if (cropPasteToolbar && cropEmojiPickerBar && !cropEmojiPickerBar.classList.contains('hidden')) {
          cropPasteToolbar.classList.add('hidden');
        }
      });
    }

    if (cropPasteDelBtn) {
      cropPasteDelBtn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (!cropSelectedOverlayId) return;
        cropDraftOverlays = cropDraftOverlays.filter((o) => o.id !== cropSelectedOverlayId);
        cropSelectedOverlayId = cropDraftOverlays.length > 0 ? cropDraftOverlays[cropDraftOverlays.length - 1].id : null;
        syncCropPasteControls();
        drawCropEditor();
      });
    }

    async function compositeCropDraftOverlaysOntoImage(baseImg) {
      if (!baseImg || !Array.isArray(cropDraftOverlays) || cropDraftOverlays.length === 0) {
        return { imgEl: baseImg, dataUrl: baseImg ? baseImg.src : '' };
      }
      const w = baseImg.naturalWidth;
      const h = baseImg.naturalHeight;
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      const ctx = c.getContext('2d');
      ctx.drawImage(baseImg, 0, 0, w, h);

      for (const ov of cropDraftOverlays) {
        if (!ov) continue;
        let ovImg = ov.img;
        if ((!ovImg || !ovImg.complete || !ovImg.naturalWidth) && ov.dataUrl) {
          ovImg = await loadImageElement(ov.dataUrl);
        }
        if (!ovImg || !ovImg.naturalWidth) continue;

        const ow = w * ((Number(ov.wPct) || 35) / 100);
        const aspect = (ovImg.naturalHeight || 1) / Math.max(1, ovImg.naturalWidth || 1);
        const oh = ow * aspect;
        const ox = w * ((Number(ov.xPct) || 25) / 100);
        const oy = h * ((Number(ov.yPct) || 25) / 100);
        const cx = ox + ow / 2;
        const cy = oy + oh / 2;
        const deg = Number(ov.rotDeg) || 0;

        ctx.save();
        ctx.translate(cx, cy);
        if (deg !== 0) ctx.rotate((deg * Math.PI) / 180);
        ctx.drawImage(ovImg, -ow / 2, -oh / 2, ow, oh);
        ctx.restore();
      }

      const dataUrl = c.toDataURL('image/jpeg', 0.94);
      c.width = 0;
      c.height = 0;
      const imgEl = await loadImageElement(dataUrl);
      return { imgEl, dataUrl };
    }

    if (cropApplyBtn) cropApplyBtn.addEventListener('click', async () => {
      if (!activeCropId || !activeCropImg || !activeCropQuad) return;
      const idx = images.findIndex((i) => i.id === activeCropId);
      if (idx === -1) return;

      const isFullFrame =
        isRectQuad(activeCropQuad) &&
        activeCropQuad.tl.x <= 0.005 &&
        activeCropQuad.tl.y <= 0.005 &&
        activeCropQuad.br.x >= 0.995 &&
        activeCropQuad.br.y >= 0.995;

      const isWarped = !isFullFrame && perspectiveCorrectEnabled && !isRectQuad(activeCropQuad);
      const quadToUse = isFullFrame ? null : cloneQuad(activeCropQuad);
      const rectToUse = isFullFrame ? null : quadToBoundingRect(activeCropQuad);

      const savedCropOverlays = Array.isArray(cropDraftOverlays)
        ? cropDraftOverlays.map((ov) => ({
            id: ov.id,
            dataUrl: ov.dataUrl,
            xPct: ov.xPct,
            yPct: ov.yPct,
            wPct: ov.wPct,
            rotDeg: ov.rotDeg || 0
          }))
        : [];
      const hasPastedOverlays = savedCropOverlays.length > 0;

      // 若頁面原本已有旋轉角度，先將手繪塗鴉層對齊至當前預覽角度
      const prevRot = ((images[idx].rotation || 0) % 360 + 360) % 360;
      let rawDrawUrl = images[idx].rawDrawOverlayDataUrl || null;
      if (rawDrawUrl && prevRot !== 0) {
        const rotDrawImg = await loadImageWithRotation(rawDrawUrl, prevRot);
        rawDrawUrl = rotDrawImg.src;
      }

      // 若此頁先前已套用文字批註（drawTextBoxes），在重新裁切或貼圖時一併保留文字層
      let drawPlusTextUrl = rawDrawUrl;
      if (Array.isArray(images[idx].drawTextBoxes) && images[idx].drawTextBoxes.length > 0 && activeCropImg.naturalWidth && activeCropImg.naturalHeight) {
        try {
          const maxDim = 2200;
          const sc = Math.min(1, maxDim / Math.max(1, activeCropImg.naturalWidth, activeCropImg.naturalHeight));
          const fw = Math.max(1, Math.round(activeCropImg.naturalWidth * sc));
          const fh = Math.max(1, Math.round(activeCropImg.naturalHeight * sc));
          const prevCrop = (!prevRot && images[idx].cropQuad) ? quadToBoundingRect(images[idx].cropQuad) : (!prevRot ? images[idx].cropRect : null);
          const rx = prevCrop ? Math.round(prevCrop.left * fw) : 0;
          const ry = prevCrop ? Math.round(prevCrop.top * fh) : 0;
          const rw = prevCrop ? Math.max(1, Math.round((prevCrop.right - prevCrop.left) * fw)) : fw;
          const rh = prevCrop ? Math.max(1, Math.round((prevCrop.bottom - prevCrop.top) * fh)) : fh;

          const tc = document.createElement('canvas');
          tc.width = fw;
          tc.height = fh;
          const tctx = tc.getContext('2d');
          if (rawDrawUrl) {
            const baseDrawImg = await loadImageWithRotation(rawDrawUrl, 0);
            tctx.drawImage(baseDrawImg, 0, 0, fw, fh);
          }
          images[idx].drawTextBoxes.forEach((tb) => {
            if (!tb || !tb.text) return;
            const tx = rx + (Number(tb.xPct) || 0) * rw + 8;
            const ty = ry + (Number(tb.yPct) || 0) * rh + 6;
            const fontSize = Math.max(12, Math.round((Number(tb.fontSizePct) || 0.04) * rh));
            const maxTextW = tb.wPct ? Math.max(20, Number(tb.wPct) * rw - 16) : Math.max(20, rw - (tx - rx) - 8);
            tctx.save();
            tctx.font = `bold ${fontSize}px "Noto Sans TC", "Inter", sans-serif`;
            tctx.textBaseline = 'top';
            tctx.lineJoin = 'round';
            const rawLines = String(tb.text).split('\n');
            const lines = [];
            rawLines.forEach((rawLine) => {
              if (!rawLine) { lines.push(''); return; }
              let cur = '';
              for (const ch of rawLine) {
                const test = cur + ch;
                if (cur && tctx.measureText(test).width > maxTextW) {
                  lines.push(cur);
                  cur = ch;
                } else {
                  cur = test;
                }
              }
              if (cur) lines.push(cur);
            });
            const lineH = fontSize * 1.25;
            lines.forEach((line, li) => {
              const ly = ty + li * lineH;
              tctx.lineWidth = Math.max(2, fontSize * 0.12);
              tctx.strokeStyle = 'rgba(255,255,255,0.9)';
              tctx.strokeText(line, tx, ly);
              tctx.fillStyle = tb.color || '#000000';
              tctx.fillText(line, tx, ly);
            });
            tctx.restore();
          });
          drawPlusTextUrl = tc.toDataURL('image/png');
          tc.width = 0;
          tc.height = 0;
        } catch (_) {}
      }

      const combinedOverlayDataUrl = await buildCombinedOverlayDataUrl(
        activeCropImg.naturalWidth,
        activeCropImg.naturalHeight,
        drawPlusTextUrl,
        cropDraftOverlays
      );

      const overlayEl = combinedOverlayDataUrl
        ? await loadImageWithRotation(combinedOverlayDataUrl, 0)
        : null;

      const processed = processImageWithRectAndFilter(
        activeCropImg,
        rectToUse,
        activeCropFilter,
        globalBrightness + (images[idx].brightnessOffset || 0),
        globalSharpness,
        getTextBrightnessOffset(),
        overlayEl,
        isWarped ? quadToUse : null
      );

      if (processed) {
        images[idx].dataUrl = processed.dataUrl;
        images[idx].width = processed.width;
        images[idx].height = processed.height;
        images[idx].scanFilter = activeCropFilter;
        images[idx].scanFilterCustom = activeCropFilter !== globalScanFilter;
        images[idx].isCropped = !isFullFrame;
        images[idx].rotation = 0;
        images[idx].cropRect = rectToUse;
        images[idx].cropQuad = isWarped ? quadToUse : null;
        images[idx].originalDataUrl = activeCropImg.src;
        images[idx].rawDrawOverlayDataUrl = rawDrawUrl;
        images[idx].cropOverlays = savedCropOverlays;
        images[idx].drawOverlayDataUrl = combinedOverlayDataUrl;
      }

      cropDraftOverlays = [];
      cropSelectedOverlayId = null;
      invalidatePdfCache();
      renderGrid();
      closeCropModal(false);
      showStatus(
        hasPastedOverlays
          ? '已貼上圖片並更新裁切效果。'
          : (isWarped ? '已完成透視校正拉正與裁切。' : '已更新矩形裁切與掃描效果。'),
        'success'
      );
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

    let drawCropStickersOverlayImg = null;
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
        if (drawCropStickersOverlayImg) {
          bgCtx.drawImage(drawCropStickersOverlayImg, 0, 0, w, h);
        }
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
      drawLastCanvasSize = { w, h };
    }

    async function openDrawModal(itemId) {
      const item = images.find((i) => i.id === itemId);
      if (!item || !drawModal) return;
      setPhotoEditInfo('drawPageInfo', 'drawFileInfo', itemId);
      drawActiveId = itemId;
      const hasSavedTextBoxes = Array.isArray(item.drawTextBoxes) && item.drawTextBoxes.length > 0;
      drawTool = hasSavedTextBoxes ? 'text' : 'eraser';
      drawBrush = Number(drawBrushSize && drawBrushSize.value) || 16;
      drawUndoStack = [];
      drawCropStickersOverlayImg = null;
      clearDrawTextOverlays();
      syncDrawToolUI();
      syncDrawColorUI();
      if (drawBrushSizeVal) drawBrushSizeVal.textContent = String(drawBrush);

      // 載入未含塗鴉的底圖 + 既有塗鴉透明層（若有）
      const rot = item.rotation || 0;
      const origRotImg = await loadImageWithRotation(item.originalDataUrl, rot);
      const effCropOpen = (!rot && item.cropQuad) ? quadToBoundingRect(item.cropQuad) : (!rot ? item.cropRect : null);
      const baseProcessed = processImageWithRectAndFilter(
        origRotImg,
        rot ? null : item.cropRect,
        item.scanFilter || globalScanFilter,
        globalBrightness + (item.brightnessOffset || 0),
        globalSharpness,
        getTextBrightnessOffset(),
        null,
        rot ? null : (item.cropQuad || null)
      );
      drawBaseImg = await loadImageElement(baseProcessed ? baseProcessed.dataUrl : item.dataUrl);

      // 若此頁有貼圖／Emoji，將其渲染到背景預覽層，方便對齊文字位置
      if (Array.isArray(item.cropOverlays) && item.cropOverlays.length > 0 && origRotImg.naturalWidth && origRotImg.naturalHeight) {
        try {
          const stickersFullUrl = await buildCombinedOverlayDataUrl(
            origRotImg.naturalWidth,
            origRotImg.naturalHeight,
            null,
            item.cropOverlays
          );
          if (stickersFullUrl) {
            const fullStickerImg = await loadImageWithRotation(stickersFullUrl, rot);
            if (effCropOpen && fullStickerImg.naturalWidth && fullStickerImg.naturalHeight) {
              const sx = Math.max(0, Math.round(effCropOpen.left * fullStickerImg.naturalWidth));
              const sy = Math.max(0, Math.round(effCropOpen.top * fullStickerImg.naturalHeight));
              const sw = Math.max(1, Math.min(fullStickerImg.naturalWidth - sx, Math.round((effCropOpen.right - effCropOpen.left) * fullStickerImg.naturalWidth)));
              const sh = Math.max(1, Math.min(fullStickerImg.naturalHeight - sy, Math.round((effCropOpen.bottom - effCropOpen.top) * fullStickerImg.naturalHeight)));
              const subS = document.createElement('canvas');
              subS.width = sw;
              subS.height = sh;
              subS.getContext('2d').drawImage(fullStickerImg, sx, sy, sw, sh, 0, 0, sw, sh);
              drawCropStickersOverlayImg = await loadImageElement(subS.toDataURL('image/png'));
              subS.width = 0;
              subS.height = 0;
            } else {
              drawCropStickersOverlayImg = fullStickerImg;
            }
          }
        } catch (_) {}
      }

      const rawDrawSrc = item.rawDrawOverlayDataUrl !== undefined ? item.rawDrawOverlayDataUrl : (Array.isArray(item.cropOverlays) && item.cropOverlays.length > 0 ? null : item.drawOverlayDataUrl);
      if (rawDrawSrc) {
        const fullOvImg = await loadImageWithRotation(rawDrawSrc, rot);
        if (effCropOpen && fullOvImg.naturalWidth && fullOvImg.naturalHeight) {
          const sx = Math.max(0, Math.round(effCropOpen.left * fullOvImg.naturalWidth));
          const sy = Math.max(0, Math.round(effCropOpen.top * fullOvImg.naturalHeight));
          const sw = Math.max(1, Math.min(fullOvImg.naturalWidth - sx, Math.round((effCropOpen.right - effCropOpen.left) * fullOvImg.naturalWidth)));
          const sh = Math.max(1, Math.min(fullOvImg.naturalHeight - sy, Math.round((effCropOpen.bottom - effCropOpen.top) * fullOvImg.naturalHeight)));
          const subC = document.createElement('canvas');
          subC.width = sw;
          subC.height = sh;
          subC.getContext('2d').drawImage(fullOvImg, sx, sy, sw, sh, 0, 0, sw, sh);
          drawExistingOverlayImg = await loadImageElement(subC.toDataURL('image/png'));
          subC.width = 0;
          subC.height = 0;
        } else {
          drawExistingOverlayImg = fullOvImg;
        }
      } else {
        drawExistingOverlayImg = null;
      }

      drawModal.classList.remove('hidden');
      pushHistoryLayer('draw');

      const renderSavedBoxesOnStage = () => {
        if (!hasSavedTextBoxes || !drawCanvas) return;
        clearDrawTextOverlays();
        const cw = drawLastCanvasSize.w || drawCanvas.getBoundingClientRect().width || 300;
        const ch = drawLastCanvasSize.h || drawCanvas.getBoundingClientRect().height || 300;
        item.drawTextBoxes.forEach((tb) => {
          if (!tb || !tb.text) return;
          const bx = Math.max(0, Math.min(cw - 36, (Number(tb.xPct) || 0) * cw));
          const by = Math.max(0, Math.min(ch - 24, (Number(tb.yPct) || 0) * ch));
          const bw = tb.wPct ? Math.max(48, Math.min(cw - bx, Number(tb.wPct) * cw)) : null;
          const fz = tb.fontSizePct ? Math.max(12, Math.round(Number(tb.fontSizePct) * ch)) : Math.max(14, Math.round(drawBrush * 1.5));
          createTextBoxAt(bx, by, {
            text: tb.text,
            color: tb.color || '#000000',
            fontSize: fz,
            widthPx: bw,
            skipFocus: true
          });
        });
        const allBoxes = drawTextOverlay ? drawTextOverlay.querySelectorAll('.draw-text-box') : [];
        setActiveTextBox(allBoxes.length > 0 ? allBoxes[allBoxes.length - 1] : null);
      };

      requestAnimationFrame(() => {
        fitDrawCanvas(false);
        pushDrawUndo();
        renderSavedBoxesOnStage();
        // 手機彈性版面若在首幀後才完成計算，於 60ms 後再同步一次尺寸與文字框座標
        setTimeout(() => {
          if (!drawModal || drawModal.classList.contains('hidden')) return;
          const wrap = drawCanvasWrap ? drawCanvasWrap.getBoundingClientRect() : null;
          if (wrap && wrap.width > 0 && wrap.height > 0) {
            const prevW = drawLastCanvasSize.w;
            const prevH = drawLastCanvasSize.h;
            fitDrawCanvas(false);
            if (Math.abs(drawLastCanvasSize.w - prevW) > 1 || Math.abs(drawLastCanvasSize.h - prevH) > 1) {
              renderSavedBoxesOnStage();
            }
          }
        }, 60);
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

    function setActiveTextBox(box) {
      activeTextBox = box || null;
      if (!drawTextOverlay) return;
      drawTextOverlay.querySelectorAll('.draw-text-wrap').forEach((w) => {
        const b = w.querySelector('.draw-text-box');
        const isSel = b && b === activeTextBox;
        if (b) {
          b.style.border = isSel ? '2px solid #3b82f6' : '1.5px dashed rgba(59,130,246,0.55)';
          b.style.background = isSel ? 'rgba(255,255,255,0.22)' : 'rgba(255,255,255,0.06)';
        }
        w.style.zIndex = isSel ? '6' : '5';
        w.querySelectorAll('.draw-text-move, .draw-text-width-handle, .draw-text-handle, .draw-text-del').forEach((h) => {
          h.style.display = isSel ? 'flex' : 'none';
        });
      });
    }

    function clearDrawTextOverlays() {
      if (drawTextOverlay) drawTextOverlay.innerHTML = '';
      activeTextBox = null;
    }

    function commitAllTextBoxesToCanvas() {
      if (!drawCanvas || !drawTextOverlay) return;
      const boxes = Array.from(drawTextOverlay.querySelectorAll('.draw-text-box'));
      if (boxes.length === 0) return;
      const nonEmpty = boxes.filter((b) => (b.innerText || '').replace(/\u00a0/g, ' ').trim().length > 0);
      if (nonEmpty.length === 0) {
        clearDrawTextOverlays();
        return;
      }
      pushDrawUndo();
      const canvasRect = drawCanvas.getBoundingClientRect();
      const ctx = drawCanvas.getContext('2d');
      nonEmpty.forEach((box) => {
        const content = (box.innerText || '').replace(/\u00a0/g, ' ').trim();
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
        const maxTextW = Math.max(20, br.width - 16);
        const rawLines = content.split('\n');
        const lines = [];
        rawLines.forEach((rawLine) => {
          if (!rawLine) { lines.push(''); return; }
          let cur = '';
          for (const ch of rawLine) {
            const test = cur + ch;
            if (cur && ctx.measureText(test).width > maxTextW) {
              lines.push(cur);
              cur = ch;
            } else {
              cur = test;
            }
          }
          if (cur) lines.push(cur);
        });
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

    function createTextBoxAt(x, y, preset = null) {
      if (!drawTextOverlay) return;
      // 移除先前空白未輸入任何字的框，但保留已輸入文字的所有文字框讓使用者可隨時點回去修改！
      Array.from(drawTextOverlay.querySelectorAll('.draw-text-wrap')).forEach((oldWrap) => {
        const oldBox = oldWrap.querySelector('.draw-text-box');
        const oldTxt = oldBox ? (oldBox.innerText || '').replace(/\u00a0/g, ' ').trim() : '';
        if (!oldTxt) oldWrap.remove();
      });

      let fontSize = (preset && preset.fontSize) ? preset.fontSize : Math.max(14, Math.round(drawBrush * 1.5));
      const boxColor = (preset && preset.color) ? preset.color : (drawColor || '#000000');
      const wrap = document.createElement('div');
      wrap.className = 'draw-text-wrap';
      wrap.style.cssText = [
        'position:absolute',
        `left:${Math.max(0, x)}px`,
        `top:${Math.max(0, y)}px`,
        'pointer-events:auto',
        'z-index:6'
      ].join(';');

      const box = document.createElement('div');
      box.className = 'draw-text-box';
      box.contentEditable = 'true';
      box.spellcheck = false;
      box.setAttribute('data-placeholder', '輸入文字');
      if (preset && preset.text) {
        box.innerText = preset.text;
      }
      box.style.cssText = [
        `font-size:${fontSize}px`,
        'font-weight:700',
        'font-family:"Noto Sans TC",Inter,sans-serif',
        `color:${boxColor}`,
        'text-shadow:0 0 2px rgba(255,255,255,0.9), 0 0 3px rgba(0,0,0,0.85)',
        'line-height:1.25',
        'min-width:3em',
        'min-height:1.2em',
        (preset && preset.widthPx) ? `width:${Math.round(preset.widthPx)}px` : '',
        (preset && preset.widthPx) ? 'max-width:none' : 'max-width:70vw',
        'padding:6px 8px',
        'margin:0',
        'border:2px solid #3b82f6',
        'border-radius:4px',
        'background:rgba(255,255,255,0.22)',
        'outline:none',
        'white-space:pre-wrap',
        'word-break:break-word',
        'cursor:text',
        'user-select:text',
        '-webkit-user-select:text'
      ].join(';');

      box.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
        setActiveTextBox(box);
      });
      box.addEventListener('focus', () => {
        setActiveTextBox(box);
      });

      // 左上：拖曳移動
      const moveHandle = document.createElement('div');
      moveHandle.className = 'draw-text-move';
      moveHandle.title = '拖曳移動';
      moveHandle.style.cssText = 'position:absolute;left:-10px;top:-10px;width:20px;height:20px;border-radius:999px;background:#3b82f6;border:2px solid #fff;cursor:grab;touch-action:none;z-index:7;display:flex;align-items:center;justify-content:center;';
      moveHandle.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        e.stopPropagation();
        setActiveTextBox(box);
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

      // 右上：刪除此文字框
      const delHandle = document.createElement('div');
      delHandle.className = 'draw-text-del';
      delHandle.title = '刪除此文字框';
      delHandle.innerHTML = '<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.8"><path d="M18 6L6 18M6 6l12 12"/></svg>';
      delHandle.style.cssText = 'position:absolute;right:-10px;top:-10px;width:20px;height:20px;border-radius:999px;background:#ef4444;border:2px solid #fff;cursor:pointer;touch-action:none;z-index:7;display:flex;align-items:center;justify-content:center;';
      delHandle.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        e.stopPropagation();
        wrap.remove();
        const remaining = drawTextOverlay.querySelectorAll('.draw-text-box');
        setActiveTextBox(remaining.length > 0 ? remaining[remaining.length - 1] : null);
      });

      // 右側中點：只調整文字框寬度（不改變字體高度）
      const widthHandle = document.createElement('div');
      widthHandle.className = 'draw-text-width-handle';
      widthHandle.title = '拖曳調整寬度';
      widthHandle.innerHTML = '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.5"><path d="M5 12h14M15 8l4 4-4 4M9 8l-4 4 4 4"/></svg>';
      widthHandle.style.cssText = 'position:absolute;right:-12px;top:50%;transform:translateY(-50%);width:24px;height:24px;border-radius:999px;background:#10b981;border:2px solid #fff;cursor:ew-resize;touch-action:none;z-index:7;display:flex;align-items:center;justify-content:center;';
      widthHandle.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        e.stopPropagation();
        setActiveTextBox(box);
        const startX = e.clientX;
        const startW = box.getBoundingClientRect().width;
        const stageRect = drawStage ? drawStage.getBoundingClientRect() : null;
        const wrapLeft = parseFloat(wrap.style.left) || 0;
        const maxAllowedW = stageRect ? Math.max(48, stageRect.width - wrapLeft - 4) : Math.max(48, window.innerWidth * 0.85);
        box.style.maxWidth = 'none';
        const onMove = (ev) => {
          const nextW = Math.max(48, Math.min(maxAllowedW, Math.round(startW + (ev.clientX - startX))));
          box.style.width = `${nextW}px`;
        };
        const onUp = () => {
          window.removeEventListener('pointermove', onMove);
          window.removeEventListener('pointerup', onUp);
        };
        window.addEventListener('pointermove', onMove);
        window.addEventListener('pointerup', onUp);
      });

      // 右下：拖曳縮放字級（同時調整寬高與字體大小）
      const resizeHandle = document.createElement('div');
      resizeHandle.className = 'draw-text-handle';
      resizeHandle.title = '拖曳調整字體大小';
      resizeHandle.innerHTML = '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.5"><path d="M21 15v6h-6M21 21L14 14M3 9V3h6M3 3l7 7"/></svg>';
      resizeHandle.style.cssText = 'position:absolute;right:-12px;bottom:-12px;width:24px;height:24px;border-radius:999px;background:#3b82f6;border:2px solid #fff;cursor:nwse-resize;touch-action:none;z-index:7;display:flex;align-items:center;justify-content:center;';
      resizeHandle.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        e.stopPropagation();
        setActiveTextBox(box);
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
      wrap.appendChild(delHandle);
      wrap.appendChild(widthHandle);
      wrap.appendChild(resizeHandle);
      drawTextOverlay.appendChild(wrap);
      setActiveTextBox(box);

      if (!preset || !preset.skipFocus) {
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
        const idx = images.findIndex((i) => i.id === drawActiveId);
        if (idx !== -1) images[idx].drawTextBoxes = [];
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
          // 1. 先保存純手繪塗鴉層（不含文字框），並將浮動文字框存成可重新編輯的結構資料 `drawTextBoxes`
          const freehandOnlyUrl = drawCanvas.toDataURL('image/png');
          const cRect = drawCanvas.getBoundingClientRect();
          const cw = cRect.width || drawLastCanvasSize.w || 1;
          const ch = cRect.height || drawLastCanvasSize.h || 1;
          const savedBoxes = [];
          if (drawTextOverlay) {
            drawTextOverlay.querySelectorAll('.draw-text-wrap').forEach((wrap) => {
              const box = wrap.querySelector('.draw-text-box');
              if (!box) return;
              const txt = (box.innerText || '').replace(/\u00a0/g, ' ').trim();
              if (!txt) return;
              const br = box.getBoundingClientRect();
              const fontSize = parseFloat(box.style.fontSize) || Math.max(14, Math.round(drawBrush * 1.5));
              savedBoxes.push({
                text: txt,
                color: box.style.color || drawColor || '#000000',
                xPct: Math.max(0, (br.left - cRect.left) / cw),
                yPct: Math.max(0, (br.top - cRect.top) / ch),
                wPct: box.style.width ? Math.max(0.05, br.width / cw) : null,
                fontSizePct: Math.max(0.01, fontSize / ch)
              });
            });
          }

          // 2. 將文字框燒錄至畫布以產生完整含文字的覆蓋層
          commitAllTextBoxesToCanvas();
          const overlayWithTextUrl = drawCanvas.toDataURL('image/png');

          const rot = images[idx].rotation || 0;
          const origRotImg = await loadImageWithRotation(images[idx].originalDataUrl, rot);
          if (rot) {
            images[idx].originalDataUrl = origRotImg.src;
            images[idx].cropRect = null;
            images[idx].cropQuad = null;
            images[idx].rotation = 0;
          }

          const alignLayerToFullFrame = async (layerUrl) => {
            const effCrop = images[idx].cropQuad ? quadToBoundingRect(images[idx].cropQuad) : images[idx].cropRect;
            if (!effCrop || !origRotImg.naturalWidth || !origRotImg.naturalHeight) return layerUrl;
            const maxDim = 2200;
            const scale = Math.min(1, maxDim / Math.max(1, origRotImg.naturalWidth, origRotImg.naturalHeight));
            const fw = Math.max(1, Math.round(origRotImg.naturalWidth * scale));
            const fh = Math.max(1, Math.round(origRotImg.naturalHeight * scale));
            const fullDrawCanvas = document.createElement('canvas');
            fullDrawCanvas.width = fw;
            fullDrawCanvas.height = fh;
            const fullDrawCtx = fullDrawCanvas.getContext('2d');
            const dx = Math.max(0, Math.round(effCrop.left * fw));
            const dy = Math.max(0, Math.round(effCrop.top * fh));
            const dw = Math.max(1, Math.min(fw - dx, Math.round((effCrop.right - effCrop.left) * fw)));
            const dh = Math.max(1, Math.min(fh - dy, Math.round((effCrop.bottom - effCrop.top) * fh)));
            const drawnStrokeImg = await loadImageElement(layerUrl);
            fullDrawCtx.drawImage(drawnStrokeImg, dx, dy, dw, dh);
            const resUrl = fullDrawCanvas.toDataURL('image/png');
            fullDrawCanvas.width = 0;
            fullDrawCanvas.height = 0;
            return resUrl;
          };

          const alignedFreehandUrl = await alignLayerToFullFrame(freehandOnlyUrl);
          const alignedWithTextUrl = savedBoxes.length > 0
            ? await alignLayerToFullFrame(overlayWithTextUrl)
            : alignedFreehandUrl;

          images[idx].rawDrawOverlayDataUrl = alignedFreehandUrl;
          images[idx].drawTextBoxes = savedBoxes;

          const combinedFromDraw = await buildCombinedOverlayDataUrl(
            origRotImg.naturalWidth,
            origRotImg.naturalHeight,
            alignedWithTextUrl,
            images[idx].cropOverlays || []
          );
          images[idx].drawOverlayDataUrl = combinedFromDraw;
          const overlayEl = combinedFromDraw ? await loadImageElement(combinedFromDraw) : null;
          const processed = processImageWithRectAndFilter(
            origRotImg,
            images[idx].cropRect,
            images[idx].scanFilter || globalScanFilter,
            globalBrightness + (images[idx].brightnessOffset || 0),
            globalSharpness,
            getTextBrightnessOffset(),
            overlayEl,
            images[idx].cropQuad || null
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
          showStatus('套用失敗：' + ((err && err.message) ? err.message : '請再試一次。'), 'error');
        }
      });
    }

    let drawLastCanvasSize = { w: 0, h: 0 };
    window.addEventListener('resize', () => {
      if (drawModal && !drawModal.classList.contains('hidden') && drawBaseImg && drawCanvas) {
        // 手機虛擬鍵盤彈出／收起會觸發 resize：先保留目前畫布已燒錄的筆跡與文字，並等比例調整浮動文字框座標，避免第 1 個文字框消失！
        const prevRect = drawCanvas.getBoundingClientRect();
        const prevW = prevRect.width || drawLastCanvasSize.w || 0;
        const prevH = prevRect.height || drawLastCanvasSize.h || 0;
        let snapshotImg = null;
        try {
          if (drawCanvas.width > 0 && drawCanvas.height > 0) {
            const snapUrl = drawCanvas.toDataURL('image/png');
            snapshotImg = new Image();
            snapshotImg.src = snapUrl;
          }
        } catch (_) {}

        const applyResizedDraw = () => {
          fitDrawCanvas(true);
          const nextRect = drawCanvas.getBoundingClientRect();
          const nextW = nextRect.width || 0;
          const nextH = nextRect.height || 0;
          if (snapshotImg && snapshotImg.complete && snapshotImg.naturalWidth > 0 && nextW > 0 && nextH > 0) {
            const dpr = Math.min(window.devicePixelRatio || 1, 2);
            const ctx = drawCanvas.getContext('2d');
            ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
            ctx.drawImage(snapshotImg, 0, 0, nextW, nextH);
          }
          if (drawTextOverlay && prevW > 0 && prevH > 0 && nextW > 0 && nextH > 0 && (Math.abs(nextW - prevW) > 1 || Math.abs(nextH - prevH) > 1)) {
            const sx = nextW / prevW;
            const sy = nextH / prevH;
            drawTextOverlay.querySelectorAll('.draw-text-wrap').forEach((wrap) => {
              const curL = parseFloat(wrap.style.left) || 0;
              const curT = parseFloat(wrap.style.top) || 0;
              wrap.style.left = `${Math.max(0, Math.round(curL * sx))}px`;
              wrap.style.top = `${Math.max(0, Math.round(curT * sy))}px`;
              const b = wrap.querySelector('.draw-text-box');
              if (b && b.style.width) {
                const bw = parseFloat(b.style.width) || 0;
                if (bw > 0) b.style.width = `${Math.max(48, Math.round(bw * sx))}px`;
              }
            });
          }
          drawLastCanvasSize = { w: nextW, h: nextH };
        };

        if (snapshotImg && !snapshotImg.complete) {
          snapshotImg.onload = applyResizedDraw;
        } else {
          applyResizedDraw();
        }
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
            if (directPdfMergeMode) {
              const [movedPdf] = directPdfFiles.splice(oldIndex, 1);
              directPdfFiles.splice(newIndex, 0, movedPdf);
            } else {
              const [moved] = images.splice(oldIndex, 1);
              images.splice(newIndex, 0, moved);
            }
            invalidatePdfCache();
            renderGrid();
          }
        }
      });
    }

