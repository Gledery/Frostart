/* =========================================
   widgets.js  —  交互组件与工具
   职责：设置搜索 / 标签页 / 开关 / 键盘快捷键 /
         上下文菜单 / 快捷方式渲染与编辑模态框 / 拖拽排序 / 图标编辑器 /
         图片压缩 / 图标文件读取 / 图标样式工具
   加载顺序：settings.js → core.js → sliders.js → panels.js → widgets.js
   ========================================= */

/* =========================================
   设置搜索
   ========================================= */
/* 搜索目标：普通设置项（下拉选项在 DOM 内，随所属条目一起被检索） */
const SETTINGS_SEARCH_TARGETS = '.setting-item';
const SETTINGS_SEARCH_LIMIT = 10;

/* 重建设置搜索索引（语言切换后需要重建，让标题/hint/位置用新语言重新入索引） */
function rebuildSettingsSearchIndex() {
    const drawer = document.getElementById('settings-drawer');
    if (!drawer) return;
    const normalize = s => (s || '').replace(/\s+/g, ' ').trim();

    drawer.querySelectorAll(SETTINGS_SEARCH_TARGETS).forEach(el => {
        const labelEl = el.querySelector('.setting-label');
        const hintEl = el.querySelector('.setting-hint');
        const buttonEl = el.querySelector('button');
        const label = normalize(labelEl ? labelEl.textContent : '');
        const hint = normalize(hintEl ? hintEl.textContent : '');

        // 没有标题的元素（纯 hint 行、按钮行）依次用 hint、按钮文案兜底；分段按钮自身即文案
        const title = label || hint || normalize(buttonEl ? buttonEl.textContent : el.textContent);

        const section = el.closest('.settings-section');
        const sectionTitleEl = section ? section.querySelector('.section-title') : null;
        const sectionText = normalize(sectionTitleEl ? sectionTitleEl.textContent : '');
        const panel = el.closest('.tab-panel');
        let tabText = '';
        if (panel) {
            const v = I18N.t('tab.' + panel.dataset.panel);
            if (v !== 'tab.' + panel.dataset.panel) tabText = v;
        }

        el.dataset.searchTitle = title;
        el.dataset.searchLocation = [tabText, sectionText].filter(Boolean).join(' · ');
        // 所属标签页 / 分区只用于结果展示，不参与匹配，避免输入分类名时命中整组
        el.dataset.searchText = (label + ' ' + hint + ' ' + normalize(el.textContent)).toLowerCase();
    });
}

function initSettingsSearch() {
    const input = document.getElementById('settings-search-input');
    const kbd = document.getElementById('settings-search-kbd');
    const wrap = document.getElementById('settings-search-wrap');
    const results = document.getElementById('settings-search-results');
    const drawer = document.getElementById('settings-drawer');
    if (!input || !wrap || !results || !drawer) return;

    rebuildSettingsSearchIndex();

    let activeIndex = -1;
    let matches = [];
    let resultButtons = [];
    let detachTimer = null;

    /* 展开时把浮层挂到 body 下按 fixed 坐标定位，收起动画播完再归位 */
    function attachResults() {
        clearTimeout(detachTimer);
        detachTimer = null;
        if (results.parentElement === document.body) return;
        const r = wrap.getBoundingClientRect();
        results.style.left = `${r.left}px`;
        results.style.top = `${r.bottom + 8}px`;
        results.style.width = `${r.width}px`;
        document.body.appendChild(results);
    }

    function hideResults() {
        results.classList.remove('show');
        activeIndex = -1;
        matches = [];
        resultButtons = [];
        input.removeAttribute('aria-activedescendant');
        clearTimeout(detachTimer);
        detachTimer = setTimeout(() => {
            if (results.parentElement !== wrap) {
                wrap.appendChild(results);
                results.style.left = '';
                results.style.top = '';
                results.style.width = '';
            }
            detachTimer = null;
        }, 320);
    }

    function clearSearch() {
        input.value = '';
        hideResults();
    }

    function setActiveIndex(i) {
        activeIndex = i;
        resultButtons.forEach((btn, idx) => {
            btn.classList.toggle('active', idx === i);
            btn.setAttribute('aria-selected', idx === i ? 'true' : 'false');
        });
        input.setAttribute('aria-activedescendant', `settings-search-result-${i}`);
        resultButtons[i].scrollIntoView({ block: 'nearest' });
    }

    function moveSelection(direction) {
        if (!matches.length) return;
        if (activeIndex < 0) setActiveIndex(direction > 0 ? 0 : matches.length - 1);
        else setActiveIndex((activeIndex + direction + matches.length) % matches.length);
    }

    /* 定位后目标项的闪烁强调，2.4s 后自动撤销 */
    let highlighted = null;
    let highlightTimer = null;

    function clearHighlight() {
        if (highlightTimer) clearTimeout(highlightTimer);
        if (highlighted) {
            highlighted.classList.remove('settings-search-target');
            delete highlighted.dataset.searchHighlight;
        }
        highlighted = null;
        highlightTimer = null;
    }

    /* 定位到目标设置项：切标签页 → 展开壁纸折叠分区 → 滚动 → 闪烁强调 */
    function locate(target) {
        const panel = target.closest('.tab-panel');
        if (panel && !panel.classList.contains('active')) {
            const tabBtn = drawer.querySelector(`.tab-btn[data-tab="${panel.dataset.panel}"]`);
            if (tabBtn) tabBtn.click();
        }

        // 目标在非当前模式的壁纸分区里：临时显示让它可滚动（仅显示，不改变壁纸模式）
        const block = target.closest('.wallpaper-type-block');
        if (block && !block.classList.contains('active')) block.classList.add('revealed');

        clearSearch();

        clearHighlight();
        highlighted = target;
        target.dataset.searchHighlight = I18N.t('settings.located');
        target.classList.add('settings-search-target');
        highlightTimer = setTimeout(clearHighlight, 2400);

        requestAnimationFrame(() => {
            target.scrollIntoView({ behavior: 'smooth', block: 'center' });
        });
    }

    function renderResults() {
        const raw = input.value.trim();
        if (!raw) { hideResults(); return; }

        const parts = raw.toLowerCase().split(/\s+/).filter(Boolean);
        matches = Array.from(drawer.querySelectorAll(SETTINGS_SEARCH_TARGETS))
            .filter(el => parts.every(p => (el.dataset.searchText || '').includes(p)))
            .slice(0, SETTINGS_SEARCH_LIMIT);

        results.innerHTML = '';
        const buttons = [];
        if (matches.length === 0) {
            const p = document.createElement('p');
            p.className = 'settings-search-no-result';
            p.textContent = I18N.t('settings.noMatch', { q: raw });
            results.appendChild(p);
        } else {
            matches.forEach((target, i) => {
                const btn = document.createElement('button');
                btn.type = 'button';
                btn.className = 'settings-search-result';
                btn.id = `settings-search-result-${i}`;
                btn.setAttribute('role', 'option');
                btn.setAttribute('aria-selected', 'false');

                const name = document.createElement('strong');
                name.textContent = target.dataset.searchTitle || '';
                const location = document.createElement('span');
                location.textContent = target.dataset.searchLocation || '';

                btn.appendChild(name);
                btn.appendChild(location);
                btn.addEventListener('mouseenter', () => setActiveIndex(i));
                btn.addEventListener('click', () => locate(target));
                results.appendChild(btn);
                buttons.push(btn);
            });
        }
        resultButtons = buttons;
        attachResults();
        results.classList.add('show');
        activeIndex = -1;
    }

    input.addEventListener('input', renderResults);

    input.addEventListener('keydown', (e) => {
        if (e.isComposing) return;
        if (e.key === 'ArrowDown') {
            e.preventDefault();
            moveSelection(1);
        } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            moveSelection(-1);
        } else if (e.key === 'Enter') {
            const target = matches[activeIndex >= 0 ? activeIndex : 0];
            if (target) {
                e.preventDefault();
                locate(target);
            }
        } else if (e.key === 'Escape') {
            clearSearch();
            input.blur();
        }
    });

    // 点击搜索框与结果浮层以外区域：收起结果（浮层展开时挂在 body 下，需单独判断）
    document.addEventListener('mousedown', (e) => {
        if (!wrap.contains(e.target) && !results.contains(e.target)) clearSearch();
    });

    // "/" 快捷键聚焦搜索框（抽屉打开时）
    document.addEventListener('keydown', (e) => {
        const active = document.activeElement;
        if (e.key === '/' && drawer.classList.contains('open')
            && !['INPUT', 'TEXTAREA'].includes(active.tagName)
            && !active.isContentEditable) {
            e.preventDefault();
            input.focus();
            input.select();
        }
    });

    if (kbd) kbd.addEventListener('click', () => { input.focus(); input.select(); });

    // 抽屉关闭时重置
    const observer = new MutationObserver(() => {
        if (!drawer.classList.contains('open') && input.value) clearSearch();
    });
    observer.observe(drawer, { attributes: true, attributeFilter: ['class'] });
}

