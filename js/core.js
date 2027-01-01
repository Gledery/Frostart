/* =========================================
   core.js  —  应用骨架与全局状态
   职责：全局状态变量 / 常量 / 应用初始化 / 设置应用 /
         语言切换 / 搜索 / 宽度单位 /
         存储用量 / 数据管理 / 更新检查 / 颜文字开关
   加载顺序：权威脚本顺序见 AGENTS.md §2（newtab.html 的 <script> 顺序不可调换）
   架构说明：目前各模块共享全局作用域，正在逐步模块化。小型低风险改动可直接提 PR；涉及整体架构的改动请先在 Issue 中讨论。
   详见 CONTRIBUTING.md。
   ========================================= */
/* 可变状态集中管理：减少裸全局变量，降低重名风险
   所有模块共享 Frostart.state.xxx 读写，替代原来的散装 let。 */
const Frostart = window.Frostart || {};
Frostart.state = {
    editingShortcutId: null,
    pendingIconStyle: null,       // 快捷方式编辑：待提交的裁切/背景
    pendingEngineIcon: '',        // 自定义引擎编辑：待提交的图标源
    pendingEngineIconStyle: null, // 自定义引擎编辑：待提交的裁切/背景
    // services.js：主题应用状态
    themeAppliedOnce: false,      // 是否已应用过主题（载入首次不算切换）
    blobAlphaCache: null,         // 光斑 alpha 缓存（主题切换时清空）
    // services.js：时钟渲染缓存
    timeEl: null,                 // #time / #date DOM 引用缓存
    dateEl: null,
    lastDateKey: '',              // 日期字符串缓存键
    cachedDateStr: '',            // 日期字符串缓存值
    lunarFmt: null,               // 农历 Intl 格式化器
    // core.js：搜索建议
    suggest: {
        pendingQuery: '',         // 最近一次请求建议的输入
        items: [],                // 当前面板渲染的条目 {type, label, sub, url}
        activeIndex: -1,          // 键盘选中的条目下标
        cache: new Map(),         // engineKey+query → 联想词数组的短时缓存
        inputSeq: 0,              // 竞态序号：只渲染最后一次输入的结果
        abort: null,              // 进行中的联想请求控制器
        debounceTimer: null,      // 输入防抖计时器
        composing: false,         // IME 组合输入中（拼音期间不拉建议）
    },
};

document.addEventListener('DOMContentLoaded', async () => {
    // 1. 首屏同步初始化：用 localStorage 镜像（缺失时用默认值）完整渲染首屏，
    //    时钟文本、快捷方式、引擎图标、文本色在首帧前全部就位，消除
    //    「首绘只有搜索框、其余元素等 chrome.storage 异步返回后才补齐」的布局跳动
    if (!SettingsManager.loadSync()) {
        SettingsManager.settings = { ...SettingsManager.defaultSettings };
    }
    initializeApp();

    // 2. 权威设置校正：chrome.storage 返回后重应用权威值（镜像缺失或过期的场景）。
    //    应用函数全部幂等，值未变时无任何视觉影响；唯一有破坏性的是快捷方式
    //    DOM 重建——会替换掉正在播放入场动画的首绘元素，因此仅在快捷方式数据
    //    真变化时才重建
    const mirrorShortcuts = JSON.stringify(SettingsManager.get('shortcuts'));
    await SettingsManager.load();
    const langBefore = I18N.lang;
    I18N.setLang(SettingsManager.get('lang') || 'auto');
    document.documentElement.classList.add('wp-instant');
    applyTheme(SettingsManager.get('theme'));
    if (I18N.lang !== langBefore) {
        applyLanguageChange();
    } else {
        applySettings();
        updateTime();
        if (JSON.stringify(SettingsManager.get('shortcuts')) !== mirrorShortcuts) {
            renderShortcuts();
            renderShortcutsList();
        }
        renderCustomEngines();
        renderEnginePopup();
        rebuildSettingsSearchIndex();
    }
    // 颜文字开关校正（镜像缺失时按默认值开启过）
    const kaomojiEnabled = SettingsManager.get('kaomoji') !== false;
    const kaomojiToggle = document.getElementById('kaomoji-toggle');
    if (kaomojiToggle) kaomojiToggle.checked = kaomojiEnabled;
    applyKaomojiState(kaomojiEnabled);
    requestAnimationFrame(() => document.documentElement.classList.remove('wp-instant'));
});

