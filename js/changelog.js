/* =========================================
   changelog.js  —  更新日志渲染
   职责：版本数据 / 侧边栏导航 / 版本卡片渲染 / 滚动联动
   注意：MV3 默认 CSP 禁止内联 <script>，从 changelog.html 抽成外部文件。
   ========================================= */

const versions = [
    {
        version: '1.7.2', date: '2027-1-1',
        changes: [
            '新增：搜索框的搜索建议功能',
            '样式：为搜索引擎切换按钮与弹窗图标补充按压效果',
            '修复：打开新标签页时入场动画从中途开始播放的问题',
            '修复：拖拽排序快捷方式时图标反复重播入场动画的问题',
            '文档：统一介绍',
        ]
    },
    {
        version: '1.7.1', date: '2026-12-26',
        changes: [
            '这个版本的改动主要围绕着首屏的加载~也《修复了一些已知问题》',
            '重构：重建了首屏加载时序',
            '变更：界面主字体与时钟数字字体全部改为扩展内打包的本地字体',
            '新增：必应每日壁纸与网络链接壁纸的本地缓存',
            '优化：无自定义图标的快捷方式先显示首字母，站点图标加载完成后替换',
            '优化：必应壁纸每日刷新与更新检查延后到浏览器空闲时执行',
            '优化：首屏主题定值不再依赖本地缓存',
            '优化：切换主题或主题色时颜色的过渡',
            '修复：文本色拾色器拖动时颜色不跟手的问题',
            '修复：深色模式下开关滑钮变暗的问题',
            '修复：个别情况下打开新标签页快捷方式入场动画不播放的问题',
            '新增：字体子集生成脚本',
            '清理：移除字体预览的按需加载机制与 CDN 字体声明',
            '文档：AGENTS 补记首屏镜像策略与后台请求延后的工程约定',
            '清理：将截图配置导出移出仓库',
            '文档：README 结构树补齐字体资产目录并添加字体署名',
        ]
    },
    {
        version: '1.7.0', date: '2026-12-20',
        changes: [
            '这个版本的主改动为全局玻璃视觉体系的重建~包含了多个错误修复',
            '样式：玻璃边框细化为 1px 并引入边缘泛光，相应颜色令牌全部接入主题切换过渡的体系',
            '样式：为抽屉嵌套、导航、提示条等元素面补齐玻璃边框与泛光，并在深色模式下提亮',
            '样式：为浅色玻璃填充加入了冷调效果',
            '样式：Switch、Slider 与弹窗按钮一起并入了新的玻璃设计语言',
            '变更：默认毛玻璃调整为 blur 20px、saturate 180%，同时移除了浮层的滤镜倍率',
            '移除：移除饱和度设置入口',
            '新增：图标玻璃效果开关（默认开启），图标上的 backdrop-filter 改为按需生效，减少玻璃面面积以优化性能',
            '变更：开关轨道叠加内凹阴影，移除设置标签页选中态的灰色边框',
            '变更：图标设置按外观、布局、行为三个类别重新分区，同时补全了图标外观的设置项',
            '重构：重构了图标设置逻辑，图标底色统一由透明度滑块配置，图标编辑器的背景改为自定义底色开关',
            '修复：快捷方式入场动画从容器移到图标自身，修好了图标毛玻璃效果不生效和背景透明度滑块失效的问题，并清理了相应的死代码',
            '修复：快速切换主题色时的颜色跳变',
            '优化：页面通知条的模糊并入令牌',
            '规范化：所有跨文件使用的顶层声明补上显式的 window 导出',
            '文档：AGENTS 新增玻璃质感体系章节与 commit 标题书写规范',
            '文档：继续优化 README 与 PRIVACY ',
        ]
    },
    {
        version: '1.6.0', date: '2026-11-26',
        changes: [
            '新增：界面图标全部改用 Lucide 标准图标',
            '新增：新增深色基准色设置项，同时将深色模式的玻璃表面改用基准灰提亮填充以确保可读性和层级明确性',
            '变更：重建了深浅色与主题色的过渡体系，现在所有颜色的更改都统一由根层变量插值平滑驱动，拖动取色器时转为全局即时变更',
            '修复：触屏设备上点按后 hover 状态粘住不回落的问题',
            '修复：右键菜单丢失的壁纸模式选项',
            '修复：选择跨主题的配色预设后刷新页面会被覆盖成其他预设的问题',
            '优化：启动脚本全部 defer 化并提前解锁首屏',
            '优化：壁纸图片从设置备份中拆分为独立存储防止重复写入',
            '移除：移除自打包功能',
            '重构：散养的全局状态变量全部整合进 Frostart.state，并移除对函数存在性的防御检查，防止出了问题自己不知道然后再发布了（其实这种事情发生过几次，因为自用很难做那么完整的测试，这样至少安全一点）',
            '重构：首屏布局变量快路径与 applySettings 抽出共用的 applyLayoutVars',
            '清理：移除无引用的死 i18n key',
            '清理：移除无引用的死 DOM id',
            '清理：移除配置导出的占位版本字段与注释残留',
            '规范化：硬编码颜色全部归入令牌体系，新增危险色、语义色与颜文字色板',
            '规范化：主题切换窗口时长与版本级别配色也同时下沉为变量',
            '规范化：主题色板色值归一 data-color 单一来源，预览背景改由 JS 生成，不再双写',
            '文档：AGENTS 增加记忆与文档导航',
            '文档：README 重写，新增项目介绍并换上四张新截图，旧截图归档到 docs/screenshots/archive',
            '移除：发版检查清单 RELEASE_CHECKLIST.md，要点并入 AGENTS',
            '清理：AGENTS 本地路径脱敏与 PR 模板错字修正',
            '这几个版本太太太巨大了。。。也许会考虑拆一下',
        ]
    },
    {
        version: '1.5.0', date: '2026-11-6',
        changes: [
            '变更：将所有设置条目统一为左标题右控件的标准布局，也同步加宽了抽屉',
            '新增：引入 Select 下拉组件，运用在例如主题模式与壁纸模式的选择上',
            '变更：壁纸设置页并入外观页',
            '样式：整体优化了配色预设区块，放大了预览格并各自加入了各自主题色的描边，弹性选中态对勾与相应的说明 hint',
            '新增：新增网络链接壁纸模式。现在本地上传的图片与网络图片网址分别独立存储，互不覆盖',
            '变更：网络图片网址改为了通过按钮或回车提交',
            '变更：壁纸遮罩与模糊合并为共享效果区，由图片、网络链接和必应壁纸共享',
            '新增：图片壁纸清除前会弹窗二次确认',
            '变更：按照新的设计规范重新设计了数据与关于页，为导出、导入、检查更新等操作修改了右置图标按钮，更新方法说明则放入折叠条',
            '变更：设置标签页导航改为居中固定并移除横向滚动功能',
            '优化：图片与必应壁纸改为等比例预览',
            '样式：时钟字体预设改为了等宽网格排布',
            '样式：修复了壁纸预览边框与图片边缘串色的问题',
            '修复：修复了 Select 下拉与搜索浮层的毛玻璃失效的问题',
            '修复：修复了深色模式下滑块轨道不可读的问题',
            '修复：设置卡片最后一个元素底距被误清零，导致内容与分隔线贴死',
            '修复：图片网址输入框回填 雷霆 base64 编码的问题',
            '移除：移除搜索框引擎快捷切换开关',
            '移除：移除图标背景透明度滑块最左"默认"档',
        ]
    },
    {
        version: '1.4.0', date: '2026-10-22',
        changes: [
            '变更：壁纸设置页模式选择改用分段选择器',
            '变更：渐变预设改名为配色预设',
            '新增：为所有的浅色配色预设制作了相应的深色预设（共12种），并且切换逻辑改为点击时覆盖写入整套渐变与光斑颜色',
            '变更：切换深浅色模式时，匹配到预设的壁纸自动跟随为对应主题变体，而手动改过的光斑颜色将会保留',
            '变更：光斑颜色改为显式调色盘值，移除"跟随渐变"开关与"恢复默认配色"按钮',
            '变更：必应与图片壁纸改为了使用各自的独立图层，模式切换改为 opacity 交叉淡化',
            '变更：允许直接点选另一深浅模式的配色预设格子',
            '变更：新装默认主题色改为雾蓝，与默认配色预设联动',
            '变更：主题模式改名为模式，渐变壁纸改名为光斑壁纸，渐变颜色与角度同步改为背景颜色与背景渐变角度',
            '新增：手动挑选主题色时会自动关闭主题色联动并提示',
            '样式：配色预设预览格放大，并加入光斑效果',
            '修复：导入配置后壁纸设置面板未同步更新显示',
            '变更：README 改版，新增效果预览截图、徽章与在线体验章节',
        ]
    },
    {
        version: '1.3.0', date: '2026-10-3',
        changes: [
            '新增：新增了英语版本和识别系统语言的功能',
            '新增：在设置页面添加了设置搜索结果框，并优化了搜索体验',
            '新增：添加了更改渐变预设时联动主题色的功能',
            '修复：修复了快捷方式 hover 时会出现透明阴影框的Bug',
            '修复：打包清单重新添加 services.js 和 utils',
            '变更：按功能重新分区了所有设置选项，同时移除全局文本色调整和图标模糊的选项',
            '变更：时钟默认字体改为 Outfit，默认字号改为 104px，同时禁用文字选中功能',
            '变更：移除了背景光斑的动态效果',
            '样式：重新设计了壁纸设置卡',
        ]
    },
    {
        version: '1.2.0', date: '2026-7-27',
        changes: [
            '样式：阴影改为双层模型，同时加强了凹陷阴影 inset',
            '修复：补齐了全项目缺失的触屏门控（@media (hover: none) 重置块）',
            '优化：search-box 按压从 scale(0.96) 改为 scale(0.9)',
            '优化：角落颜文字入场触发从 setTimeout 改为双 requestAnimationFrame，错峰延迟移交给 CSS transition-delay',
            '清理：changelog 页内联样式里的 transition: all 改为具体属性列表',
            '新增：新增 AGENTS.md',
        ]
    },
    {
        version: '1.1.1', date: '2026-7-23',
        changes: [
            '变更：更新检查改用 GitHub Releases API，只有正式发布的 Release 才会被识别',
            '变更：发现新版本后点击按钮会跳转到对应版本的 Release 页面下载安装包',
            '变更：更新 README 的更新章节和发版检查清单以反映新的发版流程',
        ]
    },
    {
        version: '1.1.0', date: '2026-7-15',
        changes: [
            '重构：抽取工具函数到 js/utils/ 目录（数学、字符串、版本比较、色彩转换） @DragonHTDev in #2',
            '重构：合并字体加载函数，消除 core.js 和 panels.js 之间的重复代码 @DragonHTDev in #2',
            '重构：抽取公共服务层 services.js，解除模块间的循环依赖 @DragonHTDev in #2',
            '清理：项目中所有 var 替换为 let/const @DragonHTDev in #2',
            '规范化：统一所有 JS 文件的头部注释格式 @DragonHTDev in #2',
            '规范化：给所有历史 changelog 条目补上了类别前缀（新增/修复/优化/变更/重构/清理/规范化/样式/移除）',
            '变更：重写了版本号分级规则',
            '新增：CONTRIBUTING.md 补充 changelog 类别标准表',
            '新增：检测到更新时设置图标上会出现小红点提示',
        ]
    },
    {
        version: '1.0.6', date: '2026-7-14',
        changes: [
            '新增：贡献指南（CONTRIBUTING.md）及 Issue / PR 模板以规范协作流程',
            '新增：README 贡献章节补充改动分类指引',
            '新增：关于此项目卡片「贡献指南」入口',
        ]
    },    
    {
        version: '1.0.5', date: '2026-7-11',
        changes: [
            '变更：与 PhasWer 同步更新了新版的 pw-switch 并扩展了点击区域',
            '优化：统一所有小按钮的 active 交互反馈，按下回缩改为 scale(0.85)，hover 不再使用 translateY',
            '新增：标签页导航 tab-btn 添加了 hover 浮起和 active 回缩动画',
        ]
    },
    {
        version: '1.0.4', date: '2026-7-10',
        changes: [
            '优化：时钟性能——缓存 DOM 引用和日期字符串，避免每秒重复调用 toLocaleDateString 和创建 Intl 格式化器',
            '优化：缓存农历日期的 Intl.DateTimeFormat 实例',
            '优化：壁纸渲染——缓存 blob alpha 值，避免拖动滑块时 getComputedStyle 每次触发强制回流',
            '优化：escapeHtml——用字符串替换替代每次创建 DOM 元素',
            '优化：移除图标元素的永久 will-change，减少不必要的 GPU 图层开销',
        ]
    },
    {
        version: '1.0.3', date: '2026-7-7',
        changes: [
            '修复：扩展里点开 README / 隐私声明中文会乱码的问题',
            '新增：README 中补充有关浏览器兼容性的说明',
        ]
    },
    {
        version: '1.0.2', date: '2026-6-29',
        changes: [
            '修复：一堆 innerHTML 没转义的 Bug',
            '修复：上传非正方形自定义图标时被 object-fit:cover 提前裁掉的问题',
        ]
    },
    {
        version: '1.0.1', date: '2026-6-28',
        changes: [
            '修复：网页版点击下载安装包会提示需要先把插件加载到浏览器导致根本装不上的问题（我去竟然错在最逆天的地方了',
            '重构：更新检查，不再依赖 GitHub Releases，改成直接读 GitHub 上 manifest.json 的 version 字段做对比（懒是人类之光',
            '清理：一堆老版本配置迁移代码（反正一个用户都没有x',
            '新增：关于此项目卡片「项目说明（README）」入口',
        ]
    },
    {
        version: '1.0.0', date: '2026-6-25',
        changes: [
            '开香槟！！！！Frostart的第一个公开测试版！！！',
            '此版本与含有新增卡片的 PhasWer 主站 3.10.1 版本同步发布',
            '新增：更新检查功能，打开新标签页自动检查 GitHub Releases，有新版时检查更新按钮会变为发现更新（特别漂亮的按钮OwU）',
            '修复：已安装为扩展时仍显示获取项目文件以安装卡片的问题',
            '变更：安装说明和更新说明',
        ]
    },
    {
        version: '0.1.16', date: '2026-6-24',
        changes: [
            '新增：存储空间用量指示器',
            '新增：必应每日壁纸模式',
            '修复：从图片壁纸切回渐变/纯色模式时缺少淡出过渡动画的问题',
        ]
    },
    {
        version: '0.1.15', date: '2026-6-23',
        changes: [
            '变更：「恢复默认设置」移到导出和导入按钮旁边',
            '重构：用自定义弹窗替换所有原生 confirm()',
            '修复：刚进入新标签页时视觉设置会从默认闪到用户配置的 FOUC 问题',
            '修复：Toast 在 async 调用后不播放入场动画的问题',
        ]
    },
    {
        version: '0.1.14', date: '2026-6-22',
        changes: [
            '新增：下载安装包的功能',
        ]
    },
    {
        version: '0.1.13', date: '2026-6-21',
        changes: [
            '修复：字体栈写了 HarmonyOS Sans SC 却没有 @font-face 的问题',
            '新增：时钟在标签页隐藏时自动暂停的功能以节省资源',
            '优化：清理多处永久 will-change 和过度的模糊，降低 GPU 开销',
            '重构：全局变量收拢到 Frostart.state / WidgetState 命名空间以减少命名冲突',
            '新增：发版检查清单（RELEASE_CHECKLIST.md）',
        ]
    },
    {
        version: '0.1.12', date: '2026-6-20',
        changes: [
            '修复：图片压缩使用 PNG 格式导致壁纸占用存储过大的问题',
            '修复：导入配置后主题按钮重复绑定事件监听的问题',
            '修复：右键菜单「在新标签打开」未校验 URL 协议的问题',
            '修复：每次编辑快捷方式时所有图标重新播放入场动画的问题',
            '修复：拖拽排序时重复 id 会导致快捷方式丢失的问题',
            '重构：更新日志和落地页的内联脚本改为外部文件以符合 MV3 CSP 规范',
        ]
    },
    {
        version: '0.1.11', date: '2026-6-19',
        changes: [
            '新增：为开源做准备，新增 README.md 和 PRIVACY.md',
            '重构：转换工具重写为完全自包含的单文件',
            '清理：删除没人引用的 js/converter.js',
            '新增：关于卡片添加 GitHub 仓库和隐私声明的链接入口',
            '重构：内置 FROSTART_DEFAULTS 默认配置，转换工具不再依赖 settings.js',
        ]
    },
    {
        version: '0.1.10', date: '2026-6-18',
        changes: [
            '修复：时钟数字字体预览按钮全部显示为默认字体的问题',
            '变更：光斑颜色的跟随渐变从按钮改为开关',
            '修复：刚进入新标签页时壁纸会从默认色闪一下到自定义壁纸的问题',
            '修复：首次使用时默认壁纸不是晨雾蓝的问题',
            '优化：光斑颜色指示框跟随实际生效的光斑色变化',
            '变更：更新日志的 hero 区域和版本说明文案复制了 PhasWer 主站的文案',
            '变更：转换工具的背景改为默认壁纸',
        ]
    },
    {
        version: '0.1.9', date: '2026-6-17',
        changes: [
            '变更：默认快捷方式改用内置 SVG',
            '修复：about-logo 缩放方向',
            '样式：给滑块、拾色器、按钮等元素补充了阴影',
            '新增：favicon',
            '新增：采用 GPL-3.0 协议，添加 LICENSE 文件',
        ]
    },
    {
        version: '0.1.8', date: '2026-6-16',
        changes: [
            '变更：「数据」标签页改名为「数据与关于」，新增项目介绍与作者卡片',
            '样式：头像和 logo 从圆形改为圆角矩形',
            '样式：设计了新的 Frostart 图标',
        ]
    },
    {
        version: '0.1.7', date: '2026-6-15',
        changes: [
            '修复：点壁纸预设后设置不保存的问题',
            '修复：光斑颜色显示与拾色器不一致的问题',
            '修复：农历写法不标准的问题',
            '优化：搜索栏聚焦高光跟随 accent',
            '移除：打开设置时的背景变暗和模糊遮罩',
        ]
    },
    {
        version: '0.1.6', date: '2026-6-14',
        changes: [
            '变更：把角落的 Kaomoji 从 PhasWer 主站搬过来，删除原本针对各子页面的欢迎语',
            '新增：外观面板「主题色」，8 个预设 + 拾色器',
            '新增：光斑颜色可以单独控制',
        ]
    },
    {
        version: '0.1.5', date: '2026-6-13',
        changes: [
            '重构：app.js 拆分为 core / sliders / panels / widgets 四个模块',
            '重构：styles.css 拆分为 tokens / base / components / pages 四层',
            '重构：转换工具改为引用主站共享样式并跟随主题',
            '新增：更新日志（changelog.html）入口',
            '重构：转换工具的转换逻辑抽离为独立的 converter.js',
        ]
    }
];