/* =========================================
   标签页导航
   ========================================= */
function initTabs() {
    const tabBtns = document.querySelectorAll('.tab-btn');
    tabBtns.forEach(btn => {
        btn.addEventListener('click', () => {
            const target = btn.dataset.tab;
            tabBtns.forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            document.querySelectorAll('.tab-panel').forEach(p => p.classList.remove('active'));
            document.querySelector(`[data-panel="${target}"]`).classList.add('active');
        });
    });
}

/* =========================================
   开关
   ========================================= */
function initSwitches() {
    const showSeconds = document.getElementById('show-seconds');
    if (showSeconds) {
        showSeconds.addEventListener('change', () => {
            SettingsManager.set('showSeconds', showSeconds.checked);
            updateTime();
        });
    }

    const showWeek = document.getElementById('show-week');
    if (showWeek) {
        showWeek.addEventListener('change', () => {
            SettingsManager.set('showWeek', showWeek.checked);
            updateTime();
        });
    }

    const showLunar = document.getElementById('show-lunar');
    if (showLunar) {
        showLunar.addEventListener('change', () => {
            SettingsManager.set('showLunar', showLunar.checked);
            updateTime();
        });
    }

    const searchNewTab = document.getElementById('search-new-tab');
    if (searchNewTab) {
        searchNewTab.addEventListener('change', () => {
            SettingsManager.set('searchInNewTab', searchNewTab.checked);
        });
    }

    const openNewTab = document.getElementById('open-new-tab');
    if (openNewTab) {
        openNewTab.addEventListener('change', () => {
            SettingsManager.set('openInNewTab', openNewTab.checked);
        });
    }

    const iconGlassToggle = document.getElementById('icon-glass-toggle');
    if (iconGlassToggle) {
        iconGlassToggle.addEventListener('change', () => {
            SettingsManager.set('iconGlass', iconGlassToggle.checked);
            document.body.classList.toggle('icon-glass', iconGlassToggle.checked);
        });
    }

    const searchSuggestionsToggle = document.getElementById('search-suggestions');
    if (searchSuggestionsToggle) {
        searchSuggestionsToggle.addEventListener('change', () => {
            SettingsManager.set('searchSuggestions', searchSuggestionsToggle.checked);
            if (!searchSuggestionsToggle.checked) hideSuggestPanel();
        });
    }
}

function updateSwitchUI(settings) {
    const showSeconds = document.getElementById('show-seconds');
    if (showSeconds) showSeconds.checked = settings.showSeconds || false;

    const showWeek = document.getElementById('show-week');
    if (showWeek) showWeek.checked = settings.showWeek !== false;

    const showLunar = document.getElementById('show-lunar');
    if (showLunar) showLunar.checked = settings.showLunar || false;

    const searchNewTab = document.getElementById('search-new-tab');
    if (searchNewTab) searchNewTab.checked = settings.searchInNewTab || false;

    const openNewTab = document.getElementById('open-new-tab');
    if (openNewTab) openNewTab.checked = settings.openInNewTab !== false;

    const iconGlassToggle = document.getElementById('icon-glass-toggle');
    if (iconGlassToggle) iconGlassToggle.checked = settings.iconGlass !== false;

    const searchSuggestionsToggle = document.getElementById('search-suggestions');
    if (searchSuggestionsToggle) searchSuggestionsToggle.checked = settings.searchSuggestions !== false;
}

/* =========================================
   键盘快捷键
   ========================================= */
