    // =========================================================================
    // 首頁上半部中/英文偵測（依學年自動設定 P4C_ / P4E_ 等）+ 作業類型快捷按鈕
    // =========================================================================
    const filenameZhShortcuts = document.getElementById('filenameZhShortcuts');
    const filenameEnShortcuts = document.getElementById('filenameEnShortcuts');
    const filenameMShortcuts = document.getElementById('filenameMShortcuts');
    const filenameRenShortcuts = document.getElementById('filenameRenShortcuts');
    const filenameKeShortcuts = document.getElementById('filenameKeShortcuts');
    const filenameSubShortcuts = document.getElementById('filenameSubShortcuts');
    let detectedFilenameLang = 'C'; // 'C' | 'E' | 'M' | '人' | '科' | null

    // 顯示標籤 ↔ 內部代碼（可由 CSV `subjects` 動態增改，例如 C:中|E:英|M:數|人:人|科:科|音:音）
    const filenameDynamicShortcuts = document.getElementById('filenameDynamicShortcuts');
    let filenameLangCycle = Array.isArray(DEFAULT_APP_CONFIG.subjects) && DEFAULT_APP_CONFIG.subjects.length > 0
      ? DEFAULT_APP_CONFIG.subjects.map((s) => ({ code: s.code, label: s.label || s.code }))
      : [
          { code: 'C', label: '中' },
          { code: 'E', label: '英' },
          { code: 'M', label: '數' },
          { code: '人', label: '人' },
          { code: '科', label: '科' }
        ];

    const builtInShortcutWraps = {
      C: filenameZhShortcuts,
      E: filenameEnShortcuts,
      M: filenameMShortcuts,
      '人': filenameRenShortcuts,
      '科': filenameKeShortcuts
    };

    function getShortcutWrapForCode(code) {
      return builtInShortcutWraps[code] || filenameDynamicShortcuts;
    }

    function escapeRegexStr(s) {
      return String(s).replace(/[-/\\^$*+?.()[\]|{}]/g, '\\$&');
    }

    function getAllSubjectCodes() {
      const set = new Set(['C', 'E', 'M', '人', '科']);
      filenameLangCycle.forEach((s) => { if (s && s.code) set.add(s.code); });
      if (DEFAULT_APP_CONFIG.defaultSubject) set.add(DEFAULT_APP_CONFIG.defaultSubject);
      return Array.from(set);
    }

    function normalizeMatchedLang(rawLang) {
      const codes = getAllSubjectCodes();
      const exact = codes.find((c) => c === rawLang);
      if (exact) return exact;
      const upper = codes.find((c) => c.toUpperCase() === String(rawLang || '').toUpperCase());
      return upper || rawLang;
    }

    function buildSubjectCharClass() {
      const chars = new Set();
      getAllSubjectCodes().forEach((c) => {
        if (!c) return;
        chars.add(escapeRegexStr(c));
        chars.add(escapeRegexStr(c.toLowerCase()));
        chars.add(escapeRegexStr(c.toUpperCase()));
      });
      return Array.from(chars).join('');
    }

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

    const SUB_1_9_LABELS = new Set(DEFAULT_APP_CONFIG.sub_1_9 || ['dict', '中默', '寫工', '温工', '實工', '閱工', '小練筆', '補工', '普工', '科工']);
    const SUB_1_10_LABELS = new Set(DEFAULT_APP_CONFIG.sub_1_10 || ['思訓', '小老工', '課工']);

    function renderButtonsIntoWrap(wrap, code) {
      if (!wrap) return;
      const list = DEFAULT_APP_CONFIG[`menu_${code}`] || DEFAULT_APP_CONFIG[`menu_${code.toUpperCase()}`] || [];
      wrap.innerHTML = list
        .map((label) => `<button type="button" data-fn-code="${code}" data-fn-label="${label}" class="fn-shortcut-btn touch-btn px-2 py-1 rounded-lg border border-slate-300 dark:border-slate-600 bg-slate-100 hover:bg-indigo-50 dark:bg-slate-800 dark:hover:bg-indigo-950/50 text-[11px] font-semibold text-slate-700 dark:text-slate-200">${label}</button>`)
        .join('');
    }

    function rebuildFilenameShortcutButtons() {
      Object.entries(builtInShortcutWraps).forEach(([code, wrap]) => {
        renderButtonsIntoWrap(wrap, code);
      });
      if (detectedFilenameLang && !builtInShortcutWraps[detectedFilenameLang] && filenameDynamicShortcuts) {
        renderButtonsIntoWrap(filenameDynamicShortcuts, detectedFilenameLang);
      }
    }
    rebuildFilenameShortcutButtons();

    // Exam 狀態
    let examState = {
      lang: null,
      skill1: '',
      num1: '1',
      sub2: ''
    };

    function hideFilenameShortcuts() {
      Object.values(builtInShortcutWraps).forEach((el) => {
        if (el) el.classList.add('hidden');
      });
      if (filenameDynamicShortcuts) {
        filenameDynamicShortcuts.classList.add('hidden');
      }
      if (filenameSubShortcuts) {
        filenameSubShortcuts.classList.add('hidden');
        filenameSubShortcuts.innerHTML = '';
      }
    }

    const RAINBOW_SUBJECT_COLORS = [
      { bg: '#e11d48', text: '#ffffff' }, // 紅 (Red)
      { bg: '#ff7002', text: '#ffffff' }, // 橙 (Orange)
      { bg: '#eab308', text: '#0f172a' }, // 黃 (Yellow - dark text for contrast)
      { bg: '#16a34a', text: '#ffffff' }, // 綠 (Green)
      { bg: '#06b6d4', text: '#0f172a' }, // 青 (Cyan - dark text for contrast)
      { bg: '#2563eb', text: '#ffffff' }, // 藍 (Blue)
      { bg: '#7c3aed', text: '#ffffff' }  // 紫 (Violet)
    ];
    let lastRainbowIdx = -1;

    function randomizeSubjectBtnColor() {
      if (!filenameLangCycleBtn) return;
      let idx = Math.floor(Math.random() * RAINBOW_SUBJECT_COLORS.length);
      if (RAINBOW_SUBJECT_COLORS.length > 1 && idx === lastRainbowIdx) {
        idx = (idx + 1) % RAINBOW_SUBJECT_COLORS.length;
      }
      lastRainbowIdx = idx;
      const chosen = RAINBOW_SUBJECT_COLORS[idx];
      filenameLangCycleBtn.style.backgroundColor = chosen.bg;
      filenameLangCycleBtn.style.borderColor = chosen.bg;
      filenameLangCycleBtn.style.color = chosen.text;
    }

    function syncLangCycleBtn(lang) {
      if (!filenameLangCycleBtn) return;
      const item = filenameLangCycle.find((x) => x.code === lang);
      filenameLangCycleBtn.textContent = item ? item.label : (lang || DEFAULT_APP_CONFIG.defaultSubject || '中');
      randomizeSubjectBtnColor();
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
    function findCustomSingleSubOptions(lang, label, lab) {
      const singleMap = DEFAULT_APP_CONFIG.sub_single || {};
      const keys = [`${lang}_${label}`, `${lang}_${lab}`, label, lab];
      for (const k of keys) {
        if (singleMap[k]) {
          const opts = String(singleMap[k]).split(/[|;、]/).map((s) => s.trim()).filter(Boolean);
          if (opts.length > 0) return opts;
        }
      }
      return null;
    }

    function getCustomSingleTailSuffix(lang, label) {
      const lab = String(label || '').trim().toLowerCase();
      if ((lang === 'E' && lab === 'workbook') || label === '作業' || label === '作') {
        return '_p';
      }
      return '';
    }

    function detectNumberedHwFromFilename(val) {
      const v = stripAllEndTags(val || '').trim();
      const cls = buildSubjectCharClass();
      const m = v.match(new RegExp(`^([A-Za-z]{1,2}\\d{1,2})([${cls}])_(.+)$`));
      if (!m) return null;
      const prefix = m[1];
      const lang = normalizeMatchedLang(m[2]);
      const rest = m[3];

      const singleMap = DEFAULT_APP_CONFIG.sub_single || {};
      const keys = [`${lang}_${label}`, `${lang}_${lab}`, label, lab];
      for (const k of keys) {
        if (singleMap[k]) {
          const opts = String(singleMap[k]).split(/[|;、]/).map((s) => s.trim()).filter(Boolean);
          if (opts.length > 0) return opts;
        }
      }
      return null;
    }

    function detectNumberedHwFromFilename(val) {
      const v = stripAllEndTags(val || '').trim();
      const cls = buildSubjectCharClass();
      const m = v.match(new RegExp(`^([A-Za-z]{1,2}\\d{1,2})([${cls}])_(.+)$`));
      if (!m) return null;
      const prefix = m[1];
      const lang = normalizeMatchedLang(m[2]);
      const rest = m[3];

    function getCustomSingleTailSuffix(lang, label) {
      const lab = String(label || '').trim().toLowerCase();
      if ((lang === 'E' && lab === 'workbook') || label === '作業') {
        return '_p';
      }
      return '';
    }

      const singleMap = DEFAULT_APP_CONFIG.sub_single || {};
      for (const [mapKey, specStr] of Object.entries(singleMap)) {
        const opts = String(specStr || '').split(/[|;、]/).map((s) => s.trim()).filter(Boolean);
        if (!opts.length) continue;
        let targetLang = null;
        let label = mapKey;
        const km = mapKey.match(new RegExp(`^([${buildSubjectCharClass()}])_(.+)$`));
        if (km) {
          targetLang = normalizeMatchedLang(km[1]);
          label = km[2];
        }
        if (targetLang && targetLang !== lang) continue;
        const tailSuffix = getCustomSingleTailSuffix(lang, label);
        const re = new RegExp(`^${escapeRegexStr(label)}(?:_?(.+?))?(?:${escapeRegexStr(tailSuffix)})?$`, 'i');
        const mm = rest.match(re);
        if (mm) {
          const matchedOpt = mm[1] ? opts.find((o) => o.toLowerCase() === mm[1].toLowerCase()) : null;
          const activeOpt = matchedOpt || opts[0];
          return { prefix, lang, label, options: opts, activeNum: activeOpt, rowType: 'sub', tailSuffix };
        }
      }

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
      const cls = buildSubjectCharClass();
      const m = v.match(new RegExp(`^([A-Za-z]{1,2}\\d{1,2})([${cls}])_exam(.*)$`, 'i'));
      if (!m) return null;
      const normLang = normalizeMatchedLang(m[2]);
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

      if (lang !== 'C' && lang !== 'E' && lang !== 'M') {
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
      if (state.lang !== 'C' && state.lang !== 'E' && state.lang !== 'M') {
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
      } else {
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
        return { options: PROOF_SUB_OPTIONS, sameLine: true, subSub3Options: NUM_1_10 };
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
        const re = new RegExp(`_${hwType}_?${baseNoUnderscore}(?:_|$|\d)`, 'i');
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
      let activeSubSub3 = null;
      if (subCfg && subCfg.options.length > 0) {
        for (const item of subCfg.options) {
          const reSub = subCfg.subSub3Options
            ? new RegExp(`_${hwType}_?[a-z0-9]+_${item}(?:\d+)?$`, 'i')
            : new RegExp(`_${hwType}_?[a-z0-9]+_${item}$`, 'i');
          if (reSub.test(clean)) {
            activeSubSub = item;
            break;
          }
        }
        if (!activeSubSub) {
          activeSubSub = subCfg.options[0];
        }
      }
      if (subCfg && Array.isArray(subCfg.subSub3Options) && subCfg.subSub3Options.length > 0) {
        const subPrefix = activeSubSub || (subCfg.options && subCfg.options[0]) || 'ex';
        const m3 = clean.match(new RegExp(`_${hwType}_?[a-z0-9]+_${subPrefix}(\d+)$`, 'i'));
        if (m3 && subCfg.subSub3Options.includes(m3[1])) {
          activeSubSub3 = m3[1];
        } else {
          activeSubSub3 = subCfg.subSub3Options[0];
        }
      }
      return { activeVer, activeSubSub, activeSubSub3 };
    }

    function buildEnHwBase(prefix, hwType, verSuffix, subSubVal, subSub3Val = null) {
      const verClean = (verSuffix || 'v1_').replace(/^_+|_+$/g, '');
      const subCfg = getEnSubConfig(hwType);
      if (subCfg && subCfg.options.length > 0) {
        const subVal = subSubVal || subCfg.options[0];
        if (Array.isArray(subCfg.subSub3Options) && subCfg.subSub3Options.length > 0) {
          const n3 = subSub3Val || subCfg.subSub3Options[0];
          return `${prefix}e_${hwType}_${verClean}_${subVal}${n3}`;
        }
        return `${prefix}e_${hwType}_${verClean}_${subVal}`;
      }
      return `${prefix}e_${hwType}_${verClean}`;
    }

    function renderEnVersionShortcuts(hwType, activeSuffix, activeSubSub = null, activeSubSub3 = null) {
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

        const rows = [];
        if (subCfg.sameLine) {
          const sepHtml = `<span class="inline-flex items-center px-1 text-xs font-bold text-slate-400 dark:text-slate-500 select-none">-</span>`;
          rows.push(`<div class="flex flex-wrap items-center gap-1.5 justify-center">${verBtns}${sepHtml}${subSubBtns}</div>`);
        } else {
          rows.push(`<div class="flex flex-wrap items-center gap-1.5 justify-center">${verBtns}</div>`);
          rows.push(`<div class="flex flex-wrap items-center gap-1.5 justify-center">${subSubBtns}</div>`);
        }

        if (Array.isArray(subCfg.subSub3Options) && subCfg.subSub3Options.length > 0) {
          const chosen3 = activeSubSub3 || subCfg.subSub3Options[0];
          const subSub3Btns = subCfg.subSub3Options
            .map((num) => {
              const active = chosen3 === num;
              const cls = active
                ? 'fn-subsub3-btn touch-btn px-2 py-1 rounded-lg border border-indigo-500 bg-indigo-600 text-[11px] font-semibold text-white'
                : 'fn-subsub3-btn touch-btn px-2 py-1 rounded-lg border border-slate-300 dark:border-slate-600 bg-slate-100 hover:bg-indigo-50 dark:bg-slate-800 dark:hover:bg-indigo-950/50 text-[11px] font-semibold text-slate-700 dark:text-slate-200';
              return `<button type="button" data-subsub3-val="${num}" class="${cls}">${num}</button>`;
            })
            .join('');
          rows.push(`<div class="flex flex-wrap items-center gap-1.5 justify-center">${subSub3Btns}</div>`);
        }

        filenameSubShortcuts.innerHTML = rows.join('');
      } else {
        filenameSubShortcuts.innerHTML = `<div class="flex flex-wrap items-center gap-1.5 justify-center">${verBtns}</div>`;
      }
      filenameSubShortcuts.classList.remove('hidden');
    }


    function parseTwoLevelSpec(specStr, mode) {
      const raw = String(specStr || '').trim();
      let parts = null;
      if (mode === 'stacked') {
        parts = raw.includes('/') ? raw.split(/\s*\/\s*/) : raw.split(/\s+-\s+/);
      } else {
        parts = raw.split(/\s+-\s+/);
      }
      if (!parts || parts.length < 2) return null;
      const left = parts[0].split(/[|;、]/).map((s) => s.trim()).filter(Boolean);
      const right = parts[1].split(/[|;、]/).map((s) => s.trim()).filter(Boolean);
      if (!left.length || !right.length) return null;
      return { left, right, stacked: mode === 'stacked' };
    }

    function findCustomTwoLevelSpec(lang, label, lab) {
      const stackedMap = DEFAULT_APP_CONFIG.sub_stacked || {};
      const inlineMap = DEFAULT_APP_CONFIG.sub_inline || {};
      const keys = [`${lang}_${label}`, `${lang}_${lab}`, label, lab];
      for (const k of keys) {
        if (stackedMap[k]) {
          const p = parseTwoLevelSpec(stackedMap[k], 'stacked');
          if (p) return p;
        }
      }
      for (const k of keys) {
        if (inlineMap[k]) {
          const p = parseTwoLevelSpec(inlineMap[k], 'inline');
          if (p) return p;
        }
      }
      return null;
    }

    function detectCustomTwoLevelHwFromFilename(val) {
      const v = stripAllEndTags(val || '').trim();
      const cls = buildSubjectCharClass();
      const m = v.match(new RegExp(`^([A-Za-z]{1,2}\\d{1,2})([${cls}])_(.+)$`));
      if (!m) return null;
      const prefix = m[1];
      const lang = normalizeMatchedLang(m[2]);
      const rest = m[3];

      const sources = [
        { map: DEFAULT_APP_CONFIG.sub_stacked || {}, mode: 'stacked' },
        { map: DEFAULT_APP_CONFIG.sub_inline || {}, mode: 'inline' }
      ];

      for (const src of sources) {
        for (const [mapKey, specStr] of Object.entries(src.map)) {
          const parsed = parseTwoLevelSpec(specStr, src.mode);
          if (!parsed) continue;
          let targetLang = null;
          let label = mapKey;
          const km = mapKey.match(new RegExp(`^([${buildSubjectCharClass()}])_(.+)$`));
          if (km) {
            targetLang = normalizeMatchedLang(km[1]);
            label = km[2];
          }
          if (targetLang && targetLang !== lang) continue;

          const re = new RegExp(`^${escapeRegexStr(label)}(?:_?([^_]+))?(?:_([^_]+))?$`, 'i');
          const mm = rest.match(re);
          if (mm) {
            const matchedLeft = mm[1] ? parsed.left.find((x) => x.toLowerCase() === mm[1].toLowerCase()) : null;
            const matchedRight = mm[2] ? parsed.right.find((x) => x.toLowerCase() === mm[2].toLowerCase()) : null;
            const activeLeft = matchedLeft || parsed.left[0];
            const activeRight = matchedRight || parsed.right[0];
            return {
              prefix, lang, label,
              left: parsed.left, right: parsed.right,
              activeLeft, activeRight,
              stacked: parsed.stacked
            };
          }
        }
      }
      return null;
    }

    function renderCustomTwoLevelShortcuts(info) {
      if (!filenameSubShortcuts || !info) return;
      const leftBtns = info.left.map((item) => {
        const active = info.activeLeft === item;
        const cls = active
          ? 'fn-cinline-left touch-btn px-2 py-1 rounded-lg border border-indigo-500 bg-indigo-600 text-[11px] font-semibold text-white'
          : 'fn-cinline-left touch-btn px-2 py-1 rounded-lg border border-slate-300 dark:border-slate-600 bg-slate-100 hover:bg-indigo-50 dark:bg-slate-800 dark:hover:bg-indigo-950/50 text-[11px] font-semibold text-slate-700 dark:text-slate-200';
        return `<button type="button" data-cinline-left="${item}" class="${cls}">${item}</button>`;
      }).join('');
      const rightBtns = info.right.map((item) => {
        const active = info.activeRight === item;
        const cls = active
          ? 'fn-cinline-right touch-btn px-2 py-1 rounded-lg border border-indigo-500 bg-indigo-600 text-[11px] font-semibold text-white'
          : 'fn-cinline-right touch-btn px-2 py-1 rounded-lg border border-slate-300 dark:border-slate-600 bg-slate-100 hover:bg-indigo-50 dark:bg-slate-800 dark:hover:bg-indigo-950/50 text-[11px] font-semibold text-slate-700 dark:text-slate-200';
        return `<button type="button" data-cinline-right="${item}" class="${cls}">${item}</button>`;
      }).join('');

      if (info.stacked) {
        filenameSubShortcuts.innerHTML = [
          `<div class="flex flex-wrap items-center gap-1.5 justify-center">${leftBtns}</div>`,
          `<div class="flex flex-wrap items-center gap-1.5 justify-center">${rightBtns}</div>`
        ].join('');
      } else {
        const sepHtml = `<span class="inline-flex items-center px-1 text-xs font-bold text-slate-400 dark:text-slate-500 select-none">-</span>`;
        filenameSubShortcuts.innerHTML = `<div class="flex flex-wrap items-center gap-1.5 justify-center">${leftBtns}${sepHtml}${rightBtns}</div>`;
      }
      filenameSubShortcuts.classList.remove('hidden');
    }

    function syncSubShortcutsFromInput() {
      if (!filenameSubShortcuts) return;
      const val = (pdfFilenameInput.value || '').trim();

      // 0. 優先檢查自訂 CSV 兩層項目 (sub_inline 同一行 / sub_stacked 分兩行)
      const customTwo = detectCustomTwoLevelHwFromFilename(val);
      if (customTwo) {
        renderCustomTwoLevelShortcuts(customTwo);
        return;
      }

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
      const { activeVer, activeSubSub, activeSubSub3 } = parseEnSubState(val, hwType);
      renderEnVersionShortcuts(hwType, activeVer, activeSubSub, activeSubSub3);
    }

    function applyEnVersionSuffix(suffix, overrideSubSub = null) {
      const val = (pdfFilenameInput.value || '').trim();
      const prefix = getTypedGradePrefix();
      const hwType = getEnglishHomeworkTypeFromFilename(val);
      if (!hwType || !EN_VERSION_MAP[hwType]) return;

      const subCfg = getEnSubConfig(hwType);
      const parsed = parseEnSubState(val, hwType);
      const chosenSub = subCfg ? (overrideSubSub || parsed.activeSubSub || subCfg.options[0]) : null;
      const chosen3 = (subCfg && Array.isArray(subCfg.subSub3Options) && subCfg.subSub3Options.length > 0)
        ? (parsed.activeSubSub3 || subCfg.subSub3Options[0])
        : null;
      const endTag = getActiveEndTag();
      const base = buildEnHwBase(prefix, hwType, suffix, chosenSub, chosen3);
      pdfFilenameInput.value = endTag ? `${base}_${endTag}` : base;
      filenameManuallyEdited = true;
      showFilenameShortcuts('E');
      highlightActiveMainShortcut('E', hwType);
      syncEndTagButtons();
      invalidatePdfCache();
      renderEnVersionShortcuts(hwType, suffix, chosenSub, chosen3);
    }

    function applyEnSubSubOption(subSubVal) {
      const val = (pdfFilenameInput.value || '').trim();
      const prefix = getTypedGradePrefix();
      const hwType = getEnglishHomeworkTypeFromFilename(val);
      if (!hwType || !EN_VERSION_MAP[hwType]) return;

      const subCfg = getEnSubConfig(hwType);
      const { activeVer, activeSubSub3 } = parseEnSubState(val, hwType);
      const chosen3 = (subCfg && Array.isArray(subCfg.subSub3Options) && subCfg.subSub3Options.length > 0)
        ? (activeSubSub3 || subCfg.subSub3Options[0])
        : null;
      const endTag = getActiveEndTag();
      const base = buildEnHwBase(prefix, hwType, activeVer, subSubVal, chosen3);
      pdfFilenameInput.value = endTag ? `${base}_${endTag}` : base;
      filenameManuallyEdited = true;
      showFilenameShortcuts('E');
      highlightActiveMainShortcut('E', hwType);
      syncEndTagButtons();
      invalidatePdfCache();
      renderEnVersionShortcuts(hwType, activeVer, subSubVal, chosen3);
    }

    function applyEnSubSub3Option(subSub3Val) {
      const val = (pdfFilenameInput.value || '').trim();
      const prefix = getTypedGradePrefix();
      const hwType = getEnglishHomeworkTypeFromFilename(val);
      if (!hwType || !EN_VERSION_MAP[hwType]) return;

      const { activeVer, activeSubSub } = parseEnSubState(val, hwType);
      const endTag = getActiveEndTag();
      const base = buildEnHwBase(prefix, hwType, activeVer, activeSubSub, subSub3Val);
      pdfFilenameInput.value = endTag ? `${base}_${endTag}` : base;
      filenameManuallyEdited = true;
      showFilenameShortcuts('E');
      highlightActiveMainShortcut('E', hwType);
      syncEndTagButtons();
      invalidatePdfCache();
      renderEnVersionShortcuts(hwType, activeVer, activeSubSub, subSub3Val);
    }

    function applyNumberedHwOption(numVal) {
      const val = (pdfFilenameInput.value || '').trim();
      const info = detectNumberedHwFromFilename(val);
      if (!info) return;
      const code = filenameLangCode(info.lang);
      const lab = filenameLabelForCode(info.label);
      const tailSuffix = info.tailSuffix || getCustomSingleTailSuffix(info.lang, info.label);
      const endTag = getActiveEndTag();
      const base = `${info.prefix}${code}_${lab}${numVal}${tailSuffix}`;
      pdfFilenameInput.value = endTag ? `${base}_${endTag}` : base;
      filenameManuallyEdited = true;
      showFilenameShortcuts(info.lang);
      highlightActiveMainShortcut(info.lang, info.label);
      renderNumberedHwShortcuts({ ...info, activeNum: numVal });
      syncEndTagButtons();
      invalidatePdfCache();
    }

    function highlightActiveMainShortcut(lang, label) {
      const wrap = getShortcutWrapForCode(lang);
      if (!wrap) return;
      wrap.querySelectorAll('.fn-shortcut-btn').forEach((btn) => {
        const active = (btn.getAttribute('data-fn-label') || '').toLowerCase() === (label || '').toLowerCase();
        btn.className = active
          ? 'fn-shortcut-btn touch-btn px-2 py-1 rounded-lg border border-indigo-500 bg-indigo-600 text-[11px] font-semibold text-white'
          : 'fn-shortcut-btn touch-btn px-2 py-1 rounded-lg border border-slate-300 dark:border-slate-600 bg-slate-100 hover:bg-indigo-50 dark:bg-slate-800 dark:hover:bg-indigo-950/50 text-[11px] font-semibold text-slate-700 dark:text-slate-200';
      });
    }

    function getLeftmostShortcutLabel(lang) {
      const wrap = getShortcutWrapForCode(lang);
      if (wrap) {
        const firstBtn = wrap.querySelector('.fn-shortcut-btn[data-fn-label]');
        if (firstBtn) return firstBtn.getAttribute('data-fn-label');
      }
      const list = DEFAULT_APP_CONFIG[`menu_${lang}`] || [];
      return list.length > 0 ? list[0] : null;
    }

    function showFilenameShortcuts(lang) {
      detectedFilenameLang = lang;
      hideFilenameShortcuts();
      const wrap = getShortcutWrapForCode(lang);
      if (wrap) {
        if (wrap === filenameDynamicShortcuts) {
          renderButtonsIntoWrap(wrap, lang);
        }
        if ((DEFAULT_APP_CONFIG[`menu_${lang}`] || []).length > 0 || builtInShortcutWraps[lang]) {
          wrap.classList.remove('hidden');
        }
      }
      syncLangCycleBtn(lang);
      syncSubShortcutsFromInput();
    }

    // 檔名前綴：優先使用輸入框已輸入的年級（如 P4 / P5），否則用系統學年
    function getTypedGradePrefix() {
      const val = (pdfFilenameInput.value || '').trim();
      const m = val.match(/^([A-Za-z]{1,2}\d{1,2})/);
      return m ? m[1] : gradePrefix;
    }

    /** 英文科目代碼寫入檔名時轉小寫（C/E/M/A..Z → c/e/m/a..z），中文字維持原樣 */
    function filenameLangCode(lang) {
      if (!lang) return '';
      if (/^[A-Za-z]+$/.test(lang)) return lang.toLowerCase();
      return lang;
    }

    /** 英文標籤轉小寫；中文等維持原樣 */
    function filenameLabelForCode(label) {
      if (!label) return '';
      if (/^[\x00-\x7F]+$/.test(label)) return label.toLowerCase();
      return label;
    }

    function isNoEndTagLabel(label) {
      const s = String(label || '').trim().toLowerCase();
      return s === '書' || s === 'book';
    }

    function filenameHasNoEndTagItem(val) {
      const clean = stripAllEndTags(val || '').trim().toLowerCase();
      const cls = buildSubjectCharClass();
      const re = new RegExp(`^[a-z]{1,2}\\d{1,2}[${cls}]_(書|book)(?:$|_|\\d)`, 'i');
      return re.test(clean);
    }

    function applyFilenameShortcut(lang, label) {
      const prefix = getTypedGradePrefix();
      const code = filenameLangCode(lang);
      const lab = filenameLabelForCode(label);
      const noEndTag = isNoEndTagLabel(label) || isNoEndTagLabel(lab);
      const prevWasNoEndTag = filenameHasNoEndTagItem(pdfFilenameInput && pdfFilenameInput.value);
      const curTag = getActiveEndTag();
      const defaultTag = (typeof DEFAULT_APP_CONFIG !== 'undefined' && DEFAULT_APP_CONFIG.defaultEndTag) ? DEFAULT_APP_CONFIG.defaultEndTag : 'Fill';
      const endTag = noEndTag ? null : (curTag || (prevWasNoEndTag ? defaultTag : null));

      const customSingleOpts = findCustomSingleSubOptions(lang, label, lab);
      if (customSingleOpts) {
        const firstOpt = customSingleOpts[0];
        const tailSuffix = getCustomSingleTailSuffix(lang, label);
        const base = `${prefix}${code}_${lab}${firstOpt}${tailSuffix}`;
        pdfFilenameInput.value = endTag ? `${base}_${endTag}` : base;
        filenameManuallyEdited = true;
        showFilenameShortcuts(lang);
        highlightActiveMainShortcut(lang, label);
        renderNumberedHwShortcuts({ prefix, lang, label, options: customSingleOpts, activeNum: firstOpt, rowType: 'sub', tailSuffix });
        syncEndTagButtons();
        invalidatePdfCache();
        return;
      }

      const customSpec = findCustomTwoLevelSpec(lang, label, lab);
      if (customSpec) {
        const joiner = customSpec.stacked ? '_' : '';
        const base = `${prefix}${code}_${lab}${joiner}${customSpec.left[0]}_${customSpec.right[0]}`;
        pdfFilenameInput.value = endTag ? `${base}_${endTag}` : base;
        filenameManuallyEdited = true;
        showFilenameShortcuts(lang);
        highlightActiveMainShortcut(lang, label);
        renderCustomTwoLevelShortcuts({
          prefix, lang, label,
          left: customSpec.left, right: customSpec.right,
          activeLeft: customSpec.left[0], activeRight: customSpec.right[0],
          stacked: customSpec.stacked
        });
        syncEndTagButtons();
        invalidatePdfCache();
        return;
      }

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
        const firstSubSub3 = (subCfg && Array.isArray(subCfg.subSub3Options) && subCfg.subSub3Options.length > 0)
          ? subCfg.subSub3Options[0]
          : null;
        const base = buildEnHwBase(prefix, lab, firstVer, firstSubSub, firstSubSub3);
        pdfFilenameInput.value = endTag ? `${base}_${endTag}` : base;
        filenameManuallyEdited = true;
        showFilenameShortcuts('E');
        highlightActiveMainShortcut('E', label);
        renderEnVersionShortcuts(lab, firstVer, firstSubSub, firstSubSub3);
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

    // 統一委派：內建及動態新增科目快捷列
    Object.entries(builtInShortcutWraps).forEach(([lang, wrap]) => {
      if (!wrap) return;
      wrap.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-fn-label]');
        if (!btn) return;
        e.preventDefault();
        e.stopPropagation();
        applyFilenameShortcut(lang, btn.getAttribute('data-fn-label'));
      });
    });
    if (filenameDynamicShortcuts) {
      filenameDynamicShortcuts.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-fn-label]');
        if (!btn) return;
        e.preventDefault();
        e.stopPropagation();
        const code = btn.getAttribute('data-fn-code') || detectedFilenameLang;
        applyFilenameShortcut(code, btn.getAttribute('data-fn-label'));
      });
    }

    // 細分快捷列點擊（一般編號按鈕 + 英文作業版本後綴 + sub-sub 選項 + 各科 exam 細分按鈕）
    if (filenameSubShortcuts) {
      filenameSubShortcuts.addEventListener('click', (e) => {
        const cLeftBtn = e.target.closest('[data-cinline-left]');
        if (cLeftBtn) {
          e.preventDefault();
          e.stopPropagation();
          const info = detectCustomTwoLevelHwFromFilename(pdfFilenameInput.value);
          if (!info) return;
          const newLeft = cLeftBtn.getAttribute('data-cinline-left');
          const code = filenameLangCode(info.lang);
          const lab = filenameLabelForCode(info.label);
          const endTag = getActiveEndTag();
          const joiner = info.stacked ? '_' : '';
          const base = `${info.prefix}${code}_${lab}${joiner}${newLeft}_${info.activeRight}`;
          pdfFilenameInput.value = endTag ? `${base}_${endTag}` : base;
          filenameManuallyEdited = true;
          renderCustomTwoLevelShortcuts({ ...info, activeLeft: newLeft });
          syncEndTagButtons();
          invalidatePdfCache();
          return;
        }

        const cRightBtn = e.target.closest('[data-cinline-right]');
        if (cRightBtn) {
          e.preventDefault();
          e.stopPropagation();
          const info = detectCustomTwoLevelHwFromFilename(pdfFilenameInput.value);
          if (!info) return;
          const newRight = cRightBtn.getAttribute('data-cinline-right');
          const code = filenameLangCode(info.lang);
          const lab = filenameLabelForCode(info.label);
          const endTag = getActiveEndTag();
          const joiner = info.stacked ? '_' : '';
          const base = `${info.prefix}${code}_${lab}${joiner}${info.activeLeft}_${newRight}`;
          pdfFilenameInput.value = endTag ? `${base}_${endTag}` : base;
          filenameManuallyEdited = true;
          renderCustomTwoLevelShortcuts({ ...info, activeRight: newRight });
          syncEndTagButtons();
          invalidatePdfCache();
          return;
        }
        const numBtn = e.target.closest('[data-num-val]');
        if (numBtn) {
          e.preventDefault();
          e.stopPropagation();
          applyNumberedHwOption(numBtn.getAttribute('data-num-val'));
          return;
        }

        const subSub3Btn = e.target.closest('[data-subsub3-val]');
        if (subSub3Btn) {
          e.preventDefault();
          e.stopPropagation();
          applyEnSubSub3Option(subSub3Btn.getAttribute('data-subsub3-val'));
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
        const cur = detectedFilenameLang || 'C';
        const idx = filenameLangCycle.findIndex((x) => x.code === cur);
        const next = filenameLangCycle[(idx + 1) % filenameLangCycle.length];
        setFilenameLang(next.code, false);
      });
    }

    async function detectFirstLineLanguage(dataUrl) {
      if (typeof Tesseract === 'undefined') return;
      if (filenameManuallyEdited) return;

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
          }
        } else {
        }
      } catch (err) {
        console.warn('語言偵測失敗:', err);
      }
    }

    function syncFilenameShortcutsFromInput() {
      const val = (pdfFilenameInput.value || '').trim();
      if (val.length < 3) {
        hideFilenameShortcuts();
        syncLangCycleBtn(DEFAULT_APP_CONFIG.defaultSubject || 'C');
        return;
      }
      const ch = val.charAt(2);
      const matched = normalizeMatchedLang(ch);
      if (getAllSubjectCodes().includes(matched)) {
        showFilenameShortcuts(matched);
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
    const pageNumberCycleOrder = ['all', 'pdf_only', 'none'];
    const pageNumberCycleLabels = { all: '頁碼', pdf_only: 'P碼', none: '無頁' };

    function syncPageNumberUI() {
      if (!pageNumberToggle) return;
      const mode = pageNumberCycleOrder.includes(pageNumberMode) ? pageNumberMode : 'all';
      pageNumberMode = mode;
      showPageNumbers = mode !== 'none';
      pageNumberToggle.textContent = pageNumberCycleLabels[mode] || '頁碼';
      pageNumberToggle.className = 'touch-btn px-2.5 py-1 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold transition-all shrink-0';
    }

    pageNumberToggle.addEventListener('click', (e) => {
      e.stopPropagation();
      const idx = pageNumberCycleOrder.indexOf(pageNumberMode);
      pageNumberMode = pageNumberCycleOrder[(idx + 1) % pageNumberCycleOrder.length];
      showPageNumbers = pageNumberMode !== 'none';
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

    async function applyCropAndPerspectiveToAllImages() {
      if (images.length === 0) return;
      showStatus(`正在更新全部 ${images.length} 張圖片的裁切／校正設定...`, 'info');
      for (let i = 0; i < images.length; i++) {
        const item = images[i];
        if (item.isPdfPage) continue;
        try {
          const imgEl = await loadImageElement(item.originalDataUrl);
          if (!autoCropEnabled) {
            item.cropRect = null;
            item.cropQuad = null;
            item.isCropped = false;
          } else {
            let newQuad = null;
            let newRect = null;
            if (perspectiveCorrectEnabled && typeof detectDocumentQuad === 'function') {
              const q = detectDocumentQuad(imgEl);
              if (q && !isRectQuad(q)) {
                newQuad = q;
                newRect = quadToBoundingRect(q);
              }
            }
            if (!newRect && typeof detectDocumentRect === 'function') {
              const d = detectDocumentRect(imgEl);
              if (d) {
                newRect = d;
              }
            }
            item.cropQuad = newQuad;
            item.cropRect = newRect;
            item.isCropped = Boolean(newRect || newQuad);
          }
          const overlayEl = item.drawOverlayDataUrl ? await loadImageElement(item.drawOverlayDataUrl) : null;
          const processed = processImageWithRectAndFilter(
            imgEl,
            item.cropRect,
            item.scanFilter || globalScanFilter,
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
          }
        } catch (err) {
          console.error('套用全部圖片裁切／校正失敗:', err);
        }
      }
      invalidatePdfCache();
      renderGrid();
      showStatus(`已更新全部 ${images.length} 張圖片的裁切／校正設定。`, 'success');
    }

    autoCropToggle.addEventListener('click', (e) => {
      e.stopPropagation();
      autoCropEnabled = !autoCropEnabled;
      syncAutoCropUI();
      if (images.length > 0) {
        applyCropAndPerspectiveToAllImages();
      }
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
        if (images.length > 0) {
          applyCropAndPerspectiveToAllImages();
        } else {
          showStatus(
            perspectiveCorrectEnabled
              ? '已開啟透視校正（自動或手動 4 角拉正斜拍照片）'
              : '已關閉透視校正（僅使用平行矩形裁切）',
            'info'
          );
        }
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

    const globalFilterCycle = ['none_bw', 'none', 'bw', 'color_bw', 'color', 'raw'];
    const globalFilterLabels = { none_bw: '原黑', none: '原圖', bw: '黑白', color_bw: '彩黑', color: '彩圖', raw: '原始' };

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
        const preset = (typeof getFilterPresetDefaults === 'function') ? getFilterPresetDefaults(overrideFilter) : null;
        if (preset) {
          globalBrightness = preset.brightness;
          if (typeof preset.sharpness === 'number') {
            globalSharpness = preset.sharpness;
            if (sharpnessSlider) sharpnessSlider.value = globalSharpness;
          }
          if (preset.textBrightMode) {
            textBrightMode = preset.textBrightMode;
            if (typeof syncTextBrightBtn === 'function') syncTextBrightBtn();
          }
          if (brightnessSlider) brightnessSlider.value = globalBrightness;
          syncAdjustLabels();
        }
      }

      if (images.length === 0) return;

      showStatus(`正在更新全部 ${images.length} 張圖片...`, 'info');

      for (let i = 0; i < images.length; i++) {
        const item = images[i];
        if (overrideFilter !== null) {
          item.scanFilter = overrideFilter;
          item.scanFilterCustom = false;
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
      const preset = (typeof getFilterPresetDefaults === 'function') ? getFilterPresetDefaults(globalScanFilter) : null;
      globalBrightness = preset ? preset.brightness : 1;
      globalSharpness = 43;
      if (preset && preset.textBrightMode) {
        textBrightMode = preset.textBrightMode;
        if (typeof syncTextBrightBtn === 'function') syncTextBrightBtn();
      }
      brightnessSlider.value = globalBrightness;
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
    const handwritingReplaceToggle = document.getElementById('handwritingReplaceToggle');
    const pdfPasswordToggle = document.getElementById('pdfPasswordToggle');
    const pdfPasswordInputWrap = document.getElementById('pdfPasswordInputWrap');
    const pdfPasswordInput = document.getElementById('pdfPasswordInput');
    const pageRangeToggle = document.getElementById('pageRangeToggle');
    const pageRangeInputWrap = document.getElementById('pageRangeInputWrap');
    const pageRangeInput = document.getElementById('pageRangeInput');

    let logoTapCount = 0;
    let logoTapTimer = null;

    function setElVisible(el, visible) {
      if (!el) return;
      el.classList.toggle('hidden', !visible);
      if (visible) {
        if (el.id === 'configImportExportBar') {
          el.style.display = 'flex';
        } else if (el.classList && el.classList.contains('inline-flex')) {
          el.style.display = 'inline-flex';
        } else {
          el.style.display = 'inline-block';
        }
      } else {
        el.style.display = 'none';
      }
    }

    function syncHiddenToolsVisibility() {
      const isMerge = Boolean(directPdfMergeMode);
      setElVisible(watermarkToggle, hiddenToolsUnlocked);
      setElVisible(noteToggle, hiddenToolsUnlocked && !isMerge);
      setElVisible(mergeModeToggle, hiddenToolsUnlocked);
      setElVisible(handwritingReplaceToggle, hiddenToolsUnlocked && !isMerge);
      setElVisible(pdfPasswordToggle, hiddenToolsUnlocked);
      setElVisible(pageRangeToggle, hiddenToolsUnlocked && !isMerge);
      setElVisible(watermarkInputWrap, hiddenToolsUnlocked && watermarkMode === 'add' && !isMerge);
      setElVisible(noteInputWrap, hiddenToolsUnlocked && noteEnabled && !isMerge);
      setElVisible(pdfPasswordInputWrap, hiddenToolsUnlocked && pdfPasswordEnabled);
      setElVisible(pageRangeInputWrap, hiddenToolsUnlocked && pageRangeEnabled && !isMerge);
    }

    function syncPdfPasswordToggleUI() {
      if (!pdfPasswordToggle) return;
      pdfPasswordToggle.setAttribute('aria-checked', String(pdfPasswordEnabled));
      pdfPasswordToggle.className = pdfPasswordEnabled
        ? 'touch-btn px-2.5 py-1 rounded-xl border border-emerald-600 bg-emerald-600 text-xs font-semibold text-white transition-all shrink-0'
        : 'touch-btn px-2.5 py-1 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 text-xs font-semibold text-slate-500 dark:text-slate-400 transition-all shrink-0';
      if (pdfPasswordInputWrap) {
        setElVisible(pdfPasswordInputWrap, hiddenToolsUnlocked && pdfPasswordEnabled);
      }
    }

    if (pdfPasswordToggle) {
      pdfPasswordToggle.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        pdfPasswordEnabled = !pdfPasswordEnabled;
        syncPdfPasswordToggleUI();
    syncPageRangeToggleUI();
        invalidatePdfCache();
        if (pdfPasswordEnabled && pdfPasswordInput) {
          setTimeout(() => pdfPasswordInput.focus(), 30);
        }
      });
    }

    if (pdfPasswordInput) {
      pdfPasswordInput.addEventListener('click', (e) => e.stopPropagation());
      pdfPasswordInput.addEventListener('input', () => {
        pdfPasswordText = pdfPasswordInput.value;
        invalidatePdfCache();
      });
    }

    function syncPageRangeToggleUI() {
      if (!pageRangeToggle) return;
      pageRangeToggle.setAttribute('aria-checked', String(pageRangeEnabled));
      pageRangeToggle.className = pageRangeEnabled
        ? 'touch-btn px-2.5 py-1 rounded-xl border border-emerald-600 bg-emerald-600 text-xs font-semibold text-white transition-all shrink-0'
        : 'touch-btn px-2.5 py-1 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 text-xs font-semibold text-slate-500 dark:text-slate-400 transition-all shrink-0';
      if (pageRangeInputWrap) {
        setElVisible(pageRangeInputWrap, hiddenToolsUnlocked && pageRangeEnabled && !directPdfMergeMode);
      }
    }

    if (pageRangeToggle) {
      pageRangeToggle.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        pageRangeEnabled = !pageRangeEnabled;
        syncPageRangeToggleUI();
        invalidatePdfCache();
        if (typeof updatePdfPageCount === 'function') updatePdfPageCount();
        if (pageRangeEnabled && pageRangeInput) {
          setTimeout(() => pageRangeInput.focus(), 30);
        }
      });
    }

    if (pageRangeInput) {
      pageRangeInput.addEventListener('click', (e) => e.stopPropagation());
      pageRangeInput.addEventListener('input', () => {
        pageRangeText = pageRangeInput.value;
        invalidatePdfCache();
        if (typeof updatePdfPageCount === 'function') updatePdfPageCount();
      });
    }

    function syncHandwritingReplaceUI() {
      if (!handwritingReplaceToggle) return;
      const on = Boolean(handwritingReplaceEnabled);
      handwritingReplaceToggle.setAttribute('aria-checked', String(on));
      handwritingReplaceToggle.className = on
        ? 'touch-btn px-2.5 py-1 rounded-xl border border-emerald-600 bg-emerald-600 text-xs font-semibold text-white transition-all shrink-0'
        : 'touch-btn px-2.5 py-1 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 text-xs font-semibold text-slate-500 dark:text-slate-400 transition-all shrink-0';
    }

    if (handwritingReplaceToggle) {
      handwritingReplaceToggle.addEventListener('click', async (e) => {
        e.preventDefault();
        e.stopPropagation();
        handwritingReplaceEnabled = !handwritingReplaceEnabled;
        syncHandwritingReplaceUI();
        if (!handwritingReplaceEnabled) {
          if (typeof showStatus === 'function') {
            showStatus('已關閉「手寫」自動清除。', 'info');
          }
          return;
        }
        if (Array.isArray(images) && images.length > 0 && typeof replaceHandwritingWithComputerText === 'function') {
          let totalReplaced = 0;
          for (let idx = 0; idx < images.length; idx++) {
            const item = images[idx];
            if (!item || !item.dataUrl) continue;
            try {
              const res = await replaceHandwritingWithComputerText(
                item.dataUrl,
                (msg) => { if (typeof showStatus === 'function') showStatus(`第 ${idx + 1}/${images.length} 頁：${msg}`, 'info'); }
              );
              if (res && res.dataUrl && res.replacedCount > 0) {
                item.dataUrl = res.dataUrl;
                item.originalDataUrl = res.dataUrl;
                item.cropRect = null;
                item.cropQuad = null;
                item.isCropped = false;
                const upImg = await loadImageElement(res.dataUrl);
                item.width = upImg.naturalWidth || item.width;
                item.height = upImg.naturalHeight || item.height;
                totalReplaced += res.replacedCount;
              }
            } catch (err) {
              console.warn('手寫字跡轉換失敗:', err);
            }
          }
          if (typeof invalidatePdfCache === 'function') invalidatePdfCache();
          if (typeof renderGrid === 'function') renderGrid();
          if (typeof showStatus === 'function') {
            showStatus(
              totalReplaced > 0
                ? `已自動清除 ${totalReplaced} 處手寫筆跡。`
                : '已完成掃描，未偵測到需清除的手寫筆跡。',
              totalReplaced > 0 ? 'success' : 'info'
            );
          }
        } else if (typeof showStatus === 'function') {
          showStatus('已開啟「手寫」：匯入或開啟時會自動清除圖片中的手寫筆跡。', 'info');
        }
      });
    }
    syncHandwritingReplaceUI();

    function syncMergeModeUI() {
      const isMerge = Boolean(directPdfMergeMode);
      if (mergeModeToggle) {
        mergeModeToggle.setAttribute('aria-checked', String(isMerge));
        mergeModeToggle.className = isMerge
          ? 'touch-btn px-2.5 py-1 rounded-xl border border-emerald-600 bg-emerald-600 text-xs font-semibold text-white transition-all shrink-0'
          : 'touch-btn px-2.5 py-1 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 text-xs font-semibold text-slate-500 dark:text-slate-400 transition-all shrink-0';
        setElVisible(mergeModeToggle, hiddenToolsUnlocked);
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
      nonMergeBtns.forEach((btn) => setElVisible(btn, !isMerge));

      const adjustSlidersRow = document.getElementById('adjustSlidersRow');
      if (adjustSlidersRow) {
        adjustSlidersRow.classList.toggle('hidden', isMerge);
        adjustSlidersRow.style.display = isMerge ? 'none' : 'flex';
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
        cameraBtn.style.display = isMerge ? 'none' : 'inline-flex';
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
        mobileExportJpgBtn.style.display = isMerge ? 'none' : 'flex';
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

    const watermarkCycleOrder = ['none', 'add', 'remove'];
    const watermarkCycleLabels = { none: '無(水)', add: '水', remove: '去水' };

    function syncWatermarkToggleUI() {
      if (!watermarkToggle) return;
      const mode = watermarkCycleOrder.includes(watermarkMode) ? watermarkMode : 'none';
      watermarkMode = mode;
      watermarkEnabled = mode === 'add';
      watermarkToggle.textContent = watermarkCycleLabels[mode] || '無(水)';
      const isActive = mode !== 'none';
      watermarkToggle.className = isActive
        ? 'touch-btn px-2.5 py-1 rounded-xl border border-emerald-600 bg-emerald-600 text-xs font-semibold text-white transition-all shrink-0'
        : 'touch-btn px-2.5 py-1 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 text-xs font-semibold text-slate-500 dark:text-slate-400 transition-all shrink-0';
      if (watermarkInputWrap) {
        setElVisible(watermarkInputWrap, hiddenToolsUnlocked && mode === 'add' && !directPdfMergeMode);
      }
    }

    async function applyWatermarkModeToImportedPdfPages() {
      if (directPdfMergeMode && Array.isArray(directPdfFiles) && directPdfFiles.length > 0) {
        if (watermarkMode === 'remove' && typeof removeWatermarkFromPdfPageImage === 'function') {
          for (let i = 0; i < directPdfFiles.length; i++) {
            const pdfItem = directPdfFiles[i];
            if (!pdfItem) continue;
            if (!pdfItem.rawThumbDataUrl && pdfItem.thumbDataUrl) {
              pdfItem.rawThumbDataUrl = pdfItem.thumbDataUrl;
            }
            if (pdfItem.rawThumbDataUrl) {
              const res = await removeWatermarkFromPdfPageImage(pdfItem.rawThumbDataUrl);
              if (res && res.dataUrl) pdfItem.thumbDataUrl = res.dataUrl;
            if (Array.isArray(pdfItem.pageThumbs)) { pdfItem.pageThumbs = pdfItem.thumbDataUrl ? [pdfItem.thumbDataUrl] : []; }
            }
          }
        } else {
          for (const pdfItem of directPdfFiles) {
            if (pdfItem && pdfItem.rawThumbDataUrl) {
              pdfItem.thumbDataUrl = pdfItem.rawThumbDataUrl;
            }
            if (pdfItem && Array.isArray(pdfItem.pageThumbs)) {
              pdfItem.pageThumbs = pdfItem.thumbDataUrl ? [pdfItem.thumbDataUrl] : [];
            }
          }
        }
        invalidatePdfCache();
        renderGrid();
      }
      if (!Array.isArray(images) || images.length === 0) return;
      const pdfPages = images.filter((it) => it && (it.isPdfPage || it.rawPdfPageDataUrl));
      if (pdfPages.length === 0) return;

      let updated = 0;
      for (let i = 0; i < pdfPages.length; i++) {
        const item = pdfPages[i];
        const rawSrc = item.rawPdfPageDataUrl || item.originalDataUrl;
        if (!rawSrc) continue;
        let nextBaseUrl = rawSrc;
        if (watermarkMode === 'remove' && typeof removeWatermarkFromPdfPageImage === 'function') {
          if (typeof showStatus === 'function') {
            showStatus(`正在移除匯入 PDF 第 ${i + 1} / ${pdfPages.length} 頁水印…`, 'info');
          }
          const res = await removeWatermarkFromPdfPageImage(rawSrc);
          if (res && res.dataUrl) nextBaseUrl = res.dataUrl;
        }
        if (item.originalDataUrl !== nextBaseUrl) {
          item.originalDataUrl = nextBaseUrl;
          const imgEl = await loadImageElement(nextBaseUrl);
          const overlayEl = item.drawOverlayDataUrl ? await loadImageElement(item.drawOverlayDataUrl) : null;
          const mode = item.scanFilter || globalScanFilter;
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
            item.dataUrl = nextBaseUrl;
          }
          updated++;
        }
      }
      if (updated > 0) {
        invalidatePdfCache();
        renderGrid();
      }
    }

    function syncNoteToggleUI() {
      if (!noteToggle) return;
      noteToggle.setAttribute('aria-checked', String(noteEnabled));
      noteToggle.className = noteEnabled
        ? 'touch-btn px-2.5 py-1 rounded-xl border border-emerald-600 bg-emerald-600 text-xs font-semibold text-white transition-all shrink-0'
        : 'touch-btn px-2.5 py-1 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 text-xs font-semibold text-slate-500 dark:text-slate-400 transition-all shrink-0';
      if (noteInputWrap) {
        setElVisible(noteInputWrap, hiddenToolsUnlocked && noteEnabled && !directPdfMergeMode);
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
        }, 1500);

        if (logoTapCount >= 3) {
          logoTapCount = 0;
          if (logoTapTimer) {
            clearTimeout(logoTapTimer);
            logoTapTimer = null;
          }
          hiddenToolsUnlocked = !hiddenToolsUnlocked;
          // 切回隱藏模式時，若先前開著「合併」，自動退出合併模式並還原全部工具與按鈕
          if (!hiddenToolsUnlocked && directPdfMergeMode) {
            directPdfMergeMode = false;
            syncMergeModeUI();
          } else {
            syncHiddenToolsVisibility();
          }
          if (typeof showStatus === 'function') {
            showStatus(hiddenToolsUnlocked ? '已顯示隱藏功能（水／註解／合併／手寫／密／頁頁）' : '已隱藏功能並還原工具列', 'info');
          }
        }
      });
    }

    if (watermarkToggle) {
      watermarkToggle.addEventListener('click', async (e) => {
        e.stopPropagation();
        const curIdx = watermarkCycleOrder.indexOf(watermarkMode);
        watermarkMode = watermarkCycleOrder[(curIdx + 1) % watermarkCycleOrder.length];
        syncWatermarkToggleUI();
        if (watermarkMode === 'add' && watermarkTextInput && !watermarkTextInput.value.trim()) {
          watermarkTextInput.value = '不可傳閱';
          watermarkText = '不可傳閱';
        }
        invalidatePdfCache();
        await applyWatermarkModeToImportedPdfPages();
        renderGrid();
        if (typeof showStatus === 'function') {
          const modeMsg = watermarkMode === 'add'
            ? '已切換為「水」：匯出時加上水印。'
            : watermarkMode === 'remove'
              ? '已切換為「去水」：自動移除匯入 PDF 的水印。'
              : '已切換為「無(水)」：不加水印亦不去水印。';
          showStatus(modeMsg, 'info');
        }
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

    if (brightnessSlider) brightnessSlider.value = globalBrightness;
    if (sharpnessSlider) sharpnessSlider.value = globalSharpness;
    if (pageSizeSelect && DEFAULT_APP_CONFIG.defaultPaperSize) {
      pageSizeSelect.value = DEFAULT_APP_CONFIG.defaultPaperSize;
    }
    if (watermarkTextInput) watermarkTextInput.value = watermarkText;
    if (noteTextInput) noteTextInput.value = noteText;
    detectedFilenameLang = DEFAULT_APP_CONFIG.defaultSubject || 'C';

    syncPageNumberUI();
    syncAutoCropUI();
    syncPerspectiveUI();
    syncFarFocusUI();
    syncFilterButtonUI();
    syncTextBrightBtn();
    syncAdjustLabels();
    syncCycleButtonsUI();
    syncWatermarkToggleUI();
    syncNoteToggleUI();
    syncPdfPasswordToggleUI();
    syncMergeModeUI();
    syncHiddenToolsVisibility();

    // =========================================================================
    // 連續按標題「件」3 次顯示／隱藏底部匯入（CSV）／匯出伺服器更新檔（ZIP）連結
    // =========================================================================
    const secretConfigCharTrigger = document.getElementById('secretConfigCharTrigger');
    const configImportExportBar = document.getElementById('configImportExportBar');
    const configCsvInput = document.getElementById('configCsvInput');
    const importConfigCsvLink = document.getElementById('importConfigCsvLink');
    const exportConfigCsvLink = document.getElementById('exportConfigCsvLink');
    const exportServerFilesLink = document.getElementById('exportServerFilesLink');

    let charTapCount = 0;
    let charTapTimer = null;
    let configBarVisible = false;

    if (secretConfigCharTrigger) {
      secretConfigCharTrigger.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        charTapCount += 1;
        if (charTapTimer) clearTimeout(charTapTimer);
        charTapTimer = setTimeout(() => {
          charTapCount = 0;
        }, 1500);

        if (charTapCount >= 3) {
          charTapCount = 0;
          if (charTapTimer) {
            clearTimeout(charTapTimer);
            charTapTimer = null;
          }
          configBarVisible = !configBarVisible;
          setElVisible(configImportExportBar, configBarVisible);
          if (configBarVisible && configImportExportBar) {
            configImportExportBar.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
          }
          if (typeof showStatus === 'function') {
            showStatus(configBarVisible ? '已顯示底部 CSV 匯入／匯出列' : '已隱藏底部 CSV 匯入／匯出列', 'info');
          }
        }
      });
    }

    function parseCsvLine(line) {
      const out = [];
      let cur = '';
      let inQuotes = false;
      for (let i = 0; i < line.length; i++) {
        const ch = line[i];
        if (ch === '"') {
          if (inQuotes && line[i + 1] === '"') {
            cur += '"';
            i++;
          } else {
            inQuotes = !inQuotes;
          }
        } else if (ch === ',' && !inQuotes) {
          out.push(cur.trim());
          cur = '';
        } else {
          cur += ch;
        }
      }
      out.push(cur.trim());
      return out;
    }

    function parseBoolVal(v, fallback) {
      const s = String(v || '').trim().toLowerCase();
      if (['true', '1', 'yes', 'on', '開'].includes(s)) return true;
      if (['false', '0', 'no', 'off', '關'].includes(s)) return false;
      return fallback;
    }

    function applyImportedCsvText(csvText) {
      const lines = (csvText || '').replace(/^\uFEFF/, '').split(/\r?\n/).filter((l) => l.trim() && !l.trim().startsWith('#'));
      if (lines.length === 0) {
        throw new Error('CSV 檔案內容為空');
      }

      const nextCfg = JSON.parse(JSON.stringify(DEFAULT_APP_CONFIG));

      for (let i = 0; i < lines.length; i++) {
        const cols = parseCsvLine(lines[i]);
        if (cols.length < 2) continue;
        const c0 = cols[0].trim();
        const c1 = cols[1].trim();
        const c2 = (cols[2] || '').trim();
        if (i === 0 && ['key', 'setting', '項目', '欄位'].includes(c0.toLowerCase())) continue;

        const key = c0;
        const val = c1;

        if (key === 'subjects') {
          const parsedSubjs = val.split(/[|;、]/)
            .map((entry) => entry.trim())
            .filter(Boolean)
            .map((entry) => {
              const pair = entry.split(':');
              const code = (pair[0] || '').trim();
              const label = (pair[1] || pair[0] || '').trim();
              return code ? { code, label } : null;
            })
            .filter(Boolean);
          if (parsedSubjs.length > 0) nextCfg.subjects = parsedSubjs;
        }
        else if (key === 'defaultSubject' && val) nextCfg.defaultSubject = val;
        else if (key === 'defaultItem') nextCfg.defaultItem = val;
        else if (key === 'defaultNum') nextCfg.defaultNum = val;
        else if (key === 'defaultEndTag') nextCfg.defaultEndTag = val;
        else if (key === 'autoCropEnabled') nextCfg.autoCropEnabled = parseBoolVal(val, nextCfg.autoCropEnabled);
        else if (key === 'perspectiveCorrectEnabled') nextCfg.perspectiveCorrectEnabled = parseBoolVal(val, nextCfg.perspectiveCorrectEnabled);
        else if (key === 'farFocusEnabled') nextCfg.farFocusEnabled = parseBoolVal(val, nextCfg.farFocusEnabled);
        else if (key === 'globalScanFilter' && ['none_bw', 'none', 'bw', 'color_bw', 'color', 'raw'].includes(val)) nextCfg.globalScanFilter = val;
        else if (key === 'textBrightMode' && ['text12', 'full', 'text28'].includes(val)) nextCfg.textBrightMode = val;
        else if (key === 'globalBrightness' && Number.isFinite(Number(val))) nextCfg.globalBrightness = Math.max(-60, Math.min(60, Number(val)));
        else if (key === 'globalSharpness' && Number.isFinite(Number(val))) nextCfg.globalSharpness = Math.max(0, Math.min(100, Number(val)));
        else if (key === 'selectedOrientation' && ['portrait', 'landscape'].includes(val)) nextCfg.selectedOrientation = val;
        else if (key === 'selectedMargin' && [0, 10, 20].includes(Number(val))) nextCfg.selectedMargin = Number(val);
        else if (key === 'selectedImageFit' && ['cover', 'contain'].includes(val)) nextCfg.selectedImageFit = val;
        else if (key === 'selectedQuality' && [0.83, 0.65, 0.45, 0.98].includes(Number(val))) nextCfg.selectedQuality = Number(val);
        else if (key === 'defaultPaperSize' && ['a4', 'f4', 'fit'].includes(val.toLowerCase())) nextCfg.defaultPaperSize = val.toLowerCase();
        else if (key === 'pageNumberMode' && ['all', 'pdf_only', 'none'].includes(val)) {
          nextCfg.pageNumberMode = val;
          nextCfg.showPageNumbers = val !== 'none';
        }
        else if (key === 'showPageNumbers') {
          const b = parseBoolVal(val, nextCfg.showPageNumbers);
          nextCfg.showPageNumbers = b;
          nextCfg.pageNumberMode = b ? 'all' : 'none';
        }
        else if (key === 'watermarkMode' && ['none', 'add', 'remove'].includes(val)) {
          nextCfg.watermarkMode = val;
          nextCfg.watermarkEnabled = val === 'add';
        }
        else if (key === 'watermarkEnabled') {
          const b = parseBoolVal(val, nextCfg.watermarkEnabled);
          nextCfg.watermarkEnabled = b;
          nextCfg.watermarkMode = b ? 'add' : 'none';
        }
        else if (key === 'watermarkText') nextCfg.watermarkText = val;
        else if (key === 'noteEnabled') nextCfg.noteEnabled = parseBoolVal(val, nextCfg.noteEnabled);
        else if (key === 'noteText') nextCfg.noteText = val;
        else if (key.startsWith('sub_single_')) {
          const singleKey = key.slice('sub_single_'.length).trim();
          if (singleKey && val) {
            if (!nextCfg.sub_single) nextCfg.sub_single = {};
            nextCfg.sub_single[singleKey] = val;
          }
        }
        else if (key.startsWith('sub_inline_')) {
          const inlineKey = key.slice('sub_inline_'.length).trim();
          if (inlineKey && val.includes('-')) {
            if (!nextCfg.sub_inline) nextCfg.sub_inline = {};
            nextCfg.sub_inline[inlineKey] = val;
          }
        }
        else if (key.startsWith('sub_stacked_')) {
          const stackedKey = key.slice('sub_stacked_'.length).trim();
          if (stackedKey && (val.includes('/') || val.includes('-'))) {
            if (!nextCfg.sub_stacked) nextCfg.sub_stacked = {};
            nextCfg.sub_stacked[stackedKey] = val;
          }
        }
        else if (key.startsWith('menu_') || ['sub_1_9', 'sub_1_10'].includes(key)) {
          const rawTokens = val.includes('|') || val.includes(';') || val.includes('、')
            ? [val]
            : (cols.length > 2 ? cols.slice(1) : [val]);
          const items = rawTokens
            .flatMap((chunk) => String(chunk || '').split(/[|;、]/))
            .map((s) => s.trim())
            .filter(Boolean);
          if (items.length > 0) nextCfg[key] = items;
        }
      }

      Object.assign(DEFAULT_APP_CONFIG, nextCfg);
      try {
        localStorage.setItem(CUSTOM_CONFIG_STORAGE_KEY, JSON.stringify(DEFAULT_APP_CONFIG));
      } catch (_) {}

      // 立即套用到目前畫面狀態
      autoCropEnabled = Boolean(DEFAULT_APP_CONFIG.autoCropEnabled);
      perspectiveCorrectEnabled = Boolean(DEFAULT_APP_CONFIG.perspectiveCorrectEnabled);
      farFocusEnabled = Boolean(DEFAULT_APP_CONFIG.farFocusEnabled);
      globalScanFilter = DEFAULT_APP_CONFIG.globalScanFilter;
      textBrightMode = DEFAULT_APP_CONFIG.textBrightMode;
      globalBrightness = DEFAULT_APP_CONFIG.globalBrightness;
      globalSharpness = DEFAULT_APP_CONFIG.globalSharpness;
      selectedOrientation = DEFAULT_APP_CONFIG.selectedOrientation;
      selectedMargin = DEFAULT_APP_CONFIG.selectedMargin;
      selectedImageFit = DEFAULT_APP_CONFIG.selectedImageFit;
      selectedQuality = DEFAULT_APP_CONFIG.selectedQuality;
      pageNumberMode = DEFAULT_APP_CONFIG.pageNumberMode || (DEFAULT_APP_CONFIG.showPageNumbers ? 'all' : 'none');
      showPageNumbers = pageNumberMode !== 'none';
      watermarkMode = DEFAULT_APP_CONFIG.watermarkMode || (DEFAULT_APP_CONFIG.watermarkEnabled ? 'add' : 'none');
      watermarkEnabled = watermarkMode === 'add';
      watermarkText = DEFAULT_APP_CONFIG.watermarkText;
      noteEnabled = Boolean(DEFAULT_APP_CONFIG.noteEnabled);
      noteText = DEFAULT_APP_CONFIG.noteText;

      if (brightnessSlider) brightnessSlider.value = globalBrightness;
      if (sharpnessSlider) sharpnessSlider.value = globalSharpness;
      if (pageSizeSelect) pageSizeSelect.value = DEFAULT_APP_CONFIG.defaultPaperSize;
      if (watermarkTextInput) watermarkTextInput.value = watermarkText;
      if (noteTextInput) noteTextInput.value = noteText;

      SUB_1_9_LABELS.clear();
      (DEFAULT_APP_CONFIG.sub_1_9 || []).forEach((x) => SUB_1_9_LABELS.add(x));
      SUB_1_10_LABELS.clear();
      (DEFAULT_APP_CONFIG.sub_1_10 || []).forEach((x) => SUB_1_10_LABELS.add(x));
      if (Array.isArray(DEFAULT_APP_CONFIG.subjects) && DEFAULT_APP_CONFIG.subjects.length > 0) {
        filenameLangCycle = DEFAULT_APP_CONFIG.subjects.map((s) => ({ code: s.code, label: s.label || s.code }));
      }
      rebuildFilenameShortcutButtons();

      const subj = DEFAULT_APP_CONFIG.defaultSubject || 'C';
      const item = DEFAULT_APP_CONFIG.defaultItem || '中默';
      const num = DEFAULT_APP_CONFIG.defaultNum || '1';
      const tag = isNoEndTagLabel(item) ? '' : (DEFAULT_APP_CONFIG.defaultEndTag || '');
      const code = filenameLangCode(subj);
      const lab = filenameLabelForCode(item);
      pdfFilenameInput.value = `${gradePrefix}${code}_${lab}${num}${tag ? '_' + tag : ''}`;

      syncPageNumberUI();
      syncAutoCropUI();
      syncPerspectiveUI();
      syncFarFocusUI();
      syncFilterButtonUI();
      syncTextBrightBtn();
      syncAdjustLabels();
      syncCycleButtonsUI();
      syncWatermarkToggleUI();
      syncNoteToggleUI();
      syncEndTagButtons();
      showFilenameShortcuts(subj);
      highlightActiveMainShortcut(subj, item);
      invalidatePdfCache();
      renderGrid();
    }

    function buildCurrentConfigCsv() {
      const esc = (v) => {
        const s = String(v ?? '');
        return /[,"\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
      };
      const rows = [
        ['key', 'value', 'description'],
        ['subjects', (filenameLangCycle || []).map((s) => `${s.code}:${s.label}`).join('|'), '科目循環選單 (格式: 代碼:顯示字|代碼:顯示字，例如 C:中|E:英|M:數|人:人|科:科|音:音)'],
        ['defaultSubject', DEFAULT_APP_CONFIG.defaultSubject, '預設科目代碼 (需存在於 subjects 中，例如 科)'],
        ['defaultItem', DEFAULT_APP_CONFIG.defaultItem, '預設作業項目 (如 科工 / 中默 / dict)'],
        ['defaultNum', DEFAULT_APP_CONFIG.defaultNum, '預設編號 (如 1)'],
        ['defaultEndTag', DEFAULT_APP_CONFIG.defaultEndTag, '預設結尾標籤 (Fill / Ans / 留空)'],
        ['autoCropEnabled', autoCropEnabled, '裁切 (true / false)'],
        ['perspectiveCorrectEnabled', perspectiveCorrectEnabled, '校正 (true / false)'],
        ['farFocusEnabled', farFocusEnabled, '遠焦 (true / false)'],
        ['globalScanFilter', globalScanFilter, '濾鏡 (none_bw / none / bw / color_bw / color / raw)'],
        ['textBrightMode', textBrightMode, '文字亮度模式 (text12 / full / text28)'],
        ['globalBrightness', globalBrightness, '亮度 (-60 ~ 60)'],
        ['globalSharpness', globalSharpness, '銳利度 (0 ~ 100)'],
        ['selectedOrientation', selectedOrientation, '方向 (portrait / landscape)'],
        ['selectedMargin', selectedMargin, '邊距 (0 / 10 / 20)'],
        ['selectedImageFit', selectedImageFit, '縮放 (cover / contain)'],
        ['selectedQuality', selectedQuality, '畫質 (0.83 / 0.65 / 0.45 / 0.98)'],
        ['defaultPaperSize', pageSizeSelect ? pageSizeSelect.value : 'a4', '紙張 (a4 / f4 / fit)'],
        ['pageNumberMode', pageNumberMode, '頁碼模式 (all=頁碼:PDF+JPG / pdf_only=P碼:只限PDF / none=無頁:皆無)'],
        ['watermarkMode', watermarkMode, '水印模式 (none=無 / add=水:加水印 / remove=去水:移除匯入PDF水印)'],
        ['watermarkText', watermarkText, '預設水印文字'],
        ['noteEnabled', noteEnabled, '註解預設開關 (true / false)'],
        ['noteText', noteText, '預設註解文字'],
        ...filenameLangCycle.map((s) => [`menu_${s.code}`, (DEFAULT_APP_CONFIG[`menu_${s.code}`] || []).join('|'), `${s.label} (${s.code}) 快捷選單 (以 | 分隔)`]),
        ['sub_1_9', (DEFAULT_APP_CONFIG.sub_1_9 || []).join('|'), '顯示 1..9 編號的項目 (以 | 分隔)'],
        ['sub_1_10', (DEFAULT_APP_CONFIG.sub_1_10 || []).join('|'), '顯示 1..10 編號的項目 (以 | 分隔)'],
        ...Object.entries(DEFAULT_APP_CONFIG.sub_single || {}).map(([k, v]) => [`sub_single_${k}`, v, '單行 sub 選單 (格式: 上|下)']),
        ...Object.entries(DEFAULT_APP_CONFIG.sub_inline || {}).map(([k, v]) => [`sub_inline_${k}`, v, '同一行 sub - sub-sub 選單 (格式: 1|2|3 - A|B|C)']),
        ...Object.entries(DEFAULT_APP_CONFIG.sub_stacked || {}).map(([k, v]) => [`sub_stacked_${k}`, v, '分兩行 sub / sub-sub 選單 (格式: v1u|v2u|v3u / 1|2|3|4|5|6|7|8|9|10)'])
      ];
      return '\uFEFF' + rows.map((r) => r.map(esc).join(',')).join('\r\n');
    }

    async function exportUpdatedServerFilesZip() {
      if (typeof JSZip === 'undefined') {
        showStatus('ZIP 元件未載入，無法打包更新檔案。', 'error');
        return;
      }
      showStatus('正在產生完整更新檔案包 (ZIP)…', 'info');

      const ver = window.__APP_VER__ || '2026.12.05.76';
      const nextVer = ver + '_custom';

      const textPaths = [
        'index.html',
        'manifest.json',
        'styles.css',
        'js/state.js',
        'js/camera.js',
        'js/ui-controls.js',
        'js/image-proc.js',
        'js/editors.js',
        'js/gallery-files.js',
        'js/export.js'
      ];

      const binaryPaths = [
        'assets/icon-64.png',
        'assets/icon-180.png',
        'assets/icon-192.png',
        'assets/icon-192-4.png',
        'assets/icon-512.png'
      ];

      const fetchedTexts = {};
      for (const p of textPaths) {
        try {
          const resp = await fetch(`${p}?v=${encodeURIComponent(ver)}`, { cache: 'no-store' });
          if (resp && resp.ok) {
            fetchedTexts[p] = await resp.text();
          }
        } catch (_) {}
      }

      const fetchedBinaries = {};
      for (const p of binaryPaths) {
        try {
          const resp = await fetch(`${p}?v=${encodeURIComponent(ver)}`, { cache: 'no-store' });
          if (resp && resp.ok) {
            fetchedBinaries[p] = await resp.arrayBuffer();
          }
        } catch (_) {}
      }

      let idxText = fetchedTexts['index.html'] || (document.documentElement ? document.documentElement.outerHTML : '');
      let stateText = fetchedTexts['js/state.js'] || '';
      let uiText = fetchedTexts['js/ui-controls.js'] || '';

      // 1) 更新 index.html 版本號以清除舊快取
      if (idxText) {
        idxText = idxText.replace(/var APP_VERSION = '[^']+';/, `var APP_VERSION = '${nextVer}';`);
      }

      // 2) 將目前設定寫死回 js/state.js 的 DEFAULT_APP_CONFIG
      const exportedConfigObj = {
        defaultSubject: DEFAULT_APP_CONFIG.defaultSubject,
        defaultItem: DEFAULT_APP_CONFIG.defaultItem,
        defaultNum: DEFAULT_APP_CONFIG.defaultNum,
        defaultEndTag: DEFAULT_APP_CONFIG.defaultEndTag,
        autoCropEnabled,
        perspectiveCorrectEnabled,
        farFocusEnabled,
        globalScanFilter,
        textBrightMode,
        globalBrightness,
        globalSharpness,
        selectedOrientation,
        selectedMargin,
        selectedImageFit,
        selectedQuality,
        defaultPaperSize: pageSizeSelect ? pageSizeSelect.value : 'a4',
        pageNumberMode,
        showPageNumbers,
        watermarkMode,
        watermarkEnabled,
        watermarkText,
        noteEnabled,
        noteText,
        subjects: filenameLangCycle,
        ...Object.fromEntries(filenameLangCycle.map((s) => [`menu_${s.code}`, DEFAULT_APP_CONFIG[`menu_${s.code}`] || []])),
        sub_1_9: DEFAULT_APP_CONFIG.sub_1_9,
        sub_1_10: DEFAULT_APP_CONFIG.sub_1_10,
        sub_single: DEFAULT_APP_CONFIG.sub_single || {},
        sub_inline: DEFAULT_APP_CONFIG.sub_inline || {},
        sub_stacked: DEFAULT_APP_CONFIG.sub_stacked || {}
      };

      const cfgJsonPretty = JSON.stringify(exportedConfigObj, null, 6).replace(/\n\}$/, '\n    }');
      if (stateText) {
        stateText = stateText.replace(
          /const DEFAULT_APP_CONFIG = Object\.assign\(\{[\s\S]*?\}, savedCustomConfig \|\| \{\}\);/,
          `const DEFAULT_APP_CONFIG = Object.assign(${cfgJsonPretty}, savedCustomConfig || {});`
        );
      }

      // 3) 同步更新 js/ui-controls.js 預設啟動科目高亮
      if (uiText) {
        uiText = uiText.replace(
          /showFilenameShortcuts\('科'\);\s*if \(typeof highlightActiveMainShortcut === 'function'\) \{\s*highlightActiveMainShortcut\('科', '科工'\);\s*\}/,
          `showFilenameShortcuts(${JSON.stringify(exportedConfigObj.defaultSubject)});
    if (typeof highlightActiveMainShortcut === 'function') {
      highlightActiveMainShortcut(${JSON.stringify(exportedConfigObj.defaultSubject)}, ${JSON.stringify(exportedConfigObj.defaultItem)});
    }`
        );
      }

      const zip = new JSZip();
      if (idxText) zip.file('index.html', idxText);
      if (fetchedTexts['manifest.json']) zip.file('manifest.json', fetchedTexts['manifest.json']);
      if (fetchedTexts['styles.css']) zip.file('styles.css', fetchedTexts['styles.css']);
      if (stateText) zip.file('js/state.js', stateText);
      for (const p of ['js/camera.js', 'js/image-proc.js', 'js/editors.js', 'js/gallery-files.js', 'js/export.js']) {
        if (fetchedTexts[p]) zip.file(p, fetchedTexts[p]);
      }
      zip.file('js/ui-controls.js', uiText || ui_js);
      for (const [p, buf] of Object.entries(fetchedBinaries)) {
        zip.file(p, buf);
      }
      zip.file('pdfmerge-config.csv', buildCurrentConfigCsv());

      const zipBlob = await zip.generateAsync({ type: 'blob', compression: 'DEFLATE', compressionOptions: { level: 6 } });
      downloadBlobAsFile(zipBlob, 'pdf-merge-server-update.zip');
      showStatus('已匯出完整更新包（含 index.html、manifest.json、styles.css、js/*、assets/* 與設定 CSV）。', 'success');
    }

    if (importConfigCsvLink && configCsvInput) {
      importConfigCsvLink.addEventListener('click', async (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (typeof window.showOpenFilePicker === 'function') {
          try {
            const handles = await window.showOpenFilePicker({
              multiple: false,
              excludeAcceptAllOption: true,
              types: [
                {
                  description: 'CSV 設定檔 (*.csv)',
                  accept: { 'text/csv': ['.csv'] }
                }
              ]
            });
            if (handles && handles.length > 0) {
              const file = await handles[0].getFile();
              const text = await file.text();
              applyImportedCsvText(text);
              showStatus(`已匯入「${file.name}」並更新預設數值與檔名選單！`, 'success');
            }
            return;
          } catch (err) {
            if (err && err.name === 'AbortError') return;
          }
        }
        configCsvInput.setAttribute('accept', '.csv');
        configCsvInput.value = '';
        configCsvInput.click();
      });

      configCsvInput.addEventListener('change', async (e) => {
        const file = e.target.files && e.target.files[0];
        if (!file) return;
        try {
          const text = await file.text();
          applyImportedCsvText(text);
          showStatus(`已匯入「${file.name}」並更新預設數值與檔名選單！`, 'success');
        } catch (err) {
          console.error('匯入 CSV 失敗:', err);
          showStatus(`匯入失敗：${(err && err.message) || 'CSV 格式錯誤'}`, 'error');
        } finally {
          try { configCsvInput.value = ''; } catch (_) {}
        }
      });
    }

    if (exportConfigCsvLink) {
      exportConfigCsvLink.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        const csvBlob = new Blob([buildCurrentConfigCsv()], { type: 'text/csv;charset=utf-8;' });
        downloadBlobAsFile(csvBlob, 'pdfmerge-config.csv');
        showStatus('已匯出目前設定為 pdfmerge-config.csv。', 'success');
      });
    }

    if (exportServerFilesLink) {
      exportServerFilesLink.addEventListener('click', async (e) => {
        e.preventDefault();
        e.stopPropagation();
        try {
          await exportUpdatedServerFilesZip();
        } catch (err) {
          console.error('匯出更新檔案失敗:', err);
          showStatus('匯出更新檔案失敗，請確認以網站伺服器開啟頁面後重試。', 'error');
        }
      });
    }