/* 空闲时段执行：非首屏必需的网络请求与后台任务延后到浏览器空闲时，
   不与首屏渲染竞争；requestIdleCallback 不可用时退回短延时 */
function whenIdle(fn) {
    if (typeof requestIdleCallback === 'function') {
        requestIdleCallback(fn);
    } else {
        setTimeout(fn, 2000);
    }
}

function initializeApp() {
    initFaviconFallback();
    bindThemeButtons();        // 绑定主题按钮事件（只一次）
    applyTheme(SettingsManager.get('theme'));  // 先确定主题，applyTextColors 依赖 data-theme 解析默认色
    syncThemeUI();             // 同步主题按钮选中态
    // 首屏：临时禁用所有颜色过渡（wp-instant 覆盖 :root 与壁纸层），
    // 避免从 initial-value 到用户保存值出现一次 0.8s 颜色过渡闪动；
    // 下一帧移除，恢复正常过渡行为。
    document.documentElement.classList.add('wp-instant');
    applySettings();
    requestAnimationFrame(() => {
        document.documentElement.classList.remove('wp-instant');
    });
    initAccentPicker();
    initDarkBasePicker();
    initLanguage();
    initKaomojiToggle();
    initTime();
    initTimeFormat();
    initSearch();
    initKeyboardShortcuts();
    initShortcuts();
    initSettingsDrawer();
    initTabs();
    initModal();
    initDataManagement();
    initStorageIndicator();
    initSliders();
    initWallpaperSettings();
    // 必应每日壁纸：按天检查并静默更新（已有当天缓存则直接复用），挪入空闲时段
    if (SettingsManager.get('wallpaperMode') === 'bing') {
        whenIdle(() => refreshBingWallpaper());
    }
    // 搜索建议端点空闲预热：提前建立连接并缓存一组结果，减少首次输入的等待
    whenIdle(() => warmUpSuggestions());
    initSearchEngine();
    initFontSetting();
    initClockFont();
    initSwitches();
    initTextColors();
    initContextMenu();
    initDragSort();
    initCustomEngines();
    initEnginePopup();
    initIconEditor();
    initWidthUnitToggle();
    initSettingsSearch();
    initPackager();
    initUpdateCheck();
    // 首屏渲染完成，解除动画时间线冻结（newtab.html 静态挂上的 anim-hold）：
    // 与首绘同一任务轮内解冻，全部入场动画从首帧统一起跑
    document.documentElement.classList.remove('anim-hold');
}

/* =========================================
   应用设置到 DOM
   ========================================= */
/* 布局类 CSS 变量统一应用：首屏 localStorage 快路径与 applySettings 共用，
   新增纯 setProperty 的布局设置加在这里，避免两处漂移 */
function applyLayoutVars(settings) {
    const root = document.documentElement;
    root.style.setProperty('--blur-amount', `${settings.blur}px`);
    root.style.setProperty('--icon-size', `${settings.iconSize}px`);
    root.style.setProperty('--border-radius', `${settings.borderRadius}px`);
    root.style.setProperty('--shortcut-gap', `${settings.shortcutGap}px`);
    root.style.setProperty('--shortcut-name-size', settings.shortcutNameSize === 0 ? '0px' : `${settings.shortcutNameSize}px`);
    root.style.setProperty('--clock-size', `${settings.clockSize}px`);
    root.style.setProperty('--search-width', `${settings.searchWidth}px`);
    root.style.setProperty('--search-height', `${settings.searchHeight}px`);
    root.style.setProperty('--content-position', settings.contentPosition);
    document.body.classList.toggle('hide-shortcut-names', settings.shortcutNameSize === 0);
    document.body.classList.toggle('icon-glass', settings.iconGlass !== false);
}

function applySettings() {
    const settings = SettingsManager.getAll();
    const root = document.documentElement;

    // 自定义主题色（空值=移除覆盖，回归主题默认 accent）
    applyAccentColor(settings.accentColor);
    // 深色基准色（空值=移除覆盖，回归令牌默认基准灰）
    applyDarkBaseColor(settings.darkBaseColor);

    applyLayoutVars(settings);
    applySearchRadiusValue(settings.searchRadius >= 9999 ? SEARCH_RADIUS_MAX : settings.searchRadius);
    const maxWidthValue = settings.iconMaxWidthUnit === '%' ? `${settings.iconMaxWidth}%` : `${settings.iconMaxWidth}px`;
    root.style.setProperty('--icon-max-width', maxWidthValue);
    // 同步宽度单位切换按钮 + 滑块范围（导入/重置后单位可能变化）
    syncWidthUnitUI(settings.iconMaxWidthUnit);

    // 图标背景透明度
    applyIconBgOpacity(settings.iconBgOpacity);

    applyWallpaper(settings);
    applyFont(settings.customFont);
    applyClockFont(settings.clockFont);
    applyTextColors(settings);
    updateSliderValues();
    updateWallpaperUI(settings);
    renderSearchEngineGrid();
    updateSearchEngineUI(settings.searchEngine);
    updateSearchEngineIndicator();
    updateSwitchUI(settings);
    updateTimeFormatUI(settings.timeFormat);
    updateFontPresets(settings.customFont);
    updateClockFontPresets(settings.clockFont);
    syncLanguageUI();
}