function initKeyboardShortcuts() {
    document.addEventListener('keydown', (e) => {
        // "/" 聚焦搜索框
        if (e.key === '/' && document.activeElement.tagName !== 'INPUT' && document.activeElement.tagName !== 'TEXTAREA') {
            const searchInput = document.getElementById('search-input');
            if (searchInput && !isAnyOverlayOpen()) {
                e.preventDefault();
                searchInput.focus();
                searchInput.select();
            }
        }
    });
}

function isAnyOverlayOpen() {
    return document.getElementById('settings-drawer').classList.contains('open') ||
           document.getElementById('modal-overlay').classList.contains('open');
}

/* =========================================
   右键上下文菜单
   ========================================= */
const WidgetState = {
    contextMenu: null,
};

function initContextMenu() {
    // 右键快捷方式
    document.getElementById('shortcuts-container').addEventListener('contextmenu', (e) => {
        const item = e.target.closest('.shortcut-item');
        if (item) {
            e.preventDefault();
            const id = parseInt(item.dataset.id);
            showContextMenu(e.clientX, e.clientY, [
                { label: I18N.t('menu.edit'), icon: 'edit', action: () => openEditShortcutModal(id) },
                { label: I18N.t('menu.openNewTab'), icon: 'external', action: () => openShortcut(item.dataset.url) },
                { divider: true },
                { label: I18N.t('common.delete'), icon: 'delete', danger: true, action: () => {
                    SettingsManager.removeShortcut(id);
                    renderShortcuts();
                    renderShortcutsList();
                    showToast(I18N.t('toast.deleted'));
                }}
            ]);
        }
    });

    // 右键搜索框：在已加入快捷切换的引擎里切换默认
    document.querySelector('.search-box').addEventListener('contextmenu', (e) => {
        e.preventDefault();
        const pinnedKeys = getPinnedEngines();
        const engines = pinnedKeys.map(key => {
            return { key, label: getEngineLabel(key) };
        });
        const current = SettingsManager.get('searchEngine') || 'google';
        showContextMenu(e.clientX, e.clientY, engines.map(en => ({
            label: en.label,
            icon: en.key === current ? 'check' : '',
            action: () => {
                SettingsManager.set('searchEngine', en.key);
                updateSearchEngineUI(en.key);
                updateSearchEngineIndicator();
            }
        })));
    });

    // 右键时钟
    document.querySelector('.time-display').addEventListener('contextmenu', (e) => {
        e.preventDefault();
        const fmt = SettingsManager.get('timeFormat') || 24;
        const showSec = SettingsManager.get('showSeconds') || false;
        const timeText = document.getElementById('time').textContent;

        showContextMenu(e.clientX, e.clientY, [
            { label: I18N.t('menu.copyTime'), icon: 'copy', action: () => {
                navigator.clipboard.writeText(timeText).then(() => showToast(I18N.t('toast.copied')));
            }},
            { divider: true },
            { label: I18N.t('menu.hours24'), icon: fmt === 24 ? 'check' : '', action: () => {
                SettingsManager.set('timeFormat', 24);
                updateTimeFormatUI(24);
                updateTime();
            }},
            { label: I18N.t('menu.hours12'), icon: fmt === 12 ? 'check' : '', action: () => {
                SettingsManager.set('timeFormat', 12);
                updateTimeFormatUI(12);
                updateTime();
            }},
            { divider: true },
            { label: I18N.t('menu.showSeconds'), icon: showSec ? 'check' : '', action: () => {
                const newVal = !showSec;
                SettingsManager.set('showSeconds', newVal);
                const cb = document.getElementById('show-seconds');
                if (cb) cb.checked = newVal;
                updateTime();
            }}
        ]);
    });

    // 右键背景
    document.body.addEventListener('contextmenu', (e) => {
        if (e.target.closest('.shortcut-item') || e.target.closest('.search-box') || e.target.closest('.settings-drawer') || e.target.closest('.modal-overlay') || e.target.closest('.time-display') || e.target.closest('.context-menu')) return;
        e.preventDefault();
        const wpMode = SettingsManager.get('wallpaperMode') || 'gradient';
        const theme = SettingsManager.get('theme') || 'auto';
        showContextMenu(e.clientX, e.clientY, [
            { label: I18N.t('menu.addShortcut'), icon: 'add', action: () => {
                document.getElementById('add-shortcut-btn').click();
            }},
            { divider: true },
            { label: I18N.t('menu.settings'), icon: 'settings', action: () => openSettings() },
            { label: I18N.t('menu.appearance'), icon: 'palette', action: () => {
                openSettings();
                document.querySelector('[data-tab="appearance"]').click();
            }},
            { divider: true },
            { label: I18N.t('menu.gradient'), icon: wpMode === 'gradient' ? 'check' : '', action: () => selectWallpaperType('gradient') },
            { label: I18N.t('menu.image'), icon: wpMode === 'image' ? 'check' : '', action: () => selectWallpaperType('image') },
            { label: I18N.t('menu.url'), icon: wpMode === 'url' ? 'check' : '', action: () => selectWallpaperType('url') },
            { label: I18N.t('menu.bing'), icon: wpMode === 'bing' ? 'check' : '', action: () => selectWallpaperType('bing') },
            { label: I18N.t('menu.solid'), icon: wpMode === 'solid' ? 'check' : '', action: () => selectWallpaperType('solid') },
            { divider: true },
            { label: theme === 'light' ? I18N.t('menu.darkMode') : I18N.t('menu.lightMode'), icon: 'theme', action: () => {
                const newTheme = theme === 'light' ? 'dark' : 'light';
                SettingsManager.set('theme', newTheme);
                applyTheme(newTheme);
            }}
        ]);
    });

    // 点击其他地方关闭菜单
    document.addEventListener('click', () => hideContextMenu());
    document.addEventListener('scroll', () => hideContextMenu(), true);
    window.addEventListener('resize', () => hideContextMenu());
}

