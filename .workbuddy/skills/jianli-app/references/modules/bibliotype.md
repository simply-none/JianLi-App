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
- 独立窗口形态加载的是 demo **构建产物**：其中 EPUB / 文本导出仍走浏览器 `<a download>`
  语义（Electron 默认弹下载处理）；PDF 已走 IPC 落盘不受影响。
- **融合路由页形态**已按宿主判别式分流（见下节「导出分流」）。

## 融合路由页形态（2026-10-25 接入批次）

> 在原有「独立窗口 + 构建产物」形态之外，新增**源码级融合**形态：bibliotype demo 的
> Vue 源码直接复制进本仓库，作为主窗口内的普通路由页 `/bibliotypeStudio` 运行。
> 两种形态并存，互不影响：独立窗口（`/bibliotype` 入口 → `bibliotype:open-workspace`）
> 仍加载 demo 构建产物；融合路由页加载本仓库内的源码副本。

### 职责与定位

- 主窗口路由页「排版工作台」：完整的书籍导入 / 排版 / 编辑 / 导出能力，原生嵌入主窗口。
- 优点：与主窗口共享 preload、主题、路由与窗口生命周期；改代码即生效（dev 热更新）。
- 约束：demo 源码是**单一上源**——改动只在 `C:\cod\note_npm\apps\demo` 进行，再同步过来；
  禁止在本仓库副本里做「不可回传」的独立修改。

### 同步命令（推荐入口）

改完 demo 源码后，在本仓库执行：

```bash
npm run sync:bibliotype                        # 只复制源码（demo 侧没动 @bibliotype/* 包时够用）
npm run sync:bibliotype -- --pack              # 上游 pnpm build + pack 全部依赖包，再复制源码
npm run sync:bibliotype -- --pack --no-build   # 复用已有 dist，跳过 turbo 构建
```

两档模式的分界：**上游只改 demo 的 `.vue` / 业务代码 → 只复制源码；上游动了 `packages/**`
的导出、签名或新增子路径 → 必须 `--pack`**。否则宿主 `node_modules/@bibliotype` 里的 `.d.ts`
还是旧的，构建时会冒出一堆「类型不匹配 / 没有导出成员」的报错（2026-11 就是这么炸的）。

`--pack` 的完整链路：turbo 增量 `pnpm build` → 17 个包逐个 `pnpm pack` 到
`vendor/bibliotype/`（固定文件名）→ 删 `package-lock.json` 里旧的 @bibliotype 记录 →
删 `node_modules/@bibliotype` 后 `npm install` → 复制源码。整轮约 1~2 分钟（命中 turbo 缓存更快）。

脚本 `scripts/sync-bibliotype-studio.cjs` 会整体重建 `src/views/bibliotypeStudio/`，
并同步主进程 `electron/main/module/bibliotype-store.ts`，复制规则同下一节的映射表：

- 自动排除 `__tests__`、`main.ts`、`host/web.ts`；
- 自动用 `host/electron.ts` 覆盖生成 `host/index.ts`；
- 上源缺少 `App.vue` / `host/electron.ts` / `styles/base.css` / 执行器时中止（避免误删宿主目录）；
- 结束时写 `src/views/bibliotypeStudio/.sync-manifest.json`（已 gitignore）：上游 commit + 各包版本
  与 tarball 名，供构建前校验比对。

目录位置可覆盖（仓库换了位置也能用）：

| 环境变量 | 缺省值 | 说明 |
| --- | --- | --- |
| `BIBLIOTYPE_REPO` | 本仓库相邻目录 `..\..\note_npm` | bibliotype 仓库根 |
| `BIBLIOTYPE_STUDIO_DIR` | `src/views/bibliotypeStudio` | 融合路由页目标目录 |

```bash
set BIBLIOTYPE_REPO=D:\code\bibliotype && npm run sync:bibliotype
```

> 目标目录是**整体重建**：不要在其中做不可回传的修改，所有改动回到 demo 侧再做。

### 构建前校验（2026-11 新增）

`npm run build` 第一步是 `npm run check:bibliotype`：拿清单里记录的上游 commit 与 `note_npm`
当前 HEAD 比对，并检查 `packages` / `apps/demo/src` 是否有未提交改动。不一致就直接打印
「宿主快照已落后，请先执行 npm run sync:bibliotype -- --pack」并退出，不再让你在十几条 TS
报错里找根因。找不到上游仓库（只 clone 了宿主）或还没有清单时只警告、不阻塞；
临时跳过：`BIBLIOTYPE_SKIP_CHECK=1 npm run build`。

