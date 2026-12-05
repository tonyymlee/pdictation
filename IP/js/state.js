    const { jsPDF } = window.jspdf;

    // 依今天日期自動判斷學年字首（2026-08-02 起每年 8 月 2 日升班）
    function getAcademicGradePrefix() {
      const now = new Date();
      const todayNum = now.getFullYear() * 10000 + (now.getMonth() + 1) * 100 + now.getDate();
      const schedule = [
        { start: 20260802, end: 20270801, grade: 'P4' },
        { start: 20270802, end: 20280801, grade: 'P5' },
        { start: 20280802, end: 20290801, grade: 'P6' },
        { start: 20290802, end: 20300801, grade: 'S1' },
        { start: 20300802, end: 20310801, grade: 'S2' },
        { start: 20310802, end: 20320801, grade: 'S3' },
        { start: 20320802, end: 20330801, grade: 'S4' },
        { start: 20330802, end: 20340801, grade: 'S5' },
        { start: 20340802, end: 20350801, grade: 'S6' },
        { start: 20350802, end: 20360801, grade: 'U1' },
        { start: 20360802, end: 20370801, grade: 'U2' },
        { start: 20370802, end: 20380801, grade: 'U3' },
        { start: 20380802, end: 20390801, grade: 'U4' }
      ];
      const match = schedule.find((s) => todayNum >= s.start && todayNum <= s.end);
      return match ? match.grade : 'P4';
    }

    const gradePrefix = getAcademicGradePrefix();
    const defaultFilePrefix = `${gradePrefix}科_`;

    // 應用程式狀態
    let images = [];
    let autoCropEnabled = true;
    let perspectiveCorrectEnabled = false; // 透視拉正（斜拍轉正面，預設關）
    let farFocusEnabled = true;           // 連拍自動遠焦（預設開）
    let globalScanFilter = 'color_bw';      // 預設彩黑 ('color_bw' | 'color' | 'none' | 'bw')
    let globalBrightness = 12;            // -60 ~ +60（預設 +12%）
    let textBrightMode = 'text12';        // 'text12'=文(-12%) | 'full'=全(0%) | 'text28'=深(-28%)
    function getTextBrightnessOffset() {
      if (textBrightMode === 'text12') return -12;
      if (textBrightMode === 'text28') return -28;
      return 0;
    }
    let globalSharpness = 43;             // 0 ~ 100（預設 43%）
    let selectedOrientation = 'portrait'; // 'portrait' | 'landscape'
    let selectedMargin = 0;               // 預設無邊距 (0 | 10 | 20)
    let selectedImageFit = 'cover';       // 預設填滿 ('cover' | 'contain')
    let selectedQuality = 0.83;           // 0.83 | 0.65 | 0.45 | 0.98
    let showPageNumbers = true;           // 固定顯示於右下角 Page 1/3
    let hiddenToolsUnlocked = false;      // 連續按左上角 logo 3 次解鎖顯示「水」與「註解」
    let watermarkEnabled = false;         // 「水」預設關閉
    let watermarkText = '不可傳閱';       // 「水」預設水印字樣
    let noteEnabled = false;              // 「註解」預設關閉
    let noteText = '李栢希';              // 「註解」預設字樣
    let directPdfMergeMode = false;       // 「合併」直接合併 PDF 模式（預設關閉）
    let directPdfFiles = [];              // 直接合併 PDF 模式的檔案清單 [{ id, name, size, pageCount, arrayBuffer, thumbDataUrl }]
    let isConverting = false;
    let lastGeneratedBlob = null;
    let lastGeneratedFilename = `${defaultFilePrefix}.pdf`;
    let sortableInstance = null;
    let filenameManuallyEdited = false;

    const MAX_CONTINUOUS_SHOTS = 80;

    const filterLabelMap = {
      none: '原圖',
      enhance: '增亮',
      color: '彩圖',
      color_bw: '彩黑',
      bw: '黑白'
    };

    const marginOptions = [
      { value: 0, label: '無邊距' },
      { value: 10, label: '窄邊距' },
      { value: 20, label: '標準' }
    ];

    const qualityOptions = [
      { value: 0.83, label: '高畫質' },
      { value: 0.65, label: '中畫質' },
      { value: 0.45, label: '低畫質' },
      { value: 0.98, label: '原畫質' }
    ];

    const canNativeShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function';
    const isMobileDevice = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent) ||
      (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

    // DOM 元素
    const themeToggleBtn = document.getElementById('themeToggleBtn');
    const themeToggleText = document.getElementById('themeToggleText');
    const themeColorMeta = document.getElementById('themeColorMeta');

    const dropZone = document.getElementById('dropZone');
    const fileInput = document.getElementById('fileInput');
    const cameraInput = document.getElementById('cameraInput');
    const browseBtn = document.getElementById('browseBtn');
    const cameraBtn = document.getElementById('cameraBtn');
    const addMoreBtn = document.getElementById('addMoreBtn');
    const clearAllBtn = document.getElementById('clearAllBtn');

    const pageNumberToggle = document.getElementById('pageNumberToggle');
    const pageNumTrack = document.getElementById('pageNumTrack');
    const pageNumKnob = document.getElementById('pageNumKnob');
    const pageNumLabel = document.getElementById('pageNumLabel');

    const autoCropToggle = document.getElementById('autoCropToggle');
    const perspectiveToggle = document.getElementById('perspectiveToggle');
    const autoCropTrack = document.getElementById('autoCropTrack');
    const autoCropKnob = document.getElementById('autoCropKnob');
    const autoCropLabel = document.getElementById('autoCropLabel');
    const farFocusToggle = document.getElementById('farFocusToggle');

    const cycleFilterBtn = document.getElementById('cycleFilterBtn');
    const cycleOrientationBtn = document.getElementById('cycleOrientationBtn');
    const cycleOrientationIcon = document.getElementById('cycleOrientationIcon');
    const cycleOrientationText = document.getElementById('cycleOrientationText');
    const cycleMarginBtn = document.getElementById('cycleMarginBtn');
    const cycleFitBtn = document.getElementById('cycleFitBtn');
    const cycleQualityBtn = document.getElementById('cycleQualityBtn');

    const brightnessSlider = document.getElementById('brightnessSlider');
    const brightnessVal = document.getElementById('brightnessVal');
    const sharpnessSlider = document.getElementById('sharpnessSlider');
    const sharpnessVal = document.getElementById('sharpnessVal');
    const resetAdjustBtn = document.getElementById('resetAdjustBtn');

    const pdfFilenameInput = document.getElementById('pdfFilename');

    pdfFilenameInput.value = `${defaultFilePrefix}科工1_Fill`;
    pdfFilenameInput.placeholder = `${defaultFilePrefix}科工1_Fill`;

    const convertBtn = document.getElementById('convertBtn');
    const convertBtnText = document.getElementById('convertBtnText');
    const headerExportJpgBtn = document.getElementById('headerExportJpgBtn');
    const headerJpgCountBadge = document.getElementById('headerJpgCountBadge');
    const headerConvertBtn = document.getElementById('headerConvertBtn');
    const headerCountBadge = document.getElementById('headerCountBadge');
    const mobileConvertBtn = document.getElementById('mobileConvertBtn');
    const mobileConvertText = document.getElementById('mobileConvertText');
    const mobileCountBadge = document.getElementById('mobileCountBadge');
    const mobileExportJpgBtn = document.getElementById('mobileExportJpgBtn');
    const mobileExportJpgText = document.getElementById('mobileExportJpgText');
    const mobileJpgCountBadge = document.getElementById('mobileJpgCountBadge');
    const mobileShareBtn = document.getElementById('mobileShareBtn');
    const desktopShareBtn = document.getElementById('desktopShareBtn');
    // settingsSection / scrollSettingsBtn 已移除

    const workspaceHeader = document.getElementById('workspaceHeader');
    const imageGrid = document.getElementById('imageGrid');
    const imageCount = document.getElementById('imageCount');
    const emptyStateHint = document.getElementById('emptyStateHint');
    const pageSizeSelect = document.getElementById('pageSize');
    const statusMessage = document.getElementById('statusMessage');

    // 連續拍照相機視窗 DOM
    const liveCameraModal = document.getElementById('liveCameraModal');
    const liveVideoWrap = document.getElementById('liveVideoWrap');
    const liveA4Frame = document.getElementById('liveA4Frame');
    const liveCameraVideo = document.getElementById('liveCameraVideo');
    const liveShotCounter = document.getElementById('liveShotCounter');
    const liveTorchBtn = document.getElementById('liveTorchBtn');
    const liveSwitchCamBtn = document.getElementById('liveSwitchCamBtn');
    const liveCancelCamBtn = document.getElementById('liveCancelCamBtn');
    const liveShutterBtn = document.getElementById('liveShutterBtn');
    const liveShutterFlash = document.getElementById('liveShutterFlash');
    const liveFocusRing = document.getElementById('liveFocusRing');
    const liveFocusHint = document.getElementById('liveFocusHint');
    const liveManualFocusWrap = document.getElementById('liveManualFocusWrap');
    const liveAutoFocusBtn = document.getElementById('liveAutoFocusBtn');
    const liveFocusSlider = document.getElementById('liveFocusSlider');
    const liveThumbWrap = document.getElementById('liveThumbWrap');
    const liveLastThumb = document.getElementById('liveLastThumb');
    const liveThumbBadge = document.getElementById('liveThumbBadge');
    const liveCameraDoneBtn = document.getElementById('liveCameraDoneBtn');

    // 分享視窗 DOM
    const shareModal = document.getElementById('shareModal');
    const closeShareModalBtn = document.getElementById('closeShareModalBtn');
    const shareWhatsAppBtn = document.getElementById('shareWhatsAppBtn');
    const shareDriveBtn = document.getElementById('shareDriveBtn');
    const shareNativeBtn = document.getElementById('shareNativeBtn');
    const shareDownloadBtn = document.getElementById('shareDownloadBtn');

    // 裁切視窗 DOM
    const cropModal = document.getElementById('cropModal');
    const closeCropModalBtn = document.getElementById('closeCropModalBtn');
    const cropCanvas = document.getElementById('cropCanvas');
    const cropCanvasWrap = document.getElementById('cropCanvasWrap');
    const cropFilterCycleBtn = document.getElementById('cropFilterCycleBtn');
    const cropFrameCycleBtn = document.getElementById('cropFrameCycleBtn');
    const cropApplyBtn = document.getElementById('cropApplyBtn');

    // 畫筆／橡皮擦 DOM
    const drawModal = document.getElementById('drawModal');
    const closeDrawModalBtn = document.getElementById('closeDrawModalBtn');
    const drawBgCanvas = document.getElementById('drawBgCanvas');
    const drawCanvas = document.getElementById('drawCanvas');
    const drawCanvasWrap = document.getElementById('drawCanvasWrap');
    const drawBrushSize = document.getElementById('drawBrushSize');
    const drawBrushSizeVal = document.getElementById('drawBrushSizeVal');
    const drawUndoBtn = document.getElementById('drawUndoBtn');
    const drawClearBtn = document.getElementById('drawClearBtn');
    const drawCancelBtn = document.getElementById('drawCancelBtn');
    const drawApplyBtn = document.getElementById('drawApplyBtn');
    const drawColorRow = document.getElementById('drawColorRow');

    // 離開確認視窗 DOM
    const exitConfirmModal = document.getElementById('exitConfirmModal');
    const exitConfirmYesBtn = document.getElementById('exitConfirmYesBtn');
    const exitConfirmNoBtn = document.getElementById('exitConfirmNoBtn');

    // 自訂相簿瀏覽 DOM
    const galleryModal = document.getElementById('galleryModal');
    const galleryBackBtn = document.getElementById('galleryBackBtn');
    const galleryAddMoreBtn = document.getElementById('galleryAddMoreBtn');
    const galleryGrid = document.getElementById('galleryGrid');
    const galleryEmpty = document.getElementById('galleryEmpty');
    const galleryEmptyPickBtn = document.getElementById('galleryEmptyPickBtn');
    const galleryFooter = document.getElementById('galleryFooter');
    const gallerySelectedCount = document.getElementById('gallerySelectedCount');
    const galleryConfirmBtn = document.getElementById('galleryConfirmBtn');
    const galleryFileInput = document.getElementById('galleryFileInput');


    // =========================================================================
    // 深淺色模式切換（預設深色）
    // =========================================================================
    function syncThemeUI() {
      const isDark = document.documentElement.classList.contains('dark');
      themeToggleText.textContent = isDark ? '淺色模式' : '深色模式';
      themeToggleBtn.title = isDark ? '切換為淺色模式' : '切換為深色模式';
      themeColorMeta.setAttribute('content', isDark ? '#0f172a' : '#6e0b80');
    }

    themeToggleBtn.addEventListener('click', () => {
      const isNowDark = document.documentElement.classList.toggle('dark');
      localStorage.setItem('pdfmerge_theme', isNowDark ? 'dark' : 'light');
      syncThemeUI();
    });

    syncThemeUI();

    // =========================================================================
    // 手機返回鍵統一管理（簡化版，穩定可重現）
    // 規則：
    //  - 任一功能畫面開啟時按返回 → 關閉該畫面，回到主畫面
    //  - 主畫面按返回 → 每次都顯示 Yes/No 離開確認
    //  - 按 Yes → 真正離開頁面（不能只靠 history.back，因陷阱層都是同一 URL）
    // =========================================================================
    let historyLayer = 'main'; // 'main' | 'camera' | 'crop' | 'share' | 'gallery'
    let exitConfirmOpen = false;
    let allowPageUnload = false;
    let ignoreNextPop = false;

    // 相簿暫存（僅在 gallery modal 內選擇，確認後才加入主列表）
    let galleryItems = []; // { id, name, dataUrl, file? }
    let gallerySelectedIds = []; // 選取順序

    // 推一層攔截，讓下一次系統返回觸發 popstate
    function armBackTrap() {
      if (allowPageUnload) return;
      try {
        history.pushState({ pdfmerge: Date.now() }, '', location.href);
      } catch (_) {}
      historyLayer = 'main';
    }

    // 開啟功能畫面時推一層（返回時關閉該畫面）
    function pushHistoryLayer(layer) {
      if (allowPageUnload) return;
      try {
        history.pushState({ pdfmergeLayer: layer }, '', location.href);
      } catch (_) {}
      historyLayer = layer;
    }

    function hideExitConfirm() {
      exitConfirmOpen = false;
      exitConfirmModal.classList.add('hidden');
    }

    function showExitConfirm() {
      exitConfirmOpen = true;
      exitConfirmModal.classList.remove('hidden');
    }

    function isAnyModalOpen() {
      return !liveCameraModal.classList.contains('hidden') ||
        !cropModal.classList.contains('hidden') ||
        (drawModal && !drawModal.classList.contains('hidden')) ||
        (shareModal && !shareModal.classList.contains('hidden')) ||
        !galleryModal.classList.contains('hidden') ||
        exitConfirmOpen;
    }

    // 僅隱藏 UI（給 popstate / 關閉用）
    function hideLiveCameraUIOnly() {
      stopLiveCameraStream();
      liveCameraModal.classList.add('hidden');
      if (typeof liveSessionShots !== 'undefined' && liveSessionShots > 0) {
        showStatus(`已完成連續拍攝 ${liveSessionShots} 張照片。`, 'success');
      }
    }

    function hideCropUIOnly() {
      cropModal.classList.add('hidden');
      activeCropId = null;
      activeCropImg = null;
      dragMode = null;
    }

    function hideDrawUIOnly() {
      try { commitAllTextBoxesToCanvas(); } catch (_) {}
      clearDrawTextOverlays();
      if (drawModal) drawModal.classList.add('hidden');
      drawActiveId = null;
      drawPainting = false;
    }

    function hideShareUIOnly() {
      if (shareModal) shareModal.classList.add('hidden');
    }

    function hideGalleryUIOnly() {
      galleryModal.classList.add('hidden');
    }

    // UI 按鈕關閉功能畫面：history.back 觸發 popstate 統一處理
    function closeModalByLayer(layer, fromPopstate) {
      if (layer === 'camera') hideLiveCameraUIOnly();
      else if (layer === 'crop') hideCropUIOnly();
      else if (layer === 'draw') hideDrawUIOnly();
      else if (layer === 'share') hideShareUIOnly();
      else if (layer === 'gallery') hideGalleryUIOnly();

      historyLayer = 'main';

      if (!fromPopstate) {
        ignoreNextPop = true;
        try { history.back(); } catch (_) {}
        setTimeout(() => {
          ignoreNextPop = false;
          armBackTrap();
        }, 30);
      } else {
        armBackTrap();
      }
    }

    window.addEventListener('popstate', () => {
      if (allowPageUnload) return;
      if (ignoreNextPop) return;

      // 1) 功能畫面 → 關閉並回到主畫面
      if (!liveCameraModal.classList.contains('hidden')) {
        hideLiveCameraUIOnly();
        armBackTrap();
        return;
      }
      if (!cropModal.classList.contains('hidden')) {
        hideCropUIOnly();
        armBackTrap();
        return;
      }
      if (drawModal && !drawModal.classList.contains('hidden')) {
        hideDrawUIOnly();
        armBackTrap();
        return;
      }
      if ((shareModal && !shareModal.classList.contains('hidden'))) {
        hideShareUIOnly();
        armBackTrap();
        return;
      }
      if (!galleryModal.classList.contains('hidden')) {
        hideGalleryUIOnly();
        armBackTrap();
        return;
      }

      // 2) 離開確認已開著再按返回 → 當作 No（取消離開）
      if (exitConfirmOpen) {
        hideExitConfirm();
        armBackTrap();
        return;
      }

      // 3) 主畫面返回 → 每次都彈出確認，並立刻再推一層攔截（留在本頁）
      showExitConfirm();
      armBackTrap();
    });

    // 初始化：推一層攔截，之後每次主畫面返回都能觸發
    armBackTrap();

    exitConfirmNoBtn.addEventListener('click', () => {
      hideExitConfirm();
      armBackTrap();
    });

    exitConfirmYesBtn.addEventListener('click', () => {
      // 真正離開：不能只靠 history.back（陷阱層都是同一個 URL，退不出去）
      allowPageUnload = true;
      hideExitConfirm();

      let left = false;
      try {
        const ref = document.referrer;
        if (ref && ref !== location.href && !String(ref).startsWith('about:')) {
          location.replace(ref);
          left = true;
        }
      } catch (_) {}

      if (!left) {
        try { window.close(); } catch (_) {}
      }

      // 仍在本頁：開空白頁等同離開本工具
      setTimeout(() => {
        if (!allowPageUnload) return;
        try {
          location.replace('about:blank');
        } catch (_) {
          try { location.href = 'about:blank'; } catch (__) {}
        }
      }, 100);
    });

