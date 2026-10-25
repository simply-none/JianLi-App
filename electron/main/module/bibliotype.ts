/**
 * 书籍排版（bibliotype）模块 - 主进程实现
 * ------------------------------------------------------------------
 * 承载 bibliotype 书籍排版工作台：独立窗口加载的前端（开发期 VITE_BIBLIOTYPE_DEV_URL
 * 指向 bibliotype 仓库 demo dev server，生产加载 extraResources 里的 demo 构建产物），
 * 以及它的矢量 PDF 导出落盘。
 *
 * IPC 通道：
 *   - bibliotype:open-workspace    渲染→主  → { success, error? }
 *       打开（或聚焦）独立排版工作台窗口；
 *
 * 矢量 PDF 导出（大书分段 + 合并）：书档里同一缺字图以完整 data URI 逐处重复
 * （import-epub 内联策略），整本书档可达数百 MB——任何「整本一次过 IPC / 一次
 * printToPDF」都会撞内存墙（contextBridge 深拷贝撞「Array buffer allocation
 * failed」、整本打印撞隐藏窗口渲染上限）。会话协议把传输与打印都拆成有界小片：
 *   ① bibliotype:export-begin → { exportId }
 *   ② bibliotype:export-asset { exportId, token, dataUri }   图片逐张上传，
 *      **收即写临时资源文件**（data URI 先去重，同图只传一次；主进程内存 O(1)）
 *   ③ bibliotype:export-run { exportId, document(瘦身), options, filename, dir?, segmentPages? }
 *      令牌 src 还原为相对资源路径 → 按页区间切分段 → **多个隐藏窗口并行
 *      printToPDF**（每段只含自己的页面，布局与渲染内存有界）→ pdf-lib 按序
 *      合并单文件 → 写 fileCachePath；逐段进度经 `bibliotype:export-progress`
 *      推送，`bibliotype:export-abort` 可中止（当前段完成后停止）。
 *   另保留 bibliotype:export-pdf 单发形态（{ html } / { document, options }）兼容
 *   旧调用，大书勿用。
 *
 * 与简历模块 renderHtmlToPdfBuffer 的差异：书籍排版整本 HTML 达几十 MB，
 * 超出 data: URL 实用上限，改走临时文件 + loadFile，用完即删。
 * printToPDF 的 margins 恒为 0：bibliotype 打印 CSS 的 @page 已声明页面尺寸、
 * 页面内边距由 .bt-page 自带（与渲染端 paged 预分页同口径）。
 */
import { BrowserWindow, app, ipcMain } from "electron";
import fs from "node:fs";
import path from "node:path";
import log from "electron-log";
import { PDFDocument } from "pdf-lib";
import { appRoot, preload } from "../variables.ts";
import { store } from "./store.ts";
import {
  createPrintPager,
  rehydrateInlineImages,
  renderPrintHtml,
  resolveBleedPx,
  type BookDocument,
  type PrintDocumentOptions,
  type PrintPager,
} from "bibliotype-printer";

/** 工作台窗口单例（已打开则聚焦，不再重复创建） */
let workspaceWin: BrowserWindow | null = null;

/** bibliotype A5 版面的兜底页尺寸（px；与 layout PAGE_SIZES.A5 一致） */
const FALLBACK_PAGE_WIDTH = 559;
const FALLBACK_PAGE_HEIGHT = 794;

/** 内联图片令牌前缀（与 bibliotype image-dedup 同款） */
const ASSET_TOKEN_PREFIX = "__bibliotype_asset_";

/** 分段页数缺省 / 上下限（每段一个隐藏窗口；段越大布局内存越高，越小进程切换越频繁） */
const DEFAULT_SEGMENT_PAGES = 500;
const MIN_SEGMENT_PAGES = 100;
const MAX_SEGMENT_PAGES = 2000;