配套：`src/views/bibliotypeStudio` 已从主 `tsconfig.json` 的 `include` 中 `exclude`，
宿主的 `vue-tsc --noEmit` 不再检查这份第三方快照；需要验证快照自身类型时执行
`npm run typecheck:studio`（独立 `tsconfig.studio.json`）。

### 复制映射（`apps/demo` → 本仓库）

| demo 侧 | 本仓库侧 | 说明 |
| --- | --- | --- |
| `apps/demo/src/**` | `src/views/bibliotypeStudio/**` | 整体复制，**排除 `__tests__`**（测试全局声明会与宿主冲突） |
| `apps/demo/src/main.ts` | 不复制 | 由 wrapper 接管挂载 |
| `apps/demo/src/host/web.ts` | 不复制 | Web 宿主实现，Electron 侧不需要 |
| `apps/demo/src/host/electron.ts` | `src/views/bibliotypeStudio/host/index.ts` | **用 Electron 实现覆盖 index 入口**（demo 里 `index.ts` 原本只 `export * from './web.js'`） |
| `apps/demo/src/styles/{base,skins,scrollbars,interaction}.css` | 同名复制 | 由 wrapper 以 `?inline` 引入，见「样式隔离」 |
| `apps/demo/electron/main/module/bibliotype-store.ts` | `electron/main/module/bibliotype-store.ts` | 主进程 SQLite 执行器，**双向同步** |

### 依赖安装

- demo 用 npm workspace 协议（`workspace:*`），本仓库无法直接装。
- 现方案：`npm run sync:bibliotype -- --pack` 在 note_npm 侧 `pnpm pack` 出全部
  `@bibliotype/*` tarball 到 `vendor/bibliotype/`（`vendor/*` 已 gitignore，不入库），
  本仓库 `package.json` 用 `file:vendor/bibliotype/bibliotype-<包名>.tgz` 安装。
- **固定文件名，不带版本号**：bibliotype 用日期版本（YY.M.D-rc.N），带版本号的 tgz 会让
  `package-lock.json` 的 integrity 把内容钉死在旧包上，且每次重打包都要改 17 行 `file:` 依赖。
- 必须 vendor 的 17 个包（含传递依赖）：adapter-indexeddb / adapter-sqlite / annotation /
  classical / core / editor / exporter-epub / exporter-pdf / fonts / import / import-docx /
  import-epub / layout / page-flip / reader / typography-cjk / vue。
  漏掉 `page-flip`（`@bibliotype/vue` 依赖）或 `typography-cjk`（`layout` 依赖）会让 npm
  回退去 registry 找包，直接装失败。
- `@bibliotype/fonts` 发布包依赖里含未转换的 `workspace:*`，必须一并本地安装，否则
  npm 报 `EUNSUPPORTEDPROTOCOL`。
- `tsconfig.json` 的 `moduleResolution` 必须为 `Bundler`（`Node` 不认
  `@bibliotype/classical/editor` 这类 exports 子路径）。
- 待 bibliotype 正式发版后，把 `file:` 依赖换回 registry 版本。

### 存储布局

| 项 | 位置 | 说明 |
| --- | --- | --- |
| 书库 / 书档 / 样式快照 / 样式预设 / 全文字典 | `fileCachePath/jianli-app-bibliotype.db`（缺省 `文档目录`） | 与主库 `db.sqlite` 同目录；SQLite 五表；WAL + `busy_timeout` 5000 + `serialize()` |
| 偏好小数据 | `localStorage`，键统一 `bt:` 前缀 | 经 `host.storageKey()` 加前缀，避免与宿主键冲突 |
| 导出落盘 | `fileCachePath`（`export-buffer-to-cache` / `export-text-to-cache`） | 与宿主其他导出行为一致 |

库文件位置由 `electron/main/index.ts` 的 `initBibliotypeStore({ dir, fileName })` 指定：
`dir = store.get('fileCachePath') || app.getPath('documents')`，`fileName = 'jianli-app-bibliotype.db'`，
与 newSql / backup 的 `getCachePath()` 同规则。demo 侧缺省仍是 `userData/bibliotype.db`。

样式设置（`SQLiteStyleStore`）复用既有 `settings` 表做小载荷 KV，**不新增表、不升
`SQLITE_SCHEMA_VERSION`**；键沿用 `bt-style:snapshot:<scope>` / `bt-style:presets`。

### 导出分流（`host.isDesktop` 判别式）

demo 侧 `src/host/types.ts` 增加 `isDesktop`，`host/web.ts` 恒 `false`、`host/electron.ts`
恒 `true`；`use-export.ts` 与 `BookInfoDialog.vue` 只读这一个判别式，不写
`window.electronPdf` / `ipcRenderer` 探针分支。复制到本仓库后 `host/index.ts` =
`host/electron.ts`，即恒走桌面链路。