function showContextMenu(x, y, items) {
    hideContextMenu();

    WidgetState.contextMenu = document.createElement('div');
    WidgetState.contextMenu.className = 'context-menu glass-effect';

    items.forEach(item => {
        if (item.divider) {
            const div = document.createElement('div');
            div.className = 'context-divider';
            WidgetState.contextMenu.appendChild(div);
        } else {
            const btn = document.createElement('button');
            btn.className = `context-item${item.danger ? ' danger' : ''}`;
            // label 可能来自导入的自定义引擎名等不可信数据，转义防 XSS
            btn.innerHTML = `${getMenuIcon(item.icon)}<span>${escapeHtml(item.label)}</span>`;
            btn.addEventListener('click', (e) => {
                e.stopPropagation();
                hideContextMenu();
                item.action();
            });
            WidgetState.contextMenu.appendChild(btn);
        }
    });

    document.body.appendChild(WidgetState.contextMenu);

    // 智能定位，防止溢出
    const rect = WidgetState.contextMenu.getBoundingClientRect();
    let posX = x, posY = y;
    if (x + rect.width > window.innerWidth) posX = window.innerWidth - rect.width - 8;
    if (y + rect.height > window.innerHeight) posY = window.innerHeight - rect.height - 8;
    WidgetState.contextMenu.style.left = `${posX}px`;
    WidgetState.contextMenu.style.top = `${posY}px`;

    requestAnimationFrame(() => WidgetState.contextMenu.classList.add('show'));
}

function hideContextMenu() {
    if (WidgetState.contextMenu) {
        WidgetState.contextMenu.remove();
        WidgetState.contextMenu = null;
    }
}

function getMenuIcon(icon) {
    // 值对应 icons/ui-sprite.svg 中的 symbol id；数组第二项为描边宽度覆盖
    const icons = {
        edit: 'square-pen',
        delete: 'trash-2',
        external: 'external-link',
        check: ['check', 2.5],
        settings: 'settings',
        copy: 'copy',
        add: 'plus',
        palette: 'palette',
        theme: 'moon'
    };
    const def = icons[icon];
    if (!def) return '';
    const [name, stroke] = Array.isArray(def) ? def : [def];
    return `<span class="ctx-icon">${iconHtml(name, '', stroke)}</span>`;
}

function openSettings() {
    openDrawer();
}

/* =========================================
   快捷方式
   ========================================= */
function initShortcuts() {
    renderShortcuts();
    renderShortcutsList();
}

function renderShortcuts() {
    const container = document.getElementById('shortcuts-container');
    const shortcuts = SettingsManager.get('shortcuts') || [];

    // 入场动画只在首次渲染时播放，后续重渲染（编辑/删除/排序）不再重播
    const isFirstRender = !container.dataset.entered;
    container.innerHTML = shortcuts.map(shortcut => `
        <div class="shortcut-item" draggable="true" data-id="${shortcut.id}" data-url="${escapeHtml(shortcut.url)}"${isFirstRender ? ' data-enter' : ''}>
            <div class="shortcut-icon"${iconStyleToBg(shortcut.iconStyle) ? ` style="${iconStyleToBg(shortcut.iconStyle)}"` : ''}>
                ${getShortcutIcon(shortcut)}
            </div>
            <span class="shortcut-name">${escapeHtml(shortcut.name)}</span>
        </div>
    `).join('');
    container.dataset.entered = '1';
    upgradeFaviconPlaceholders(container);

    container.querySelectorAll('.shortcut-item').forEach(item => {
        item.addEventListener('click', () => openShortcut(item.dataset.url));
    });
}

function openShortcut(url) {
    if (!url) return;
    // 安全防御：仅允许 http/https/mailto，拦截 javascript:/data: 等
    // （导入的配置可能绕过新增时的校验，这里兜底）
    if (!/^(https?|mailto):/i.test(url)) return;
    if (SettingsManager.get('openInNewTab')) {
        window.open(url, '_blank', 'noopener');
    } else {
        window.location.href = url;
    }
}

function renderShortcutsList() {
    const list = document.getElementById('shortcuts-list');
    const shortcuts = SettingsManager.get('shortcuts') || [];

    if (shortcuts.length === 0) {
        list.innerHTML = `<div class="setting-hint" style="text-align:center;padding:16px;">${escapeHtml(I18N.t('shortcuts.empty'))}</div>`;
        return;
    }

    list.innerHTML = shortcuts.map(shortcut => `
        <div class="shortcut-list-item" data-id="${shortcut.id}">
            <div class="shortcut-list-info">
                <div class="shortcut-list-icon"${iconStyleToBg(shortcut.iconStyle) ? ` style="${iconStyleToBg(shortcut.iconStyle)}"` : ''}>
                    ${getShortcutIcon(shortcut, true)}
                </div>
                <div class="shortcut-list-details">
                    <span class="shortcut-list-name">${escapeHtml(shortcut.name)}</span>
                    <span class="shortcut-list-url">${escapeHtml(shortcut.url)}</span>
                </div>
            </div>
            <div class="shortcut-list-actions">
                <button class="shortcut-action-btn edit-shortcut" aria-label="${escapeHtml(I18N.t('common.edit'))}" title="${escapeHtml(I18N.t('common.edit'))}">
                    ${iconHtml('square-pen')}
                </button>
                <button class="shortcut-action-btn delete-shortcut" aria-label="${escapeHtml(I18N.t('common.delete'))}" title="${escapeHtml(I18N.t('common.delete'))}">
                    ${iconHtml('trash-2')}
                </button>
            </div>
        </div>
    `).join('');
    upgradeFaviconPlaceholders(list);

    list.querySelectorAll('.edit-shortcut').forEach(btn => {
        btn.addEventListener('click', (e) => {
            e.stopPropagation();
            const id = parseInt(btn.closest('.shortcut-list-item').dataset.id);
            openEditShortcutModal(id);
        });
    });

    list.querySelectorAll('.delete-shortcut').forEach(btn => {
        btn.addEventListener('click', (e) => {
            e.stopPropagation();
            const id = parseInt(btn.closest('.shortcut-list-item').dataset.id);
            SettingsManager.removeShortcut(id);
            renderShortcuts();
            renderShortcutsList();
        });
    });
}

