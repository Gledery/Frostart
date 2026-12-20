# =========================================
# generate-font-subsets.py  —  字体子集生成工艺
# 职责：从线上字体源批量生成 css/fonts.css 引用的本地 woff2 子集
# 用法：python tools/generate-font-subsets.py（需 Python 3.10+ 与 fonttools[brotli]）
# 说明：
#   - 时钟字体：@fontsource 的 latin 静态实例 -> 仅保留 0-9 : A M P 空格
#   - 主字体 HarmonyOS Sans SC：全量 woff2 -> GB2312 一级常用字（3755 字）
#     ∪ 全部 JS 模块字符串字面量（i18n 词典 / changelog 条目 / 颜文字池 /
#     农历词表等封闭集）∪ ASCII 可打印区 ∪ 日期汉字
#   - 新增时钟字体预设、新增含新汉字的界面文案、或新增颜文字后，
#     重新运行本脚本并提交产物（详见 AGENTS.md「字体资产」）
#   - 产物提交仓库，运行时零网络请求
# =========================================
import os
import re
import subprocess
import sys
import tempfile
import urllib.request

REPO = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FONTS_DIR = os.path.join(REPO, 'fonts')
TMP = os.path.join(tempfile.gettempdir(), 'frostart-fonts-src')

# 时钟字体预设：fontsource 包名（slug）与可用字重（与 Google Fonts 在线版一致）
CLOCK_FONTS = [
    ('outfit', [400, 500]),
    ('space-grotesk', [400, 500]),
    ('unbounded', [400, 500]),
    ('orbitron', [400, 500]),
    ('major-mono-display', [400]),
    ('jetbrains-mono', [400, 500]),
    ('playfair-display', [400, 500]),
    ('dm-serif-display', [400]),
    ('dm-mono', [400, 500]),
    ('audiowide', [400]),
]
# 时钟可见字符集：空格 / 0-9 / 冒号 / A / M / P（12 小时制后缀 " AM" " PM" 用）
CLOCK_UNICODES = 'U+0020,U+0030-0039,U+003A,U+0041,U+004D,U+0050'

# 主字体：HarmonyOS Sans SC 源（npm 包内 woff2 为 TTF 的容器转换产物）
HARMONYOS_BASE = 'https://cdn.jsdelivr.net/npm/@ayahub/webfont-harmony-sans-sc@1.0.0/fonts'
HARMONYOS_WEIGHTS = [('Regular', 400), ('Medium', 500), ('Bold', 700)]

# 字符串字面量提取范围：所有含界面文案的 JS 模块
SCAN_FILES = [
    'js/i18n.js', 'js/kaomoji.js', 'js/services.js', 'js/changelog.js',
    'js/panels.js', 'js/core.js', 'js/widgets.js', 'js/sliders.js',
    'js/select.js', 'js/settings.js', 'js/packager.js',
]

# 日期/星期由 Intl 按运行时 locale 生成，不在字符串字面量里，显式补齐
EXTRA_CHARS = '年月日星期一二三四五六日·'


def download(url, dst):
    os.makedirs(os.path.dirname(dst), exist_ok=True)
    if os.path.exists(dst) and os.path.getsize(dst) > 0:
        return dst
    print(f'download {os.path.basename(dst)} ...')
    urllib.request.urlretrieve(url, dst)
    return dst


def extract_string_chars(path):
    """提取 JS 文件中所有单/双引号字符串字面量的字符（模板字符串不在词典内，跳过）"""
    with open(path, encoding='utf-8') as f:
        text = f.read()
    chars = set()
    for m in re.finditer(r"'((?:\\.|[^'\\])*)'|\"((?:\\.|[^\"\\])*)\"", text):
        s = m.group(1) if m.group(1) is not None else m.group(2)
        s = s.replace("\\'", "'").replace('\\"', '"').replace('\\n', '\n').replace('\\t', '\t')
        chars.update(s)
    return chars


def gb2312_level1():
    """GB2312 一级常用字（3755 字，按拼音频率排序），标准字符集无需外源文件"""
    chars = set()
    for hi in range(0xB0, 0xD8):
        for lo in range(0xA1, 0xFF):
            try:
                chars.add(bytes([hi, lo]).decode('gb2312'))
            except UnicodeDecodeError:
                pass
    return chars


def build_main_charset():
    chars = set()
    for rel in SCAN_FILES:
        chars |= extract_string_chars(os.path.join(REPO, rel))
    chars |= gb2312_level1()
    chars |= set(EXTRA_CHARS)
    chars |= {chr(c) for c in range(0x20, 0x7F)}  # ASCII 可打印区
    chars.discard('\n')
    chars.discard('\t')
    return chars


def subset(src, dst, text_file=None, unicodes=None):
    cmd = [sys.executable, '-m', 'fontTools.subset', src,
           f'--output-file={dst}', '--flavor=woff2', '--layout-features=*']
    if text_file:
        cmd.append(f'--text-file={text_file}')
    if unicodes:
        cmd.append(f'--unicodes={unicodes}')
    r = subprocess.run(cmd, capture_output=True, text=True)
    if r.returncode != 0:
        print('FAIL', os.path.basename(dst), (r.stderr or '')[-400:])
        return 0
    return os.path.getsize(dst)


def main():
    os.makedirs(FONTS_DIR, exist_ok=True)
    os.makedirs(TMP, exist_ok=True)
    total = 0

    # 时钟字体子集
    for slug, weights in CLOCK_FONTS:
        for w in weights:
            src = download(
                f'https://cdn.jsdelivr.net/npm/@fontsource/{slug}@5/files/{slug}-latin-{w}-normal.woff2',
                os.path.join(TMP, f'{slug}-latin-{w}-normal.woff2'))
            dst = os.path.join(FONTS_DIR, f'{slug}-{w}.woff2')
            size = subset(src, dst, unicodes=CLOCK_UNICODES)
            total += size
            print(f'OK  {slug}-{w}.woff2  {size} B')

    # 主字体子集（GB2312 一级常用字 + 全部界面文案封闭集）
    charset_path = os.path.join(TMP, 'main-charset.txt')
    with open(charset_path, 'w', encoding='utf-8') as f:
        f.write(''.join(sorted(build_main_charset())))
    n_chars = len(open(charset_path, encoding='utf-8').read())
    print(f'main charset: {n_chars} chars')
    for name, w in HARMONYOS_WEIGHTS:
        src = download(f'{HARMONYOS_BASE}/HarmonyOS_Sans_SC_{name}.woff2',
                       os.path.join(TMP, f'HarmonyOS_Sans_SC_{name}.woff2'))
        dst = os.path.join(FONTS_DIR, f'harmonyos-sans-sc-{w}.woff2')
        size = subset(src, dst, text_file=charset_path)
        total += size
        print(f'OK  harmonyos-sans-sc-{w}.woff2  {size} B')

    print(f'TOTAL {total} B')


if __name__ == '__main__':
    main()