/** 分段打印并发隐藏窗口数（每个窗口是独立渲染进程，可真并行） */
const SEGMENT_CONCURRENCY = 2;

/** 进行中的导出会话（单槽：重开覆盖旧会话并清理其临时目录） */
let exportSession: {
  id: string;
  dir: string;
  aborted: boolean;
  /** prepare 后缓存的分页器（分段导出复用，避免逐段重复分页） */
  pager: PrintPager | null;
} | null = null;

/** 清理会话临时目录（含单槽复位） */
function cleanupSession(session: { id: string; dir: string }): void {
  try {
    fs.rmSync(session.dir, { recursive: true, force: true });
  } catch {
    /* 清理失败不影响主流程 */
  }
  if (exportSession?.id === session.id) exportSession = null;
}

/** 落盘目录：入参 dir → electron-store 的 fileCachePath → 用户文档目录（与 dialog.ts 同约定） */
function resolveExportDir(dir?: string): string {
  const targetDir =
    dir || (store as { get?: (key: string) => string | undefined }).get?.("fileCachePath") ||
    app.getPath("documents");
  if (!fs.existsSync(targetDir)) fs.mkdirSync(targetDir, { recursive: true });
  return targetDir;
}

/** 解析工作台前端入口：开发期 dev server 优先，否则 demo 构建产物（extraResources / 本地 resources） */
function resolveWorkspaceEntry(): { url: string; isFile: boolean } {
  const devUrl = process.env.VITE_BIBLIOTYPE_DEV_URL;
  if (devUrl) return { url: devUrl, isFile: false };
  if (app.isPackaged) {
    return {
      url: path.join(process.resourcesPath, "bibliotype-demo", "index.html"),
      isFile: true,
    };
  }
  return {
    url: path.join(appRoot, "electron", "resources", "bibliotype-demo", "index.html"),
    isFile: true,
  };
}

/** 工作台信息（入口页展示）：前端入口与产物构建时间（用于发现「拷贝的是旧产物」） */
function workspaceInfo(): {
  entry: string;
  isFile: boolean;
  buildTime?: string;
  exists: boolean;
} {
  const entry = resolveWorkspaceEntry();
  if (!entry.isFile) return { entry: entry.url, isFile: false, exists: true };
  try {
    const stat = fs.statSync(entry.url);
    return { entry: entry.url, isFile: true, exists: true, buildTime: stat.mtime.toISOString() };
  } catch {
    return { entry: entry.url, isFile: true, exists: false };
  }
}

/** 打开（或聚焦）独立排版工作台窗口 */
function openWorkspace(): { success: boolean; error?: string } {
  try {
    if (workspaceWin !== null && !workspaceWin.isDestroyed()) {
      workspaceWin.focus();
      return { success: true };
    }
    const entry = resolveWorkspaceEntry();
    workspaceWin = new BrowserWindow({
      show: false,
      width: 1440,
      height: 900,
      autoHideMenuBar: true,
      title: "书籍排版工作台",
      webPreferences: {
        // 工作台是独立前端：只经 contextBridge 拿 ipcRenderer（与主窗口同款 preload），
        // 不开 node 集成；导出 / 落盘一律走 IPC。
        preload,
        nodeIntegration: false,
        contextIsolation: true,
        sandbox: false,
      },
    });
    workspaceWin.on("closed", () => {
      workspaceWin = null;
    });
    if (entry.isFile) {
      void workspaceWin.loadFile(entry.url);
    } else {
      void workspaceWin.loadURL(entry.url);
    }
    workspaceWin.once("ready-to-show", () => {
      workspaceWin?.show();
      workspaceWin?.maximize();
    });
    return { success: true };
  } catch (err: any) {
    return { success: false, error: err?.message || String(err) };
  }
}

