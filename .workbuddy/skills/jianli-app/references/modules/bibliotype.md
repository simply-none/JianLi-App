# 书籍排版模块（bibliotype）

> bibliotype（C:\cod\note_npm）书籍排版工作台的桌面接入模块：**独立窗口加载的独立前端**，
> 提供 md / html / txt / docx / epub 导入、书籍级排版阅读（现代横排 / 古籍直排）、
> 内容编辑与**矢量 PDF 导出**（主进程 printToPDF 直出，补齐本 App「把书排版导出 PDF」的空位）。

## 职责

- 菜单「书籍排版」入口页：说明 + 打开 / 聚焦独立工作台窗口；
- 主进程：管理工作台窗口生命周期、`bibliotype:export-pdf` 矢量导出落盘；
- 工作台前端本体**不在本仓库**：bibliotype 仓库（`C:\cod\note_npm`）的 demo 构建产物，
  以 extraResources 形式随包分发（开发期直接指向其 dev server）。

## 关键文件

| 文件 | 说明 |
| --- | --- |
| `electron/main/module/bibliotype.ts` | 主进程：`initBibliotype()` 注册两条 IPC；工作台窗口生命周期；printToPDF 导出落盘 |
| `src/views/bibliotype/index.vue` | 入口页（说明 + 「打开书籍排版工作台」按钮） |
| `scripts/copy-bibliotype-demo.cjs` | **重建 + 拷贝** bibliotype demo 构建产物到 `electron/resources/bibliotype-demo/`（`npm run copy:demo`；不经 pnpm/turbo） |
| `electron-builder.json5` | extraResources 多一条 `bibliotype-demo`（打进安装包 `resources/`） |
| bibliotype 侧 | `C:\cod\note_npm\apps\demo\src\composables\use-export.ts` 的桌面宿主分支（检测 `window.ipcRenderer`，导出走 `bibliotype:export-pdf`）；契约文档 `docs/08-export-pdf.md`「桌面宿主通用 IPC 路由」 |

## 路由

- `/bibliotype`（`RouteNames.BIBLIOTYPE`），菜单组「效率工具」，iconMap `BookMarked`。
- 工作台窗口**不走小窗四件套**：它加载的是独立前端而非本仓库渲染代码，
  由主进程 `bibliotype:open-workspace` 直接开窗（单例，已开则聚焦）。

## 用到的 IPC 通道

| 通道 | 方向 | 说明 |
| --- | --- | --- |
| `bibliotype:open-workspace` | 渲染→主（invoke） | 打开 / 聚焦工作台窗口 → `{ success, error? }` |
| `bibliotype:workspace-info` | 渲染→主（invoke） | 工作台产物信息 → `{ entry, isFile, buildTime?, exists }`（入口页展示构建时间，排查「拷贝的是旧产物」） |
| `bibliotype:export-begin` | 渲染→主（invoke） | 开始导出会话 → `{ exportId?, error? }`（单会话槽，重开覆盖并清理旧临时目录） |
| `bibliotype:export-asset` | 渲染→主（invoke） | `{ exportId, token, dataUri }` → `{ success, error? }`；逐张接收内联图片，**收即写临时资源文件** `<temp>/<exportId>/<token>.<ext>`（主进程内存 O(1)） |
| `bibliotype:export-prepare` | 渲染→主（invoke） | `{ exportId, document(瘦身), options }` → `{ pageCount?, error? }`；`rehydrateInlineImages` 还原相对路径后缓存 `createPrintPager`（一次分页，后续分段复用） |
| `bibliotype:export-segment` | 渲染→主（invoke） | `{ exportId, from, to, filename, dir? }` → `{ success, path?, error? }`；**逐段打印独立落盘**：会话分页器 `renderPageRange` 生成只含该段页面的 HTML → 隐藏窗口 `printToPDF`（preferCSSPageSize、printBackground、margins 0）→ 写 fileCachePath |
| `bibliotype:export-run` | 渲染→主（invoke） | 单发合并兼容形态（`{ html }` / `{ document, options, segmentPages? }` → 合并单文件）；弹窗逐段模式不使用 |
| `bibliotype:export-abort` | 渲染→主（invoke） | 中止兼容通道（弹窗逐段模式由渲染端停止调用后续段） |
| `bibliotype:export-pdf` | 渲染→主（invoke） | 单发兼容形态（`{ html }` / `{ document, options }`）；大书勿用 |
| `bibliotype:workspace-info` | 渲染→主（invoke） | 工作台产物信息 → `{ entry, isFile, buildTime?, exists }`（入口页展示构建时间，排查「拷贝的是旧产物」） |