function getVersionLevel(v) {
    const parts = v.split('.');
    if (parts[1] === '0' && parts[2] === '0') return 'major';
    if (parts[2] === '0') return 'minor';
    return 'patch';
}

function renderSidebar() {
    const sidebar = document.getElementById('sidebar');
    sidebar.innerHTML = '';
    if (!versions.length) {
        sidebar.style.display = 'none';
        return;
    }
    sidebar.style.display = '';
    let currentMajor = null;
    versions.forEach(function (v) {
        const major = v.version.split('.')[0];
        if (major !== currentMajor) {
            currentMajor = major;
            const title = document.createElement('div');
            title.className = 'sidebar-section-title';
            title.textContent = 'v' + major + '.x';
            sidebar.appendChild(title);
        }
        const item = document.createElement('div');
        item.className = 'sidebar-item';
        item.dataset.version = v.version;
        const dot = document.createElement('span');
        dot.className = 'sidebar-dot';
        dot.dataset.level = getVersionLevel(v.version);
        item.appendChild(dot);
        item.appendChild(document.createTextNode('v' + v.version));
        item.addEventListener('click', function () {
            const el = document.getElementById('v-' + v.version);
            if (el) {
                el.scrollIntoView({ behavior: 'smooth', block: 'center' });
                el.classList.add('highlight');
                setTimeout(function () { el.classList.remove('highlight'); }, 1500);
            }
        });
        sidebar.appendChild(item);
    });
}