/** data URI → 文件扩展名（按 mime 子类型；jpeg 归一为 jpg、svg+xml 归一为 svg） */
function dataUriExtension(dataUri: string): string {
  const subtype = /^data:image\/([a-z0-9.+-]+)[;,]/i.exec(dataUri)?.[1]?.toLowerCase() ?? "png";
  if (subtype === "jpeg") return ".jpg";
  if (subtype === "svg+xml") return ".svg";
  return `.${subtype}`;
}

/** data URI → 字节（base64 与 URL 编码两种形态都支持） */
function dataUriPayload(dataUri: string): Buffer {
  const base64At = dataUri.indexOf(";base64,");
  if (base64At >= 0) {
    return Buffer.from(dataUri.slice(base64At + ";base64,".length), "base64");
  }
  const commaAt = dataUri.indexOf(",");
  return Buffer.from(decodeURIComponent(commaAt >= 0 ? dataUri.slice(commaAt + 1) : ""), "utf8");
}

/** 打开会话：创建临时资源目录（单槽，重开覆盖并清理旧目录） */
function handleExportBegin(): { exportId?: string; error?: string } {
  try {
    if (exportSession !== null) cleanupSession(exportSession);
    const id = `bibliotype-export-${Date.now()}`;
    const dir = path.join(app.getPath("temp"), id);
    fs.mkdirSync(dir, { recursive: true });
    exportSession = { id, dir, aborted: false, pager: null };
    log.info(`[bibliotype:export-begin] 会话已创建：${id}（临时目录 ${dir}）`);
    return { exportId: id };
  } catch (err: any) {
    log.error("[bibliotype:export-begin] 创建会话失败:", err);
    return { error: err?.message || String(err) };
  }
}

/** 逐张接收内联图片：收即写临时资源文件（主进程内存 O(1)） */
function handleExportAsset(
  _event: unknown,
  params: { exportId?: string; token?: string; dataUri?: string },
): { success: boolean; error?: string } {
  try {
    if (
      exportSession === null ||
      params?.exportId !== exportSession.id ||
      typeof params.token !== "string" ||
      !params.token.startsWith(ASSET_TOKEN_PREFIX)
    ) {
      return { success: false, error: "导出会话不存在或资源令牌非法" };
    }
    const dataUri = String(params.dataUri || "");
    if (!/^data:image\//i.test(dataUri)) {
      return { success: false, error: "资源不是内联图片（data:image/…）" };
    }
    fs.writeFileSync(
      path.join(exportSession.dir, `${params.token}${dataUriExtension(dataUri)}`),
      dataUriPayload(dataUri),
    );
    return { success: true };
  } catch (err: any) {
    return { success: false, error: err?.message || String(err) };
  }
}

/** 中止进行中的导出（当前段完成后停止，不再开始新段） */
function handleExportAbort(_event: unknown, params: { exportId?: string }): { success: boolean } {
  if (exportSession !== null && (params?.exportId === undefined || params.exportId === exportSession.id)) {
    exportSession.aborted = true;
  }
  return { success: true };
}

/**
 * 准备分段导出：主进程缓存分页器（一次分页），返回总页数
 *
 * 渲染端只传书档与打印选项；后续逐段 `bibliotype:export-segment` 复用本会话的
 * 分页器与令牌还原后的书档，不再重复分页。
 */
