# BugReel — 前端测试录制器 · 隐私政策

生效日期：2026-12-25 ｜ 适用版本：2.0.0 及以上 ｜ 发布者：zhanghuizhe ｜ 联系邮箱：zhzcyborg@gmail.com

## 中文

### 1. 概述
BugReel（以下简称"本扩展"）是一款本地运行的网页测试录制工具。本扩展的全部录制、分析与报告功能均在你本机浏览器内完成，**不向任何服务器上传、出售或共享你的数据**，也不内置统计、广告或远程代码。

### 2. 我们收集什么
**我们不收集任何个人信息。** 本扩展没有自建服务器，也不调用任何第三方接口；使用过程中不会向外部发送网页内容、网络请求、截图、录屏或操作记录。

### 3. 仅保存在本机浏览器中的数据
在你主动开始录制后，以下数据仅写入本机浏览器的扩展存储（IndexedDB 数据库 `bugreel` 与 `chrome.storage.session`），不会离开你的设备：

| 数据 | 用途 | 保存位置 |
| --- | --- | --- |
| 操作步骤、选择器、时间戳、页面 URL/标题 | 生成复现时间线 | 本机 IndexedDB `sessions` |
| 操作瞬间的页面截图 | 时间线缩略图、截图标注 | 本机 IndexedDB `blobs` |
| 标签页录屏（WebM 视频） | 报告内回放与导出 | 本机 IndexedDB `blobs` |
| 网络请求元数据、请求/响应头、前 4KB 响应文本 | 网络排错与 HAR 导出 | 本机 IndexedDB `sessions` |
| Console 消息、JS 异常、性能指标 | 问题定位与性能分析 | 本机 IndexedDB `sessions` |
| 录制状态与上次结果摘要 | 弹窗显示与"查看上次报告" | `chrome.storage.session`（关闭浏览器即清除） |
| 偏好设置（慢请求阈值、响应预览大小、保留次数等） | 记住你的缺省值 | 本机 `chrome.storage.local`（键 `settings`） |

默认脱敏：
- 密码输入框中的内容在采集时固定替换为 `••••••`，不写入存储。
- `Cookie`、`Authorization`、`Set-Cookie` 等敏感请求头 / 响应头在写入会话前默认替换为 `<redacted>`。
- 仅当你在弹窗中主动勾选"保留 Cookie / Authorization 请求头"时，原始请求头才会保存在本机会话中；即便如此也不会上传。

### 4. 权限用途
本扩展申请的权限仅用于实现录制与报告功能：`debugger`（仅在你点击开始录制后附加到当前标签页，通过 DevTools Protocol 采集网络 / Console / 异常 / 性能，停止即断开）、`tabs`、`storage`、`clipboardWrite`、`scripting`、`tabCapture`、`offscreen`、`downloads`、`activeTab` 及全站宿主权限 `<all_urls>`（用于对任意被测页面截图、注入本地采集脚本与读取响应；页面加载时注入的操作采集脚本仅在录制期间收集点击/输入，未录制时不采集）。逐条说明见商店页与 `PERMISSION_JUSTIFICATIONS.md`。

### 5. 数据共享与第三方
我们**不共享、不出售、不转让**任何数据。本扩展不包含第三方 SDK、分析工具、广告或远程代码；报告页 `report.html` 及导出的 HTML 均为离线文件，不会主动发起网络请求。

### 6. 数据保留与删除
- 录制数据保存在本机浏览器中，直到你主动删除：关闭报告页不会自动删除会话；你可以在浏览器中清除本扩展的数据，或直接卸载扩展，卸载即删除全部本地数据。
- 导出的文件（JSON / HAR / WebM / 独立 HTML）由你自行保存与分享，其安全由你控制。分享前请自行检查是否包含敏感信息（例如保留的请求头、录屏中的业务数据）。

### 7. 儿童隐私
本扩展面向开发者与测试人员，不面向 13 岁以下儿童，也不会有意收集儿童信息。

### 8. 政策变更
如本政策发生重大变化，我们会更新本页面的生效日期与内容，并在扩展更新说明中标注。

### 9. 联系我们
如对本政策有疑问，请联系：zhzcyborg@gmail.com。

---

## English

**Effective date:** 2026-12-25 ｜ **Applies to:** BugReel v2.0.0+ ｜ **Publisher:** zhanghuizhe ｜ **Contact:** zhzcyborg@gmail.com

### 1. Overview
BugReel ("the extension") is a locally running web-session recording tool for testing and debugging. All recording, analysis and reporting happen inside your browser. We do not upload, sell or share your data, and the extension contains no analytics, ads or remote code.

### 2. What we collect
**We do not collect any personal data.** The extension has no backend server and calls no third-party APIs. It does not transmit page content, network requests, screenshots, video or interaction logs off your device.

### 3. Data stored locally on your device only
Only after you explicitly start a recording, the following is written to your browser's local extension storage (IndexedDB database `bugreel` and `chrome.storage.session`) and never leaves your device:
- Action steps, selectors, timestamps and page URL/title → reproduction timeline.
- Screenshots taken at action moments → timeline thumbnails and annotation.
- Tab video recording (WebM) → in-report playback and export.
- Network metadata, request/response headers and up to 4 KB of text response bodies → network debugging and HAR export.
- Console messages, uncaught exceptions and performance metrics → issue and performance analysis.
- Recording status and last-result summary in `chrome.storage.session` (cleared when the browser closes).
- Preferences such as slow-request threshold, response preview size and max retained recordings in `chrome.storage.local` (key `settings`).

Redaction by default:
- Password inputs are replaced with `••••••` at capture time and are never stored.
- Sensitive headers such as `Cookie`, `Authorization` and `Set-Cookie` are replaced with `<redacted>` before being stored.
- Only if you explicitly enable "keep Cookie / Authorization headers" in the popup will raw headers be kept in the local session; they are still never uploaded.

### 4. Permissions
Permissions are used solely to provide recording and reporting: `debugger` (attaches to the active tab only after you click Start, collects Network/Console/exceptions/Performance via the DevTools Protocol, and detaches on Stop), `tabs`, `storage`, `clipboardWrite`, `scripting`, `tabCapture`, `offscreen`, `downloads`, `activeTab`, and `<all_urls>` host permissions (required to capture screenshots of any recorded page, inject the bundled local tracker/performance scripts and read response bodies; the tracker injected on page load collects click/input events only while recording is active). See `PERMISSION_JUSTIFICATIONS.md` for details.

### 5. Sharing and third parties
We do not share, sell or transfer any data. The extension includes no third-party SDKs, analytics, ads or remote code. The report page and exported standalone HTML are offline files and make no network requests.

### 6. Retention and deletion
Recordings stay in your local browser until you delete them. You can clear the extension's data in your browser or uninstall the extension — uninstalling removes all locally stored data. Exported files (JSON / HAR / WebM / standalone HTML) are controlled by you; review them for sensitive information before sharing.

### 7. Children's privacy
The extension is intended for developers and testers, not for children under 13, and does not knowingly collect information from children.

### 8. Changes
If this policy changes materially, we will update the effective date and content on this page and note it in the extension release notes.

### 9. Contact
Questions about this policy: zhzcyborg@gmail.com.