/* =========================================
   角落颜文字开关
   ========================================= */
/* 应用颜文字开关状态到组件（初始化与首屏校正共用） */
function applyKaomojiState(enabled) {
    if (!window.KaomojiWidget) return;
    if (enabled) {
        if (!window.KaomojiWidget.isActive()) window.KaomojiWidget.init();
    } else {
        if (window.KaomojiWidget.isActive()) window.KaomojiWidget.destroy();
    }
}

function initKaomojiToggle() {
    const toggle = document.getElementById('kaomoji-toggle');
    if (!toggle) return;

    // 初始态
    toggle.checked = SettingsManager.get('kaomoji') !== false;
    applyKaomojiState(toggle.checked);

    // 开关变化时实时响应
    toggle.addEventListener('change', () => {
        SettingsManager.set('kaomoji', toggle.checked);
        applyKaomojiState(toggle.checked);
    });
}

/* =========================================
   语言（界面国际化）
   ========================================= */
/* 同步语言下拉选中态（初始化 / 导入 / 重置后通用） */
function syncLanguageUI() {
    const lang = SettingsManager.get('lang') || 'auto';
    const select = document.getElementById('language-select');
    if (select) FrostartSelect.setValue(select, lang, true);
}

function initLanguage() {
    syncLanguageUI();
    const select = document.getElementById('language-select');
    if (!select) return;
    select.addEventListener('selectchange', (e) => {
        SettingsManager.set('lang', e.detail.value);
        applyLanguageChange();
    });
}

/* 切换语言后：刷新 I18N 当前语言、静态文案与所有动态生成的 UI */
function applyLanguageChange() {
    I18N.setLang(SettingsManager.get('lang') || 'auto');
    applySettings();           // 滑块文字、壁纸面板、引擎网格等
    renderShortcutsList();
    renderCustomEngines();
    renderEnginePopup();
    rebuildSettingsSearchIndex();
    updateTime();
    updateButtonState(SettingsManager.VERSION);
}

/* =========================================
   搜索
   ========================================= */
function initSearch() {
    const searchInput = document.getElementById('search-input');

    searchInput.addEventListener('keydown', (e) => {
        const state = Frostart.state.suggest;
        if (e.isComposing || state.composing) return;
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
            if (!state.items.length) return;
            e.preventDefault();
            setActiveSuggest(state.activeIndex + (e.key === 'ArrowDown' ? 1 : -1));
        } else if (e.key === 'Enter') {
            const active = state.activeIndex >= 0 ? state.items[state.activeIndex] : null;
            if (active) {
                e.preventDefault();
                executeSuggestItem(active);
            } else if (searchInput.value.trim()) {
                navigateSearch(searchInput.value.trim());
            }
        } else if (e.key === 'Escape') {
            const panel = document.getElementById('suggest-panel');
            if (panel.classList.contains('show')) {
                e.preventDefault();
                hideSuggestPanel();
            }
        } else if (e.key === 'Tab') {
            const active = state.activeIndex >= 0 ? state.items[state.activeIndex] : null;
            if (active) {
                e.preventDefault();
                searchInput.value = active.label;
                updateSuggestionsDebounced();
            }
        }
    });

    searchInput.addEventListener('input', () => {
        if (Frostart.state.suggest.composing) return;
        updateSuggestionsDebounced();
    });
    // 拼音组合输入期间不拉建议，选词结束再统一刷新
    searchInput.addEventListener('compositionstart', () => {
        Frostart.state.suggest.composing = true;
    });
    searchInput.addEventListener('compositionend', () => {
        Frostart.state.suggest.composing = false;
        updateSuggestionsDebounced();
    });
    searchInput.addEventListener('focus', () => {
        if (searchInput.value.trim() && Frostart.state.suggest.items.length) showSuggestPanel();
    });
    searchInput.addEventListener('blur', () => {
        hideSuggestPanel();
    });
    // 面板位置在显示时按搜索框计算，窗口尺寸变化时重对齐
    window.addEventListener('resize', () => {
        if (document.getElementById('suggest-panel').classList.contains('show')) positionSuggestPanel();
    });

    updateSearchEngineIndicator();
}