function getShortcutIcon(shortcut, small = false) {
    const name = shortcut.name || '?';
    const fallbackChar = name.charAt(0).toUpperCase();

    // 自定义图标（含内置 SVG 品牌 logo）：SVG 用 contain + 70% 尺寸保留留白，
    // 位图（用户上传）沿用 cover 填满
    if (shortcut.icon) {
        const tf = iconStyleToTransform(shortcut.iconStyle);
        const isSvg = shortcut.icon.toLowerCase().endsWith('.svg');
        const sizeStyle = isSvg
            ? `object-fit: contain; width: 70%; height: 70%;${tf ? ' ' + tf : ''}`
            : (tf ? tf : '');
        return `
            <img src="${escapeHtml(shortcut.icon)}"
                 alt="${escapeHtml(shortcut.name)}"
                 class="shortcut-favicon"
                 data-fallback="${escapeHtml(fallbackChar)}"${sizeStyle ? ` style="${sizeStyle}"` : ''}>
        `;
    }

    // 尝试获取 favicon，使用更可靠的 DuckDuckGo API
    let domain;
    try {
        domain = new URL(shortcut.url).hostname;
    } catch (e) {
        return `<span class="fallback-icon">${escapeHtml(fallbackChar)}</span>`;
    }

    // 无自定义图标：网络 favicon 先用首字母占位，加载成功后无缝替换为真图标。
    // 断网或慢网时图标区始终有字母，不再出现空白后字母突现
    const faviconUrl = `https://icons.duckduckgo.com/ip3/${domain}.ico`;
    return `
        <span class="fallback-icon" data-favicon="${escapeHtml(faviconUrl)}" data-name="${escapeHtml(shortcut.name)}">${escapeHtml(fallbackChar)}</span>
    `;
}

/* 图标 Fallback 处理
   ========================================= */
function initFaviconFallback() {
    document.addEventListener('error', function(e) {
        const target = e.target;
        // 提前返回：只处理快捷方式图标的加载失败（自定义图标路径；网络 favicon
        // 走字母占位+加载替换，不会产生 img error）
        if (!target || !target.classList || !target.classList.contains('shortcut-favicon')) return;
        const fallback = target.dataset.fallback || '?';
        target.style.display = 'none';
        const span = document.createElement('span');
        span.className = 'fallback-icon';
        span.textContent = fallback;
        target.parentElement.appendChild(span);
    }, true);
}

/* 字母占位的网络图标：预加载成功后无缝替换为真图标；重渲染后占位已不在
   DOM 中则放弃，由新一轮渲染重新发起 */
function upgradeFaviconPlaceholders(container) {
    container.querySelectorAll('.fallback-icon[data-favicon]').forEach((span) => {
        const img = new Image();
        img.className = 'shortcut-favicon';
        img.alt = span.dataset.name || '';
        img.addEventListener('load', () => {
            if (!span.isConnected) return;
            span.replaceWith(img);
        });
        img.src = span.dataset.favicon;
    });
}

/* =========================================
   模态框（快捷方式编辑）
   ========================================= */
function initModal() {
    const modalOverlay = document.getElementById('modal-overlay');
    const addBtn = document.getElementById('add-shortcut-btn');
    const cancelBtn = document.getElementById('modal-cancel');

    addBtn.addEventListener('click', () => {
        Frostart.state.editingShortcutId = null;
        Frostart.state.pendingIconStyle = null;
        document.getElementById('modal-title').textContent = I18N.t('modal.addShortcut');
        document.getElementById('shortcut-name').value = '';
        document.getElementById('shortcut-url').value = '';
        document.getElementById('shortcut-icon').value = '';
        clearIconPreview();
        modalOverlay.classList.add('open');
        setTimeout(() => document.getElementById('shortcut-name').focus(), 100);
    });

    cancelBtn.addEventListener('click', closeModal);

    modalOverlay.addEventListener('click', (e) => {
        if (e.target === modalOverlay) closeModal();
    });

    document.getElementById('modal-confirm').addEventListener('click', saveShortcut);

    // 图标上传：读文件 → 打开编辑器（裁切/缩放/背景）→ 写入
    const iconUploadBtn = document.getElementById('icon-upload-btn');
    const iconUploadInput = document.getElementById('icon-upload-input');
    if (iconUploadBtn && iconUploadInput) {
        iconUploadBtn.addEventListener('click', () => iconUploadInput.click());
        iconUploadInput.addEventListener('change', (e) => {
            const file = e.target.files[0];
            if (!file) return;
            iconUploadInput.value = ''; // 允许重复选同一文件
            readIconFile(file, (source, type) => {
                openIconEditor({
                    source,
                    type,
                    existingStyle: Frostart.state.pendingIconStyle,
                    onConfirm: (result) => {
                        document.getElementById('shortcut-icon').value = result.src;
                        Frostart.state.pendingIconStyle = result.iconStyle;
                        showIconPreview(result.src, result.iconStyle);
                    }
                });
            });
        });
    }
}

function showIconPreview(src, iconStyle) {
    const preview = document.getElementById('icon-preview');
    if (preview) {
        preview.style.display = 'flex';
        preview.style.backgroundImage = `url("${src}")`;
        // 预览框沿用独立背景，便于所见即所得
        if (iconStyle && iconStyle.bgEnabled) {
            preview.style.backgroundColor = (iconStyle.bgColor && iconStyle.bgColor !== 'transparent')
                ? bgColorWithOpacity(iconStyle.bgColor, iconStyle.bgOpacity) : 'transparent';
        } else {
            preview.style.backgroundColor = '';
        }
    }
}

function clearIconPreview() {
    const preview = document.getElementById('icon-preview');
    if (preview) {
        preview.style.display = 'none';
        preview.style.backgroundImage = '';
        preview.style.backgroundColor = '';
    }
}

function openEditShortcutModal(id) {
    const shortcuts = SettingsManager.get('shortcuts') || [];
    const shortcut = shortcuts.find(s => s.id === id);
    if (!shortcut) return;

    Frostart.state.editingShortcutId = id;
    Frostart.state.pendingIconStyle = shortcut.iconStyle || null;
    document.getElementById('modal-title').textContent = I18N.t('modal.editShortcut');
    document.getElementById('shortcut-name').value = shortcut.name;
    document.getElementById('shortcut-url').value = shortcut.url;
    document.getElementById('shortcut-icon').value = shortcut.icon || '';
    if (shortcut.icon) showIconPreview(shortcut.icon, shortcut.iconStyle); else clearIconPreview();
    document.getElementById('modal-overlay').classList.add('open');
}

function closeModal() {
    document.getElementById('modal-overlay').classList.remove('open');
    Frostart.state.editingShortcutId = null;
}

