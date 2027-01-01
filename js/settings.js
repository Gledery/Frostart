/* =========================================
   settings.js  —  设置存储与同步
   职责：SettingsManager 单例——chrome.storage.local 读写 / localStorage 镜像与降级备份 /
         导入导出 / 快捷方式增删改 / 重置
   加载顺序：changelog.js 之后、services.js 之前加载（VERSION 取自 changelog.js 的 versions）
   ========================================= */
const SettingsManager = {
    // 从 changelog.js 的 versions 数组取最新版本号，避免多处硬编码不同步
    get VERSION() {
        if (typeof versions !== 'undefined' && versions[0] && versions[0].version) {
            return versions[0].version;
        }
        return '0.0.0';
    },
    STORAGE_KEY: 'frostartSettings',
    BACKUP_KEY: 'frostartSettings_backup',
    // 壁纸图片独立备份键：备份本体只存轻设置，图片仅在变化时刷新此键
    BACKUP_IMG_KEY: 'frostartSettings_backup_img',
    
    defaultSettings: {
        // 界面语言：auto=跟随浏览器，也可手动指定 zh/en
        lang: 'auto',
        theme: 'auto',
        // 自定义主题色：默认雾蓝 #5f96f2（默认晨雾蓝渐变在光斑联动下的派生色）；
        // 空字符串则回退主题自带 accent（浅色#5b6ee1 / 深色#7c8aef）
        accentColor: '#5f96f2',
        // 深色基准色：空字符串则使用 tokens.css 的默认基准灰
        darkBaseColor: '',
        // 角落颜文字开关
        kaomoji: true,
        blur: 20,
        opacity: 100,
        iconSize: 72,
        borderRadius: 24,
        // 图标玻璃效果开关：开启时图标背景叠加 backdrop-filter 与泛光
        iconGlass: true,
        iconBgOpacity: 70,
        shortcutGap: 24,
        shortcutNameSize: 13,
        searchHeight: 58,
        searchRadius: 9999,
        customFont: '',
        clockFont: 'Outfit',
        clockColor: '',
        dateColor: '',
        shortcutNameColor: '',
        searchTextColor: '',
        searchPlaceholderColor: '',
        clockSize: 100,
        searchWidth: 650,
        contentPosition: 18,
        iconMaxWidth: 960,
        iconMaxWidthUnit: 'px',
        timeFormat: 24,
        showSeconds: false,
        showWeek: true,
        showLunar: false,
        wallpaperMode: 'gradient',
        wallpaperImage: '',
        wallpaperUrl: '',
        urlWallpaperData: '',
        wallpaperColor: '#e6eef7',
        wallpaperMask: 20,
        wallpaperBlur: 0,
        // 必应每日壁纸：缓存的当日图片 URL / 图片数据 / 日期 / 标题 / 版权（直连官方接口，按天刷新）
        bingWallpaperUrl: '',
        bingWallpaperData: '',
        bingWallpaperDate: '',
        bingWallpaperTitle: '',
        bingWallpaperCopyright: '',
        gradientColor1: '#e8eef7',
        gradientColor2: '#dde6f5',
        gradientAngle: 135,
        // 光斑颜色：调色盘值，预设整套写入或手动自定义（默认取晨雾蓝浅色变体的烘焙色）
        blobColor1: '#5a93e2',
        blobColor2: '#5f96f2',
        linkAccentToBlob: true,
        searchEngine: 'google',
        // 已加入搜索框快捷切换的引擎 key 列表（仅这些会出现在 engine-popup 里）
        pinnedEngines: ['google', 'bing', 'baidu', 'duckduckgo'],
        customEngines: [],
        searchInNewTab: false,
        openInNewTab: true,
        searchSuggestions: true,
        shortcuts: [
            { id: 1, name: 'Google', url: 'https://www.google.com', icon: 'icons/search-engine/google.svg' },
            { id: 2, name: 'YouTube', url: 'https://www.youtube.com', icon: 'icons/search-engine/youtube.svg' },
            { id: 3, name: 'GitHub', url: 'https://github.com', icon: 'icons/search-engine/github.svg' },
            { id: 4, name: 'Bilibili', url: 'https://www.bilibili.com', icon: 'icons/search-engine/bilibili.svg' }
        ]
    },

    settings: null,
    lastSaveTime: null,
    _saveTimer: null,
    _SAVE_DEBOUNCE: 300,
    // 图片独立备份键的当前内容，用于 _persist 判断是否需要刷新
    _backedUpImage: '',

    async load() {
        return new Promise((resolve) => {
            try {
                if (typeof chrome !== 'undefined' && chrome.storage) {
                    chrome.storage.local.get([this.STORAGE_KEY, this.BACKUP_KEY, this.BACKUP_IMG_KEY], (result) => {
                        this.settings = this._loadWithFallback(result[this.STORAGE_KEY], result[this.BACKUP_KEY], result[this.BACKUP_IMG_KEY]);
                        // 以存储中图片备份键的实际内容为准（首次安装没有此键，首次保存时补写）
                        this._backedUpImage = result[this.BACKUP_IMG_KEY] || '';
                        // 同步缓存到 localStorage，供下次首屏无闪烁加载
                        this._cacheToLocalStorage();
                        resolve(this.settings);
                    });
                } else {
                    const stored = localStorage.getItem(this.STORAGE_KEY);
                    const backup = localStorage.getItem(this.BACKUP_KEY);
                    const backupImg = localStorage.getItem(this.BACKUP_IMG_KEY) || '';
                    this.settings = this._loadWithFallback(stored ? JSON.parse(stored) : null, backup ? JSON.parse(backup) : null, backupImg);
                    this._backedUpImage = backupImg;
                    resolve(this.settings);
                }
            } catch (e) {
                console.error('Settings load error:', e);
                this.settings = { ...this.defaultSettings };
                resolve(this.settings);
            }
        });
    },

    /* 同步加载：从 localStorage 快速读取，消除首屏从默认值到用户配置的闪烁。
       仅用于 DOMContentLoaded 时抢先应用视觉设置；随后 load() 的 chrome.storage
       回调会做权威校正。localStorage 无缓存时返回 null。 */
    loadSync() {
        try {
            const raw = localStorage.getItem(this.STORAGE_KEY);
            if (!raw) return null;
            const data = JSON.parse(raw);
            if (!data || typeof data !== 'object' || Array.isArray(data)) return null;
            const settings = { ...this.defaultSettings, ...this._migrateSettings(data) };
            // 镜像按体积设计不缓存壁纸图片与图源数据；首屏图源从 frostartWpCache 补水
            // （它是首屏壁纸的既定载体，applyWallpaper 每次运行都保持其最新），
            // 使首屏 applyWallpaper 能正常绘制对应图层、回写缓存不丢图
            try {
                const wp = JSON.parse(localStorage.getItem('frostartWpCache') || 'null');
                const imageField = settings.wallpaperMode === 'image' ? 'wallpaperImage'
                    : settings.wallpaperMode === 'bing' ? 'bingWallpaperData'
                    : settings.wallpaperMode === 'url' ? 'urlWallpaperData' : '';
                if (wp && wp.image && imageField) settings[imageField] = wp.image;
            } catch (e) { /* 缓存损坏按无图处理 */ }
            this.settings = settings;
            return settings;
        } catch (e) {
            return null;
        }
    },

    /* 把当前 settings 写入 localStorage 作为首屏快速缓存。
       剔除 wallpaperImage / bingWallpaperData / urlWallpaperData 三个大字段：
       镜像的消费者（core.js 首屏变量 / page-theme / i18n）都只用小设置，壁纸图源
       首屏由 frostartWpCache 独立键负责（loadSync 时再补水回来），
       避免每次保存同步序列化几百 KB 到几 MB 的图片文本 */
    _cacheToLocalStorage() {
        try {
            const { wallpaperImage, bingWallpaperData, urlWallpaperData, ...light } = this.settings;
            localStorage.setItem(this.STORAGE_KEY, JSON.stringify(light));
        } catch (e) { /* 放弃缓存 */ }
    },

    _loadWithFallback(primary, backup, backupImg) {
        const validate = (data) => {
            return data && typeof data === 'object' && !Array.isArray(data);
        };

        if (validate(primary)) {
            return { ...this.defaultSettings, ...this._migrateSettings(primary) };
        }
        if (validate(backup)) {
            console.warn('Using backup settings');
            // 备份本体只存轻设置，图片从独立键合并回来（旧全量备份自带图片字段时不覆盖）
            if (backupImg) backup.wallpaperImage = backupImg;
            return { ...this.defaultSettings, ...this._migrateSettings(backup) };
        }
        return { ...this.defaultSettings };
    },

    // 上个版本及更早的存储数据可能未经清洗（安装后从未触发保存），读取时统一迁移
    _migrateSettings(settings) {
        // 已下线的设置项：全局文本色、图标单独模糊度、渐变预设模式标签、引擎快捷切换开关、饱和度，清理存量/导入数据中的死键
        delete settings.globalTextColor;
        delete settings.iconBlur;
        delete settings.gradientPreset;
        delete settings.engineQuickSwitch;
        delete settings.saturation;
        // 图标背景透明度已取消最左"默认"档：存量 -1 转为原默认外观（85%）
        if (settings.iconBgOpacity === -1) settings.iconBgOpacity = 85;
        // 光斑改为显式调色盘值：旧数据中的空值（派生态）按当时的壁纸底色烘焙一次
        if (!settings.blobColor1 || !settings.blobColor2) {
            const derive = (hex, shift) => rgbTripletToHex(hexToBlobRgb(hex, shift));
            const isSolid = settings.wallpaperMode === 'solid';
            const base = isSolid ? (settings.wallpaperColor || '#e6eef7') : (settings.gradientColor1 || '#e8eef7');
            const base2 = isSolid ? (settings.wallpaperColor || '#e6eef7') : (settings.gradientColor2 || '#dde6f5');
            if (!settings.blobColor1) settings.blobColor1 = derive(base, 0);
            if (!settings.blobColor2) settings.blobColor2 = isSolid ? derive(base2, 40) : derive(base2, 0);
        }
        settings.version = this.VERSION;
        return settings;
    },

    // 防抖保存：连续 set()（如点击预设会连续改 3 个字段）时，
    // 每次调用重置计时器，最后一次变更后 _SAVE_DEBOUNCE 毫秒才真正写盘。
    // 这样既避免高频写盘，又保证最终状态一定被持久化。
    async save() {
        return new Promise((resolve) => {
            if (this._saveTimer) clearTimeout(this._saveTimer);
            this._saveTimer = setTimeout(() => {
                this._saveTimer = null;
                this._persist().then(resolve);
            }, this._SAVE_DEBOUNCE);
        });
    },

    // 立即写盘（绕过防抖），用于导入/重置等必须立即生效的场景
    async saveNow() {
        if (this._saveTimer) {
            clearTimeout(this._saveTimer);
            this._saveTimer = null;
        }
        return this._persist();
    },

    async _persist() {
        return new Promise((resolve) => {
            try {
                this.settings.version = this.VERSION;
                // 备份与镜像同为轻设置：三个壁纸图源大字段可重新抓取（必应自动刷新、
                // 网络图保留 URL 在线加载），图片本体走独立键增量更新
                const { wallpaperImage, bingWallpaperData, urlWallpaperData, ...light } = this.settings;
                const img = wallpaperImage || '';

                if (typeof chrome !== 'undefined' && chrome.storage) {
                    // 备份只存轻设置；图片进独立键且仅在变化时刷新，
                    // 避免每次保存把几 MB 的 base64 序列化两遍
                    const writes = {
                        [this.STORAGE_KEY]: this.settings,
                        [this.BACKUP_KEY]: light
                    };
                    if (img !== this._backedUpImage) {
                        writes[this.BACKUP_IMG_KEY] = img;
                        this._backedUpImage = img;
                    }
                    chrome.storage.local.set(writes, () => {
                        this.lastSaveTime = Date.now();
                        resolve();
                    });
                    // 同步写入 localStorage 作为首屏快速缓存
                    this._cacheToLocalStorage();
                } else {
                    localStorage.setItem(this.STORAGE_KEY, JSON.stringify(this.settings));
                    localStorage.setItem(this.BACKUP_KEY, JSON.stringify(light));
                    if (img !== this._backedUpImage) {
                        localStorage.setItem(this.BACKUP_IMG_KEY, img);
                        this._backedUpImage = img;
                    }
                    this.lastSaveTime = Date.now();
                    resolve();
                }
            } catch (e) {
                console.error('Settings save error:', e);
                if (e.name === 'QuotaExceededError') {
                    // localStorage 满了：先清掉体积最大的图片备份再重试写主键
                    try {
                        localStorage.removeItem(this.BACKUP_IMG_KEY);
                        this._backedUpImage = '';
                        localStorage.setItem(this.STORAGE_KEY, JSON.stringify(this.settings));
                        this.lastSaveTime = Date.now();
                    } catch (e2) {
                        console.error('Storage full, cannot save:', e2);
                    }
                }
                resolve();
            }
        });
    },

    get(key) {
        return this.settings[key];
    },

    set(key, value) {
        this.settings[key] = value;
        this.save();
    },

    getAll() {
        return this.settings;
    },

    export() {
        const exportData = {
            exportDate: new Date().toISOString().split('T')[0],
            settings: this.settings
        };
        const blob = new Blob([JSON.stringify(exportData, null, 2)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `Frostart-config-${exportData.exportDate}.json`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
    },

    async import(file) {
        return new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = (e) => {
                try {
                    const data = JSON.parse(e.target.result);
                    const imported = data.settings || data;
                    // 智能合并：保留默认值作为基础，用导入数据覆盖；迁移会清理已下线的死键
                    this.settings = { ...this.defaultSettings, ...this._migrateSettings({ ...imported }) };
                    this.saveNow();
                    resolve(this.settings);
                } catch (err) {
                    reject(new Error(I18N.t('error.configFormat')));
                }
            };
            reader.onerror = () => reject(new Error(I18N.t('error.readFailed')));
            reader.readAsText(file);
        });
    },

    addShortcut(shortcut) {
        const newId = this.settings.shortcuts.length > 0
            ? Math.max(...this.settings.shortcuts.map(s => s.id)) + 1
            : 1;
        this.settings.shortcuts.push({ ...shortcut, id: newId });
        this.save();
        return newId;
    },

    updateShortcut(id, updates) {
        const index = this.settings.shortcuts.findIndex(s => s.id === id);
        if (index !== -1) {
            this.settings.shortcuts[index] = { ...this.settings.shortcuts[index], ...updates };
            this.save();
        }
    },

    removeShortcut(id) {
        this.settings.shortcuts = this.settings.shortcuts.filter(s => s.id !== id);
        this.save();
    },

    async reset() {
        this.settings = JSON.parse(JSON.stringify(this.defaultSettings));
        await this.saveNow();
    }
};

window.SettingsManager = SettingsManager;
