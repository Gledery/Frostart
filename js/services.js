/* =========================================
   services.js  —  公共服务层
   职责：被多个模块调用的核心服务函数 /
         showToast / 抽屉开关与初始化 / 壁纸渲染 / 主题切换与主题按钮 /
         主题色选择器 / 文本颜色应用 / 必应每日壁纸 / 字体加载 /
         时钟更新与时间格式 / 光斑缓存 / 搜索引擎配置与快捷切换弹窗
   加载顺序：utils → settings → services → core → ...
   依赖：SettingsManager, color-utils
   ========================================= */

/* =========================================
   Toast 通知
   ========================================= */
function showToast(message, type = 'success') {
    const container = document.getElementById('toast-container');
    if (!container) return;

    const toast = document.createElement('div');
    toast.className = `toast toast-${type}`;
    toast.textContent = message;
    container.appendChild(toast);

    requestAnimationFrame(() => {
        requestAnimationFrame(() => toast.classList.add('show'));
    });

    setTimeout(() => {
        toast.classList.remove('show');
        setTimeout(() => toast.remove(), 300);
    }, 2500);
}

/* =========================================
   悬浮抽屉（设置面板）
   ========================================= */
function openDrawer() {
    document.getElementById('settings-drawer').classList.add('open');
    document.getElementById('drawer-overlay').classList.add('open');
}

function closeDrawer() {
    document.getElementById('settings-drawer').classList.remove('open');
    document.getElementById('drawer-overlay').classList.remove('open');
}

function initSettingsDrawer() {
    const settingsBtn = document.getElementById('settings-btn');
    const drawer = document.getElementById('settings-drawer');
    const overlay = document.getElementById('drawer-overlay');
    const closeBtn = document.getElementById('close-settings');

    settingsBtn.addEventListener('click', openDrawer);
    closeBtn.addEventListener('click', closeDrawer);
    overlay.addEventListener('click', closeDrawer);

    // ESC 关闭
    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') {
            if (drawer.classList.contains('open')) closeDrawer();
            const modal = document.getElementById('modal-overlay');
            if (modal.classList.contains('open')) closeModal();
            const resetOverlay = document.getElementById('reset-confirm-overlay');
            if (resetOverlay && resetOverlay.classList.contains('open')) {
                resetOverlay.classList.remove('open');
            }
            const clearOverlay = document.getElementById('wallpaper-clear-overlay');
            if (clearOverlay && clearOverlay.classList.contains('open')) {
                clearOverlay.classList.remove('open');
            }
        }
    });
}

/* =========================================
   壁纸渲染
   ========================================= */
/* 渐变预设表：每个色相含浅色 / 深色两个变体，每个变体携带完整的调色盘值
   （渐变三件套 + 两枚光斑色）。b1/b2 为烘焙值，选中预设即整套写入。
   applyTheme 主题跟随与 panels.js 的点击/预览都按解析主题取对应变体 */
const WALLPAPER_PRESETS = {
    mistBlue:    { light: { c1: '#e8eef7', c2: '#dde6f5', angle: 135, b1: '#5a93e2', b2: '#5f96f2' }, dark: { c1: '#1e2433', c2: '#141b2b', angle: 135, b1: '#3861c7', b2: '#2b5ed4' } },
    celadon:     { light: { c1: '#e7efe9', c2: '#d6e6dc', angle: 135, b1: '#5a93e2', b2: '#79d79d' }, dark: { c1: '#1b2620', c2: '#131d19', angle: 135, b1: '#44bb7a', b2: '#3fc08c' } },
    warmSand:    { light: { c1: '#f3ece6', c2: '#e8dcd2', angle: 135, b1: '#5a93e2', b2: '#dea372' }, dark: { c1: '#2a2320', c2: '#1e1815', angle: 135, b1: '#b96946', b2: '#bc6b43' } },
    lotusPink:   { light: { c1: '#f1e8ee', c2: '#e4d4df', angle: 135, b1: '#5a93e2', b2: '#d67ab9' }, dark: { c1: '#271f25', c2: '#1c161b', angle: 135, b1: '#b9469c', b2: '#b946a6' } },
    riceApricot: { light: { c1: '#efece6', c2: '#e0d8c8', angle: 135, b1: '#d5b77b', b2: '#dbb976' }, dark: { c1: '#26231d', c2: '#1a1813', angle: 135, b1: '#b99346', b2: '#ba9845' } },
    lavender:    { light: { c1: '#edeaf2', c2: '#d8d2e6', angle: 135, b1: '#5a93e2', b2: '#9476db' }, dark: { c1: '#221f2c', c2: '#171420', angle: 135, b1: '#5f43bc', b2: '#5e3cc3' } },
};

/* 值匹配反查：当前渐变三字段恰好等于某预设的某变体时返回 { id, variant }，否则 null。
   预设选中态高亮与主题跟随都由它派生，不存独立模式标签 */
function matchGradientPreset(settings) {
    const norm = (v) => String(v == null ? '' : v).trim().toLowerCase();
    const angle = parseInt(settings.gradientAngle, 10) || 135;
    for (const id of Object.keys(WALLPAPER_PRESETS)) {
        for (const variant of ['light', 'dark']) {
            const p = WALLPAPER_PRESETS[id][variant];
            if (norm(p.c1) === norm(settings.gradientColor1)
                && norm(p.c2) === norm(settings.gradientColor2)
                && p.angle === angle) {
                return { id, variant };
            }
        }
    }
    return null;
}

