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

    // 可透過「件」連按 3 次匯入 CSV 覆寫的預設設定（會同步儲存至 localStorage，並可匯出已寫死預設值的更新檔案上傳伺服器）
    const CUSTOM_CONFIG_STORAGE_KEY = 'pdfmerge_custom_config_v1';
    let savedCustomConfig = null;
    try {
      const rawCfg = localStorage.getItem(CUSTOM_CONFIG_STORAGE_KEY);
      if (rawCfg) savedCustomConfig = JSON.parse(rawCfg);
    } catch (_) {}

    const DEFAULT_APP_CONFIG = Object.assign({
      subjects: [
        { code: 'C', label: '中' },
        { code: 'E', label: '英' },
        { code: 'M', label: '數' },
        { code: '人', label: '人' },
        { code: '科', label: '科' }
      ],
      defaultSubject: 'C',
      defaultItem: '中默',
      defaultNum: '1',
      defaultEndTag: 'Fill',
      autoCropEnabled: true,
      perspectiveCorrectEnabled: false,
      farFocusEnabled: true,
      globalScanFilter: 'color_bw',
      textBrightMode: 'text28',
      globalBrightness: 1,
      globalSharpness: 43,
      selectedOrientation: 'portrait',
      selectedMargin: 0,
      selectedImageFit: 'cover',
      selectedQuality: 0.83,
      defaultPaperSize: 'a4',
      pageNumberMode: 'all', // 'all' (頁碼: PDF+JPG) | 'pdf_only' (P碼: 只限PDF) | 'none' (無頁: 皆無頁碼)
      showPageNumbers: true,
      watermarkMode: 'none', // 'none' (無) | 'add' (水: 加水印) | 'remove' (去水: 移除匯入 PDF 水印)
      watermarkEnabled: false,
      watermarkText: '不可傳閱',
      noteEnabled: false,
      noteText: '李栢希',
      menu_C: ['中默', '寫工', '温工', '實工', '小練筆', '閱工', '補工', '普工', '作', '書', 'exam'],
      menu_E: ['dict', 'gb', 'proof', 'rstb', 'wb', 'cloze', 'reader', 'workbook', 'book', 'exam'],
      menu_M: ['思訓', '小老工', '課工', '作業', 'mwb', '補', 'book', 'exam'],
      menu_人: ['温工', '作業', '書', 'exam'],
      menu_科: ['科工', '作業', '書', 'exam'],
      sub_1_9: ['dict', '中默', '寫工', '温工', '實工', '閱工', '小練筆', '補工', '普工', '科工'],
      sub_1_10: ['思訓', '小老工', '課工'],
      sub_single: {
        'C_作': '上1|上2|下1|下2',
        'E_workbook': '7|8|9|10|11|12',
        'M_作業': '上A|上B|下A|下B',
        'M_mwb': 'A|B',
        'M_補': '上|下',
        '人_作業': '上|下',
        '科_作業': '上|下'
      },
      sub_inline: {},
      sub_stacked: {
        'C_書': '上一|上二|下一|下二 / 1|2|3|4|5|6|7|8|9|10',
        '科_書': '上|下 / 1|2|3|4|5|6|7|8|9|10',
        '人_書': '上|下 / 1|2|3|4|5|6|7|8|9|10',
        'E_book': '7|8|9|10|11|12 / 1|2|3|4|5|6|7|8|9|10',
        'M_book': '上A|上B|下A|下B / 1|2|3|4|5|6|7|8|9|10'
      }
    }, savedCustomConfig || {});

    // 確保新版新增的預設科目項目與 sub_single 選單在已有舊版 localStorage 設定時亦會自動補齊
    (function ensureBuiltInSubMenus() {
      const builtInMenus = {
        menu_C: ['中默', '寫工', '温工', '實工', '小練筆', '閱工', '補工', '普工', '作', '書', 'exam'],
        menu_E: ['dict', 'gb', 'proof', 'rstb', 'wb', 'cloze', 'reader', 'workbook', 'book', 'exam'],
        menu_M: ['思訓', '小老工', '課工', '作業', 'mwb', '補', 'book', 'exam'],
        menu_人: ['温工', '作業', '書', 'exam'],
        menu_科: ['科工', '作業', '書', 'exam']
      };
      if (Array.isArray(DEFAULT_APP_CONFIG.menu_E)) {
        DEFAULT_APP_CONFIG.menu_E = DEFAULT_APP_CONFIG.menu_E.map((it) => (it === 'wbook' ? 'workbook' : it));
      }
      if (DEFAULT_APP_CONFIG.sub_single && DEFAULT_APP_CONFIG.sub_single['E_wbook']) {
        if (!DEFAULT_APP_CONFIG.sub_single['E_workbook']) {
          DEFAULT_APP_CONFIG.sub_single['E_workbook'] = DEFAULT_APP_CONFIG.sub_single['E_wbook'];
        }
        delete DEFAULT_APP_CONFIG.sub_single['E_wbook'];
      }
      for (const [mKey, items] of Object.entries(builtInMenus)) {
        if (!Array.isArray(DEFAULT_APP_CONFIG[mKey])) {
          DEFAULT_APP_CONFIG[mKey] = items.slice();
        } else {
          for (const it of items) {
            if (!DEFAULT_APP_CONFIG[mKey].includes(it)) {
              const examIdx = DEFAULT_APP_CONFIG[mKey].indexOf('exam');
              if (examIdx !== -1) DEFAULT_APP_CONFIG[mKey].splice(examIdx, 0, it);
              else DEFAULT_APP_CONFIG[mKey].push(it);
            }
          }
        }
      }
      const builtInSingle = {
        'C_作': '上1|上2|下1|下2',
        'E_workbook': '7|8|9|10|11|12',
        'M_作業': '上A|上B|下A|下B',
        'M_mwb': 'A|B',
        'M_補': '上|下',
        '人_作業': '上|下',
        '科_作業': '上|下'
      };
      if (!DEFAULT_APP_CONFIG.sub_single || typeof DEFAULT_APP_CONFIG.sub_single !== 'object') {
        DEFAULT_APP_CONFIG.sub_single = {};
      }
      for (const [sKey, sVal] of Object.entries(builtInSingle)) {
        if (!DEFAULT_APP_CONFIG.sub_single[sKey]) {
          DEFAULT_APP_CONFIG.sub_single[sKey] = sVal;
        }
      }
    })();

    const defaultFilePrefix = `${gradePrefix}${/^[A-Za-z]+$/.test(DEFAULT_APP_CONFIG.defaultSubject || '') ? DEFAULT_APP_CONFIG.defaultSubject.toLowerCase() : DEFAULT_APP_CONFIG.defaultSubject}_`;

    // 應用程式狀態
    let images = [];
    let autoCropEnabled = Boolean(DEFAULT_APP_CONFIG.autoCropEnabled);
    let perspectiveCorrectEnabled = Boolean(DEFAULT_APP_CONFIG.perspectiveCorrectEnabled); // 透視拉正（斜拍轉正面，預設關）
    let farFocusEnabled = Boolean(DEFAULT_APP_CONFIG.farFocusEnabled);           // 連拍自動遠焦（預設開）
    let globalScanFilter = DEFAULT_APP_CONFIG.globalScanFilter || 'color_bw';      // 預設彩黑 ('color_bw' | 'color' | 'none' | 'bw')
    function getFilterPresetDefaults(filterMode) {
      if (filterMode === 'color_bw' || filterMode === 'color') {
        return { brightness: 1, textBrightMode: 'text28' }; // 彩黑 / 彩圖：亮度 +1%、深 (-28%)
      }
      if (filterMode === 'bw') {
        return { brightness: 8, textBrightMode: 'text12' }; // 黑白：亮度 +8%、文 (-12%)
      }
      if (filterMode === 'none') {
        return { brightness: 18 }; // 原圖：亮度 +18%
      }
      return null;
    }

    const initialPreset = getFilterPresetDefaults(DEFAULT_APP_CONFIG.globalScanFilter || 'color_bw');
    let globalBrightness = (savedCustomConfig && Number.isFinite(Number(savedCustomConfig.globalBrightness)))
      ? Number(savedCustomConfig.globalBrightness)
      : (initialPreset ? initialPreset.brightness : 1);
    let textBrightMode = (savedCustomConfig && typeof savedCustomConfig.textBrightMode === 'string')
      ? savedCustomConfig.textBrightMode
      : (initialPreset ? initialPreset.textBrightMode : 'text28');        // 'text12'=文(-12%) | 'full'=全(0%) | 'text28'=深(-28%)
    function getTextBrightnessOffset() {
      if (textBrightMode === 'text12') return -12;
      if (textBrightMode === 'text28') return -28;
      return 0;
    }
    let globalSharpness = Number.isFinite(Number(DEFAULT_APP_CONFIG.globalSharpness)) ? Number(DEFAULT_APP_CONFIG.globalSharpness) : 43;             // 0 ~ 100（預設 43%）
    let selectedOrientation = DEFAULT_APP_CONFIG.selectedOrientation || 'portrait'; // 'portrait' | 'landscape'
    let selectedMargin = Number.isFinite(Number(DEFAULT_APP_CONFIG.selectedMargin)) ? Number(DEFAULT_APP_CONFIG.selectedMargin) : 0;               // 預設無邊距 (0 | 10 | 20)
    let selectedImageFit = DEFAULT_APP_CONFIG.selectedImageFit || 'cover';       // 預設填滿 ('cover' | 'contain')
    let selectedQuality = Number.isFinite(Number(DEFAULT_APP_CONFIG.selectedQuality)) ? Number(DEFAULT_APP_CONFIG.selectedQuality) : 0.83;           // 0.83 | 0.65 | 0.45 | 0.98
    let pageNumberMode = DEFAULT_APP_CONFIG.pageNumberMode || 'all'; // 'all' | 'pdf_only' | 'none'
    if (savedCustomConfig && typeof savedCustomConfig.pageNumberMode !== 'string' && typeof savedCustomConfig.showPageNumbers === 'boolean') {
      pageNumberMode = savedCustomConfig.showPageNumbers ? 'all' : 'none';
    }
    let showPageNumbers = pageNumberMode !== 'none';
    let hiddenToolsUnlocked = false;      // 連續按左上角 logo 3 次解鎖顯示「水」與「註解」
    let watermarkMode = DEFAULT_APP_CONFIG.watermarkMode || (DEFAULT_APP_CONFIG.watermarkEnabled ? 'add' : 'none'); // 'none' | 'add' | 'remove'
    if (savedCustomConfig && typeof savedCustomConfig.watermarkMode !== 'string' && typeof savedCustomConfig.watermarkEnabled === 'boolean') {
      watermarkMode = savedCustomConfig.watermarkEnabled ? 'add' : 'none';
    }
    let watermarkEnabled = watermarkMode === 'add';                            // 「水」加水印
    let watermarkText = DEFAULT_APP_CONFIG.watermarkText || '不可傳閱';       // 「水」預設水印字樣
    let noteEnabled = Boolean(DEFAULT_APP_CONFIG.noteEnabled);              // 「註解」預設關閉
    let noteText = DEFAULT_APP_CONFIG.noteText || '李栢希';              // 「註解」預設字樣
    let directPdfMergeMode = false;       // 「合併」直接合併 PDF 模式（預設關閉）
    let handwritingReplaceEnabled = false;  // 「手寫」選取圖片時偵測手寫字跡並改以電腦字覆寫（預設關閉）
    let pdfPasswordEnabled = false;         // 「密」匯出 PDF 密碼保護（預設關閉）
    let pdfPasswordText = '';               // 「密」匯出 PDF 密碼字串
    let pageRangeEnabled = false;           // 「頁頁」指定匯出頁碼範圍（預設關閉）
    let pageRangeText = '';                 // 「頁頁」頁碼範圍字串（如 1,3,5 或 1-10, 21-30）

    function parseExportPageRange(rangeStr, totalCount) {
      const total = Math.max(0, Number(totalCount) || 0);
      const raw = String(rangeStr || '').trim();
      if (!raw || total === 0) return [];
      const seen = new Set();
      const result = [];
      const parts = raw.split(/[,，、;；]+/);
      for (const part of parts) {
        const token = part.trim();
        if (!token) continue;
        const mRange = token.match(/^(\d+)\s*[-~至到]\s*(\d+)$/);
        if (mRange) {
          let a = parseInt(mRange[1], 10);
          let b = parseInt(mRange[2], 10);
          if (!Number.isFinite(a) || !Number.isFinite(b)) continue;
          const step = a <= b ? 1 : -1;
          for (let p = a; step > 0 ? p <= b : p >= b; p += step) {
            if (p >= 1 && p <= total && !seen.has(p - 1)) {
              seen.add(p - 1);
              result.push(p - 1);
            }
          }
          continue;
        }
        const mSingle = token.match(/^(\d+)$/);
        if (mSingle) {
          const p = parseInt(mSingle[1], 10);
          if (p >= 1 && p <= total && !seen.has(p - 1)) {
            seen.add(p - 1);
            result.push(p - 1);
          }
        }
      }
      return result;
    }

    function getTargetExportImages() {
      if (!Array.isArray(images) || images.length === 0) return [];
      const isRangeOn = (typeof pageRangeEnabled !== 'undefined' && Boolean(pageRangeEnabled)) ||
        (document.getElementById('pageRangeToggle')?.getAttribute('aria-checked') === 'true');
      if (!isRangeOn) return images.slice();
      const inp = document.getElementById('pageRangeInput');
      const rawText = (inp && typeof inp.value === 'string') ? inp.value : (typeof pageRangeText === 'string' ? pageRangeText : '');
      if (!rawText.trim()) return images.slice();
      const indices = parseExportPageRange(rawText, images.length);
      return indices.map((idx) => images[idx]).filter(Boolean);
    }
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

    const initFullFilename = `${defaultFilePrefix}${DEFAULT_APP_CONFIG.defaultItem}${DEFAULT_APP_CONFIG.defaultNum}${DEFAULT_APP_CONFIG.defaultEndTag ? '_' + DEFAULT_APP_CONFIG.defaultEndTag : ''}`;
    pdfFilenameInput.value = initFullFilename;
    pdfFilenameInput.placeholder = initFullFilename;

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

    // 推一層攔截，讓下一次系統返回觸發 popstate（支援 Chrome / Samsung Internet History Manipulation Intervention 與 Navigation API）
    let backTrapArmedWithGesture = false;

    function armBackTrap(force = false) {
      if (allowPageUnload) return;
      const hasActivation = !!(navigator.userActivation && navigator.userActivation.hasBeenActive);
      // 若尚未有任何使用者操作，先前推入的 state 會被瀏覽器標記為 skippable；一旦 hasActivation 為 true，務必補推一次真正的 user-activated history entry
      if (backTrapArmedWithGesture && !force) return;
      try {
        history.pushState({ pdfmerge: Date.now(), active: hasActivation }, '', location.href);
        if (hasActivation) {
          backTrapArmedWithGesture = true;
        }
      } catch (_) {}
      historyLayer = 'main';
    }

    // 現代 Android 瀏覽器（Samsung Internet / Chrome）要求使用者觸控／點擊過頁面後，history.pushState 才會計入返回鍵歷史紀錄
    ['pointerdown', 'touchstart', 'click', 'keydown'].forEach((evtName) => {
      window.addEventListener(evtName, () => {
        if (!allowPageUnload && !backTrapArmedWithGesture) {
          armBackTrap(true);
        }
      }, { capture: true, passive: true });
    });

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
      const pdfPagesModalEl = document.getElementById('pdfPagesModal');
      const pdfPasteModalEl = document.getElementById('pdfPagePasteModal');
      return !liveCameraModal.classList.contains('hidden') ||
        (pdfPasteModalEl && !pdfPasteModalEl.classList.contains('hidden')) ||
        !cropModal.classList.contains('hidden') ||
        (drawModal && !drawModal.classList.contains('hidden')) ||
        (pdfPagesModalEl && !pdfPagesModalEl.classList.contains('hidden')) ||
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

    // UI 按鈕關閉功能畫面：直接隱藏 UI 並重新確保返回攔截層存在
    function closeModalByLayer(layer, fromPopstate) {
      if (layer === 'camera') hideLiveCameraUIOnly();
      else if (layer === 'crop') hideCropUIOnly();
      else if (layer === 'draw') hideDrawUIOnly();
      else if (layer === 'pdfPagePaste') {
        const m = document.getElementById('pdfPagePasteModal');
        if (m) m.classList.add('hidden');
      }
      else if (layer === 'pdfPages') {
        const m = document.getElementById('pdfPagesModal');
        if (m) m.classList.add('hidden');
      }
      else if (layer === 'share') hideShareUIOnly();
      else if (layer === 'gallery') hideGalleryUIOnly();

      hideExitConfirm();
      ignoreNextPop = false;
      backTrapArmedWithGesture = false;
      armBackTrap(true);
    }

    function handleBackNavigationIntercept() {
      // 1) 功能畫面 → 關閉並回到主畫面
      if (!liveCameraModal.classList.contains('hidden')) {
        hideLiveCameraUIOnly();
        armBackTrap(true);
        return;
      }
      if (!cropModal.classList.contains('hidden')) {
        hideCropUIOnly();
        armBackTrap(true);
        return;
      }
      if (drawModal && !drawModal.classList.contains('hidden')) {
        hideDrawUIOnly();
        armBackTrap(true);
        return;
      }
      if ((shareModal && !shareModal.classList.contains('hidden'))) {
        hideShareUIOnly();
        armBackTrap(true);
        return;
      }
      const pdfPasteModalEl = document.getElementById('pdfPagePasteModal');
      if (pdfPasteModalEl && !pdfPasteModalEl.classList.contains('hidden')) {
        pdfPasteModalEl.classList.add('hidden');
        armBackTrap(true);
        return;
      }
      const pdfPagesModalEl = document.getElementById('pdfPagesModal');
      if (pdfPagesModalEl && !pdfPagesModalEl.classList.contains('hidden')) {
        pdfPagesModalEl.classList.add('hidden');
        armBackTrap(true);
        return;
      }
      if (!galleryModal.classList.contains('hidden')) {
        hideGalleryUIOnly();
        armBackTrap(true);
        return;
      }

      // 2) 離開確認已開著再按返回 → 當作 No（取消離開）
      if (exitConfirmOpen) {
        hideExitConfirm();
        armBackTrap(true);
        return;
      }

      // 3) 主畫面返回 → 彈出確認，並立刻再推一層攔截（留在本頁）
      showExitConfirm();
      armBackTrap(true);
    }

    window.addEventListener('popstate', () => {
      if (allowPageUnload) return;
      if (ignoreNextPop) return;
      backTrapArmedWithGesture = false;
      handleBackNavigationIntercept();
    });

    // Chromium / Samsung Internet Navigation API 雙重攔截（確保返回鍵必定觸發視窗）
    if (window.navigation && typeof window.navigation.addEventListener === 'function') {
      window.navigation.addEventListener('navigate', (e) => {
        if (allowPageUnload) return;
        if (e.navigationType === 'traverse' && e.canIntercept) {
          e.intercept({
            handler() {
              backTrapArmedWithGesture = false;
              handleBackNavigationIntercept();
            }
          });
        }
      });
    }

    // 初始化：推一層初始狀態，並在使用者首次觸控/點擊時自動補推 user-activated 攔截層
    armBackTrap(true);

    exitConfirmNoBtn.addEventListener('click', () => {
      hideExitConfirm();
      backTrapArmedWithGesture = false;
      armBackTrap(true);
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