function saveShortcut() {
    const name = document.getElementById('shortcut-name').value.trim();
    const url = document.getElementById('shortcut-url').value.trim();
    const icon = document.getElementById('shortcut-icon').value.trim();

    if (!name || !url) {
        alert(I18N.t('alert.fillNameUrl'));
        return;
    }

    let finalUrl = url;
    if (!/^https?:\/\//i.test(url)) {
        finalUrl = 'https://' + url;
    }

    // 校验 URL 有效性
    try {
        new URL(finalUrl);
    } catch (e) {
        alert(I18N.t('alert.urlBadFormat'));
        return;
    }

    if (Frostart.state.editingShortcutId !== null) {
        SettingsManager.updateShortcut(Frostart.state.editingShortcutId, { name, url: finalUrl, icon, iconStyle: icon ? Frostart.state.pendingIconStyle : null });
    } else {
        SettingsManager.addShortcut({ name, url: finalUrl, icon, iconStyle: icon ? Frostart.state.pendingIconStyle : null });
    }

    Frostart.state.pendingIconStyle = null;
    renderShortcuts();
    renderShortcutsList();
    closeModal();
}

/* =========================================
   拖拽排序快捷方式（丝滑 FLIP）
   ========================================= */
WidgetState.draggedItem = null;
WidgetState.dragThrottle = null;

function initDragSort() {
    const container = document.getElementById('shortcuts-container');

    container.addEventListener('dragstart', (e) => {
        const item = e.target.closest('.shortcut-item');
        if (!item) return;
        WidgetState.draggedItem = item;
        // 浏览器会为被移动的元素重新应用动画规则从头重播，先摘掉 data-enter
        // 使入场动画选择器失配，避免拖拽全程每换一次位就重播一遍入场
        item.removeAttribute('data-enter');
        setTimeout(() => item.classList.add('dragging'), 0);
        e.dataTransfer.effectAllowed = 'move';
        e.dataTransfer.setData('text/plain', item.dataset.id);
    });

    container.addEventListener('dragend', () => {
        if (WidgetState.draggedItem) WidgetState.draggedItem.classList.remove('dragging');
        WidgetState.draggedItem = null;
        if (WidgetState.dragThrottle) { WidgetState.dragThrottle = null; }
    });

    container.addEventListener('dragover', (e) => {
        e.preventDefault();
        if (!WidgetState.draggedItem || WidgetState.dragThrottle) return;

        WidgetState.dragThrottle = requestAnimationFrame(() => {
            WidgetState.dragThrottle = null;
            if (!WidgetState.draggedItem) return;

            const target = e.target.closest('.shortcut-item');
            if (!target || target === WidgetState.draggedItem) return;

            const rect = target.getBoundingClientRect();
            const after = (e.clientX - rect.left) > rect.width / 2;

            // 判断是否真的需要移动（避免无效 FLIP）
            const isAlreadyAfter = WidgetState.draggedItem === target.nextSibling;
            const isAlreadyBefore = WidgetState.draggedItem === target;
            if ((after && isAlreadyAfter) || (!after && isAlreadyBefore)) return;

            // FLIP: First
            const allItems = [...container.querySelectorAll('.shortcut-item')];
            const firstRects = new Map();
            allItems.forEach(item => {
                if (item !== WidgetState.draggedItem) firstRects.set(item, item.getBoundingClientRect());
            });

            // 移动 DOM
            if (after) {
                target.parentNode.insertBefore(WidgetState.draggedItem, target.nextSibling);
            } else {
                target.parentNode.insertBefore(WidgetState.draggedItem, target);
            }

            // FLIP: Last + Invert
            allItems.forEach(item => {
                if (item === WidgetState.draggedItem) return;
                const oldRect = firstRects.get(item);
                if (!oldRect) return;
                const newRect = item.getBoundingClientRect();
                const dx = oldRect.left - newRect.left;
                const dy = oldRect.top - newRect.top;
                if (dx === 0 && dy === 0) return;

                // Invert: 瞬间偏移到旧位置
                item.style.transition = 'none';
                item.style.transform = `translate(${dx}px, ${dy}px)`;
                item.style.willChange = 'transform';
            });

            // FLIP: Play（双 rAF 确保浏览器已应用 Invert）
            requestAnimationFrame(() => {
                requestAnimationFrame(() => {
                    allItems.forEach(item => {
                        if (item === WidgetState.draggedItem) return;
                        if (item.style.transform) {
                            item.style.transition = 'transform 0.3s cubic-bezier(0.2, 0.8, 0.4, 1)';
                            item.style.transform = '';
                            const cleanup = () => {
                                item.style.transition = '';
                                item.style.willChange = '';
                                item.removeEventListener('transitionend', cleanup);
                            };
                            item.addEventListener('transitionend', cleanup);
                        }
                    });
                });
            });
        });
    });

    container.addEventListener('drop', (e) => {
        e.preventDefault();
        if (!WidgetState.draggedItem) return;

        const items = [...container.querySelectorAll('.shortcut-item')];
        const newOrder = items.map(item => parseInt(item.dataset.id));
        const shortcuts = SettingsManager.get('shortcuts') || [];

        // Q6: 按顺序收集，同 id 时只保留第一次出现的那条，避免历史数据/导入损坏导致丢项
        const seen = new Set();
        const reordered = [];
        newOrder.forEach(id => {
            if (seen.has(id)) return;
            seen.add(id);
            const s = shortcuts.find(sc => sc.id === id);
            if (s) reordered.push(s);
        });
        SettingsManager.set('shortcuts', reordered);
        renderShortcutsList();
    });
}

/* =========================================
   工具函数
   ========================================= */
function compressImage(file, maxSize, quality, callback) {
    const reader = new FileReader();
    reader.onload = (e) => {
        const img = new Image();
        img.onload = () => {
            const canvas = document.createElement('canvas');
            let { width, height } = img;

            // 等比缩放到 maxSize 以内
            if (width > height) {
                if (width > maxSize) { height = height * maxSize / width; width = maxSize; }
            } else {
                if (height > maxSize) { width = width * maxSize / height; height = maxSize; }
            }

            canvas.width = width;
            canvas.height = height;
            const ctx = canvas.getContext('2d');
            ctx.imageSmoothingEnabled = true;
            ctx.imageSmoothingQuality = 'high';
            ctx.drawImage(img, 0, 0, width, height);

            // WebP 有损压缩：quality 参数生效，体积比 PNG 小 5-10 倍。
            // 图标 256px 时体积差异不大但也不亏；壁纸 1920px 时差异显著。
            callback(canvas.toDataURL('image/webp', quality));
        };
        img.src = e.target.result;
    };
    reader.readAsDataURL(file);
}

