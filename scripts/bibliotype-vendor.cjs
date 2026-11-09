/**
 * bibliotype ⇄ 宿主（jianli-app）同步的共享约定
 *
 * `sync-bibliotype-studio.cjs`（拉取上游源码 + 重打依赖包）与
 * `check-bibliotype-sync.cjs`（构建前校验快照是否过期）共用本模块，
 * 避免两个脚本对路径、包清单、manifest 格式各写一份而漂移。
 *
 * 为什么要固定 tgz 文件名（`bibliotype-vue.tgz` 而不是 `bibliotype-vue-26.10.25-rc.1.tgz`）：
 * bibliotype 采用日期版本（YY.M.D-rc.N，同日重复发布才递增），只要版本号不变，
 * 带版本号的文件名 + package-lock 里的 integrity 就会把内容钉死在旧包上；
 * 固定文件名后重打包只需重新 npm install，不必再改 package.json 的 file: 依赖。
 */
const fs = require("node:fs");
const path = require("node:path");
const { execFileSync } = require("node:child_process");

/** 宿主项目根目录 */
const appRoot = path.resolve(__dirname, "..");

/** bibliotype 仓库根（可通过环境变量覆盖） */
const repoRoot = path.resolve(
  process.env.BIBLIOTYPE_REPO || path.join(appRoot, "../../note_npm")
);

/** 上游 demo 源码目录（复制上源） */
const demoSrc = path.join(repoRoot, "apps", "demo", "src");

/** 融合路由页目标目录（整体重建） */
const studioTarget = path.resolve(
  process.env.BIBLIOTYPE_STUDIO_DIR ||
    path.join(appRoot, "src", "views", "bibliotypeStudio")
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

/** 依赖包 tarball 目录（.gitignore 已忽略 vendor/*） */
const vendorDir = path.join(appRoot, "vendor", "bibliotype");

/** 同步清单（记录本次同步对应的上游 commit，供构建前校验） */
const manifestFile = path.join(studioTarget, ".sync-manifest.json");

/**
 * 需要 vendor 的 @bibliotype 包清单（按包目录名）
 *
 * 不只是 demo 直接 import 的那些：`@bibliotype/vue` 依赖 `page-flip`，
 * `@bibliotype/layout` 依赖 `typography-cjk`，漏掉任何一个都会让 npm install
 * 回退去 registry 拉一个同版本号（或直接 404）——历史上踩过这个坑。
 */
const PACKAGE_NAMES = [
  "adapter-indexeddb",
  "adapter-sqlite",
  "annotation",
  "classical",
  "core",
  "editor",
  "exporter-epub",
  "exporter-pdf",
  "fonts",
  "import",
  "import-docx",
  "import-epub",
  "layout",
  "page-flip",
  "reader",
  "typography-cjk",
  "vue",
];

/**
 * 包的固定 tgz 文件名
 *
 * @param {string} name 包目录名（如 `vue`）
 * @returns {string} 固定文件名（如 `bibliotype-vue.tgz`）
 */
function tgzFile(name) {
  return `bibliotype-${name}.tgz`;
}

/**
 * 包固定 tgz 的绝对路径
 *
 * @param {string} name 包目录名
 * @returns {string} 绝对路径
 */
function tgzPath(name) {
  return path.join(vendorDir, tgzFile(name));
}

/**
 * 读取上游包的 package.json
 *
 * @param {string} name 包目录名
 * @returns {{ name: string, version: string } | null} 精简信息，读不到返回 null
 */
function readPackageInfo(name) {
  try {
    const raw = fs.readFileSync(
      path.join(repoRoot, "packages", name, "package.json"),
      "utf8"
    );
    const pkg = JSON.parse(raw);
    return { name: pkg.name, version: pkg.version };
  } catch {
    return null;
  }
}

/**
 * 读取同步清单
 *
 * @returns {object | null} 清单对象，不存在或损坏返回 null
 */
function readManifest() {
  try {
    return JSON.parse(fs.readFileSync(manifestFile, "utf8"));
  } catch {
    return null;
  }
}

/**
 * 写入同步清单
 *
 * @param {object} data 清单内容
 */
function writeManifest(data) {
  fs.mkdirSync(path.dirname(manifestFile), { recursive: true });
  fs.writeFileSync(manifestFile, `${JSON.stringify(data, null, 2)}\n`, "utf8");
}

/**
 * 执行 git 命令并取回标准输出
 *
 * @param {string[]} args git 参数
 * @returns {string | null} 输出（去掉首尾空白），失败返回 null
 */
function git(args) {
  try {
    return execFileSync("git", args, {
      cwd: repoRoot,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    }).trim();
  } catch {
    return null;
  }
}

/**
 * 读取上游仓库的 git 状态
 *
 * 只看 `packages`（影响 .d.ts）与 `apps/demo/src`（影响源码快照）两处：
 * 其它目录的改动不会让宿主副本过期，避免无关改动把构建卡住。
 *
 * @returns {{ head: string, dirty: boolean, demoCommit: string } | null} 非 git 仓库返回 null
 */
function readGitState() {
  const head = git(["rev-parse", "--short", "HEAD"]);
  if (!head) return null;
  const dirty =
    (git(["status", "--porcelain", "--", "packages", "apps/demo/src"]) || "") !== "";
  const demoCommit = git(["log", "-1", "--format=%h", "--", "apps/demo/src"]) || "unknown";
  return { head, dirty, demoCommit };
}

module.exports = {
  appRoot,
  repoRoot,
  demoSrc,
  studioTarget,
  executorSrc,
  executorTarget,
  vendorDir,
  manifestFile,
  PACKAGE_NAMES,
  tgzFile,
  tgzPath,
  readPackageInfo,
  readManifest,
  writeManifest,
  readGitState,
};