function handleExportPrepare(
  _event: unknown,
  params: { exportId?: string; document?: BookDocument; options?: PrintDocumentOptions },
): { pageCount?: number; error?: string } {
  try {
    if (exportSession === null || params?.exportId !== exportSession.id) {
      return { error: "导出会话不存在或已过期" };
    }
    if (params?.document === undefined || typeof params.document !== "object") {
      return { error: "缺少瘦身书档（document）" };
    }
    /* 令牌 src 还原为相对资源路径（<exportId>/<token>.<ext>，相对临时根目录）；
     * rehydrate 原地修改——document 是本会话收到的私有副本 */
    rehydrateInlineImages(params.document as BookDocument, (token) => {
      for (const extension of [".png", ".jpg", ".svg", ".gif", ".webp"]) {
        if (fs.existsSync(path.join(exportSession!.dir, `${token}${extension}`))) {
          return `${exportSession!.id}/${token}${extension}`;
        }
      }
      return undefined;
    });
    exportSession.pager = createPrintPager(params.document as BookDocument, {
      ...(params.options ?? {}),
      mode: "paged",
    });
    log.info(
      `[bibliotype:export-prepare] 预分页完成：${exportSession.pager.pageCount} 页（会话 ${exportSession.id}）`,
    );
    return { pageCount: exportSession.pager.pageCount };
  } catch (err: any) {
    /* 预分页失败（书档结构 / 打印选项 / 字体资源异常）：必须回传原因，
     * 渲染端弹窗据此显示，不能静默（否则表现为「导出成功但没有文件」） */
    log.error("[bibliotype:export-prepare] 预分页失败:", err);
    return { error: err?.message || String(err) };
  }
}

