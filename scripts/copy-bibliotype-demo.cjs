/**
 * 重建并拷贝 bibliotype 书籍排版工作台的构建产物
 *
 * 一条龙：① 在 bibliotype 仓库的 demo 目录直接跑 `vite build`（VITE_BASE_PATH=./，
 * loadFile(file://) 下资源路径可用；不经 pnpm/turbo，避免 PATH 依赖）② 拷贝到
 * electron/resources/bibliotype-demo/（electron-builder extraResources 打进安装包）。
 *
 * ⚠️ 工作台窗口加载的就是这份拷贝——改了 bibliotype 桌面导出相关代码后，
 * 必须重跑本脚本再重启 Electron，否则窗口里跑的是旧前端。
 *
 * 环境变量：
 *   - BIBLIOTYPE_REPO       bibliotype 仓库根（缺省本仓库的相邻目录 ..\..\note_npm）
 *   - BIBLIOTYPE_DEMO_DIST  直接指定已构建产物目录（提供则跳过构建，只拷贝）
 */
const { execSync } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");

const appRoot = path.resolve(__dirname, "..");
const repoRoot = path.resolve(process.env.BIBLIOTYPE_REPO || path.join(appRoot, "../../note_npm"));
const demoDir = path.join(repoRoot, "apps", "demo");
const demoDist = path.resolve(process.env.BIBLIOTYPE_DEMO_DIST || path.join(demoDir, "dist"));
const target = path.join(appRoot, "electron", "resources", "bibliotype-demo");

function buildDemo() {
  if (process.env.BIBLIOTYPE_DEMO_DIST !== undefined) {
    console.log("[copy:demo] BIBLIOTYPE_DEMO_DIST specified, skip build:", demoDist);
    return;
  }
  console.log("[copy:demo] building bibliotype demo (VITE_BASE_PATH=./)...");
  // demo 的 build 就是 `vite build`；用 demo 本地的 vite（node_modules/.bin）直接构建，
  // 不经 pnpm/turbo（桌面壳的 PATH 里未必有 pnpm）。@bibliotype/* 依赖须已 pnpm build。
  const viteBin = path.join(demoDir, "node_modules", ".bin", "vite.cmd");
  const command = fs.existsSync(viteBin)
    ? `"${viteBin}" build`
    : "npx.cmd vite build";
  execSync(command, {
    cwd: demoDir,
    stdio: "inherit",
    env: { ...process.env, VITE_BASE_PATH: "./" },
  });
}

function copy() {
  if (!fs.existsSync(path.join(demoDist, "index.html"))) {
    console.error(`[copy:demo] missing index.html in: ${demoDist}`);
    process.exit(1);
  }
  fs.rmSync(target, { recursive: true, force: true });
  fs.cpSync(demoDist, target, { recursive: true });
  console.log(`[copy:demo] ${demoDist} -> ${target}`);
}

buildDemo();
copy();
