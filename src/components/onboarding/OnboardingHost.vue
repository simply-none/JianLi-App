<template>
  <!--
    新手引导总入口（仅在主窗口挂载，见 src/App.vue）：
    - wizard      首启弹窗向导
    - tour-home   首页高亮（设置/帮助入口、小组件区）
    - tour-layout 布局页高亮（侧边栏、顶部栏显隐、返回首页）
    阶段之间的跳转/可见性还原都收在这里，子组件只管展示。
  -->
  <GuideWizard
    v-if="phase === 'wizard'"
    :model-value="true"
    @update:model-value="onWizardVisible"
    @start="onWizardStart"
    @skip="onSkip"
    @open-settings="onOpenSettings"
    @open-feature="onOpenFeature"
  />
  <GuideTour
    v-else-if="phase === 'tour-home'"
    :model-value="true"
    segment="home"
    @finish="onHomeTourFinish"
    @close="onSkip"
  />
  <GuideTour
    v-else-if="phase === 'tour-layout'"
    :model-value="true"
    segment="layout"
    @finish="onLayoutTourFinish"
    @close="onSkip"
  />
</template>

<script setup lang="ts">
import { nextTick, onMounted, onUnmounted } from 'vue';
import { storeToRefs } from 'pinia';
import { useRoute, useRouter } from 'vue-router';
import { ElMessageBox } from 'element-plus';
import useOnboarding from '@/store/useOnboarding';
import { ONBOARDING_RESTART_EVENT } from '@/store/useOnboarding';
import useGlobalSetting from '@/store/useGlobalSetting';
import useTipsRuntime from '@/store/useTipsRuntime';
import GuideWizard from './GuideWizard.vue';
import GuideTour from './GuideTour.vue';

const router = useRouter();
const route = useRoute();
const onboarding = useOnboarding();
const { phase } = storeToRefs(onboarding);
const { sidebarVisible, topbarVisible } = storeToRefs(useGlobalSetting());
const { setSidebarVisible, setTopbarVisible } = useGlobalSetting();
const { currentStateKey } = storeToRefs(useTipsRuntime());

/** 布局页高亮前强制展开的侧边栏/顶部栏原值（结束后还原） */
let savedVisibility: { sidebar: boolean; topbar: boolean } | null = null;
let startTimer: ReturnType<typeof setTimeout> | null = null;

function currentRouteName(): string {
  return String(route.name || '');
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** 还原侧边栏 / 顶部栏可见性（用户原本收起的话就还回去） */
function restoreVisibility(): void {
  if (!savedVisibility) return;
  setSidebarVisible(savedVisibility.sidebar);
  setTopbarVisible(savedVisibility.topbar);
  savedVisibility = null;
}

/** 退出本轮引导（跳过 / 关闭浮层都记为已完成，可在设置页或使用指南页重播） */
function onSkip(): void {
  restoreVisibility();
  onboarding.skip();
}

/** 走完全部演示 */
function onLayoutTourFinish(): void {
  restoreVisibility();
  onboarding.finish();
}

/** 弹窗向导：右上角关闭与「跳过」等价 */
function onWizardVisible(value: boolean): void {
  if (!value && phase.value === 'wizard') onboarding.skip();
}

/** 向导「开始演示」：确保停在首页再开始高亮（重播时用户可能在其它页面） */
async function onWizardStart(): Promise<void> {
  if (currentRouteName() !== 'home') {
    await router.push({ name: 'home' });
    await nextTick();
    await delay(200);
  }
  onboarding.startHomeTour();
}

/** 向导里「先去改时长」：直接进设置页，本轮引导视为已完成 */
async function onOpenSettings(): Promise<void> {
  onboarding.finish();
  await router.push({ name: 'setting' });
}

/** 向导里点推荐功能：直达该页，本轮引导视为已完成 */
async function onOpenFeature(name: string): Promise<void> {
  onboarding.finish();
  await router.push({ name });
}

/**
 * 首页高亮结束：询问是否继续看侧边栏。
 * 用 ElMessageBox 而不是再造一套 UI —— 这里只有一个二选一。
 */
function onHomeTourFinish(): void {
  ElMessageBox.confirm('要不要顺便看一下侧边栏、顶部栏和返回首页？', '继续了解', {
    confirmButtonText: '去设置页继续',
    cancelButtonText: '结束引导',
    type: 'info',
  })
    .then(() => goLayoutSegment())
    .catch(() => onboarding.finish());
}

/** 进入布局页高亮：先展开侧边栏/顶部栏，等布局 DOM 就绪后再挂载浮层 */
async function goLayoutSegment(): Promise<void> {
  savedVisibility = {
    sidebar: Boolean(sidebarVisible.value),
    topbar: Boolean(topbarVisible.value),
  };
  setSidebarVisible(true);
  setTopbarVisible(true);

  if (currentRouteName() !== 'setting') {
    await router.push({ name: 'setting' });
  }
  await nextTick();
  // 留一帧给布局页渲染（侧边栏为条件渲染，需要等 DOM 真正出现）
  await delay(350);
  onboarding.startLayoutTour();
}

/** 重播：从设置页/使用指南页触发时先回到首页，保证向导与首页高亮目标存在 */
async function handleRestart(): Promise<void> {
  restoreVisibility();
  onboarding.restart();
  if (currentRouteName() !== 'home') {
    await router.push({ name: 'home' });
  }
}

onMounted(async () => {
  window.addEventListener(ONBOARDING_RESTART_EVENT, handleRestart);
  await router.isReady();
  // 等首页小组件挂载完再判断，避免「刚弹窗就落点找不到」
  startTimer = setTimeout(() => {
    onboarding.maybeStart(currentRouteName(), currentStateKey.value === 'lock');
  }, 800);
});

onUnmounted(() => {
  window.removeEventListener(ONBOARDING_RESTART_EVENT, handleRestart);
  if (startTimer) clearTimeout(startTimer);
  restoreVisibility();
});
</script>