// blob alpha 值缓存（Frostart.state.blobAlphaCache）：仅在主题切换时变化，避免 applyWallpaper 每次都触发 getComputedStyle 强制回流
function getBlobAlphas() {
    if (Frostart.state.blobAlphaCache) return Frostart.state.blobAlphaCache;
    const cs = getComputedStyle(document.documentElement);
    Frostart.state.blobAlphaCache = {
        strong: parseFloat(cs.getPropertyValue('--blob-alpha-strong')) || 0.5,
        soft: parseFloat(cs.getPropertyValue('--blob-alpha-soft')) || 0.38,
    };
    return Frostart.state.blobAlphaCache;
}

function applyWallpaper(settings) {
    document.body.dataset.wallpaper = settings.wallpaperMode;

    // 图片层：image / bing / url 各一层，只要对应图源存在就写入各自图层（与当前模式无关）。
    // 图层常驻渲染，浏览器会预加载背景图；切换模式时由 CSS opacity 规则交叉淡化，
    // 避免同一图层换 background-image 导致的硬切与跳变。图源被清除时才清空对应图层
    const imageLayer = document.querySelector('.wallpaper-image[data-wp="image"]');
    const bingLayer = document.querySelector('.wallpaper-image[data-wp="bing"]');
    const urlLayer = document.querySelector('.wallpaper-image[data-wp="url"]');
    if (imageLayer) {
        imageLayer.style.backgroundImage = settings.wallpaperImage ? `url("${settings.wallpaperImage}")` : '';
    }
    if (bingLayer) {
        bingLayer.style.backgroundImage = settings.bingWallpaperData
            ? `url("${settings.bingWallpaperData}")`
            : (settings.bingWallpaperUrl ? `url("${settings.bingWallpaperUrl}")` : '');
    }
    if (urlLayer) {
        urlLayer.style.backgroundImage = settings.urlWallpaperData
            ? `url("${settings.urlWallpaperData}")`
            : (settings.wallpaperUrl ? `url("${settings.wallpaperUrl}")` : '');
    }

    // 纯色壁纸（写入类型化变量 --wp-solid，便于平滑过渡）
    document.documentElement.style.setProperty('--wp-solid', settings.wallpaperColor);

    // 自定义渐变（写入类型化颜色/角度分量，由 CSS 组装为 linear-gradient，使颜色/角度变化可平滑过渡）
    const c1 = settings.gradientColor1 || '#e8eef7';
    const c2 = settings.gradientColor2 || '#dde6f5';
    const angle = settings.gradientAngle || 135;
    const root = document.documentElement;
    root.style.setProperty('--wp-c1', c1);
    root.style.setProperty('--wp-c2', c2);
    root.style.setProperty('--wp-angle', `${angle}deg`);

    // 光斑颜色：直接取调色盘值（预设写入或手动自定义），输出完整的 rgba 字符串
    // （而非 RGB 三元组），避免 rgba() 内嵌套含逗号的 CSS 变量导致解析不一致。
    const blob1Rgb = hexToRgbTriplet(settings.blobColor1 || '#5a93e2');
    const blob2Rgb = hexToRgbTriplet(settings.blobColor2 || '#5f96f2');
    // 缓存 blob alpha 值，避免每次 applyWallpaper 都 getComputedStyle 触发强制回流。
    // alpha 值仅在主题切换时变化，由 applyTheme() 清除缓存。
    const alphas = getBlobAlphas();
    const alphaStrong = alphas.strong;
    const alphaSoft = alphas.soft;
    const blobC1Strong = `rgba(${blob1Rgb}, ${alphaStrong})`;
    const blobC1Soft = `rgba(${blob1Rgb}, ${alphaSoft})`;
    const blobC2Strong = `rgba(${blob2Rgb}, ${alphaStrong})`;
    const blobC2Soft = `rgba(${blob2Rgb}, ${alphaSoft})`;
    root.style.setProperty('--blob-c1-strong', blobC1Strong);
    root.style.setProperty('--blob-c1-soft', blobC1Soft);
    root.style.setProperty('--blob-c2-strong', blobC2Strong);
    root.style.setProperty('--blob-c2-soft', blobC2Soft);

    // 图片壁纸遮罩透明度
    const maskOpacity = settings.wallpaperMask / 100;
    document.documentElement.style.setProperty('--wallpaper-mask-opacity', maskOpacity);

    // 图片壁纸模糊度
    const imageBlur = settings.wallpaperBlur || 0;
    document.documentElement.style.setProperty('--wallpaper-image-blur', `${imageBlur}px`);

    // 写入首屏壁纸缓存，供 newtab.html 内联脚本在主 JS 加载前同步应用，消除首屏闪烁。
    // image 字段取当前模式实际生效的图源（dataURL 优先，URL 兜底），断网时首绘仍有图
    writeWallpaperCache({
        mode: settings.wallpaperMode,
        wpSolid: settings.wallpaperColor || '',
        wpC1: c1,
        wpC2: c2,
        wpAngle: `${angle}deg`,
        blobC1Strong, blobC1Soft, blobC2Strong, blobC2Soft,
        maskOpacity,
        imageBlur,
        image: (settings.wallpaperMode === 'image' && settings.wallpaperImage)
            ? settings.wallpaperImage
            : (settings.wallpaperMode === 'bing')
                ? (settings.bingWallpaperData || settings.bingWallpaperUrl || '')
                : (settings.wallpaperMode === 'url')
                    ? (settings.urlWallpaperData || settings.wallpaperUrl || '')
                    : ''
    });
}

/* 首屏壁纸缓存：把 applyWallpaper 已计算的全部 CSS 变量序列化到 localStorage，
   供 newtab.html 顶部内联脚本在主 JS 加载前同步读取并应用，避免首屏从默认壁纸闪到自定义壁纸。
   图片数据可能很大，若触发配额错误则去掉 image 字段重试。 */