function renderVersions() {
    const list = document.getElementById('versionList');
    list.innerHTML = '';
    if (!versions.length) {
        const empty = document.createElement('div');
        empty.className = 'version-empty';
        empty.textContent = I18N.t('changelog.empty');
        list.appendChild(empty);
        return;
    }
    versions.forEach(function (v) {
        const level = getVersionLevel(v.version);
        const card = document.createElement('div');
        card.className = 'version-card';
        card.id = 'v-' + v.version;
        card.dataset.level = level;

        const header = document.createElement('div');
        header.className = 'version-header';

        const badge = document.createElement('span');
        badge.className = 'version-badge';
        badge.textContent = 'v' + v.version;

        const date = document.createElement('span');
        date.className = 'version-date';
        date.textContent = v.date;

        header.appendChild(badge);
        header.appendChild(date);

        const inner = document.createElement('div');
        inner.className = 'version-body-inner';

        v.changes.forEach(function (desc) {
            const item = document.createElement('div');
            item.className = 'change-item';
            item.textContent = desc;
            inner.appendChild(item);
        });

        card.appendChild(header);
        card.appendChild(inner);
        list.appendChild(card);
    });
}

function initScrollSpy() {
    const sidebar = document.getElementById('sidebar');
    const items = document.querySelectorAll('.sidebar-item');
    const cards = document.querySelectorAll('.version-card');

    sidebar.addEventListener('wheel', function (e) {
        e.stopPropagation();
    }, { passive: true });

    const observer = new IntersectionObserver(function (entries) {
        entries.forEach(function (entry) {
            if (entry.isIntersecting) {
                const ver = entry.target.id.replace('v-', '');
                items.forEach(function (item) {
                    const isActive = item.dataset.version === ver;
                    item.classList.toggle('active', isActive);
                    if (isActive) {
                        item.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
                    }
                });
            }
        });
    }, { rootMargin: '-30% 0px -60% 0px' });

    cards.forEach(function (card) { observer.observe(card); });
}

// 仅在 changelog 页面（存在对应 DOM 时）执行渲染，避免在 newtab 等页面加载本文件时报错
if (document.getElementById('sidebar') && document.getElementById('versionList')) {
    renderSidebar();
    renderVersions();
    initScrollSpy();
}

// 入场动画触发：与 PhasWer 一致，window.load 后添加 .animate-in
window.addEventListener('load', function () {
    const hero = document.querySelector('.changelog-hero');
    if (hero) hero.classList.add('animate-in');
});

/* 显式导出：被其他模块跨文件消费的顶层声明 */
window.versions = versions;