/* =========================================
   搜索建议
   联想词统一由 Bing 端点提供（域名已在 host_permissions 内，大陆网络可达，
   且对无公开联想接口的引擎也能出词）；点击建议仍用当前选中的引擎搜索，
   断网状态下回车行为不变
   ========================================= */
const SUGGEST_ENDPOINT = 'https://api.bing.com/osjson.aspx?query={q}';
const SUGGEST_DEBOUNCE = 150;
const SUGGEST_REMOTE_MAX = 8;    // 单次网络联想词上限
const SUGGEST_PANEL_MAX = 10;    // 面板总条目上限
const SUGGEST_CACHE_MAX = 60;    // 联想词缓存条目数上限

/* 输入防抖后的建议刷新入口：本地结果即时渲染，网络联想异步补入 */
function updateSuggestionsDebounced() {
    const state = Frostart.state.suggest;
    clearTimeout(state.debounceTimer);
    state.debounceTimer = setTimeout(() => {
        updateSuggestions(document.getElementById('search-input').value.trim());
    }, SUGGEST_DEBOUNCE);
}

function updateSuggestions(query) {
    const state = Frostart.state.suggest;
    if (!SettingsManager.get('searchSuggestions')) { hideSuggestPanel(); return; }
    state.pendingQuery = query;
    if (!query) { hideSuggestPanel(); return; }

    const cached = state.cache.get(query);
    if (cached) { renderSuggestPanel(cached); return; }
    fetchSuggestions(query);
}

function fetchSuggestions(query) {
    const state = Frostart.state.suggest;
    if (state.abort) state.abort.abort();
    state.abort = new AbortController();
    const seq = ++state.inputSeq;
    fetch(SUGGEST_ENDPOINT.replace('{q}', encodeURIComponent(query)), { signal: state.abort.signal })
        .then(res => res.ok ? res.json() : Promise.reject(new Error('http ' + res.status)))
        .then(data => {
            // 结果无论是否命中当前输入都进缓存，空闲预热的词条可被直接复用
            const list = Array.isArray(data) && Array.isArray(data[1])
                ? data[1].map(item => typeof item === 'string' ? item : (Array.isArray(item) ? item[0] : ''))
                    .filter(Boolean).slice(0, SUGGEST_REMOTE_MAX)
                : [];
            state.cache.set(query, list);
            if (state.cache.size > SUGGEST_CACHE_MAX) {
                state.cache.delete(state.cache.keys().next().value);
            }
            if (seq !== state.inputSeq || state.pendingQuery !== query) return;
            renderSuggestPanel(list);
        })
        .catch(() => { /* 断网或请求中断时静默降级，回车搜索不受影响 */ });
}

/* 空闲时预热联想端点：提前建立连接，首字母输入即时出词 */
function warmUpSuggestions() {
    if (SettingsManager.get('searchSuggestions')) fetchSuggestions('a');
}

/* 渲染网络联想词：过滤与输入重复的词条并去重 */
function renderSuggestPanel(remoteList) {
    const state = Frostart.state.suggest;
    const query = state.pendingQuery;
    if (!query || !remoteList) { hideSuggestPanel(); return; }

    const texts = [];
    remoteList.forEach(text => {
        if (text !== query && !texts.includes(text) && texts.length < SUGGEST_PANEL_MAX) texts.push(text);
    });
    state.items = texts.map(text => ({ type: 'search', label: text }));
    state.activeIndex = -1;

    const panel = document.getElementById('suggest-panel');
    if (!state.items.length) { hideSuggestPanel(); return; }

    const engineIconFile = getEngineIconFile(SettingsManager.get('searchEngine') || 'google');
    panel.innerHTML = state.items.map((item, index) =>
        `<div class="suggest-item" data-index="${index}"><img class="suggest-item-icon" src="icons/search-engine/${engineIconFile}" alt=""><span class="suggest-item-text">${escapeHtml(item.label)}</span></div>`
    ).join('');

    panel.querySelectorAll('.suggest-item').forEach(el => {
        // mousedown 阻止焦点转移，保证输入框 blur 不会先关掉面板
        el.addEventListener('mousedown', (e) => e.preventDefault());
        el.addEventListener('click', () => executeSuggestItem(state.items[parseInt(el.dataset.index)]));
    });
    showSuggestPanel();
}

