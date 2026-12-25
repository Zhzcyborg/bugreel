# BugReel — 前端测试录制器 / Frontend Test Recorder

<p>
  <img src="icons/icon128.png" width="96" height="96" alt="BugReel logo" />
</p>

一个开源的浏览器扩展：一键录制网页测试过程（操作步骤与截图、标签页录屏、网络请求、Console、JS 异常、渲染性能），在本地生成可回放、可导出的测试报告，并可一键生成给 AI 的排查提示词。

An open-source browser extension that records a web testing session in one click — user actions with screenshots, tab video, network requests, Console logs, JS errors and rendering performance — and builds a local, replayable report you can export or hand to an AI assistant.

[中文](#中文) ｜ [English](#english)

---

## 中文

### 为什么做 BugReel

测试遇到问题时，通常要截图、录屏、打开 DevTools 翻网络和控制台、再手写复现步骤。BugReel 把这些压缩成一次点击：正常操作页面，停止后报告自动生成。

### 功能

- **操作时间线**：记录点击、输入、页面跳转，附 CSS 选择器、可读描述与操作瞬间截图；密码框自动脱敏为 `••••••`。
- **标签页录屏**：同步录制当前标签页为 WebM 视频，可在报告中回放或单独导出。
- **网络请求**：方法、状态码、耗时、大小、发起位置（initiator）、请求/响应头、JSON 响应预览；按阈值高亮慢请求，标红失败请求。
- **Console 与异常**：`console.log/warn/error`、未捕获异常（含堆栈）、浏览器违规日志。
- **渲染性能**：LCP、CLS、INP、长任务、总阻塞时间、Long Animation Frames（LoAF）与关键 Performance 指标。
- **截图标注**：在截图上画框、箭头、文字并导出 PNG。
- **可自定义**：慢请求阈值（默认 1500ms）、响应预览大小（默认 4KB）、最多保留录制次数（默认 10）、默认采集项、停止后是否自动打开报告；设置持久化在本地。
- **一键交给 AI**：本地生成结构化摘要、复现步骤、关键问题与分析提示词，复制给任意 AI 助手；也可导出完整 JSON 提供全部上下文。
- **多种导出**：完整会话 JSON、HAR 1.2、独立 HTML 报告、WebM 录屏、标注 PNG。
- **完全本地**：数据只保存在浏览器自己的 IndexedDB，不上传、无统计、无广告、无远程代码。

### 界面截图

| 报告时间线 | 网络请求 |
| --- | --- |
| ![时间线](docs/screenshots/01-timeline.png) | ![网络](docs/screenshots/02-network.png) |
| **AI 分析** | **弹窗与功能** |
| ![AI 分析](docs/screenshots/03-ai-analysis.png) | ![弹窗](docs/screenshots/04-popup-and-features.png) |
| **性能** | **问题汇总** |
| ![性能](docs/screenshots/05-performance.png) | ![问题](docs/screenshots/06-issues.png) |

> 截图为 `report.html?demo=1` 渲染的演示会话，数据均为虚构（`*.example.com`、占位手机号）。

### 安装（从源码加载）

需要基于 Chromium 的浏览器，版本 **116 及以上**（Microsoft Edge / Chrome）。

1. 克隆或下载本仓库（`manifest.json` 需位于根目录）。
2. 打开 `edge://extensions`（Edge）或 `chrome://extensions`（Chrome）。
3. 开启「开发人员模式」。
4. 点击「加载解压缩的扩展」，选择本仓库根目录。
5. 如已安装商店版，请先禁用或卸载，避免冲突。

无需构建步骤：所有 JS / CSS / HTML 都是原生代码，直接加载即可。

### 使用

1. 打开要测试的页面，**关闭该标签页的 DevTools**（同一标签页不能同时被两个调试器占用）。
2. 点击工具栏的 BugReel 图标，按需调整采集项，点击「开始录制」。
3. 正常操作页面：点击、输入、跳转。
4. 再次点击图标，点击「停止并生成报告」，报告页自动打开。
5. 在报告中查看各标签页，或导出 JSON / HAR / HTML / 录屏 / 标注 PNG，或复制 AI 提示词。

录制期间浏览器顶部会出现「BugReel started debugging this browser」提示条，这是 `debugger` 权限的正常表现，停止后自动消失。

### 权限说明

| 权限 | 用途 |
| --- | --- |
| `debugger` | 仅在用户点击开始录制后附加到当前标签页，通过 DevTools Protocol 采集网络 / Console / 异常 / 性能；停止即断开 |
| `tabs` | 读取当前标签页 URL 与标题（用于报告名称、步骤与跳转记录），并打开报告页 |
| `storage` | 保存录制状态摘要与用户设置（本地 `chrome.storage`） |
| `clipboardWrite` | 用户点击「复制 AI 提示词 / 复制」时写入剪贴板 |
| `scripting` | 向被测页面注入本地性能采集脚本与操作采集脚本 |
| `tabCapture` | 录制期间捕获当前标签页视频流 |
| `offscreen` | 在 offscreen 文档中运行 `MediaRecorder`（MV3 Service Worker 无 DOM） |
| `downloads` | 用户点击导出时保存本地生成的文件 |
| `activeTab` | 用户点击扩展图标时定位当前活动标签页为录制目标 |
| `<all_urls>` | 被测页面域名不固定，用于录制任意页面、截取可见标签页截图与读取响应 |

完整理由见 [PRIVACY.md](PRIVACY.md) 与商店页。扩展未录制时不采集任何操作数据。

### 隐私与安全

- 所有会话数据（步骤、截图、视频、网络 / Console / 性能）都保存在浏览器本地 IndexedDB 中，**不会上传到任何服务器**。
- 无统计、无广告、无第三方请求、无远程代码。
- 密码输入在写入前替换为 `••••••`；`Cookie`、`Authorization`、`Set-Cookie` 等敏感请求头默认替换为 `<redacted>`，可在弹窗中显式选择保留。
- 报告页完全自包含渲染，导出 HTML 可离线打开。
- 详细隐私政策：[PRIVACY.md](PRIVACY.md) ｜ 在线版：https://bugreel-privacy.pages.dev/privacy.html

### 导出格式

| 格式 | 内容 |
| --- | --- |
| JSON | 完整会话（步骤、截图、网络、Console、异常、性能、摘要、配置） |
| HAR 1.2 | 可导入浏览器 DevTools / Charles / Fiddler |
| HTML | 独立可打开的完整报告 |
| WebM | 标签页录屏 |
| PNG | 时间线截图或带标注的截图 |
| AI Prompt | 摘要 + 复现步骤 + 关键问题 + 提示词（纯文本） |

### 目录结构

```text
manifest.json          # MV3 清单
background.js          # Service Worker：CDP 采集、会话入库、裁剪、打开报告
content/tracker.js     # 页面内操作采集（点击 / 输入 / 跳转，密码脱敏）
perf-inject.js         # 主世界性能采集（LoAF 等）
offscreen.html/.js     # 标签页录屏（MediaRecorder → IndexedDB）
lib/settings.js        # 默认设置与范围校验
lib/har.js             # HAR 1.2 导出
lib/sample.js          # 演示会话（report.html?demo=1）
popup.html/.js         # 弹窗：开始/停止、状态、高级设置
report.html/.js        # 报告页：时间线、网络、问题、性能、AI 分析、导出
icons/                 # 扩展图标
scripts/make-assets.py # 图标与商店素材生成脚本（可选，需 Pillow + Edge）
docs/screenshots/      # README 截图
store/                 # 商店上架素材（本地保留，不纳入 Git）
```

### 开发

- 无运行时依赖、无构建工具；修改后在扩展管理页点击「重新加载」即可。
- 语法检查：`node --check background.js report.js popup.js offscreen.js content/tracker.js`
- 演示数据：在扩展详情页打开 `report.html?demo=1`。
- 重新打包（zip 根目录必须是 `manifest.json`）：

  ```bash
  zip -r dist/bugreel-2.0.0.zip . \
    -x "store/*" "scripts/*" "docs/*" "dist/*" "*.md" ".gitignore" ".DS_Store" "__MACOSX/*"
  ```

- 图标与商店截图生成（可选）：`python3 scripts/make-assets.py`（需要 Pillow 与 Microsoft Edge）。

### 已知限制

- 开始录制前需关闭被测标签页的 DevTools。
- `edge://`、`chrome://`、扩展页面等内置页面不可录制。
- 录屏以标签页为单位，录制期间不要关闭被测标签页；录制中切换标签页不会录到其他标签页。
- 需要 Chromium 116+（依赖 offscreen document 与 Manifest V3 能力）。

### 贡献

欢迎提交 Issue 和 Pull Request。请在提交前确认：不包含真实用户数据，不新增远程代码，不引入数据上传逻辑。

### 许可

[MIT](LICENSE) © BugReel contributors

---

## English

### Why BugReel

When a bug appears during testing, you usually take screenshots, record your screen, open DevTools, dig through Network, copy console errors, and then hand-write reproduction steps. BugReel turns all of that into one click: use the page normally, stop recording, and the report is ready.

### Features

- **Step timeline**: every click, input and navigation with a CSS selector, readable label and a screenshot taken at that moment. Password inputs are masked as `••••••`.
- **Tab video**: records the active tab as WebM video, playable in the report or downloadable on its own.
- **Network**: method, status, duration, size, initiator, request/response headers and JSON response preview; slow requests are highlighted by threshold and failed requests are flagged.
- **Console & errors**: `console.log/warn/error`, uncaught exceptions with stack traces, and browser violation logs.
- **Web performance**: LCP, CLS, INP, long tasks, total blocking time, Long Animation Frames (LoAF) and key Performance metrics.
- **Screenshot annotation**: draw rectangles, arrows and text on screenshots and export as PNG.
- **Customizable**: slow-request threshold (1500 ms), response preview size (4 KB), max retained recordings (10), default capture options and auto-open report; settings persist locally.
- **Ready for AI**: a locally generated structured summary, reproduction steps, key issues and an analysis prompt you can paste into any AI assistant — or export the full JSON for complete context.
- **Exports**: full-session JSON, HAR 1.2, standalone HTML report, WebM video and annotated PNG.
- **Local-only**: data stays in the browser's own IndexedDB. No uploads, no analytics, no ads, no remote code.

### Screenshots

| Timeline | Network |
| --- | --- |
| ![Timeline](docs/screenshots/01-timeline.png) | ![Network](docs/screenshots/02-network.png) |
| **AI analysis** | **Popup & features** |
| ![AI analysis](docs/screenshots/03-ai-analysis.png) | ![Popup](docs/screenshots/04-popup-and-features.png) |
| **Performance** | **Issues** |
| ![Performance](docs/screenshots/05-performance.png) | ![Issues](docs/screenshots/06-issues.png) |

> Screenshots are rendered from `report.html?demo=1` with fictional demo data (`*.example.com`, placeholder phone number).

### Install (load from source)

Requires a Chromium-based browser, version **116 or later** (Microsoft Edge / Chrome).

1. Clone or download this repository (`manifest.json` must be at the repository root).
2. Open `edge://extensions` (Edge) or `chrome://extensions` (Chrome).
3. Enable **Developer mode**.
4. Click **Load unpacked** and select the repository root.
5. If a store version is installed, disable or uninstall it first to avoid conflicts.

No build step is required: all JS / CSS / HTML is plain code and loads as-is.

### Usage

1. Open the page you want to test and **close DevTools for that tab** (two debuggers cannot attach to the same tab).
2. Click the BugReel toolbar icon, adjust capture options if needed, and click **Start recording**.
3. Use the page normally: click, type, navigate.
4. Click the icon again and click **Stop & generate report**. The report tab opens automatically.
5. Review the tabs, export JSON / HAR / HTML / video / annotated PNG, or copy the AI prompt.

While recording, the browser shows a "BugReel started debugging this browser" infobar — this is the normal indicator for the `debugger` permission and disappears when recording stops.

### Permissions

| Permission | Purpose |
| --- | --- |
| `debugger` | Attaches to the recorded tab only after the user clicks Start; collects Network / Console / exceptions / Performance via the DevTools Protocol and detaches on Stop |
| `tabs` | Reads the active tab URL and title (report name, step labels, navigation steps) and opens the report tab |
| `storage` | Stores the recording status summary and user settings in local `chrome.storage` |
| `clipboardWrite` | Writes to the clipboard only when the user clicks "Copy AI prompt / Copy" |
| `scripting` | Injects the bundled performance collector and action tracker into the recorded page |
| `tabCapture` | Captures the active tab video stream while recording |
| `offscreen` | Runs `MediaRecorder` in an offscreen document (MV3 service workers have no DOM) |
| `downloads` | Saves locally generated files when the user clicks an export button |
| `activeTab` | Identifies the currently active tab as the recording target when the user invokes the extension |
| `<all_urls>` | Recorded pages have arbitrary hostnames; required to record any page, capture visible-tab screenshots and read response bodies |

See [PRIVACY.md](PRIVACY.md) for full justifications. Nothing is collected while not recording.

### Privacy & Security

- All session data (steps, screenshots, video, network / Console / performance) stays in the browser's local IndexedDB and is **never uploaded** to any server.
- No analytics, no ads, no third-party requests, no remote code.
- Password inputs are replaced with `••••••` before storage; sensitive headers such as `Cookie`, `Authorization` and `Set-Cookie` are replaced with `<redacted>` by default and can be explicitly kept in the popup.
- The report page is fully self-contained; exported HTML opens offline.
- Privacy policy: [PRIVACY.md](PRIVACY.md) ｜ Online: https://bugreel-privacy.pages.dev/privacy.html

### Export formats

| Format | Contents |
| --- | --- |
| JSON | Full session (steps, screenshots, network, console, errors, performance, summary, options) |
| HAR 1.2 | Imports into browser DevTools / Charles / Fiddler |
| HTML | Standalone report |
| WebM | Tab recording |
| PNG | Timeline screenshots or annotated screenshots |
| AI Prompt | Summary + reproduction steps + key issues + prompt (plain text) |

### Project structure

```text
manifest.json          # MV3 manifest
background.js          # Service worker: CDP capture, session storage, pruning, report opening
content/tracker.js     # In-page action tracker (clicks / inputs / navigation, password masking)
perf-inject.js         # Main-world performance collector (LoAF, etc.)
offscreen.html/.js     # Tab video recording (MediaRecorder -> IndexedDB)
lib/settings.js        # Default settings and validation
lib/har.js             # HAR 1.2 export
lib/sample.js          # Demo session (report.html?demo=1)
popup.html/.js         # Popup: start/stop, status, advanced settings
report.html/.js        # Report: timeline, network, issues, performance, AI analysis, exports
icons/                 # Extension icons
scripts/make-assets.py # Optional icon / store asset generator (Pillow + Edge)
docs/screenshots/      # README screenshots
store/                 # Store assets (kept locally, not tracked in Git)
```

### Development

- No runtime dependencies and no build tooling; edit files and click **Reload** on the extensions page.
- Syntax check: `node --check background.js report.js popup.js offscreen.js content/tracker.js`
- Demo data: open `report.html?demo=1` from the extension details page.
- Repackage (the zip root must contain `manifest.json`):

  ```bash
  zip -r dist/bugreel-2.0.0.zip . \
    -x "store/*" "scripts/*" "docs/*" "dist/*" "*.md" ".gitignore" ".DS_Store" "__MACOSX/*"
  ```

- Regenerate icons and store assets (optional): `python3 scripts/make-assets.py` (requires Pillow and Microsoft Edge).

### Known limitations

- Close DevTools on the recorded tab before starting.
- Built-in pages such as `edge://`, `chrome://` and extension pages cannot be recorded.
- Recording is per tab: keep the recorded tab open; switching tabs records only the original tab.
- Requires Chromium 116+ (offscreen document and Manifest V3 capabilities).

### Contributing

Issues and pull requests are welcome. Before submitting, make sure your change contains no real user data, adds no remote code, and introduces no data upload logic.

### License

[MIT](LICENSE) © BugReel contributors
