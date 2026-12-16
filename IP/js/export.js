    // PDF 產生與右下角頁碼繪製（頁碼字體縮小 15%）
    // =========================================================================
    function renderRotatedImageForPdf(item, quality) {
      return new Promise((resolve, reject) => {
        const img = new Image();
        img.onload = () => {
          // 保持原有高解析度像素尺寸（高畫質 2400px / 原畫質 4000px / 中畫質 1600px 不降低）
          const maxDim = quality >= 0.98 ? 4000 : quality >= 0.83 ? 2400 : quality >= 0.60 ? 1600 : 1200;
          let srcW = img.naturalWidth;
          let srcH = img.naturalHeight;

          if (srcW > maxDim || srcH > maxDim) {
            const scale = maxDim / Math.max(srcW, srcH);
            srcW = Math.round(srcW * scale);
            srcH = Math.round(srcH * scale);
          }

          const rot = item.rotation % 360;
          const swap = rot === 90 || rot === 270;
          const canvasW = swap ? srcH : srcW;
          const canvasH = swap ? srcW : srcH;

          const canvas = document.createElement('canvas');
          canvas.width = canvasW;
          canvas.height = canvasH;
          const ctx = canvas.getContext('2d');

          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, canvasW, canvasH);

          ctx.translate(canvasW / 2, canvasH / 2);
          ctx.rotate((rot * Math.PI) / 180);
          ctx.drawImage(img, -srcW / 2, -srcH / 2, srcW, srcH);

          // 保持高 JPEG 壓縮品質（尤其表格/細線頁面避免 8x8 DCT 色塊與鋸齒毛邊）
          const effectivePageMode = item.scanFilter || globalScanFilter;
          const isBwPage = effectivePageMode === 'bw';
          let pdfJpegQuality = quality;
          if (isBwPage) {
            pdfJpegQuality = quality >= 0.98 ? 0.98 : quality >= 0.83 ? 0.83 : quality >= 0.60 ? 0.78 : 0.60;
          } else {
            pdfJpegQuality = quality >= 0.98 ? 0.98 : quality >= 0.83 ? 0.83 : quality >= 0.60 ? 0.75 : 0.58;
          }

          drawWatermarkOnCanvas(ctx, canvasW, canvasH);
      const includeJpgPageNum = (typeof pageNumberMode !== 'undefined') ? (pageNumberMode === 'all') : Boolean(showPageNumbers);
      if (includeJpgPageNum && typeof item._pageIndex === 'number' && typeof item._totalPages === 'number') {
        const label = `Page ${item._pageIndex + 1}/${item._totalPages}`;
        const fontPx = Math.max(18, Math.round(Math.min(canvasW, canvasH) * 0.022));
        const padX = Math.max(8, Math.round(fontPx * 0.45));
        const padY = Math.max(5, Math.round(fontPx * 0.25));
        const edgeX = Math.max(14, Math.round(canvasW * 0.025));
        const edgeY = Math.max(14, Math.round(canvasH * 0.025));
        ctx.save();
        ctx.font = `600 ${fontPx}px Arial, sans-serif`;
        const textW = Math.ceil(ctx.measureText(label).width);
        const boxW = textW + padX * 2;
        const boxH = fontPx + padY * 2;
        const boxX = canvasW - edgeX - boxW;
        const boxY = canvasH - edgeY - boxH;
        ctx.fillStyle = 'rgba(255, 255, 255, 0.95)';
        ctx.strokeStyle = 'rgba(203, 213, 225, 0.9)';
        ctx.lineWidth = Math.max(1, Math.round(fontPx * 0.05));
        ctx.beginPath();
        if (typeof ctx.roundRect === 'function') {
          ctx.roundRect(boxX, boxY, boxW, boxH, Math.max(3, Math.round(fontPx * 0.15)));
        } else {
          ctx.rect(boxX, boxY, boxW, boxH);
        }
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#0f172a';
        ctx.textAlign = 'right';
        ctx.textBaseline = 'middle';
        ctx.fillText(label, boxX + boxW - padX, boxY + boxH * 0.52);
        ctx.restore();
      }
          const jpegDataUrl = canvas.toDataURL('image/jpeg', pdfJpegQuality);
          canvas.width = 0;
          canvas.height = 0;

          resolve({ dataUrl: jpegDataUrl, width: canvasW, height: canvasH });
        };
        img.onerror = reject;
        img.src = item.dataUrl;
      });
    }

    function drawBottomRightPageNumber(doc, pageIndex, totalPages, pageW, pageH) {
      const label = `Page ${pageIndex}/${totalPages}`;

      const fontSize = Math.max(8, Math.round(Math.min(pageW, pageH) * 0.047));
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(fontSize);

      const textW = doc.getTextWidth(label);
      const textH = fontSize * 0.352778;
      const padX = Math.max(2, textH * 0.5);
      const padY = Math.max(1.2, textH * 0.3);
      const edgeX = Math.max(5, Math.min(10, pageW * 0.03));
      const edgeY = Math.max(5, Math.min(10, pageH * 0.025));

      const boxW = textW + padX * 2;
      const boxH = textH + padY * 2;
      const boxX = pageW - edgeX - boxW;
      const boxY = pageH - edgeY - boxH;

      doc.setFillColor(255, 255, 255);
      doc.roundedRect(boxX, boxY, boxW, boxH, 1.2, 1.2, 'F');

      doc.setTextColor(15, 23, 42);
      const textBaselineY = boxY + padY + textH * 0.82;
      doc.text(label, boxX + boxW - padX, textBaselineY, { align: 'right' });
    }

    function getActiveNoteText() {
      const inp = document.getElementById('noteTextInput');
      if (inp && typeof inp.value === 'string') {
        return inp.value;
      }
      return typeof noteText === 'string' ? noteText : '李栢希';
    }

    function drawBottomLeftNote(doc, pageW, pageH) {
      if (!noteEnabled) return;
      const label = (getActiveNoteText() || '').trim();
      if (!label) return;

      const fontSize = Math.max(8, Math.round(Math.min(pageW, pageH) * 0.047));
      const textH = fontSize * 0.352778;
      const padX = Math.max(2, textH * 0.5);
      const padY = Math.max(1.2, textH * 0.3);
      const edgeX = Math.max(5, Math.min(10, pageW * 0.03));
      const edgeY = Math.max(5, Math.min(10, pageH * 0.025));

      // jsPDF 內建字型不支援中文，改以高解析度 Canvas 繪製中英文字樣再嵌入 PDF，確保「李栢希」等中文字完全清晰不亂碼
      const pxPerMm = 12; // ~305 DPI，確保放大無鋸齒
      const fontPx = Math.max(24, Math.round(textH * pxPerMm * 1.15));
      const measureCanvas = document.createElement('canvas');
      const mCtx = measureCanvas.getContext('2d');
      const fontSpec = `600 ${fontPx}px "Noto Sans TC", "PingFang TC", "Microsoft JhengHei", "Heiti TC", sans-serif`;
      mCtx.font = fontSpec;
      const measuredPx = Math.max(12, Math.ceil(mCtx.measureText(label).width));
      const textW = measuredPx / pxPerMm;

      const boxW = textW + padX * 2;
      const boxH = textH + padY * 2;
      const boxX = edgeX;
      const boxY = pageH - edgeY - boxH;

      const cw = Math.max(16, Math.round(boxW * pxPerMm));
      const ch = Math.max(12, Math.round(boxH * pxPerMm));
      const badgeCanvas = document.createElement('canvas');
      badgeCanvas.width = cw;
      badgeCanvas.height = ch;
      const bCtx = badgeCanvas.getContext('2d');

      // 白色圓角底框（與右下角頁碼一致）
      const rPx = Math.round(1.2 * pxPerMm);
      bCtx.fillStyle = '#ffffff';
      bCtx.beginPath();
      bCtx.moveTo(rPx, 0);
      bCtx.lineTo(cw - rPx, 0);
      bCtx.quadraticCurveTo(cw, 0, cw, rPx);
      bCtx.lineTo(cw, ch - rPx);
      bCtx.quadraticCurveTo(cw, ch, cw - rPx, ch);
      bCtx.lineTo(rPx, ch);
      bCtx.quadraticCurveTo(0, ch, 0, ch - rPx);
      bCtx.lineTo(0, rPx);
      bCtx.quadraticCurveTo(0, 0, rPx, 0);
      bCtx.closePath();
      bCtx.fill();

      bCtx.font = fontSpec;
      bCtx.fillStyle = '#0f172a';
      bCtx.textAlign = 'left';
      bCtx.textBaseline = 'middle';
      bCtx.fillText(label, Math.round(padX * pxPerMm), Math.round(ch * 0.52));

      const badgeDataUrl = badgeCanvas.toDataURL('image/png');
      badgeCanvas.width = 0;
      badgeCanvas.height = 0;

      doc.addImage(badgeDataUrl, 'PNG', boxX, boxY, boxW, boxH);
    }

    function getActiveWatermarkText() {
      const inp = document.getElementById('watermarkTextInput');
      if (inp && typeof inp.value === 'string') {
        return inp.value;
      }
      return typeof watermarkText === 'string' ? watermarkText : '不可傳閱';
    }

    function drawWatermarkOnCanvas(ctx, canvasW, canvasH) {
      const isOn = (typeof watermarkMode !== 'undefined')
        ? (watermarkMode === 'add')
        : Boolean(typeof watermarkEnabled !== 'undefined' && watermarkEnabled);
      if (!isOn) return;
      const wmText = (getActiveWatermarkText() || '').trim() || '不可傳閱';
      const fontPx = Math.max(36, Math.round(Math.min(canvasW, canvasH) * 0.14));
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalCompositeOperation = 'source-over';
      ctx.font = `bold ${fontPx}px "Noto Sans TC", "PingFang TC", "Microsoft JhengHei", "Heiti TC", sans-serif`;
      ctx.fillStyle = '#becee8';
      ctx.globalAlpha = 0.85;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      ctx.translate(canvasW / 2, canvasH / 2);
      ctx.rotate(-Math.PI / 6);
      ctx.fillText(wmText, 0, 0);
      ctx.restore();
    }


    function getSanitizedFilename() {
      const raw = (pdfFilenameInput && typeof pdfFilenameInput.value === 'string' && pdfFilenameInput.value.trim())
        ? pdfFilenameInput.value.trim()
        : defaultFilePrefix;
      const cleaned = raw.replace(/[<>:"/\\|?*]+/g, '-').replace(/\.pdf$/i, '') || defaultFilePrefix;
      return `${cleaned}.pdf`;
    }

    function getActivePdfPassword() {
      const inp = document.getElementById('pdfPasswordInput');
      const val = (inp && typeof inp.value === 'string') ? inp.value : (typeof pdfPasswordText === 'string' ? pdfPasswordText : '');
      const isOn = (typeof pdfPasswordEnabled !== 'undefined' && Boolean(pdfPasswordEnabled)) ||
        (document.getElementById('pdfPasswordToggle')?.getAttribute('aria-checked') === 'true');
      if (!isOn) return '';
      return val.trim();
    }

    function createPdfDocInstance(orient, formatSpec) {
      const opts = { orientation: orient, unit: 'mm', format: formatSpec, compress: true };
      const pwd = getActivePdfPassword();
      if (pwd) {
        opts.encryption = {
          userPassword: pwd,
          ownerPassword: pwd,
          userPermissions: ['print', 'modify', 'copy', 'annot-forms']
        };
      }
      if (typeof window.jsPDF === 'function') {
        return new window.jsPDF(opts);
      }
      if (window.jspdf && typeof window.jspdf.jsPDF === 'function') {
        return new window.jspdf.jsPDF(opts);
      }
      if (typeof jsPDF === 'function') {
        return new jsPDF(opts);
      }
      throw new Error('jsPDF 元件未載入（請檢查網路連線或重新整理頁面）');
    }

    async function renderMergedPdfPagesPass(mergedBytes, { removeWatermark = false, encryptPassword = false } = {}) {
      if (!removeWatermark && !encryptPassword) return mergedBytes;
      if (typeof pdfjsLib === 'undefined') {
        throw new Error('PDF 渲染元件未載入，請重新整理頁面後再試。');
      }
      try {
        pdfjsLib.GlobalWorkerOptions.workerSrc =
          'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
      } catch (_) {}

      const srcPdf = await pdfjsLib.getDocument({ data: mergedBytes.slice(0) }).promise;
      const numPages = srcPdf.numPages || 0;
      let doc = null;

      for (let i = 1; i <= numPages; i++) {
        const actionLabel = removeWatermark && encryptPassword
          ? '正在去水印並加密'
          : removeWatermark
            ? '正在移除第'
            : '正在加密第';
        showStatus(
          removeWatermark && !encryptPassword
            ? `正在移除第 ${i} / ${numPages} 頁水印…`
            : `${actionLabel} ${i} / ${numPages} 頁…`,
          'info'
        );
        const page = await srcPdf.getPage(i);
        const unscaled = page.getViewport({ scale: 1 });
        const pxToMm = 25.4 / 72;
        const pageW = Math.max(20, unscaled.width * pxToMm);
        const pageH = Math.max(20, unscaled.height * pxToMm);
        const orient = pageW >= pageH ? 'l' : 'p';

        const renderScale = Math.min(2.5, 2200 / Math.max(unscaled.width, unscaled.height));
        const vp = page.getViewport({ scale: renderScale });
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(40, Math.floor(vp.width));
        canvas.height = Math.max(40, Math.floor(vp.height));
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        await page.render({ canvasContext: ctx, viewport: vp }).promise;
        let imgUrl = canvas.toDataURL('image/jpeg', 0.92);
        canvas.width = 0;
        canvas.height = 0;

        if (removeWatermark && typeof removeWatermarkFromPdfPageImage === 'function') {
          try {
            const cleaned = await removeWatermarkFromPdfPageImage(imgUrl);
            if (cleaned && cleaned.dataUrl) {
              imgUrl = cleaned.dataUrl;
            }
          } catch (wmErr) {
            console.warn(`第 ${i} 頁去水印略過:`, wmErr);
          }
        }

        if (!doc) {
          doc = createPdfDocInstance(orient, [pageW, pageH]);
        } else {
          doc.addPage([pageW, pageH], orient);
        }
        doc.addImage(imgUrl, 'JPEG', 0, 0, pageW, pageH, undefined, 'FAST');
      }

      const outBuf = doc.output('arraybuffer');
      return new Uint8Array(outBuf);
    }

    async function encryptMergedPdfBytesWithPassword(mergedBytes) {
      const pwd = getActivePdfPassword();
      if (!pwd) return mergedBytes;
      return await renderMergedPdfPagesPass(mergedBytes, {
        removeWatermark: false,
        encryptPassword: true
      });
    }

    async function buildPdfBlob() {
      const pageSize = (pageSizeSelect && pageSizeSelect.value) || 'a4';
      const imageFit = selectedImageFit || 'cover';
      const quality = selectedQuality || 0.83;
      const margin = Number.isFinite(Number(selectedMargin)) ? Number(selectedMargin) : 0;
      const targetImages = (typeof getTargetExportImages === 'function') ? getTargetExportImages() : images;
      const totalPages = targetImages.length;
      if (!totalPages) {
        throw new Error('沒有符合頁碼範圍的可匯出頁面');
      }

      let doc = null;

      for (let i = 0; i < totalPages; i++) {
        showStatus(`正在處理第 ${i + 1} / ${totalPages} 頁...`, 'info');
        let pageItemForPdf = targetImages[i];
        const pMode = (pageItemForPdf && pageItemForPdf.scanFilter)
          ? pageItemForPdf.scanFilter
          : ((typeof globalScanFilter !== 'undefined' && globalScanFilter) ? globalScanFilter : 'none_bw');
        if (pMode === 'none_bw' && pageItemForPdf && pageItemForPdf.originalDataUrl && typeof processImageWithRectAndFilter === 'function' && typeof loadImageElement === 'function') {
          try {
            const origEl = await loadImageElement(pageItemForPdf.originalDataUrl);
            const ovEl = pageItemForPdf.drawOverlayDataUrl ? await loadImageElement(pageItemForPdf.drawOverlayDataUrl) : null;
            const bwRes = processImageWithRectAndFilter(
              origEl,
              pageItemForPdf.cropRect,
              'bw',
              8,
              globalSharpness,
              -12,
              ovEl,
              pageItemForPdf.cropQuad || null
            );
            if (bwRes && bwRes.dataUrl) {
              pageItemForPdf = Object.assign({}, pageItemForPdf, {
                dataUrl: bwRes.dataUrl,
                width: bwRes.width,
                height: bwRes.height
              });
            }
          } catch (_) {}
        }
        const rendered = await renderRotatedImageForPdf(pageItemForPdf, quality);
        if (!rendered || !rendered.dataUrl || !rendered.width || !rendered.height) {
          throw new Error(`第 ${i + 1} 頁影像資料無效`);
        }

        let pageW, pageH;

        if (pageSize === 'fit') {
          const pxToMm = 25.4 / 96;
          pageW = Math.max(20, rendered.width * pxToMm);
          pageH = Math.max(20, rendered.height * pxToMm);
          const orient = pageW >= pageH ? 'l' : 'p';

          if (!doc) {
            doc = createPdfDocInstance(orient, [pageW, pageH]);
          } else {
            doc.addPage([pageW, pageH], orient);
          }

          doc.addImage(rendered.dataUrl, 'JPEG', 0, 0, pageW, pageH, undefined, 'FAST');
        } else {
          const isLandscapePhoto = rendered.width > rendered.height;
          const orient = (selectedOrientation === 'landscape' || isLandscapePhoto) ? 'l' : 'p';
          const formatSpec = pageSize === 'f4' ? [210, 330] : pageSize;
          if (!doc) {
            doc = createPdfDocInstance(orient, formatSpec);
          } else {
            doc.addPage(formatSpec, orient);
          }

          pageW = doc.internal.pageSize.getWidth();
          pageH = doc.internal.pageSize.getHeight();
          const topMargin = margin;
          const includePdfPageNum = (typeof pageNumberMode !== 'undefined') ? (pageNumberMode !== 'none') : Boolean(showPageNumbers);
          const bottomMargin = includePdfPageNum ? Math.max(margin, 14) : margin;
          const availW = Math.max(10, pageW - margin * 2);
          const availH = Math.max(10, pageH - topMargin - bottomMargin);

          const imgRatio = rendered.width / rendered.height;
          const boxRatio = availW / availH;
          const useContainForRotatedMismatch = (selectedOrientation === 'portrait' && isLandscapePhoto);

          let drawW, drawH, offsetX, offsetY;

          if (imageFit === 'cover' && !useContainForRotatedMismatch) {
            if (imgRatio > boxRatio) {
              drawH = availH;
              drawW = drawH * imgRatio;
            } else {
              drawW = availW;
              drawH = drawW / imgRatio;
            }
            offsetX = margin + (availW - drawW) / 2;
            offsetY = topMargin + (availH - drawH) / 2;
          } else {
            if (imgRatio > boxRatio) {
              drawW = availW;
              drawH = drawW / imgRatio;
            } else {
              drawH = availH;
              drawW = drawH * imgRatio;
            }
            offsetX = margin + (availW - drawW) / 2;
            offsetY = topMargin + (availH - drawH) / 2;
          }

          doc.addImage(rendered.dataUrl, 'JPEG', offsetX, offsetY, drawW, drawH, undefined, 'FAST');
        }

        const includePdfPageNum = (typeof pageNumberMode !== 'undefined') ? (pageNumberMode !== 'none') : Boolean(showPageNumbers);
        if (includePdfPageNum) {
          drawBottomRightPageNumber(doc, i + 1, totalPages, pageW, pageH);
        }
        if (noteEnabled) {
          drawBottomLeftNote(doc, pageW, pageH);
        }
      }

      const filename = getSanitizedFilename();
      const blob = doc.output('blob');
      lastGeneratedBlob = blob;
      lastGeneratedFilename = filename;
      return { blob, filename };
    }

    function triggerDownload(blob, filename) {
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 5000);
    }

    async function ensurePdfReady() {
      if (lastGeneratedBlob) {
        return { blob: lastGeneratedBlob, filename: lastGeneratedFilename };
      }
      return await buildPdfBlob();
    }


    function dataUrlToCleanPngOrJpgBytes(dataUrl) {
      return new Promise((resolve, reject) => {
        const isPng = /^data:image\/png/i.test(dataUrl);
        const isJpg = /^data:image\/jpe?g/i.test(dataUrl);
        if (isPng || isJpg) {
          try {
            const b64 = dataUrl.split(',')[1] || '';
            const bin = atob(b64);
            const bytes = new Uint8Array(bin.length);
            for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
            resolve({ bytes, isPng });
            return;
          } catch (_) {}
        }
        const img = new Image();
        img.onload = () => {
          const c = document.createElement('canvas');
          c.width = img.naturalWidth || 100;
          c.height = img.naturalHeight || 100;
          const ctx = c.getContext('2d');
          ctx.drawImage(img, 0, 0);
          const pngUrl = c.toDataURL('image/png');
          c.width = 0;
          c.height = 0;
          const b64 = pngUrl.split(',')[1] || '';
          const bin = atob(b64);
          const bytes = new Uint8Array(bin.length);
          for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
          resolve({ bytes, isPng: true });
        };
        img.onerror = reject;
        img.src = dataUrl;
      });
    }


    function decodePdfLibStreamBytes(rawStream) {
      if (!rawStream) return null;
      try {
        if (typeof PDFLib.decodePDFRawStream === 'function') {
          const decoded = PDFLib.decodePDFRawStream(rawStream);
          if (decoded && typeof decoded.decode === 'function') {
            return decoded.decode();
          }
        }
      } catch (_) {}
      if (rawStream.contents instanceof Uint8Array) {
        return rawStream.contents;
      }
      return null;
    }

    function bytesToLatin1(u8) {
      if (!u8 || !u8.length) return '';
      let out = '';
      const chunk = 0x8000;
      for (let i = 0; i < u8.length; i += chunk) {
        out += String.fromCharCode.apply(null, u8.subarray(i, i + chunk));
      }
      return out;
    }

    function latin1ToBytes(str) {
      const out = new Uint8Array(str.length);
      for (let i = 0; i < str.length; i++) {
        out[i] = str.charCodeAt(i) & 0xff;
      }
      return out;
    }

    function collectTranslucentExtGStates(ctx, resDict) {
      const translucent = new Set();
      if (!resDict || typeof resDict.get !== 'function') return translucent;
      const gsRef = resDict.get(PDFLib.PDFName.of('ExtGState'));
      const gsDict = gsRef ? ctx.lookup(gsRef) : null;
      if (!gsDict || typeof gsDict.entries !== 'function') return translucent;

      for (const [k, vRef] of gsDict.entries()) {
        const gsObj = ctx.lookup(vRef);
        if (!gsObj || typeof gsObj.get !== 'function') continue;
        const caVal = gsObj.get(PDFLib.PDFName.of('ca'));
        const CAVal = gsObj.get(PDFLib.PDFName.of('CA'));
        const caNum = caVal && typeof caVal.asNumber === 'function' ? caVal.asNumber() : Number(caVal ? String(caVal) : 1);
        const CANum = CAVal && typeof CAVal.asNumber === 'function' ? CAVal.asNumber() : Number(CAVal ? String(CAVal) : 1);
        if ((Number.isFinite(caNum) && caNum > 0.01 && caNum < 0.65) ||
            (Number.isFinite(CANum) && CANum > 0.01 && CANum < 0.65)) {
          translucent.add(String(k).replace(/^\//, ''));
        }
      }
      return translucent;
    }

    function hasDiagonalTransformInPdfStream(streamText) {
      if (!streamText) return false;
      const matRe = /([+-]?\d*\.?\d+)\s+([+-]?\d*\.?\d+)\s+([+-]?\d*\.?\d+)\s+([+-]?\d*\.?\d+)\s+([+-]?\d*\.?\d+)\s+([+-]?\d*\.?\d+)\s+(?:Tm|cm)\b/g;
      let m;
      while ((m = matRe.exec(streamText)) !== null) {
        const a = parseFloat(m[1]);
        const b = parseFloat(m[2]);
        const c = parseFloat(m[3]);
        const d = parseFloat(m[4]);
        const norm1 = Math.hypot(a, b) || 1;
        const norm2 = Math.hypot(c, d) || 1;
        const sin1 = Math.abs(b) / norm1;
        const sin2 = Math.abs(c) / norm2;
        if (sin1 > 0.12 && sin1 < 0.98 && sin2 > 0.12 && sin2 < 0.98) {
          return true;
        }
      }
      return false;
    }

    function isLightColorOnlyStream(streamText) {
      if (!streamText) return false;
      const rgbRe = /([+-]?\d*\.?\d+)\s+([+-]?\d*\.?\d+)\s+([+-]?\d*\.?\d+)\s+(?:rg|RG)\b/g;
      let m;
      let foundColor = false;
      while ((m = rgbRe.exec(streamText)) !== null) {
        foundColor = true;
        const r = parseFloat(m[1]);
        const g = parseFloat(m[2]);
        const b = parseFloat(m[3]);
        const lum = 0.299 * r + 0.587 * g + 0.114 * b;
        if (lum < 0.72) return false;
      }
      const grayRe = /([+-]?\d*\.?\d+)\s+(?:g|G)\b/g;
      while ((m = grayRe.exec(streamText)) !== null) {
        foundColor = true;
        const gv = parseFloat(m[1]);
        if (gv < 0.72) return false;
      }
      return foundColor;
    }

    function stripWatermarkOpsFromStreamText(streamText, translucentGsNames, removedXobjNames) {
      let s = streamText;

      // 1. 移除標記為 Watermark 的 Marked Content 區塊 (/Watermark ... BDC ... EMC 或 /Artifact << /Subtype /Watermark >> BDC ... EMC)
      s = s.replace(/\/(?:Watermark|Artifact)\b[^\n]*?\bBDC\b[\s\S]*?\bEMC\b/g, (blk) => {
        return /Watermark/i.test(blk) ? '' : blk;
      });

      // 2. 移除已刪除的浮水印 XObject 呼叫 (/FmX Do)
      if (removedXobjNames && removedXobjNames.size > 0) {
        for (const xName of removedXobjNames) {
          const esc = xName.replace(/[-/\\^$*+?.()|[\]{}]/g, '\\$&');
          s = s.replace(new RegExp(`\\/${esc}\\s+Do\\b`, 'g'), '');
        }
      }

      // 3. 移除斜向旋轉文字區塊 (BT ... Tm ... ET)
      s = s.replace(/\bBT\b[\s\S]*?\bET\b/g, (btBlk) => {
        if (hasDiagonalTransformInPdfStream(btBlk)) {
          return '';
        }
        if (translucentGsNames && translucentGsNames.size > 0) {
          for (const gsName of translucentGsNames) {
            const esc = gsName.replace(/[-/\\^$*+?.()|[\]{}]/g, '\\$&');
            if (new RegExp(`\\/${esc}\\s+gs\\b`).test(btBlk)) {
              return '';
            }
          }
        }
        return btBlk;
      });

      // 4. 移除獨立的 q ... Q 圖形區塊（若使用半透明浮水印 ExtGState，或同時具有斜向旋轉矩陣與淺色填色）
      s = s.replace(/\bq\b(?:(?!\bq\b)[\s\S])*?\bQ\b/g, (qBlk) => {
        if (translucentGsNames && translucentGsNames.size > 0) {
          for (const gsName of translucentGsNames) {
            const esc = gsName.replace(/[-/\\^$*+?.()|[\]{}]/g, '\\$&');
            if (new RegExp(`\\/${esc}\\s+gs\\b`).test(qBlk)) {
              return '';
            }
          }
        }
        if (hasDiagonalTransformInPdfStream(qBlk) && isLightColorOnlyStream(qBlk)) {
          return '';
        }
        return qBlk;
      });

      return s;
    }

    function stripWatermarkFromPdfLibPage(mergedPdf, page) {
      const ctx = mergedPdf.context;

      // A. 移除 /Watermark 與 /Stamp 註解
      const annotsRef = page.node.get(PDFLib.PDFName.of('Annots'));
      const annots = annotsRef ? ctx.lookup(annotsRef) : null;
      if (annots && typeof annots.size === 'function') {
        for (let aIdx = annots.size() - 1; aIdx >= 0; aIdx--) {
          const annotObj = ctx.lookup(annots.get(aIdx));
          if (annotObj && typeof annotObj.get === 'function') {
            const sub = annotObj.get(PDFLib.PDFName.of('Subtype'));
            const subStr = sub ? String(sub) : '';
            if (subStr === '/Watermark' || subStr === '/Stamp') {
              annots.remove(aIdx);
            }
          }
        }
      }

      const resRef = page.node.get(PDFLib.PDFName.of('Resources'));
      const resDict = resRef ? ctx.lookup(resRef) : null;
      const pageTranslucentGs = collectTranslucentExtGStates(ctx, resDict);
      const removedXobjNames = new Set();

      // B. 檢查頁面 Resources 中的 Form XObject（含命名浮水印、半透明圖層、斜向文字／淺色斜向向量浮水印）
      if (resDict && typeof resDict.get === 'function') {
        const xobjRef = resDict.get(PDFLib.PDFName.of('XObject'));
        const xobjDict = xobjRef ? ctx.lookup(xobjRef) : null;
        if (xobjDict && typeof xobjDict.entries === 'function') {
          for (const [k, vRef] of xobjDict.entries()) {
            const cleanKey = String(k || '').replace(/^\//, '');
            const keyLower = cleanKey.toLowerCase();
            const xobj = ctx.lookup(vRef);
            if (!xobj || typeof xobj.get !== 'function') continue;
            const sub = String(xobj.get(PDFLib.PDFName.of('Subtype')) || '');
            if (sub !== '/Form') continue;

            let isWmForm = keyLower.includes('watermark') || keyLower.includes('wm');

            const pieceInfo = xobj.get(PDFLib.PDFName.of('PieceInfo'));
            if (pieceInfo && /Watermark/i.test(String(pieceInfo))) {
              isWmForm = true;
            }

            const ocRef = xobj.get(PDFLib.PDFName.of('OC'));
            if (ocRef) {
              const ocObj = ctx.lookup(ocRef);
              const ocName = ocObj && typeof ocObj.get === 'function' ? String(ocObj.get(PDFLib.PDFName.of('Name')) || '') : '';
              if (/watermark|浮水印|水印/i.test(ocName)) {
                isWmForm = true;
              }
            }

            const formResRef = xobj.get(PDFLib.PDFName.of('Resources'));
            const formRes = formResRef ? ctx.lookup(formResRef) : resDict;
            const formGs = collectTranslucentExtGStates(ctx, formRes);
            const rawBytes = decodePdfLibStreamBytes(xobj);
            const formText = rawBytes ? bytesToLatin1(rawBytes) : '';

            if (!isWmForm && formText) {
              let usesTranslucent = false;
              for (const gsName of formGs) {
                const esc = gsName.replace(/[-/\\^$*+?.()|[\]{}]/g, '\\$&');
                if (new RegExp(`\\/${esc}\\s+gs\\b`).test(formText)) {
                  usesTranslucent = true;
                  break;
                }
              }
              if (usesTranslucent && (hasDiagonalTransformInPdfStream(formText) || isLightColorOnlyStream(formText) || formText.length < 4000)) {
                isWmForm = true;
              }
              if (!isWmForm && hasDiagonalTransformInPdfStream(formText) && isLightColorOnlyStream(formText)) {
                isWmForm = true;
              }
            }

            if (isWmForm) {
              xobjDict.delete(k);
              removedXobjNames.add(cleanKey);
            } else if (formText && typeof ctx.flateStream === 'function') {
              const cleanedForm = stripWatermarkOpsFromStreamText(formText, formGs, null);
              if (cleanedForm !== formText) {
                const newFormStream = ctx.flateStream(latin1ToBytes(cleanedForm), xobj.dict);
                xobjDict.set(k, ctx.register(newFormStream));
              }
            }
          }
        }
      }

      // C. 清理頁面主 Contents 串流內的浮水印指令
      const contentsRef = page.node.get(PDFLib.PDFName.of('Contents'));
      if (contentsRef && typeof ctx.flateStream === 'function') {
        const resolvedContents = ctx.lookup(contentsRef);
        const streamRefs = [];
        if (resolvedContents && typeof resolvedContents.size === 'function') {
          for (let idx = 0; idx < resolvedContents.size(); idx++) {
            streamRefs.push(resolvedContents.get(idx));
          }
        } else if (contentsRef) {
          streamRefs.push(contentsRef);
        }

        if (streamRefs.length > 0) {
          const newRefs = [];
          let changed = false;
          for (const sRef of streamRefs) {
            const sObj = ctx.lookup(sRef);
            const rawBytes = decodePdfLibStreamBytes(sObj);
            if (!rawBytes) {
              newRefs.push(sRef);
              continue;
            }
            const origText = bytesToLatin1(rawBytes);
            const cleanedText = stripWatermarkOpsFromStreamText(origText, pageTranslucentGs, removedXobjNames);
            if (cleanedText !== origText) {
              const newStream = ctx.flateStream(latin1ToBytes(cleanedText));
              newRefs.push(ctx.register(newStream));
              changed = true;
            } else {
              newRefs.push(sRef);
            }
          }
          if (changed) {
            if (newRefs.length === 1) {
              page.node.set(PDFLib.PDFName.of('Contents'), newRefs[0]);
            } else {
              page.node.set(PDFLib.PDFName.of('Contents'), ctx.obj(newRefs));
            }
          }
        }
      }
    }

    async function buildDirectMergedPdfBlob() {
      if (typeof PDFLib === 'undefined' || !PDFLib.PDFDocument) {
        throw new Error('PDF 合併元件尚未載入，請重新整理頁面後再試。');
      }
      const mergedPdf = await PDFLib.PDFDocument.create();
      let totalMergedPages = 0;

      for (let i = 0; i < directPdfFiles.length; i++) {
        const item = directPdfFiles[i];
        showStatus(`正在合併第 ${i + 1} / ${directPdfFiles.length} 個 PDF（${item.name}）…`, 'info');
        const srcDoc = await PDFLib.PDFDocument.load(item.arrayBuffer, { ignoreEncryption: true });
        const allIndices = srcDoc.getPageIndices();
        const orderedIndices = (Array.isArray(item.pageOrder) && item.pageOrder.length === allIndices.length)
          ? item.pageOrder.filter((idx) => Number.isInteger(idx) && idx >= 0 && idx < allIndices.length)
          : allIndices;
        const copiedPages = await mergedPdf.copyPages(srcDoc, orderedIndices);
        const rots = Array.isArray(item.pageRotations) ? item.pageRotations : [];
        const ovs = Array.isArray(item.pageOverlays) ? item.pageOverlays : [];

        for (let pageIdx = 0; pageIdx < copiedPages.length; pageIdx++) {
          const origPageIdx = orderedIndices[pageIdx] ?? pageIdx;
          const p = copiedPages[pageIdx];

          // 「去水」模式：深度移除匯入 PDF 頁面中的浮水印（註解、半透明 ExtGState、斜向浮水印 XObject / 文字 / 向量圖層）
          if (typeof watermarkMode !== 'undefined' && watermarkMode === 'remove' && PDFLib.PDFName) {
            try {
              stripWatermarkFromPdfLibPage(mergedPdf, p);
            } catch (wmStripErr) {
              console.warn('移除合併 PDF 浮水印物件略過:', wmStripErr);
            }
          }
          const extraDeg = ((rots[origPageIdx] || 0) % 360 + 360) % 360;
          const origAngle = (p.getRotation && typeof p.getRotation().angle === 'number') ? p.getRotation().angle : 0;
          const finalAngle = ((origAngle + extraDeg) % 360 + 360) % 360;
          if (extraDeg !== 0 && typeof PDFLib.degrees === 'function') {
            p.setRotation(PDFLib.degrees(finalAngle));
          }

          const pageOverlayList = Array.isArray(ovs[origPageIdx]) ? ovs[origPageIdx] : [];
          if (pageOverlayList.length > 0) {
            const rawW = p.getWidth();
            const rawH = p.getHeight();
            const swapped = finalAngle === 90 || finalAngle === 270;
            const visW = swapped ? rawH : rawW;
            const visH = swapped ? rawW : rawH;

            for (const ov of pageOverlayList) {
              if (!ov || !ov.dataUrl) continue;
              const { bytes, isPng } = await dataUrlToCleanPngOrJpgBytes(ov.dataUrl);
              const embedded = isPng ? await mergedPdf.embedPng(bytes) : await mergedPdf.embedJpg(bytes);
              const imgAspect = embedded.height / Math.max(1, embedded.width);
              const drawW = visW * ((Number(ov.wPct) || 40) / 100);
              const drawH = drawW * imgAspect;
              const visX = visW * ((Number(ov.xPct) || 0) / 100);
              const visYTop = visH * ((Number(ov.yPct) || 0) / 100);
              const cssRotDeg = Number(ov.rotDeg) || 0;

              // Visual center in top-left screen coordinates: (visCx, visCyTop) inside (visW x visH)
              const visCx = visX + drawW / 2;
              const visCyTop = visYTop + drawH / 2;

              // Map visual center + clockwise CSS rotation `cssRotDeg` into raw unrotated PDF page coords (rawW x rawH) + CCW PDF angle
              let rawCx = (visCx / Math.max(1, visW)) * rawW;
              let rawCy = rawH - (visCyTop / Math.max(1, visH)) * rawH;
              let pdfCcwDeg = -cssRotDeg;

              if (finalAngle === 90) {
                rawCx = (visCyTop / Math.max(1, visH)) * rawW;
                rawCy = rawH - (visCx / Math.max(1, visW)) * rawH;
                pdfCcwDeg = 90 - cssRotDeg;
              } else if (finalAngle === 180) {
                rawCx = rawW - (visCx / Math.max(1, visW)) * rawW;
                rawCy = (visCyTop / Math.max(1, visH)) * rawH;
                pdfCcwDeg = 180 - cssRotDeg;
              } else if (finalAngle === 270) {
                rawCx = rawW - (visCyTop / Math.max(1, visH)) * rawW;
                rawCy = rawH - (visCx / Math.max(1, visW)) * rawH;
                pdfCcwDeg = 270 - cssRotDeg;
              }

              const theta = (pdfCcwDeg * Math.PI) / 180;
              const cosT = Math.cos(theta);
              const sinT = Math.sin(theta);
              const originX = rawCx - (drawW / 2) * cosT + (drawH / 2) * sinT;
              const originY = rawCy - (drawW / 2) * sinT - (drawH / 2) * cosT;

              p.drawImage(embedded, {
                x: originX,
                y: originY,
                width: drawW,
                height: drawH,
                rotate: PDFLib.degrees(pdfCcwDeg)
              });
            }
          }

          mergedPdf.addPage(p);
        }
        totalMergedPages += copiedPages.length;
      }

      let mergedBytes = await mergedPdf.save();
      const shouldRemoveWm = typeof watermarkMode !== 'undefined' && watermarkMode === 'remove';
      const shouldEncrypt = Boolean(getActivePdfPassword());
      if (shouldRemoveWm || shouldEncrypt) {
        mergedBytes = await renderMergedPdfPagesPass(mergedBytes, {
          removeWatermark: shouldRemoveWm,
          encryptPassword: shouldEncrypt
        });
      }
      const filename = getSanitizedFilename();
      const blob = new Blob([mergedBytes], { type: 'application/pdf' });
      lastGeneratedBlob = blob;
      lastGeneratedFilename = filename;
      return { blob, filename, totalMergedPages };
    }

    async function handleConvertAndDownload() {
      if (directPdfMergeMode) {
        if (directPdfFiles.length === 0 || isConverting) return;
        isConverting = true;
        updatePdfPageCount();
        showStatus('正在直接合併 PDF…', 'info');

        try {
          const { blob, filename, totalMergedPages } = await buildDirectMergedPdfBlob();
          triggerDownload(blob, filename);
          showStatus(`已合併下載「${filename}」（共 ${directPdfFiles.length} 份 PDF，${totalMergedPages} 頁${getActivePdfPassword() ? '，已設密碼保護' : ''}）。`, 'success');
        } catch (err) {
          console.error('直接合併 PDF 失敗:', err);
          showStatus(`合併 PDF 失敗：${(err && err.message) || '請確認 PDF 未受密碼保護'}`, 'error');
        } finally {
          isConverting = false;
          updatePdfPageCount();
        }
        return;
      }

      const targetImages = (typeof getTargetExportImages === 'function') ? getTargetExportImages() : images;
      if (images.length === 0 || isConverting) return;
      if (targetImages.length === 0) {
        showStatus('頁碼範圍無效或超出總頁數，請檢查「頁頁」輸入（例如：1,3,5 或 1-10, 21-30）。', 'error');
        return;
      }
      isConverting = true;
      updatePdfPageCount();
      showStatus('正在建立 PDF…', 'info');

      try {
        if (typeof normalizeFilenameEndTag === 'function') {
          try { normalizeFilenameEndTag(null); } catch (_) {}
        }
        const { blob, filename } = await buildPdfBlob();
        triggerDownload(blob, filename);
        showStatus(`已下載「${filename}」（共 ${targetImages.length} 頁${getActivePdfPassword() ? '，已設密碼保護' : ''}）。`, 'success');
      } catch (err) {
        console.error('建立 PDF 失敗:', err);
        const detail = (err && (err.message || String(err))) || '';
        showStatus(`建立 PDF 失敗${detail ? '：' + detail : '，請嘗試降低圖片品質後重試。'}`, 'error');
      } finally {
        isConverting = false;
        updatePdfPageCount();
      }
    }

    // 建立 PDF 按鈕（手機底部 + 頂部 + 隱藏桌面按鈕）
    if (convertBtn) convertBtn.addEventListener('click', handleConvertAndDownload);
    if (headerConvertBtn) headerConvertBtn.addEventListener('click', handleConvertAndDownload);
    if (mobileConvertBtn) mobileConvertBtn.addEventListener('click', handleConvertAndDownload);

    // 匯出 JPG：把已匯入／處理後的照片下載成真正的圖片檔（不是檔名圖）
    function getJpgBaseName() {
      if (typeof normalizeFilenameEndTag === 'function') {
        normalizeFilenameEndTag(null);
      }
      const raw = (pdfFilenameInput.value || defaultFilePrefix).trim();
      let cleaned = raw.replace(/[<>:"/\\|?*]+/g, '-').replace(/\.pdf$/i, '').replace(/_+$/g, '');
      cleaned = cleaned.trim() || defaultFilePrefix.replace(/_+$/g, '');
      return cleaned;
    }

    function loadImageFromSrc(src) {
      return new Promise((resolve, reject) => {
        const img = new Image();
        img.onload = () => resolve(img);
        img.onerror = () => reject(new Error('圖片載入失敗'));
        img.src = src;
      });
    }

    function canvasToJpegBlob(canvas, quality) {
      return new Promise((resolve, reject) => {
        if (canvas.toBlob) {
          canvas.toBlob(
            (blob) => (blob && blob.size > 0 ? resolve(blob) : reject(new Error('toBlob 失敗'))),
            'image/jpeg',
            quality
          );
        } else {
          try {
            const dataUrl = canvas.toDataURL('image/jpeg', quality);
            fetch(dataUrl)
              .then((r) => r.blob())
              .then((blob) => (blob && blob.size > 0 ? resolve(blob) : reject(new Error('blob 為空'))))
              .catch(reject);
          } catch (err) {
            reject(err);
          }
        }
      });
    }

    /** 把一頁（含旋轉）輸出成 JPEG Blob；若模式為「原黑」(none_bw) 或「彩黑」(color_bw)，JPG 輸出套用「黑白」(bw) 效果 */
    async function renderPageToJpegBlob(item, quality) {
      const pageMode = (item && item.scanFilter) ? item.scanFilter : ((typeof globalScanFilter !== 'undefined' && globalScanFilter) ? globalScanFilter : 'none_bw');
      let sourceUrl = item.dataUrl;

      const forceBwOnJpgExport = (pageMode === 'color_bw' || pageMode === 'none_bw' || pageMode === 'bw');
      if (forceBwOnJpgExport && item.originalDataUrl && typeof processImageWithRectAndFilter === 'function' && typeof loadImageElement === 'function') {
        try {
          const origImgEl = await loadImageElement(item.originalDataUrl);
          const overlayEl = item.drawOverlayDataUrl ? await loadImageElement(item.drawOverlayDataUrl) : null;
          const bwBrightness = pageMode === 'none_bw' ? 8 : (globalBrightness + (item.brightnessOffset || 0));
          const bwTextOffset = pageMode === 'none_bw' ? -12 : (typeof getTextBrightnessOffset === 'function' ? getTextBrightnessOffset() : 0);
          const bwProcessed = processImageWithRectAndFilter(
            origImgEl,
            item.cropRect,
            'bw',
            bwBrightness,
            globalSharpness,
            bwTextOffset,
            overlayEl,
            item.cropQuad || null
          );
          if (bwProcessed && bwProcessed.dataUrl) {
            sourceUrl = bwProcessed.dataUrl;
          }
        } catch (err) {
          console.warn('原黑／彩黑模式匯出 JPG 轉黑白失敗，改用現有影像:', err);
        }
      }

      const img = await loadImageFromSrc(sourceUrl);
      if (!img.naturalWidth || !img.naturalHeight) {
        throw new Error('圖片尺寸無效');
      }

      const maxDim = quality >= 0.98 ? 4000 : quality >= 0.83 ? 2400 : quality >= 0.60 ? 1600 : 1200;
      let srcW = img.naturalWidth;
      let srcH = img.naturalHeight;
      if (srcW > maxDim || srcH > maxDim) {
        const scale = maxDim / Math.max(srcW, srcH);
        srcW = Math.round(srcW * scale);
        srcH = Math.round(srcH * scale);
      }

      const rot = (item.rotation || 0) % 360;
      const swap = rot === 90 || rot === 270;
      const canvasW = swap ? srcH : srcW;
      const canvasH = swap ? srcW : srcH;

      const canvas = document.createElement('canvas');
      canvas.width = canvasW;
      canvas.height = canvasH;
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvasW, canvasH);

      if (rot === 0) {
        ctx.drawImage(img, 0, 0, srcW, srcH);
      } else {
        ctx.translate(canvasW / 2, canvasH / 2);
        ctx.rotate((rot * Math.PI) / 180);
        ctx.drawImage(img, -srcW / 2, -srcH / 2, srcW, srcH);
      }

      drawWatermarkOnCanvas(ctx, canvasW, canvasH);
      if (forceBwOnJpgExport && canvasW > 0 && canvasH > 0) {
        try {
          const imgD = ctx.getImageData(0, 0, canvasW, canvasH);
          const px = imgD.data;
          for (let k = 0; k < px.length; k += 4) {
            const gray = (px[k] * 77 + px[k + 1] * 150 + px[k + 2] * 29) >> 8;
            px[k] = px[k + 1] = px[k + 2] = gray;
          }
          ctx.putImageData(imgD, 0, 0);
        } catch (_) {}
      }
      const blob = await canvasToJpegBlob(canvas, quality);
      canvas.width = 0;
      canvas.height = 0;
      return blob;
    }

    function downloadBlobAsFile(blob, filename) {
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      a.style.display = 'none';
      document.body.appendChild(a);
      a.click();
      setTimeout(() => {
        try { a.remove(); } catch (_) {}
        URL.revokeObjectURL(url);
      }, 2500);
    }

    async function copyBlankFilenameToClipboard() {
      const rawName = (typeof getSanitizedFilename === 'function')
        ? getSanitizedFilename()
        : ((pdfFilenameInput && pdfFilenameInput.value) || defaultFilePrefix).trim().replace(/[<>:"/\|?*]+/g, '-');
      const cleanedBase = (typeof stripAllEndTags === 'function')
        ? stripAllEndTags(rawName)
        : rawName.replace(/\.pdf$/i, '').replace(/_(fill|ans)(?=$|[^a-zA-Z])/gi, '').replace(/__+/g, '_').replace(/_+$/g, '');
      const fullFilename = `${cleanedBase}_blank`;
      let copied = false;
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        try {
          await navigator.clipboard.writeText(fullFilename);
          copied = true;
        } catch (_) {}
      }
      if (!copied) {
        try {
          const ta = document.createElement('textarea');
          ta.value = fullFilename;
          ta.setAttribute('readonly', '');
          ta.style.position = 'fixed';
          ta.style.opacity = '0';
          document.body.appendChild(ta);
          ta.select();
          ta.setSelectionRange(0, fullFilename.length);
          copied = document.execCommand('copy');
          document.body.removeChild(ta);
        } catch (_) {}
      }
      if (copied) {
        const copyBtn = document.getElementById('copyFilenameBtn');
        if (copyBtn) {
          const normalClass = 'touch-btn min-h-[34px] px-3.5 py-1 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-sm font-bold shadow-xs transition-all';
          const activeClass = 'touch-btn min-h-[34px] px-3.5 py-1 rounded-xl border border-emerald-600 bg-emerald-600 text-white text-sm font-bold shadow-sm transition-all';
          copyBtn.textContent = '已抄';
          copyBtn.className = activeClass;
          if (copyBtn._resetTimer) clearTimeout(copyBtn._resetTimer);
          copyBtn._resetTimer = setTimeout(() => {
            copyBtn.textContent = '抄';
            copyBtn.className = normalClass;
          }, 1200);
        }
      }
      return copied ? fullFilename : null;
    }

    async function handleExportJpgs() {
      if (images.length === 0 || isConverting) return;
      const targetImages = (typeof getTargetExportImages === 'function') ? getTargetExportImages() : images;
      if (targetImages.length === 0) {
        showStatus('頁碼範圍無效或超出總頁數，請檢查「頁頁」輸入（例如：1,3,5 或 1-10, 21-30）。', 'error');
        return;
      }
      isConverting = true;
      updatePdfPageCount();
      const base = getJpgBaseName();
      const quality = selectedQuality || 0.83;
      const total = targetImages.length;
      const copiedBlankName = await copyBlankFilenameToClipboard();

      try {
        // 只有 1 張：直接下載單一 JPG
        if (total === 1) {
          showStatus('正在匯出照片…', 'info');
          const blob = await renderPageToJpegBlob(Object.assign({}, targetImages[0], { _pageIndex: 0, _totalPages: total }), quality);
          if (!blob || blob.size < 100) throw new Error('輸出空白');
          downloadBlobAsFile(blob, `${base}.jpg`);
          showStatus(
            copiedBlankName
              ? `已匯出 1 張照片，並已複製檔名：${copiedBlankName}`
              : '已匯出 1 張照片。',
            'success'
          );
          return;
        }

        // 多張：手機瀏覽器通常只允許一次下載 → 打包成一個 ZIP
        if (typeof JSZip === 'undefined') {
          showStatus('ZIP 元件未載入，改為逐張下載…', 'info');
          let ok = 0;
          for (let i = 0; i < total; i++) {
            showStatus(`正在匯出照片 ${i + 1} / ${total}…`, 'info');
            const blob = await renderPageToJpegBlob(Object.assign({}, targetImages[i], { _pageIndex: i, _totalPages: total }), quality);
            if (!blob || blob.size < 100) continue;
            downloadBlobAsFile(blob, `${base}_${i + 1}.jpg`);
            ok++;
            await new Promise((r) => setTimeout(r, 700));
          }
          showStatus(
            ok > 0
              ? `已嘗試匯出 ${ok} 張${copiedBlankName ? `，並已複製檔名：${copiedBlankName}` : ''}`
              : '匯出失敗。',
            ok > 0 ? 'success' : 'error'
          );
          return;
        }

        showStatus(`正在打包 ${total} 張照片…`, 'info');
        const zip = new JSZip();
        const exportTime = new Date();
        for (let i = 0; i < total; i++) {
          showStatus(`正在加入第 ${i + 1} / ${total} 張…`, 'info');
          const blob = await renderPageToJpegBlob(Object.assign({}, targetImages[i], { _pageIndex: i, _totalPages: total }), quality);
          if (!blob || blob.size < 100) {
            throw new Error(`第 ${i + 1} 頁輸出空白`);
          }
          zip.file(`${base}_${i + 1}.jpg`, blob, { date: exportTime });
        }

        showStatus('正在產生 ZIP 檔…', 'info');
        const zipBlob = await zip.generateAsync({
          type: 'blob',
          compression: 'DEFLATE',
          compressionOptions: { level: 6 }
        });
        downloadBlobAsFile(zipBlob, `${base}.zip`);
        showStatus(
          copiedBlankName
            ? `已匯出 ${total} 張照片（ZIP），並已複製檔名：${copiedBlankName}`
            : `已匯出 ${total} 張照片（ZIP 壓縮檔）。請解壓後即可看到全部照片。`,
          'success'
        );
      } catch (err) {
        console.error('匯出 JPG 失敗:', err);
        showStatus('匯出照片失敗，請再試一次。', 'error');
      } finally {
        isConverting = false;
        updatePdfPageCount();
      }
    }

    if (headerExportJpgBtn) headerExportJpgBtn.addEventListener('click', handleExportJpgs);
    if (mobileExportJpgBtn) mobileExportJpgBtn.addEventListener('click', handleExportJpgs);

    // =========================================================================
    // 狀態提示列
    // =========================================================================
    let statusTimer = null;
    function showStatus(text, type = 'info') {
      if (!statusMessage) return;
      statusMessage.textContent = text;
      statusMessage.classList.remove('hidden');
      const base = 'text-xs font-medium text-center py-2 px-3 rounded-xl fixed bottom-24 left-1/2 -translate-x-1/2 z-[70] max-w-sm w-[90%] shadow-lg border ';
      if (type === 'error') {
        statusMessage.className = base + 'bg-rose-50 dark:bg-rose-950/90 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800';
      } else if (type === 'success') {
        statusMessage.className = base + 'bg-emerald-50 dark:bg-emerald-950/90 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800';
      } else {
        statusMessage.className = base + 'bg-indigo-50 dark:bg-indigo-950/90 text-indigo-700 dark:text-indigo-300 border-indigo-200 dark:border-indigo-800';
      }

      if (statusTimer) clearTimeout(statusTimer);
      statusTimer = setTimeout(() => {
        statusMessage.classList.add('hidden');
      }, 5000);
    }

    const bootSubj = (typeof DEFAULT_APP_CONFIG !== 'undefined' && DEFAULT_APP_CONFIG.defaultSubject) || 'C';
    const bootItem = (typeof DEFAULT_APP_CONFIG !== 'undefined' && DEFAULT_APP_CONFIG.defaultItem) || '中默';
    showFilenameShortcuts(bootSubj);
    if (typeof highlightActiveMainShortcut === 'function') {
      highlightActiveMainShortcut(bootSubj, bootItem);
    }
    renderGrid();
  