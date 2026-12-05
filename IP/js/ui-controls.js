    // =========================================================================
    // 首頁上半部中/英文偵測（依學年自動設定 P4C_ / P4E_ 等）+ 作業類型快捷按鈕
    // =========================================================================
    const filenameZhShortcuts = document.getElementById('filenameZhShortcuts');
    const filenameEnShortcuts = document.getElementById('filenameEnShortcuts');
    const filenameMShortcuts = document.getElementById('filenameMShortcuts');
    const filenameRenShortcuts = document.getElementById('filenameRenShortcuts');
    const filenameKeShortcuts = document.getElementById('filenameKeShortcuts');
    const filenameSubShortcuts = document.getElementById('filenameSubShortcuts');
    let detectedFilenameLang = '科'; // 'C' | 'E' | 'M' | '人' | '科' | null

    // 顯示標籤 ↔ 內部代碼
    const filenameLangCycle = [
      { code: 'C', label: '中' },
      { code: 'E', label: '英' },
      { code: 'M', label: '數' },
      { code: '人', label: '人' },
      { code: '科', label: '科' }
    ];

    const filenameShortcutWraps = {
      C: filenameZhShortcuts,
      E: filenameEnShortcuts,
      M: filenameMShortcuts,
      '人': filenameRenShortcuts,
      '科': filenameKeShortcuts
    };

    // 作業類型 → sub / sub-sub / sub-sub-sub 選項設定
    // 1. dict, 中默, 寫工, 温工, 閱工, 小練筆, 補工, 科工：sub 為 1..9
    // 2. gb (v1u/v2u/v3u), 思訓, 小老工, 課工：sub-sub 為 1..10（換行顯示在 sub 下方）
    // 3. rstb (v1m/v2m/v3m)：sub-sub 為 1..8（換行顯示在 sub 下方）
    // 4. wb (v1w/v2w/v3w)：sub-sub 為 1..5（換行顯示在 sub 下方）
    // 5. proof (v1/v2/v3 -> v1_/v2_/v3_)：sub-sub 為 ex（同一行 `v1 v2 v3 - ex`）
    // 6. cloze：sub 為 ex，sub-sub-sub 為 1..5（同一行 `ex - 1 2 3 4 5`）
    const EN_VERSION_MAP = {
      gb: [
        { label: 'v1u', suffix: 'v1u' },
        { label: 'v2u', suffix: 'v2u' },
        { label: 'v3u', suffix: 'v3u' }
      ],
      rstb: [
        { label: 'v1m', suffix: 'v1m' },
        { label: 'v2m', suffix: 'v2m' },
        { label: 'v3m', suffix: 'v3m' }
      ],
      proof: [
        { label: 'v1', suffix: 'v1_' },
        { label: 'v2', suffix: 'v2_' },
        { label: 'v3', suffix: 'v3_' }
      ],
      wb: [
        { label: 'v1w', suffix: 'v1w' },
        { label: 'v2w', suffix: 'v2w' },
        { label: 'v3w', suffix: 'v3w' }
      ],
      cloze: [
        { label: 'ex', suffix: 'ex' }
      ]
    };

    const PROOF_SUB_OPTIONS = ['ex'];
    const NUM_1_5 = ['1', '2', '3', '4', '5'];
    const NUM_1_8 = ['1', '2', '3', '4', '5', '6', '7', '8'];
    const NUM_1_9 = ['1', '2', '3', '4', '5', '6', '7', '8', '9'];
    const NUM_1_10 = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10'];

    const SUB_1_9_LABELS = new Set(['dict', '中默', '寫工', '温工', '實工', '閱工', '小練筆', '補工', '普工', '科工']);
    const SUB_1_10_LABELS = new Set(['思訓', '小老工', '課工']);

    // Exam 狀態
    let examState = {
      lang: null,       // 'C' | 'E' | 'M' | '人' | '科'
      skill1: '',       // 'reading' | 'writing' | 'listening' | ''
      num1: '1',        // '1' | '2' | '3' | ''
      sub2: ''          // 'reading' | 'writing' | 'listening' | '1' | '2' | ''
    };

    function hideFilenameShortcuts() {
      Object.values(filenameShortcutWraps).forEach((el) => {
        if (el) el.classList.add('hidden');
      });
      if (filenameSubShortcuts) {
        filenameSubShortcuts.classList.add('hidden');
        filenameSubShortcuts.innerHTML = '';
      }
    }

    function syncLangCycleBtn(lang) {
      if (!filenameLangCycleBtn) return;
      const item = filenameLangCycle.find((x) => x.code === lang);
      filenameLangCycleBtn.textContent = item ? item.label : '科';
    }

    /** 從檔名解析英文作業類型（gb / rstb / proof / wb / cloze / dict / reader） */
    function getEnglishHomeworkTypeFromFilename(val) {
      const v = stripAllEndTags(val || '').trim().toLowerCase();
      const known = ['rstb', 'proof', 'cloze', 'reader', 'dict', 'gb', 'wb'];
      for (const t of known) {
        const re = new RegExp(`^[a-z]{1,2}\\d{1,2}e[_]?${t}(?:$|_|\\d)`, 'i');
        if (re.test(v)) return t;
      }
      return null;
    }

    /** 解析一般編號類作業（dict, 中默, 寫工, 温工, 閱工, 小練筆, 補工, 科工 -> 1..9；思訓, 小老工, 課工 -> 1..10） */
    function detectNumberedHwFromFilename(val) {
      const v = stripAllEndTags(val || '').trim();
      const m = v.match(/^([A-Za-z]{1,2}\d{1,2})([cCeEmM人科])_(.+)$/);
      if (!m) return null;
      const prefix = m[1];
      const rawLang = m[2];
      const lang = (rawLang === '人' || rawLang === '科') ? rawLang : rawLang.toUpperCase();
      const rest = m[3];

      for (const label of SUB_1_9_LABELS) {
        const re = new RegExp(`^${label}(?:_?(\\d+))?$`, 'i');
        const mm = rest.match(re);
        if (mm) {
          const num = (mm[1] && NUM_1_9.includes(mm[1])) ? mm[1] : '1';
          return { prefix, lang, label, options: NUM_1_9, activeNum: num, rowType: 'sub' };
        }
      }
      for (const label of SUB_1_10_LABELS) {
        const re = new RegExp(`^${label}(?:_?(\\d+))?$`, 'i');
        const mm = rest.match(re);
        if (mm) {
          const num = (mm[1] && NUM_1_10.includes(mm[1])) ? mm[1] : '1';
          return { prefix, lang, label, options: NUM_1_10, activeNum: num, rowType: 'subsub' };
        }
      }
      return null;
    }

    /** 檢查目前輸入是否為某科的 exam 模式 */
    function detectExamContextFromFilename(val) {
      const v = stripAllEndTags(val || '').trim();
      const m = v.match(/^([A-Za-z]{1,2}\d{1,2})([cCeEmM人科])_exam(.*)$/i);
      if (!m) return null;
      const rawLang = m[2];
      const normLang = (rawLang === '人' || rawLang === '科') ? rawLang : rawLang.toUpperCase();
      return { prefix: m[1], lang: normLang, tail: m[3] || '' };
    }

    function parseExamTail(lang, tail) {
      const raw = stripAllEndTags(tail || '').trim();
      if (lang === 'C' || lang === 'E') {
        const skills = lang === 'C' ? ['閱讀', '寫作', '聆聽'] : ['reading', 'writing', 'listening'];
        const normSkill = (s) => {
          const low = (s || '').toLowerCase();
          if (lang === 'C') {
            if (skills.includes(s)) return s;
            if (low === 'reading') return '閱讀';
            if (low === 'writing') return '寫作';
            if (low === 'listening') return '聆聽';
            return '';
          }
          return skills.includes(low) ? low : '';
        };
        let num1 = '';
        let skill1 = '';

        const tokens = raw.split('_').filter(Boolean);
        if (tokens.length > 0 && /^[123]/.test(tokens[0])) {
          num1 = tokens[0].charAt(0);
          const restFirst = normSkill(tokens[0].slice(1));
          if (restFirst) {
            skill1 = restFirst;
          } else if (tokens.length > 1 && normSkill(tokens[1])) {
            skill1 = normSkill(tokens[1]);
          }
        } else if (tokens.length > 0 && normSkill(tokens[0])) {
          skill1 = normSkill(tokens[0]);
          if (tokens.length > 1 && ['1', '2', '3'].includes(tokens[1])) {
            num1 = tokens[1];
          }
        }
        return { lang, skill1, num1, sub2: '' };
      }

      const t = raw.toLowerCase();
      if (lang === 'M') {
        const m = t.match(/^([123])(?:_([12]))?$/);
        if (m) {
          return { lang, skill1: '', num1: m[1], sub2: m[2] || '' };
        }
        return { lang, skill1: '', num1: '', sub2: '' };
      }

      if (lang === '人' || lang === '科') {
        const m = t.match(/^([123])$/);
        if (m) {
          return { lang, skill1: '', num1: m[1], sub2: '' };
        }
        return { lang, skill1: '', num1: '', sub2: '' };
      }

      return { lang, skill1: '', num1: '', sub2: '' };
    }

    function buildExamFilename(prefix, state) {
      const code = filenameLangCode(state.lang);
      const base = `${prefix}${code}_exam`;
      if (state.lang === 'C' || state.lang === 'E') {
        if (state.num1 && state.skill1) return `${base}${state.num1}_${state.skill1}`;
        if (state.num1) return `${base}${state.num1}`;
        if (state.skill1) return `${base}_${state.skill1}`;
        return base;
      }
      if (state.lang === 'M') {
        if (state.num1 && state.sub2) return `${base}${state.num1}_${state.sub2}`;
        if (state.num1) return `${base}${state.num1}`;
        return base;
      }
      if (state.lang === '人' || state.lang === '科') {
        if (state.num1) return `${base}${state.num1}`;
        return base;
      }
      return base;
    }

    function renderExamShortcuts(state) {
      if (!filenameSubShortcuts) return;
      const btnHtml = (group, val, label, isActive) => {
        const cls = isActive
          ? 'fn-exam-btn touch-btn px-2 py-1 rounded-lg border border-indigo-500 bg-indigo-600 text-[11px] font-semibold text-white'
          : 'fn-exam-btn touch-btn px-2 py-1 rounded-lg border border-slate-300 dark:border-slate-600 bg-slate-100 hover:bg-indigo-50 dark:bg-slate-800 dark:hover:bg-indigo-950/50 text-[11px] font-semibold text-slate-700 dark:text-slate-200';
        return `<button type="button" data-exam-group="${group}" data-exam-val="${val}" class="${cls}">${label}</button>`;
      };

      const sepHtml = `<span class="inline-flex items-center px-1 text-xs font-bold text-slate-400 dark:text-slate-500 select-none">-</span>`;
      const rows = [];
      if (state.lang === 'C' || state.lang === 'E') {
        const subBtns = ['1', '2', '3']
          .map((n) => btnHtml('num1', n, n, state.num1 === n))
          .join('');
        const skillList = state.lang === 'C'
          ? ['閱讀', '寫作', '聆聽']
          : ['reading', 'writing', 'listening'];
        const subSubBtns = skillList
          .map((s) => btnHtml('skill1', s, s, state.skill1 === s))
          .join('');
        rows.push(
          `<div class="flex flex-wrap items-center gap-1.5 justify-center">${subBtns}${sepHtml}${subSubBtns}</div>`
        );
      } else if (state.lang === 'M') {
        const subBtns = ['1', '2', '3']
          .map((n) => btnHtml('num1', n, n, state.num1 === n))
          .join('');
        const subSubBtns = ['1', '2']
          .map((n) => btnHtml('sub2', n, n, state.sub2 === n))
          .join('');
        rows.push(
          `<div class="flex flex-wrap items-center gap-1.5 justify-center">${subBtns}${sepHtml}${subSubBtns}</div>`
        );
      } else if (state.lang === '人' || state.lang === '科') {
        rows.push(
          `<div class="flex flex-wrap items-center gap-1.5 justify-center">${
            ['1', '2', '3']
              .map((n) => btnHtml('num1', n, n, state.num1 === n))
              .join('')
          }</div>`
        );
      }

      if (rows.length > 0) {
        filenameSubShortcuts.innerHTML = rows.join('');
        filenameSubShortcuts.classList.remove('hidden');
      } else {
        filenameSubShortcuts.classList.add('hidden');
        filenameSubShortcuts.innerHTML = '';
      }
    }

    function renderNumberedHwShortcuts(info) {
      if (!filenameSubShortcuts || !info) return;
      const btns = info.options
        .map((n) => {
          const active = info.activeNum === n;
          const cls = active
            ? 'fn-num-btn touch-btn px-2 py-1 rounded-lg border border-indigo-500 bg-indigo-600 text-[11px] font-semibold text-white'
            : 'fn-num-btn touch-btn px-2 py-1 rounded-lg border border-slate-300 dark:border-slate-600 bg-slate-100 hover:bg-indigo-50 dark:bg-slate-800 dark:hover:bg-indigo-950/50 text-[11px] font-semibold text-slate-700 dark:text-slate-200';
          return `<button type="button" data-num-val="${n}" class="${cls}">${n}</button>`;
        })
        .join('');
      filenameSubShortcuts.innerHTML = `<div class="flex flex-wrap items-center gap-1.5 justify-center">${btns}</div>`;
      filenameSubShortcuts.classList.remove('hidden');
    }

    function getEnSubConfig(hwType) {
      if (hwType === 'proof') {
        return { options: PROOF_SUB_OPTIONS, sameLine: true };
      }
      if (hwType === 'cloze') {
        return { options: NUM_1_5, sameLine: true };
      }
      if (hwType === 'gb') {
        return { options: NUM_1_10, sameLine: false };
      }
      if (hwType === 'rstb') {
        return { options: NUM_1_8, sameLine: false };
      }
      if (hwType === 'wb') {
        return { options: NUM_1_5, sameLine: false };
      }
      return null;
    }

    function parseEnSubState(val, hwType) {
      const clean = stripAllEndTags(val || '').toLowerCase();
      const options = EN_VERSION_MAP[hwType] || [];
      let activeVer = null;
      for (const opt of options) {
        const baseNoUnderscore = opt.suffix.replace(/^_+|_+$/g, '').toLowerCase();
        const re = new RegExp(`_${hwType}_?${baseNoUnderscore}(?:_|$|\\d)`, 'i');
        if (re.test(clean)) {
          activeVer = opt.suffix;
          break;
        }
      }
      if (!activeVer && options.length > 0) {
        activeVer = options[0].suffix;
      }

      const subCfg = getEnSubConfig(hwType);
      let activeSubSub = null;
      if (subCfg && subCfg.options.length > 0) {
        for (const item of subCfg.options) {
          const reSub = new RegExp(`_${hwType}_?[a-z0-9]+_${item}$`, 'i');
          if (reSub.test(clean)) {
            activeSubSub = item;
            break;
          }
        }
        if (!activeSubSub) {
          activeSubSub = subCfg.options[0];
        }
      }
      return { activeVer, activeSubSub };
    }

    function buildEnHwBase(prefix, hwType, verSuffix, subSubVal) {
      const verClean = (verSuffix || 'v1_').replace(/^_+|_+$/g, '');
      const subCfg = getEnSubConfig(hwType);
      if (subCfg && subCfg.options.length > 0) {
        const subVal = subSubVal || subCfg.options[0];
        return `${prefix}e_${hwType}_${verClean}_${subVal}`;
      }
      return `${prefix}e_${hwType}_${verClean}`;
    }

    function renderEnVersionShortcuts(hwType, activeSuffix, activeSubSub = null) {
      if (!filenameSubShortcuts) return;
      const options = EN_VERSION_MAP[hwType];
      if (!options || !options.length) {
        filenameSubShortcuts.classList.add('hidden');
        filenameSubShortcuts.innerHTML = '';
        return;
      }

      const chosenVer = activeSuffix || options[0].suffix;
      const verBtns = options
        .map((opt) => {
          const active = chosenVer === opt.suffix;
          const cls = active
            ? 'fn-ver-btn touch-btn px-2 py-1 rounded-lg border border-indigo-500 bg-indigo-600 text-[11px] font-semibold text-white'
            : 'fn-ver-btn touch-btn px-2 py-1 rounded-lg border border-slate-300 dark:border-slate-600 bg-slate-100 hover:bg-indigo-50 dark:bg-slate-800 dark:hover:bg-indigo-950/50 text-[11px] font-semibold text-slate-700 dark:text-slate-200';
          return `<button type="button" data-ver-suffix="${opt.suffix}" class="${cls}">${opt.label}</button>`;
        })
        .join('');

      const subCfg = getEnSubConfig(hwType);
      if (subCfg && subCfg.options.length > 0) {
        const chosenSub = activeSubSub || subCfg.options[0];
        const subSubBtns = subCfg.options
          .map((item) => {
            const active = chosenSub === item;
            const cls = active
              ? 'fn-subsub-btn touch-btn px-2 py-1 rounded-lg border border-indigo-500 bg-indigo-600 text-[11px] font-semibold text-white'
              : 'fn-subsub-btn touch-btn px-2 py-1 rounded-lg border border-slate-300 dark:border-slate-600 bg-slate-100 hover:bg-indigo-50 dark:bg-slate-800 dark:hover:bg-indigo-950/50 text-[11px] font-semibold text-slate-700 dark:text-slate-200';
            return `<button type="button" data-subsub-val="${item}" class="${cls}">${item}</button>`;
          })
          .join('');

        if (subCfg.sameLine) {
          const sepHtml = `<span class="inline-flex items-center px-1 text-xs font-bold text-slate-400 dark:text-slate-500 select-none">-</span>`;
          filenameSubShortcuts.innerHTML = `<div class="flex flex-wrap items-center gap-1.5 justify-center">${verBtns}${sepHtml}${subSubBtns}</div>`;
        } else {
          filenameSubShortcuts.innerHTML = [
            `<div class="flex flex-wrap items-center gap-1.5 justify-center">${verBtns}</div>`,
            `<div class="flex flex-wrap items-center gap-1.5 justify-center">${subSubBtns}</div>`
          ].join('');
        }
      } else {
        filenameSubShortcuts.innerHTML = `<div class="flex flex-wrap items-center gap-1.5 justify-center">${verBtns}</div>`;
      }
      filenameSubShortcuts.classList.remove('hidden');
    }

    function syncSubShortcutsFromInput() {
      if (!filenameSubShortcuts) return;
      const val = (pdfFilenameInput.value || '').trim();

      // 1. 優先檢查是否為 exam 模式
      const examCtx = detectExamContextFromFilename(val);
      if (examCtx) {
        examState = parseExamTail(examCtx.lang, examCtx.tail);
        renderExamShortcuts(examState);
        return;
      }

      // 2. 檢查一般編號類作業（dict, 中默, 寫工, 温工, 閱工, 小練筆, 補工, 科工, 思訓, 小老工, 課工）
      const numInfo = detectNumberedHwFromFilename(val);
      if (numInfo) {
        renderNumberedHwShortcuts(numInfo);
        return;
      }

      // 3. 英文作業版本後綴 (gb / rstb / proof / wb / cloze)
      const hwType = getEnglishHomeworkTypeFromFilename(val);
      if (!hwType || !EN_VERSION_MAP[hwType]) {
        filenameSubShortcuts.classList.add('hidden');
        filenameSubShortcuts.innerHTML = '';
        return;
      }
      const { activeVer, activeSubSub } = parseEnSubState(val, hwType);
      renderEnVersionShortcuts(hwType, activeVer, activeSubSub);
    }

    function applyEnVersionSuffix(suffix, overrideSubSub = null) {
      const val = (pdfFilenameInput.value || '').trim();
      const prefix = getTypedGradePrefix();
      const hwType = getEnglishHomeworkTypeFromFilename(val);
      if (!hwType || !EN_VERSION_MAP[hwType]) return;

      const subCfg = getEnSubConfig(hwType);
      const chosenSub = subCfg ? (overrideSubSub || subCfg.options[0]) : null;
      const endTag = getActiveEndTag();
      const base = buildEnHwBase(prefix, hwType, suffix, chosenSub);
      pdfFilenameInput.value = endTag ? `${base}_${endTag}` : base;
      filenameManuallyEdited = true;
      showFilenameShortcuts('E');
      highlightActiveMainShortcut('E', hwType);
      syncEndTagButtons();
      invalidatePdfCache();
      renderEnVersionShortcuts(hwType, suffix, chosenSub);
    }

    function applyEnSubSubOption(subSubVal) {
      const val = (pdfFilenameInput.value || '').trim();
      const prefix = getTypedGradePrefix();
      const hwType = getEnglishHomeworkTypeFromFilename(val);
      if (!hwType || !EN_VERSION_MAP[hwType]) return;

      const { activeVer } = parseEnSubState(val, hwType);
      const endTag = getActiveEndTag();
      const base = buildEnHwBase(prefix, hwType, activeVer, subSubVal);
      pdfFilenameInput.value = endTag ? `${base}_${endTag}` : base;
      filenameManuallyEdited = true;
      showFilenameShortcuts('E');
      highlightActiveMainShortcut('E', hwType);
      syncEndTagButtons();
      invalidatePdfCache();
      renderEnVersionShortcuts(hwType, activeVer, subSubVal);
    }

    function applyNumberedHwOption(numVal) {
      const val = (pdfFilenameInput.value || '').trim();
      const info = detectNumberedHwFromFilename(val);
      if (!info) return;
      const code = filenameLangCode(info.lang);
      const lab = filenameLabelForCode(info.label);
      const endTag = getActiveEndTag();
      const base = `${info.prefix}${code}_${lab}${numVal}`;
      pdfFilenameInput.value = endTag ? `${base}_${endTag}` : base;
      filenameManuallyEdited = true;
      showFilenameShortcuts(info.lang);
      highlightActiveMainShortcut(info.lang, info.label);
      renderNumberedHwShortcuts({ ...info, activeNum: numVal });
      syncEndTagButtons();
      invalidatePdfCache();
    }

    function highlightActiveMainShortcut(lang, label) {
      const wrap = filenameShortcutWraps[lang];
      if (!wrap) return;
      wrap.querySelectorAll('.fn-shortcut-btn').forEach((btn) => {
        const active = (btn.getAttribute('data-fn-label') || '').toLowerCase() === (label || '').toLowerCase();
        btn.className = active
          ? 'fn-shortcut-btn touch-btn px-2 py-1 rounded-lg border border-indigo-500 bg-indigo-600 text-[11px] font-semibold text-white'
          : 'fn-shortcut-btn touch-btn px-2 py-1 rounded-lg border border-slate-300 dark:border-slate-600 bg-slate-100 hover:bg-indigo-50 dark:bg-slate-800 dark:hover:bg-indigo-950/50 text-[11px] font-semibold text-slate-700 dark:text-slate-200';
      });
    }

    function getLeftmostShortcutLabel(lang) {
      const wrap = filenameShortcutWraps[lang];
      if (!wrap) return null;
      const firstBtn = wrap.querySelector('.fn-shortcut-btn[data-fn-label]');
      return firstBtn ? firstBtn.getAttribute('data-fn-label') : null;
    }

    function showFilenameShortcuts(lang) {
      detectedFilenameLang = lang;
      hideFilenameShortcuts();
      const wrap = filenameShortcutWraps[lang];
      if (wrap) wrap.classList.remove('hidden');
      syncLangCycleBtn(lang);
      syncSubShortcutsFromInput();
    }

    // 檔名前綴：優先使用輸入框已輸入的年級（如 P4 / P5），否則用系統學年
    function getTypedGradePrefix() {
      const val = (pdfFilenameInput.value || '').trim();
      const m = val.match(/^([A-Za-z]{1,2}\d{1,2})/);
      return m ? m[1] : gradePrefix;
    }

    /** 科目代碼寫入檔名時一律小寫（C/E/M → c/e/m），人／科維持原樣 */
    function filenameLangCode(lang) {
      if (lang === 'C' || lang === 'E' || lang === 'M') return lang.toLowerCase();
      return lang;
    }

    /** 英文標籤轉小寫；中文等維持原樣 */
    function filenameLabelForCode(label) {
      if (!label) return '';
      if (/^[\x00-\x7F]+$/.test(label)) return label.toLowerCase();
      return label;
    }

    function applyFilenameShortcut(lang, label) {
      const prefix = getTypedGradePrefix();
      const code = filenameLangCode(lang);
      const lab = filenameLabelForCode(label);
      const endTag = getActiveEndTag();

      if (lab === 'exam') {
        if (lang === 'C') {
          examState = { lang, skill1: '閱讀', num1: '1', sub2: '' };
        } else if (lang === 'E') {
          examState = { lang, skill1: 'reading', num1: '1', sub2: '' };
        } else if (lang === 'M') {
          examState = { lang, skill1: '', num1: '1', sub2: '1' };
        } else {
          examState = { lang, skill1: '', num1: '1', sub2: '' };
        }
        const examBase = buildExamFilename(prefix, examState).replace(/_+$/g, '');
        pdfFilenameInput.value = endTag ? `${examBase}_${endTag}` : examBase;
        filenameManuallyEdited = true;
        showFilenameShortcuts(lang);
        highlightActiveMainShortcut(lang, label);
        renderExamShortcuts(examState);
        syncEndTagButtons();
        invalidatePdfCache();
        return;
      }

      if (lang === 'E' && EN_VERSION_MAP[lab]) {
        const firstVer = EN_VERSION_MAP[lab][0].suffix;
        const subCfg = getEnSubConfig(lab);
        const firstSubSub = subCfg ? subCfg.options[0] : null;
        const base = buildEnHwBase(prefix, lab, firstVer, firstSubSub);
        pdfFilenameInput.value = endTag ? `${base}_${endTag}` : base;
        filenameManuallyEdited = true;
        showFilenameShortcuts('E');
        highlightActiveMainShortcut('E', label);
        renderEnVersionShortcuts(lab, firstVer, firstSubSub);
        syncEndTagButtons();
        invalidatePdfCache();
        return;
      }

      if (SUB_1_9_LABELS.has(label) || SUB_1_9_LABELS.has(lab)) {
        const base = `${prefix}${code}_${lab}1`;
        pdfFilenameInput.value = endTag ? `${base}_${endTag}` : base;
        filenameManuallyEdited = true;
        showFilenameShortcuts(lang);
        highlightActiveMainShortcut(lang, label);
        renderNumberedHwShortcuts({ prefix, lang, label, options: NUM_1_9, activeNum: '1', rowType: 'sub' });
        syncEndTagButtons();
        invalidatePdfCache();
        return;
      }

      if (SUB_1_10_LABELS.has(label) || SUB_1_10_LABELS.has(lab)) {
        const base = `${prefix}${code}_${lab}1`;
        pdfFilenameInput.value = endTag ? `${base}_${endTag}` : base;
        filenameManuallyEdited = true;
        showFilenameShortcuts(lang);
        highlightActiveMainShortcut(lang, label);
        renderNumberedHwShortcuts({ prefix, lang, label, options: NUM_1_10, activeNum: '1', rowType: 'subsub' });
        syncEndTagButtons();
        invalidatePdfCache();
        return;
      }

      const rawBuilt = `${prefix}${code}_${lab}`.replace(/_+$/g, '');
      pdfFilenameInput.value = endTag ? `${rawBuilt}_${endTag}` : rawBuilt;
      filenameManuallyEdited = true;
      showFilenameShortcuts(lang);
      highlightActiveMainShortcut(lang, label);
      syncEndTagButtons();
      invalidatePdfCache();
    }

    function setFilenameLang(lang, keepSuffix) {
      const prefix = getTypedGradePrefix();
      const endTag = getActiveEndTag();
      const leftmostLabel = getLeftmostShortcutLabel(lang);
      filenameManuallyEdited = true;
      showFilenameShortcuts(lang);
      if (leftmostLabel) {
        applyFilenameShortcut(lang, leftmostLabel);
      } else {
        const code = filenameLangCode(lang);
        pdfFilenameInput.value = endTag ? `${prefix}${code}_${endTag}` : `${prefix}${code}_`;
        syncEndTagButtons();
        invalidatePdfCache();
      }
    }

    // 統一委派：各組快捷列
    Object.entries(filenameShortcutWraps).forEach(([lang, wrap]) => {
      if (!wrap) return;
      wrap.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-fn-label]');
        if (!btn) return;
        e.preventDefault();
        e.stopPropagation();
        applyFilenameShortcut(lang, btn.getAttribute('data-fn-label'));
      });
    });

    // 細分快捷列點擊（一般編號按鈕 + 英文作業版本後綴 + sub-sub 選項 + 各科 exam 細分按鈕）
    if (filenameSubShortcuts) {
      filenameSubShortcuts.addEventListener('click', (e) => {
        const numBtn = e.target.closest('[data-num-val]');
        if (numBtn) {
          e.preventDefault();
          e.stopPropagation();
          applyNumberedHwOption(numBtn.getAttribute('data-num-val'));
          return;
        }

        const subSubBtn = e.target.closest('[data-subsub-val]');
        if (subSubBtn) {
          e.preventDefault();
          e.stopPropagation();
          applyEnSubSubOption(subSubBtn.getAttribute('data-subsub-val'));
          return;
        }

        const verBtn = e.target.closest('[data-ver-suffix]');
        if (verBtn) {
          e.preventDefault();
          e.stopPropagation();
          applyEnVersionSuffix(verBtn.getAttribute('data-ver-suffix'));
          return;
        }

        const examBtn = e.target.closest('[data-exam-group]');
        if (examBtn) {
          e.preventDefault();
          e.stopPropagation();
          const group = examBtn.getAttribute('data-exam-group');
          const val = examBtn.getAttribute('data-exam-val');
          const prefix = getTypedGradePrefix();
          const currentCtx = detectExamContextFromFilename(pdfFilenameInput.value);
          const lang = (currentCtx && currentCtx.lang) || examState.lang || detectedFilenameLang || 'C';

          examState.lang = lang;
          if (group === 'skill1') {
            examState.skill1 = examState.skill1 === val ? '' : val;
          } else if (group === 'num1') {
            examState.num1 = examState.num1 === val ? '' : val;
          } else if (group === 'sub2') {
            examState.sub2 = examState.sub2 === val ? '' : val;
          }

          const endTag = getActiveEndTag();
          const examBase = buildExamFilename(prefix, examState).replace(/_+$/g, '');
          pdfFilenameInput.value = endTag ? `${examBase}_${endTag}` : examBase;
          filenameManuallyEdited = true;
          highlightActiveMainShortcut(lang, 'exam');
          renderExamShortcuts(examState);
          syncEndTagButtons();
          invalidatePdfCache();
        }
      });
    }

    // Fill / Ans 互斥結尾標籤（不可同時存在於檔名中，且永遠置於最後）
    const appendFillBtn = document.getElementById('appendFillBtn');
    const appendAnsBtn = document.getElementById('appendAnsBtn');

    function extractAllEndTags(val) {
      const matches = (val || '').match(/_(fill|ans)(?=$|[^a-zA-Z])/gi) || [];
      if (!matches.length) return null;
      const last = matches[matches.length - 1].slice(1).toLowerCase();
      return last === 'ans' ? 'Ans' : 'Fill';
    }

    function stripAllEndTags(val) {
      return (val || '')
        .replace(/\.pdf$/i, '')
        .replace(/_(fill|ans)(?=$|[^a-zA-Z])/gi, '')
        .replace(/__+/g, '_')
        .replace(/_+$/g, '');
    }

    function getActiveEndTag() {
      const val = ((pdfFilenameInput && pdfFilenameInput.value) || '').trim();
      return extractAllEndTags(val); // 'Fill' | 'Ans' | null（兩者皆可取消選取）
    }

    function syncEndTagButtons() {
      const val = ((pdfFilenameInput && pdfFilenameInput.value) || '').trim();
      const found = extractAllEndTags(val);
      const hasFill = found === 'Fill';
      const hasAns = found === 'Ans';
      const baseCls = 'fn-end-tag-btn touch-btn min-h-[34px] px-3 py-1 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-100 hover:bg-indigo-50 dark:bg-slate-800 dark:hover:bg-indigo-950/50 text-slate-700 dark:text-slate-200 text-xs sm:text-sm font-bold shadow-xs transition-all';
      const activeCls = 'fn-end-tag-btn touch-btn min-h-[34px] px-3 py-1 rounded-xl border border-indigo-500 bg-indigo-600 text-white text-xs sm:text-sm font-bold shadow-sm transition-all';
      if (appendFillBtn) appendFillBtn.className = hasFill ? activeCls : baseCls;
      if (appendAnsBtn) appendAnsBtn.className = hasAns ? activeCls : baseCls;
    }

    /**
     * 正規化檔名中的 _Fill / _Ans：
     * - 移除檔名中間或重複的 _fill / _ans
     * - 若指定 forcedTag（如按 Fill / Ans 按鈕），則使用 forcedTag 並置於最後
     * - 若未指定 forcedTag（如失焦 blur / 按輸出按鈕），若原本含有 _fill 或 _ans 則移到最後並去重
     */
    function normalizeFilenameEndTag(forcedTag = null) {
      if (!pdfFilenameInput) return;
      const raw = (pdfFilenameInput.value || defaultFilePrefix).trim();
      const existingTag = extractAllEndTags(raw);
      const tagToUse = forcedTag || existingTag;
      const cleanBase = stripAllEndTags(raw) || defaultFilePrefix.replace(/_+$/g, '');
      const nextVal = tagToUse ? `${cleanBase}_${tagToUse}` : cleanBase;
      if (pdfFilenameInput.value !== nextVal) {
        pdfFilenameInput.value = nextVal;
      }
      syncEndTagButtons();
      invalidatePdfCache();
    }

    function applyFilenameEndTag(tag) {
      if (!pdfFilenameInput) return;
      const raw = (pdfFilenameInput.value || defaultFilePrefix).trim();
      const currentTag = extractAllEndTags(raw);
      const cleanBase = stripAllEndTags(raw) || defaultFilePrefix.replace(/_+$/g, '');
      // 若點擊已選取的 Fill 或 Ans，則取消選取（兩者皆不選，移除結尾標籤）
      if (currentTag === tag) {
        pdfFilenameInput.value = cleanBase;
        syncEndTagButtons();
        invalidatePdfCache();
      } else {
        normalizeFilenameEndTag(tag);
      }
      filenameManuallyEdited = true;
    }

    /** 強制把游標定位在結尾 _Fill / _Ans 之前；若無 _Fill / _Ans，則定位在檔名最末端 */
    function placeCursorBeforeEndTag() {
      if (!pdfFilenameInput) return;
      if (document.activeElement !== pdfFilenameInput) return;
      const val = pdfFilenameInput.value || '';
      const m = val.match(/_(fill|ans)$/i);
      const targetPos = m ? (val.length - m[0].length) : val.length;
      try {
        pdfFilenameInput.setSelectionRange(targetPos, targetPos);
      } catch (_) {}
    }

    /** 即時修正在 _Fill / _Ans 後方輸入的文字，將其搬移到 _Fill / _Ans 之前並把游標留在 _Fill / _Ans 正前方 */
    function enforceInputBeforeEndTag() {
      if (!pdfFilenameInput) return;
      const val = pdfFilenameInput.value || '';
      const m = val.match(/^(.*?)(_(?:fill|ans))(.+)$/i);
      if (m) {
        const before = m[1];
        const tag = m[2].toLowerCase() === '_ans' ? '_Ans' : '_Fill';
        const typedAfter = m[3];
        const newBase = `${before}${typedAfter}`;
        const newVal = `${newBase}${tag}`;
        pdfFilenameInput.value = newVal;
        if (document.activeElement === pdfFilenameInput) {
          try {
            pdfFilenameInput.setSelectionRange(newBase.length, newBase.length);
          } catch (_) {}
        }
        return;
      }
      placeCursorBeforeEndTag();
    }

    if (pdfFilenameInput) {
      pdfFilenameInput.addEventListener('focus', () => {
        placeCursorBeforeEndTag();
        setTimeout(placeCursorBeforeEndTag, 0);
        setTimeout(placeCursorBeforeEndTag, 60);
      });
      pdfFilenameInput.addEventListener('click', () => {
        placeCursorBeforeEndTag();
        setTimeout(placeCursorBeforeEndTag, 0);
      });
      pdfFilenameInput.addEventListener('touchend', () => {
        setTimeout(placeCursorBeforeEndTag, 0);
        setTimeout(placeCursorBeforeEndTag, 50);
      });
      pdfFilenameInput.addEventListener('blur', () => {
        normalizeFilenameEndTag(null);
      });
    }

    if (appendFillBtn) {
      appendFillBtn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        applyFilenameEndTag('Fill');
      });
    }

    if (appendAnsBtn) {
      appendAnsBtn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        applyFilenameEndTag('Ans');
      });
    }

    // 抄（先正規化檔名並將中間 _Fill/_Ans 移至結尾，複製時移除 .pdf 與 _Fill / _Ans，並保留 _blank）
    const copyFilenameBtn = document.getElementById('copyFilenameBtn');
    if (copyFilenameBtn) {
      copyFilenameBtn.addEventListener('click', async (e) => {
        e.preventDefault();
        e.stopPropagation();
        normalizeFilenameEndTag(null);
        const rawName = (typeof getSanitizedFilename === 'function')
          ? getSanitizedFilename()
          : ((pdfFilenameInput && pdfFilenameInput.value) || defaultFilePrefix).trim().replace(/[<>:"/\|?*]+/g, '-');
        const cleanedBase = stripAllEndTags(rawName);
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
          const normalClass = 'touch-btn min-h-[34px] px-3.5 py-1 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-sm font-bold shadow-xs transition-all';
          const activeClass = 'touch-btn min-h-[34px] px-3.5 py-1 rounded-xl border border-emerald-600 bg-emerald-600 text-white text-sm font-bold shadow-sm transition-all';
          copyFilenameBtn.textContent = '已抄';
          copyFilenameBtn.className = activeClass;
          if (copyFilenameBtn._resetTimer) clearTimeout(copyFilenameBtn._resetTimer);
          copyFilenameBtn._resetTimer = setTimeout(() => {
            copyFilenameBtn.textContent = '抄';
            copyFilenameBtn.className = normalClass;
          }, 1200);
          showStatus(`已複製檔名：${fullFilename}`, 'success');
        } else {
          showStatus(`複製失敗：${fullFilename}`, 'error');
        }
      });
    }

    // 中 / 英 / 數 / 人 / 科 循環切換
    if (filenameLangCycleBtn) {
      filenameLangCycleBtn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        const cur = detectedFilenameLang || '科';
        const idx = filenameLangCycle.findIndex((x) => x.code === cur);
        const next = filenameLangCycle[(idx + 1) % filenameLangCycle.length];
        setFilenameLang(next.code, false);
      });
    }

    async function detectFirstLineLanguage(dataUrl) {
      if (typeof Tesseract === 'undefined') return;
      if (filenameManuallyEdited) return;

      hideFilenameShortcuts();

      try {
        const img = await loadImageElement(dataUrl);
        const cropH = Math.max(80, Math.round(img.naturalHeight * 0.55));
        const scale = Math.min(1, 1000 / img.naturalWidth);
        const cw = Math.max(100, Math.round(img.naturalWidth * scale));
        const ch = Math.max(80, Math.round(cropH * scale));

        const canvas = document.createElement('canvas');
        canvas.width = cw;
        canvas.height = ch;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, img.naturalWidth, cropH, 0, 0, cw, ch);

        const result = await Tesseract.recognize(canvas, 'chi_tra+eng');
        canvas.width = 0;
        canvas.height = 0;

        if (filenameManuallyEdited) {
          return;
        }

        const rawText = (result && result.data && result.data.text) ? result.data.text : '';

        const enWords = rawText.match(/[A-Za-z]{3,}/g) || [];
        const enLetterCount = enWords.reduce((sum, w) => sum + w.length, 0);
        const zhChars = rawText.match(/[一-鿿]/g) || [];
        const zhCount = zhChars.length;

        const currentVal = pdfFilenameInput.value.trim();
        const endTag = getActiveEndTag();
        // 接受 P4科_ / P4科_Fill / P4科_Ans 等預設前綴
        const defaultPrefixRegex = new RegExp(`^${gradePrefix}[xXcCeE科]_(?:Fill|Ans)?$`, 'i');
        const isDefaultPrefix = currentVal === '' || defaultPrefixRegex.test(currentVal);

        if (isDefaultPrefix) {
          if (enWords.length >= 3 && enLetterCount >= zhCount * 2) {
            const firstEn = getLeftmostShortcutLabel('E') || 'dict';
            applyFilenameShortcut('E', firstEn);
            filenameManuallyEdited = false;
          } else if (zhCount >= 3 && zhCount * 2 > enLetterCount) {
            const firstZh = getLeftmostShortcutLabel('C') || '中默';
            applyFilenameShortcut('C', firstZh);
            filenameManuallyEdited = false;
          } else if (enLetterCount > zhCount) {
            const firstEn = getLeftmostShortcutLabel('E') || 'dict';
            applyFilenameShortcut('E', firstEn);
            filenameManuallyEdited = false;
          } else if (zhCount > 0) {
            const firstZh = getLeftmostShortcutLabel('C') || '中默';
            applyFilenameShortcut('C', firstZh);
            filenameManuallyEdited = false;
          } else {
            hideFilenameShortcuts();
          }
        } else {
        }
      } catch (err) {
        console.warn('語言偵測失敗:', err);
      }
    }

    function syncFilenameShortcutsFromInput() {
      const val = (pdfFilenameInput.value || '').trim();
      // 第 3 個字元（索引 2）：P4C… / P4E… / P4M… / P4人… / P4科…
      if (val.length < 3) {
        hideFilenameShortcuts();
        syncLangCycleBtn('科');
        return;
      }
      const ch = val.charAt(2);
      const upper = ch.toUpperCase();
      if (upper === 'C') {
        showFilenameShortcuts('C');
      } else if (upper === 'E') {
        showFilenameShortcuts('E');
      } else if (upper === 'M') {
        showFilenameShortcuts('M');
      } else if (ch === '人') {
        showFilenameShortcuts('人');
      } else if (ch === '科') {
        showFilenameShortcuts('科');
      } else {
        hideFilenameShortcuts();
      }
    }

    pdfFilenameInput.addEventListener('input', () => {
      filenameManuallyEdited = true;
      enforceInputBeforeEndTag();
      syncFilenameShortcutsFromInput();
      syncEndTagButtons();
      invalidatePdfCache();
    });

    // =========================================================================
    // 主框精簡控制列：頁碼、裁切、黑白/原圖、方向/邊距/縮放/畫質、亮度/銳利度
    // =========================================================================
    function syncPageNumberUI() {
      pageNumberToggle.setAttribute('aria-checked', String(showPageNumbers));
      pageNumberToggle.className = showPageNumbers
        ? 'touch-btn px-2.5 py-1 rounded-xl border border-emerald-600 bg-emerald-600 text-xs font-semibold text-white transition-all shrink-0'
        : 'touch-btn px-2.5 py-1 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 text-xs font-semibold text-slate-500 dark:text-slate-400 transition-all shrink-0';
    }

    pageNumberToggle.addEventListener('click', (e) => {
      e.stopPropagation();
      showPageNumbers = !showPageNumbers;
      syncPageNumberUI();
      invalidatePdfCache();
      renderGrid();
    });

    function syncAutoCropUI() {
      autoCropToggle.setAttribute('aria-checked', String(autoCropEnabled));
      autoCropToggle.className = autoCropEnabled
        ? 'touch-btn px-2.5 py-1 rounded-xl border border-emerald-600 bg-emerald-600 text-xs font-semibold text-white transition-all shrink-0'
        : 'touch-btn px-2.5 py-1 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 text-xs font-semibold text-slate-500 dark:text-slate-400 transition-all shrink-0';
    }

    autoCropToggle.addEventListener('click', (e) => {
      e.stopPropagation();
      autoCropEnabled = !autoCropEnabled;
      syncAutoCropUI();
    });

    function syncPerspectiveUI() {
      if (!perspectiveToggle) return;
      perspectiveToggle.setAttribute('aria-checked', String(perspectiveCorrectEnabled));
      perspectiveToggle.className = perspectiveCorrectEnabled
        ? 'touch-btn px-2.5 py-1 rounded-xl border border-emerald-600 bg-emerald-600 text-xs font-semibold text-white transition-all shrink-0'
        : 'touch-btn px-2.5 py-1 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 text-xs font-semibold text-slate-500 dark:text-slate-400 transition-all shrink-0';
    }

    if (perspectiveToggle) {
      perspectiveToggle.addEventListener('click', (e) => {
        e.stopPropagation();
        perspectiveCorrectEnabled = !perspectiveCorrectEnabled;
        syncPerspectiveUI();
        showStatus(
          perspectiveCorrectEnabled
            ? '已開啟透視校正（自動或手動 4 角拉正斜拍照片）'
            : '已關閉透視校正（僅使用平行矩形裁切）',
          'info'
        );
      });
      syncPerspectiveUI();
    }

    function syncFarFocusUI() {
      if (!farFocusToggle) return;
      farFocusToggle.setAttribute('aria-checked', String(farFocusEnabled));
      farFocusToggle.className = farFocusEnabled
        ? 'touch-btn px-2.5 py-1 rounded-xl border border-emerald-600 bg-emerald-600 text-xs font-semibold text-white transition-all shrink-0'
        : 'touch-btn px-2.5 py-1 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 text-xs font-semibold text-slate-500 dark:text-slate-400 transition-all shrink-0';
    }

    if (farFocusToggle) {
      farFocusToggle.addEventListener('click', (e) => {
        e.stopPropagation();
        farFocusEnabled = !farFocusEnabled;
        syncFarFocusUI();
        showStatus(farFocusEnabled ? '已開啟自動遠焦（連拍會對準遠處文字）' : '已關閉自動遠焦', 'info');
      });
      syncFarFocusUI();
    }

    const globalFilterCycle = ['color_bw', 'color', 'none', 'bw'];
    const globalFilterLabels = { color_bw: '彩黑', color: '彩圖', none: '原圖', bw: '黑白' };

    function syncFilterButtonUI() {
      cycleFilterBtn.textContent = globalFilterLabels[globalScanFilter] || '黑白';
      // 黑白／原圖／彩圖不使用高亮樣式
      cycleFilterBtn.className = 'touch-btn px-2.5 py-1 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold transition-all shrink-0';
    }

    cycleFilterBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      const idx = globalFilterCycle.indexOf(globalScanFilter);
      const nextFilter = globalFilterCycle[(idx + 1) % globalFilterCycle.length];
      reprocessAllImages(nextFilter);
    });

    const paperSizeOptions = [
      { value: 'a4', label: 'A4' },
      { value: 'f4', label: 'F4' },
      { value: 'fit', label: 'Fit' }
    ];

    function syncCycleButtonsUI() {
      const isFit = pageSizeSelect.value === 'fit';

      const isPortrait = selectedOrientation === 'portrait';
      cycleOrientationText.textContent = isPortrait ? '直向' : '橫向';
      cycleOrientationIcon.className = isPortrait
        ? 'w-2.5 h-3.5 border-[1.5px] border-current rounded-[2px] inline-block'
        : 'w-3.5 h-2.5 border-[1.5px] border-current rounded-[2px] inline-block';

      const marginObj = marginOptions.find((m) => m.value === selectedMargin) || marginOptions[0];
      cycleMarginBtn.textContent = marginObj.label;

      cycleFitBtn.textContent = selectedImageFit === 'contain' ? '(不裁切)' : '(填滿)';

      const qualObj = qualityOptions.find((q) => q.value === selectedQuality) || qualityOptions[0];
      cycleQualityBtn.textContent = qualObj.label;

      const paperObj = paperSizeOptions.find((p) => p.value === pageSizeSelect.value) || paperSizeOptions[0];
      if (typeof cyclePaperBtn !== 'undefined' && cyclePaperBtn) {
        cyclePaperBtn.textContent = paperObj.label;
      }

      cycleOrientationBtn.classList.toggle('hidden', isFit);
      cycleMarginBtn.classList.toggle('hidden', isFit);
      cycleFitBtn.classList.toggle('hidden', isFit);
    }

    cycleOrientationBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      selectedOrientation = selectedOrientation === 'portrait' ? 'landscape' : 'portrait';
      syncCycleButtonsUI();
    syncEndTagButtons();
      invalidatePdfCache();
    });

    cycleMarginBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      const idx = marginOptions.findIndex((m) => m.value === selectedMargin);
      selectedMargin = marginOptions[(idx + 1) % marginOptions.length].value;
      syncCycleButtonsUI();
      invalidatePdfCache();
    });

    cycleFitBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      selectedImageFit = selectedImageFit === 'contain' ? 'cover' : 'contain';
      syncCycleButtonsUI();
      invalidatePdfCache();
    });

    cycleQualityBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      const idx = qualityOptions.findIndex((q) => q.value === selectedQuality);
      selectedQuality = qualityOptions[(idx + 1) % qualityOptions.length].value;
      syncCycleButtonsUI();
      invalidatePdfCache();
    });

    const cyclePaperBtn = document.getElementById('cyclePaperBtn');
    if (cyclePaperBtn) {
      cyclePaperBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        const idx = paperSizeOptions.findIndex((p) => p.value === pageSizeSelect.value);
        const next = paperSizeOptions[(idx + 1) % paperSizeOptions.length].value;
        pageSizeSelect.value = next;
        syncCycleButtonsUI();
        invalidatePdfCache();
      });
    }

    function syncAdjustLabels() {
      brightnessVal.textContent = globalBrightness > 0 ? `+${globalBrightness}%` : `${globalBrightness}%`;
      sharpnessVal.textContent = `${globalSharpness}%`;
    }

    async function reprocessAllImages(overrideFilter = null) {
      if (overrideFilter !== null) {
        globalScanFilter = overrideFilter;
        syncFilterButtonUI();
      }

      if (images.length === 0) return;

      showStatus(`正在更新全部 ${images.length} 張圖片...`, 'info');

      for (let i = 0; i < images.length; i++) {
        const item = images[i];
        if (overrideFilter !== null && !item.scanFilterCustom) {
          item.scanFilter = overrideFilter;
        }
        const mode = item.scanFilter || globalScanFilter;
        try {
          const imgEl = await loadImageElement(item.originalDataUrl);
          const overlayEl = item.drawOverlayDataUrl ? await loadImageElement(item.drawOverlayDataUrl) : null;
          const processed = processImageWithRectAndFilter(
            imgEl,
            item.cropRect,
            mode,
            globalBrightness + (item.brightnessOffset || 0),
            globalSharpness,
            getTextBrightnessOffset(),
            overlayEl,
            item.cropQuad || null
          );
          if (processed) {
            item.dataUrl = processed.dataUrl;
            item.width = processed.width;
            item.height = processed.height;
          } else {
            item.dataUrl = item.originalDataUrl;
            item.width = imgEl.naturalWidth;
            item.height = imgEl.naturalHeight;
          }
        } catch (err) {
          console.error('套用畫面調整失敗:', err);
        }
      }

      invalidatePdfCache();
      renderGrid();
      showStatus(`已更新全部 ${images.length} 張圖片（${filterLabelMap[globalScanFilter]}，亮度 ${brightnessVal.textContent}，銳利度 ${globalSharpness}%）。`, 'success');
    }

    
    const cycleTextBrightBtn = document.getElementById('cycleTextBrightBtn');
    function syncTextBrightBtn() {
      if (!cycleTextBrightBtn) return;
      const labelMap = { text12: '文', full: '全', text28: '深' };
      cycleTextBrightBtn.textContent = labelMap[textBrightMode] || '文';
      // 與黑白鈕相同：不高亮
      cycleTextBrightBtn.className = 'touch-btn px-2.5 py-1 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold transition-all shrink-0';
    }
    if (cycleTextBrightBtn) {
      cycleTextBrightBtn.addEventListener('click', () => {
        const order = ['text12', 'full', 'text28'];
        const nextIdx = (order.indexOf(textBrightMode) + 1) % order.length;
        textBrightMode = order[nextIdx];
        syncTextBrightBtn();
        if (images.length > 0) reprocessAllImages();
        const msgMap = {
          text12: '文模式：文字區亮度比設定低 12%（其餘區域維持設定亮度）。',
          full: '全模式：整圖所有區域使用同一設定亮度。',
          text28: '深模式：文字區亮度比設定低 28%（其餘區域維持設定亮度）。'
        };
        showStatus(msgMap[textBrightMode], 'info');
      });
      syncTextBrightBtn();
    }

