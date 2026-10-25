/**
 * 同步 bibliotype demo 源码到宿主「排版工作台」融合路由页
 *
 * 用途：bibliotype demo（C:\cod\note_npm\apps\demo）是唯一上源。改完 demo 后执行本脚本，
 * 把源码整体覆盖到 `src/views/bibliotypeStudio/`，并把 Electron 宿主实现写入
 * `host/index.ts`、主进程 SQLite 执行器写入 `electron/main/module/`。
 *
 * 复制规则（详见 `.workbuddy/skills/jianli-app/references/modules/bibliotype.md`）：
 * - `apps/demo/src/**` → `src/views/bibliotypeStudio/**`；
 * - 排除 `__tests__`（测试全局声明会与宿主 `vite-env.d.ts` 冲突）、`main.ts`（由 wrapper 接管）、
 *   `host/web.ts`（Web 实现，Electron 侧不需要）、`host/index.ts`（下面用 electron.ts 覆盖）；
 * - `host/electron.ts` → `host/index.ts`（宿主入口）；
 * - `apps/demo/electron/main/module/bibliotype-store.ts` → `electron/main/module/bibliotype-store.ts`。
 *
 * 环境变量（可选）：
 * - `BIBLIOTYPE_REPO`        bibliotype 仓库根（缺省取本仓库相邻目录 ..\..\note_npm）；
 * - `BIBLIOTYPE_STUDIO_DIR`  融合路由页目标目录（缺省 `src/views/bibliotypeStudio`）。
 *
 * 执行：`npm run sync:bibliotype`（目标目录整体重建，勿在副本内做不可回传的修改）
 */
const fs = require("node:fs");
const path = require("node:path");

/** 宿主项目根目录 */
const appRoot = path.resolve(__dirname, "..");

/** bibliotype 仓库根（可通过环境变量覆盖） */
const repoRoot = path.resolve(
  process.env.BIBLIOTYPE_REPO || path.join(appRoot, "../../note_npm")
);

/** demo 源码目录（复制上源） */
const demoSrc = path.join(repoRoot, "apps", "demo", "src");

/** 融合路由页目标目录（整体重建） */
const studioTarget = path.resolve(
  process.env.BIBLIOTYPE_STUDIO_DIR || path.join(appRoot, "src", "views", "bibliotypeStudio")
);

/** 主进程执行器源文件 */
const executorSrc = path.join(
  repoRoot,
  "apps",
  "demo",
  "electron",
  "main",
  "module",
  "bibliotype-store.ts"
);

/** 主进程执行器目标文件 */
const executorTarget = path.join(
  appRoot,
  "electron",
  "main",
  "module",
  "bibliotype-store.ts"
);

/** 需要排除的目录（相对 demoSrc，命中即整棵子树跳过） */
const EXCLUDED_DIRS = new Set(["__tests__"]);

/** 需要排除的文件（相对 demoSrc，使用 `/` 分隔，跨平台比较） */
const EXCLUDED_FILES = new Set(["main.ts", "host/web.ts", "host/index.ts"]);

/**
 * 去掉 Windows 扩展长度路径前缀（`\\?\` / `\\?\UNC\`）
 *
 * `fs.cpSync` 的 filter 在 Windows 上传入的是扩展路径，直接 `path.relative`
 * 会得到带前缀的结果、无法与普通路径比较。
 *
 * @param {string} targetPath 原始路径
 * @returns {string} 去掉扩展前缀后的普通路径
 */
function stripExtendedPrefix(targetPath) {
  if (targetPath.startsWith("\\\\?\\UNC\\")) {
    return `\\\\${targetPath.slice(8)}`;
  }
  if (targetPath.startsWith("\\\\?\\")) {
    return targetPath.slice(4);
  }
  return targetPath;
}

/**
 * 把绝对路径转换为相对 demoSrc 的 POSIX 风格路径
 *
 * @param {string} absolutePath 待转换的绝对路径
 * @returns {string} 相对路径（根目录返回空串，分隔符统一为 `/`）
 */
function toRelative(absolutePath) {
  return path
    .relative(demoSrc, stripExtendedPrefix(absolutePath))
    .split(path.sep)
    .join("/");
}

/**
 * 判断源路径是否应排除在复制之外
 *
 * @param {string} absolutePath 源路径（文件或目录）
 * @returns {boolean} true 表示不复制
 */
function isExcluded(absolutePath) {
  const rel = toRelative(absolutePath);
  if (rel === "") return false;
  // 目录：命中排除目录本身或其子树
  if (EXCLUDED_DIRS.has(rel) || rel.startsWith("__tests__/")) return true;
  // 文件：精确匹配排除清单
  return EXCLUDED_FILES.has(rel);
}

/**
 * 递归统计目录内文件数量
 *
 * @param {string} dir 目录绝对路径
 * @returns {number} 文件数量（目录不存在返回 0）
 */
function countFiles(dir) {
  if (!fs.existsSync(dir)) return 0;
  let total = 0;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const abs = path.join(dir, entry.name);
    total += entry.isDirectory() ? countFiles(abs) : 1;
  }
  return total;
}

/**
 * 校验上源是否完整，避免误删宿主目录
 *
 * @throws {Error} 缺少关键文件时抛出，进程退出码 1
 */
function assertSourceReady() {
  const required = [
    path.join(demoSrc, "App.vue"),
    path.join(demoSrc, "host", "electron.ts"),
    path.join(demoSrc, "styles", "base.css"),
    executorSrc,
  ];
  const missing = required.filter((file) => !fs.existsSync(file));
  if (missing.length > 0) {
    console.error("[sync:bibliotype] 上源缺少文件，已中止：");
    for (const file of missing) console.error(`  - ${file}`);
    process.exit(1);
  }
}

/**
 * 复制 demo 源码并生成宿主入口 / 主进程执行器
 */
function sync() {
  fs.rmSync(studioTarget, { recursive: true, force: true });
  fs.cpSync(demoSrc, studioTarget, {
    recursive: true,
    filter: (source) => !isExcluded(source),
  });

  // 用 Electron 宿主实现覆盖入口（demo 的 index.ts 指向 web.ts）
  fs.copyFileSync(
    path.join(demoSrc, "host", "electron.ts"),
    path.join(studioTarget, "host", "index.ts")
  );

  // 主进程执行器与渲染端 host 严格对应，双向同步
  fs.mkdirSync(path.dirname(executorTarget), { recursive: true });
  fs.copyFileSync(executorSrc, executorTarget);

  console.log(`[sync:bibliotype] ${demoSrc} -> ${studioTarget}（${countFiles(studioTarget)} 个文件）`);
  console.log(`[sync:bibliotype] ${executorSrc} -> ${executorTarget}`);
  console.log("[sync:bibliotype] 完成，重启 Electron 生效（主进程模块改动需重启）");
}

assertSourceReady();
sync();