function writeWallpaperCache(cache) {
    const KEY = 'frostartWpCache';
    const dump = (obj) => localStorage.setItem(KEY, JSON.stringify(obj));
    try {
        dump(cache);
    } catch (e) {
        try {
            dump({ ...cache, image: '' });
        } catch (e2) { /* 放弃缓存，首屏回退到默认值 */ }
    }
}

/* =========================================
   主题
   ========================================= */
/* 解析当前实际生效的主题：applyTheme 已把 light/dark 写入 documentElement 的 data-theme，
   壁纸跟随、预设选中态等直接读它，无需重新探测系统偏好。 */
function getResolvedTheme() {
    return document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light';
}

function applyTheme(theme) {
    const root = document.documentElement;
    const resolved = theme === 'auto'
        ? (window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light')
        : theme;
    // 主题是否真的发生了切换：载入阶段的首次应用不算切换
    const themeChanged = Frostart.state.themeAppliedOnce && root.getAttribute('data-theme') !== resolved;
    Frostart.state.themeAppliedOnce = true;
    root.setAttribute('data-theme', resolved);
    // 主题切换窗口：值实际变化时屏蔽元素颜色过渡（transform/opacity 保留），
    // 平滑完全交给 :root 变量插值；连点时重新挂起即可，插值自动重定向
    if (themeChanged) holdColorTransitionWindow();
    // 深色基准色设置项仅在深色下可见
    updateDarkBaseVisibility();
    // 主题切换后 blob alpha 值变化，清除缓存以重新读取
    Frostart.state.blobAlphaCache = null;
    // 主题切换后图标背景基色 RGB 变化，需重新应用
    applyIconBgOpacity(SettingsManager.get('iconBgOpacity'));
    // 文本默认色随主题变化，需重新解析（单独覆盖的优先级在函数内保留）
    applyTextColors(SettingsManager.getAll());

    // 壁纸跟随主题：仅在主题真正切换时触发（载入时的首次应用不算，保留用户保存的颜色，
    // 包括刻意选的跨主题变体）。三字段匹配某预设变体时重写为新主题的对应变体，不匹配则保留自定义。
    // 光斑按字段独立跟随：当前光斑值仍等于所匹配变体的烘焙值（未被手动改过）才跟随重写，改过则保留。
    const s = SettingsManager.getAll();
    if (themeChanged && s.wallpaperMode === 'gradient') {
        const matched = matchGradientPreset(s);
        if (matched) {
            const oldVariant = WALLPAPER_PRESETS[matched.id][matched.variant];
            const variant = WALLPAPER_PRESETS[matched.id][getResolvedTheme()];
            SettingsManager.set('gradientColor1', variant.c1);
            SettingsManager.set('gradientColor2', variant.c2);
            SettingsManager.set('gradientAngle', variant.angle);
            const norm = (v) => String(v || '').trim().toLowerCase();
            if (norm(s.blobColor1) === norm(oldVariant.b1)) SettingsManager.set('blobColor1', variant.b1);
            if (norm(s.blobColor2) === norm(oldVariant.b2)) SettingsManager.set('blobColor2', variant.b2);
            applyWallpaper(SettingsManager.getAll());
        }
    }
    // 联动主题色：blob2 值可能已随主题重写变化，重算 accent
    relinkAccentFromBlob();
    // 同步取色器/角度滑块与预设选中态（定义在 panels.js，运行时已加载）
    syncGradientPresetUI(SettingsManager.getAll());
    syncGradientPresetActive();
    syncAccentPickerUI();
}

/* 绑定主题下拉事件（只应在初始化时调一次，避免重复绑定） */
function bindThemeButtons() {
    const select = document.getElementById('theme-select');
    if (!select) return;
    select.addEventListener('selectchange', (e) => {
        SettingsManager.set('theme', e.detail.value);
        applyTheme(e.detail.value);
    });
}

/* 同步主题下拉选中态（可重复调，用于初始化 / 导入 / 重置后） */
function syncThemeUI() {
    const select = document.getElementById('theme-select');
    if (select) FrostartSelect.setValue(select, SettingsManager.get('theme') || 'auto', true);
}

/* 主题/主题色切换窗口：挂 theme-switching 类期间元素颜色类过渡被 CSS 规则
   临时禁用（transform/opacity 保留），颜色呈现完全交给 :root 变量插值；
   窗口时长读 --theme-switch-window 令牌，略长于根层插值 0.8s，结束时插值
   已收尾，恢复元素过渡不会跳变。连点时重复调用即可，计时器自动续期 */
function holdColorTransitionWindow() {
    const root = document.documentElement;
    root.classList.add('theme-switching');
    clearTimeout(Frostart.state.themeSwitchWindowTimer);
    const seconds = parseFloat(getComputedStyle(root).getPropertyValue('--theme-switch-window')) || 0.9;
    Frostart.state.themeSwitchWindowTimer = setTimeout(() => {
        root.classList.remove('theme-switching');
    }, seconds * 1000);
}

/* 自定义主题色：非空时覆盖 --accent-color，空值则移除覆盖回归主题默认 */
function applyAccentColor(color) {
    const root = document.documentElement;
    const valid = color && typeof color === 'string';
    const prev = root.style.getPropertyValue('--accent-color').trim().toLowerCase();
    if (valid) {
        root.style.setProperty('--accent-color', color);
    } else {
        root.style.removeProperty('--accent-color');
    }
    // 主题色实际变化（非首次应用）时挂窗口：accent 消费者的元素颜色过渡
    // 暂由根层插值接管，避免点色板时选中态、开关等追帧拖尾
    const next = valid ? String(color).trim().toLowerCase() : '';
    if (next !== prev && Frostart.state.accentAppliedOnce) holdColorTransitionWindow();
    Frostart.state.accentAppliedOnce = true;
}

/* 同步主题色选择器选中态：哪个控件对应当前 accentColor。
   color 缺省时读取设置，可在初始化 / 外部联动 / 导入后重复调用 */
function syncAccentPickerUI(color) {
    const picker = document.getElementById('accent-picker');
    if (!picker) return;
    const swatches = picker.querySelectorAll('.accent-swatch');
    const customInput = document.getElementById('accent-color-input');
    const customLabel = picker.querySelector('.accent-custom');
    const resetBtn = document.getElementById('accent-reset-btn');

    const current = (color != null ? color : SettingsManager.get('accentColor') || '').toLowerCase();
    swatches.forEach(sw => {
        sw.classList.toggle('active', sw.dataset.color.toLowerCase() === current);
    });
    // 自定义激活：当前色不在预设里，且非空
    const isPreset = Array.from(swatches).some(sw => sw.dataset.color.toLowerCase() === current);
    customLabel.classList.toggle('active', !!current && !isPreset);
    resetBtn.classList.toggle('active', !current);
    if (current) customInput.value = current;
}

/* 主题色选择器：预设色板 + 自定义拾色器 + 恢复默认 */
function initAccentPicker() {
    const picker = document.getElementById('accent-picker');
    if (!picker) return;
    const swatches = picker.querySelectorAll('.accent-swatch');
    const customInput = document.getElementById('accent-color-input');
    const resetBtn = document.getElementById('accent-reset-btn');

    // 色块背景由 data-color 生成，色值单一来源
    swatches.forEach(sw => { sw.style.background = sw.dataset.color; });

    // 设置并保存
    function setAccent(color) {
        // 手动取色即接管主题色：联动开启时自动关闭并提醒
        if (SettingsManager.get('linkAccentToBlob')) {
            SettingsManager.set('linkAccentToBlob', false);
            const toggle = document.getElementById('accent-link-toggle');
            if (toggle) toggle.checked = false;
            showToast(I18N.t('toast.accentUnlinked'));
        }
        SettingsManager.set('accentColor', color);
        applyAccentColor(color);
        syncAccentPickerUI(color);
    }

    swatches.forEach(sw => {
        sw.addEventListener('click', () => {
            setAccent(sw.dataset.color);
        });
    });

    // 拖动拾色器期间挂全局即时模式（wp-instant 覆盖 :root 与壁纸层），颜色跟手；
    // 面板关闭（change）恢复过渡，最终值已就位不会产生二次动画
    customInput.addEventListener('input', (e) => {
        document.documentElement.classList.add('wp-instant');
        setAccent(e.target.value);
    });
    customInput.addEventListener('change', () => {
        document.documentElement.classList.remove('wp-instant');
    });

    resetBtn.addEventListener('click', () => {
        setAccent(SettingsManager.defaultSettings.accentColor);
    });

    // 初始化选中态
    syncAccentPickerUI();
}

/* 深色基准色：非空时覆盖 --surface-dark-base，空值则移除覆盖回归令牌默认 */
function applyDarkBaseColor(color) {
    const root = document.documentElement;
    const valid = color && typeof color === 'string';
    const prev = root.style.getPropertyValue('--surface-dark-base').trim().toLowerCase();
    if (valid) {
        root.style.setProperty('--surface-dark-base', color);
    } else {
        root.style.removeProperty('--surface-dark-base');
    }
    // 基准色本身不插值（直跳后派生变量的插值目标立即稳定），值变化时挂窗口，
    // 让 --bg-primary 等派生变量的呈现完全交给根层插值
    const next = valid ? String(color).trim().toLowerCase() : '';
    if (next !== prev && Frostart.state.darkBaseAppliedOnce) holdColorTransitionWindow();
    Frostart.state.darkBaseAppliedOnce = true;
}

/* 设置项仅在深色模式显示 */
function updateDarkBaseVisibility() {
    const item = document.getElementById('dark-base-item');
    if (item) item.style.display = getResolvedTheme() === 'dark' ? '' : 'none';
}

/* 同步基准色选择器选中态：color 缺省时读取设置，可在初始化 / 导入后重复调用 */
function syncDarkBasePickerUI(color) {
    const picker = document.getElementById('dark-base-picker');
    if (!picker) return;
    const swatches = picker.querySelectorAll('.accent-swatch');
    const customInput = document.getElementById('dark-base-color-input');
    const customLabel = picker.querySelector('.accent-custom');
    const resetBtn = document.getElementById('dark-base-reset-btn');

    const current = (color != null ? color : SettingsManager.get('darkBaseColor') || '').toLowerCase();
    swatches.forEach(sw => {
        sw.classList.toggle('active', sw.dataset.color.toLowerCase() === current);
    });
    const isPreset = Array.from(swatches).some(sw => sw.dataset.color.toLowerCase() === current);
    customLabel.classList.toggle('active', !!current && !isPreset);
    resetBtn.classList.toggle('active', !current);
    if (current) customInput.value = current;
}

/* 基准色选择器：预设灰度 + 自定义拾色器 + 恢复默认 */
function initDarkBasePicker() {
    const picker = document.getElementById('dark-base-picker');
    if (!picker) return;
    const swatches = picker.querySelectorAll('.accent-swatch');
    const customInput = document.getElementById('dark-base-color-input');
    const resetBtn = document.getElementById('dark-base-reset-btn');

    // 色块背景由 data-color 生成，色值单一来源
    swatches.forEach(sw => { sw.style.background = sw.dataset.color; });

    function setDarkBase(color) {
        SettingsManager.set('darkBaseColor', color);
        applyDarkBaseColor(color);
        syncDarkBasePickerUI(color);
    }

    swatches.forEach(sw => {
        sw.addEventListener('click', () => {
            setDarkBase(sw.dataset.color);
        });
    });

    customInput.addEventListener('input', (e) => {
        document.documentElement.classList.add('wp-instant');
        setDarkBase(e.target.value);
    });
    customInput.addEventListener('change', () => {
        document.documentElement.classList.remove('wp-instant');
    });

    resetBtn.addEventListener('click', () => {
        setDarkBase(SettingsManager.defaultSettings.darkBaseColor);
    });

    syncDarkBasePickerUI();
}

window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
    if (SettingsManager.get('theme') === 'auto') {
        applyTheme('auto');
    }
});