brightnessSlider.addEventListener('input', () => {
      globalBrightness = Number(brightnessSlider.value);
      syncAdjustLabels();
    });
    brightnessSlider.addEventListener('change', () => {
      reprocessAllImages(null);
    });

    sharpnessSlider.addEventListener('input', () => {
      globalSharpness = Number(sharpnessSlider.value);
      syncAdjustLabels();
    });
    sharpnessSlider.addEventListener('change', () => {
      reprocessAllImages(null);
    });

    resetAdjustBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      globalBrightness = 12;
      globalSharpness = 43;
      brightnessSlider.value = 12;
      sharpnessSlider.value = 43;
      syncAdjustLabels();
      reprocessAllImages(null);
    });

    syncPageNumberUI();
    syncAutoCropUI();
    syncFilterButtonUI();
    syncAdjustLabels();
    syncCycleButtonsUI();

    // =========================================================================
    // 連續按左上角 Logo 3 次顯示／隱藏「水」與「註解」（預設皆關閉且隱藏，無滑鼠懸停提示）
    // =========================================================================
    const topLeftLogoTrigger = document.getElementById('topLeftLogoTrigger');
    const watermarkToggle = document.getElementById('watermarkToggle');
    const watermarkInputWrap = document.getElementById('watermarkInputWrap');
    const watermarkTextInput = document.getElementById('watermarkTextInput');
    const noteToggle = document.getElementById('noteToggle');
    const noteInputWrap = document.getElementById('noteInputWrap');
    const noteTextInput = document.getElementById('noteTextInput');
    const mergeModeToggle = document.getElementById('mergeModeToggle');

    let logoTapCount = 0;
    let logoTapTimer = null;

    function syncHiddenToolsVisibility() {
      const isMerge = Boolean(directPdfMergeMode);
      if (watermarkToggle) watermarkToggle.classList.toggle('hidden', !hiddenToolsUnlocked || isMerge);
      if (noteToggle) noteToggle.classList.toggle('hidden', !hiddenToolsUnlocked || isMerge);
      if (mergeModeToggle) mergeModeToggle.classList.toggle('hidden', !hiddenToolsUnlocked);
      if (watermarkInputWrap) watermarkInputWrap.classList.toggle('hidden', !(hiddenToolsUnlocked && watermarkEnabled && !isMerge));
      if (noteInputWrap) noteInputWrap.classList.toggle('hidden', !(hiddenToolsUnlocked && noteEnabled && !isMerge));
    }

    function syncMergeModeUI() {
      const isMerge = Boolean(directPdfMergeMode);
      if (mergeModeToggle) {
        mergeModeToggle.setAttribute('aria-checked', String(isMerge));
        mergeModeToggle.className = isMerge
          ? 'touch-btn px-2.5 py-1 rounded-xl border border-emerald-600 bg-emerald-600 text-xs font-semibold text-white transition-all shrink-0'
          : 'touch-btn px-2.5 py-1 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 text-xs font-semibold text-slate-500 dark:text-slate-400 transition-all shrink-0';
        if (!hiddenToolsUnlocked) mergeModeToggle.classList.add('hidden');
      }

      // 合併模式開啟時隱藏所有掃描／排版／水印／註解設定鈕，關閉時全部恢復
      const nonMergeBtns = [
        pageNumberToggle,
        autoCropToggle,
        perspectiveToggle,
        farFocusToggle,
        cycleFilterBtn,
        cycleTextBrightBtn,
        cycleOrientationBtn,
        cycleMarginBtn,
        cycleFitBtn,
        cycleQualityBtn,
        cyclePaperBtn
      ];
      nonMergeBtns.forEach((btn) => {
        if (btn) btn.classList.toggle('hidden', isMerge);
      });

      const adjustSlidersRow = document.getElementById('adjustSlidersRow');
      if (adjustSlidersRow) {
        adjustSlidersRow.classList.toggle('hidden', isMerge);
      }

      syncHiddenToolsVisibility();
      if (!isMerge) {
        syncCycleButtonsUI();
      }

      // 1. 選擇圖片 / PDF + 立即拍照掃描 → 僅顯示「選擇 PDF」
      const uploadBtnGrid = document.getElementById('uploadBtnGrid');
      const browseBtnText = document.getElementById('browseBtnText');
      if (uploadBtnGrid) {
        uploadBtnGrid.className = isMerge
          ? 'grid grid-cols-1 gap-2 max-w-md mx-auto'
          : 'grid grid-cols-2 gap-2 max-w-md mx-auto';
      }
      if (browseBtnText) {
        browseBtnText.textContent = isMerge ? '選擇 PDF' : '選擇圖片 / PDF';
      }
      if (cameraBtn) {
        cameraBtn.classList.toggle('hidden', isMerge);
      }

      // 2. 匯出 JPG + 建立 PDF → 僅顯示「合併 PDF」
      const headerConvertText = document.getElementById('headerConvertText');
      if (headerExportJpgBtn) {
        headerExportJpgBtn.classList.toggle('sm:inline-flex', !isMerge);
        headerExportJpgBtn.classList.toggle('hidden', true);
      }
      if (headerConvertText) {
        headerConvertText.textContent = isMerge ? '合併 PDF' : '建立 PDF';
      }
      if (mobileExportJpgBtn) {
        mobileExportJpgBtn.classList.toggle('hidden', isMerge);
      }
      if (mobileConvertText) {
        mobileConvertText.textContent = isMerge ? '合併 PDF' : '建立 PDF';
      }

      const addMoreBtnText = document.getElementById('addMoreBtnText');
      if (addMoreBtnText) {
        addMoreBtnText.textContent = isMerge ? '新增 PDF' : '新增圖片';
      }
      const emptyNormal = document.getElementById('emptyStateNormalText');
      const emptyMerge = document.getElementById('emptyStateMergeText');
      if (emptyNormal) emptyNormal.classList.toggle('hidden', isMerge);
      if (emptyMerge) emptyMerge.classList.toggle('hidden', !isMerge);

      if (typeof renderGrid === 'function') {
        renderGrid();
      }
    }

    function syncWatermarkToggleUI() {
      if (!watermarkToggle) return;
      watermarkToggle.setAttribute('aria-checked', String(watermarkEnabled));
      watermarkToggle.className = watermarkEnabled
        ? 'touch-btn px-2.5 py-1 rounded-xl border border-emerald-600 bg-emerald-600 text-xs font-semibold text-white transition-all shrink-0'
        : 'touch-btn px-2.5 py-1 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 text-xs font-semibold text-slate-500 dark:text-slate-400 transition-all shrink-0';
      if (watermarkInputWrap) {
        watermarkInputWrap.classList.toggle('hidden', !(hiddenToolsUnlocked && watermarkEnabled));
      }
    }

    function syncNoteToggleUI() {
      if (!noteToggle) return;
      noteToggle.setAttribute('aria-checked', String(noteEnabled));
      noteToggle.className = noteEnabled
        ? 'touch-btn px-2.5 py-1 rounded-xl border border-emerald-600 bg-emerald-600 text-xs font-semibold text-white transition-all shrink-0'
        : 'touch-btn px-2.5 py-1 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 text-xs font-semibold text-slate-500 dark:text-slate-400 transition-all shrink-0';
      if (noteInputWrap) {
        noteInputWrap.classList.toggle('hidden', !(hiddenToolsUnlocked && noteEnabled));
      }
    }

    if (topLeftLogoTrigger) {
      topLeftLogoTrigger.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        logoTapCount += 1;
        if (logoTapTimer) clearTimeout(logoTapTimer);
        logoTapTimer = setTimeout(() => {
          logoTapCount = 0;
        }, 900);

        if (logoTapCount >= 3) {
          logoTapCount = 0;
          if (logoTapTimer) {
            clearTimeout(logoTapTimer);
            logoTapTimer = null;
          }
          hiddenToolsUnlocked = !hiddenToolsUnlocked;
          syncHiddenToolsVisibility();
        }
      });
    }

    if (watermarkToggle) {
      watermarkToggle.addEventListener('click', (e) => {
        e.stopPropagation();
        watermarkEnabled = !watermarkEnabled;
        syncWatermarkToggleUI();
        if (watermarkEnabled && watermarkTextInput && !watermarkTextInput.value.trim()) {
          watermarkTextInput.value = '不可傳閱';
          watermarkText = '不可傳閱';
        }
        invalidatePdfCache();
        renderGrid();
      });
    }

    if (watermarkTextInput) {
      watermarkTextInput.addEventListener('click', (e) => e.stopPropagation());
      watermarkTextInput.addEventListener('input', () => {
        watermarkText = watermarkTextInput.value;
        invalidatePdfCache();
        renderGrid();
      });
    }

    if (noteToggle) {
      noteToggle.addEventListener('click', (e) => {
        e.stopPropagation();
        noteEnabled = !noteEnabled;
        syncNoteToggleUI();
        if (noteEnabled && noteTextInput && !noteTextInput.value.trim()) {
          noteTextInput.value = '李栢希';
          noteText = '李栢希';
        }
        invalidatePdfCache();
        renderGrid();
      });
    }

    if (noteTextInput) {
      noteTextInput.addEventListener('click', (e) => e.stopPropagation());
      noteTextInput.addEventListener('input', () => {
        noteText = noteTextInput.value;
        invalidatePdfCache();
        renderGrid();
      });
    }

    if (mergeModeToggle) {
      mergeModeToggle.addEventListener('click', (e) => {
        e.stopPropagation();
        directPdfMergeMode = !directPdfMergeMode;
        syncMergeModeUI();
        if (directPdfMergeMode) {
          showStatus('已開啟直接合併 PDF 模式（不轉成 JPG，保留原始 PDF 向量文字與畫質）。', 'info');
        }
      });
    }

    syncWatermarkToggleUI();
    syncNoteToggleUI();
    syncMergeModeUI();
    syncHiddenToolsVisibility();


