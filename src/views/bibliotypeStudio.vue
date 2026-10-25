<template>
  <div class="bt-studio">
    <App />
  </div>
</template>

<script setup lang="ts">
/**
 * 书籍排版工作台（融合路由页）
 *
 * 本页是 jianli-app 维护的接线文件（不从 bibliotype demo 同步）：
 * - 挂载复制过来的 demo 根组件 `bibliotypeStudio/App.vue`，补齐满高容器；
 * - 收口全局样式引入：`@bibliotype/vue/style.css` 静态引入；demo 的四个全局
 *   CSS（base / skins / scrollbars / interaction）以 `?inline` 文本形式在挂载时
 *   注入 `<style>`、卸载时移除，避免污染宿主其它页面的 body / 字体 / 滚动条；
 * - 恢复 `<html>` 上的 demo 皮肤属性（demo 的 useAppSkin 会写 skin / density /
 *   motion / scrollbar / night），离开本页时还原宿主原值。
 *
 * 复制约定与 IPC 契约见 bibliotype 仓库 `docs/33-electron-host.md`。
 */
import { onMounted, onUnmounted } from 'vue';
import '@bibliotype/vue/style.css';
import App from './bibliotypeStudio/App.vue';
import baseCss from './bibliotypeStudio/styles/base.css?inline';
import skinsCss from './bibliotypeStudio/styles/skins.css?inline';
import scrollbarsCss from './bibliotypeStudio/styles/scrollbars.css?inline';
import interactionCss from './bibliotypeStudio/styles/interaction.css?inline';

/** 注入的样式元素 id（重复进入页面时复用同一节点） */
const STYLE_ELEMENT_ID = 'bt-studio-global-style';

/** demo 会写入 `<html>` 的 data-* 属性名（离开页面时需还原） */
const ROOT_DATASET_KEYS = ['skin', 'density', 'motion', 'scrollbar', 'night'] as const;

/** 进入页面前 `<html>` 上 data-* 的原值（undefined 表示原本没有该属性） */
const savedRootAttrs: Record<string, string | undefined> = {};
ROOT_DATASET_KEYS.forEach((key) => {
  savedRootAttrs[key] = document.documentElement.dataset[key];
});

/** `<meta name="theme-color">` 的原值（demo 会随皮肤改写，离开时还原） */
const themeColorMeta = document.querySelector('meta[name="theme-color"]');
const savedThemeColor = themeColorMeta instanceof HTMLMetaElement ? themeColorMeta.content : undefined;

/** 已注入的样式节点（卸载时移除） */
let styleElement: HTMLStyleElement | null = null;

/** 注入 demo 全局样式（四份 CSS 拼接为一个 style 节点） */
function injectGlobalStyle(): void {
  if (document.getElementById(STYLE_ELEMENT_ID) !== null) return;
  const element = document.createElement('style');
  element.id = STYLE_ELEMENT_ID;
  element.textContent = [baseCss, skinsCss, scrollbarsCss, interactionCss].join('\n');
  document.head.appendChild(element);
  styleElement = element;
}

/** 移除注入的 demo 全局样式 */
function removeGlobalStyle(): void {
  if (styleElement !== null) {
    styleElement.remove();
    styleElement = null;
  }
}

/** 还原 `<html>` 的 data-* 与 theme-color（交由宿主其它页面继续使用） */
function restoreRootAttributes(): void {
  const root = document.documentElement;
  ROOT_DATASET_KEYS.forEach((key) => {
    const original = savedRootAttrs[key];
    if (original === undefined) {
      delete root.dataset[key];
    } else {
      root.dataset[key] = original;
    }
  });
  if (themeColorMeta instanceof HTMLMetaElement && savedThemeColor !== undefined) {
    themeColorMeta.content = savedThemeColor;
  }
}

onMounted(() => {
  injectGlobalStyle();
});

onUnmounted(() => {
  removeGlobalStyle();
  restoreRootAttributes();
});
</script>

<style scoped>
.bt-studio {
  height: 100%;
  overflow: hidden;
}

/* demo 根容器是 100vh（浏览器整页语义），放进宿主布局后改为跟随内容区高度 */
.bt-studio :deep(.app) {
  height: 100%;
}
</style>