/** 打印一个分段并落盘（会话分页器渲染区间子集 → 隐藏窗口 printToPDF → 写缓存目录） */
async function handleExportSegment(
  _event: unknown,
  params: {
    exportId?: string;
    from?: number;
    to?: number;
    filename?: string;
    dir?: string;
  },
): Promise<{ success: boolean; path?: string; error?: string }> {
  let tempHtmlPath: string | null = null;
  let win: BrowserWindow | null = null;
  try {
    if (exportSession === null || params?.exportId !== exportSession.id) {
      return { success: false, error: "导出会话不存在或已过期" };
    }
    const pager = exportSession.pager;
    if (pager === null || pager.mode !== "paged") {
      return { success: false, error: "尚未调用 export-prepare（缺少分页器）" };
    }
    const from = Math.max(0, Math.min(Number(params?.from) || 0, pager.pageCount - 1));
    const to = Math.max(from, Math.min(Number(params?.to) || from, pager.pageCount - 1));
    const filename = String(params?.filename || "书籍.pdf").replace(/[\\/:*?"<>|]/g, "_");

    const html = pager.renderPageRange(from, to);
    tempHtmlPath = path.join(app.getPath("temp"), `bibliotype-print-${Date.now()}.html`);
    fs.writeFileSync(tempHtmlPath, html, "utf8");

    win = new BrowserWindow({
      show: false,
      webPreferences: {
        nodeIntegration: false,
        contextIsolation: true,
        sandbox: true,
      },
    });
    await win.loadFile(tempHtmlPath);

    /* 段内打印 CSS 的 @page 已声明页面尺寸（含出血，与整本打印同口径）：
     * preferCSSPageSize 让打印引擎沿用声明，逐段物理尺寸天然一致 */
    const buffer = await win.webContents.printToPDF({
      printBackground: true,
      margins: { top: 0, bottom: 0, left: 0, right: 0 },
      preferCSSPageSize: true,
    });

    const targetDir = resolveExportDir(params?.dir);
    const fullPath = path.resolve(targetDir, filename);
    fs.writeFileSync(fullPath, buffer);
    /* 落盘后复核：printToPDF 若产出空字节，也必须报错而不是「成功」 */
    const size = fs.statSync(fullPath).size;
    if (size === 0) {
      return { success: false, error: `PDF 为空（printToPDF 未产出内容）：${fullPath}` };
    }
    log.info(`[bibliotype:export-segment] 已落盘 ${from + 1}-${to + 1} 页（${size} 字节）→ ${fullPath}`);
    return { success: true, path: fullPath };
  } catch (err: any) {
    log.error(`[bibliotype:export-segment] ${params?.from}-${params?.to} 段打印失败:`, err);
    return { success: false, error: err?.message || String(err) };
  } finally {
    if (win !== null && !win.isDestroyed()) win.destroy();
    if (tempHtmlPath !== null) removeFile(tempHtmlPath);
  }
}

/** 导出参数（会话形态） */
interface ExportRunParams {
  exportId?: string;
  /** 瘦身书档（内联图片已替换为令牌，assets 已逐张上传） */
  document?: BookDocument;
  /** 打印文档选项（layout / tokens / fontToken / features / namedStyles / 实测表 / bleed） */
  options?: PrintDocumentOptions;
  /** 期望文件名（书名.pdf） */
  filename?: string;
  /** 落盘目录（缺省 fileCachePath → 文档目录） */
  dir?: string;
  /** 分段页数（100~2000，缺省 500） */
  segmentPages?: number;
}

/** 打印一个页区间子集：独立隐藏窗口 loadFile → printToPDF → 该段 PDF Buffer */
async function printSegment(
  pager: PrintPager,
  session: { id: string; aborted: boolean },
  segmentIndex: number,
  segmentPages: number,
  width: number,
  height: number,
): Promise<Buffer> {
  const from = segmentIndex * segmentPages;
  const to = Math.min(from + segmentPages, pager.pageCount) - 1;
  const html = pager.renderPageRange(from, to);
  const tempPath = path.join(
    app.getPath("temp"),
    `bibliotype-print-${session.id}-${segmentIndex}.html`,
  );
  fs.writeFileSync(tempPath, html, "utf8");
  const win = new BrowserWindow({
    show: false,
    webPreferences: {
      // 纯静态渲染：不注入 preload、不开任何集成能力
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
    },
  });
  try {
    await win.loadFile(tempPath);
    return await win.webContents.printToPDF({
      printBackground: true,
      margins: { top: 0, bottom: 0, left: 0, right: 0 },
      pageSize: { width: width / 96, height: height / 96 }, // px → 英寸（96dpi 口径）
    });
  } finally {
    if (!win.isDestroyed()) win.destroy();
    try {
      fs.rmSync(tempPath, { force: true });
    } catch {
      /* 删除失败不影响主流程 */
    }
  }
}

/** 收敛分段页数（clamp 100~2000，非有限值回退 500） */
function resolveSegmentPages(segmentPages: number | undefined): number {
  if (typeof segmentPages !== "number" || !Number.isFinite(segmentPages)) {
    return DEFAULT_SEGMENT_PAGES;
  }
  return Math.min(MAX_SEGMENT_PAGES, Math.max(MIN_SEGMENT_PAGES, Math.round(segmentPages)));
}

/**
 * 执行矢量导出（分段 + 合并）：令牌还原 → 按页区间切分段 → 多隐藏窗口并行
 * printToPDF → pdf-lib 按序合并单文件 → 写 fileCachePath；逐段进度推送、可中止。
 * @returns 成功带 path / 失败带 error；成功后会话目录与临时文件一并清理
 */
async function handleExportRun(
  event: Electron.IpcMainInvokeEvent,
  params: ExportRunParams,
): Promise<{ success: boolean; path?: string; error?: string }> {
  try {
    if (exportSession === null || params?.exportId !== exportSession.id) {
      return { success: false, error: "导出会话不存在或已过期" };
    }
    const session = exportSession;
    if (params?.document === undefined || typeof params.document !== "object") {
      return { success: false, error: "缺少瘦身书档（document）" };
    }
    const options: PrintDocumentOptions = { ...(params.options ?? {}) };
    const layout = options.layout as { pageSize?: { width: number; height: number } } | undefined;
    const bleed = resolveBleedPx(typeof options.bleed === "number" ? options.bleed : 0);
    const width =
      typeof layout?.pageSize?.width === "number" ? layout.pageSize.width + bleed * 2 : FALLBACK_PAGE_WIDTH;
    const height =
      typeof layout?.pageSize?.height === "number" ? layout.pageSize.height + bleed * 2 : FALLBACK_PAGE_HEIGHT;
    const filename = String(params.filename || "书籍.pdf").replace(/[\\/:*?"<>|]/g, "_");
    const segmentPages = resolveSegmentPages(params.segmentPages);

    /* 令牌 src 还原为相对资源路径（<exportId>/<token>.<ext>，相对临时根目录）；
     * rehydrate 原地修改——document 是本会话收到的私有副本 */
    rehydrateInlineImages(params.document as BookDocument, (token) => {
      for (const extension of [".png", ".jpg", ".svg", ".gif", ".webp"]) {
        if (fs.existsSync(path.join(session.dir, `${token}${extension}`))) {
          return `${session.id}/${token}${extension}`;
        }
      }
      return undefined;
    });

    /* 分段分页器：恒按 paged（分段与合并依赖固定页界）；逐段打印 → pdf-lib 合并 */
    const pager = createPrintPager(params.document as BookDocument, {
      ...options,
      mode: "paged",
    });
    const totalSegments = Math.max(1, Math.ceil(pager.pageCount / segmentPages));
    const buffers: Buffer[] = new Array<Buffer>(totalSegments);
    let printed = 0;

    for (let batchStart = 0; batchStart < totalSegments; batchStart += SEGMENT_CONCURRENCY) {
      if (session.aborted) throw new Error("PDF 导出已中止");
      const batchEnd = Math.min(batchStart + SEGMENT_CONCURRENCY, totalSegments);
      /* 同批并行（每个隐藏窗口是独立渲染进程），批内全完成再进下一批 */
      const jobs: Promise<void>[] = [];
      for (let segmentIndex = batchStart; segmentIndex < batchEnd; segmentIndex += 1) {
        const job = printSegment(pager, session, segmentIndex, segmentPages, width, height).then(
          (buffer) => {
            buffers[segmentIndex] = buffer;
            printed += 1;
            /* 逐段进度推送（窗口关闭后 send 会失败，静默兜底） */
            try {
              event.sender.send("bibliotype:export-progress", {
                done: printed,
                total: totalSegments,
              });
            } catch {
              /* 推送失败不影响导出 */
            }
          },
        );
        jobs.push(job);
      }
      await Promise.all(jobs);
    }
    if (session.aborted) throw new Error("PDF 导出已中止");

    /* 合并：按段序拷贝页面（矢量内容原样保留） */
    const merged = await PDFDocument.create();
    for (const buffer of buffers) {
      const part = await PDFDocument.load(buffer);
      const pages = await merged.copyPages(part, part.getPageIndices());
      pages.forEach((page) => merged.addPage(page));
    }
    const bytes = await merged.save();

    const targetDir = resolveExportDir(params.dir);
    const fullPath = path.resolve(targetDir, filename);
    fs.writeFileSync(fullPath, bytes);
    const size = fs.statSync(fullPath).size;
    if (size === 0) {
      cleanupSession(session);
      return { success: false, error: `PDF 为空（printToPDF 未产出内容）：${fullPath}` };
    }

    /* 导出完成：清理会话目录 */
    cleanupSession(session);
    log.info(`[bibliotype:export-run] 已落盘 ${pager.pageCount} 页（${size} 字节）→ ${fullPath}`);
    return { success: true, path: fullPath };
  } catch (err: any) {
    log.error("[bibliotype:export-run] 导出失败:", err);
    if (exportSession !== null) cleanupSession(exportSession);
    return { success: false, error: err?.message || String(err) };
  }
}

/**
 * 单发矢量导出（兼容形态）：{ document, options } 主进程生成 HTML，或直接 { html }。
 * 整本一次 printToPDF——大书（千页级）会撞内存墙，请改走三步会话协议
 * （export-begin / export-asset / export-run，内部分段 + 合并）。
 */
async function handleExportPdf(
  _event: unknown,
  params: {
    document?: BookDocument;
    options?: PrintDocumentOptions;
    html?: string;
    filename?: string;
    widthPx?: number;
    heightPx?: number;
    dir?: string;
  },
): Promise<{ success: boolean; path?: string; error?: string }> {
  let tempPath: string | null = null;
  let win: BrowserWindow | null = null;
  try {
    const options: PrintDocumentOptions = { ...(params?.options ?? {}) };
    const layout = options.layout as { pageSize?: { width: number; height: number } } | undefined;
    const bleed = resolveBleedPx(typeof options.bleed === "number" ? options.bleed : 0);
    const width =
      typeof layout?.pageSize?.width === "number" ? layout.pageSize.width + bleed * 2 : (params?.widthPx ?? FALLBACK_PAGE_WIDTH);
    const height =
      typeof layout?.pageSize?.height === "number" ? layout.pageSize.height + bleed * 2 : (params?.heightPx ?? FALLBACK_PAGE_HEIGHT);

    let html: string;
    if (params?.document !== undefined && typeof params.document === "object") {
      html = renderPrintHtml(params.document, options);
    } else if (typeof params?.html === "string" && params.html !== "") {
      html = params.html;
    } else {
      return { success: false, error: "缺少导出内容（document / html 均为空）" };
    }
    if (html === "") return { success: false, error: "排版 HTML 为空" };
    const filename = String(params?.filename || "书籍.pdf").replace(/[\\/:*?"<>|]/g, "_");

    tempPath = path.join(app.getPath("temp"), `bibliotype-export-${Date.now()}.html`);
    fs.writeFileSync(tempPath, html, "utf8");

    win = new BrowserWindow({
      show: false,
      webPreferences: {
        nodeIntegration: false,
        contextIsolation: true,
        sandbox: true,
      },
    });
    await win.loadFile(tempPath);

    const buffer = await win.webContents.printToPDF({
      printBackground: true,
      margins: { top: 0, bottom: 0, left: 0, right: 0 },
      pageSize: { width: width / 96, height: height / 96 },
    });

    const targetDir = resolveExportDir(params?.dir);
    const fullPath = path.resolve(targetDir, filename);
    fs.writeFileSync(fullPath, buffer);
    const size = fs.statSync(fullPath).size;
    if (size === 0) {
      return { success: false, error: `PDF 为空（printToPDF 未产出内容）：${fullPath}` };
    }
    log.info(`[bibliotype:export-pdf] 已落盘（${size} 字节）→ ${fullPath}`);
    return { success: true, path: fullPath };
  } catch (err: any) {
    log.error("[bibliotype:export-pdf] 单发导出失败:", err);
    return { success: false, error: err?.message || String(err) };
  } finally {
    if (win !== null && !win.isDestroyed()) win.destroy();
    if (tempPath !== null) removeFile(tempPath);
  }
}

/** 删除文件（含兜底：不存在时静默） */
function removeFile(file: string): void {
  try {
    fs.rmSync(file, { force: true });
  } catch {
    /* 删除失败不影响主流程 */
  }
}

/** 注册书籍排版模块 IPC 通道 */
export function initBibliotype() {
  ipcMain.handle("bibliotype:open-workspace", () => openWorkspace());
  ipcMain.handle("bibliotype:workspace-info", () => workspaceInfo());
  /* 三步会话（大书推荐）：资源逐张落盘 + 分段并行打印 + 合并 */
  ipcMain.handle("bibliotype:export-begin", handleExportBegin);
  ipcMain.handle("bibliotype:export-asset", handleExportAsset);
  ipcMain.handle("bibliotype:export-run", handleExportRun);
  ipcMain.handle("bibliotype:export-abort", handleExportAbort);
  /* 分段多文件导出（弹窗逐段触发）：prepare 缓存分页器，segment 逐段打印落盘 */
  ipcMain.handle("bibliotype:export-prepare", handleExportPrepare);
  ipcMain.handle("bibliotype:export-segment", handleExportSegment);
  /* 单发兼容形态 */
  ipcMain.handle("bibliotype:export-pdf", handleExportPdf);
}