function showSuggestPanel() {
    positionSuggestPanel();
    document.getElementById('suggest-panel').classList.add('show');
    // 引擎切换弹窗与建议面板互斥，避免同视口玻璃面叠加
    document.getElementById('engine-popup').classList.remove('show');
}

/* 面板独立于 search-box 采样壁纸，位置按搜索框实时对齐 */
function positionSuggestPanel() {
    const panel = document.getElementById('suggest-panel');
    const box = document.getElementById('search-box');
    const host = panel.offsetParent;
    if (!box || !host) return;
    const boxRect = box.getBoundingClientRect();
    const hostRect = host.getBoundingClientRect();
    panel.style.left = `${boxRect.left - hostRect.left}px`;
    panel.style.width = `${boxRect.width}px`;
    panel.style.top = `${boxRect.bottom - hostRect.top + 8}px`;
}

function hideSuggestPanel() {
    document.getElementById('suggest-panel').classList.remove('show');
    const state = Frostart.state.suggest;
    state.activeIndex = -1;
    if (state.abort) {
        state.abort.abort();
        state.abort = null;
    }
}

function setActiveSuggest(index) {
    const state = Frostart.state.suggest;
    const count = state.items.length;
    if (!count) return;
    state.activeIndex = (index + count) % count;
    document.querySelectorAll('#suggest-panel .suggest-item').forEach((el, i) => {
        el.classList.toggle('active', i === state.activeIndex);
    });
}

function executeSuggestItem(item) {
    hideSuggestPanel();
    if (item) navigateSearch(item.label);
}

/* 搜索框回车：走当前引擎搜索 */
function navigateSearch(query) {
    const engine = SettingsManager.get('searchEngine') || 'google';
    const config = getEngineConfig(engine);
    navigateSearchUrl(config.url + encodeURIComponent(query));
}

function navigateSearchUrl(url) {
    // 边界防御：只放行 http/https，拦截输入形态伪装出的其他协议
    if (!/^https?:\/\//i.test(url)) return;
    if (SettingsManager.get('searchInNewTab')) {
        window.open(url, '_blank', 'noopener');
    } else {
        window.location.href = url;
    }
}

function initWidthUnitToggle() {
    // 初始化按钮状态与滑块范围
    syncWidthUnitUI(SettingsManager.get('iconMaxWidthUnit'));

    document.querySelectorAll('[data-width-unit]').forEach(btn => {
        btn.addEventListener('click', () => {
            const unit = btn.dataset.widthUnit;
            SettingsManager.set('iconMaxWidthUnit', unit);

            syncWidthUnitUI(unit);
            handleIconMaxWidthChange(
                parseInt(document.getElementById('icon-max-width-slider').value),
                document.getElementById('icon-max-width-value')
            );
        });
    });
}

/* 同步宽度单位切换按钮的 active 状态与滑块 min/max/value（初始化/导入/重置后通用） */
function syncWidthUnitUI(unit) {
    unit = unit || 'px';
    document.querySelectorAll('[data-width-unit]').forEach(btn => {
        btn.classList.toggle('active', btn.dataset.widthUnit === unit);
    });
    updateWidthSliderRange(unit);
}

function updateWidthSliderRange(unit) {
    const slider = document.getElementById('icon-max-width-slider');
    if (!slider) return;
    const currentValue = SettingsManager.get('iconMaxWidth') || 960;
    if (unit === '%') {
        slider.min = 30;
        slider.max = 100;
        slider.value = Math.min(Math.max(currentValue, 30), 100);
    } else {
        slider.min = 200;
        slider.max = 1920;
        slider.value = Math.min(Math.max(currentValue, 200), 1920);
    }
}

/* =========================================
   存储空间用量指示器
   ========================================= */
const STORAGE_QUOTA = {
    chrome: 10 * 1024 * 1024,   // chrome.storage.local ≈ 10 MB
    // localStorage 配额按 UTF-16 字符计为 5 MB（5,242,880 字符），
    // 本工具换算为字节显示，故对应 10 MB 字节。
    local: 10 * 1024 * 1024
};

function formatBytes(bytes) {
    if (bytes < 1024) return bytes + ' B';
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
    return (bytes / (1024 * 1024)).toFixed(2) + ' MB';
}

/* 估算 localStorage 已用字节：键值字符串按 UTF-16（每字符 2 字节）计算 */
function getLocalStorageBytes() {
    let total = 0;
    for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        const val = localStorage.getItem(key) || '';
        total += (key.length + val.length) * 2;
    }
    return total;
}