/* =========================================
   自定义文本颜色（细化控制）
   ========================================= */
function applyTextColors(settings) {
    const root = document.documentElement;
    const theme = root.getAttribute('data-theme') === 'dark' ? 'dark' : 'light';

    // 各主题下"未自定义"时的默认色
    // 时钟/日期/快捷名称默认白色（浮于壁纸/毛玻璃上更清晰）；
    // 搜索文字/占位符/设置图标保持各自主题的深浅色（搜索框内是浅色玻璃背景）。
    const WHITE = '#ffffff';
    const defaults = theme === 'dark'
        ? { clock: WHITE, date: 'rgba(255,255,255,0.78)', shortcutName: 'rgba(255,255,255,0.78)', searchText: '#f0f0f8', searchPlaceholder: '#888898', settingsIcon: '#f0f0f8' }
        : { clock: WHITE, date: 'rgba(255,255,255,0.82)', shortcutName: 'rgba(255,255,255,0.82)', searchText: '#1a1a2a', searchPlaceholder: '#6a6a7a', settingsIcon: '#1a1a2a' };

    // 解析顺序：单独覆盖 > 主题默认色
    const resolve = (specific, def) => specific || def;

    const map = [
        { key: 'clockColor', cssVar: '--clock-color', value: resolve(settings.clockColor, defaults.clock) },
        { key: 'dateColor', cssVar: '--date-color', value: resolve(settings.dateColor, defaults.date) },
        { key: 'shortcutNameColor', cssVar: '--shortcut-name-color', value: resolve(settings.shortcutNameColor, defaults.shortcutName) },
        { key: 'searchTextColor', cssVar: '--search-text-color', value: resolve(settings.searchTextColor, defaults.searchText) },
        { key: 'searchPlaceholderColor', cssVar: '--search-placeholder-color', value: resolve(settings.searchPlaceholderColor, defaults.searchPlaceholder) },
        { key: 'settingsIconColor', cssVar: '--settings-icon-color', value: resolve('', defaults.settingsIcon) }
    ];
    map.forEach(({ cssVar, value }) => {
        root.style.setProperty(cssVar, value);
    });
}

