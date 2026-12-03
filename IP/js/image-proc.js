    // =========================================================================
    // 文件標準矩形邊緣偵測、直接矩形裁切、降噪銳利化、大黑塊轉深灰與色彩濾鏡引擎
    // =========================================================================
    function loadImageElement(src) {
      return new Promise((resolve, reject) => {
        const img = new Image();
        img.onload = () => resolve(img);
        img.onerror = reject;
        img.src = src;
      });
    }

    /** 依頁面旋轉角度載入圖片（供裁切／畫筆預覽） */
    async function loadImageWithRotation(src, rotation = 0) {
      const img = await loadImageElement(src);
      const rot = ((rotation % 360) + 360) % 360;
      if (!rot) return img;

      const swap = rot === 90 || rot === 270;
      const canvas = document.createElement('canvas');
      canvas.width = swap ? img.naturalHeight : img.naturalWidth;
      canvas.height = swap ? img.naturalWidth : img.naturalHeight;
      const ctx = canvas.getContext('2d');
      ctx.translate(canvas.width / 2, canvas.height / 2);
      ctx.rotate((rot * Math.PI) / 180);
      ctx.drawImage(img, -img.naturalWidth / 2, -img.naturalHeight / 2);

      const dataUrl = canvas.toDataURL('image/jpeg', 0.95);
      canvas.width = 0;
      canvas.height = 0;
      return loadImageElement(dataUrl);
    }

    function applyPostProcess(imgData, w, h, filterMode, brightness, sharpness, textBrightOffset = 0) {
      const data = imgData.data;
      const offsetVal = typeof textBrightOffset === 'number' ? textBrightOffset : (textBrightOffset ? -12 : 0);
      const textMode = offsetVal !== 0;
      const textBrightness = brightness + offsetVal;

      if (filterMode === 'bw') {
        const len = w * h;
        const lum = new Uint8Array(len);
        for (let i = 0, p = 0; i < len; i++, p += 4) {
          lum[i] = (data[p] * 77 + data[p + 1] * 150 + data[p + 2] * 29) >> 8;
        }

        // 1. 輕量保邊降噪（rangeThresh=14，避免把斜拍遠處細小筆畫的間隙抹糊）
        const denoised = new Uint8Array(len);
        const rangeThresh = 14;
        for (let y = 0; y < h; y++) {
          const row = y * w;
          for (let x = 0; x < w; x++) {
            const idx = row + x;
            const c = lum[idx];
            if (x === 0 || x === w - 1 || y === 0 || y === h - 1) {
              denoised[idx] = c;
              continue;
            }
            let sum = c * 3;
            let weight = 3;
            const n1 = lum[idx - 1];
            const n2 = lum[idx + 1];
            const n3 = lum[idx - w];
            const n4 = lum[idx + w];

            if (Math.abs(n1 - c) <= rangeThresh) { sum += n1; weight++; }
            if (Math.abs(n2 - c) <= rangeThresh) { sum += n2; weight++; }
            if (Math.abs(n3 - c) <= rangeThresh) { sum += n3; weight++; }
            if (Math.abs(n4 - c) <= rangeThresh) { sum += n4; weight++; }

            denoised[idx] = (sum / weight) | 0;
          }
        }

        // 2. 局部紙張背景估計 + 景深去模糊（筆畫脊線收緊反銳化）+ 高對比二值化
        const w1 = w + 1;
        const lumSat = new Int32Array(w1 * (h + 1));
        for (let y = 0; y < h; y++) {
          let rowSum = 0;
          const srcRow = y * w;
          const prevSatRow = y * w1;
          const curSatRow = (y + 1) * w1;
          for (let x = 0; x < w; x++) {
            rowSum += denoised[srcRow + x];
            lumSat[curSatRow + x + 1] = lumSat[prevSatRow + x + 1] + rowSum;
          }
        }

        const bgRadius = Math.max(18, Math.round(Math.min(w, h) * 0.028));
        const fineRadius = Math.max(7, Math.round(Math.min(w, h) * 0.011));
        const sharpAmount = sharpness > 0 ? (sharpness / 100) * 2.1 : 0.55;
        const globalPivotFull = 148 - brightness;
        const globalPivotText = 148 - textBrightness;
        const contrast = 3.65;
        const bwOut = new Uint8Array(len);

        for (let y = 0; y < h; y++) {
          const row = y * w;
          const y0 = Math.max(0, y - bgRadius);
          const y1 = Math.min(h, y + bgRadius + 1);
          const satY0 = y0 * w1;
          const satY1 = y1 * w1;

          const fy0 = Math.max(0, y - fineRadius);
          const fy1 = Math.min(h, y + fineRadius + 1);
          const fsatY0 = fy0 * w1;
          const fsatY1 = fy1 * w1;

          for (let x = 0; x < w; x++) {
            const idx = row + x;
            const rawVal = denoised[idx];
            let val = rawVal;

            const x0 = Math.max(0, x - bgRadius);
            const x1 = Math.min(w, x + bgRadius + 1);
            const localArea = (x1 - x0) * (y1 - y0);
            const localSum = lumSat[satY1 + x1] - lumSat[satY0 + x1] - lumSat[satY1 + x0] + lumSat[satY0 + x0];
            const localMean = localSum / localArea;

            const fx0 = Math.max(0, x - fineRadius);
            const fx1 = Math.min(w, x + fineRadius + 1);
            const fineArea = (fx1 - fx0) * (fy1 - fy0);
            const fineSum = lumSat[fsatY1 + fx1] - lumSat[fsatY0 + fx1] - lumSat[fsatY1 + fx0] + lumSat[fsatY0 + fx0];
            const fineMean = fineSum / fineArea;

            // 景深去模糊（Unsharp Deconvolution）：
            // 以 3x3 與 5x5 局部模糊均值作雙向反銳化：
            // 筆畫正中心（比周圍更暗）會被壓得更黑；筆畫外圍暈開的模糊邊（比筆畫中心亮）會被推向純白，避免糊字沾黏！
            if (x > 2 && x < w - 3 && y > 2 && y < h - 3) {
              const blur3 = (
                denoised[idx - 1] + denoised[idx + 1] +
                denoised[idx - w] + denoised[idx + w] +
                denoised[idx - w - 1] + denoised[idx - w + 1] +
                denoised[idx + w - 1] + denoised[idx + w + 1]
              ) * 0.125;
              const blur5 = (
                denoised[idx - 2] + denoised[idx + 2] +
                denoised[idx - w * 2] + denoised[idx + w * 2] +
                denoised[idx - w * 2 - 2] + denoised[idx - w * 2 + 2] +
                denoised[idx + w * 2 - 2] + denoised[idx + w * 2 + 2]
              ) * 0.125;

              const detail3 = rawVal - blur3;
              const detail5 = rawVal - blur5;
              if (Math.abs(detail3) > 2) {
                val += detail3 * sharpAmount;
              }
              if (Math.abs(detail5) > 3) {
                val += detail5 * (sharpAmount * 0.65);
              }
            }

            // 自適應局部紙面基準（跟隨遠暗近亮梯度）
            const adaptiveBg = Math.max(localMean, fineMean);
            const localShift = Math.max(-72, Math.min(24, (adaptiveBg - 175) * 0.88));
            let pivot = globalPivotFull + localShift;

            // 遠端微弱筆畫救援（僅強化真正筆畫脊線，不擴張外圍暈邊）
            const strokeDrop = fineMean - rawVal;
            if (strokeDrop >= 11) {
              const rescueBoost = Math.min(22, (strokeDrop - 10) * 1.15);
              pivot += rescueBoost;
            }

            if (textMode && x > 0 && x < w - 1 && y > 0 && y < h - 1) {
              const localAvg = (denoised[idx - 1] + denoised[idx + 1] + denoised[idx - w] + denoised[idx + w]) * 0.25;
              if (rawVal < localAvg - 6 || strokeDrop >= 11) {
                pivot = Math.max(pivot, globalPivotText + localShift + (strokeDrop >= 11 ? 8 : 0));
              }
            }

            val = (val - pivot) * contrast + 128;

            if (val >= 195) val = 255;
            else if (val < 20) val = 0;

            bwOut[idx] = val;
          }
        }

        // 3. 筆畫鄰接潔白淨化：
        //    凡是淺灰/中灰像素（val > 88），必須在 2px 半徑內相連到真正的深色文字核心（<= 88），
        //    否則一律視為紙張陰影/灰斑雜質直接漂白為 255 純白（徹底消除邊緣灰塊髒污！）
        const cleanedBw = new Uint8Array(bwOut);
        for (let y = 0; y < h; y++) {
          const row = y * w;
          const y0 = Math.max(0, y - 2);
          const y1 = Math.min(h - 1, y + 2);
          for (let x = 0; x < w; x++) {
            const idx = row + x;
            const v = bwOut[idx];
            if (v > 88 && v < 255) {
              const x0 = Math.max(0, x - 2);
              const x1 = Math.min(w - 1, x + 2);
              let hasDarkCore = false;
              for (let ny = y0; ny <= y1 && !hasDarkCore; ny++) {
                const nRow = ny * w;
                for (let nx = x0; nx <= x1; nx++) {
                  if (bwOut[nRow + nx] <= 88) {
                    hasDarkCore = true;
                    break;
                  }
                }
              }
              if (!hasDarkCore) {
                cleanedBw[idx] = 255;
              }
            }
          }
        }

        // 4. 建立深色像素積分圖（Integral Image），區分「大面積黑塊/黑框」與「文字筆畫」
        const sat = new Int32Array(w1 * (h + 1));
        for (let y = 0; y < h; y++) {
          let rowSum = 0;
          const srcRow = y * w;
          const prevSatRow = y * w1;
          const curSatRow = (y + 1) * w1;
          for (let x = 0; x < w; x++) {
            if (cleanedBw[srcRow + x] < 85) rowSum++;
            sat[curSatRow + x + 1] = sat[prevSatRow + x + 1] + rowSum;
          }
        }

        // 局部視窗半徑約為短邊 1.2%（文字筆畫周圍有白紙密度低，實心黑框密度高）
        const r = Math.max(6, Math.round(Math.min(w, h) * 0.012));
        const targetDeepGrey = 105;

        for (let y = 0; y < h; y++) {
          const y0 = Math.max(0, y - r);
          const y1 = Math.min(h, y + r + 1);
          const row = y * w;
          const satY0 = y0 * w1;
          const satY1 = y1 * w1;

          for (let x = 0; x < w; x++) {
            const idx = row + x;
            let val = cleanedBw[idx];

            if (val < targetDeepGrey) {
              const x0 = Math.max(0, x - r);
              const x1 = Math.min(w, x + r + 1);
              const area = (x1 - x0) * (y1 - y0);
              const darkCount = sat[satY1 + x1] - sat[satY0 + x1] - sat[satY1 + x0] + sat[satY0 + x0];
              const density = darkCount / area;

              // 密度超過 78% 代表屬於大面積實心黑區（非文字），漸進調亮為深灰色
              if (density > 0.78) {
                const blend = Math.min(1, (density - 0.78) / 0.14);
                val = Math.round(val + (targetDeepGrey - val) * blend);
              }
            }

            const p = idx * 4;
            data[p] = data[p + 1] = data[p + 2] = val;
          }
        }
        return;
      }

      if (sharpness > 0 && w > 2 && h > 2) {
        const src = new Uint8ClampedArray(data);
        const k = (sharpness / 100) * 1.0;
        const rowStride = w * 4;

        for (let y = 1; y < h - 1; y++) {
          let idx = (y * w + 1) * 4;
          for (let x = 1; x < w - 1; x++) {
            const up = idx - rowStride;
            const dn = idx + rowStride;
            const lt = idx - 4;
            const rt = idx + 4;

            for (let c = 0; c < 3; c++) {
              const avg = (src[up + c] + src[dn + c] + src[lt + c] + src[rt + c]) * 0.25;
              const diff = src[idx + c] - avg;
              if (Math.abs(diff) > 10) {
                data[idx + c] = src[idx + c] + diff * k;
              }
            }
            idx += 4;
          }
        }
      }

      if (filterMode === 'enhance' || brightness !== 0 || textMode) {
        // 先建文字遮罩（比鄰域暗的像素）
        let isText = null;
        if (textMode) {
          isText = new Uint8Array(w * h);
          for (let y = 1; y < h - 1; y++) {
            for (let x = 1; x < w - 1; x++) {
              const idx = y * w + x;
              const p = idx * 4;
              const lum = (data[p] * 77 + data[p + 1] * 150 + data[p + 2] * 29) >> 8;
              const pL = ((y * w + (x - 1)) * 4);
              const pR = ((y * w + (x + 1)) * 4);
              const pU = (((y - 1) * w + x) * 4);
              const pD = (((y + 1) * w + x) * 4);
              const avg = (
                ((data[pL] * 77 + data[pL + 1] * 150 + data[pL + 2] * 29) >> 8) +
                ((data[pR] * 77 + data[pR + 1] * 150 + data[pR + 2] * 29) >> 8) +
                ((data[pU] * 77 + data[pU + 1] * 150 + data[pU + 2] * 29) >> 8) +
                ((data[pD] * 77 + data[pD + 1] * 150 + data[pD + 2] * 29) >> 8)
              ) * 0.25;
              if (lum < avg - 8 || lum < 140) isText[idx] = 1;
            }
          }
        }

        for (let y = 0; y < h; y++) {
          for (let x = 0; x < w; x++) {
            const idx = y * w + x;
            const i = idx * 4;
            const bri = (textMode && isText && isText[idx]) ? textBrightness : brightness;
            if (filterMode === 'enhance') {
              data[i]     = (data[i]     - 20) * 1.22 + bri;
              data[i + 1] = (data[i + 1] - 20) * 1.22 + bri;
              data[i + 2] = (data[i + 2] - 20) * 1.22 + bri;
            } else if (bri !== 0) {
              data[i]     = data[i]     + bri;
              data[i + 1] = data[i + 1] + bri;
              data[i + 2] = data[i + 2] + bri;
            }
          }
        }
      }
    }

    function processImageWithRectAndFilter(img, cropRect, filterMode = 'bw', brightness = 12, sharpness = 43, textBrightOffset = 0, overlayImg = null) {
      const hasCrop = !!cropRect;
      const hasOverlay = !!overlayImg;
      const hasTextOffset = typeof textBrightOffset === 'number' ? textBrightOffset !== 0 : !!textBrightOffset;
      // 「原圖」模式（filterMode === 'none'）直接保留原始色彩與畫質，不套用灰階/二值化；有裁切或塗鴉層時仍輸出裁切/合成結果
      const needsPixelFilter = filterMode !== 'none' && (filterMode === 'bw' || filterMode === 'enhance' || brightness !== 0 || sharpness > 0 || hasTextOffset);

      if (!hasCrop && !needsPixelFilter && !hasOverlay) {
        return { dataUrl: img.src, width: img.naturalWidth, height: img.naturalHeight };
      }

      const sx = hasCrop ? Math.max(0, Math.round(cropRect.left * img.naturalWidth)) : 0;
      const sy = hasCrop ? Math.max(0, Math.round(cropRect.top * img.naturalHeight)) : 0;
      const sw = hasCrop
        ? Math.max(20, Math.min(img.naturalWidth - sx, Math.round((cropRect.right - cropRect.left) * img.naturalWidth)))
        : img.naturalWidth;
      const sh = hasCrop
        ? Math.max(20, Math.min(img.naturalHeight - sy, Math.round((cropRect.bottom - cropRect.top) * img.naturalHeight)))
        : img.naturalHeight;

      const maxWorkDim = 2200;
      const scale = Math.min(1, maxWorkDim / Math.max(sw, sh));
      const outW = Math.max(20, Math.round(sw * scale));
      const outH = Math.max(20, Math.round(sh * scale));

      const canvas = document.createElement('canvas');
      canvas.width = outW;
      canvas.height = outH;
      const ctx = canvas.getContext('2d', { willReadFrequently: needsPixelFilter });
      ctx.drawImage(img, sx, sy, sw, sh, 0, 0, outW, outH);

      if (needsPixelFilter) {
        const imgData = ctx.getImageData(0, 0, outW, outH);
        applyPostProcess(imgData, outW, outH, filterMode, brightness, sharpness, textBrightOffset);
        ctx.putImageData(imgData, 0, 0);
      }

      if (hasOverlay) {
        ctx.drawImage(overlayImg, 0, 0, outW, outH);
      }

      const dataUrl = canvas.toDataURL('image/jpeg', 0.92);
      canvas.width = 0;
      canvas.height = 0;

      return { dataUrl, width: outW, height: outH };
    }

    // 精準貼合紙張邊緣的矩形裁切偵測（優先完整保留紙張實體邊界，即使空白處沒有文字也不裁掉）
    function detectDocumentRect(img) {
      const maxDetectDim = 420;
      const scale = Math.min(1, maxDetectDim / Math.max(img.naturalWidth, img.naturalHeight));
      const w = Math.max(40, Math.round(img.naturalWidth * scale));
      const h = Math.max(40, Math.round(img.naturalHeight * scale));

      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      ctx.drawImage(img, 0, 0, w, h);
      const rgba = ctx.getImageData(0, 0, w, h).data;

      const whiteness = new Float32Array(w * h);
      const lumArr = new Float32Array(w * h);
      for (let i = 0, p = 0; i < w * h; i++, p += 4) {
        const r = rgba[p], g = rgba[p + 1], b = rgba[p + 2];
        const lum = 0.299 * r + 0.587 * g + 0.114 * b;
        const sat = Math.max(r, g, b) - Math.min(r, g, b);
        lumArr[i] = lum;
        // 低彩度白紙得分更高；桌面若偏灰/有色會被壓低
        whiteness[i] = lum - sat * 1.15;
      }

      // 中心區域估計紙張白度（取偏亮的一半）
      const centerWhite = [];
      const centerLum = [];
      const cx0 = Math.floor(w * 0.22), cx1 = Math.floor(w * 0.78);
      const cy0 = Math.floor(h * 0.22), cy1 = Math.floor(h * 0.78);
      for (let y = cy0; y < cy1; y += 2) {
        for (let x = cx0; x < cx1; x += 2) {
          const idx = y * w + x;
          centerWhite.push(whiteness[idx]);
          centerLum.push(lumArr[idx]);
        }
      }
      centerWhite.sort((a, b) => a - b);
      centerLum.sort((a, b) => a - b);
      const brightStart = Math.floor(centerWhite.length * 0.35);
      let paperWhite = 0, paperLum = 0;
      const brightCount = Math.max(1, centerWhite.length - brightStart);
      for (let i = brightStart; i < centerWhite.length; i++) {
        paperWhite += centerWhite[i];
        paperLum += centerLum[i];
      }
      paperWhite /= brightCount;
      paperLum /= brightCount;

      // 邊框估計背景
      const borderWhite = [];
      const bx = Math.max(2, Math.floor(w * 0.035));
      const by = Math.max(2, Math.floor(h * 0.035));
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          if (x < bx || x >= w - bx || y < by || y >= h - by) {
            borderWhite.push(whiteness[y * w + x]);
          }
        }
      }
      borderWhite.sort((a, b) => a - b);
      const bgWhite = borderWhite[Math.floor(borderWhite.length * 0.45)] || 0;

      const queue = new Int32Array(w * h);
      let paperRect = null;

      // 方法 A：從邊框 flood-fill 背景，找出最大紙張連通區（對淺色桌面放寬門檻）
      if (paperWhite - bgWhite >= 14) {
        const thresh = bgWhite + (paperWhite - bgWhite) * 0.38;
        const outside = new Uint8Array(w * h);
        let head = 0, tail = 0;

        const enqueueIfBg = (x, y) => {
          const idx = y * w + x;
          if (!outside[idx] && whiteness[idx] < thresh) {
            outside[idx] = 1;
            queue[tail++] = idx;
          }
        };

        for (let x = 0; x < w; x++) { enqueueIfBg(x, 0); enqueueIfBg(x, h - 1); }
        for (let y = 0; y < h; y++) { enqueueIfBg(0, y); enqueueIfBg(w - 1, y); }

        while (head < tail) {
          const idx = queue[head++];
          const x = idx % w;
          const y = (idx - x) / w;
          if (x > 0) enqueueIfBg(x - 1, y);
          if (x < w - 1) enqueueIfBg(x + 1, y);
          if (y > 0) enqueueIfBg(x, y - 1);
          if (y < h - 1) enqueueIfBg(x, y + 1);
        }

        if (tail >= w * h * 0.03) {
          const visited = new Uint8Array(w * h);
          const midX = w >> 1, midY = h >> 1;
          let bestComp = null;
          let bestScore = -1;

          for (let i = 0; i < w * h; i++) {
            if (outside[i] || visited[i]) continue;
            let qh = 0, qt = 0;
            visited[i] = 1;
            queue[qt++] = i;
            let minX = w, maxX = 0, minY = h, maxY = 0;
            let containsCenter = false;

            while (qh < qt) {
              const cur = queue[qh++];
              const x = cur % w;
              const y = (cur - x) / w;
              if (x < minX) minX = x;
              if (x > maxX) maxX = x;
              if (y < minY) minY = y;
              if (y > maxY) maxY = y;
              if (Math.abs(x - midX) <= 6 && Math.abs(y - midY) <= 6) containsCenter = true;

              if (x > 0 && !outside[cur - 1] && !visited[cur - 1]) { visited[cur - 1] = 1; queue[qt++] = cur - 1; }
              if (x < w - 1 && !outside[cur + 1] && !visited[cur + 1]) { visited[cur + 1] = 1; queue[qt++] = cur + 1; }
              if (y > 0 && !outside[cur - w] && !visited[cur - w]) { visited[cur - w] = 1; queue[qt++] = cur - w; }
              if (y < h - 1 && !outside[cur + w] && !visited[cur + w]) { visited[cur + w] = 1; queue[qt++] = cur + w; }
            }

            if (qt >= Math.floor(w * h * 0.04)) {
              // 偏好面積大、靠近中心、且接近矩形比例的紙張
              const bw = maxX - minX + 1;
              const bh = maxY - minY + 1;
              const fill = qt / Math.max(1, bw * bh);
              const score = qt * (containsCenter ? 5 : 1) * (0.55 + 0.45 * Math.min(1, fill));
              if (score > bestScore) {
                bestScore = score;
                bestComp = { minX, maxX, minY, maxY };
              }
            }
          }

          if (bestComp) {
            const pad = 0.008;
            const snapEdge = 0.02;
            let left = Math.max(0, bestComp.minX / w - pad);
            let top = Math.max(0, bestComp.minY / h - pad);
            let right = Math.min(1, (bestComp.maxX + 1) / w + pad);
            let bottom = Math.min(1, (bestComp.maxY + 1) / h + pad);

            if (left < snapEdge) left = 0;
            if (top < snapEdge) top = 0;
            if (right > 1 - snapEdge) right = 1;
            if (bottom > 1 - snapEdge) bottom = 1;

            const rw = right - left;
            const rh = bottom - top;
            const areaRatio = rw * rh;
            if (rw >= 0.18 && rh >= 0.18 && areaRatio >= 0.10 && areaRatio <= 0.99) {
              paperRect = { left, top, right, bottom };
            }
          }
        }
      }

      // 方法 B：文字／墨跡內容外框（對淺字、稀疏上半頁更寬容）
      // 門檻較低，避免只抓到下半頁濃密字區而裁掉上方
      const darkThresh = Math.min(paperLum - 22, paperLum * 0.82);
      const isDark = new Uint8Array(w * h);
      for (let i = 0; i < w * h; i++) {
        if (lumArr[i] < darkThresh) isDark[i] = 1;
      }

      const visited = new Uint8Array(w * h);
      const borderMarginX = Math.max(3, Math.floor(w * 0.02));
      const borderMarginY = Math.max(3, Math.floor(h * 0.02));
      let uMinX = w, uMaxX = 0, uMinY = h, uMaxY = 0;
      let foundContent = false;
      let contentPixels = 0;

      for (let i = 0; i < w * h; i++) {
        if (!isDark[i] || visited[i]) continue;
        let qh = 0, qt = 0;
        visited[i] = 1;
        queue[qt++] = i;

        let minX = w, maxX = 0, minY = h, maxY = 0;
        let touchesOuterEdge = false;

        while (qh < qt) {
          const cur = queue[qh++];
          const x = cur % w;
          const y = (cur - x) / w;
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
          if (x <= borderMarginX || x >= w - 1 - borderMarginX || y <= borderMarginY || y >= h - 1 - borderMarginY) {
            touchesOuterEdge = true;
          }

          if (x > 0 && isDark[cur - 1] && !visited[cur - 1]) { visited[cur - 1] = 1; queue[qt++] = cur - 1; }
          if (x < w - 1 && isDark[cur + 1] && !visited[cur + 1]) { visited[cur + 1] = 1; queue[qt++] = cur + 1; }
          if (y > 0 && isDark[cur - w] && !visited[cur - w]) { visited[cur - w] = 1; queue[qt++] = cur - w; }
          if (y < h - 1 && isDark[cur + w] && !visited[cur + w]) { visited[cur + w] = 1; queue[qt++] = cur + w; }
        }

        // 允許碰觸外緣的小範圍（裝訂孔／陰影），但仍排除整條邊框雜訊
        const compW = maxX - minX + 1;
        const compH = maxY - minY + 1;
        const isBorderNoise = touchesOuterEdge && (compW < w * 0.12 || compH < h * 0.08) && qt < w * h * 0.01;
        if (!isBorderNoise && qt >= 6) {
          if (minX < uMinX) uMinX = minX;
          if (maxX > uMaxX) uMaxX = maxX;
          if (minY < uMinY) uMinY = minY;
          if (maxY > uMaxY) uMaxY = maxY;
          foundContent = true;
          contentPixels += qt;
        }
      }

      let contentRect = null;
      if (foundContent && contentPixels >= 20) {
        // 上下左右多留空白，避免裁掉頁面頂部稀疏字行
        const padX = 0.035;
        const padTop = 0.055;
        const padBottom = 0.04;
        const snapEdge = 0.025;
        let left = Math.max(0, uMinX / w - padX);
        let top = Math.max(0, uMinY / h - padTop);
        let right = Math.min(1, (uMaxX + 1) / w + padX);
        let bottom = Math.min(1, (uMaxY + 1) / h + padBottom);

        if (left < snapEdge) left = 0;
        if (top < snapEdge) top = 0;
        if (right > 1 - snapEdge) right = 1;
        if (bottom > 1 - snapEdge) bottom = 1;

        const rw = right - left;
        const rh = bottom - top;
        const areaRatio = rw * rh;
        if (rw >= 0.18 && rh >= 0.18 && areaRatio >= 0.10 && areaRatio <= 0.96) {
          contentRect = { left, top, right, bottom };
        }
      }

      canvas.width = 0;
      canvas.height = 0;

      // 合併策略：優先完整紙張；若紙張框與文字框差距大，取能包住兩者的外框，避免裁掉上方字行
      if (paperRect && contentRect) {
        const union = {
          left: Math.min(paperRect.left, contentRect.left),
          top: Math.min(paperRect.top, contentRect.top),
          right: Math.max(paperRect.right, contentRect.right),
          bottom: Math.max(paperRect.bottom, contentRect.bottom)
        };
        const paperArea = (paperRect.right - paperRect.left) * (paperRect.bottom - paperRect.top);
        const contentArea = (contentRect.right - contentRect.left) * (contentRect.bottom - contentRect.top);
        const unionArea = (union.right - union.left) * (union.bottom - union.top);

        // 若文字外框明顯超出紙張偵測（常見於上半頁被當背景），用聯集
        if (contentArea > paperArea * 0.55 || unionArea < Math.max(paperArea, contentArea) * 1.35) {
          return union;
        }
        return paperRect;
      }
      if (paperRect) return paperRect;
      if (contentRect) return contentRect;
      return null;
    }

