<template>
  <!--
    高亮演示：只指向「现有页面上真实存在的控件」，不改造被指的组件。
    两段各自独立挂载（父级 v-if 控制），避免切换段落时 el-tour 内部步骤索引错位。
  -->
  <el-tour
    :model-value="modelValue"
    :current="current"
    :show-close="false"
    :mask="true"
    :target-area-clickable="true"
    :z-index="3000"
    type="primary"
    @update:model-value="onModelValue"
    @update:current="current = $event"
    @close="settle('close')"
    @finish="settle('finish')"
  >
    <el-tour-step
      v-for="(item, index) in usableSteps"
      :key="`${segment}-${index}`"
      :target="item.target"
      :title="item.title"
      :description="item.description"
      :placement="item.placement"
    />
  </el-tour>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue';

/** el-tour 的合法方位（与 element-plus TourContentProps['placement'] 保持一致） */
type TourPlacement =
  | 'top'
  | 'bottom'
  | 'left'
  | 'right'
  | 'top-start'
  | 'top-end'
  | 'bottom-start'
  | 'bottom-end'
  | 'left-start'
  | 'left-end'
  | 'right-start'
  | 'right-end';

type TourTarget = string | HTMLElement | (() => HTMLElement | null);

interface GuideStep {
  target: TourTarget;
  title: string;
  description: string;
  placement?: TourPlacement;
}

const props = defineProps<{
  /** 是否展示（父级按 phase 挂载时恒为 true） */
  modelValue: boolean;
  /** 段落：首页 / 布局页 */
  segment: 'home' | 'layout';
}>();

const emit = defineEmits<{
  (e: 'update:modelValue', value: boolean): void;
  (e: 'finish'): void;
  (e: 'close'): void;
}>();

const current = ref(0);
/** 只允许结算一次：element-plus 在 finish 时可能同时触发 update:modelValue 与 close */
let settled = false;

const HOME_STEPS: GuideStep[] = [
  {
    target: '#guide-home-entry',
    title: '设置与帮助入口',
    description: '首页没有侧边栏，右上角这里就是「菜单」：齿轮进设置，问号打开使用指南。',
    placement: 'left',
  },
  {
    // 首页只有「自定义」样式下才有 .home-rest2；其余样式退回到主内容区，保证高亮始终有落点
    target: () => document.querySelector<HTMLElement>('.home-rest2') || document.querySelector<HTMLElement>('.layout .main'),
    title: '首页小组件',
    description: '在首页空白处右键可以添加时钟、待办、诗词等小组件，也能调整颜色与样式。',
    placement: 'bottom',
  },
];

const LAYOUT_STEPS: GuideStep[] = [
  {
    target: '.sidebar-menu',
    title: '全部功能都在这里',
    description: '按「通用 / 系统与资源 / 效率工具 / 开发工具 / 关于」分组；用不到的可以在「路由配置」里隐藏。',
    placement: 'right',
  },
  {
    target: '.header-toggles',
    title: '侧边栏与顶部栏显隐',
    description: '想更专注可以一键收起两块区域，再点一次就能恢复。',
    placement: 'bottom-end',
  },
  {
    target: '.back-btn',
    title: '随时回首页',
    description: '任何页面左上角的返回键都会回到番茄钟首页。',
    placement: 'bottom-start',
  },
];

/** 目标是否真实存在（用户自定义布局时某些控件可能不存在，缺失的步骤直接跳过） */
function hasTarget(target: TourTarget): boolean {
  try {
    if (typeof target === 'string') return Boolean(document.querySelector(target));
    if (typeof target === 'function') return Boolean(target());
    return target instanceof HTMLElement && target.isConnected;
  } catch {
    return false;
  }
}

const steps = computed(() => (props.segment === 'home' ? HOME_STEPS : LAYOUT_STEPS));

const usableSteps = computed(() => {
  const list = steps.value.filter((item) => hasTarget(item.target));
  return list.length ? list : steps.value;
});

watch(
  () => props.segment,
  () => {
    current.value = 0;
  },
);

function onModelValue(value: boolean): void {
  emit('update:modelValue', value);
  if (!value) settle('close');
}

function settle(kind: 'finish' | 'close'): void {
  if (settled) return;
  settled = true;
  if (kind === 'finish') emit('finish');
  else emit('close');
}
</script>