/* =========================================
   图标文件读取（支持 SVG 原样保留）
   ========================================= */
// 读取图标文件：SVG 保持矢量（base64 data-url），栅格图压缩到 256px PNG
function readIconFile(file, callback) {
    if (!file) return;
    const isSvg = file.type === 'image/svg+xml' || /\.svg$/i.test(file.name);

    if (isSvg) {
        // SVG：原样读取文本并编码为 data-url，保留矢量
        const reader = new FileReader();
        reader.onload = (e) => {
            try {
                const text = e.target.result;
                const b64 = btoa(unescape(encodeURIComponent(text)));
                callback(`data:image/svg+xml;base64,${b64}`, 'svg');
            } catch (err) {
                showToast(I18N.t('toast.svgParseFailed'), 'error');
            }
        };
        reader.onerror = () => showToast(I18N.t('toast.readFailed'), 'error');
        reader.readAsText(file);
        return;
    }

    // 栅格图：维持 2MB 限制，压缩到 256px 提升清晰度
    if (file.size > 2 * 1024 * 1024) {
        showToast(I18N.t('toast.icon2mb'), 'error');
        return;
    }
    compressImage(file, 256, 0.9, (dataUrl) => callback(dataUrl, 'raster'));
}

/* =========================================
   图标编辑器（裁切 = 缩放 + 平移 / 独立背景）
   ========================================= */
const iconEditorState = {
    source: '',
    type: 'raster',
    scale: 1,
    offsetX: 0,
    offsetY: 0,
    customBg: false,      // 自定义底色开关
    bgColor: '#ffffff',
    bgOpacity: 100,
    onConfirm: null,
    _drag: null,          // 拖动状态
};

function initIconEditor() {
    const overlay = document.getElementById('icon-editor-overlay');
    const stage = document.getElementById('icon-editor-stage');
    const img = document.getElementById('icon-editor-img');
    const scaleSlider = document.getElementById('icon-editor-scale');
    const scaleValue = document.getElementById('icon-editor-scale-value');
    const bgColorInput = document.getElementById('icon-editor-bg-color');
    const customBgToggle = document.getElementById('icon-editor-custom-bg');
    const opacitySlider = document.getElementById('icon-editor-opacity');
    const opacityValue = document.getElementById('icon-editor-opacity-value');
    const resetBtn = document.getElementById('icon-editor-reset');
    const cancelBtn = document.getElementById('icon-editor-cancel');
    const confirmBtn = document.getElementById('icon-editor-confirm');

    if (!overlay) return;

    // 缩放滑块
    scaleSlider.addEventListener('input', () => {
        iconEditorState.scale = parseInt(scaleSlider.value) / 100;
        scaleValue.textContent = `${scaleSlider.value}%`;
        applyIconEditorTransform();
    });

    // 不透明度滑块
    opacitySlider.addEventListener('input', () => {
        iconEditorState.bgOpacity = parseInt(opacitySlider.value);
        opacityValue.textContent = `${opacitySlider.value}%`;
        applyIconEditorBg();
    });

    // 滚轮缩放
    stage.addEventListener('wheel', (e) => {
        e.preventDefault();
        const delta = e.deltaY < 0 ? 5 : -5;
        const next = Math.min(400, Math.max(50, parseInt(scaleSlider.value) + delta));
        scaleSlider.value = next;
        iconEditorState.scale = next / 100;
        scaleValue.textContent = `${next}%`;
        applyIconEditorTransform();
    }, { passive: false });

    // 拖动平移：dx/dy 换算为「舞台尺寸」的百分比（与渲染端 object-fit:contain 配合）
    const onPointerDown = (e) => {
        iconEditorState._drag = {
            startX: e.clientX,
            startY: e.clientY,
            baseX: iconEditorState.offsetX,
            baseY: iconEditorState.offsetY,
            stageW: stage.clientWidth,
            stageH: stage.clientHeight,
        };
        img.setPointerCapture && img.setPointerCapture(e.pointerId);
        stage.classList.add('dragging');
    };
    const onPointerMove = (e) => {
        const d = iconEditorState._drag;
        if (!d) return;
        const dx = (e.clientX - d.startX) / d.stageW * 100;
        const dy = (e.clientY - d.startY) / d.stageH * 100;
        // 限制偏移范围，避免图片拖出舞台
        const maxOffset = (iconEditorState.scale - 1) * 50;
        iconEditorState.offsetX = clamp(d.baseX + dx, -maxOffset, maxOffset);
        iconEditorState.offsetY = clamp(d.baseY + dy, -maxOffset, maxOffset);
        applyIconEditorTransform();
    };
    const onPointerUp = (e) => {
        if (iconEditorState._drag) {
            iconEditorState._drag = null;
            stage.classList.remove('dragging');
        }
    };

    img.addEventListener('pointerdown', onPointerDown);
    stage.addEventListener('pointermove', onPointerMove);
    stage.addEventListener('pointerup', onPointerUp);
    stage.addEventListener('pointercancel', onPointerUp);

    // 自定义底色开关
    customBgToggle.addEventListener('change', () => {
        iconEditorState.customBg = customBgToggle.checked;
        syncCustomBgControls();
        applyIconEditorBg();
    });
    // 底色选择器
    bgColorInput.addEventListener('input', () => {
        iconEditorState.bgColor = bgColorInput.value;
        applyIconEditorBg();
    });

    resetBtn.addEventListener('click', () => {
        iconEditorState.scale = 1;
        iconEditorState.offsetX = 0;
        iconEditorState.offsetY = 0;
        scaleSlider.value = 100;
        scaleValue.textContent = '100%';
        applyIconEditorTransform();
    });

    cancelBtn.addEventListener('click', closeIconEditor);

    confirmBtn.addEventListener('click', () => {
        const style = {
            scale: round(iconEditorState.scale, 3),
            offsetX: round(iconEditorState.offsetX, 3),
            offsetY: round(iconEditorState.offsetY, 3),
        };
        if (iconEditorState.customBg) {
            style.bgEnabled = true;
            style.bgColor = iconEditorState.bgColor;
            style.bgOpacity = round(iconEditorState.bgOpacity, 3);
        }
        // 如果没有任何调整，返回 null 以保持向后兼容
        const isDefault = style.scale === 1 && style.offsetX === 0
            && style.offsetY === 0 && !style.bgEnabled;
        const result = {
            src: iconEditorState.source,
            type: iconEditorState.type,
            iconStyle: isDefault ? null : style,
        };
        const cb = iconEditorState.onConfirm;
        closeIconEditor();
        if (cb) cb(result);
    });

    // 点击遮罩关闭
    overlay.addEventListener('click', (e) => {
        if (e.target === overlay) closeIconEditor();
    });
}

