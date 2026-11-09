/**
 * 同步 bibliotype demo 源码到宿主「排版工作台」融合路由页
 *
 * 用途：bibliotype demo（C:\cod\note_npm\apps\demo）是唯一上源。改完 demo 后执行本脚本，
 * 把源码整体覆盖到 `src/views/bibliotypeStudio/`，并把 Electron 宿主实现写入
 * `host/index.ts`、主进程 SQLite 执行器写入 `electron/main/module/`。
 *
 * 两种模式：
 * - `npm run sync:bibliotype`：只复制源码（快），适合 demo 侧没动 `@bibliotype/*` 包；
 * - `npm run sync:bibliotype -- --pack`：额外在上游 `pnpm build` + `pnpm pack` 全部依赖包到
 *   `vendor/bibliotype/`（固定文件名），并刷新宿主 `node_modules/@bibliotype`。
 *   **上游改了依赖包 API（新增导出 / 改签名）时必须走这条**，否则宿主拿到的是旧 .d.ts。
 *
 * 同步结束会在目标目录写 `.sync-manifest.json`（上游 commit + 包版本），
 * 供 `npm run check:bibliotype` 在构建前判断快照是否已过期。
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
 * 执行：`npm run sync:bibliotype [-- --pack]`（目标目录整体重建，勿在副本内做不可回传的修改）
 */
const fs = require("node:fs");
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const {
  appRoot,
  repoRoot,
  demoSrc,
  studioTarget,
  executorSrc,
  executorTarget,
  vendorDir,
  PACKAGE_NAMES,
  tgzFile,
  tgzPath,
  readPackageInfo,
  writeManifest,
  readGitState,
} = require("./bibliotype-vendor.cjs");

/** 命令行开关：--pack 重打依赖包；--no-build 复用已有 dist；--skip-install 不动 node_modules */
const argv = new Set(process.argv.slice(2));
const SHOULD_PACK = argv.has("--pack");
const SKIP_BUILD = argv.has("--no-build");
const SKIP_INSTALL = argv.has("--skip-install");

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
 * 在指定目录执行命令（Windows 下 npm / pnpm 是 .cmd，必须走 shell）
 *
 * @param {string} command 命令名
 * @param {string[]} args 参数
 * @param {string} cwd 工作目录
 */
function run(command, args, cwd) {
  console.log(`[sync:bibliotype] > ${command} ${args.join(" ")}`);
  execFileSync(command, args, { cwd, stdio: "inherit", shell: true });
}

/**
 * 递归取目录内最新的文件修改时间
 *
 * @param {string} dir 目录绝对路径
 * @returns {number} 毫秒时间戳（目录不存在返回 0）
 */
function newestMtime(dir) {
  if (!fs.existsSync(dir)) return 0;
  let newest = 0;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const abs = path.join(dir, entry.name);
    newest = Math.max(
      newest,
      entry.isDirectory() ? newestMtime(abs) : fs.statSync(abs).mtimeMs
    );
  }
  return newest;
}

/**
 * 上游构建 + 打包全部依赖包到 vendor（固定文件名，整体覆盖旧包）
 *
 * 用固定文件名是为了摆脱日期版本号：带版本号的 tgz 一旦打包，内容与
 * package-lock 的 integrity 就被钉死，重打包还得改 17 行 file: 依赖。
 */
function packVendor() {
  if (!SKIP_BUILD) {
    // turbo 增量构建：未改动的包直接命中缓存
    run("pnpm", ["build"], repoRoot);
  }

  // 先全部打到临时目录，全部成功后再整体替换 vendor：中途失败不会把可用依赖清空
  const staging = `${vendorDir}.next`;
  const perPackage = path.join(staging, ".pack");
  fs.rmSync(staging, { recursive: true, force: true });
  fs.mkdirSync(staging, { recursive: true });

  for (const name of PACKAGE_NAMES) {
    // 每个包单独用空暂存目录：直接按目录取唯一的 tgz，不用猜文件名
    fs.rmSync(perPackage, { recursive: true, force: true });
    fs.mkdirSync(perPackage, { recursive: true });
    // pnpm pack 不支持 --filter（会把过滤参数当成未知选项报错），只能进包目录执行
    run("pnpm", ["pack", "--pack-destination", perPackage], path.join(repoRoot, "packages", name));
    const produced = fs.readdirSync(perPackage).filter((file) => file.endsWith(".tgz"));
    if (produced.length !== 1) {
      console.error(
        `[sync:bibliotype] @bibliotype/${name} 打包结果异常：${produced.join(", ") || "未生成 tgz"}`
      );
      process.exit(1);
    }
    fs.renameSync(path.join(perPackage, produced[0]), path.join(staging, tgzFile(name)));
    console.log(`[sync:bibliotype] packed @bibliotype/${name} -> vendor/bibliotype/${tgzFile(name)}`);
  }

  fs.rmSync(perPackage, { recursive: true, force: true });
  fs.rmSync(vendorDir, { recursive: true, force: true });
  fs.renameSync(staging, vendorDir);
}