function renderStorageBar(fillEl, valueEl, used, quota, animate) {
    const pct = Math.min(100, (used / quota) * 100);
    if (fillEl) {
        if (animate) {
            // 先关闭过渡并归零，强制重排落实 0%，下一帧再恢复过渡设目标值，
            // 这样每次都能可靠触发进度条从 0 弹起。
            fillEl.style.transition = 'none';
            fillEl.style.width = '0%';
            void fillEl.offsetWidth;
            requestAnimationFrame(() => {
                fillEl.style.transition = '';
                fillEl.style.width = pct + '%';
            });
        } else {
            fillEl.style.width = pct + '%';
        }
    }
    if (valueEl) {
        if (animate) {
            animateNumber(valueEl, 0, used, quota, pct);
        } else {
            valueEl.textContent = formatBytes(used) + ' / ' + formatBytes(quota) +
                ' · ' + pct.toFixed(pct < 0.1 ? 2 : 1) + '%';
        }
    }
}

/* 数字 count-up 动画：用 cubic-out 缓动，约 0.6s 完成 */
function animateNumber(el, from, to, quota, pct) {
    const duration = 600;
    const start = performance.now();
    el.classList.add('updating');
    function tick(now) {
        const t = Math.min(1, (now - start) / duration);
        // easeOutCubic
        const eased = 1 - Math.pow(1 - t, 3);
        const cur = from + (to - from) * eased;
        el.textContent = formatBytes(cur) + ' / ' + formatBytes(quota) +
            ' · ' + (cur / quota * 100).toFixed(pct < 0.1 ? 2 : 1) + '%';
        if (t < 1) {
            requestAnimationFrame(tick);
        } else {
            el.classList.remove('updating');
        }
    }
    requestAnimationFrame(tick);
}

function refreshStorageIndicator(animate) {
    // chrome.storage.local：异步查询实际字节数
    if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local &&
        typeof chrome.storage.local.getBytesInUse === 'function') {
        try {
            chrome.storage.local.getBytesInUse((used) => {
                if (chrome.runtime.lastError) return;
                renderStorageBar(
                    document.getElementById('storage-cs-fill'),
                    document.getElementById('storage-cs-value'),
                    used || 0, STORAGE_QUOTA.chrome, animate
                );
            });
        } catch (e) { /* getBytesInUse 不可用，保持占位文本 */ }
    }
    // localStorage：同步估算
    renderStorageBar(
        document.getElementById('storage-ls-fill'),
        document.getElementById('storage-ls-value'),
        getLocalStorageBytes(), STORAGE_QUOTA.local, animate
    );
}

function initStorageIndicator() {
    // 首次渲染：带动画（进度条从 0 弹起）
    refreshStorageIndicator(true);

    // 数据变化时自动刷新（静默，不带高光）
    if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.onChanged) {
        chrome.storage.onChanged.addListener(() => refreshStorageIndicator(false));
    }

    // 手动刷新按钮：图标旋转 + 高光扫过
    const refreshBtn = document.getElementById('storage-refresh-btn');
    if (refreshBtn) {
        refreshBtn.addEventListener('click', () => {
            if (refreshBtn.classList.contains('spinning')) return; // 防抖
            refreshBtn.classList.add('spinning');
            refreshStorageIndicator(true);
            setTimeout(() => refreshBtn.classList.remove('spinning'), 700);
        });
    }
}

/* =========================================
   数据管理
   ========================================= */