/* =========================================
   必应每日壁纸（从 core.js 迁移）
   ========================================= */
const BING_WALLPAPER_API = 'https://www.bing.com/HPImageArchive.aspx?format=js&idx=0&n=1&mkt=zh-CN';

/* 单张壁纸图源的本地上限：超过则不落库，保持 URL 在线加载（storage 配额保护） */
const WALLPAPER_DATA_MAX_BYTES = 4 * 1024 * 1024;

function blobToDataURL(blob) {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = () => reject(reader.error);
        reader.readAsDataURL(blob);
    });
}

/* 抓取网络图片并转为 dataURL；超限、非图片或跨域失败时返回空串（降级用原 URL） */
async function fetchImageAsDataURL(url) {
    try {
        const res = await fetch(url, { cache: 'no-store' });
        if (!res.ok) return '';
        const blob = await res.blob();
        if (!blob.type.startsWith('image/') || blob.size > WALLPAPER_DATA_MAX_BYTES) return '';
        return await blobToDataURL(blob);
    } catch (e) {
        return '';
    }
}

function getTodayDateStr() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

async function refreshBingWallpaper(force) {
    const today = getTodayDateStr();
    const current = SettingsManager.getAll();
    if (!force && current.bingWallpaperDate === today && current.bingWallpaperUrl) return;

    try {
        const res = await fetch(BING_WALLPAPER_API, { cache: 'no-store' });
        if (!res.ok) throw new Error('Bing API HTTP ' + res.status);
        const data = await res.json();
        const img = data && data.images && data.images[0];
        if (!img || !img.url) throw new Error('Bing API 未返回图片');
        const url = 'https://www.bing.com' + img.url;

        // 图片实体落库为 dataURL：首绘与断网场景不再依赖网络；失败时降级用原 URL
        const imageData = await fetchImageAsDataURL(url);

        SettingsManager.set('bingWallpaperUrl', url);
        SettingsManager.set('bingWallpaperData', imageData);
        SettingsManager.set('bingWallpaperDate', today);
        SettingsManager.set('bingWallpaperTitle', img.title || '');
        SettingsManager.set('bingWallpaperCopyright', img.copyright || '');

        if (SettingsManager.get('wallpaperMode') === 'bing') {
            applyWallpaper(SettingsManager.getAll());
        }
        updateBingWallpaperInfo();
        if (force) showToast(I18N.t('toast.bingUpdated'));
    } catch (e) {
        if (!current.bingWallpaperUrl) {
            showToast(I18N.t('toast.bingLoadFailed'), 'error');
        } else if (force) {
            showToast(I18N.t('toast.refreshFailed'), 'error');
        }
    }
}