/**
 * 清理 package-lock 里旧的 @bibliotype 记录
 *
 * 固定文件名 + 内容变化时，lock 里的 integrity 会与 tgz 不符（npm ci 直接 EINTEGRITY，
 * npm install 也可能沿用旧缓存）；删掉这些节点让 npm 重新解析并把 integrity 写回来。
 */
function stripVendoredLockEntries() {
  const lockFile = path.join(appRoot, "package-lock.json");
  if (!fs.existsSync(lockFile)) return;
  const lock = JSON.parse(fs.readFileSync(lockFile, "utf8"));
  const targets = new Set(PACKAGE_NAMES.map((name) => `@bibliotype/${name}`));
  let removed = 0;
  for (const key of Object.keys(lock.packages || {})) {
    const matched = [...targets].some(
      (dep) => key === `node_modules/${dep}` || key.endsWith(`/node_modules/${dep}`)
    );
    if (matched) {
      delete lock.packages[key];
      removed += 1;
    }
  }
  if (removed > 0) {
    fs.writeFileSync(lockFile, `${JSON.stringify(lock, null, 2)}\n`, "utf8");
    console.log(`[sync:bibliotype] 清理 package-lock 中 ${removed} 条旧记录，交由 npm 重新解析`);
  }
}

/**
 * 强制重装 @bibliotype/*：先删已装目录，避免 npm 认为「目录已存在」而跳过刷新
 */
function refreshInstall() {
  fs.rmSync(path.join(appRoot, "node_modules", "@bibliotype"), {
    recursive: true,
    force: true,
  });
  run("npm", ["install", "--no-audit", "--no-fund"], appRoot);
}

/**
 * 写入同步清单，供构建前校验判断快照是否过期
 */
function writeSyncManifest() {
  const packages = {};
  for (const name of PACKAGE_NAMES) {
    const info = readPackageInfo(name);
    packages[name] = {
      name: info ? info.name : `@bibliotype/${name}`,
      version: info ? info.version : "unknown",
      tarball: tgzFile(name),
    };
  }
  writeManifest({
    syncedAt: new Date().toISOString(),
    noteRepo: repoRoot,
    mode: SHOULD_PACK ? "pack+copy" : "copy-only",
    git: readGitState(),
    packages,
  });
  console.log(`[sync:bibliotype] 已写入同步清单 ${path.relative(appRoot, path.join(studioTarget, ".sync-manifest.json"))}`);
}

/**
 * 仅复制源码时，提示「dist 比 tgz 新」——说明依赖包类型可能已落后
 */
function warnIfVendorStale() {
  const stale = [];
  for (const name of PACKAGE_NAMES) {
    const dist = path.join(repoRoot, "packages", name, "dist");
    const tgz = tgzPath(name);
    if (!fs.existsSync(tgz)) continue;
    if (newestMtime(dist) > fs.statSync(tgz).mtimeMs + 1000) stale.push(name);
  }
  if (stale.length === 0) return;
  console.warn(
    `[sync:bibliotype] 注意：${stale.slice(0, 5).join(", ")}${stale.length > 5 ? " 等" : ""} 的上游 dist 比 vendor 里的 tgz 新，` +
      "宿主拿到的仍是旧 .d.ts；若上游改过 API，请执行 npm run sync:bibliotype -- --pack"
  );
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
}

/**
 * 主流程：校验上源 →（可选）打包依赖 → 刷新安装 → 复制源码 → 写清单
 */
function main() {
  assertSourceReady();

  if (SHOULD_PACK) {
    packVendor();
    stripVendoredLockEntries();
    if (!SKIP_INSTALL) refreshInstall();
  } else if (!fs.existsSync(path.join(appRoot, "node_modules", "@bibliotype"))) {
    console.warn(
      "[sync:bibliotype] node_modules/@bibliotype 不存在，本次未安装依赖；请执行 npm install 或加 --pack"
    );
  }

  sync();
  writeSyncManifest();
  if (!SHOULD_PACK) warnIfVendorStale();

  console.log(`[sync:bibliotype] 源码已复制到 ${path.relative(appRoot, studioTarget)}（${countFiles(studioTarget)} 个文件）`);
  console.log(`[sync:bibliotype] 主进程执行器 -> ${path.relative(appRoot, executorTarget)}`);
  console.log("[sync:bibliotype] 完成，重启 Electron 生效（主进程模块改动需重启）");
}

main();
