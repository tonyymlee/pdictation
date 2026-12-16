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

      if (filterMode === 'none' || filterMode === 'none_bw') {
        const len = w * h;
        const lum = new Uint8Array(len);
        const satArr = new Uint8Array(len);
        let neutralPaperCount = 0;
        let sampleCount = 0;

        for (let i = 0, p = 0; i < len; i++, p += 4) {
          const r = data[p], g = data[p + 1], b = data[p + 2];
          const lv = (r * 77 + g * 150 + b * 29) >> 8;
          lum[i] = lv;
          const mx = r > g ? (r > b ? r : b) : (g > b ? g : b);
          const mn = r < g ? (r < b ? r : b) : (g < b ? g : b);
          const sv = mx - mn;
          satArr[i] = sv;
          if ((i & 3) === 0) {
            sampleCount++;
            if (lv >= 125 && sv <= 42) neutralPaperCount++;
          }
        }

        // 若為非文件照片（低飽和度紙面佔比 < 65%），保留原圖不動
        if (sampleCount === 0 || (neutralPaperCount / sampleCount) < 0.65) {
          return;
        }

        // 1. 粗網格估計局部紙面基準（追蹤從上方亮區到下方陰影區的紙張背景亮度）
        const gridStep = Math.max(16, Math.round(Math.min(w, h) * 0.028));
        const gw = Math.max(1, Math.ceil(w / gridStep));
        const gh = Math.max(1, Math.ceil(h / gridStep));
        const gridPaper = new Float32Array(gw * gh);
        const cellVals = [];

        for (let gy = 0; gy < gh; gy++) {
          const y0 = gy * gridStep;
          const y1 = Math.min(h, y0 + gridStep);
          for (let gx = 0; gx < gw; gx++) {
            const x0 = gx * gridStep;
            const x1 = Math.min(w, x0 + gridStep);
            cellVals.length = 0;
            for (let y = y0; y < y1; y += 2) {
              const row = y * w;
              for (let x = x0; x < x1; x += 2) {
                const idx = row + x;
                if (satArr[idx] <= 42) cellVals.push(lum[idx]);
              }
            }
            if (cellVals.length > 0) {
              cellVals.sort((a, b) => a - b);
              const qIdx = Math.min(cellVals.length - 1, Math.floor(cellVals.length * 0.72));
              gridPaper[gy * gw + gx] = Math.max(130, cellVals[qIdx]);
            } else {
              gridPaper[gy * gw + gx] = 230;
            }
          }
        }

        const smoothPaper = new Float32Array(gw * gh);
        for (let gy = 0; gy < gh; gy++) {
          for (let gx = 0; gx < gw; gx++) {
            let sum = 0, cnt = 0;
            for (let dy = -1; dy <= 1; dy++) {
              const ny = gy + dy;
              if (ny < 0 || ny >= gh) continue;
              for (let dx = -1; dx <= 1; dx++) {
                const nx = gx + dx;
                if (nx < 0 || nx >= gw) continue;
                const wt = (dx === 0 && dy === 0) ? 4 : ((dx === 0 || dy === 0) ? 2 : 1);
                sum += gridPaper[ny * gw + nx] * wt;
                cnt += wt;
              }
            }
            smoothPaper[gy * gw + gx] = sum / Math.max(1, cnt);
          }
        }

        // 2. 預先計算每個像素的局部紙面基準與「局部極淺紙底遮罩」
        const paperRefArr = new Float32Array(len);
        const lightPaperMask = new Uint8Array(len);
        for (let y = 0; y < h; y++) {
          const row = y * w;
          const fy = Math.min(gh - 1, Math.max(0, y / gridStep - 0.5));
          const gy0 = Math.floor(fy);
          const gy1 = Math.min(gh - 1, gy0 + 1);
          const wy = fy - gy0;

          for (let x = 0; x < w; x++) {
            const idx = row + x;
            const fx = Math.min(gw - 1, Math.max(0, x / gridStep - 0.5));
            const gx0 = Math.floor(fx);
            const gx1 = Math.min(gw - 1, gx0 + 1);
            const wx = fx - gx0;

            const p00 = smoothPaper[gy0 * gw + gx0];
            const p10 = smoothPaper[gy0 * gw + gx1];
            const p01 = smoothPaper[gy1 * gw + gx0];
            const p11 = smoothPaper[gy1 * gw + gx1];
            const pref = (p00 * (1 - wx) + p10 * wx) * (1 - wy) + (p01 * (1 - wx) + p11 * wx) * wy;
            paperRefArr[idx] = pref;

            if (pref >= 150 && satArr[idx] <= 38 && (pref - lum[idx]) <= 16) {
              lightPaperMask[idx] = 1;
            }
          }
        }

        // 3. 建構大範圍紙底積分圖與彩色像素積分圖（徹底保護彩色字、藍框、粉/藍數字與螢光筆邊緣不產生灰邊）
        const w1 = w + 1;
        const satSum = new Int32Array(w1 * (h + 1));
        const colorSum = new Int32Array(w1 * (h + 1));
        for (let y = 0; y < h; y++) {
          let rowSum = 0;
          let cRowSum = 0;
          const srcRow = y * w;
          const prevSatRow = y * w1;
          const curSatRow = (y + 1) * w1;
          for (let x = 0; x < w; x++) {
            const idx = srcRow + x;
            rowSum += lightPaperMask[idx];
            if (satArr[idx] > 18) cRowSum++;
            satSum[curSatRow + x + 1] = satSum[prevSatRow + x + 1] + rowSum;
            colorSum[curSatRow + x + 1] = colorSum[prevSatRow + x + 1] + cRowSum;
          }
        }
        const areaR = Math.max(11, Math.round(Math.min(w, h) * 0.020));
        const colorGuardR = Math.max(10, Math.round(Math.min(w, h) * 0.012));
        const srcCopy = new Uint8ClampedArray(data);
        const sharpGain = sharpness > 0 ? (sharpness / 100) * 0.65 : 0.25;

        // 4. 大片淺灰紙底變純白 + 加深白紙上的黑灰文字與鉛筆筆跡（彩色區與其外圍 5~6px 皆完全保留原色）
        for (let y = 0; y < h; y++) {
          const row = y * w;
          const y0 = Math.max(0, y - areaR);
          const y1 = Math.min(h, y + areaR + 1);
          const sy0 = y0 * w1;
          const sy1 = y1 * w1;

          const cy0 = Math.max(0, y - colorGuardR);
          const cy1 = Math.min(h, y + colorGuardR + 1);
          const csy0 = cy0 * w1;
          const csy1 = cy1 * w1;

          for (let x = 0; x < w; x++) {
            const idx = row + x;
            const paperRef = paperRefArr[idx];
            if (paperRef < 150) continue;

            const curLum = lum[idx];
            const curSat = satArr[idx];
            const drop = paperRef - curLum;

            const x0 = Math.max(0, x - areaR);
            const x1 = Math.min(w, x + areaR + 1);
            const boxArea = Math.max(1, (x1 - x0) * (y1 - y0));
            const lightCnt = satSum[sy1 + x1] - satSum[sy0 + x1] - satSum[sy1 + x0] + satSum[sy0 + x0];
            const largePaperRatio = lightCnt / boxArea;

            const p = idx * 4;

            const cx0W = Math.max(0, x - colorGuardR);
            const cx1W = Math.min(w, x + colorGuardR + 1);
            const nearColorCntW = colorSum[csy1 + cx1W] - colorSum[csy0 + cx1W] - colorSum[csy1 + cx0W] + colorSum[csy0 + cx0W];
            const isNearColor = nearColorCntW > 0;
            const maxDropForWhite = isNearColor ? 26 : 18;
            const minPaperRatioForWhite = isNearColor ? 0.30 : 0.52;
            const maxSatForWhite = isNearColor ? 26 : 38;

            if (curSat <= maxSatForWhite && drop <= maxDropForWhite && largePaperRatio >= minPaperRatioForWhite) {
              const normScale = 255 / Math.max(150, paperRef);
              const bgWeight = drop <= 12 ? 1.0 : Math.max(0, Math.min(1, (maxDropForWhite - drop) / (maxDropForWhite - 12)));
              const satWeight = curSat <= 18 ? 1.0 : Math.max(0, Math.min(1, (maxSatForWhite - curSat) / Math.max(1, maxSatForWhite - 18)));
              const areaWeight = isNearColor ? 1.0 : Math.max(0, Math.min(1, (largePaperRatio - minPaperRatioForWhite) / 0.16));
              const wTotal = Math.pow(bgWeight * satWeight * areaWeight, 0.75);

              const targetR = drop <= 14 && curSat <= 24 ? 255 : Math.min(255, data[p] * normScale);
              const targetG = drop <= 14 && curSat <= 24 ? 255 : Math.min(255, data[p + 1] * normScale);
              const targetB = drop <= 14 && curSat <= 24 ? 255 : Math.min(255, data[p + 2] * normScale);

              data[p]     = Math.round(data[p]     * (1 - wTotal) + targetR * wTotal);
              data[p + 1] = Math.round(data[p + 1] * (1 - wTotal) + targetG * wTotal);
              data[p + 2] = Math.round(data[p + 2] * (1 - wTotal) + targetB * wTotal);
            } else if (drop > 28 && curSat <= 20 && largePaperRatio >= 0.58) {
              // 透過積分圖精準檢查周圍 colorGuardR 像素內（含 ±1px 每個像素）是否有任何彩色像素 (sat > 18)
              const cx0 = Math.max(0, x - colorGuardR);
              const cx1 = Math.min(w, x + colorGuardR + 1);
              const nearColorCnt = colorSum[csy1 + cx1] - colorSum[csy0 + cx1] - colorSum[csy1 + cx0] + colorSum[csy0 + cx0];
              if (nearColorCnt > 0) continue;
              // 檢查 3~9px 兩側是否有紙底，避免大面積實心插圖或大橫幅被壓黑
              let isStroke = false;
              if (x > 9 && x < w - 10 && y > 9 && y < h - 10) {
                const hPaper = (lightPaperMask[idx - 3] && lightPaperMask[idx + 3]) ||
                               (lightPaperMask[idx - 5] && lightPaperMask[idx + 5]) ||
                               (lightPaperMask[idx - 7] && lightPaperMask[idx + 7]) ||
                               (lightPaperMask[idx - 9] && lightPaperMask[idx + 9]);
                const vPaper = (lightPaperMask[idx - w * 3] && lightPaperMask[idx + w * 3]) ||
                               (lightPaperMask[idx - w * 5] && lightPaperMask[idx + w * 5]) ||
                               (lightPaperMask[idx - w * 7] && lightPaperMask[idx + w * 7]) ||
                               (lightPaperMask[idx - w * 9] && lightPaperMask[idx + w * 9]);
                isStroke = hPaper || vPaper;
              }
              if (isStroke) {
                let r = srcCopy[p];
                let g = srcCopy[p + 1];
                let b = srcCopy[p + 2];
                if (x > 0 && x < w - 1 && y > 0 && y < h - 1 && sharpGain > 0) {
                  const pL = (idx - 1) * 4, pR = (idx + 1) * 4, pU = (idx - w) * 4, pD = (idx + w) * 4;
                  r += (r - (srcCopy[pL] + srcCopy[pR] + srcCopy[pU] + srcCopy[pD]) * 0.25) * sharpGain;
                  g += (g - (srcCopy[pL + 1] + srcCopy[pR + 1] + srcCopy[pU + 1] + srcCopy[pD + 1]) * 0.25) * sharpGain;
                  b += (b - (srcCopy[pL + 2] + srcCopy[pR + 2] + srcCopy[pU + 2] + srcCopy[pD + 2]) * 0.25) * sharpGain;
                }
                const strokeStrength = Math.min(1, Math.pow((drop - 28) / 52, 0.75));
                const darkenFactor = 1 - (0.64 * strokeStrength);
                data[p]     = Math.max(0, Math.min(255, Math.round(r * darkenFactor)));
                data[p + 1] = Math.max(0, Math.min(255, Math.round(g * darkenFactor)));
                data[p + 2] = Math.max(0, Math.min(255, Math.round(b * darkenFactor)));
              }
            }
          }
        }
        return;
      }

      if (filterMode === 'color' || filterMode === 'color_bw') {
        const len = w * h;
        const lum = new Uint8Array(len);
        const satArr = new Uint8Array(len);
        for (let i = 0, p = 0; i < len; i++, p += 4) {
          const r = data[p], g = data[p + 1], b = data[p + 2];
          lum[i] = (r * 77 + g * 150 + b * 29) >> 8;
          const mx = r > g ? (r > b ? r : b) : (g > b ? g : b);
          const mn = r < g ? (r < b ? r : b) : (g < b ? g : b);
          satArr[i] = mx - mn;
        }

        // 1. 細網格紙面基準估計（取第 72 百分位數，讓陰影交界與邊緣暗帶也能被準確追蹤，不會誤當成筆跡）
        const gridStep = Math.max(12, Math.round(Math.min(w, h) * 0.022));
        const gw = Math.max(1, Math.ceil(w / gridStep));
        const gh = Math.max(1, Math.ceil(h / gridStep));
        const gridPaper = new Float32Array(gw * gh);
        const cellVals = [];

        for (let gy = 0; gy < gh; gy++) {
          const y0 = gy * gridStep;
          const y1 = Math.min(h, y0 + gridStep);
          for (let gx = 0; gx < gw; gx++) {
            const x0 = gx * gridStep;
            const x1 = Math.min(w, x0 + gridStep);
            cellVals.length = 0;
            for (let y = y0; y < y1; y += 2) {
              const row = y * w;
              for (let x = x0; x < x1; x += 2) {
                cellVals.push(lum[row + x]);
              }
            }
            if (cellVals.length > 0) {
              cellVals.sort((a, b) => a - b);
              const qIdx = Math.min(cellVals.length - 1, Math.floor(cellVals.length * 0.72));
              gridPaper[gy * gw + gx] = Math.max(115, cellVals[qIdx]);
            } else {
              gridPaper[gy * gw + gx] = 220;
            }
          }
        }

        // 對網格做一次 3x3 平滑，消除區塊邊界
        const smoothPaper = new Float32Array(gw * gh);
        for (let gy = 0; gy < gh; gy++) {
          for (let gx = 0; gx < gw; gx++) {
            let sum = 0, cnt = 0;
            for (let dy = -1; dy <= 1; dy++) {
              const ny = gy + dy;
              if (ny < 0 || ny >= gh) continue;
              for (let dx = -1; dx <= 1; dx++) {
                const nx = gx + dx;
                if (nx < 0 || nx >= gw) continue;
                const wt = (dx === 0 && dy === 0) ? 4 : ((dx === 0 || dy === 0) ? 2 : 1);
                sum += gridPaper[ny * gw + nx] * wt;
                cnt += wt;
              }
            }
            smoothPaper[gy * gw + gx] = sum / Math.max(1, cnt);
          }
        }

        // 2. 細尺度局部背景積分圖（半徑 ~8px，用來區分「細窄筆畫」與「大面積紙面陰影/紙紋」）
        const w1 = w + 1;
        const lumSat = new Int32Array(w1 * (h + 1));
        for (let y = 0; y < h; y++) {
          let rowSum = 0;
          const srcRow = y * w;
          const prevSatRow = y * w1;
          const curSatRow = (y + 1) * w1;
          for (let x = 0; x < w; x++) {
            rowSum += lum[srcRow + x];
            lumSat[curSatRow + x + 1] = lumSat[prevSatRow + x + 1] + rowSum;
          }
        }
        const fineR = Math.max(6, Math.round(Math.min(w, h) * 0.009));

        const srcCopy = new Uint8ClampedArray(data);
        const sharpGain = sharpness > 0 ? (sharpness / 100) * 0.78 : 0.25;
        const fgBright = brightness + offsetVal;

        // 預先計算全圖筆跡強度與水平/垂直連續性，區分「鉛筆/手寫筆畫（多向連續、筆觸略粗或有轉折）」與「單一方向極細印刷橫線」
        const inkStrengthArr = new Float32Array(len);
        const normScaleArr = new Float32Array(len);
        const isPencilLikeArr = new Uint8Array(len);

        for (let y = 0; y < h; y++) {
          const row = y * w;
          const fy = Math.min(gh - 1, Math.max(0, y / gridStep - 0.5));
          const gy0 = Math.floor(fy);
          const gy1 = Math.min(gh - 1, gy0 + 1);
          const wy = fy - gy0;

          const fy0 = Math.max(0, y - fineR);
          const fy1 = Math.min(h, y + fineR + 1);
          const fsatY0 = fy0 * w1;
          const fsatY1 = fy1 * w1;

          for (let x = 0; x < w; x++) {
            const idx = row + x;
            const fx = Math.min(gw - 1, Math.max(0, x / gridStep - 0.5));
            const gx0 = Math.floor(fx);
            const gx1 = Math.min(gw - 1, gx0 + 1);
            const wx = fx - gx0;

            const p00 = smoothPaper[gy0 * gw + gx0];
            const p10 = smoothPaper[gy0 * gw + gx1];
            const p01 = smoothPaper[gy1 * gw + gx0];
            const p11 = smoothPaper[gy1 * gw + gx1];
            const paperRef = (p00 * (1 - wx) + p10 * wx) * (1 - wy) + (p01 * (1 - wx) + p11 * wx) * wy;

            const fx0 = Math.max(0, x - fineR);
            const fx1 = Math.min(w, x + fineR + 1);
            const fineArea = Math.max(1, (fx1 - fx0) * (fy1 - fy0));
            const fineMean = (lumSat[fsatY1 + fx1] - lumSat[fsatY0 + fx1] - lumSat[fsatY1 + fx0] + lumSat[fsatY0 + fx0]) / fineArea;

            const curLum = lum[idx];
            const curSat = satArr[idx];

            const normScale = 255 / Math.max(115, paperRef);
            normScaleArr[idx] = normScale;
            const normLum = curLum * normScale;

            // 高通局部筆畫對比（細尺度均值 - 當前像素）
            const strokeContrast = (fineMean - curLum) * normScale;

            // 同時比較水平與垂直局部對比，辨識鉛筆筆跡（含淡鉛筆顆粒）與純橫線
            let hDrop = 0, vDrop = 0;
            if (x > 2 && x < w - 3 && y > 2 && y < h - 3) {
              const hAvg = (lum[idx - 3] + lum[idx + 3]) * 0.5;
              const vAvg = (lum[idx - w * 3] + lum[idx + w * 3]) * 0.5;
              hDrop = (hAvg - curLum) * normScale;
              vDrop = (vAvg - curLum) * normScale;
            }

            // 鉛筆筆跡：水平或斜向/垂直均有對比（hDrop > 6），且非純水平單像素印刷格線
            const isRuledLineOnly = (hDrop < 5 && vDrop > 10 && normLum > 135);
            const edgeThresh = isRuledLineOnly ? 13 : 7.5;
            const edgeStroke = strokeContrast <= edgeThresh ? 0 : Math.min(1, (strokeContrast - edgeThresh) / 24);
            const deepSolid = normLum >= 165 ? 0 : Math.min(1, (165 - normLum) / 50);
            const rawLumInk = Math.max(edgeStroke, deepSolid);
            const lumInk = rawLumInk > 0 ? Math.pow(rawLumInk, 0.72) : 0;
            const satInk = (curSat <= 28) ? 0 : Math.min(1, (curSat - 28) / 28);
            const inkStrength = Math.max(lumInk, satInk);

            inkStrengthArr[idx] = inkStrength;
            // 標記鉛筆／手寫筆跡像素（非純橫線、非高飽和紅藍批改）
            if (inkStrength > 0.04 && !isRuledLineOnly && satInk < 0.35 && normLum > 45) {
              isPencilLikeArr[idx] = 1;
            }
          }
        }

        // 2b. 鉛筆筆畫連通強化：若鄰近 2px 內有清晰鉛筆筆畫（inkStrength > 0.25），
        //     將同筆畫中斷開的淺灰石墨顆粒（strokeContrast > 4.5）一併接續並提高權重，讓鉛筆字連貫不碎裂！
        for (let y = 2; y < h - 2; y++) {
          const row = y * w;
          for (let x = 2; x < w - 2; x++) {
            const idx = row + x;
            const curInk = inkStrengthArr[idx];
            if (curInk > 0.02 && curInk < 0.55 && isPencilLikeArr[idx]) {
              let strongNeighbors = 0;
              let maxNeighborInk = 0;
              for (let dy = -2; dy <= 2; dy++) {
                const nRow = (y + dy) * w;
                for (let dx = -2; dx <= 2; dx++) {
                  if (dx === 0 && dy === 0) continue;
                  const nIdx = nRow + (x + dx);
                  if (isPencilLikeArr[nIdx] && inkStrengthArr[nIdx] > 0.26) {
                    strongNeighbors++;
                    if (inkStrengthArr[nIdx] > maxNeighborInk) maxNeighborInk = inkStrengthArr[nIdx];
                  }
                }
              }
              if (strongNeighbors >= 2) {
                inkStrengthArr[idx] = Math.min(1, Math.max(curInk * 1.45, maxNeighborInk * 0.78));
              }
            }
          }
        }

        for (let y = 0; y < h; y++) {
          const row = y * w;
          for (let x = 0; x < w; x++) {
            const idx = row + x;
            const p = idx * 4;
            const normScale = normScaleArr[idx];
            const inkStrength = inkStrengthArr[idx];

            let r = srcCopy[p] * normScale;
            let g = srcCopy[p + 1] * normScale;
            let b = srcCopy[p + 2] * normScale;

            if (inkStrength <= 0.02) {
              // 純紙底與整片陰影區漂白為乾淨純白
              r = 255;
              g = 255;
              b = 255;
            } else {
              // 筆跡與紙底交界處銳利化（對鉛筆筆跡加強邊緣收斂）
              if (x > 0 && x < w - 1 && y > 0 && y < h - 1 && sharpGain > 0 && inkStrength > 0.06) {
                const pL = (idx - 1) * 4, pR = (idx + 1) * 4, pU = (idx - w) * 4, pD = (idx + w) * 4;
                const avgR = ((srcCopy[pL] + srcCopy[pR] + srcCopy[pU] + srcCopy[pD]) * 0.25) * normScale;
                const avgG = ((srcCopy[pL + 1] + srcCopy[pR + 1] + srcCopy[pU + 1] + srcCopy[pD + 1]) * 0.25) * normScale;
                const avgB = ((srcCopy[pL + 2] + srcCopy[pR + 2] + srcCopy[pU + 2] + srcCopy[pD + 2]) * 0.25) * normScale;
                const pencilSharpMul = isPencilLikeArr[idx] ? 1.28 : 1.0;
                const sAmt = sharpGain * pencilSharpMul * (0.48 + 0.78 * inkStrength);
                r += (r - avgR) * sAmt;
                g += (g - avgG) * sAmt;
                b += (b - avgB) * sAmt;
              }

              // 專屬鉛筆筆跡加深：只對鉛筆／手寫筆跡額外加深，不加重筆記本橫線與陰影背景
              const depthBoost = offsetVal < 0 ? (1 + (-offsetVal / 28) * 0.95) : 1;
              const pencilOnlyBoost = isPencilLikeArr[idx] ? 1.38 : 1.0;
              const pencilDarken = Math.pow(inkStrength, 0.68) * depthBoost * pencilOnlyBoost;
              const darkPull = Math.min(138, pencilDarken * 76);

              const effectiveShift = fgBright * 0.85 * inkStrength + brightness * 0.25 * (1 - inkStrength) - darkPull;
              const bgLift = Math.pow(1 - inkStrength, isPencilLikeArr[idx] ? 2.65 : 2.25);
              r = (r + effectiveShift) * (1 - bgLift) + 255 * bgLift;
              g = (g + effectiveShift) * (1 - bgLift) + 255 * bgLift;
              b = (b + effectiveShift) * (1 - bgLift) + 255 * bgLift;
            }

            data[p]     = Math.max(0, Math.min(255, r));
            data[p + 1] = Math.max(0, Math.min(255, g));
            data[p + 2] = Math.max(0, Math.min(255, b));
          }
        }

        // 3. 潔白淨化：清除陰影區殘留的孤立淺灰紙紋雜點（若 2px 內沒有真正深色文字核心 <= 145，直接漂白為 255 純白）
        const outLum = new Uint8Array(len);
        for (let i = 0, p = 0; i < len; i++, p += 4) {
          outLum[i] = (data[p] * 77 + data[p + 1] * 150 + data[p + 2] * 29) >> 8;
        }
        for (let y = 0; y < h; y++) {
          const row = y * w;
          const y0 = Math.max(0, y - 2);
          const y1 = Math.min(h - 1, y + 2);
          for (let x = 0; x < w; x++) {
            const idx = row + x;
            const v = outLum[idx];
            if (v > 145 && v < 255) {
              const p = idx * 4;
              const mx = Math.max(data[p], data[p + 1], data[p + 2]);
              const mn = Math.min(data[p], data[p + 1], data[p + 2]);
              // 保留彩色螢光/紅藍筆跡
              if (mx - mn > 26) continue;
              const x0 = Math.max(0, x - 2);
              const x1 = Math.min(w - 1, x + 2);
              let hasDarkCore = false;
              for (let ny = y0; ny <= y1 && !hasDarkCore; ny++) {
                const nRow = ny * w;
                for (let nx = x0; nx <= x1; nx++) {
                  if (outLum[nRow + nx] <= 145) {
                    hasDarkCore = true;
                    break;
                  }
                }
              }
              if (!hasDarkCore) {
                data[p] = data[p + 1] = data[p + 2] = 255;
              }
            }
          }
        }
        return;
      }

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


    // =========================================================================
    // 透視校正（精準 4 角點偵測 + 焦距透視比例還原 + Homography 雙線性插值拉正）
    // =========================================================================
    function isRectQuad(q, eps = 0.004) {
      if (!q || !q.tl || !q.tr || !q.br || !q.bl) return true;
      return (
        Math.abs(q.tl.x - q.bl.x) <= eps &&
        Math.abs(q.tr.x - q.br.x) <= eps &&
        Math.abs(q.tl.y - q.tr.y) <= eps &&
        Math.abs(q.bl.y - q.br.y) <= eps
      );
    }

    function rectToQuad(rect) {
      if (!rect) return null;
      return {
        tl: { x: rect.left, y: rect.top },
        tr: { x: rect.right, y: rect.top },
        br: { x: rect.right, y: rect.bottom },
        bl: { x: rect.left, y: rect.bottom }
      };
    }

    function quadToBoundingRect(q) {
      if (!q) return null;
      return {
        left: Math.max(0, Math.min(q.tl.x, q.bl.x)),
        top: Math.max(0, Math.min(q.tl.y, q.tr.y)),
        right: Math.min(1, Math.max(q.tr.x, q.br.x)),
        bottom: Math.min(1, Math.max(q.bl.y, q.br.y))
      };
    }

    /** 求解 8x8 線性方程組，取得從輸出矩形 (u,v) 映射到原圖四邊形 (x,y) 的 3x3 單應性矩陣 H */
    function computeHomographyFromUnitSquare(quadPx) {
      const { tl, tr, br, bl } = quadPx;
      const pts = [
        { u: 0, v: 0, x: tl.x, y: tl.y },
        { u: 1, v: 0, x: tr.x, y: tr.y },
        { u: 1, v: 1, x: br.x, y: br.y },
        { u: 0, v: 1, x: bl.x, y: bl.y }
      ];

      const A = [];
      const b = [];
      for (const p of pts) {
        A.push([p.u, p.v, 1, 0, 0, 0, -p.u * p.x, -p.v * p.x]);
        b.push(p.x);
        A.push([0, 0, 0, p.u, p.v, 1, -p.u * p.y, -p.v * p.y]);
        b.push(p.y);
      }

      const n = 8;
      for (let col = 0; col < n; col++) {
        let maxRow = col;
        let maxVal = Math.abs(A[col][col]);
        for (let row = col + 1; row < n; row++) {
          const val = Math.abs(A[row][col]);
          if (val > maxVal) {
            maxVal = val;
            maxRow = row;
          }
        }
        if (maxVal < 1e-10) return null;
        if (maxRow !== col) {
          [A[col], A[maxRow]] = [A[maxRow], A[col]];
          [b[col], b[maxRow]] = [b[maxRow], b[col]];
        }
        const pivot = A[col][col];
        for (let j = col; j < n; j++) A[col][j] /= pivot;
        b[col] /= pivot;

        for (let row = 0; row < n; row++) {
          if (row === col) continue;
          const factor = A[row][col];
          if (factor === 0) continue;
          for (let j = col; j < n; j++) A[row][j] -= factor * A[col][j];
          b[row] -= factor * b[col];
        }
      }

      return [
        b[0], b[1], b[2],
        b[3], b[4], b[5],
        b[6], b[7], 1
      ];
    }

    /**
     * 根據透視幾何（消失點與主點焦距公式）計算斜拍矩形的真實長寬比，
     * 避免俯拍/仰拍時因透視壓縮導致字體被拉扁或拉長（「偏」）。
     */
    function estimateTrueAspectRatio(quadPx, imgW, imgH) {
      const cx = imgW * 0.5;
      const cy = imgH * 0.5;
      const p1 = { x: quadPx.tl.x - cx, y: quadPx.tl.y - cy };
      const p2 = { x: quadPx.tr.x - cx, y: quadPx.tr.y - cy };
      const p3 = { x: quadPx.bl.x - cx, y: quadPx.bl.y - cy };
      const p4 = { x: quadPx.br.x - cx, y: quadPx.br.y - cy };

      const topW = Math.hypot(p2.x - p1.x, p2.y - p1.y);
      const botW = Math.hypot(p4.x - p3.x, p4.y - p3.y);
      const leftH = Math.hypot(p3.x - p1.x, p3.y - p1.y);
      const rightH = Math.hypot(p4.x - p2.x, p4.y - p2.y);

      const avgW = (topW + botW) * 0.5;
      const avgH = (leftH + rightH) * 0.5;
      const rawRatio = avgW / Math.max(1, avgH);

      // 依梯形收斂程度做溫和補償，避免過度拉高或拉扁
      const wScale = Math.max(topW, botW) / Math.max(1, Math.min(topW, botW));
      const hScale = Math.max(leftH, rightH) / Math.max(1, Math.min(leftH, rightH));
      let compensated = rawRatio;
      if (wScale > hScale) {
        // 溫和指數 0.42（避免垂直過度拉長）
        compensated = rawRatio / Math.pow(wScale, 0.42);
      } else if (hScale > wScale) {
        compensated = rawRatio * Math.pow(hScale, 0.42);
      }

      // 混合 65% 原始畫面比例 + 35% 透視補償比例，讓字體高度自然不顯瘦長
      let blended = rawRatio * 0.65 + compensated * 0.35;

      // 若為直向文件且高度偏長，適度放寬寬高比（略微壓低字體高度約 12%）
      if (blended < 0.85) {
        blended = Math.min(0.82, blended * 1.13);
      }

      return Math.max(0.45, Math.min(2.4, blended));
    }

    /** 依真實透視長寬比計算輸出矩形大小，並以雙線性插值輸出無變形正面 Canvas */
    function warpPerspectiveToCanvas(img, quadNorm, maxWorkDim = 2200) {
      const natW = img.naturalWidth;
      const natH = img.naturalHeight;
      const quadPx = {
        tl: { x: quadNorm.tl.x * natW, y: quadNorm.tl.y * natH },
        tr: { x: quadNorm.tr.x * natW, y: quadNorm.tr.y * natH },
        br: { x: quadNorm.br.x * natW, y: quadNorm.br.y * natH },
        bl: { x: quadNorm.bl.x * natW, y: quadNorm.bl.y * natH }
      };

      const topW = Math.hypot(quadPx.tr.x - quadPx.tl.x, quadPx.tr.y - quadPx.tl.y);
      const botW = Math.hypot(quadPx.br.x - quadPx.bl.x, quadPx.br.y - quadPx.bl.y);
      const leftH = Math.hypot(quadPx.bl.x - quadPx.tl.x, quadPx.bl.y - quadPx.tl.y);
      const rightH = Math.hypot(quadPx.br.x - quadPx.tr.x, quadPx.br.y - quadPx.tr.y);

      const trueAspect = estimateTrueAspectRatio(quadPx, natW, natH);
      const baseMaxSide = Math.max(40, Math.max(topW, botW, leftH, rightH));

      let estW, estH;
      if (trueAspect <= 1) {
        estH = baseMaxSide;
        estW = estH * trueAspect;
      } else {
        estW = baseMaxSide;
        estH = estW / trueAspect;
      }

      const scale = Math.min(1, maxWorkDim / Math.max(estW, estH));
      const outW = Math.max(20, Math.round(estW * scale));
      const outH = Math.max(20, Math.round(estH * scale));

      const H = computeHomographyFromUnitSquare(quadPx);
      if (!H) return null;

      const srcScale = Math.min(1, 2600 / Math.max(natW, natH));
      const srcW = Math.max(20, Math.round(natW * srcScale));
      const srcH = Math.max(20, Math.round(natH * srcScale));

      const srcCanvas = document.createElement('canvas');
      srcCanvas.width = srcW;
      srcCanvas.height = srcH;
      const srcCtx = srcCanvas.getContext('2d', { willReadFrequently: true });
      srcCtx.drawImage(img, 0, 0, srcW, srcH);
      const srcData = srcCtx.getImageData(0, 0, srcW, srcH).data;

      const outCanvas = document.createElement('canvas');
      outCanvas.width = outW;
      outCanvas.height = outH;
      const outCtx = outCanvas.getContext('2d', { willReadFrequently: true });
      const outImgData = outCtx.createImageData(outW, outH);
      const dstData = outImgData.data;

      const h0 = H[0] * srcScale, h1 = H[1] * srcScale, h2 = H[2] * srcScale;
      const h3 = H[3] * srcScale, h4 = H[4] * srcScale, h5 = H[5] * srcScale;
      const h6 = H[6],            h7 = H[7],            h8 = H[8];

      const invW = outW > 1 ? 1 / (outW - 1) : 0;
      const invH = outH > 1 ? 1 / (outH - 1) : 0;
      const maxX = srcW - 1;
      const maxY = srcH - 1;

      for (let y = 0; y < outH; y++) {
        const v = y * invH;
        const rowXBase = h1 * v + h2;
        const rowYBase = h4 * v + h5;
        const rowWBase = h7 * v + h8;
        let dstIdx = y * outW * 4;

        for (let x = 0; x < outW; x++) {
          const u = x * invW;
          const denom = h6 * u + rowWBase;
          const invDenom = denom !== 0 ? 1 / denom : 0;
          let sx = (h0 * u + rowXBase) * invDenom;
          let sy = (h3 * u + rowYBase) * invDenom;

          if (sx < 0) sx = 0;
          else if (sx > maxX) sx = maxX;
          if (sy < 0) sy = 0;
          else if (sy > maxY) sy = maxY;

          const x0 = sx | 0;
          const y0 = sy | 0;
          const x1 = x0 < maxX ? x0 + 1 : maxX;
          const y1 = y0 < maxY ? y0 + 1 : maxY;
          const fx = sx - x0;
          const fy = sy - y0;
          const w00 = (1 - fx) * (1 - fy);
          const w10 = fx * (1 - fy);
          const w01 = (1 - fx) * fy;
          const w11 = fx * fy;

          const p00 = (y0 * srcW + x0) * 4;
          const p10 = (y0 * srcW + x1) * 4;
          const p01 = (y1 * srcW + x0) * 4;
          const p11 = (y1 * srcW + x1) * 4;

          dstData[dstIdx]     = (srcData[p00]     * w00 + srcData[p10]     * w10 + srcData[p01]     * w01 + srcData[p11]     * w11 + 0.5) | 0;
          dstData[dstIdx + 1] = (srcData[p00 + 1] * w00 + srcData[p10 + 1] * w10 + srcData[p01 + 1] * w01 + srcData[p11 + 1] * w11 + 0.5) | 0;
          dstData[dstIdx + 2] = (srcData[p00 + 2] * w00 + srcData[p10 + 2] * w10 + srcData[p01 + 2] * w01 + srcData[p11 + 2] * w11 + 0.5) | 0;
          dstData[dstIdx + 3] = 255;
          dstIdx += 4;
        }
      }

      outCtx.putImageData(outImgData, 0, 0);
      srcCanvas.width = 0;
      srcCanvas.height = 0;
      return outCanvas;
    }

    /**
     * 自動偵測斜拍紙張的四個真實角點 { tl, tr, br, bl }（歸一化 0..1 座標）
     * 透過輪廓凸包 + 4 條主邊線交點求解，精準抓出斜邊角點（不會誤抓邊線中點或超框）。
     */
    function detectDocumentQuad(img) {
      const maxDetectDim = 360;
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
      for (let i = 0, p = 0; i < w * h; i++, p += 4) {
        const r = rgba[p], g = rgba[p + 1], b = rgba[p + 2];
        const lum = 0.299 * r + 0.587 * g + 0.114 * b;
        const sat = Math.max(r, g, b) - Math.min(r, g, b);
        whiteness[i] = lum - sat * 1.15;
      }

      const centerWhite = [];
      const cx0 = Math.floor(w * 0.22), cx1 = Math.floor(w * 0.78);
      const cy0 = Math.floor(h * 0.22), cy1 = Math.floor(h * 0.78);
      for (let y = cy0; y < cy1; y += 2) {
        for (let x = cx0; x < cx1; x += 2) {
          centerWhite.push(whiteness[y * w + x]);
        }
      }
      centerWhite.sort((a, b) => a - b);
      const brightStart = Math.floor(centerWhite.length * 0.35);
      let paperWhite = 0;
      const brightCount = Math.max(1, centerWhite.length - brightStart);
      for (let i = brightStart; i < centerWhite.length; i++) paperWhite += centerWhite[i];
      paperWhite /= brightCount;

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

      canvas.width = 0;
      canvas.height = 0;

      if (paperWhite - bgWhite < 14) return null;

      const thresh = bgWhite + (paperWhite - bgWhite) * 0.36;
      const outside = new Uint8Array(w * h);
      const queue = new Int32Array(w * h);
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

      if (tail < w * h * 0.03) return null;

      const visited = new Uint8Array(w * h);
      const midX = w >> 1, midY = h >> 1;
      let bestPixels = null;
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

        if (qt >= Math.floor(w * h * 0.06)) {
          const bw = maxX - minX + 1;
          const bh = maxY - minY + 1;
          const fill = qt / Math.max(1, bw * bh);
          const score = qt * (containsCenter ? 5 : 1) * (0.55 + 0.45 * Math.min(1, fill));
          if (score > bestScore) {
            bestScore = score;
            bestPixels = queue.slice(0, qt);
          }
        }
      }

      if (!bestPixels || bestPixels.length < 40) return null;

      // 建立紙張遮罩並提取邊界點
      const mask = new Uint8Array(w * h);
      let sumX = 0, sumY = 0;
      for (let k = 0; k < bestPixels.length; k++) {
        const idx = bestPixels[k];
        mask[idx] = 1;
        sumX += idx % w;
        sumY += (idx - (idx % w)) / w;
      }
      const centroidX = sumX / bestPixels.length;
      const centroidY = sumY / bestPixels.length;

      const boundary = [];
      for (let k = 0; k < bestPixels.length; k++) {
        const idx = bestPixels[k];
        const x = idx % w;
        const y = (idx - x) / w;
        if (
          x === 0 || x === w - 1 || y === 0 || y === h - 1 ||
          !mask[idx - 1] || !mask[idx + 1] || !mask[idx - w] || !mask[idx + w]
        ) {
          boundary.push({ x, y });
        }
      }
      if (boundary.length < 16) return null;

      // Monotone Chain 凸包演算法
      boundary.sort((a, b) => (a.x !== b.x ? a.x - b.x : a.y - b.y));
      const cross = (o, a, b) => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
      const lower = [];
      for (const p of boundary) {
        while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], p) <= 0) lower.pop();
        lower.push(p);
      }
      const upper = [];
      for (let i = boundary.length - 1; i >= 0; i--) {
        const p = boundary[i];
        while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], p) <= 0) upper.pop();
        upper.push(p);
      }
      upper.pop();
      lower.pop();
      const hull = lower.concat(upper);
      if (hull.length < 4) return null;

      // 貪婪多邊形簡化至 4 個主頂點（每次移除使三角形面積變化最小的頂點）
      const poly = hull.slice();
      while (poly.length > 4) {
        let minTriArea = Infinity;
        let minIdx = 0;
        const m = poly.length;
        for (let i = 0; i < m; i++) {
          const prev = poly[(i - 1 + m) % m];
          const curr = poly[i];
          const next = poly[(i + 1) % m];
          const area = Math.abs((prev.x - next.x) * (curr.y - prev.y) - (prev.x - curr.x) * (next.y - prev.y)) * 0.5;
          if (area < minTriArea) {
            minTriArea = area;
            minIdx = i;
          }
        }
        poly.splice(minIdx, 1);
      }

      // 依質心相對方位分類為 tl, tr, br, bl（順時針排序）
      poly.sort((a, b) => Math.atan2(a.y - centroidY, a.x - centroidX) - Math.atan2(b.y - centroidY, b.x - centroidX));
      // 找出 (x+y) 最小者作為 tl，其後依順時針即為 tr, br, bl
      let tlIdx = 0;
      let bestSum = Infinity;
      for (let i = 0; i < 4; i++) {
        const s = poly[i].x + poly[i].y;
        if (s < bestSum) {
          bestSum = s;
          tlIdx = i;
        }
      }

      const snapEdge = 0.006;
      const normPt = (pt) => {
        let nx = Math.max(0, Math.min(1, pt.x / Math.max(1, w - 1)));
        let ny = Math.max(0, Math.min(1, pt.y / Math.max(1, h - 1)));
        if (nx < snapEdge) nx = 0;
        if (ny < snapEdge) ny = 0;
        if (nx > 1 - snapEdge) nx = 1;
        if (ny > 1 - snapEdge) ny = 1;
        return { x: nx, y: ny };
      };

      const q = {
        tl: normPt(poly[tlIdx]),
        tr: normPt(poly[(tlIdx + 1) % 4]),
        br: normPt(poly[(tlIdx + 2) % 4]),
        bl: normPt(poly[(tlIdx + 3) % 4])
      };

      const topLen = Math.hypot(q.tr.x - q.tl.x, q.tr.y - q.tl.y);
      const botLen = Math.hypot(q.br.x - q.bl.x, q.br.y - q.bl.y);
      const leftLen = Math.hypot(q.bl.x - q.tl.x, q.bl.y - q.tl.y);
      const rightLen = Math.hypot(q.br.x - q.tr.x, q.br.y - q.tr.y);
      if (Math.min(topLen, botLen, leftLen, rightLen) < 0.15) return null;

      const area = 0.5 * Math.abs(
        (q.tl.x * q.tr.y - q.tr.x * q.tl.y) +
        (q.tr.x * q.br.y - q.br.x * q.tr.y) +
        (q.br.x * q.bl.y - q.bl.x * q.br.y) +
        (q.bl.x * q.tl.y - q.tl.x * q.bl.y)
      );
      if (area < 0.10 || area > 0.99) return null;

      return q;
    }

    function processImageWithRectAndFilter(img, cropRect, filterMode = 'bw', brightness = 12, sharpness = 43, textBrightOffset = 0, overlayImg = null, cropQuad = null) {
      const usePerspective = !!(cropQuad && !isRectQuad(cropQuad));
      const hasCrop = !usePerspective && !!cropRect;
      const hasOverlay = !!overlayImg;
      const hasTextOffset = typeof textBrightOffset === 'number' ? textBrightOffset !== 0 : !!textBrightOffset;
      // 「原圖」模式（filterMode === 'none'）：若為文件，僅將大面積淺灰紙張陰影背景漂白為純白，保留插圖灰階與原色（不像「彩圖」模式強二值化）；非文件照片則完全保留原圖
      const needsPixelFilter = filterMode === 'none' || filterMode === 'none_bw' || filterMode === 'bw' || filterMode === 'color' || filterMode === 'color_bw' || filterMode === 'enhance' || brightness !== 0 || sharpness > 0 || hasTextOffset;

      if (!usePerspective && !hasCrop && !needsPixelFilter && !hasOverlay) {
        return { dataUrl: img.src, width: img.naturalWidth, height: img.naturalHeight };
      }

      const maxWorkDim = 2200;
      let canvas = null;
      let outW = 0;
      let outH = 0;

      if (usePerspective) {
        canvas = warpPerspectiveToCanvas(img, cropQuad, maxWorkDim);
        if (canvas) {
          outW = canvas.width;
          outH = canvas.height;
        }
      }

      if (!canvas) {
        const effRect = cropQuad ? quadToBoundingRect(cropQuad) : cropRect;
        const hasEffCrop = !!effRect;
        const sx = hasEffCrop ? Math.max(0, Math.round(effRect.left * img.naturalWidth)) : 0;
        const sy = hasEffCrop ? Math.max(0, Math.round(effRect.top * img.naturalHeight)) : 0;
        const sw = hasEffCrop
          ? Math.max(20, Math.min(img.naturalWidth - sx, Math.round((effRect.right - effRect.left) * img.naturalWidth)))
          : img.naturalWidth;
        const sh = hasEffCrop
          ? Math.max(20, Math.min(img.naturalHeight - sy, Math.round((effRect.bottom - effRect.top) * img.naturalHeight)))
          : img.naturalHeight;

        const scale = Math.min(1, maxWorkDim / Math.max(sw, sh));
        outW = Math.max(20, Math.round(sw * scale));
        outH = Math.max(20, Math.round(sh * scale));

        canvas = document.createElement('canvas');
        canvas.width = outW;
        canvas.height = outH;
        const ctx0 = canvas.getContext('2d', { willReadFrequently: needsPixelFilter });
        ctx0.drawImage(img, sx, sy, sw, sh, 0, 0, outW, outH);
      }

      const ctx = canvas.getContext('2d', { willReadFrequently: needsPixelFilter });

      if (needsPixelFilter) {
        const imgData = ctx.getImageData(0, 0, outW, outH);
        applyPostProcess(imgData, outW, outH, filterMode, brightness, sharpness, textBrightOffset);
        ctx.putImageData(imgData, 0, 0);
      }

      if (hasOverlay) {
        const effRectOv = cropQuad ? quadToBoundingRect(cropQuad) : cropRect;
        if (usePerspective && cropQuad && overlayImg.naturalWidth && overlayImg.naturalHeight) {
          // 透視校正時，先將完整尺寸 overlay 依相同四邊形裁切／拉正再疊加，避免整張壓縮進裁切框造成變形
          const warpedOv = warpPerspectiveToCanvas(overlayImg, cropQuad, maxWorkDim);
          if (warpedOv) {
            ctx.drawImage(warpedOv, 0, 0, outW, outH);
            warpedOv.width = 0;
            warpedOv.height = 0;
          } else {
            ctx.drawImage(overlayImg, 0, 0, outW, outH);
          }
        } else if (effRectOv && overlayImg.naturalWidth && overlayImg.naturalHeight) {
          // 矩形裁切時，僅取 overlay 對應裁切區域繪製到輸出畫布，保持貼圖／Emoji 原始 1:1 比例不拉伸
          const osX = Math.max(0, Math.round(effRectOv.left * overlayImg.naturalWidth));
          const osY = Math.max(0, Math.round(effRectOv.top * overlayImg.naturalHeight));
          const osW = Math.max(1, Math.min(overlayImg.naturalWidth - osX, Math.round((effRectOv.right - effRectOv.left) * overlayImg.naturalWidth)));
          const osH = Math.max(1, Math.min(overlayImg.naturalHeight - osY, Math.round((effRectOv.bottom - effRectOv.top) * overlayImg.naturalHeight)));
          ctx.drawImage(overlayImg, osX, osY, osW, osH, 0, 0, outW, outH);
        } else {
          ctx.drawImage(overlayImg, 0, 0, outW, outH);
        }
      }

      const dataUrl = canvas.toDataURL('image/jpeg', 0.92);
      canvas.width = 0;
      canvas.height = 0;

      return { dataUrl, width: outW, height: outH };
    }

    // 緊貼 A4 紙張四邊的矩形裁切偵測：
    // 1. 有外部邊框時：維持原有高對比背景 flood-fill + 行/列覆蓋率投影邏輯，不改動。
    // 2. 無外部邊框時：使用局部自適應亮度偵測整頁文字／筆畫與格線範圍（含陰影區），自動裁切出完整文字區域。
    function detectDocumentRect(img) {
      const maxDetectDim = 480;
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
        whiteness[i] = lum - sat * 1.15;
      }

      canvas.width = 0;
      canvas.height = 0;

      // 中心區域估計紙張白度（取偏亮的一半，避開中間深色插圖/文字）
      const centerWhite = [];
      const cx0 = Math.floor(w * 0.20), cx1 = Math.floor(w * 0.80);
      const cy0 = Math.floor(h * 0.20), cy1 = Math.floor(h * 0.80);
      for (let y = cy0; y < cy1; y += 2) {
        for (let x = cx0; x < cx1; x += 2) {
          centerWhite.push(whiteness[y * w + x]);
        }
      }
      centerWhite.sort((a, b) => a - b);
      const brightStart = Math.floor(centerWhite.length * 0.40);
      let paperWhite = 0;
      const brightCount = Math.max(1, centerWhite.length - brightStart);
      for (let i = brightStart; i < centerWhite.length; i++) {
        paperWhite += centerWhite[i];
      }
      paperWhite /= brightCount;

      // 四周最外圈（2.5%）估計外部背景白度
      const borderWhite = [];
      const bx = Math.max(2, Math.floor(w * 0.025));
      const by = Math.max(2, Math.floor(h * 0.025));
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          if (x < bx || x >= w - bx || y < by || y >= h - by) {
            borderWhite.push(whiteness[y * w + x]);
          }
        }
      }
      borderWhite.sort((a, b) => a - b);
      const bgWhite = borderWhite[Math.floor(borderWhite.length * 0.35)] || 0;

      const queue = new Int32Array(w * h);

      // 分支 1：有外部邊框（保留既有邏輯）
      if (paperWhite - bgWhite >= 18) {
        const thresh = bgWhite + (paperWhite - bgWhite) * 0.44;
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

        if (tail >= w * h * 0.025) {
          const visited = new Uint8Array(w * h);
          const midX = w >> 1, midY = h >> 1;
          let bestPixels = null;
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
              if (Math.abs(x - midX) <= 8 && Math.abs(y - midY) <= 8) containsCenter = true;

              if (x > 0 && !outside[cur - 1] && !visited[cur - 1]) { visited[cur - 1] = 1; queue[qt++] = cur - 1; }
              if (x < w - 1 && !outside[cur + 1] && !visited[cur + 1]) { visited[cur + 1] = 1; queue[qt++] = cur + 1; }
              if (y > 0 && !outside[cur - w] && !visited[cur - w]) { visited[cur - w] = 1; queue[qt++] = cur - w; }
              if (y < h - 1 && !outside[cur + w] && !visited[cur + w]) { visited[cur + w] = 1; queue[qt++] = cur + w; }
            }

            if (qt >= Math.floor(w * h * 0.05)) {
              const bw = maxX - minX + 1;
              const bh = maxY - minY + 1;
              const fill = qt / Math.max(1, bw * bh);
              const score = qt * (containsCenter ? 5 : 1) * (0.55 + 0.45 * Math.min(1, fill));
              if (score > bestScore) {
                bestScore = score;
                bestPixels = queue.slice(0, qt);
              }
            }
          }

          if (bestPixels && bestPixels.length >= 40) {
            const mask = new Uint8Array(w * h);
            let rawMinX = w, rawMaxX = 0, rawMinY = h, rawMaxY = 0;
            for (let k = 0; k < bestPixels.length; k++) {
              const idx = bestPixels[k];
              mask[idx] = 1;
              const x = idx % w;
              const y = (idx - x) / w;
              if (x < rawMinX) rawMinX = x;
              if (x > rawMaxX) rawMaxX = x;
              if (y < rawMinY) rawMinY = y;
              if (y > rawMaxY) rawMaxY = y;
            }

            const spanW = Math.max(1, rawMaxX - rawMinX + 1);
            const spanH = Math.max(1, rawMaxY - rawMinY + 1);
            const minColPixels = Math.max(3, Math.floor(spanH * 0.35));
            const minRowPixels = Math.max(3, Math.floor(spanW * 0.35));

            let minX = rawMinX, maxX = rawMaxX;
            for (let x = rawMinX; x <= rawMaxX; x++) {
              let cnt = 0;
              for (let y = rawMinY; y <= rawMaxY; y++) cnt += mask[y * w + x];
              if (cnt >= minColPixels) { minX = x; break; }
            }
            for (let x = rawMaxX; x >= rawMinX; x--) {
              let cnt = 0;
              for (let y = rawMinY; y <= rawMaxY; y++) cnt += mask[y * w + x];
              if (cnt >= minColPixels) { maxX = x; break; }
            }

            let minY = rawMinY, maxY = rawMaxY;
            for (let y = rawMinY; y <= rawMaxY; y++) {
              let cnt = 0;
              const row = y * w;
              for (let x = rawMinX; x <= rawMaxX; x++) cnt += mask[row + x];
              if (cnt >= minRowPixels) { minY = y; break; }
            }
            for (let y = rawMaxY; y >= rawMinY; y--) {
              let cnt = 0;
              const row = y * w;
              for (let x = rawMinX; x <= rawMaxX; x++) cnt += mask[row + x];
              if (cnt >= minRowPixels) { maxY = y; break; }
            }

            const snapEdge = 0.008;
            let left = Math.max(0, minX / w);
            let top = Math.max(0, minY / h);
            let right = Math.min(1, (maxX + 1) / w);
            let bottom = Math.min(1, (maxY + 1) / h);

            if (left < snapEdge) left = 0;
            if (top < snapEdge) top = 0;
            if (right > 1 - snapEdge) right = 1;
            if (bottom > 1 - snapEdge) bottom = 1;

            const rw = right - left;
            const rh = bottom - top;
            const areaRatio = rw * rh;
            if (rw >= 0.18 && rh >= 0.18 && areaRatio >= 0.10 && areaRatio <= 0.995) {
              return { left, top, right, bottom };
            }
          }
          return null;
        }
      }

      // 分支 2：無外部邊框時，用局部列亮度基準偵測整頁文字／筆畫範圍（兼顧下半頁陰影區，不漏裁文字）
      const rowBg = new Float32Array(h);
      const rowSamples = [];
      for (let y = 0; y < h; y++) {
        rowSamples.length = 0;
        const row = y * w;
        for (let x = 0; x < w; x += 2) {
          rowSamples.push(lumArr[row + x]);
        }
        rowSamples.sort((a, b) => a - b);
        const q70 = rowSamples[Math.floor(rowSamples.length * 0.70)] || 200;
        rowBg[y] = q70;
      }

      const isWordPixel = new Uint8Array(w * h);
      for (let y = 0; y < h; y++) {
        const y0 = Math.max(0, y - 6);
        const y1 = Math.min(h - 1, y + 6);
        let localPaper = 0;
        for (let yy = y0; yy <= y1; yy++) localPaper += rowBg[yy];
        localPaper /= (y1 - y0 + 1);
        const localInkThresh = Math.min(220, localPaper - 16);
        const row = y * w;
        for (let x = 0; x < w; x++) {
          if (lumArr[row + x] < localInkThresh) {
            isWordPixel[row + x] = 1;
          }
        }
      }

      const visited = new Uint8Array(w * h);
      const borderMargin = Math.max(2, Math.floor(Math.min(w, h) * 0.015));
      let uMinX = w, uMaxX = 0, uMinY = h, uMaxY = 0;
      let foundWords = false;
      let wordPixels = 0;

      for (let i = 0; i < w * h; i++) {
        if (!isWordPixel[i] || visited[i]) continue;
        let qh = 0, qt = 0;
        visited[i] = 1;
        queue[qt++] = i;

        let minX = w, maxX = 0, minY = h, maxY = 0;
        let touchesOuter = false;

        while (qh < qt) {
          const cur = queue[qh++];
          const x = cur % w;
          const y = (cur - x) / w;
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
          if (x <= borderMargin || x >= w - 1 - borderMargin || y <= borderMargin || y >= h - 1 - borderMargin) {
            touchesOuter = true;
          }

          if (x > 0 && isWordPixel[cur - 1] && !visited[cur - 1]) { visited[cur - 1] = 1; queue[qt++] = cur - 1; }
          if (x < w - 1 && isWordPixel[cur + 1] && !visited[cur + 1]) { visited[cur + 1] = 1; queue[qt++] = cur + 1; }
          if (y > 0 && isWordPixel[cur - w] && !visited[cur - w]) { visited[cur - w] = 1; queue[qt++] = cur - w; }
          if (y < h - 1 && isWordPixel[cur + w] && !visited[cur + w]) { visited[cur + w] = 1; queue[qt++] = cur + w; }
        }

        const compW = maxX - minX + 1;
        const compH = maxY - minY + 1;
        const isEdgeArtifact = touchesOuter && (compW < w * 0.10 || compH < h * 0.06) && qt < w * h * 0.008;
        if (!isEdgeArtifact && qt >= 5) {
          if (minX < uMinX) uMinX = minX;
          if (maxX > uMaxX) uMaxX = maxX;
          if (minY < uMinY) uMinY = minY;
          if (maxY > uMaxY) uMaxY = maxY;
          foundWords = true;
          wordPixels += qt;
        }
      }

      if (!foundWords || wordPixels < 15) return null;

      const padX = 0.025;
      const padTop = 0.03;
      const padBottom = 0.03;
      const snapEdge = 0.015;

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
      if (rw >= 0.18 && rh >= 0.18 && areaRatio >= 0.10 && areaRatio <= 0.985) {
        return { left, top, right, bottom };
      }
      return null;
    }

    // =========================================================================
    // 「手寫」偵測與自動清除引擎（移除手寫筆跡、紅藍筆圈選與鉛筆字跡，保留印刷文字與紙底）
    // =========================================================================
    async function replaceHandwritingWithComputerText(dataUrl, onProgress) {
      if (!dataUrl || typeof dataUrl !== 'string') return { dataUrl, replacedCount: 0 };
      if (typeof onProgress === 'function') onProgress('正在偵測並清除手寫筆跡…');

      const img = await loadImageElement(dataUrl);
      const natW = img.naturalWidth;
      const natH = img.naturalHeight;
      if (!natW || !natH) return { dataUrl, replacedCount: 0 };

      const maxWork = 2200;
      const scale = Math.min(1, maxWork / Math.max(natW, natH));
      const w = Math.max(60, Math.round(natW * scale));
      const h = Math.max(60, Math.round(natH * scale));

      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      ctx.drawImage(img, 0, 0, w, h);

      const imgData = ctx.getImageData(0, 0, w, h);
      const data = imgData.data;
      const len = w * h;

      // 1. 計算亮度、色彩飽和度（捕捉淡紅筆、藍筆、紫筆、螢光筆）與局部紙面背景
      const lum = new Uint8Array(len);
      const sat = new Uint8Array(len);
      const redBias = new Int16Array(len);
      const blueBias = new Int16Array(len);

      for (let i = 0, p = 0; i < len; i++, p += 4) {
        const r = data[p], g = data[p + 1], b = data[p + 2];
        lum[i] = (r * 77 + g * 150 + b * 29) >> 8;
        const mx = r > g ? (r > b ? r : b) : (g > b ? g : b);
        const mn = r < g ? (r < b ? r : b) : (g < b ? g : b);
        sat[i] = mx - mn;
        redBias[i] = r - ((g + b) >> 1);
        blueBias[i] = b - ((r + g) >> 1);
      }

      const w1 = w + 1;
      const lumSat = new Int32Array(w1 * (h + 1));
      const satSat = new Int32Array(w1 * (h + 1));
      for (let y = 0; y < h; y++) {
        let rLum = 0, rSat = 0;
        const srcRow = y * w;
        const prevRow = y * w1;
        const curRow = (y + 1) * w1;
        for (let x = 0; x < w; x++) {
          rLum += lum[srcRow + x];
          rSat += sat[srcRow + x];
          lumSat[curRow + x + 1] = lumSat[prevRow + x + 1] + rLum;
          satSat[curRow + x + 1] = satSat[prevRow + x + 1] + rSat;
        }
      }

      const bgR = Math.max(24, Math.round(Math.min(w, h) * 0.036));
      const localPaper = new Uint8Array(len);
      const inkMask = new Uint8Array(len);
      const colorInkMask = new Uint8Array(len);

      for (let y = 0; y < h; y++) {
        const row = y * w;
        const y0 = Math.max(0, y - bgR);
        const y1 = Math.min(h, y + bgR + 1);
        const sy0 = y0 * w1;
        const sy1 = y1 * w1;
        for (let x = 0; x < w; x++) {
          const idx = row + x;
          const x0 = Math.max(0, x - bgR);
          const x1 = Math.min(w, x + bgR + 1);
          const area = Math.max(1, (x1 - x0) * (y1 - y0));
          const meanBg = (lumSat[sy1 + x1] - lumSat[sy0 + x1] - lumSat[sy1 + x0] + lumSat[sy0 + x0]) / area;
          const meanSat = (satSat[sy1 + x1] - satSat[sy0 + x1] - satSat[sy1 + x0] + satSat[sy0 + x0]) / area;
          const paperEst = Math.min(255, Math.max(lum[idx], Math.round(meanBg + 10)));
          localPaper[idx] = paperEst;

          const drop = paperEst - lum[idx];
          const satDelta = sat[idx] - meanSat;

          // 捕捉淡紅筆、藍筆、紫筆（即使亮度接近紙張也能偵測）
          const isColoredPen =
            (satDelta >= 14 && (drop >= 6 || redBias[idx] >= 12 || blueBias[idx] >= 12)) ||
            (sat[idx] >= 22 && drop >= 8);

          // 捕捉鉛筆、原子筆與灰色手寫筆跡
          const isDarkStroke = drop >= 13 && lum[idx] < 236;

          if (isColoredPen || isDarkStroke) {
            inkMask[idx] = 1;
            if (isColoredPen) colorInkMask[idx] = 1;
          }
        }
      }

      // 2. 連通元件分析（8 鄰域），區分「印刷電腦字／整齊表格格線」與「手寫字跡／紅藍圈選／勾號」
      const visited = new Uint8Array(len);
      const queue = new Int32Array(len);
      const removeMask = new Uint8Array(len);
      let removedComponents = 0;

      const maxCompSide = Math.round(Math.min(w, h) * 0.65);
      const minLineLen = Math.max(60, Math.round(Math.min(w, h) * 0.22));

      for (let i = 0; i < len; i++) {
        if (!inkMask[i] || visited[i]) continue;

        let qh = 0, qt = 0;
        visited[i] = 1;
        queue[qt++] = i;

        let minX = w, maxX = 0, minY = h, maxY = 0;
        let colorPixels = 0;
        let lumSum = 0;
        let lumSqSum = 0;
        let darkCorePixels = 0;
        let edgeRoughSum = 0;
        let edgeSamples = 0;

        while (qh < qt) {
          const cur = queue[qh++];
          const cx = cur % w;
          const cy = (cur - cx) / w;
          if (cx < minX) minX = cx;
          if (cx > maxX) maxX = cx;
          if (cy < minY) minY = cy;
          if (cy > maxY) maxY = cy;
          if (colorInkMask[cur]) colorPixels++;

          const lv = lum[cur];
          lumSum += lv;
          lumSqSum += lv * lv;
          if (lv < 65) darkCorePixels++;

          if (cx > 1 && cx < w - 2 && cy > 1 && cy < h - 2) {
            const gx = Math.abs(lum[cur + 1] - lum[cur - 1]);
            const gy = Math.abs(lum[cur + w] - lum[cur - w]);
            edgeRoughSum += (gx + gy) * 0.5;
            edgeSamples++;
          }

          for (let dy = -1; dy <= 1; dy++) {
            const ny = cy + dy;
            if (ny < 0 || ny >= h) continue;
            const nRow = ny * w;
            for (let dx = -1; dx <= 1; dx++) {
              if (dx === 0 && dy === 0) continue;
              const nx = cx + dx;
              if (nx < 0 || nx >= w) continue;
              const nIdx = nRow + nx;
              if (inkMask[nIdx] && !visited[nIdx]) {
                visited[nIdx] = 1;
                queue[qt++] = nIdx;
              }
            }
          }
        }

        const bw = maxX - minX + 1;
        const bh = maxY - minY + 1;
        if (qt < 4) continue;

        const colorRatio = colorPixels / qt;
        const fillRatio = qt / Math.max(1, bw * bh);

        // 保留整頁印刷表格分隔線或筆記本橫線（無彩色筆跡、極細且筆直）
        const isStraightRuledLine =
          colorRatio < 0.08 &&
          ((bw >= minLineLen && bh <= Math.max(4, Math.round(h * 0.004)) && fillRatio > 0.62) ||
           (bh >= minLineLen && bw <= Math.max(4, Math.round(w * 0.004)) && fillRatio > 0.62));
        if (isStraightRuledLine) continue;
        if (bw > maxCompSide && bh > maxCompSide) continue;

        const meanLum = lumSum / qt;
        const stdLum = Math.sqrt(Math.max(0, (lumSqSum / qt) - meanLum * meanLum));
        const darkCoreRatio = darkCorePixels / qt;
        const avgEdge = edgeSamples > 0 ? (edgeRoughSum / edgeSamples) : 0;

        // 印刷電腦字：無彩色、筆畫核心極黑（darkCoreRatio 高）、邊緣銳利且字框緊湊
        const isCrispPrinted =
          colorRatio < 0.05 &&
          darkCoreRatio > 0.52 &&
          meanLum < 78 &&
          stdLum < 38 &&
          fillRatio > 0.30 &&
          avgEdge > 45 &&
          bw <= Math.round(w * 0.055) &&
          bh <= Math.round(h * 0.055);

        if (!isCrispPrinted) {
          for (let k = 0; k < qt; k++) {
            removeMask[queue[k]] = 1;
          }
          removedComponents++;
        }
      }

      if (removedComponents === 0) {
        canvas.width = 0;
        canvas.height = 0;
        return { dataUrl, replacedCount: 0 };
      }

      // 3. 向外擴張 3px 徹底包覆筆畫抗鋸齒與淡色暈邊，並以多半徑乾淨紙底插值填補
      const dilatedMask = new Uint8Array(removeMask);
      const dilateR = 3;
      for (let y = 0; y < h; y++) {
        const row = y * w;
        const y0 = Math.max(0, y - dilateR);
        const y1 = Math.min(h - 1, y + dilateR);
        for (let x = 0; x < w; x++) {
          if (!removeMask[row + x]) continue;
          const x0 = Math.max(0, x - dilateR);
          const x1 = Math.min(w - 1, x + dilateR);
          for (let ny = y0; ny <= y1; ny++) {
            const nRow = ny * w;
            for (let nx = x0; nx <= x1; nx++) {
              dilatedMask[nRow + nx] = 1;
            }
          }
        }
      }

      // 逐步由外向內擴散修補（Iterative boundary diffusion），讓大圈選與粗筆跡內部也能自然還原紙張底色
      const workR = new Uint8Array(len);
      const workG = new Uint8Array(len);
      const workB = new Uint8Array(len);
      const known = new Uint8Array(len);
      for (let i = 0, p = 0; i < len; i++, p += 4) {
        workR[i] = data[p];
        workG[i] = data[p + 1];
        workB[i] = data[p + 2];
        if (!dilatedMask[i] && !inkMask[i]) {
          known[i] = 1;
        }
      }

      let remaining = 0;
      for (let i = 0; i < len; i++) {
        if (dilatedMask[i] && !known[i]) remaining++;
      }

      const maxPasses = 18;
      for (let pass = 0; pass < maxPasses && remaining > 0; pass++) {
        const nextKnown = new Uint8Array(known);
        let filledThisPass = 0;
        for (let y = 0; y < h; y++) {
          const row = y * w;
          for (let x = 0; x < w; x++) {
            const idx = row + x;
            if (!dilatedMask[idx] || known[idx]) continue;

            let rSum = 0, gSum = 0, bSum = 0, wSum = 0;
            for (let dy = -2; dy <= 2; dy++) {
              const ny = y + dy;
              if (ny < 0 || ny >= h) continue;
              const nRow = ny * w;
              for (let dx = -2; dx <= 2; dx++) {
                if (dx === 0 && dy === 0) continue;
                const nx = x + dx;
                if (nx < 0 || nx >= w) continue;
                const nIdx = nRow + nx;
                if (known[nIdx]) {
                  const wt = (Math.abs(dx) + Math.abs(dy) <= 1) ? 2 : 1;
                  rSum += workR[nIdx] * wt;
                  gSum += workG[nIdx] * wt;
                  bSum += workB[nIdx] * wt;
                  wSum += wt;
                }
              }
            }

            if (wSum > 0) {
              workR[idx] = Math.round(rSum / wSum);
              workG[idx] = Math.round(gSum / wSum);
              workB[idx] = Math.round(bSum / wSum);
              nextKnown[idx] = 1;
              filledThisPass++;
              remaining--;
            }
          }
        }
        known.set(nextKnown);
        if (filledThisPass === 0) break;
      }

      for (let i = 0, p = 0; i < len; i++, p += 4) {
        if (!dilatedMask[i]) continue;
        if (known[i]) {
          data[p]     = workR[i];
          data[p + 1] = workG[i];
          data[p + 2] = workB[i];
        } else {
          const pv = localPaper[i] || 255;
          data[p] = data[p + 1] = data[p + 2] = pv;
        }
      }

      ctx.putImageData(imgData, 0, 0);
      const outUrl = canvas.toDataURL('image/jpeg', 0.92);
      canvas.width = 0;
      canvas.height = 0;
      return { dataUrl: outUrl, replacedCount: removedComponents };
    }


    // =========================================================================
    // 「去水」引擎：精準移除斜向浮水印並以緊密鄰域紙底修補（不產生色塊，保留正文與題目）
    // =========================================================================
    async function removeWatermarkFromPdfPageImage(dataUrl) {
      if (!dataUrl || typeof dataUrl !== 'string') return { dataUrl, removedPixels: 0 };

      const img = await loadImageElement(dataUrl);
      const w = img.naturalWidth;
      const h = img.naturalHeight;
      if (!w || !h) return { dataUrl, removedPixels: 0 };

      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      ctx.drawImage(img, 0, 0, w, h);

      const imgData = ctx.getImageData(0, 0, w, h);
      const data = imgData.data;
      const len = w * h;

      const lum = new Uint8Array(len);
      const sat = new Uint8Array(len);
      for (let i = 0, p = 0; i < len; i++, p += 4) {
        const r = data[p], g = data[p + 1], b = data[p + 2];
        lum[i] = (r * 77 + g * 150 + b * 29) >> 8;
        const mx = r > g ? (r > b ? r : b) : (g > b ? g : b);
        const mn = r < g ? (r < b ? r : b) : (g < b ? g : b);
        sat[i] = mx - mn;
      }

      // 估算整頁紙張底色（取較亮區域的中位數，如白紙 ~250 或奶油紙 ~238..248）
      const step = Math.max(1, Math.floor(Math.sqrt(len / 50000)));
      const rSamp = [], gSamp = [], bSamp = [], lSamp = [];
      for (let y = 0; y < h; y += step) {
        const row = y * w;
        for (let x = 0; x < w; x += step) {
          const idx = row + x;
          if (lum[idx] > 160) {
            const p = idx * 4;
            rSamp.push(data[p]);
            gSamp.push(data[p + 1]);
            bSamp.push(data[p + 2]);
            lSamp.push(lum[idx]);
          }
        }
      }
      const pct = (arr, q) => {
        if (!arr.length) return 245;
        const s = arr.slice().sort((a, b) => a - b);
        return s[Math.min(s.length - 1, Math.max(0, Math.floor(s.length * q)))];
      };
      const paperR = pct(rSamp, 0.55);
      const paperG = pct(gSamp, 0.55);
      const paperB = pct(bSamp, 0.55);
      const paperL = pct(lSamp, 0.55);

      // 積分圖計算中尺度局部背景（約短邊 4%）
      const w1 = w + 1;
      const rSat = new Float64Array(w1 * (h + 1));
      const gSat = new Float64Array(w1 * (h + 1));
      const bSat = new Float64Array(w1 * (h + 1));
      const lSat = new Int32Array(w1 * (h + 1));
      const sSat = new Int32Array(w1 * (h + 1));

      for (let y = 0; y < h; y++) {
        let sr = 0, sg = 0, sb = 0, sl = 0, ss = 0;
        const srcRow = y * w;
        const prevRow = y * w1;
        const curRow = (y + 1) * w1;
        for (let x = 0; x < w; x++) {
          const p = (srcRow + x) * 4;
          sr += data[p];
          sg += data[p + 1];
          sb += data[p + 2];
          sl += lum[srcRow + x];
          ss += sat[srcRow + x];
          rSat[curRow + x + 1] = rSat[prevRow + x + 1] + sr;
          gSat[curRow + x + 1] = gSat[prevRow + x + 1] + sg;
          bSat[curRow + x + 1] = bSat[prevRow + x + 1] + sb;
          lSat[curRow + x + 1] = lSat[prevRow + x + 1] + sl;
          sSat[curRow + x + 1] = sSat[prevRow + x + 1] + ss;
        }
      }

      const bgR = Math.max(24, Math.round(Math.min(w, h) * 0.04));

      // 保護深色正文／手寫筆跡（lum < 120）與鮮豔彩色橫幅／圖表（sat > 55）
      const protectedMask = new Uint8Array(len);
      for (let i = 0; i < len; i++) {
        if (lum[i] < 120 || sat[i] > 55) {
          protectedMask[i] = 1;
        }
      }

      const rawCand = new Uint8Array(len);

      for (let y = 0; y < h; y++) {
        const row = y * w;
        const y0 = Math.max(0, y - bgR);
        const y1 = Math.min(h, y + bgR + 1);
        const sy0 = y0 * w1;
        const sy1 = y1 * w1;

        for (let x = 0; x < w; x++) {
          const idx = row + x;
          if (protectedMask[idx]) continue;

          const p = idx * 4;
          const r = data[p], g = data[p + 1], b = data[p + 2];
          const lv = lum[idx];
          const sv = sat[idx];

          const x0 = Math.max(0, x - bgR);
          const x1 = Math.min(w, x + bgR + 1);
          const area = Math.max(1, (x1 - x0) * (y1 - y0));
          const avgR = (rSat[sy1 + x1] - rSat[sy0 + x1] - rSat[sy1 + x0] + rSat[sy0 + x0]) / area;
          const avgG = (gSat[sy1 + x1] - gSat[sy0 + x1] - gSat[sy1 + x0] + gSat[sy0 + x0]) / area;
          const avgB = (bSat[sy1 + x1] - bSat[sy0 + x1] - bSat[sy1 + x0] + bSat[sy0 + x0]) / area;
          const avgL = (lSat[sy1 + x1] - lSat[sy0 + x1] - lSat[sy1 + x0] + lSat[sy0 + x0]) / area;
          const avgS = (sSat[sy1 + x1] - sSat[sy0 + x1] - sSat[sy1 + x0] + sSat[sy0 + x0]) / area;

          const colorDiff = (Math.abs(r - avgR) + Math.abs(g - avgG) + Math.abs(b - avgB)) / 3;
          const lumDrop = avgL - lv;

          // 1) 淡藍灰浮水印（如 #becee8）
          const isPaleBlueWm = (b - r >= 10) && (b - g >= 4) && lv >= 140 && lv <= 248 && sv <= 45;

          // 2) 亮／奶油紙底上的半透明淡灰、淡橘或淡色斜向浮水印
          const isTintedOrGrayWm = avgL >= 185 && lv >= 125 && lv <= 250 && sv <= 55 && (
            (lumDrop >= 6 && lumDrop <= 95) ||
            (colorDiff >= 5 && sv >= 8)
          );

          // 3) 亮霜／反白型浮水印
          const isBrightFrostWm = lv >= 242 && sv <= 12 && (avgS >= 6 || avgL < lv - 3 || paperL - lv < -3);

          if (isPaleBlueWm || isTintedOrGrayWm || isBrightFrostWm) {
            rawCand[idx] = 1;
          }
        }
      }

      // 連通元件過濾，保留浮水印筆畫與字形
      const minCompPx = Math.max(12, Math.round((w * h) * 0.00001));
      const maxCompPx = Math.round((w * h) * 0.08);
      const visited = new Uint8Array(len);
      const queue = new Int32Array(len);
      const finalMask = new Uint8Array(len);
      let totalRemoved = 0;

      for (let i = 0; i < len; i++) {
        if (!rawCand[i] || visited[i]) continue;
        let qh = 0, qt = 0;
        visited[i] = 1;
        queue[qt++] = i;

        while (qh < qt) {
          const cur = queue[qh++];
          const cx = cur % w;
          const cy = (cur - cx) / w;
          for (let dy = -1; dy <= 1; dy++) {
            const ny = cy + dy;
            if (ny < 0 || ny >= h) continue;
            const nRow = ny * w;
            for (let dx = -1; dx <= 1; dx++) {
              if (dx === 0 && dy === 0) continue;
              const nx = cx + dx;
              if (nx < 0 || nx >= w) continue;
              const nIdx = nRow + nx;
              if (rawCand[nIdx] && !visited[nIdx]) {
                visited[nIdx] = 1;
                queue[qt++] = nIdx;
              }
            }
          }
        }

        if (qt >= minCompPx && qt <= maxCompPx) {
          for (let k = 0; k < qt; k++) {
            finalMask[queue[k]] = 1;
            totalRemoved++;
          }
        }
      }

      if (totalRemoved === 0) {
        canvas.width = 0;
        canvas.height = 0;
        return { dataUrl, removedPixels: 0 };
      }

      // 緊密局部修補（使用緊鄰的乾淨像素均值與整頁紙底融合，避免大視窗色塊）
      const srcCopy = new Uint8ClampedArray(data);
      const patchR = 6;
      for (let y = 0; y < h; y++) {
        const y0 = Math.max(0, y - patchR);
        const y1 = Math.min(h - 1, y + patchR);
        const row = y * w;
        for (let x = 0; x < w; x++) {
          const idx = row + x;
          if (!finalMask[idx]) continue;

          const x0 = Math.max(0, x - patchR);
          const x1 = Math.min(w - 1, x + patchR);
          let sr = 0, sg = 0, sb = 0, cnt = 0;
          for (let ny = y0; ny <= y1; ny++) {
            const nRow = ny * w;
            for (let nx = x0; nx <= x1; nx++) {
              const nIdx = nRow + nx;
              if (!finalMask[nIdx] && !protectedMask[nIdx]) {
                const np = nIdx * 4;
                sr += srcCopy[np];
                sg += srcCopy[np + 1];
                sb += srcCopy[np + 2];
                cnt++;
              }
            }
          }

          const baseR = cnt > 0 ? (sr / cnt) : paperR;
          const baseG = cnt > 0 ? (sg / cnt) : paperG;
          const baseB = cnt > 0 ? (sb / cnt) : paperB;

          const p = idx * 4;
          data[p]     = Math.min(255, Math.round(srcCopy[p]     * 0.15 + baseR * 0.85));
          data[p + 1] = Math.min(255, Math.round(srcCopy[p + 1] * 0.15 + baseG * 0.85));
          data[p + 2] = Math.min(255, Math.round(srcCopy[p + 2] * 0.15 + baseB * 0.85));
        }
      }

      ctx.putImageData(imgData, 0, 0);
      const outUrl = canvas.toDataURL('image/jpeg', 0.92);
      canvas.width = 0;
      canvas.height = 0;
      return { dataUrl: outUrl, removedPixels: totalRemoved };
    }