function initDataManagement() {
    // 填充"关于此项目"的版本号
    const versionEl = document.getElementById('about-version');
    if (versionEl) {
        const ver = (SettingsManager.VERSION || '1.0.0');
        versionEl.textContent = 'v' + ver;
    }

    document.getElementById('export-btn').addEventListener('click', () => {
        SettingsManager.export();
        showToast(I18N.t('toast.exported'));
    });

    const importFile = document.getElementById('import-file');
    document.getElementById('import-btn').addEventListener('click', () => {
        importFile.click();
    });

    importFile.addEventListener('change', async (e) => {
        const file = e.target.files[0];
        if (file) {
            try {
                await SettingsManager.import(file);
                applyTheme(SettingsManager.get('theme'));
                applyDarkBaseColor(SettingsManager.get('darkBaseColor'));
                syncDarkBasePickerUI();
                updateWallpaperUI(SettingsManager.getAll());
                syncThemeUI();
                renderShortcuts();
                applyLanguageChange();
                showToast(I18N.t('toast.imported'));
            } catch (err) {
                showToast(err.message, 'error');
            }
        }
        importFile.value = '';
    });

    // 重置：用自定义弹窗确认，替代原生 confirm()
    const resetBtn = document.getElementById('reset-btn');
    const resetOverlay = document.getElementById('reset-confirm-overlay');
    const resetConfirmOk = document.getElementById('reset-confirm-ok');
    const resetConfirmCancel = document.getElementById('reset-confirm-cancel');

    if (resetBtn && resetOverlay) {
        resetBtn.addEventListener('click', () => {
            resetOverlay.classList.add('open');
        });
        resetConfirmCancel.addEventListener('click', () => {
            resetOverlay.classList.remove('open');
        });
        // 点遮罩关闭
        resetOverlay.addEventListener('click', (e) => {
            if (e.target === resetOverlay) resetOverlay.classList.remove('open');
        });
        resetConfirmOk.addEventListener('click', async () => {
            await SettingsManager.reset();
            location.reload();
        });
    }

    // 修复：扩展环境（chrome-extension://）下用 <a> 直接打开 .md 时，Chrome 以
    // text/plain 加载且响应头不带 charset，会用系统默认编码（中文 Windows 上为
    // GBK）解析 UTF-8 文件，导致中文乱码。GitHub / 在线网页因服务器返回
    // charset=utf-8 不受影响。这里改为 fetch（Response.text() 始终按 UTF-8 解码）
    // 后在新标签页以正确 charset 显示，对正常环境也无副作用。
    document.querySelectorAll('a.about-link-btn[href$=".md"]').forEach(a => {
        a.addEventListener('click', async (e) => {
            e.preventDefault();
            const href = a.getAttribute('href');
            try {
                const res = await fetch(href);
                if (!res.ok) throw new Error('HTTP ' + res.status);
                const text = await res.text();
                const win = window.open('', '_blank');
                if (!win) return; // 弹窗被拦截，保持已阻止的默认行为
                const esc = escapeHtml;
                win.document.open();
                win.document.write(
                    '<!DOCTYPE html><html><head><meta charset="utf-8">' +
                    '<meta name="viewport" content="width=device-width,initial-scale=1">' +
                    '<title>' + esc(href) + '</title>' +
                    '<style>' +
                    'body{margin:0;background:#1a1a1a;color:#e6e6e6;' +
                    'font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;line-height:1.6}' +
                    'pre{padding:24px;white-space:pre-wrap;word-break:break-word}' +
                    '@media(prefers-color-scheme:light){body{background:#fafafa;color:#222}}' +
                    '</style></head><body><pre>' + esc(text) + '</pre></body></html>'
                );
                win.document.close();
            } catch (err) {
                // fetch 失败（如本地 file:// 打开被浏览器拦截），回退到原生打开
                window.open(href, '_blank');
            }
        });
    });
}
/* =========================================
   更新检查
   数据源：GitHub Releases API（/releases/latest），同时拿版本号和下载地址。
   只有正式发布的 Release 才会被识别，main 分支上的开发中版本不会被推给用户。
   一旦改仓库名，下面两个 URL 必须同步修改。
   ========================================= */
const UPDATE_REPO = 'Gledery/Frostart';
const UPDATE_API = `https://api.github.com/repos/${UPDATE_REPO}/releases/latest`;
const UPDATE_RELEASES_PAGE = `https://github.com/${UPDATE_REPO}/releases/latest`;
const UPDATE_CHECK_INTERVAL = 6 * 60 * 60 * 1000; // 6 小时节流

function initUpdateCheck() {
    const checkBtn = document.getElementById('check-update-btn');
    if (checkBtn) {
        checkBtn.addEventListener('click', () => {
            // 有更新时点击跳转下载对应版本安装包，否则执行检查
            if (checkBtn.classList.contains('has-update')) {
                let downloadUrl = UPDATE_RELEASES_PAGE;
                try {
                    downloadUrl = localStorage.getItem('frostart_update_download_url') || UPDATE_RELEASES_PAGE;
                } catch (e) {}
                window.open(downloadUrl, '_blank', 'noopener');
            } else {
                checkForUpdates(true);
            }
        });
    }
    // 打开新标签页时静默检查（受 6 小时节流控制），挪入空闲时段
    whenIdle(() => checkForUpdates(false));
}

