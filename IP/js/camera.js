    // =========================================================================
    // 連續拍照相機引擎（預設開補光燈恆亮 + 嚴格 A4 取景框 + 主鏡頭高解析 + 防手震連幀擇優 + 自動對焦锁定）
    // =========================================================================
    let liveStream = null;
    let liveVideoTrack = null;
    let liveVideoDevices = [];
    let liveDeviceIndex = 0;
    let liveTorchOn = false;
    let liveSessionShots = 0;
    let liveIsCapturing = false;
    let liveFocusLocked = false;
    let liveAutoFocusTimer = null;

    function getTargetA4Ratio() {
      return selectedOrientation === 'landscape' ? (297 / 210) : (210 / 297);
    }

    function syncLiveA4Frame() {
      const rect = liveVideoWrap.getBoundingClientRect();
      const availW = Math.max(120, rect.width - 24);
      const availH = Math.max(120, rect.height - 24);
      const a4Ratio = getTargetA4Ratio();

      let frameW = availW;
      let frameH = frameW / a4Ratio;
      if (frameH > availH) {
        frameH = availH;
        frameW = frameH * a4Ratio;
      }

      liveA4Frame.style.width = `${Math.round(frameW)}px`;
      liveA4Frame.style.height = `${Math.round(frameH)}px`;
    }

    function stopLiveCameraStream() {
      if (liveAutoFocusTimer) {
        clearTimeout(liveAutoFocusTimer);
        liveAutoFocusTimer = null;
      }
      liveFocusLocked = false;
      if (liveVideoTrack && liveTorchOn) {
        try {
          liveVideoTrack.applyConstraints({ advanced: [{ torch: false }] });
        } catch (_) {}
      }
      liveTorchOn = false;
      liveTorchBtn.className = 'hidden touch-btn px-2.5 py-1 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-semibold';
      liveManualFocusWrap.classList.add('hidden');

      if (liveStream) {
        liveStream.getTracks().forEach((t) => t.stop());
        liveStream = null;
      }
      liveVideoTrack = null;
      liveCameraVideo.srcObject = null;
    }

    function updateLiveCameraCounter() {
      liveShotCounter.textContent = `${liveSessionShots} / ${MAX_CONTINUOUS_SHOTS}`;
      liveShutterBtn.disabled = liveSessionShots >= MAX_CONTINUOUS_SHOTS;
      if (liveSessionShots > 0) {
        liveThumbWrap.classList.remove('hidden');
        liveThumbBadge.textContent = liveSessionShots;
      } else {
        liveThumbWrap.classList.add('hidden');
      }
    }

    function updateSwitchCamLabel() {
      if (liveVideoDevices.length > 1) {
        liveSwitchCamBtn.textContent = `切換鏡頭 ${liveDeviceIndex + 1}/${liveVideoDevices.length}`;
      } else {
        liveSwitchCamBtn.textContent = '切換鏡頭';
      }
    }

    async function configureTrackFocusAndControls(track) {
      if (!track || typeof track.getCapabilities !== 'function') return;

      const caps = track.getCapabilities();
      const adv = [];

      // 1. 優先設定連續對焦 + 中央對焦點（文件拍攝最佳位置）
      if (caps.focusMode && Array.isArray(caps.focusMode)) {
        if (caps.focusMode.includes('continuous')) {
          adv.push({ focusMode: 'continuous' });
        } else if (caps.focusMode.includes('single-shot')) {
          adv.push({ focusMode: 'single-shot' });
        }
      }


      // 2. 優先開啟連續測光 / 自動白平衡，減少文件反光與過曝模糊
      if (caps.exposureMode && Array.isArray(caps.exposureMode) && caps.exposureMode.includes('continuous')) {
        adv.push({ exposureMode: 'continuous' });
      }
      if (caps.whiteBalanceMode && Array.isArray(caps.whiteBalanceMode) && caps.whiteBalanceMode.includes('continuous')) {
        adv.push({ whiteBalanceMode: 'continuous' });
      }

      if (adv.length > 0) {
        try {
          await track.applyConstraints({ advanced: adv });
        } catch (err) {
          console.warn('部分相機進階對焦參數不支援:', err);
          if (caps.focusMode && caps.focusMode.includes('continuous')) {
            try {
              await track.applyConstraints({ advanced: [{ focusMode: 'continuous' }] });
            } catch (_) {}
          }
        }
      }

      // 3. 補光燈預設狀態：深色模式預設開啟，淺色模式預設關閉
      if (caps.torch) {
        liveTorchBtn.classList.remove('hidden');
        const isDarkTheme = document.documentElement.classList.contains('dark');
        if (isDarkTheme) {
          try {
            await track.applyConstraints({ advanced: [{ torch: true }] });
            liveTorchOn = true;
            liveTorchBtn.textContent = '補光燈：開';
            liveTorchBtn.className = 'touch-btn px-2.5 py-1 rounded-xl bg-amber-500 text-slate-950 text-xs font-bold';
          } catch (err) {
            console.warn('無法預設開啟補光燈:', err);
            liveTorchOn = false;
            liveTorchBtn.textContent = '補光燈';
            liveTorchBtn.className = 'touch-btn px-2.5 py-1 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-semibold';
          }
        } else {
          try {
            await track.applyConstraints({ advanced: [{ torch: false }] });
          } catch (_) {}
          liveTorchOn = false;
          liveTorchBtn.textContent = '補光燈';
          liveTorchBtn.className = 'touch-btn px-2.5 py-1 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-semibold';
        }
      } else {
        liveTorchBtn.classList.add('hidden');
      }

      // 4. 若支援連續對焦，保持穩定連續對焦，避免單次對焦導致部分手機預覽畫面暫時全白
      if (farFocusEnabled && caps.focusMode && caps.focusMode.includes('continuous')) {
        try {
          await liveVideoTrack.applyConstraints({ advanced: [{ focusMode: 'continuous' }] });
        } catch (_) {}
      }

      if (
        caps.focusMode &&
        caps.focusMode.includes('manual') &&
        caps.focusDistance &&
        typeof caps.focusDistance.min === 'number' &&
        typeof caps.focusDistance.max === 'number'
      ) {
        liveFocusSlider.min = caps.focusDistance.min;
        liveFocusSlider.max = caps.focusDistance.max;
        liveFocusSlider.step = caps.focusDistance.step || ((caps.focusDistance.max - caps.focusDistance.min) / 50);
        const settings = track.getSettings ? track.getSettings() : {};
        liveFocusSlider.value = settings.focusDistance ?? ((caps.focusDistance.min + caps.focusDistance.max) / 2);
        liveManualFocusWrap.classList.remove('hidden');
        liveAutoFocusBtn.className = 'px-2.5 py-1 rounded-lg bg-emerald-600 text-white text-[11px] font-bold shrink-0';
      } else {
        liveManualFocusWrap.classList.add('hidden');
      }
    }

    async function refreshCameraDeviceList(activeTrack) {
      if (!navigator.mediaDevices || !navigator.mediaDevices.enumerateDevices) return;
      try {
        const all = await navigator.mediaDevices.enumerateDevices();
        const vids = all.filter((d) => d.kind === 'videoinput');
        const backCams = vids.filter((d) => !/front|user|前置/i.test(d.label || ''));
        const otherCams = vids.filter((d) => !backCams.includes(d));
        liveVideoDevices = backCams.concat(otherCams);

        const activeId = activeTrack && activeTrack.getSettings ? activeTrack.getSettings().deviceId : null;
        if (activeId) {
          const foundIdx = liveVideoDevices.findIndex((d) => d.deviceId === activeId);
          if (foundIdx !== -1) liveDeviceIndex = foundIdx;
        }
        updateSwitchCamLabel();
      } catch (err) {
        console.warn('無法列舉相機裝置:', err);
      }
    }

    async function openCameraByConstraints(videoConstraints) {
      stopLiveCameraStream();
      liveStream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: videoConstraints
      });
      liveVideoTrack = liveStream.getVideoTracks()[0] || null;
      liveCameraVideo.srcObject = liveStream;
      await liveCameraVideo.play();
      return liveVideoTrack;
    }

    async function startLiveCamera(deviceId = null) {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        cameraInput.click();
        return;
      }

      try {
        const cacheKey = 'pdfmerge_best_torch_cam_v2';
        const savedCamId = deviceId || localStorage.getItem(cacheKey);
        const hasTorch = (t) => !!(t && typeof t.getCapabilities === 'function' && t.getCapabilities().torch);
        const getMaxPixels = (t) => {
          if (!t) return 0;
          const caps = typeof t.getCapabilities === 'function' ? t.getCapabilities() : {};
          const set = typeof t.getSettings === 'function' ? t.getSettings() : {};
          const maxW = (caps.width && caps.width.max) || set.width || 0;
          const maxH = (caps.height && caps.height.max) || set.height || 0;
          return maxW * maxH;
        };

        if (savedCamId) {
          try {
            const track = await openCameraByConstraints({
              deviceId: { exact: savedCamId },
              width: { ideal: 4096 },
              height: { ideal: 2160 }
            });
            if (hasTorch(track) || deviceId) {
              liveSwitchCamBtn.classList.toggle('hidden', hasTorch(track));
              liveCameraModal.classList.remove('hidden');
              pushHistoryLayer('camera');
              requestAnimationFrame(syncLiveA4Frame);
              updateLiveCameraCounter();
              await configureTrackFocusAndControls(track);
              return;
            }
          } catch (_) {
            localStorage.removeItem(cacheKey);
          }
        }

        let bestTrack = await openCameraByConstraints({
          facingMode: { ideal: 'environment' },
          width: { ideal: 4096 },
          height: { ideal: 2160 }
        });

        let bestTorchId = hasTorch(bestTrack) && bestTrack.getSettings ? bestTrack.getSettings().deviceId : null;
        let bestTorchPixels = bestTorchId ? getMaxPixels(bestTrack) : -1;

        if (navigator.mediaDevices.enumerateDevices) {
          const all = await navigator.mediaDevices.enumerateDevices();
          const vids = all.filter((d) => d.kind === 'videoinput');
          const rearCams = vids.filter((d) => !/front|user|前置/i.test(d.label || ''));
          const candidates = rearCams.length > 0 ? rearCams : vids;
          const currentId = bestTrack.getSettings ? bestTrack.getSettings().deviceId : null;

          for (const cam of candidates) {
            if (!cam.deviceId || cam.deviceId === currentId) continue;
            try {
              const testTrack = await openCameraByConstraints({
                deviceId: { exact: cam.deviceId },
                width: { ideal: 4096 },
                height: { ideal: 2160 }
              });
              if (hasTorch(testTrack)) {
                const px = getMaxPixels(testTrack);
                if (px > bestTorchPixels) {
                  bestTorchPixels = px;
                  bestTorchId = cam.deviceId;
                }
              }
            } catch (_) {}
          }

          if (bestTorchId) {
            localStorage.setItem(cacheKey, bestTorchId);
            const activeId = liveVideoTrack && liveVideoTrack.getSettings ? liveVideoTrack.getSettings().deviceId : null;
            if (activeId !== bestTorchId) {
              bestTrack = await openCameraByConstraints({
                deviceId: { exact: bestTorchId },
                width: { ideal: 4096 },
                height: { ideal: 2160 }
              });
            } else {
              bestTrack = liveVideoTrack;
            }
            liveSwitchCamBtn.classList.add('hidden');
          } else {
            liveSwitchCamBtn.classList.remove('hidden');
            await refreshCameraDeviceList(bestTrack);
          }
        }

        liveCameraModal.classList.remove('hidden');
        pushHistoryLayer('camera');
        requestAnimationFrame(syncLiveA4Frame);
        updateLiveCameraCounter();
        await configureTrackFocusAndControls(bestTrack);
      } catch (err) {
        console.warn('無法開啟內建即時相機，退回系統相機:', err);
        stopLiveCameraStream();
        liveCameraModal.classList.add('hidden');
        if (historyLayer === 'camera') {
          historyLayer = 'main';
        }
        cameraInput.click();
      }
    }

    async function triggerTapToFocus(clientX, clientY) {
      if (!liveVideoTrack) return;

      const frameRect = liveA4Frame.getBoundingClientRect();
      const relX = Math.max(0, Math.min(frameRect.width, clientX - frameRect.left));
      const relY = Math.max(0, Math.min(frameRect.height, clientY - frameRect.top));

      liveFocusRing.style.left = `${relX}px`;
      liveFocusRing.style.top = `${relY}px`;
      liveFocusRing.classList.remove('hidden', 'animate-focus-ring');
      void liveFocusRing.offsetWidth;
      liveFocusRing.classList.add('animate-focus-ring');

      if (typeof liveVideoTrack.getCapabilities !== 'function') return;
      const caps = liveVideoTrack.getCapabilities();

      const normX = Math.max(0, Math.min(1, relX / Math.max(1, frameRect.width)));
      const normY = Math.max(0, Math.min(1, relY / Math.max(1, frameRect.height)));

      liveFocusHint.textContent = '重新對焦中...';
      liveAutoFocusBtn.className = 'px-2.5 py-1 rounded-lg bg-emerald-600 text-white text-[11px] font-bold shrink-0';

      try {
        if (caps.focusMode && caps.focusMode.includes('continuous')) {
          const c = { focusMode: 'continuous' };
          if (caps.pointsOfInterest) c.pointsOfInterest = [{ x: normX, y: normY }];
          await liveVideoTrack.applyConstraints({ advanced: [c] });
        } else if (caps.focusMode && caps.focusMode.includes('single-shot')) {
          await liveVideoTrack.applyConstraints({ advanced: [{ focusMode: 'single-shot' }] });
        }
      } catch (err) {
        console.warn('點擊對焦不支援:', err);
      }

      setTimeout(() => {
        liveFocusHint.textContent = 'A4 取景框 • 點擊畫面對焦';
      }, 900);
    }

    liveVideoWrap.addEventListener('click', (e) => {
      triggerTapToFocus(e.clientX, e.clientY);
    });

    liveTorchBtn.addEventListener('click', async () => {
      if (!liveVideoTrack) return;
      try {
        liveTorchOn = !liveTorchOn;
        await liveVideoTrack.applyConstraints({ advanced: [{ torch: liveTorchOn }] });
        liveTorchBtn.textContent = liveTorchOn ? '補光燈：開' : '補光燈';
        liveTorchBtn.className = liveTorchOn
          ? 'touch-btn px-2.5 py-1 rounded-xl bg-amber-500 text-slate-950 text-xs font-bold'
          : 'touch-btn px-2.5 py-1 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-semibold';
      } catch (err) {
        console.warn('補光燈切換失敗:', err);
      }
    });

    liveFocusSlider.addEventListener('input', async () => {
      if (!liveVideoTrack) return;
      const dist = parseFloat(liveFocusSlider.value);
      try {
        await liveVideoTrack.applyConstraints({
          advanced: [{ focusMode: 'manual', focusDistance: dist }]
        });
        liveFocusLocked = true;
        liveAutoFocusBtn.className = 'px-2.5 py-1 rounded-lg bg-white/15 text-white/80 text-[11px] font-semibold shrink-0';
      } catch (err) {
        console.warn('手動對焦失敗:', err);
      }
    });

    liveAutoFocusBtn.addEventListener('click', async () => {
      if (!liveVideoTrack) return;
      liveFocusLocked = false;
      try {
        await liveVideoTrack.applyConstraints({ advanced: [{ focusMode: 'continuous' }] });
        liveAutoFocusBtn.className = 'px-2.5 py-1 rounded-lg bg-emerald-600 text-white text-[11px] font-bold shrink-0';
      } catch (_) {}
    });

    function openLiveCameraModal() {
      liveSessionShots = 0;
      liveFocusLocked = false;
      liveThumbWrap.classList.add('hidden');
      startLiveCamera(null);
    }

    function closeLiveCameraModal() {
      closeModalByLayer('camera', false);
    }

    function computeFrameSharpnessScore(ctx, w, h) {
      // 重點評估中上方（遠端易模糊區）與中央文字清晰度（防手震擇優指標）
      const sampleW = 200;
      const sampleH = Math.max(140, Math.round(sampleW * (h / Math.max(1, w))));
      const tmp = document.createElement('canvas');
      tmp.width = sampleW;
      tmp.height = sampleH;
      const tctx = tmp.getContext('2d', { willReadFrequently: true });
      const sx = Math.round(w * 0.15);
      const sy = Math.round(h * 0.12);
      const sw = Math.max(40, Math.round(w * 0.7));
      const sh = Math.max(40, Math.round(h * 0.72));
      tctx.drawImage(ctx.canvas, sx, sy, sw, sh, 0, 0, sampleW, sampleH);

      const data = tctx.getImageData(0, 0, sampleW, sampleH).data;
      let edgeEnergy = 0;
      const stride = sampleW * 4;
      const halfH = sampleH >> 1;
      for (let y = 1; y < sampleH - 1; y += 2) {
        let p = (y * sampleW + 1) * 4;
        // 上半部（斜拍遠處）給予 2 倍清晰度權重
        const rowWeight = y < halfH ? 2 : 1;
        for (let x = 1; x < sampleW - 1; x += 2) {
          const c = (data[p] * 77 + data[p + 1] * 150 + data[p + 2] * 29) >> 8;
          const r = (data[p + 4] * 77 + data[p + 5] * 150 + data[p + 6] * 29) >> 8;
          const d = (data[p + stride] * 77 + data[p + stride + 1] * 150 + data[p + stride + 2] * 29) >> 8;
          const gx = c - r;
          const gy = c - d;
          edgeEnergy += (gx * gx + gy * gy) * rowWeight;
          p += 8;
        }
      }
      tmp.width = 0;
      tmp.height = 0;
      return edgeEnergy;
    }

    function cropImageToA4Ratio(img) {
      const srcW = img.naturalWidth || img.videoWidth;
      const srcH = img.naturalHeight || img.videoHeight;
      const targetRatio = getTargetA4Ratio();
      const srcRatio = srcW / srcH;

      let sx = 0, sy = 0, sw = srcW, sh = srcH;
      if (srcRatio > targetRatio) {
        sw = Math.round(srcH * targetRatio);
        sx = Math.round((srcW - sw) / 2);
      } else {
        sh = Math.round(srcW / targetRatio);
        sy = Math.round((srcH - sh) / 2);
      }

      const canvas = document.createElement('canvas');
      canvas.width = sw;
      canvas.height = sh;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, sx, sy, sw, sh, 0, 0, sw, sh);
      const dataUrl = canvas.toDataURL('image/jpeg', 0.96);
      canvas.width = 0;
      canvas.height = 0;
      return dataUrl;
    }

    async function captureStabilizedVideoFrame() {
      const srcW = liveCameraVideo.videoWidth;
      const srcH = liveCameraVideo.videoHeight;
      const targetRatio = getTargetA4Ratio();
      const srcRatio = srcW / srcH;

      let sx = 0, sy = 0, sw = srcW, sh = srcH;
      if (srcRatio > targetRatio) {
        sw = Math.round(srcH * targetRatio);
        sx = Math.round((srcW - sw) / 2);
      } else {
        sh = Math.round(srcW / targetRatio);
        sy = Math.round((srcH - sh) / 2);
      }

      // 高速雙幀防手震（間隔 25ms），兼顧快門速度與清晰度擇優
      let bestCanvas = null;
      let bestScore = -1;
      const burstCount = 2;

      for (let i = 0; i < burstCount; i++) {
        if (i > 0) {
          await new Promise((r) => setTimeout(r, 25));
        }
        const c = document.createElement('canvas');
        c.width = sw;
        c.height = sh;
        const ctx = c.getContext('2d');
        ctx.drawImage(liveCameraVideo, sx, sy, sw, sh, 0, 0, sw, sh);
        const score = computeFrameSharpnessScore(ctx, sw, sh);
        if (score > bestScore) {
          if (bestCanvas) {
            bestCanvas.width = 0;
            bestCanvas.height = 0;
          }
          bestScore = score;
          bestCanvas = c;
        } else {
          c.width = 0;
          c.height = 0;
        }
      }

      const dataUrl = bestCanvas.toDataURL('image/jpeg', 0.96);
      bestCanvas.width = 0;
      bestCanvas.height = 0;
      return dataUrl;
    }

    function measureTopRegionSharpness() {
      if (!liveCameraVideo || !liveCameraVideo.videoWidth || !liveCameraVideo.videoHeight) return 0;
      const vw = liveCameraVideo.videoWidth;
      const vh = liveCameraVideo.videoHeight;
      const sw = 140;
      const sh = 56;
      const tmp = document.createElement('canvas');
      tmp.width = sw;
      tmp.height = sh;
      const tctx = tmp.getContext('2d', { willReadFrequently: true });
      // 取更上方遠端文字區（約 y: 8% ~ 32%），對應傾斜文件的遠端
      tctx.drawImage(
        liveCameraVideo,
        Math.round(vw * 0.18),
        Math.round(vh * 0.08),
        Math.round(vw * 0.64),
        Math.round(vh * 0.24),
        0, 0, sw, sh
      );
      const data = tctx.getImageData(0, 0, sw, sh).data;
      let energy = 0;
      const stride = sw * 4;
      for (let y = 1; y < sh - 1; y += 2) {
        let p = (y * sw + 1) * 4;
        for (let x = 1; x < sw - 1; x += 2) {
          const c = (data[p] * 77 + data[p + 1] * 150 + data[p + 2] * 29) >> 8;
          const r = (data[p + 4] * 77 + data[p + 5] * 150 + data[p + 6] * 29) >> 8;
          const d = (data[p + stride] * 77 + data[p + stride + 1] * 150 + data[p + stride + 2] * 29) >> 8;
          const gx = c - r;
          const gy = c - d;
          energy += gx * gx + gy * gy;
          p += 8;
        }
      }
      tmp.width = 0;
      tmp.height = 0;
      return energy;
    }

    async function triggerPreCaptureAutofocus() {
      // 遠焦關閉時跳過；已對焦鎖定且畫面清晰時零延遲直拍，未鎖定時高速對焦
      if (!farFocusEnabled) return;
      if (!liveVideoTrack || typeof liveVideoTrack.getCapabilities !== 'function') return;
      const caps = liveVideoTrack.getCapabilities();
      const supportsSingle = caps.focusMode && caps.focusMode.includes('single-shot');
      const supportsCont = caps.focusMode && caps.focusMode.includes('continuous');
      if (!supportsSingle && !supportsCont) return;

      try {
        const startScore = measureTopRegionSharpness();
        // 已對焦鎖定且遠端清晰度充足時，免等待直接連拍
        if (liveFocusLocked && startScore > 120) {
          return;
        }

        // 不阻塞等待 applyConstraints，立即進入高速輪詢
        const focusConstraint = { focusMode: supportsSingle ? 'single-shot' : 'continuous' };
        if (caps.pointsOfInterest) {
          focusConstraint.pointsOfInterest = [{ x: 0.5, y: 0.20 }];
        }
        liveVideoTrack.applyConstraints({ advanced: [focusConstraint] }).catch(() => {
          if (supportsSingle) {
            liveVideoTrack.applyConstraints({ advanced: [{ focusMode: 'single-shot' }] }).catch(() => {});
          }
        });

        // 高速輪詢：每 18ms 檢測一次（最多 3 次 = 54ms），一旦清晰穩定立即快門
        let prevScore = startScore;
        let peakScore = startScore;
        const maxChecks = liveFocusLocked ? 1 : 3;

        for (let i = 0; i < maxChecks; i++) {
          await new Promise((r) => setTimeout(r, 18));
          const curScore = measureTopRegionSharpness();
          if (curScore > peakScore) peakScore = curScore;

          const improved = curScore >= startScore * 1.03 || curScore >= peakScore * 0.94;
          const stable = Math.abs(curScore - prevScore) <= Math.max(peakScore * 0.08, 1);
          if (improved && stable) break;

          prevScore = curScore;
        }

        liveFocusLocked = true;
        if (liveAutoFocusBtn) {
          liveAutoFocusBtn.className = 'px-2.5 py-1 rounded-lg bg-amber-500 text-slate-950 text-[11px] font-bold shrink-0';
        }
      } catch (_) {}
    }

    async function captureHighResFrame() {
      // 快門前先確認自動對焦鎖定
      await triggerPreCaptureAutofocus();

      // 補光燈開啟時直接從高畫質即時串流執行 3 幀防手震擇優擷取，避免 takePhoto() 觸發閃光燈閃爍或中斷補光燈
      if (liveTorchOn) {
        return await captureStabilizedVideoFrame();
      }

      if (liveVideoTrack && typeof ImageCapture !== 'undefined') {
        try {
          const imageCapture = new ImageCapture(liveVideoTrack);
          const photoBlob = await imageCapture.takePhoto({ fillLightMode: 'off' });
          if (photoBlob && photoBlob.size > 0) {
            const rawUrl = await readFileAsDataURL(photoBlob);
            const imgEl = await loadImageElement(rawUrl);
            return cropImageToA4Ratio(imgEl);
          }
        } catch (err) {
          console.warn('ImageCapture.takePhoto 失敗，改用防手震畫面擷取:', err);
        }
      }

      return await captureStabilizedVideoFrame();
    }

    async function captureLivePhoto() {
      if (liveIsCapturing || liveSessionShots >= MAX_CONTINUOUS_SHOTS) return;
      if (!liveCameraVideo) return;
      if (!liveCameraVideo.videoWidth || !liveCameraVideo.videoHeight) {
        try { await liveCameraVideo.play(); } catch (_) {}
        if (!liveCameraVideo.videoWidth || !liveCameraVideo.videoHeight) {
          liveFocusHint.textContent = '相機畫面載入中，請再按一次快門';
          return;
        }
      }

      liveIsCapturing = true;
      liveShutterBtn.classList.add('opacity-60');
      if (farFocusEnabled) {
        liveFocusHint.textContent = '自動對焦遠處文字中...';
        const frameRect = liveA4Frame.getBoundingClientRect();
        liveFocusRing.style.left = `${Math.round(frameRect.width * 0.5)}px`;
        liveFocusRing.style.top = `${Math.round(frameRect.height * 0.20)}px`;
        liveFocusRing.classList.remove('hidden', 'animate-focus-ring');
        void liveFocusRing.offsetWidth;
        liveFocusRing.classList.add('animate-focus-ring');
      }

      try {
        let originalDataUrl = null;
        try {
          originalDataUrl = await captureHighResFrame();
        } catch (capErr) {
          console.warn('captureHighResFrame 失敗，改用直接擷取:', capErr);
          originalDataUrl = await captureStabilizedVideoFrame();
        }

        if (!originalDataUrl || typeof originalDataUrl !== 'string') {
          throw new Error('無法取得相機畫面');
        }

        // 在完成幀擷取後觸發短暫快門白閃，並確保動畫結束後立即隱藏
        if (liveShutterFlash) {
          liveShutterFlash.style.opacity = '';
          liveShutterFlash.classList.remove('hidden', 'animate-shutter-flash');
          void liveShutterFlash.offsetWidth;
          liveShutterFlash.classList.add('animate-shutter-flash');
          setTimeout(() => {
            liveShutterFlash.classList.add('hidden');
            liveShutterFlash.classList.remove('animate-shutter-flash');
            liveShutterFlash.style.opacity = '0';
          }, 230);
        }

        const wasEmpty = images.length === 0;
        const imgEl = await loadImageElement(originalDataUrl);

        let cropRect = null;
        let cropQuad = null;
        let isCropped = false;
        let finalDataUrl = originalDataUrl;
        let finalW = imgEl.naturalWidth || liveCameraVideo.videoWidth;
        let finalH = imgEl.naturalHeight || liveCameraVideo.videoHeight;

        try {
          if (autoCropEnabled) {
            if (perspectiveCorrectEnabled && typeof detectDocumentQuad === 'function') {
              const q = detectDocumentQuad(imgEl);
              if (q && typeof isRectQuad === 'function' && !isRectQuad(q)) {
                cropQuad = q;
                cropRect = quadToBoundingRect(q);
                isCropped = true;
              }
            }
            if (!isCropped && typeof detectDocumentRect === 'function') {
              const detected = detectDocumentRect(imgEl);
              if (detected) {
                cropRect = detected;
                isCropped = true;
              }
            }
          }

          if (typeof processImageWithRectAndFilter === 'function') {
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
            if (processed && processed.dataUrl) {
              finalDataUrl = processed.dataUrl;
              finalW = processed.width;
              finalH = processed.height;
            }
          }
        } catch (procErr) {
          console.warn('影像後製失敗，保留原始拍攝畫面:', procErr);
          cropRect = null;
          cropQuad = null;
          isCropped = false;
          finalDataUrl = originalDataUrl;
        }

        images.push({
          id: 'img_' + Date.now() + '_' + Math.random().toString(36).substring(2, 8),
          name: `掃描_${images.length + 1}.jpg`,
          originalDataUrl,
          dataUrl: finalDataUrl,
          rotation: 0,
          width: finalW,
          height: finalH,
          cropRect,
          cropQuad,
          isCropped,
          scanFilter: globalScanFilter,
          scanFilterCustom: false,
          brightnessOffset: 0
        });

        liveSessionShots++;
        liveLastThumb.src = finalDataUrl;
        updateLiveCameraCounter();
        try {
          if (liveShutterFlash) {
            setTimeout(() => {
              liveShutterFlash.classList.add('hidden');
              liveShutterFlash.classList.remove('animate-shutter-flash');
            }, 180);
          }
          if (liveCameraVideo && liveCameraVideo.paused) {
            liveCameraVideo.play().catch(() => {});
          }
        } catch (_) {}
        invalidatePdfCache();
        renderGrid();

        if (wasEmpty && images.length > 0 && typeof detectFirstLineLanguage === 'function') {
          detectFirstLineLanguage(images[0].dataUrl);
        }

        if (liveSessionShots >= MAX_CONTINUOUS_SHOTS) {
          closeLiveCameraModal();
        }
      } catch (err) {
        console.error('拍照失敗:', err);
        const msg = (err && err.message) ? err.message : String(err);
        liveFocusHint.textContent = `拍照失敗：${msg}`;
        if (typeof showStatus === 'function') {
          showStatus(`拍照失敗：${msg}`, 'error');
        }
      } finally {
        liveIsCapturing = false;
        liveShutterBtn.classList.remove('opacity-60');
        if (!liveFocusHint.textContent.startsWith('拍照失敗')) {
          liveFocusHint.textContent = 'A4 取景框 • 點擊畫面對焦';
        }
      }
    }

    liveShutterBtn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      captureLivePhoto();
    });
    liveCameraDoneBtn.addEventListener('click', closeLiveCameraModal);
    liveCancelCamBtn.addEventListener('click', closeLiveCameraModal);
    liveSwitchCamBtn.addEventListener('click', () => {
      if (liveVideoDevices.length > 1) {
        liveDeviceIndex = (liveDeviceIndex + 1) % liveVideoDevices.length;
        startLiveCamera(liveVideoDevices[liveDeviceIndex].deviceId);
      } else {
        startLiveCamera(null);
      }
    });