/* =========================================
   字体加载（从 core.js 迁移）
   ========================================= */
function applyFont(fontName) {
    const root = document.documentElement;
    if (!fontName || !fontName.trim()) {
        root.style.removeProperty('--custom-font');
        removeFontLink('custom-font-link');
        return;
    }

    root.style.setProperty('--custom-font', fontName);

    const systemFonts = ['HarmonyOS Sans SC', 'PingFang SC', 'Microsoft YaHei', 'Noto Sans SC',
        'system-ui', '-apple-system', 'Segoe UI', 'Roboto', 'Inter', 'Arial', 'sans-serif',
        'Helvetica', 'Helvetica Neue'];
    const isSystem = systemFonts.some(sf => fontName.toLowerCase().includes(sf.toLowerCase()));

    if (!isSystem) {
        loadGoogleFont(fontName, 'custom-font-link', '300;400;500;600;700');
    } else {
        removeFontLink('custom-font-link');
    }
}

/* =========================================
   时间
   ========================================= */
function updateTime() {
    const now = new Date();
    // DOM 引用缓存在 Frostart.state，避免每秒 getElementById
    if (!Frostart.state.timeEl) Frostart.state.timeEl = document.getElementById('time');
    if (!Frostart.state.dateEl) Frostart.state.dateEl = document.getElementById('date');

    const format = SettingsManager.get('timeFormat') || 24;
    const showSeconds = SettingsManager.get('showSeconds') || false;

    let hours = now.getHours();
    let minutes = String(now.getMinutes()).padStart(2, '0');
    let seconds = String(now.getSeconds()).padStart(2, '0');
    let suffix = '';

    if (format === 12) {
        suffix = hours >= 12 ? ' PM' : ' AM';
        hours = hours % 12 || 12;
    }

    const hh = String(hours).padStart(2, '0');
    let timeStr = `${hh}:${minutes}`;
    if (showSeconds) timeStr += `:${seconds}`;
    timeStr += suffix;

    Frostart.state.timeEl.textContent = timeStr;

    const showWeek = SettingsManager.get('showWeek') !== false;
    const showLunar = SettingsManager.get('showLunar') || false;
    // 缓存键带上当前语言，切换语言后日期/农历会按新语言重新格式化
    const dateKey = `${now.getFullYear()}-${now.getMonth()}-${now.getDate()}-${showWeek}-${showLunar}-${I18N.lang}`;
    // 日期字符串缓存：日期每天只变一次，避免每秒重复创建 Intl 格式化器
    if (dateKey !== Frostart.state.lastDateKey) {
        Frostart.state.lastDateKey = dateKey;
        let dateStr = showWeek
            ? now.toLocaleDateString(I18N.locale, { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })
            : now.toLocaleDateString(I18N.locale, { year: 'numeric', month: 'long', day: 'numeric' });
        if (showLunar) {
            const lunar = getLunarDate(now);
            if (lunar) dateStr += ` · ${lunar}`;
        }
        Frostart.state.cachedDateStr = dateStr;
    }
    Frostart.state.dateEl.textContent = Frostart.state.cachedDateStr;
}

function initTime() {
    updateTime();
    let timer = setInterval(updateTime, 1000);
    // 标签页隐藏时暂停时钟（省电 + 避免无谓 DOM 写入），恢复时立即对齐一次
    document.addEventListener('visibilitychange', () => {
        if (document.hidden) {
            clearInterval(timer);
        } else {
            updateTime();
            timer = setInterval(updateTime, 1000);
        }
    });
}

function initTimeFormat() {
    const select = document.getElementById('time-format-select');
    if (!select) return;
    select.addEventListener('selectchange', (e) => {
        SettingsManager.set('timeFormat', parseInt(e.detail.value));
        updateTime();
    });
}

function updateTimeFormatUI(format) {
    const select = document.getElementById('time-format-select');
    if (select) FrostartSelect.setValue(select, format, true);
}

/* 农历日期 */
const LUNAR_MONTH_NAMES = ['正月', '二月', '三月', '四月', '五月', '六月',
    '七月', '八月', '九月', '十月', '十一月', '腊月'];
const LUNAR_DAY_NAMES = ['初一', '初二', '初三', '初四', '初五', '初六', '初七', '初八', '初九', '初十',
    '十一', '十二', '十三', '十四', '十五', '十六', '十七', '十八', '十九', '二十',
    '廿一', '廿二', '廿三', '廿四', '廿五', '廿六', '廿七', '廿八', '廿九', '三十'];

/* 英文序数词：1st / 2nd / 3rd ...（11-13 一律 th） */
function ordinalEn(n) {
    const mod100 = n % 100;
    if (mod100 >= 11 && mod100 <= 13) return n + 'th';
    switch (n % 10) {
        case 1: return n + 'st';
        case 2: return n + 'nd';
        case 3: return n + 'rd';
        default: return n + 'th';
    }
}

