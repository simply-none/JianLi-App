import { computed, ref } from 'vue';
import { defineStore } from 'pinia';
import { getStore, setStore } from '@/utils/common';

/**
 * 新手引导状态（首启向导 + 高亮演示 + 使用指南页共用）。
 *
 * 持久化：electron-store 的 `onboarding` 键，形如
 * `{ version: 1, done: true, doneAt: 1700000000000, skipped: false }`。
 *
 * 为什么带 version：文案或步骤大改后把 `GUIDE_VERSION` +1，老用户会再看一次新引导，
 * 不必清空全部数据；用户主动跳过也记为 done（可在设置页 / 使用指南页重播）。
 */
export const ONBOARDING_STORE_KEY = 'onboarding';

/** 引导版本号：文案或步骤有结构性变化时 +1 */
export const GUIDE_VERSION = 1;

/**
 * 重播事件名：设置页 / 使用指南页 `window.dispatchEvent(new Event(ONBOARDING_RESTART_EVENT))` 即可，
 * 由 OnboardingHost 监听并重置状态（避免为一次重播引入跨页面的组件依赖）。
 */
export const ONBOARDING_RESTART_EVENT = 'onboarding:restart';

export interface OnboardingRecord {
  version: number;
  done: boolean;
  doneAt?: number;
  skipped?: boolean;
}

/**
 * 引导当前阶段：
 * - idle：未开始（可能是已完成 / 已完成但未重播）
 * - wizard：首启弹窗向导
 * - tour-home：首页高亮演示
 * - tour-layout：侧边栏 / 顶部栏高亮演示（需要先跳到任意布局页）
 * - done：本轮结束
 */
export type OnboardingPhase = 'idle' | 'wizard' | 'tour-home' | 'tour-layout' | 'done';

/** 同步读取持久化记录；异常（未初始化 / 非对象）一律视为未看过 */
function readRecord(): OnboardingRecord | null {
  try {
    const raw = getStore(ONBOARDING_STORE_KEY);
    if (!raw || typeof raw !== 'object') return null;
    return raw as OnboardingRecord;
  } catch {
    return null;
  }
}

export default defineStore('onboarding', () => {
  const record = ref<OnboardingRecord | null>(readRecord());
  const phase = ref<OnboardingPhase>('idle');
  /** 本次会话是否已经自动尝试过（避免路由来回切换时重复弹） */
  const autoTried = ref(false);

  /** 是否还需要引导：没记录 / 版本落后 / 没标记完成 */
  const shouldShow = computed(() => {
    const r = record.value;
    if (!r) return true;
    return r.version < GUIDE_VERSION || !r.done;
  });

  /** 引导浮层是否处于可见阶段 */
  const isActive = computed(() => phase.value === 'wizard' || phase.value === 'tour-home' || phase.value === 'tour-layout');

  /**
   * 首启自动开始。
   * @param routeName 当前路由名（只允许在首页自动弹，首页没有侧边栏，先讲清入口再带路）
   * @param isLocked 是否处于番茄钟「锁屏」状态（锁屏是强制休息，不打扰）
   */
  function maybeStart(routeName: string, isLocked: boolean): void {
    if (autoTried.value) return;
    autoTried.value = true;
    if (!shouldShow.value) return;
    if (routeName !== 'home') return;
    if (isLocked) return;
    phase.value = 'wizard';
  }

  /** 向导 → 首页高亮 */
  function startHomeTour(): void {
    phase.value = 'tour-home';
  }

  /** 首页高亮 → 布局页高亮 */
  function startLayoutTour(): void {
    phase.value = 'tour-layout';
  }

  /** 写入完成标记 */
  function markDone(skipped: boolean): void {
    const next: OnboardingRecord = {
      version: GUIDE_VERSION,
      done: true,
      doneAt: Date.now(),
      skipped,
    };
    record.value = next;
    try {
      setStore(ONBOARDING_STORE_KEY, next);
    } catch {
      /* 写盘失败不影响本轮体验，下次启动最多再问一次 */
    }
    phase.value = 'done';
  }

  /** 用户主动跳过 / 关闭浮层：记为已完成，可随时重播 */
  function skip(): void {
    markDone(true);
  }

  /** 正常走完全部步骤 */
  function finish(): void {
    markDone(false);
  }

  /** 重播（设置页 / 使用指南页调用） */
  function restart(): void {
    const next: OnboardingRecord = { version: 0, done: false };
    record.value = next;
    try {
      setStore(ONBOARDING_STORE_KEY, next);
    } catch {
      /* 同上：内存态已重置，本轮仍可走完 */
    }
    autoTried.value = true;
    phase.value = 'wizard';
  }

  /** 回到空闲态（不写记录，用于组件卸载等异常路径） */
  function resetPhase(): void {
    phase.value = 'idle';
  }

  return {
    record,
    phase,
    isActive,
    shouldShow,
    maybeStart,
    startHomeTour,
    startLayoutTour,
    skip,
    finish,
    restart,
    resetPhase,
  };
});
