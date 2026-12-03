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
      const rawRatio = Math.max(topW, botW) / Math.max(1, Math.max(leftH, rightH));

      // 求解齊次座標系數 k2, k3 使得 (p1, k2*p2, k3*p3, k4*p4) 構成空間平行四邊形
      const det = (a, b, c, d) => a * d - b * c;
      const dx1 = p2.x - p4.x, dy1 = p2.y - p4.y;
      const dx2 = p3.x - p4.x, dy2 = p3.y - p4.y;
      const dx3 = p1.x - p2.x - p3.x + p4.x;
      const dy3 = p1.y - p2.y - p3.y + p4.y;
      const denom = det(dx1, dx2, dy1, dy2);

      if (Math.abs(denom) > 1e-6) {
        const g = det(dx3, dx2, dy3, dy2) / denom;
        const h = det(dx1, dx3, dy1, dy3) / denom;
        const k2 = 1 + g;
        const k3 = 1 + h;

        if (k2 > 0.2 && k3 > 0.2 && k2 < 5 && k3 < 5) {
          const n2x = k2 * p2.x - p1.x;
          const n2y = k2 * p2.y - p1.y;
          const n2z = k2 - 1;
          const n3x = k3 * p3.x - p1.x;
          const n3y = k3 * p3.y - p1.y;
          const n3z = k3 - 1;

          // 利用相鄰兩邊正交條件 n2 · n3 = 0 推算等效焦距 f^2
          const zz = n2z * n3z;
          if (Math.abs(zz) > 1e-6) {
            const f2 = -(n2x * n3x + n2y * n3y) / zz;
            if (f2 > (imgW * 0.3) * (imgW * 0.3) && f2 < (imgW * 6) * (imgW * 6)) {
              const w3d = Math.hypot(n2x, n2y, n2z * Math.sqrt(f2));
              const h3d = Math.hypot(n3x, n3y, n3z * Math.sqrt(f2));
              if (h3d > 1e-6) {
                const ar = w3d / h3d;
                if (ar > 0.35 && ar < 2.8) {
                  return ar;
                }
              }
            }
          }
        }
      }

      // 若角度較小或平行線接近無窮遠，依梯形上下邊收斂程度補償 foreshortening
      const wScale = Math.max(topW, botW) / Math.max(1, Math.min(topW, botW));
      const hScale = Math.max(leftH, rightH) / Math.max(1, Math.min(leftH, rightH));
      let compensated = rawRatio;
      if (wScale > hScale) {
        // 上下邊差異大（仰拍/俯拍），垂直方向被透視壓縮，需拉回高度
        compensated = rawRatio / Math.pow(wScale, 0.85);
      } else if (hScale > wScale) {
        // 左右邊差異大（側拍），水平方向被透視壓縮，需拉回寬度
        compensated = rawRatio * Math.pow(hScale, 0.85);
      }

      // 若接近標準 A4 比例（直向 ~0.707 或橫向 ~1.414），微調貼合標準 A4 避免字體變形
      if (Math.abs(compensated - 0.7071) < 0.085) return 0.7071;
      if (Math.abs(compensated - 1.4142) < 0.14) return 1.4142;
      return Math.max(0.35, Math.min(2.8, compensated));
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

      const thresh = bgWhite + (paperWhite - bgWhite) * 0.38;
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

      const snapEdge = 0.015;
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
      // 「原圖」模式（filterMode === 'none'）直接保留原始色彩與畫質，不套用灰階/二值化；有裁切、透視拉正或塗鴉層時仍輸出結果
      const needsPixelFilter = filterMode !== 'none' && (filterMode === 'bw' || filterMode === 'enhance' || brightness !== 0 || sharpness > 0 || hasTextOffset);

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

