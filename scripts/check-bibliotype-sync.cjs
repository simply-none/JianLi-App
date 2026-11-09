/**
 * 构建前校验：宿主里的 bibliotype 快照 / 依赖包是否与上游一致
 *
 * 之前的表现是：上游改了 `@bibliotype/*` 的 API，宿主只复制了源码没重打依赖包，
 * `vue-tsc` 于是吐出十几条「类型不匹配 / 没有导出成员」的报错，看不出真正原因。
 * 本脚本把这种「版本错位」变成一句明确的中文提示，并且只在前置条件真正不满足时失败。
 *
 * 判定规则：
 * - 找不到上游仓库（例如只 clone 了宿主）：跳过，不影响构建；
 * - 没有同步清单（历史工作副本）：只警告，不阻塞（首次跑 sync 后自动补齐）；
 * - 清单里的上游 commit ≠ 当前 commit，或 packages / apps/demo/src 有未提交改动：失败；
 * - vendor 里缺包（新克隆、vendor 被清空）：失败。
 *
 * 跳过校验：`BIBLIOTYPE_SKIP_CHECK=1 npm run build`
 */
const fs = require("node:fs");
const path = require("node:path");
const {
  repoRoot,
  vendorDir,
  PACKAGE_NAMES,
  tgzFile,
  readManifest,
  readGitState,
} = require("./bibliotype-vendor.cjs");

/** 统一前缀，便于在冗长的构建日志里定位 */
const TAG = "[check:bibliotype]";

/** 这些包没打过包时，构建提示统一指向同一条命令 */
const FIX_COMMAND = "npm run sync:bibliotype -- --pack";

/**
 * 输出跳过信息并正常退出
 *
 * @param {string} reason 跳过原因
 */
function skip(reason) {
  console.log(`${TAG} 跳过校验：${reason}`);
  process.exit(0);
}

/**
 * 输出失败信息并退出码 1
 *
 * @param {string[]} lines 详细说明（逐行打印）
 * @param {string} fix 修复命令
 */
function fail(lines, fix) {
  console.error(`${TAG} ${lines[0]}`);
  for (const line of lines.slice(1)) console.error(`  ${line}`);
  console.error(`\n${TAG} 请先执行：${fix}\n`);
  process.exit(1);
}

/**
 * 校验 vendor 里的依赖包是否齐备
 */
function assertVendorReady() {
  const missing = PACKAGE_NAMES.filter((name) => !fs.existsSync(path.join(vendorDir, tgzFile(name))));
  if (missing.length === 0) return;
  fail(
    [
      `vendor 里缺少 ${missing.length} 个依赖包，无法安装 @bibliotype/*：`,
      ...missing.map((name) => `- ${path.join("vendor", "bibliotype", tgzFile(name))}`),
    ],
    FIX_COMMAND
  );
}

if (process.env.BIBLIOTYPE_SKIP_CHECK === "1") {
  skip("已设置 BIBLIOTYPE_SKIP_CHECK=1");
}

if (!fs.existsSync(repoRoot) || !fs.existsSync(path.join(repoRoot, "packages"))) {
  skip(`未找到上游仓库 ${repoRoot}`);
}

assertVendorReady();

const manifest = readManifest();
if (!manifest || !manifest.git) {
  console.warn(
    `${TAG} 尚无同步记录（${path.relative(process.cwd(), "src/views/bibliotypeStudio/.sync-manifest.json")}），` +
      "本次跳过过期校验；执行一次 npm run sync:bibliotype 后即会精确校验。"
  );
  process.exit(0);
}

const current = readGitState();
if (!current) {
  skip("上游目录不是 git 仓库，无法比对版本");
}

if (current.head === manifest.git.head && !current.dirty) {
  console.log(`${TAG} 快照与上游一致（${current.head} @ ${current.demoCommit}）`);
  process.exit(0);
}

const detail = [];
if (current.head !== manifest.git.head) {
  detail.push(`- 上游 commit：同步时 ${manifest.git.head} → 现在 ${current.head}`);
}
if (current.dirty) {
  detail.push("- 上游 packages / apps/demo/src 存在未提交改动");
}
detail.push(`- 上次同步：${manifest.syncedAt || "未知"}`);

fail(
  [
    "宿主里的 bibliotype 源码快照 / 依赖包类型已落后于上游，继续构建会得到大量无关的 TS 报错。",
    ...detail,
  ],
  FIX_COMMAND
);