| 能力 | 桌面（本仓库） | Web（demo 直开） |
| --- | --- | --- |
| EPUB / 书库 zip | `host.downloadBytes` → `export-buffer-to-cache`（`sendSync`）落 `fileCachePath`，提示带绝对路径 | Blob + `a[download]` |
| DC / CNMARC 文本 | `host.downloadText` → `export-text-to-cache`，提示带绝对路径 | Blob + `a[download]` |
| PDF | 恒矢量：优先 `window.electronPdf` 桥（单文件经 `host.downloadBytes` 落盘）；否则 `bibliotype:export-*` 分段会话逐段落盘；会话 begin / asset / prepare 任一步失败**自动回退** `bibliotype:export-pdf` 整本单发；两者皆无或皆失败 → 明确报错 | `pdfExportMode` 分流：应用内逐段光栅 / 打印对话框 |

`host.downloadBytes` / `downloadText` 返回 `{ ok, path?, error? }`：失败原因与落盘路径
都会进消息条（`export-*-to-cache` 的 `{ success, path, message }` 由 `invokeSync` 归一）。

> ★ 参数顺序固定 `downloadText(text, filename, mime?)`。历史上 `BookInfoDialog.vue` 写反
> （把文件名当正文），Electron 侧表现为 `path.resolve` 失败且被静默吞掉——「导出不生效」的
> 直接原因之一。

> ★ **桌面 PDF 的头号坑：Vue 响应式对象不能过 contextBridge**。Electron 44 实测：
> contextBridge 在「渲染端 → preload 函数参数」这层结构化克隆里支持 `Map` / `Set`，
> 但 `ref` / `reactive` 值（Proxy）会直接抛 `An object could not be cloned.`，且异常
> 发生在渲染端——preload 里的 `toCloneable` 消毒**来不及执行**。书档未改动节点、
> 打印选项的 `features` / `namedStyles` 都来自 `ref`，所以 `use-export.ts` 的桌面 runner
> 在发送前统一 `toPlainPayload` 深拷贝去代理（Map 仍为 Map）。

桌面 PDF 的另外两条硬约束（防「提示成功但没文件」）：

1. 主进程每次落盘后 `statSync` 复核，**0 字节即判失败**（`handleExportSegment` /
   `handleExportRun` / `handleExportPdf` 一致）；
2. 分段弹窗只在**至少一段为「已完成」**时才显示「全部分段导出完成」；`segments` 为空
   必须显示红色错误并附宿主返回的原因。

主进程导出全程写 `electron-log`（`%APPDATA%\jianli-app\logs\main.log`）：
`[bibliotype:export-begin]` / `prepare` / `segment` / `run` / `export-pdf` 的页数、
落盘绝对路径与失败堆栈都在里面；「无文件」先看这四类行有没有出现、停在哪一步。

### `bibliotype:sql-*` 通道契约

渲染端 `SqliteDriver` 实现 → IPC → 主进程执行器（`bibliotype-store.ts`）。**全部异步**，
BLOB 双向统一 `Uint8Array`（渲染）↔ `Buffer`（主进程）。

| 通道 | 方向 | 参数 | 返回 |
| --- | --- | --- | --- |
| `bibliotype:sql-exec` | 渲染→主（invoke） | `{ sql }` | 无（DDL / PRAGMA 专用，**不带 params**） |
| `bibliotype:sql-run` | 渲染→主（invoke） | `{ sql, params? }` | `{ changes }` |
| `bibliotype:sql-get` | 渲染→主（invoke） | `{ sql, params? }` | 单行对象 / `null` |
| `bibliotype:sql-all` | 渲染→主（invoke） | `{ sql, params? }` | 行对象数组 |
| `bibliotype:sql-tx-begin` / `-commit` / `-rollback` | 渲染→主（invoke） | 无 | 无 |

- 主进程**无 schema、无业务逻辑**：建表与迁移由渲染端 `@bibliotype/adapter-sqlite` 的
  `ensureSchema` 经 `sql-exec` 执行，执行器只做语句转发。
- **事务是单槽**（`BEGIN IMMEDIATE / COMMIT / ROLLBACK`，不传 `txId`）：嵌套事务直接报错；
  悬挂事务 **30s 自动回滚**（渲染端崩溃时不会把库永久锁在写事务里）。
- 不经 preload 封装，渲染端用 `window.ipcRenderer.handlePromise` 直连（与独立窗口导出一致）。

### 样式隔离（wrapper 方案）