## 复用 / 集成点

- **printToPDF 模式**复用简历模块 `resume:export-pdf` 的「渲染端排版 HTML → 主进程隐藏
  窗口打印」架构，但**升级为分段多文件导出**（弹窗交互，大书可靠导出）：三处关键
  差异——① bibliotype 整本 HTML 达几十 MB，**必须临时文件 + `loadFile`**（data: URL
  装不下），用完即删；② **书档与整本 HTML 都不做「整本一次过 IPC / 一次 printToPDF」**：
  书档里同一缺字图以完整 data URI 逐处重复（整本可达数百 MB），过 contextBridge 会撞
  `Array buffer allocation failed`；整本一次 printToPDF 会撞隐藏窗口渲染上限。走会话
  协议：渲染端 `dedupeInlineImages` 把 data URI 收敛为唯一令牌（同一张图只传一次）→
  逐张 `export-asset` 上传（主进程**收即写临时资源文件**，内存 O(1)）→ `export-prepare`
  主进程缓存分页器 → **逐段 `export-segment` 独立打印落盘为 `书名_00x.pdf`**（每段
  `renderPageRange` 只含该段页面，HTML 数 MB，内存有界；不合并单文件，弹窗逐段
  显示状态与落盘路径）。③ 主进程经 vite 别名
  `bibliotype-printer`（vite.config.ts，指向 `C:\cod\note_npm\packages\exporter-pdf\dist\index.js`，
  可用 `BIBLIOTYPE_EXPORTER_ENTRY` 覆盖）直连 bibliotype 导出器构建产物——
  **打包 / 构建前 bibliotype 仓库必须已 `pnpm build`**（文件路径直连不经 npm 安装，
  绕开 monorepo `workspace:*` 依赖无法外部安装的问题）；`dedupeInlineImages` /
  `rehydrateInlineImages` / `createPrintPager` 由该包同源导出。
- 通道已在 `references/ipc-channels.md` 登记。

## 特有坑 / 注意

- ★ **改主进程 `module/bibliotype.ts` 需重启 Electron**（红线 2）。
- ★ **几十 MB 的排版 HTML 禁止走 data: URL**（loadURL 会静默失败/异常），必须临时文件
  + `loadFile`；临时文件 finally 删除。
- ★ 工作台窗口与主窗口同款 preload（contextBridge 暴露 `ipcRenderer`），
  但工作台前端**不能 import electron**（红线 1，独立前端经 preload 的桥用 IPC）。
- ★ 产物更新流程（一条龙）：bibliotype 仓库改完 → 本仓库 `npm run copy:demo`
  （**自动在 bibliotype 仓库以 `VITE_BASE_PATH=./` 重建 demo 再拷贝**，不经 pnpm/turbo，
  PATH 里没有 pnpm 也能跑）→ 重启 Electron（生产包需重新 electron-builder）。
  `BIBLIOTYPE_REPO` / `BIBLIOTYPE_DEMO_DIST` 环境变量可覆盖仓库根 / 产物目录
  （后者提供时跳过构建只拷贝）。入口页会显示已拷贝产物的**构建时间**——
  排查「改了代码没生效」先看这里是否为新批次。
  dev 期窗口加载 `VITE_BIBLIOTYPE_DEV_URL`（缺省 http://127.0.0.1:5173/），
  bibliotype 侧 `pnpm dev:demo` 热更新即可，无需拷贝。
- 未构建 demo 产物就开工作台 → loadFile 找不到 index.html，窗口白屏；copy:demo 会校验
  源目录存在 index.html 否则报错退出。
- 工作台内的 EPUB 导出仍走浏览器 `<a download>` 语义（未接宿主落盘），Electron
  默认会弹下载处理；PDF 已走 IPC 落盘不受影响。

## 2026-10-24 接入批次

- 主进程 `module/bibliotype.ts`（`bibliotype:open-workspace` / `bibliotype:export-pdf` 两条 IPC，
  挂 `runDeferredInits`）+ 入口页 + 路由 + 菜单 + iconMap `BookMarked`。
- demo 产物接入：`scripts/copy-bibliotype-demo.cjs` + `npm run copy:demo` +
  electron-builder extraResources `bibliotype-demo`。
- bibliotype 侧配套：demo 导出路由新增桌面宿主分支（检测 `window.ipcRenderer.handlePromise`，
  命中即 `bibliotype:export-pdf` 矢量直出落盘），浏览器三条链路行为不变。