function getLunarDate(date) {
    try {
        // 固定用 zh-CN 中国历格式化器提取月/日数字与闰月标记，输出语言再按界面语言组装
        if (!Frostart.state.lunarFmt) {
            Frostart.state.lunarFmt = new Intl.DateTimeFormat('zh-CN-u-ca-chinese', {
                month: 'numeric',
                day: 'numeric'
            });
        }
        const parts = Frostart.state.lunarFmt.formatToParts(date);
        let monthNum = 0, dayNum = 0, isLeap = false;
        for (const p of parts) {
            if (p.type === 'month') {
                const raw = p.value;
                const m = raw.match(/(\d+)/);
                if (m) monthNum = parseInt(m[1], 10);
                isLeap = /闰|leap/i.test(raw);
            } else if (p.type === 'day') {
                const m = p.value.match(/(\d+)/);
                if (m) dayNum = parseInt(m[1], 10);
            }
        }
        if (!monthNum || !dayNum) return null;

        if (I18N.lang === 'en') {
            return `${ordinalEn(dayNum)} day of the ${isLeap ? 'leap ' : ''}${ordinalEn(monthNum)} lunar month`;
        }
        const monthName = LUNAR_MONTH_NAMES[monthNum - 1] || `${monthNum}月`;
        const dayName = LUNAR_DAY_NAMES[dayNum - 1] || `${dayNum}日`;
        return (isLeap ? '闰' : '') + monthName + dayName;
    } catch (e) {
        return null;
    }
}

/* =========================================
   搜索引擎
   ========================================= */

// 搜索引擎配置（key 与 icons/search-engine/<key>.svg 一一对应）
// label 为英文兜底名；中文界面的内置引擎名走 I18N 字典 engine.<key>，由 getEngineLabel 统一取
const SEARCH_ENGINES = {
    google:        { url: 'https://www.google.com/search?q=',          label: 'Google' },
    bing:          { url: 'https://www.bing.com/search?q=',            label: 'Bing' },
    baidu:         { url: 'https://www.baidu.com/s?wd=',               label: 'Baidu' },
    duckduckgo:    { url: 'https://duckduckgo.com/?q=',                label: 'DuckDuckGo' },
    sougou:        { url: 'https://www.sogou.com/web?query=',          label: 'Sogou' },
    yahoo:         { url: 'https://search.yahoo.com/search?p=',        label: 'Yahoo' },
    bilibili:      { url: 'https://search.bilibili.com/all?keyword=',  label: 'Bilibili' },
    youtube:       { url: 'https://www.youtube.com/results?search_query=', label: 'YouTube' },
    zhihu:         { url: 'https://www.zhihu.com/search?q=',           label: 'Zhihu' },
    weibo:         { url: 'https://s.weibo.com/weibo?q=',              label: 'Weibo' },
    douban:        { url: 'https://www.douban.com/search?q=',          label: 'Douban' },
    xiaohongshu:   { url: 'https://www.xiaohongshu.com/search_result?keyword=', label: 'Xiaohongshu' },
    douyin:        { url: 'https://www.douyin.com/search/',            label: 'Douyin' },
    toutiao:       { url: 'https://so.toutiao.com/search?keyword=',    label: 'Toutiao' },
    taobao:        { url: 'https://s.taobao.com/search?q=',            label: 'Taobao' },
    jd:            { url: 'https://search.jd.com/Search?keyword=',     label: 'JD' },
    github:        { url: 'https://github.com/search?q=',              label: 'GitHub' },
    googlescholar: { url: 'https://scholar.google.com/scholar?q=',     label: 'Google Scholar' }
};

/* 取引擎显示名：内置引擎走 I18N（engine.<key> 有字典时用译文），
   自定义引擎用用户命名，找不到时回退 key */
function getEngineLabel(key) {
    const builtIn = SEARCH_ENGINES[key];
    if (builtIn) {
        const dictKey = 'engine.' + key;
        const localized = I18N.t(dictKey);
        return localized === dictKey ? builtIn.label : localized;
    }
    const c = getCustomEngine(key);
    return c ? c.name : key;
}

function updateSearchEngineIndicator() {
    const engine = SettingsManager.get('searchEngine') || 'google';
    const indicator = document.getElementById('search-engine-indicator');
    if (!indicator) return;

    const engineLabel = getEngineLabel(engine);
    indicator.innerHTML = renderEngineIconHtml(engine, 28, engineLabel);
    indicator.title = engineLabel;
}

function getEngineIconFile(engine) {
    // 内置引擎全部使用同名 SVG；找不到时回退到 google
    if (SEARCH_ENGINES[engine]) return `${engine}.svg`;
    return 'google.svg';
}

/* 取得自定义引擎对象（按 id）；不存在返回 null */
function getCustomEngine(engineKey) {
    return (SettingsManager.get('customEngines') || []).find(e => e.id === engineKey) || null;
}

/* 渲染引擎图标 HTML（内置走 svg 文件，自定义引擎有 icon 则用上传图标+裁切 transform，
   否则回退首字母）。size 为正方形像素。 */
function renderEngineIconHtml(engineKey, size, fallbackText) {
    const custom = getCustomEngine(engineKey);
    if (custom && custom.icon) {
        const tf = iconStyleToTransform(custom.iconStyle);
        return `<img src="${escapeHtml(custom.icon)}" alt="${escapeHtml(custom.name || '')}" style="width:${size}px;height:${size}px;object-fit:contain;${tf ? tf : ''}">`;
    }
    if (custom) {
        const ch = (custom.name || '?').charAt(0).toUpperCase();
        return `<span style="font-size:${Math.round(size * 0.5)}px;font-weight:600;color:var(--text-primary);">${escapeHtml(ch)}</span>`;
    }
    const label = SEARCH_ENGINES[engineKey] ? getEngineLabel(engineKey) : (fallbackText || engineKey);
    return `<img src="icons/search-engine/${getEngineIconFile(engineKey)}" alt="${escapeHtml(label)}" style="width:${size}px;height:${size}px;object-fit:contain;">`;
}