/* 自定义底色控件行：开关打开时显示 */
function syncCustomBgControls() {
    const controls = document.getElementById('icon-editor-custom-controls');
    if (controls) controls.style.display = iconEditorState.customBg ? '' : 'none';
}

function applyIconEditorTransform() {
    const img = document.getElementById('icon-editor-img');
    if (!img) return;
    const { scale, offsetX, offsetY } = iconEditorState;
    img.style.transform = `translate(${offsetX}%, ${offsetY}%) scale(${scale})`;
}

function applyIconEditorBg() {
    const stage = document.getElementById('icon-editor-stage');
    if (!stage) return;
    if (iconEditorState.customBg) {
        stage.style.backgroundColor = bgColorWithOpacity(iconEditorState.bgColor, iconEditorState.bgOpacity);
    } else {
        // 默认底色：还原棋盘格底纹
        stage.style.backgroundColor = '';
    }
}

// 打开图标编辑器。options: { source, type, existingStyle, onConfirm(result) }
function openIconEditor(options) {
    const overlay = document.getElementById('icon-editor-overlay');
    const img = document.getElementById('icon-editor-img');
    const scaleSlider = document.getElementById('icon-editor-scale');
    const scaleValue = document.getElementById('icon-editor-scale-value');
    const bgColorInput = document.getElementById('icon-editor-bg-color');
    const customBgToggle = document.getElementById('icon-editor-custom-bg');
    const opacitySlider = document.getElementById('icon-editor-opacity');
    const opacityValue = document.getElementById('icon-editor-opacity-value');
    if (!overlay || !img) return;

    iconEditorState.source = options.source;
    iconEditorState.type = options.type || 'raster';
    const es = options.existingStyle || {};
    iconEditorState.scale = es.scale || 1;
    iconEditorState.offsetX = es.offsetX || 0;
    iconEditorState.offsetY = es.offsetY || 0;
    iconEditorState.onConfirm = options.onConfirm || null;

    img.src = options.source;
    const scalePct = Math.round(iconEditorState.scale * 100);
    scaleSlider.value = clamp(scalePct, 50, 400);
    scaleValue.textContent = `${scaleSlider.value}%`;

    // 背景填充：开关关闭 = 用设置里的底色；存量透明档（bgColor 'transparent'）映射为自定义 + 不透明度 0
    iconEditorState.customBg = false;
    iconEditorState.bgColor = '#ffffff';
    iconEditorState.bgOpacity = 100;
    if (es.bgEnabled) {
        iconEditorState.customBg = true;
        if (es.bgColor && es.bgColor !== 'transparent') {
            iconEditorState.bgColor = es.bgColor;
            iconEditorState.bgOpacity = es.bgOpacity != null ? es.bgOpacity : 100;
        } else {
            iconEditorState.bgOpacity = 0;
        }
    }
    customBgToggle.checked = iconEditorState.customBg;
    bgColorInput.value = iconEditorState.bgColor;
    opacitySlider.value = Math.round(iconEditorState.bgOpacity);
    opacityValue.textContent = `${opacitySlider.value}%`;

    applyIconEditorTransform();
    applyIconEditorBg();
    syncCustomBgControls();

    overlay.classList.add('open');
}

function closeIconEditor() {
    const overlay = document.getElementById('icon-editor-overlay');
    if (overlay) overlay.classList.remove('open');
    iconEditorState._drag = null;
    iconEditorState.onConfirm = null;
}

/* 根据 iconStyle 生成图片内联 transform（渲染端通用） */
function iconStyleToTransform(style) {
    if (!style) return '';
    const scale = style.scale != null ? style.scale : 1;
    const ox = style.offsetX || 0;
    const oy = style.offsetY || 0;
    if (scale === 1 && ox === 0 && oy === 0) return '';
    return `transform: translate(${ox}%, ${oy}%) scale(${scale}); transform-origin: center center;`;
}

/* 颜色叠加不透明度（百分比数值）：100 或缺省返回原色，存量 iconStyle 无需迁移 */
function bgColorWithOpacity(color, opacity) {
    const pct = opacity != null ? opacity : 100;
    if (pct >= 100) return color;
    return `color-mix(in srgb, ${color} ${pct}%, transparent)`;
}

/* 根据 iconStyle 生成容器内联背景（自定义底色开关打开时覆盖全局 --icon-bg） */
function iconStyleToBg(style) {
    if (!style || !style.bgEnabled) return '';
    if (!style.bgColor || style.bgColor === 'transparent') return 'background-color: transparent !important;';
    return `background-color: ${bgColorWithOpacity(style.bgColor, style.bgOpacity)} !important;`;
}

/* 显式导出：被其他模块跨文件消费的顶层声明 */
window.closeModal = closeModal;
window.compressImage = compressImage;
window.bgColorWithOpacity = bgColorWithOpacity;
window.iconStyleToBg = iconStyleToBg;
window.iconStyleToTransform = iconStyleToTransform;
window.initContextMenu = initContextMenu;
window.initDragSort = initDragSort;
window.initFaviconFallback = initFaviconFallback;
window.initIconEditor = initIconEditor;
window.initKeyboardShortcuts = initKeyboardShortcuts;
window.initModal = initModal;
window.initSettingsSearch = initSettingsSearch;
window.initShortcuts = initShortcuts;
window.initSwitches = initSwitches;
window.initTabs = initTabs;
window.openIconEditor = openIconEditor;
window.readIconFile = readIconFile;
window.rebuildSettingsSearchIndex = rebuildSettingsSearchIndex;
window.renderShortcuts = renderShortcuts;
window.renderShortcutsList = renderShortcutsList;
window.updateSwitchUI = updateSwitchUI;