demo 的 4 个全局 CSS 会污染宿主主窗口，故不全局引入：

1. `src/views/bibliotypeStudio.vue` 用 `?inline` 导入 `base / skins / scrollbars / interaction`；
2. 挂载时注入 `<style id="bt-studio-global-style">`；卸载时移除；
3. 同时保存并还原 `<html>` 的 `data-skin / data-density / data-motion / data-scrollbar / data-night`
   与 `meta[theme-color]`，保证离开页面后宿主主题回到原状；
4. `@bibliotype/vue/style.css` 与 `App` 是静态引入（组件级样式，不污染全局）。

### 与独立窗口并存

- `/bibliotype`（独立窗口入口）与 `/bibliotypeStudio`（融合路由页）是两个独立入口，
  菜单「效率工具」下并列。
- 两者共享同一个 `bibliotype.db`（同 userData）——数据互通，但**不要同时打开同一本书
  做写操作**（SQLite 单 Writer，虽 WAL 允许并发读，写仍串行）。
- 独立窗口那份是构建产物，融合这份是源码副本，改完 demo 代码需各走各的更新路径：
  产物走 `npm run copy:demo`，源码走复制映射。

### 特有坑 / 注意

- ★ 复制时**必须排除 `__tests__`**，否则 demo 测试里的 `window.ipcRenderer` 全局声明会与
  宿主 `vite-env.d.ts` 冲突（TS2687 / TS2717）。
- ★ demo 侧访问 `window.ipcRenderer` 一律用局部接口 + `as unknown as` 断言，**不要在源码
  里 `declare global`**（会污染宿主类型，同一坑第 2 次出现）。
- ★ 改 `electron/main/module/bibliotype-store.ts` 需重启 Electron（红线 2）。
- ★ 复制后先跑 `npm run typecheck:studio` 验证快照类型；不要用 `npm run build`（耗时过长，见验证规则）。
- ★ 上游改过 `packages/**` 却只跑 `npm run sync:bibliotype`（不加 `--pack`）：宿主会拿到旧 `.d.ts`，
  轻则构建类型报错（现在会被 `check:bibliotype` 提前拦住），重则运行时报
  `xxx is not a function`（如 `applyPageBoundaries`）。
- ★ `vendor/*` 是 gitignore 的：新克隆、清理 vendor 后必须 `npm run sync:bibliotype -- --pack`
  才能装依赖，否则 `npm install` 直接找不到 `file:` 目标。

### 实机验证清单（J5）

启动 Electron 后逐项确认：

- [ ] `fileCachePath/jianli-app-bibliotype.db` 生成，且含五表（`*.db-wal` / `*.db-shm` 同时在）；
- [ ] 导入一本书 → 关闭重开 → 书目仍在（书库表写入生效）；
- [ ] 阅读进度 / 书签保存 → 重开恢复；
- [ ] 样式设置修改 → 重开保持（`SQLiteStyleStore` 落库）；
- [ ] EPUB 导出与 DC / CNMARC 文本导出落 `fileCachePath`，提示文案带绝对路径；
- [ ] PDF 导出走 `bibliotype:export-*` 会话，分段文件落盘（`书名_00x.pdf`），弹窗每段显示绝对路径；
      会话失败时自动回退整本单发，仍能落盘一个 `书名.pdf`；
- [ ] 若 PDF 仍无文件：看 `%APPDATA%\jianli-app\logs\main.log` 是否出现
      `[bibliotype:export-begin]`，据此判断是「没进主进程（渲染端 contextBridge 报
      An object could not be cloned.）」还是「prepare / segment 失败（日志带堆栈）」；
- [ ] DevTools → Application → Local Storage 里偏好键全部带 `bt:` 前缀；
- [ ] 离开 `/bibliotypeStudio` 后，`<html>` 的 `data-*` 与 `meta[theme-color]` 恢复，
      `<style id="bt-studio-global-style">` 已移除（宿主主题无残留）。

## 2026-10-24 接入批次

- 主进程 `module/bibliotype.ts`（`bibliotype:open-workspace` / `bibliotype:export-pdf` 两条 IPC，
  挂 `runDeferredInits`）+ 入口页 + 路由 + 菜单 + iconMap `BookMarked`。
- demo 产物接入：`scripts/copy-bibliotype-demo.cjs` + `npm run copy:demo` +
  electron-builder extraResources `bibliotype-demo`。
- bibliotype 侧配套：demo 导出路由新增桌面宿主分支（检测 `window.ipcRenderer.handlePromise`，
  命中即 `bibliotype:export-pdf` 矢量直出落盘），浏览器三条链路行为不变。
