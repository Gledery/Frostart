# 贡献指南

**非常欢迎各位劳斯们贡献代码！！！** 不管是修 bug加功能还是改文档都很感谢 w

下面是一些约定，主要是为了协作的时候少踩坑、少返工

---

## 提 PR 的流程

1. Fork 本仓库，从 `main` 切一条分支
2. 改动并自测：纯逻辑可直接打开 `newtab.html` 验证；扩展功能需在 `chrome://extensions/` 重新加载验证
3. 提交 PR，写清楚改了什么

> [!TIP]
> 做大改动前先提 Issue 对一下方向，避免和维护者正在迭代的内容撞车

## 提交信息

一个 commit 只做一件事，不要把修 bug 和加功能混在一起

**格式：`类别: 简述`**，类别与 changelog 同表（见下方"Changelog 与版本号"）：

```
新增：必应壁纸标题显示
修复：搜索框在某些分辨率下被遮挡
优化：缓存 DOM 引用，减少重复查询
重构：抽离工具函数到 js/utils/
样式：调整设置面板的间距
文档：更新 CONTRIBUTING 的提交规范
```


## 代码风格

这个项目没有用 lint 工具，但请尽量遵守以下约定：

### JavaScript

- 大括号不换行：

  ```javascript
  if (ok) {
      doSomething();
  }
  ```

- 函数 / 变量用 `camelCase`，常量用 `UPPER_SNAKE_CASE`
- 可变状态收拢在 `Frostart.state`，不要新增裸全局变量
- 每个模块文件顶部写职责注释块（参考 [core.js](./js/core.js) 顶部格式），写明职责与加载顺序
- 复杂逻辑写注释，简单代码不用写

### CSS

- 颜色、圆角、间距、时长等可以从 [tokens.css](./css/tokens.css) 取变量，最好看看有没有已经存在的可以继续使用的变量
- 设计令牌统一放在 `tokens.css`，设置抽屉与控件放 `settings.css`，面板内容区块放 `panels.css`，主屏组件与全局兜底放 `components.css`（最后加载，响应式等覆盖规则依赖这一点），页面专属放 `pages.css`
- 自定义属性用 `--kebab-case`

### 不要做的事

- **不要**引入框架或构建工具，保持原生是有意的决定
- **不要**改动 `newtab.html` 里 `<script>` 的加载顺序，除非确认不破坏依赖链
- **不要**在 PR 里夹带与改动无关的格式化变更

## Changelog 与版本号

提交信息和 changelog 条目使用同一组类别：

| 类别 | 含义 |
|------|------|
| **新增** | 新功能、新文件 |
| **修复** | Bug 修复 |
| **优化** | 性能或体验提升 |
| **变更** | 对已有行为或外观的修改 |
| **重构** | 代码结构调整，不改变行为 |
| **清理** | 删除无用代码或文件 |
| **规范化** | 统一格式或规范 |
| **样式** | 纯视觉设计调整 |
| **移除** | 移除功能或元素 |
| **文档** | README、CONTRIBUTING 等文档改动 |

其他规则：

- 改动涉及用户可感知的变化时，在 PR 里注明即可，维护者负责更新 `js/changelog.js` 和版本号
- changelog 条目格式为「类别：简述」，句末不加句号
- 发版 commit 统一用「更新：发布X.Y.Z」（不带 v 前缀），「更新」仅限发版 commit 使用，不作为 changelog 条目类别

> [!WARNING]
> 不要自行修改 `manifest.json` 的 version，它会被所有用户识别为正式更新；开发版 / 预览版的完整版本请在 Issue 或 PR 里说明

## 反馈

- 在 [Issues](https://github.com/Gledery/frostart/issues) 提问
- 或者 B 站私信：[灰鸢 Gledery](https://space.bilibili.com/3461577804089941)

---

感谢你读到这里，一起帮助 Frostart 無限進步吧 (。・ω・。)