/* 从 Release 响应解析版本号和下载地址。
   下载优先级：手动上传的 asset > tag 源码包(zipball) > Release 网页 */
function parseRelease(data) {
    if (!data || !data.tag_name) return null;
    // tag_name 形如 "v1.1.1"，去掉 v 前缀得到纯版本号
    const version = data.tag_name.replace(/^v/i, '');
    let downloadUrl = data.html_url || UPDATE_RELEASES_PAGE;
    if (data.assets && data.assets.length > 0 && data.assets[0].browser_download_url) {
        downloadUrl = data.assets[0].browser_download_url;
    } else if (data.zipball_url) {
        downloadUrl = data.zipball_url;
    }
    return { version, downloadUrl };
}

async function checkForUpdates(manual) {
    const currentVersion = SettingsManager.VERSION;

    // 节流：非手动检查时，6 小时内不重复请求
    let lastCheck = 0;
    try { lastCheck = parseInt(localStorage.getItem('frostart_update_check') || '0', 10); }
    catch (e) {}

    if (!manual && Date.now() - lastCheck < UPDATE_CHECK_INTERVAL) {
        updateButtonState(currentVersion);
        return;
    }

    // 手动检查时给按钮反馈
    const btn = document.getElementById('check-update-btn');
    const btnLabel = document.getElementById('check-update-label');
    if (manual && btn) {
        btn.disabled = true;
        if (btnLabel) btnLabel.textContent = I18N.t('state.checking');
    }

    try {
        let latestVersion = null;
        let downloadUrl = null;

        // 主源：GitHub Releases API
        const res = await fetch(UPDATE_API);
        if (res.ok) {
            const data = await res.json();
            const info = parseRelease(data);
            if (info) {
                latestVersion = info.version;
                downloadUrl = info.downloadUrl;
            }
        }
        // 失败 = 还没有正式 Release / 网络问题，静默处理，不提示更新

        // 缓存结果
        try {
            localStorage.setItem('frostart_update_check', String(Date.now()));
            if (latestVersion) {
                localStorage.setItem('frostart_update_latest', latestVersion);
                if (downloadUrl) {
                    localStorage.setItem('frostart_update_download_url', downloadUrl);
                } else {
                    localStorage.removeItem('frostart_update_download_url');
                }
            } else {
                localStorage.removeItem('frostart_update_latest');
                localStorage.removeItem('frostart_update_download_url');
            }
        } catch (e) {}

        if (manual) {
            if (latestVersion && compareVersions(latestVersion, currentVersion) > 0) {
                showToast(I18N.t('toast.newVersion', { v: latestVersion }));
            } else {
                showToast(I18N.t('toast.upToDate'));
            }
        }

        updateButtonState(currentVersion, latestVersion);
    } catch (e) {
        if (manual) showToast(I18N.t('toast.updateFailed'), 'error');
        updateButtonState(currentVersion);
    } finally {
        if (manual && btn) {
            btn.disabled = false;
        }
    }
}

/* 有新版时把按钮变成高亮态，无新版时恢复默认 */
function updateButtonState(currentVersion, latestVersion) {
    const btn = document.getElementById('check-update-btn');
    const label = document.getElementById('check-update-label');
    const settingsBtn = document.getElementById('settings-btn');
    if (!btn || !label) return;

    if (latestVersion === undefined) {
        try { latestVersion = localStorage.getItem('frostart_update_latest'); }
        catch (e) { latestVersion = null; }
    }

    if (latestVersion && compareVersions(latestVersion, currentVersion) > 0) {
        label.textContent = I18N.t('toast.updateAvailable', { v: latestVersion });
        btn.classList.add('has-update');
        if (settingsBtn) settingsBtn.classList.add('has-update');
    } else {
        label.textContent = I18N.t('data.checkUpdate');
        btn.classList.remove('has-update');
        if (settingsBtn) settingsBtn.classList.remove('has-update');
    }
}

/* 显式导出：被其他模块跨文件消费的顶层声明 */
window.Frostart = Frostart;
window.applyLayoutVars = applyLayoutVars;
window.applySettings = applySettings;
window.UPDATE_API = UPDATE_API;
window.UPDATE_RELEASES_PAGE = UPDATE_RELEASES_PAGE;

