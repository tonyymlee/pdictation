<!DOCTYPE html>
<html lang="zh-Hant" class="dark">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=5.0, viewport-fit=cover" />
  <meta id="themeColorMeta" name="theme-color" content="#0f172a" />
  <meta http-equiv="Cache-Control" content="no-cache, no-store, must-revalidate" />
  <meta http-equiv="Pragma" content="no-cache" />
  <meta http-equiv="Expires" content="0" />
  <script>
    (function () {
      var APP_VERSION = '2026.12.05.189'; // 每次更新修改此版本號
      var STORAGE_KEY = 'pdfmerge_app_version';
      var saved = null;
      try { saved = localStorage.getItem(STORAGE_KEY); } catch (_) {}

      if (saved !== APP_VERSION) {
        try { localStorage.setItem(STORAGE_KEY, APP_VERSION); } catch (_) {}
        if ('caches' in window) {
          caches.keys().then(function (names) {
            return Promise.all(names.map(function (n) { return caches.delete(n); }));
          }).catch(function () {});
        }
        var url = new URL(window.location.href);
        if (url.searchParams.get('_v') !== APP_VERSION) {
          url.searchParams.set('_v', APP_VERSION);
          window.location.replace(url.toString());
          return;
        }
      }
      window.__APP_VER__ = APP_VERSION;
    })();
  </script>
  <meta name="mobile-web-app-capable" content="yes" />
  <meta name="apple-mobile-web-app-capable" content="yes" />
  <title>PDF 文件 — 圖片合併與文件掃描工具</title>
  <meta name="application-name" content="PDF 文件" />
  <meta name="apple-mobile-web-app-title" content="PDF 文件" />
  <link rel="icon" type="image/png" sizes="64x64" href="assets/icon-64.png" />
  <link rel="icon" type="image/png" sizes="192x192" href="assets/icon-192.png" />
  <link rel="apple-touch-icon" sizes="180x180" href="assets/icon-180.png" />
  <link rel="manifest" href="manifest.json" />
  <script src="https://cdn.tailwindcss.com"></script>
  <script>
    tailwind.config = {
      darkMode: 'class',
      theme: {
        extend: {
          colors: {
            // 深色模式維持青藍主色調 (#80f0ff)；淺色模式透過下方 html:not(.dark) 覆寫為 #6e0b80 / #dfa0eb
            indigo: {
              50:  '#e8fdff',
              100: '#c5f9ff',
              200: '#9af4ff',
              300: '#80f0ff',
              400: '#5ce8f8',
              500: '#2fd4e8',
              600: '#14b8cc',
              700: '#0f93a6',
              800: '#0f7585',
              900: '#125f6c',
              950: '#083f49'
            }
          }
        }
      }
    };
    (function () {
      const savedTheme = localStorage.getItem('pdfmerge_theme');
      const isDark = savedTheme !== 'light';
      document.documentElement.classList.toggle('dark', isDark);
      const meta = document.getElementById('themeColorMeta');
      if (meta) meta.setAttribute('content', isDark ? '#0f172a' : '#6e0b80');
    })();
  </script>
  <script src="https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js"></script>
  <script src="https://cdn.jsdelivr.net/npm/sortablejs@1.15.2/Sortable.min.js"></script>
  <script src="https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js"></script>
  <script src="https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js"></script>
  <script src="https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js"></script>
  <script src="https://cdn.jsdelivr.net/npm/pdf-lib@1.17.1/dist/pdf-lib.min.js"></script>
  <script>
    document.write('<link rel="stylesheet" href="styles.css?v=' + encodeURIComponent(window.__APP_VER__ || Date.now()) + '" />');
  </script>
  <style>
    /* 淺色模式專屬色調：深色 #6e0b80、淺色 #dfa0eb（深色模式維持原本青藍不變） */
    html:not(.dark) .bg-indigo-50 { background-color: #f8ebfa !important; }
    html:not(.dark) .hover\:bg-indigo-50:hover { background-color: #f3dcf7 !important; }
    html:not(.dark) .bg-indigo-100,
    html:not(.dark) .hover\:bg-indigo-100:hover { background-color: #dfa0eb !important; }
    html:not(.dark) .active\:bg-indigo-200:active { background-color: #d284e0 !important; }
    html:not(.dark) .bg-indigo-500 { background-color: #8f2aa1 !important; }
    html:not(.dark) .bg-indigo-600 { background-color: #6e0b80 !important; }
    html:not(.dark) .hover\:bg-indigo-700:hover { background-color: #570866 !important; }
    html:not(.dark) .active\:bg-indigo-800:active { background-color: #460652 !important; }

    html:not(.dark) .text-indigo-600,
    html:not(.dark) .text-indigo-700,
    html:not(.dark) .hover\:text-indigo-600:hover { color: #6e0b80 !important; }

    html:not(.dark) .border-indigo-200 { border-color: #dfa0eb !important; }
    html:not(.dark) .border-indigo-400\/70 { border-color: rgba(223, 160, 235, 0.85) !important; }
    html:not(.dark) .border-indigo-500,
    html:not(.dark) .hover\:border-indigo-300:hover,
    html:not(.dark) .hover\:border-indigo-400:hover,
    html:not(.dark) .focus\:border-indigo-500:focus { border-color: #6e0b80 !important; }
    html:not(.dark) .focus\:ring-indigo-500:focus,
    html:not(.dark) .focus\:ring-indigo-500\/40:focus { --tw-ring-color: rgba(110, 11, 128, 0.45) !important; }

    html:not(.dark) .accent-indigo-600 { accent-color: #6e0b80 !important; }
    html:not(.dark) .bg-emerald-600 { background-color: #6e0b80 !important; }
    html:not(.dark) .border-emerald-600 { border-color: #6e0b80 !important; }
  </style>
</head>
<body class="min-h-screen flex flex-col bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100 transition-colors duration-200">

  <!-- 頂部導覽列 -->
  <header class="bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 sticky top-0 z-30 transition-colors">
    <div class="max-w-6xl mx-auto px-3.5 sm:px-6 h-14 sm:h-16 flex items-center justify-between gap-2">
      <div id="topLeftLogoTrigger" class="flex items-center gap-2.5 min-w-0 select-none cursor-default">
        <div class="w-9 h-9 rounded-xl flex items-center justify-center shrink-0 overflow-hidden pointer-events-none">
          <img src="assets/icon-192-4.png" alt="" class="w-full h-full object-contain pointer-events-none" />
        </div>
        <div class="truncate">
          <h1 class="text-base sm:text-lg font-bold tracking-tight text-slate-900 dark:text-white leading-none truncate">PDF 文<span id="secretConfigCharTrigger" class="select-none cursor-default">件</span></h1>
          <p class="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate">圖片轉 PDF 與文件掃描工具</p>
        </div>
      </div>

      <div class="flex items-center gap-2 shrink-0">
        <!-- 深淺色模式切換按鈕 -->
        <button id="themeToggleBtn" type="button" aria-label="切換深色或淺色模式" title="切換模式" class="touch-btn w-10 h-10 sm:w-auto sm:px-3 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 inline-flex items-center justify-center gap-1.5 transition-colors">
          <svg class="w-4 h-4 text-amber-400 hidden dark:block" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" d="M12 3v1m0 16v1m9-9h-1M4 12H3m15.364 6.364l-.707-.707M6.343 6.343l-.707-.707m12.728 0l-.707.707M6.343 17.657l-.707.707M16 12a4 4 0 11-8 0 4 4 0 018 0z" />
          </svg>
          <svg class="w-4 h-4 text-indigo-600 block dark:hidden" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" d="M20.354 15.354A9 9 0 018.646 3.646 9.003 9.003 0 0012 21a9.003 9.003 0 008.354-5.646z" />
          </svg>
          <span id="themeToggleText" class="hidden sm:inline text-xs font-semibold">淺色模式</span>
        </button>

        <button id="clearAllBtn" type="button" class="hidden touch-btn px-3 py-2 text-xs sm:text-sm font-medium text-rose-600 dark:text-rose-400 bg-rose-50 hover:bg-rose-100 active:bg-rose-200 dark:bg-rose-950/50 dark:hover:bg-rose-900/60 rounded-xl transition-colors">
          全部清除
        </button>

        <button id="headerExportJpgBtn" type="button" disabled class="hidden sm:inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-[#e8651a] hover:opacity-90 disabled:bg-slate-300 dark:disabled:bg-slate-800 dark:disabled:text-slate-500 disabled:cursor-not-allowed rounded-xl shadow-sm transition-all">
          <svg class="w-4 h-4 shrink-0" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
          </svg>
          <span>匯出 JPG</span>
          <span id="headerJpgCountBadge" class="hidden bg-[#3cd8f0] text-slate-900 font-bold text-xs px-2 py-0.5 rounded-full">0</span>
        </button>

        <button id="headerConvertBtn" type="button" disabled class="hidden sm:inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-[#f03ce1] hover:opacity-90 disabled:bg-slate-300 dark:disabled:bg-slate-800 dark:disabled:text-slate-500 disabled:cursor-not-allowed rounded-xl shadow-sm transition-all">
          <svg class="w-5 h-5 shrink-0" viewBox="0 0 36 36" fill="none" xmlns="http://www.w3.org/2000/svg">
            <path d="M9 5.5C9 4.39543 9.89543 3.5 11 3.5H21.5L28 10V15.5" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>
            <path d="M21 3.5V9.5C21 10.3284 21.6716 11 22.5 11H28" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>
            <path d="M9 21.5V29.5C9 30.6046 9.89543 31.5 11 31.5H19.5" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>
            <rect x="3.5" y="11.5" width="16.5" height="9" rx="2" fill="#DC2626"/>
            <text x="11.75" y="18.1" text-anchor="middle" fill="#FFFFFF" font-family="Arial, sans-serif" font-weight="800" font-size="6.4" letter-spacing="0.2">PDF</text>
            <path d="M26.5 18V27.5M26.5 27.5L22.5 23.5M26.5 27.5L30.5 23.5" stroke="#EF4444" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>
          </svg>
          <span id="headerConvertText">建立 PDF</span>
          <span id="headerCountBadge" class="hidden bg-[#3cd8f0] text-slate-900 font-bold text-xs px-2 py-0.5 rounded-full">0</span>
        </button>
      </div>
    </div>
  </header>

  <!-- 主要內容 -->
  <main class="flex-1 max-w-6xl w-full mx-auto px-3 sm:px-6 pt-3 sm:pt-6 pb-28 lg:pb-10">
    <div class="grid grid-cols-1 lg:grid-cols-12 gap-4 lg:gap-8 items-start">

      <!-- 左欄：上傳、精簡設定與頁面排列區 -->
      <div class="lg:col-span-12 space-y-4">

        <!-- 精簡上傳與掃描控制區 -->
        <div id="dropZone" class="border-2 border-dashed border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 rounded-2xl p-3.5 sm:p-5 text-center transition-all hover:border-indigo-400 dark:hover:border-indigo-500 cursor-pointer">
          <!-- 注意：手機上 file input 不可用 display:none，否則系統相簿可能無法開啟 -->
          <!-- 選圖：不帶 capture；accept 含 PDF，讓「檔案」選單會列出 PDF -->
          <input id="fileInput" type="file" accept="image/*,application/pdf,.pdf" multiple class="sr-only-file" tabindex="-1" aria-hidden="true" />
          <!-- 純 PDF 選擇（「合併」模式專用，資料夾僅顯示 PDF 檔案） -->
          <input id="pdfOnlyInput" type="file" accept="application/pdf" multiple class="sr-only-file" tabindex="-1" aria-hidden="true" />
          <!-- 拍照專用（僅「立即拍照掃描」使用） -->
          <input id="cameraInput" type="file" accept="image/*" capture="environment" class="sr-only-file" tabindex="-1" aria-hidden="true" />
          <input id="galleryFileInput" type="file" accept="image/*,application/pdf,.pdf" multiple class="sr-only-file" tabindex="-1" aria-hidden="true" />

          <div id="uploadBtnGrid" class="grid grid-cols-2 gap-2 max-w-md mx-auto">
            <button id="browseBtn" type="button" class="touch-btn inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs sm:text-sm font-semibold text-indigo-700 dark:text-indigo-300 bg-indigo-50 hover:bg-indigo-100 active:bg-indigo-200 dark:bg-indigo-950/60 dark:hover:bg-indigo-900/70 border border-indigo-200 dark:border-indigo-800 rounded-xl transition-colors">
              <svg class="w-4 h-4 shrink-0" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
              </svg>
              <span id="browseBtnText">選擇圖片 / PDF</span>
            </button>

            <button id="cameraBtn" type="button" class="touch-btn inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs sm:text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-700 active:bg-indigo-800 rounded-xl shadow-sm transition-colors">
              <svg class="w-4 h-4 shrink-0" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" d="M3 9a2 2 0 012-2h.93a2 2 0 001.664-.89l.812-1.22A2 2 0 0110.07 4h3.86a2 2 0 011.664.89l.812 1.22A2 2 0 0018.07 7H19a2 2 0 012 2v9a2 2 0 01-2 2H5a2 2 0 01-2-2V9z" />
                <path stroke-linecap="round" stroke-linejoin="round" d="M15 13a3 3 0 11-6 0 3 3 0 016 0z" />
              </svg>
              <span>立即拍照掃描</span>
            </button>
          </div>

          <!-- 精簡控制列：Row 1（頁碼 + 裁切 + 黑白 + 方向 + 無邊距 + 填滿 + 高畫質），Row 2（亮度/銳利度/重設），Row 3（輸出檔案名稱） -->
          <div class="no-drop-click mt-3 pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2 cursor-default">
            <!-- Row 1: 全部切換按鈕 -->
            <div class="flex flex-wrap items-center justify-center gap-1.5">
              <!-- 頁碼模式循環：頁碼（PDF+JPG）/ P碼（只限PDF）/ 無頁（PDF+JPG皆無），預設頁碼 -->
              <button id="pageNumberToggle" type="button" title="點擊切換頁碼模式：頁碼（PDF+JPG）/ P碼（只限PDF）/ 無頁（皆無）" class="touch-btn px-2.5 py-1 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold transition-all shrink-0">
                頁碼
              </button>

              <!-- 裁切（無開關圖示，僅高亮） -->
              <button id="autoCropToggle" type="button" role="switch" aria-checked="true" title="點擊開關自動矩形裁切" class="touch-btn px-2.5 py-1 rounded-xl border border-emerald-600 bg-emerald-600 text-xs font-semibold text-white transition-all shrink-0">
                裁切
              </button>

              <!-- 校正（透視拉正：把斜拍文件轉為正面矩形，預設關） -->
              <button id="perspectiveToggle" type="button" role="switch" aria-checked="false" title="點擊開關自動透視校正（將斜拍照片拉正為正面文件）" class="touch-btn px-2.5 py-1 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 text-xs font-semibold text-slate-500 dark:text-slate-400 transition-all shrink-0">
                校正
              </button>

              <!-- 遠焦：連拍時自動對準遠處文字（預設開） -->
              <button id="farFocusToggle" type="button" role="switch" aria-checked="true" title="點擊開關自動遠焦（連拍時對準遠處文字）" class="touch-btn px-2.5 py-1 rounded-xl border border-emerald-600 bg-emerald-600 text-xs font-semibold text-white transition-all shrink-0">
                遠焦
              </button>

              <!-- 彩黑 / 彩圖 / 原圖 / 黑白（不使用高亮樣式） -->
              <button id="cycleFilterBtn" type="button" title="點擊切換原黑 / 原圖 / 黑白 / 彩黑 / 彩圖" class="touch-btn px-2.5 py-1 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold transition-all shrink-0">
                原黑
              </button>

              <!-- 文 / 全 / 深（不使用高亮樣式） -->
              <button id="cycleTextBrightBtn" type="button" title="文：文字區亮度 -12%；全：整圖同一亮度；深：文字區亮度 -28%" class="touch-btn px-2.5 py-1 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold transition-all shrink-0">
                文
              </button>

              <!-- 方向切換：直向 / 橫向 -->
              <button id="cycleOrientationBtn" type="button" title="點擊切換直向或橫向" class="touch-btn inline-flex items-center gap-1 px-2.5 py-1 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold transition-all shrink-0">
                <span id="cycleOrientationIcon" class="w-2.5 h-3.5 border-[1.5px] border-current rounded-[2px] inline-block"></span>
                <span id="cycleOrientationText">直向</span>
              </button>

              <!-- 邊距切換：預設無邊距（無邊距 / 窄邊距 / 標準） -->
              <button id="cycleMarginBtn" type="button" title="點擊切換邊距（無邊距 / 窄邊距 / 標準）" class="touch-btn px-2.5 py-1 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold transition-all shrink-0">
                無邊距
              </button>

              <!-- 縮放切換：預設填滿（(填滿) / (不裁切)） -->
              <button id="cycleFitBtn" type="button" title="點擊切換圖片縮放（填滿 / 不裁切）" class="touch-btn px-2.5 py-1 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold transition-all shrink-0">
                (填滿)
              </button>

              <!-- 畫質切換：高畫質 / 中畫質 / 原畫質 -->
              <button id="cycleQualityBtn" type="button" title="點擊切換圖片畫質（高畫質 / 中畫質 / 低畫質 / 原畫質）" class="touch-btn px-2.5 py-1 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold transition-all shrink-0">
                高畫質
              </button>

              <!-- 紙張尺寸：A4 ↔ F4 ↔ Fit -->
              <button id="cyclePaperBtn" type="button" title="點擊切換紙張尺寸（A4 / F4 / Fit）" class="touch-btn px-2.5 py-1 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold transition-all shrink-0">
                A4
              </button>

              <!-- 隱藏功能：水 / 去水 / 無(水)（循環切換：水=加水印、去水=移除匯入PDF水印、無(水)=不處理），預設「無(水)」且隱藏 -->
              <button id="watermarkToggle" type="button" title="點擊切換：無(水) / 水（加水印）/ 去水（移除匯入 PDF 水印）" class="hidden touch-btn px-2.5 py-1 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 text-xs font-semibold text-slate-500 dark:text-slate-400 transition-all shrink-0">
                無(水)
              </button>

              <!-- 隱藏功能：註解（左下角字樣，預設「李栢希」，與頁碼同字級），預設關閉且隱藏 -->
              <button id="noteToggle" type="button" role="switch" aria-checked="false" class="hidden touch-btn px-2.5 py-1 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 text-xs font-semibold text-slate-500 dark:text-slate-400 transition-all shrink-0">
                註解
              </button>

              <!-- 隱藏功能：合併（直接合併多個 PDF 檔案，不轉成 JPG），預設關閉且隱藏 -->
              <button id="mergeModeToggle" type="button" role="switch" aria-checked="false" class="hidden touch-btn px-2.5 py-1 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 text-xs font-semibold text-slate-500 dark:text-slate-400 transition-all shrink-0">
                合併
              </button>

              <!-- 隱藏功能：手寫（選取圖片時偵測手寫字跡並改以電腦字覆寫），預設關閉且隱藏 -->
              <button id="handwritingReplaceToggle" type="button" role="switch" aria-checked="false" title="自動偵測並清除圖片中的手寫筆跡" class="hidden touch-btn px-2.5 py-1 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 text-xs font-semibold text-slate-500 dark:text-slate-400 transition-all shrink-0">
                手寫
              </button>

              <!-- 隱藏功能：密（匯出 PDF 檔案密碼保護），預設關閉且隱藏 -->
              <button id="pdfPasswordToggle" type="button" role="switch" aria-checked="false" title="設定匯出 PDF 開啟密碼" class="hidden touch-btn px-2.5 py-1 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 text-xs font-semibold text-slate-500 dark:text-slate-400 transition-all shrink-0">
                密
              </button>

              <!-- 隱藏功能：頁頁（指定匯出 JPG / PDF 的頁碼範圍，如 1,3,5 或 1-10, 21-30），預設關閉且隱藏 -->
              <button id="pageRangeToggle" type="button" role="switch" aria-checked="false" title="指定匯出 JPG 或 PDF 的頁面範圍（例如：1,3,5 或 1-10, 21-30）" class="hidden touch-btn px-2.5 py-1 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 text-xs font-semibold text-slate-500 dark:text-slate-400 transition-all shrink-0">
                頁頁
              </button>
            </div>

            <!-- 水印文字輸入框（開啟「水」時顯示，預設「不可傳閱」） -->
            <div id="watermarkInputWrap" class="hidden max-w-md mx-auto pt-0.5">
              <div class="relative flex items-center">
                <span class="text-[11px] font-semibold text-slate-500 dark:text-slate-400 mr-2 shrink-0">水印文字</span>
                <input id="watermarkTextInput" type="text" value="不可傳閱" placeholder="不可傳閱" class="touch-btn flex-1 px-3 py-1 text-center text-xs sm:text-sm font-medium border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-[#fcffcc] rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500" />
              </div>
            </div>

            <!-- 註解文字輸入框（開啟「註解」時顯示，預設「李栢希」） -->
            <div id="noteInputWrap" class="hidden max-w-md mx-auto pt-0.5">
              <div class="relative flex items-center">
                <span class="text-[11px] font-semibold text-slate-500 dark:text-slate-400 mr-2 shrink-0">註解文字</span>
                <input id="noteTextInput" type="text" value="李栢希" placeholder="李栢希" class="touch-btn flex-1 px-3 py-1 text-center text-xs sm:text-sm font-medium border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-[#fcffcc] rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500" />
              </div>
            </div>

            <!-- PDF 密碼輸入框（開啟「密」時顯示） -->
            <div id="pdfPasswordInputWrap" class="hidden max-w-md mx-auto pt-0.5">
              <div class="relative flex items-center">
                <span class="text-[11px] font-semibold text-slate-500 dark:text-slate-400 mr-2 shrink-0">PDF 密碼</span>
                <input id="pdfPasswordInput" type="text" value="" placeholder="輸入匯出 PDF 密碼" autocomplete="off" class="touch-btn flex-1 px-3 py-1 text-center text-xs sm:text-sm font-medium border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-[#fcffcc] rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500" />
              </div>
            </div>

            <!-- 匯出頁碼範圍輸入框（開啟「頁頁」時顯示） -->
            <div id="pageRangeInputWrap" class="hidden max-w-md mx-auto pt-0.5">
              <div class="relative flex items-center">
                <span class="text-[11px] font-semibold text-slate-500 dark:text-slate-400 mr-2 shrink-0">匯出頁碼</span>
                <input id="pageRangeInput" type="text" value="" placeholder="例如：1,3,5 或 1-10, 21-30" autocomplete="off" class="touch-btn flex-1 px-3 py-1 text-center text-xs sm:text-sm font-medium border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-[#fcffcc] rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500" />
              </div>
            </div>

            <!-- Row 2: 單行亮度（彩黑/彩圖預設 +1%，黑白預設 +8%）+ 銳利度（預設 43%）+ 重設 -->
            <div id="adjustSlidersRow" style="display:flex;flex-direction:row;align-items:center;gap:0.5rem;" class="p-2 sm:px-3 rounded-xl bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800 flex-nowrap text-left">
              <div class="flex-1 min-w-0" style="flex:1 1 0%;min-width:0;">
                <div class="flex items-center justify-between text-[10px] sm:text-[11px] mb-1 gap-1">
                  <label for="brightnessSlider" class="font-medium text-slate-700 dark:text-slate-300 truncate">亮度</label>
                  <span id="brightnessVal" class="font-bold text-indigo-600 dark:text-indigo-400 tabular-nums shrink-0">+1%</span>
                </div>
                <input id="brightnessSlider" type="range" min="-60" max="60" step="1" value="1" class="w-full accent-indigo-600 cursor-pointer h-1.5 bg-slate-200 dark:bg-slate-800 rounded-lg" />
              </div>

              <div class="flex-1 min-w-0" style="flex:1 1 0%;min-width:0;">
                <div class="flex items-center justify-between text-[10px] sm:text-[11px] mb-1 gap-1">
                  <label for="sharpnessSlider" class="font-medium text-slate-700 dark:text-slate-300 truncate">銳利度</label>
                  <span id="sharpnessVal" class="font-bold text-indigo-600 dark:text-indigo-400 tabular-nums shrink-0">43%</span>
                </div>
                <input id="sharpnessSlider" type="range" min="0" max="100" step="1" value="43" class="w-full accent-indigo-600 cursor-pointer h-1.5 bg-slate-200 dark:bg-slate-800 rounded-lg" />
              </div>

              <button id="resetAdjustBtn" type="button" style="flex-shrink:0;" class="touch-btn min-h-[32px] px-2.5 py-1 rounded-lg bg-slate-200/70 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-[11px] sm:text-xs font-semibold text-indigo-600 dark:text-indigo-400 shrink-0 transition-colors">
                重設
              </button>
            </div>

            <!-- Row 3: 輸出檔案名稱（依學年日期自動帶入 P4~U4，並偵測中/英文） -->
            <div class="max-w-md mx-auto text-left pt-0.5">
              <div class="flex items-center justify-between mb-1 gap-2">
                <div class="flex items-center gap-1.5">
                  <label for="pdfFilename" class="text-[11px] font-semibold text-slate-500 dark:text-slate-400">輸出檔案名稱</label>
                  <button id="copyFilenameBtn" type="button" title="複製輸出檔案名稱（不含 .pdf、_Fill、_Ans，並加上 _blank）" class="touch-btn min-h-[34px] px-3.5 py-1 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-sm font-bold shadow-xs transition-all">
                    抄
                  </button>
                  <button id="appendFillBtn" type="button" data-fn-end-tag="Fill" title="在檔名結尾加上 _Fill（會替換 _Ans）" class="fn-end-tag-btn touch-btn min-h-[34px] px-3 py-1 rounded-xl border border-indigo-500 bg-indigo-600 text-white text-xs sm:text-sm font-bold shadow-sm transition-all">
                    Fill
                  </button>
                  <button id="appendAnsBtn" type="button" data-fn-end-tag="Ans" title="在檔名結尾加上 _Ans（會替換 _Fill）" class="fn-end-tag-btn touch-btn min-h-[34px] px-3 py-1 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-100 hover:bg-indigo-50 dark:bg-slate-800 dark:hover:bg-indigo-950/50 text-slate-700 dark:text-slate-200 text-xs sm:text-sm font-bold shadow-xs transition-all">
                    Ans
                  </button>
                </div>
                <div class="flex items-center gap-1.5 shrink-0">
                  <button id="filenameLangCycleBtn" type="button" title="切換科目：中 / 英 / 數 / 人 / 科" style="background-color:#ff7002;border-color:#ff7002;" class="touch-btn min-h-[36px] min-w-[44px] px-3.5 py-1 rounded-xl border text-white text-base sm:text-lg font-bold tracking-wide shadow-sm hover:opacity-90 transition-all">
                    中
                  </button>
                </div>
              </div>
              <div class="relative flex items-center">
                <input id="pdfFilename" type="text" value="P4c_中默1_Fill" placeholder="P4c_中默1_Fill" class="touch-btn w-full px-11 py-1.5 text-center text-base sm:text-lg font-bold border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-[#5602ff] dark:text-[#fcffcc] rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500" />
                <span class="absolute right-3 text-xs font-semibold text-slate-400 dark:text-slate-500">.pdf</span>
              </div>

              <!-- 偵測 / 手動輸入 C 後顯示 -->
              <div id="filenameZhShortcuts" class="hidden mt-2 flex flex-wrap gap-1.5">
                <button type="button" data-fn-code="C" data-fn-label="中默" class="fn-shortcut-btn touch-btn px-2 py-1 rounded-lg border border-slate-300 dark:border-slate-600 bg-slate-100 hover:bg-indigo-50 dark:bg-slate-800 dark:hover:bg-indigo-950/50 text-[11px] font-semibold text-slate-700 dark:text-slate-200">中默</button>
                <button type="button" data-fn-code="C" data-fn-label="寫工" class="fn-shortcut-btn touch-btn px-2 py-1 rounded-lg border border-slate-300 dark:border-slate-600 bg-slate-100 hover:bg-indigo-50 dark:bg-slate-800 dark:hover:bg-indigo-950/50 text-[11px] font-semibold text-slate-700 dark:text-slate-200">寫工</button>
                <button type="button" data-fn-code="C" data-fn-label="温工" class="fn-shortcut-btn touch-btn px-2 py-1 rounded-lg border border-slate-300 dark:border-slate-600 bg-slate-100 hover:bg-indigo-50 dark:bg-slate-800 dark:hover:bg-indigo-950/50 text-[11px] font-semibold text-slate-700 dark:text-slate-200">温工</button>
                <button type="button" data-fn-code="C" data-fn-label="實工" class="fn-shortcut-btn touch-btn px-2 py-1 rounded-lg border border-slate-300 dark:border-slate-600 bg-slate-100 hover:bg-indigo-50 dark:bg-slate-800 dark:hover:bg-indigo-950/50 text-[11px] font-semibold text-slate-700 dark:text-slate-200">實工</button>
                <button type="button" data-fn-code="C" data-fn-label="小練筆" class="fn-shortcut-btn touch-btn px-2 py-1 rounded-lg border border-slate-300 dark:border-slate-600 bg-slate-100 hover:bg-indigo-50 dark:bg-slate-800 dark:hover:bg-indigo-950/50 text-[11px] font-semibold text-slate-700 dark:text-slate-200">小練筆</button>
                <button type="button" data-fn-code="C" data-fn-label="閱工" class="fn-shortcut-btn touch-btn px-2 py-1 rounded-lg border border-slate-300 dark:border-slate-600 bg-slate-100 hover:bg-indigo-50 dark:bg-slate-800 dark:hover:bg-indigo-950/50 text-[11px] font-semibold text-slate-700 dark:text-slate-200">閱工</button>
                <button type="button" data-fn-code="C" data-fn-label="補工" class="fn-shortcut-btn touch-btn px-2 py-1 rounded-lg border border-slate-300 dark:border-slate-600 bg-slate-100 hover:bg-indigo-50 dark:bg-slate-800 dark:hover:bg-indigo-950/50 text-[11px] font-semibold text-slate-700 dark:text-slate-200">補工</button>
                <button type="button" data-fn-code="C" data-fn-label="普工" class="fn-shortcut-btn touch-btn px-2 py-1 rounded-lg border border-slate-300 dark:border-slate-600 bg-slate-100 hover:bg-indigo-50 dark:bg-slate-800 dark:hover:bg-indigo-950/50 text-[11px] font-semibold text-slate-700 dark:text-slate-200">普工</button>
                <button type="button" data-fn-code="C" data-fn-label="exam" class="fn-shortcut-btn touch-btn px-2 py-1 rounded-lg border border-slate-300 dark:border-slate-600 bg-slate-100 hover:bg-indigo-50 dark:bg-slate-800 dark:hover:bg-indigo-950/50 text-[11px] font-semibold text-slate-700 dark:text-slate-200">exam</button>
              </div>

              <!-- 偵測 / 手動輸入 E 後顯示 -->
              <div id="filenameEnShortcuts" class="hidden mt-2 flex flex-wrap gap-1.5">
                <button type="button" data-fn-code="E" data-fn-label="dict" class="fn-shortcut-btn touch-btn px-2 py-1 rounded-lg border border-slate-300 dark:border-slate-600 bg-slate-100 hover:bg-indigo-50 dark:bg-slate-800 dark:hover:bg-indigo-950/50 text-[11px] font-semibold text-slate-700 dark:text-slate-200">dict</button>
                <button type="button" data-fn-code="E" data-fn-label="gb" class="fn-shortcut-btn touch-btn px-2 py-1 rounded-lg border border-slate-300 dark:border-slate-600 bg-slate-100 hover:bg-indigo-50 dark:bg-slate-800 dark:hover:bg-indigo-950/50 text-[11px] font-semibold text-slate-700 dark:text-slate-200">gb</button>
                <button type="button" data-fn-code="E" data-fn-label="proof" class="fn-shortcut-btn touch-btn px-2 py-1 rounded-lg border border-slate-300 dark:border-slate-600 bg-slate-100 hover:bg-indigo-50 dark:bg-slate-800 dark:hover:bg-indigo-950/50 text-[11px] font-semibold text-slate-700 dark:text-slate-200">proof</button>
                <button type="button" data-fn-code="E" data-fn-label="rstb" class="fn-shortcut-btn touch-btn px-2 py-1 rounded-lg border border-slate-300 dark:border-slate-600 bg-slate-100 hover:bg-indigo-50 dark:bg-slate-800 dark:hover:bg-indigo-950/50 text-[11px] font-semibold text-slate-700 dark:text-slate-200">rstb</button>
                <button type="button" data-fn-code="E" data-fn-label="wb" class="fn-shortcut-btn touch-btn px-2 py-1 rounded-lg border border-slate-300 dark:border-slate-600 bg-slate-100 hover:bg-indigo-50 dark:bg-slate-800 dark:hover:bg-indigo-950/50 text-[11px] font-semibold text-slate-700 dark:text-slate-200">wb</button>
                <button type="button" data-fn-code="E" data-fn-label="cloze" class="fn-shortcut-btn touch-btn px-2 py-1 rounded-lg border border-slate-300 dark:border-slate-600 bg-slate-100 hover:bg-indigo-50 dark:bg-slate-800 dark:hover:bg-indigo-950/50 text-[11px] font-semibold text-slate-700 dark:text-slate-200">cloze</button>
                <button type="button" data-fn-code="E" data-fn-label="reader" class="fn-shortcut-btn touch-btn px-2 py-1 rounded-lg border border-slate-300 dark:border-slate-600 bg-slate-100 hover:bg-indigo-50 dark:bg-slate-800 dark:hover:bg-indigo-950/50 text-[11px] font-semibold text-slate-700 dark:text-slate-200">reader</button>
                <button type="button" data-fn-code="E" data-fn-label="exam" class="fn-shortcut-btn touch-btn px-2 py-1 rounded-lg border border-slate-300 dark:border-slate-600 bg-slate-100 hover:bg-indigo-50 dark:bg-slate-800 dark:hover:bg-indigo-950/50 text-[11px] font-semibold text-slate-700 dark:text-slate-200">exam</button>
              </div>

              <!-- 手動輸入 M 後顯示 -->
              <div id="filenameMShortcuts" class="hidden mt-2 flex flex-wrap gap-1.5">
                <button type="button" data-fn-code="M" data-fn-label="思訓" class="fn-shortcut-btn touch-btn px-2 py-1 rounded-lg border border-slate-300 dark:border-slate-600 bg-slate-100 hover:bg-indigo-50 dark:bg-slate-800 dark:hover:bg-indigo-950/50 text-[11px] font-semibold text-slate-700 dark:text-slate-200">思訓</button>
                <button type="button" data-fn-code="M" data-fn-label="小老工" class="fn-shortcut-btn touch-btn px-2 py-1 rounded-lg border border-slate-300 dark:border-slate-600 bg-slate-100 hover:bg-indigo-50 dark:bg-slate-800 dark:hover:bg-indigo-950/50 text-[11px] font-semibold text-slate-700 dark:text-slate-200">小老工</button>
                <button type="button" data-fn-code="M" data-fn-label="課工" class="fn-shortcut-btn touch-btn px-2 py-1 rounded-lg border border-slate-300 dark:border-slate-600 bg-slate-100 hover:bg-indigo-50 dark:bg-slate-800 dark:hover:bg-indigo-950/50 text-[11px] font-semibold text-slate-700 dark:text-slate-200">課工</button>
                <button type="button" data-fn-code="M" data-fn-label="exam" class="fn-shortcut-btn touch-btn px-2 py-1 rounded-lg border border-slate-300 dark:border-slate-600 bg-slate-100 hover:bg-indigo-50 dark:bg-slate-800 dark:hover:bg-indigo-950/50 text-[11px] font-semibold text-slate-700 dark:text-slate-200">exam</button>
              </div>

              <!-- 手動輸入 人 後顯示 -->
              <div id="filenameRenShortcuts" class="hidden mt-2 flex flex-wrap gap-1.5">
                <button type="button" data-fn-code="人" data-fn-label="温工" class="fn-shortcut-btn touch-btn px-2 py-1 rounded-lg border border-slate-300 dark:border-slate-600 bg-slate-100 hover:bg-indigo-50 dark:bg-slate-800 dark:hover:bg-indigo-950/50 text-[11px] font-semibold text-slate-700 dark:text-slate-200">温工</button>
                <button type="button" data-fn-code="人" data-fn-label="exam" class="fn-shortcut-btn touch-btn px-2 py-1 rounded-lg border border-slate-300 dark:border-slate-600 bg-slate-100 hover:bg-indigo-50 dark:bg-slate-800 dark:hover:bg-indigo-950/50 text-[11px] font-semibold text-slate-700 dark:text-slate-200">exam</button>
              </div>

              <!-- 手動輸入 / 切換 科 後顯示 -->
              <div id="filenameKeShortcuts" class="hidden mt-2 flex flex-wrap gap-1.5">
                <button type="button" data-fn-code="科" data-fn-label="科工" class="fn-shortcut-btn touch-btn px-2 py-1 rounded-lg border border-slate-300 dark:border-slate-600 bg-slate-100 hover:bg-indigo-50 dark:bg-slate-800 dark:hover:bg-indigo-950/50 text-[11px] font-semibold text-slate-700 dark:text-slate-200">科工</button>
                <button type="button" data-fn-code="科" data-fn-label="exam" class="fn-shortcut-btn touch-btn px-2 py-1 rounded-lg border border-slate-300 dark:border-slate-600 bg-slate-100 hover:bg-indigo-50 dark:bg-slate-800 dark:hover:bg-indigo-950/50 text-[11px] font-semibold text-slate-700 dark:text-slate-200">exam</button>
              </div>

              <!-- 自訂新增科目快捷列（由 CSV subjects 動態產生） -->
              <div id="filenameDynamicShortcuts" class="hidden mt-2 flex flex-wrap gap-1.5"></div>

              <!-- 作業 / 考試細分後綴快捷列（顯示於主選項下方） -->
              <div id="filenameSubShortcuts" class="hidden mt-2 space-y-1.5"></div>
            </div>
          </div>
        </div>

        <!-- 頁面標題列 -->
        <div id="workspaceHeader" class="hidden flex flex-wrap items-center justify-between gap-2 pt-1">
          <div class="flex items-center gap-2">
            <h3 class="text-sm font-semibold text-slate-800 dark:text-slate-100">頁面列表（共 <span id="imageCount">0</span> 頁）</h3>
            <span class="text-xs text-slate-500 dark:text-slate-400 bg-slate-200/70 dark:bg-slate-800 px-2.5 py-1 rounded-full hidden sm:inline">按住右上角圖示可拖曳排序</span>
          </div>

          <div class="flex items-center gap-2 ml-auto">
            <button id="addMoreBtn" type="button" class="touch-btn px-3 py-1.5 text-xs sm:text-sm font-semibold text-indigo-600 dark:text-indigo-400 bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-950/60 dark:hover:bg-indigo-900/70 rounded-xl inline-flex items-center gap-1.5 transition-colors">
              <svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" d="M12 4v16m8-8H4" />
              </svg>
              <span id="addMoreBtnText">新增圖片</span>
            </button>
          </div>
        </div>

        <!-- 圖片格線 -->
        <div id="imageGrid" class="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3.5 sm:gap-4"></div>

        <!-- 空狀態提示 -->
        <div id="emptyStateHint" class="!mt-1.5 pt-0.5 pb-2 text-center text-slate-400 dark:text-slate-500 text-xs sm:text-sm">
          <span id="emptyStateNormalText">尚未加入任何圖片。請 <span class="font-medium text-slate-600 dark:text-slate-300">選擇圖片</span> 或 <span class="font-medium text-slate-600 dark:text-slate-300">立即拍照掃描</span>。</span>
          <span id="emptyStateMergeText" class="hidden">尚未加入任何 PDF。請點擊上方 <span class="font-medium text-slate-600 dark:text-slate-300">選擇 PDF</span> 加入要合併的 PDF 檔案。</span>
        </div>

        <!-- 隱藏設定匯入／匯出列（連按標題「件」3 次顯示） -->
        <div id="configImportExportBar" style="display:none;" class="hidden pt-2 pb-1 w-full flex flex-wrap items-center justify-center text-center gap-2 text-xs">
          <input id="configCsvInput" type="file" accept=".csv" class="sr-only-file" tabindex="-1" aria-hidden="true" />
          <a id="importConfigCsvLink" href="#" class="px-3 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-semibold transition-colors whitespace-nowrap text-center">
            匯入設定
          </a>
          <a id="exportConfigCsvLink" href="#" class="px-3 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-semibold transition-colors whitespace-nowrap text-center">
            匯出設定
          </a>
          <a id="exportServerFilesLink" href="#" class="px-3 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-semibold transition-colors whitespace-nowrap text-center">
            匯出更新檔
          </a>
        </div>
      </div>

      <!-- 隱藏：紙張尺寸 / 桌面轉換 / 狀態（UI 已移除 PDF 輸出區塊） -->
      <select id="pageSize" class="hidden" aria-hidden="true">
        <option value="a4" selected>A4</option>
        <option value="f4">F4</option>
        <option value="fit">Fit</option>
      </select>
      <button id="convertBtn" type="button" class="hidden" aria-hidden="true"></button>
      <span id="convertBtnText" class="hidden"></span>
      <div id="statusMessage" class="hidden text-xs font-medium text-center py-2 px-3 rounded-xl fixed bottom-24 left-1/2 -translate-x-1/2 z-[70] max-w-sm w-[90%] shadow-lg"></div>
    </div>
  </main>

  <!-- 手機版底部固定操作列 -->
  <div class="lg:hidden fixed bottom-0 inset-x-0 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-t border-slate-200 dark:border-slate-800 px-3.5 py-2.5 z-30 shadow-[0_-4px_12px_rgba(15,23,42,0.06)] dark:shadow-[0_-4px_16px_rgba(0,0,0,0.4)] transition-colors" style="padding-bottom: max(0.625rem, env(safe-area-inset-bottom));">
    <div class="max-w-xl mx-auto flex items-center gap-2">
      <button id="mobileExportJpgBtn" type="button" disabled class="touch-btn flex-1 py-2.5 px-3 text-sm font-semibold text-white bg-[#e8651a] active:opacity-90 disabled:bg-slate-300 dark:disabled:bg-slate-800 dark:disabled:text-slate-500 disabled:cursor-not-allowed rounded-xl shadow-sm flex items-center justify-center gap-1.5 transition-all min-w-0">
        <svg class="w-4 h-4 shrink-0" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
        </svg>
        <span id="mobileExportJpgText" class="truncate">匯出 JPG</span>
        <span id="mobileJpgCountBadge" class="hidden bg-[#3cd8f0] text-slate-900 font-bold text-xs px-1.5 py-0.5 rounded-full shrink-0">0</span>
      </button>
      <button id="mobileConvertBtn" type="button" disabled class="touch-btn flex-1 py-2.5 px-3 text-sm font-semibold text-white bg-[#f03ce1] active:opacity-90 disabled:bg-slate-300 dark:disabled:bg-slate-800 dark:disabled:text-slate-500 disabled:cursor-not-allowed rounded-xl shadow-sm flex items-center justify-center gap-1.5 transition-all min-w-0">
        <svg class="w-5 h-5 shrink-0" viewBox="0 0 36 36" fill="none" xmlns="http://www.w3.org/2000/svg">
            <path d="M9 5.5C9 4.39543 9.89543 3.5 11 3.5H21.5L28 10V15.5" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>
            <path d="M21 3.5V9.5C21 10.3284 21.6716 11 22.5 11H28" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>
            <path d="M9 21.5V29.5C9 30.6046 9.89543 31.5 11 31.5H19.5" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>
            <rect x="3.5" y="11.5" width="16.5" height="9" rx="2" fill="#DC2626"/>
            <text x="11.75" y="18.1" text-anchor="middle" fill="#FFFFFF" font-family="Arial, sans-serif" font-weight="800" font-size="6.4" letter-spacing="0.2">PDF</text>
            <path d="M26.5 18V27.5M26.5 27.5L22.5 23.5M26.5 27.5L30.5 23.5" stroke="#EF4444" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>
          </svg>
        <span id="mobileConvertText" class="truncate">建立 PDF</span>
        <span id="mobileCountBadge" class="hidden bg-[#3cd8f0] text-slate-900 font-bold text-xs px-1.5 py-0.5 rounded-full shrink-0">0</span>
      </button>
    </div>
  </div>

  <!-- 連續拍照全螢幕相機視窗（預設開補光燈恆亮不閃爍 + 嚴格 A4 取景框 + 點擊對焦 + 手動對焦） -->
  <div id="liveCameraModal" class="hidden fixed inset-0 z-50 bg-black flex flex-col">
    <!-- 頂部狀態列 -->
    <div class="px-3.5 py-2.5 bg-black/80 backdrop-blur-sm flex items-center justify-between gap-2 shrink-0 z-10">
      <div class="flex items-center gap-1.5 min-w-0">
        <span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-indigo-600 text-white text-xs font-bold shrink-0">
          <span>連拍</span>
          <span id="liveShotCounter" class="tabular-nums">0 / 80</span>
        </span>
      </div>
      <div class="flex items-center gap-1.5 shrink-0">
        <button id="liveTorchBtn" type="button" class="hidden touch-btn px-2.5 py-1 rounded-xl bg-amber-500 text-slate-950 text-xs font-bold">
          補光燈：開
        </button>
        <button id="liveSwitchCamBtn" type="button" class="hidden touch-btn px-2.5 py-1 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-semibold">
          切換鏡頭
        </button>
        <button id="liveCancelCamBtn" type="button" class="touch-btn w-9 h-9 rounded-xl bg-white/15 hover:bg-white/25 text-white flex items-center justify-center" aria-label="關閉相機">
          <svg class="w-5 h-5" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" d="M6 18L18 6M6 6l12 12" />
          </svg>
        </button>
      </div>
    </div>

    <!-- 相機即時預覽區（固定 A4 比例取景框，框外不會被拍攝） -->
    <div id="liveVideoWrap" class="relative flex-1 min-h-0 bg-black flex items-center justify-center p-3 overflow-hidden cursor-pointer">
      <div id="liveA4Frame" class="relative overflow-hidden rounded-xl border-2 border-emerald-400/85 shadow-2xl bg-black">
        <video id="liveCameraVideo" autoplay playsinline muted class="w-full h-full object-cover"></video>
        <!-- 快門閃白效果 -->
        <div id="liveShutterFlash" class="hidden absolute inset-0 bg-white pointer-events-none"></div>
        <!-- 點擊對焦框 -->
        <div id="liveFocusRing" class="hidden absolute w-16 h-16 border-2 border-amber-400 rounded-xl pointer-events-none shadow-[0_0_12px_rgba(251,191,36,0.6)]"></div>
      </div>
      <!-- 對焦提示 -->
      <div id="liveFocusHint" class="pointer-events-none absolute bottom-3 left-1/2 -translate-x-1/2 px-3 py-1 rounded-full bg-black/60 text-white/85 text-[11px] font-medium backdrop-blur-xs">
        A4 取景框 • 點擊畫面對焦
      </div>
    </div>

    <!-- 可選手動對焦列（僅在硬體支援 focusDistance 時顯示） -->
    <div id="liveManualFocusWrap" class="hidden px-4 py-2 bg-black/85 border-t border-white/10 flex items-center gap-2.5 shrink-0">
      <button id="liveAutoFocusBtn" type="button" class="px-2.5 py-1 rounded-lg bg-emerald-600 text-white text-[11px] font-bold shrink-0">
        自動 AF
      </button>
      <span class="text-[11px] text-white/70 shrink-0">近</span>
      <input id="liveFocusSlider" type="range" min="0" max="1" step="0.01" value="0.5" class="flex-1 accent-amber-400 cursor-pointer h-1.5 bg-white/20 rounded-lg" />
      <span class="text-[11px] text-white/70 shrink-0">遠</span>
    </div>

    <!-- 底部快門控制列 -->
    <div class="px-5 py-3.5 bg-black/90 backdrop-blur-sm flex items-center justify-between gap-4 shrink-0" style="padding-bottom: max(1.1rem, env(safe-area-inset-bottom));">
      <!-- 最新縮圖 -->
      <div class="w-16 flex items-center justify-start">
        <div id="liveThumbWrap" class="hidden relative w-12 h-14 rounded-lg overflow-hidden border-2 border-white/70 bg-slate-900">
          <img id="liveLastThumb" src="" alt="最新拍攝" class="w-full h-full object-cover" />
          <span id="liveThumbBadge" class="absolute bottom-0 right-0 bg-indigo-600 text-white text-[10px] font-bold px-1 leading-tight">0</span>
        </div>
      </div>

      <!-- 大型快門按鈕 -->
      <button id="liveShutterBtn" type="button" aria-label="拍照" class="w-[70px] h-[70px] rounded-full border-4 border-white bg-white/20 active:scale-95 transition-transform flex items-center justify-center disabled:opacity-40">
        <span class="w-14 h-14 rounded-full bg-white block"></span>
      </button>

      <!-- 完成按鈕 -->
      <div class="w-16 flex items-center justify-end">
        <button id="liveCameraDoneBtn" type="button" class="touch-btn px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-bold shadow-sm">
          完成
        </button>
      </div>
    </div>
  </div>

  <!-- 互動式矩形裁切視窗 -->
  <div id="cropModal" class="hidden fixed inset-0 z-50 bg-slate-950/90 backdrop-blur-sm flex flex-col">
    <div class="px-4 py-3 bg-slate-900 border-b border-slate-800 flex items-center justify-between gap-2 shrink-0">
      <div class="min-w-0">
        <h3 class="text-sm sm:text-base font-bold text-white truncate">調整矩形裁切 <span id="cropPageInfo" class="font-semibold text-cyan-300"></span></h3>
        <p id="cropFileInfo" class="text-[11px] text-slate-400 truncate mt-0.5"></p>
      </div>
      <button id="closeCropModalBtn" type="button" class="touch-btn w-9 h-9 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 flex items-center justify-center" aria-label="關閉">
        <svg class="w-5 h-5" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" d="M6 18L18 6M6 6l12 12" />
        </svg>
      </button>
    </div>

    <!-- 畫布區 -->
    <div id="cropCanvasWrap" class="flex-1 min-h-0 flex items-center justify-center p-3 sm:p-6 overflow-hidden">
      <canvas id="cropCanvas" class="max-w-full max-h-full rounded-lg shadow-2xl cursor-crosshair"></canvas>
    </div>

    <!-- 底部控制列：貼圖 + 2 個切換鈕 + 套用 -->
    <div class="px-4 py-3 bg-slate-900 border-t border-slate-800 space-y-2 shrink-0" style="padding-bottom: max(0.875rem, env(safe-area-inset-bottom));">
      <input id="cropPasteImgInput" type="file" accept="image/*" class="sr-only-file" tabindex="-1" aria-hidden="true" />
      <div id="cropPasteToolbar" class="hidden max-w-xl mx-auto p-2 rounded-xl bg-slate-950/90 border border-slate-800">
        <div class="flex flex-wrap items-center justify-center gap-1.5">
          <button id="cropPastePickBtn" type="button" class="touch-btn px-2.5 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold">
            選擇圖片
          </button>
          <button id="cropPasteClipBtn" type="button" class="touch-btn px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-cyan-300 border border-cyan-500/40 text-xs font-bold">
            貼上剪貼簿
          </button>
          <button id="cropPasteDelBtn" type="button" class="hidden touch-btn px-2.5 py-1 rounded-lg bg-rose-950/70 hover:bg-rose-900 text-rose-300 border border-rose-700/60 text-xs font-semibold">
            刪除貼圖
          </button>
        </div>
      </div>

      <div id="cropEmojiPickerBar" class="hidden max-w-xl mx-auto p-2 rounded-xl bg-slate-950/95 border border-slate-800">
        <div id="cropEmojiList" class="flex flex-wrap items-center justify-center gap-1.5 max-h-44 overflow-y-auto overscroll-contain"></div>
      </div>

      <div class="max-w-xl mx-auto grid grid-cols-5 items-stretch gap-1.5 sm:gap-2">
        <button id="cropPasteBtn" type="button" title="貼上圖片至此畫面" class="touch-btn w-full py-2.5 px-1.5 rounded-xl text-xs font-bold border border-slate-600 bg-slate-800 hover:bg-slate-700 text-white transition-all flex items-center justify-center text-center">
          貼圖
        </button>
        <button id="cropEmojiBtn" type="button" title="插入常用 Emoji 貼到照片" class="touch-btn w-full py-2.5 px-1.5 rounded-xl text-xs font-bold border border-slate-600 bg-slate-800 hover:bg-slate-700 text-white transition-all flex items-center justify-center text-center">
          Emoji
        </button>
        <button id="cropFilterCycleBtn" type="button" title="切換濾鏡模式" class="touch-btn w-full py-2.5 px-1.5 rounded-xl text-xs font-bold border border-slate-600 bg-slate-800 hover:bg-slate-700 text-white transition-all flex items-center justify-center text-center">
          黑白
        </button>
        <button id="cropFrameCycleBtn" type="button" title="切換：自動偵測 ↔ 還原全圖" class="touch-btn w-full py-2.5 px-1.5 rounded-xl text-xs font-bold border border-slate-600 bg-slate-800 hover:bg-slate-700 text-white transition-all flex items-center justify-center text-center">
          自動偵測
        </button>
        <button id="cropApplyBtn" type="button" class="touch-btn w-full py-2.5 px-1.5 flex items-center justify-center text-center rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs sm:text-sm font-bold shadow-sm">
          套用裁切
        </button>
      </div>
    </div>
  </div>

  <!-- 畫筆／橡皮擦編輯視窗 -->
  <div id="drawModal" class="hidden fixed inset-0 z-50 bg-slate-950/95 backdrop-blur-sm flex flex-col">
    <div class="px-3 sm:px-4 py-2.5 bg-slate-900 border-b border-slate-800 flex items-center justify-between gap-2 shrink-0">
      <div class="min-w-0">
        <h3 class="text-sm sm:text-base font-bold text-white truncate">畫筆 / 橡皮擦 <span id="drawPageInfo" class="font-semibold text-cyan-300"></span></h3>
        <p id="drawFileInfo" class="text-[11px] text-slate-400 truncate mt-0.5"></p>
      </div>
      <button id="closeDrawModalBtn" type="button" class="touch-btn w-9 h-9 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 flex items-center justify-center shrink-0" aria-label="關閉">
        <svg class="w-5 h-5" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" d="M6 18L18 6M6 6l12 12" />
        </svg>
      </button>
    </div>

    <div id="drawCanvasWrap" class="flex-1 min-h-0 flex items-center justify-center p-2 sm:p-4 overflow-hidden bg-slate-950">
      <div id="drawStage" class="relative inline-block max-w-full max-h-full">
        <canvas id="drawBgCanvas" class="block max-w-full max-h-full rounded-lg shadow-2xl pointer-events-none"></canvas>
        <canvas id="drawCanvas" class="absolute inset-0 w-full h-full rounded-lg touch-none" style="touch-action:none;cursor:crosshair;"></canvas>
        <div id="drawTextOverlay" class="absolute inset-0 overflow-visible pointer-events-none"></div>
      </div>
    </div>

    <div class="px-3 sm:px-4 py-2.5 bg-slate-900 border-t border-slate-800 space-y-2.5 shrink-0" style="padding-bottom: max(0.75rem, env(safe-area-inset-bottom));">
      <!-- 工具列 -->
      <div class="max-w-xl mx-auto flex items-center gap-1.5 flex-wrap justify-center">
        <button type="button" data-draw-tool="pen" id="drawToolPen" class="draw-tool-btn touch-btn px-3 py-1.5 rounded-xl text-xs font-bold border border-cyan-400 bg-cyan-400 text-slate-900">畫筆</button>
        <button type="button" data-draw-tool="eraser" id="drawToolEraser" class="draw-tool-btn touch-btn px-3 py-1.5 rounded-xl text-xs font-bold border border-slate-600 bg-slate-800 text-slate-200">橡皮擦</button>
        <button type="button" data-draw-tool="text" id="drawToolText" class="draw-tool-btn touch-btn px-3 py-1.5 rounded-xl text-xs font-bold border border-slate-600 bg-slate-800 text-slate-200">文字批註</button>
        <button type="button" id="drawUndoBtn" class="touch-btn px-3 py-1.5 rounded-xl text-xs font-semibold border border-slate-600 bg-slate-800 text-slate-200">復原</button>
        <button type="button" id="drawClearBtn" class="touch-btn px-3 py-1.5 rounded-xl text-xs font-semibold border border-slate-600 bg-slate-800 text-rose-300">清除塗鴉</button>
      </div>

      <!-- 文字批註提示 -->
      <div id="drawTextRow" class="hidden max-w-xl mx-auto text-center">
        <p class="text-[11px] text-cyan-300/90">點擊照片新增文字框 → 直接在框內打字 → 可拖曳移動</p>
        <button type="button" id="drawTextCommitBtn" class="touch-btn mt-1.5 px-3 py-1 rounded-lg text-xs font-bold bg-slate-800 border border-cyan-500/50 text-cyan-300">完成目前文字框</button>
      </div>

      <!-- 筆色：色相滑桿 + 明度滑桿 + 取色器（可選任意色） -->
      <div id="drawColorRow" class="max-w-xl mx-auto space-y-1.5">
        <div class="flex items-center gap-2">
          <span class="text-[10px] text-slate-400 shrink-0 w-8">顏色</span>
          <span id="drawColorPreview" class="w-7 h-7 rounded-full border-2 border-white shadow shrink-0" style="background:#000000"></span>
          <input id="drawColorPicker" type="color" value="#000000" class="w-9 h-8 rounded cursor-pointer bg-transparent border-0 p-0 shrink-0" title="開啟完整色盤" />
          <span id="drawColorHex" class="text-[10px] font-mono text-slate-400 tabular-nums">#000000</span>
        </div>
        <div class="flex items-center gap-2">
          <span class="text-[10px] text-slate-400 shrink-0 w-8">色相</span>
          <input id="drawHueSlider" type="range" min="0" max="360" step="1" value="0" class="flex-1 h-2 rounded-lg cursor-pointer"
            style="background:linear-gradient(to right,#ff0000,#ffff00,#00ff00,#00ffff,#0000ff,#ff00ff,#ff0000);appearance:none;-webkit-appearance:none;border-radius:999px;" />
        </div>
        <div class="flex items-center gap-2">
          <span class="text-[10px] text-slate-400 shrink-0 w-8">明度</span>
          <input id="drawLightSlider" type="range" min="0" max="100" step="1" value="0" class="flex-1 h-1.5 rounded-lg bg-slate-700 cursor-pointer" />
          <span id="drawLightVal" class="text-[11px] font-bold text-cyan-300 tabular-nums w-9 text-right">0%</span>
        </div>
      </div>

      <!-- 粗細 -->
      <div class="max-w-xl mx-auto flex items-center gap-2">
        <span class="text-[10px] text-slate-400 shrink-0 w-8">粗細</span>
        <input id="drawBrushSize" type="range" min="4" max="80" step="2" value="16" class="flex-1 h-1.5 rounded-lg bg-slate-700 cursor-pointer" />
        <span id="drawBrushSizeVal" class="text-[11px] font-bold text-cyan-300 tabular-nums w-9 text-right">16</span>
      </div>

      <div class="max-w-xl mx-auto flex items-center gap-2">
        <button id="drawCancelBtn" type="button" class="touch-btn px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold border border-slate-700">取消</button>
        <button id="drawApplyBtn" type="button" class="touch-btn flex-1 py-2.5 px-4 rounded-xl bg-cyan-400 hover:bg-cyan-300 text-slate-900 text-sm font-bold shadow-sm">套用到此頁</button>
      </div>
    </div>
  </div>

  <!-- 自訂相簿瀏覽選擇視窗（手機：相簿風格格線，非系統檔案總管） -->
  <div id="galleryModal" class="hidden fixed inset-0 z-50 bg-white dark:bg-slate-950 flex flex-col">
    <!-- 頂部導覽 -->
    <div class="px-3 sm:px-4 h-12 sm:h-14 flex items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800 shrink-0 bg-white dark:bg-slate-950">
      <button id="galleryBackBtn" type="button" class="touch-btn w-10 h-10 rounded-full flex items-center justify-center text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800" aria-label="返回">
        <svg class="w-6 h-6" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" d="M15 19l-7-7 7-7" />
        </svg>
      </button>
      <div class="flex-1 min-w-0 text-center">
        <h2 class="text-base sm:text-lg font-bold text-slate-900 dark:text-white truncate">所有圖片</h2>
      </div>
      <button id="galleryAddMoreBtn" type="button" class="touch-btn px-2.5 py-1.5 rounded-lg text-indigo-600 dark:text-indigo-400 text-xs font-bold hover:bg-indigo-50 dark:hover:bg-indigo-950/50 shrink-0">
        加入
      </button>
    </div>

    <!-- 相簿格線 -->
    <div id="galleryScroll" class="flex-1 min-h-0 overflow-y-auto overscroll-contain bg-slate-50 dark:bg-slate-950">
      <div id="galleryGrid" class="grid grid-cols-3 gap-0.5 sm:gap-1 p-0.5 sm:p-1"></div>

      <!-- 空狀態 -->
      <div id="galleryEmpty" class="flex flex-col items-center justify-center px-6 py-16 text-center">
        <div class="w-16 h-16 rounded-2xl bg-indigo-50 dark:bg-indigo-950/50 text-indigo-500 flex items-center justify-center mb-4">
          <svg class="w-8 h-8" fill="none" stroke="currentColor" stroke-width="1.5" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
          </svg>
        </div>
        <p class="text-sm font-semibold text-slate-700 dark:text-slate-200">從相簿載入照片</p>
        <p class="text-xs text-slate-500 dark:text-slate-400 mt-1.5 max-w-xs">點擊下方按鈕選擇多張圖片，將以相簿格線預覽並勾選後再加入。</p>
        <button id="galleryEmptyPickBtn" type="button" class="touch-btn mt-5 inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold shadow-sm">
          <svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
          </svg>
          <span>選擇圖片</span>
        </button>
      </div>
    </div>

    <!-- 底部確認列 -->
    <div id="galleryFooter" class="hidden shrink-0 border-t border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md px-4 py-3" style="padding-bottom: max(0.75rem, env(safe-area-inset-bottom));">
      <div class="max-w-lg mx-auto flex items-center gap-3">
        <div class="min-w-0 flex-1">
          <p class="text-sm font-bold text-slate-900 dark:text-white">已選 <span id="gallerySelectedCount">0</span> 張</p>
          <p class="text-[11px] text-slate-500 dark:text-slate-400 truncate">點擊縮圖可取消或重新排序選取</p>
        </div>
        <button id="galleryConfirmBtn" type="button" disabled class="touch-btn shrink-0 px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:bg-slate-300 dark:disabled:bg-slate-700 disabled:text-slate-500 text-white text-sm font-bold shadow-sm transition-colors">
          確認加入
        </button>
      </div>
    </div>
  </div>

    <!-- 合併 PDF 單頁旋轉檢視視窗 -->
  <div id="pdfPagesModal" class="hidden fixed inset-0 z-50 bg-slate-950/95 backdrop-blur-sm flex flex-col">
    <div class="px-3.5 sm:px-4 py-3 bg-slate-900 border-b border-slate-800 flex items-center justify-between gap-2 shrink-0">
      <div class="min-w-0">
        <h3 class="text-sm sm:text-base font-bold text-white truncate">檢視與旋轉單頁 <span id="pdfPagesModalCount" class="font-semibold text-cyan-300"></span></h3>
        <p id="pdfPagesModalTitle" class="text-[11px] text-slate-400 truncate mt-0.5"></p>
      </div>
      <button id="closePdfPagesModalBtn" type="button" class="touch-btn w-9 h-9 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 flex items-center justify-center shrink-0" aria-label="關閉">
        <svg class="w-5 h-5" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" d="M6 18L18 6M6 6l12 12" />
        </svg>
      </button>
    </div>

    <div id="pdfPagesScroll" class="flex-1 min-h-0 overflow-y-auto overscroll-contain p-3 sm:p-5">
      <div id="pdfPagesGrid" class="max-w-5xl mx-auto grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3 sm:gap-4"></div>
    </div>

    <div class="px-4 py-3 bg-slate-900 border-t border-slate-800 shrink-0" style="padding-bottom: max(0.875rem, env(safe-area-inset-bottom));">
      <div class="max-w-md mx-auto flex items-center gap-2.5">
        <button id="pdfPagesResetAllBtn" type="button" title="點擊切換全部頁面角度：0° → 90° → 270°" class="touch-btn py-2.5 px-4 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold border border-slate-700">
          全部 0°
        </button>
        <button id="pdfPagesDoneBtn" type="button" class="touch-btn flex-1 py-2.5 px-4 rounded-xl bg-cyan-400 hover:bg-cyan-300 text-slate-900 text-sm font-bold shadow-sm">
          完成
        </button>
      </div>
    </div>
  </div>

  <!-- 合併 PDF 單頁貼上圖片編輯視窗 -->
  <div id="pdfPagePasteModal" class="hidden fixed inset-0 z-[55] bg-slate-950/95 backdrop-blur-sm flex flex-col">
    <div class="px-3.5 sm:px-4 py-2.5 bg-slate-900 border-b border-slate-800 flex items-center justify-between gap-2 shrink-0">
      <div class="min-w-0">
        <h3 class="text-sm sm:text-base font-bold text-white truncate">貼上圖片至此 PDF 頁面 <span id="pdfPastePageInfo" class="font-semibold text-cyan-300"></span></h3>
        <p id="pdfPasteFileInfo" class="text-[11px] text-slate-400 truncate mt-0.5">選擇檔案或直接貼上剪貼簿圖片，拖曳調整位置與大小</p>
      </div>
      <button id="closePdfPasteModalBtn" type="button" class="touch-btn w-9 h-9 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 flex items-center justify-center shrink-0" aria-label="關閉">
        <svg class="w-5 h-5" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" d="M6 18L18 6M6 6l12 12" />
        </svg>
      </button>
    </div>

    <div id="pdfPasteStageWrap" class="flex-1 min-h-0 flex items-center justify-center p-3 sm:p-5 overflow-hidden bg-slate-950 select-none">
      <div id="pdfPasteStage" class="relative inline-block shadow-2xl rounded-lg overflow-hidden bg-white">
        <img id="pdfPasteBgImg" src="" alt="PDF 頁面預覽" class="block max-w-full max-h-[62vh] object-contain pointer-events-none select-none" draggable="false" />
        <div id="pdfPasteOverlayLayer" class="absolute inset-0 overflow-hidden"></div>
      </div>
    </div>

    <div class="px-3.5 sm:px-4 py-3 bg-slate-900 border-t border-slate-800 space-y-2.5 shrink-0" style="padding-bottom: max(0.875rem, env(safe-area-inset-bottom));">
      <div id="pdfPasteEmojiPickerBar" class="hidden max-w-xl mx-auto p-2 rounded-xl bg-slate-950/95 border border-slate-800">
        <div id="pdfPasteEmojiList" class="flex flex-wrap items-center justify-center gap-1.5 max-h-44 overflow-y-auto overscroll-contain"></div>
      </div>

      <input id="pdfPasteImgInput" type="file" accept="image/*" class="sr-only-file" tabindex="-1" aria-hidden="true" />
      <div class="max-w-xl mx-auto flex flex-wrap items-center justify-center gap-2">
        <button id="pdfPastePickImgBtn" type="button" class="touch-btn px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-white border border-slate-600 text-xs font-bold inline-flex items-center gap-1.5 transition-colors">
          <svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
          </svg>
          <span>選擇圖片</span>
        </button>
        <button id="pdfPasteClipboardBtn" type="button" class="touch-btn px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-white border border-slate-600 text-xs font-bold inline-flex items-center gap-1.5 transition-colors">
          <svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" />
          </svg>
          <span>貼上剪貼簿圖片</span>
        </button>
        <button id="pdfPasteEmojiBtn" type="button" class="touch-btn px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-white border border-slate-600 text-xs font-bold inline-flex items-center gap-1.5 transition-colors">
          <span>Emoji</span>
        </button>
        <button id="pdfPasteRemoveSelectedBtn" type="button" class="hidden touch-btn px-3 py-1.5 rounded-xl bg-rose-950/70 hover:bg-rose-900 text-rose-300 border border-rose-700/60 text-xs font-semibold transition-colors">
          刪除選取圖片
        </button>
      </div>

      <div class="max-w-md mx-auto flex items-center gap-2.5">
        <button id="pdfPasteCancelBtn" type="button" class="touch-btn py-2.5 px-4 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold border border-slate-700">
          取消
        </button>
        <button id="pdfPasteApplyBtn" type="button" class="touch-btn flex-1 py-2.5 px-4 rounded-xl bg-cyan-400 hover:bg-cyan-300 text-slate-900 text-sm font-bold shadow-sm">
          套用到此頁
        </button>
      </div>
    </div>
  </div>

<!-- 離開網站確認視窗（手機返回鍵於主畫面時顯示） -->
  <div id="exitConfirmModal" class="hidden fixed inset-0 z-[60] bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4">
    <div class="bg-white dark:bg-slate-900 w-full max-w-sm rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-800 overflow-hidden animate-fade-in">
      <div class="px-5 pt-5 pb-2">
        <h3 class="text-base font-bold text-slate-900 dark:text-white text-center">Do you want to exit?</h3>
        <p class="text-xs text-slate-500 dark:text-slate-400 mt-2 text-center">是否要離開此網站？</p>
      </div>
      <div class="p-4 flex items-center gap-2.5">
        <button id="exitConfirmNoBtn" type="button" class="touch-btn flex-1 py-2.5 px-4 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-sm font-semibold transition-colors">
          No
        </button>
        <button id="exitConfirmYesBtn" type="button" class="touch-btn flex-1 py-2.5 px-4 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-sm font-bold shadow-sm transition-colors">
          Yes
        </button>
      </div>
    </div>
  </div>

  <script>
    (function () {
      var ver = window.__APP_VER__ || Date.now();
      var files = [
        'js/state.js',
        'js/camera.js',
        'js/ui-controls.js',
        'js/image-proc.js',
        'js/editors.js',
        'js/gallery-files.js',
        'js/export.js'
      ];
      function loadNext(i) {
        if (i >= files.length) return;
        var s = document.createElement('script');
        s.src = files[i] + '?v=' + encodeURIComponent(ver);
        s.async = false;
        s.onload = function () { loadNext(i + 1); };
        document.body.appendChild(s);
      }
      loadNext(0);
    })();
  </script>
</body>
</html>