function initEnginePopup() {
    const indicator = document.getElementById('search-engine-indicator');
    const popup = document.getElementById('engine-popup');
    if (!indicator || !popup) return;

    indicator.addEventListener('click', (e) => {
        e.stopPropagation();
        renderEnginePopup();
        popup.classList.toggle('show');
    });

    // 点击外部关闭
    document.addEventListener('click', (e) => {
        if (!e.target.closest('.search-engine-indicator') && !e.target.closest('.engine-popup')) {
            popup.classList.remove('show');
        }
    });
}

/* 获取已加入快捷切换的引擎列表（key 顺序保持 pinned 顺序） */
function getPinnedEngines() {
    const pinned = SettingsManager.get('pinnedEngines') || [];
    const custom = SettingsManager.get('customEngines') || [];
    const customIds = new Set(custom.map(e => e.id));
    // 过滤掉已删除的自定义引擎
    return pinned.filter(key => SEARCH_ENGINES[key] || customIds.has(key));
}

/* 切换某个引擎是否加入快捷切换列表 */
function toggleEnginePinned(key) {
    let pinned = getPinnedEngines();
    if (pinned.includes(key)) {
        pinned = pinned.filter(k => k !== key);
    } else {
        pinned.push(key);
    }
    SettingsManager.set('pinnedEngines', pinned);
}

function renderEnginePopup() {
    const popup = document.getElementById('engine-popup');
    if (!popup) return;
    const current = SettingsManager.get('searchEngine') || 'google';

    // 只渲染已加入快捷切换的引擎（当前默认引擎始终保留，避免无法选中）
    const pinnedKeys = getPinnedEngines();
    const currentEngine = SettingsManager.get('searchEngine') || 'google';
    const visibleKeys = pinnedKeys.includes(currentEngine) || !currentEngine
        ? pinnedKeys
        : [...pinnedKeys, currentEngine];
    const customList = SettingsManager.get('customEngines') || [];
    const engines = visibleKeys.map(key => {
        const builtIn = SEARCH_ENGINES[key];
        if (builtIn) return { key, label: getEngineLabel(key), custom: false };
        const c = customList.find(e => e.id === key);
        return { key, label: c ? c.name : key, custom: true };
    });

    if (engines.length === 0) {
        popup.innerHTML = `<div class="engine-popup-empty">${escapeHtml(I18N.t('popup.noEngine'))}<br><span>${escapeHtml(I18N.t('popup.addInSettings'))}</span></div>`;
        return;
    }

    popup.innerHTML = engines.map(en => {
        const iconHtml = en.custom
            ? renderEngineIconHtml(en.key, 24, en.label)
            : `<img src="icons/search-engine/${getEngineIconFile(en.key)}" alt="${escapeHtml(en.label)}" style="width:24px;height:24px;object-fit:contain;border-radius:6px;">`;
        // label 可能来自导入的自定义引擎名，转义防止 title/alt 属性被 " 断开注入
        return `<div class="engine-popup-item${en.key === current ? ' active' : ''}" data-engine="${en.key}" title="${escapeHtml(en.label)}">${iconHtml}</div>`;
    }).join('');

    popup.querySelectorAll('.engine-popup-item').forEach(item => {
        item.addEventListener('click', () => {
            const key = item.dataset.engine;
            SettingsManager.set('searchEngine', key);
            updateSearchEngineUI(key);
            updateSearchEngineIndicator();
            popup.classList.remove('show');
        });
    });
}

function getEngineConfig(engineKey) {
    const builtIn = SEARCH_ENGINES[engineKey];
    if (builtIn) return builtIn;
    const custom = (SettingsManager.get('customEngines') || []).find(e => e.id === engineKey);
    if (custom) {
        // 运行时防御：仅信任 http/https，避免恶意配置（导入/旧数据）注入 javascript:/data: 触发 XSS
        const probe = (custom.url || '').replace('%s', 'x');
        if (/^https?:\/\//i.test(probe)) {
            return { url: custom.url, label: custom.name };
        }
    }
    return SEARCH_ENGINES.google;
}

/* 显式导出：被其他模块跨文件消费的顶层声明 */
window.applyAccentColor = applyAccentColor;
window.applyDarkBaseColor = applyDarkBaseColor;
window.applyFont = applyFont;
window.applyTextColors = applyTextColors;
window.applyTheme = applyTheme;
window.applyWallpaper = applyWallpaper;
window.bindThemeButtons = bindThemeButtons;
window.getEngineConfig = getEngineConfig;
window.getEngineIconFile = getEngineIconFile;
window.getEngineLabel = getEngineLabel;
window.getPinnedEngines = getPinnedEngines;
window.getResolvedTheme = getResolvedTheme;
window.initAccentPicker = initAccentPicker;
window.initDarkBasePicker = initDarkBasePicker;
window.initEnginePopup = initEnginePopup;
window.initSettingsDrawer = initSettingsDrawer;
window.initTime = initTime;
window.initTimeFormat = initTimeFormat;
window.matchGradientPreset = matchGradientPreset;
window.openDrawer = openDrawer;
window.renderEngineIconHtml = renderEngineIconHtml;
window.renderEnginePopup = renderEnginePopup;
window.SEARCH_ENGINES = SEARCH_ENGINES;
window.showToast = showToast;
window.syncAccentPickerUI = syncAccentPickerUI;
window.syncDarkBasePickerUI = syncDarkBasePickerUI;
window.syncThemeUI = syncThemeUI;
window.toggleEnginePinned = toggleEnginePinned;
window.updateSearchEngineIndicator = updateSearchEngineIndicator;
window.updateTime = updateTime;
window.updateTimeFormatUI = updateTimeFormatUI;
window.WALLPAPER_PRESETS = WALLPAPER_PRESETS;
