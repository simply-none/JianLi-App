<template>
  <!--
    首启向导：三屏讲清「这是什么 / 核心机制 / 入口与快捷键」。
    高亮演示交给 GuideTour，这里只负责把用户带到「开始演示」这一步。
  -->
  <el-dialog
    :model-value="modelValue"
    class="guide-wizard"
    width="560px"
    align-center
    append-to-body
    :close-on-click-modal="false"
    @update:model-value="onVisibleChange"
    @closed="step = 0"
  >
    <template #header>
      <div class="wz-header">
        <LucideIcon name="Telescope" :size="18" class="wz-header-icon" />
        <span class="wz-header-title">{{ current.title }}</span>
        <span class="wz-header-step">{{ step + 1 }} / {{ SCREENS.length }}</span>
      </div>
    </template>

    <!-- 第一屏：这是什么 -->
    <div v-if="step === 0" class="wz-body">
      <p class="wz-lead">
        渐离App 是一个以「工作到点强制休息」为核心的健康桌面工具：番茄钟提醒你起身走动，
        同时把常用的效率工具、桌面小组件集中在一个应用里。
      </p>
      <ul class="wz-list">
        <li v-for="item in CAPABILITIES" :key="item.title" class="wz-list-item">
          <LucideIcon :name="item.icon" :size="18" class="wz-list-icon" />
          <div class="wz-list-text">
            <div class="wz-list-title">{{ item.title }}</div>
            <div class="wz-list-desc">{{ item.desc }}</div>
          </div>
        </li>
      </ul>
      <p class="wz-note">所有数据都保存在本机，不需要注册账号。</p>
    </div>

    <!-- 第二屏：核心机制 -->
    <div v-else-if="step === 1" class="wz-body">
      <p class="wz-lead">
        核心只有一件事：<b>工作计时结束就提醒你休息</b>。默认按「工作一段 → 休息一段」循环，
        休息时还可以直接锁屏，避免一坐就是一下午。
      </p>
      <div class="wz-flow">
        <div class="wz-flow-node wz-flow-work">
          <LucideIcon name="Timer" :size="18" />
          <span>工作</span>
        </div>
        <LucideIcon name="ArrowRight" :size="14" class="wz-flow-arrow" />
        <div class="wz-flow-node wz-flow-rest">
          <LucideIcon name="Coffee" :size="18" />
          <span>休息</span>
        </div>
        <LucideIcon name="ArrowRight" :size="14" class="wz-flow-arrow" />
        <div class="wz-flow-node wz-flow-lock">
          <LucideIcon name="Lock" :size="18" />
          <span>锁屏（可选）</span>
        </div>
      </div>
      <p class="wz-note">
        时长与启用开关在「设置」页的「番茄钟设置」里改；首页右上角的齿轮就能进。
      </p>
      <div class="wz-inline-actions">
        <el-button size="small" @click="emit('open-settings')">先去改时长</el-button>
      </div>
    </div>

    <!-- 第三屏：入口、快捷键与推荐 -->
    <div v-else class="wz-body">
      <ul class="wz-list">
        <li class="wz-list-item">
          <LucideIcon name="Settings" :size="18" class="wz-list-icon" />
          <div class="wz-list-text">
            <div class="wz-list-title">右上角是「菜单」</div>
            <div class="wz-list-desc">首页右上角的齿轮进设置，旁边的问号打开《使用指南》，可随时重看本引导。</div>
          </div>
        </li>
        <li class="wz-list-item">
          <LucideIcon name="Command" :size="18" class="wz-list-icon" />
          <div class="wz-list-text">
            <div class="wz-list-title">
              任何地方按
              <kbd class="wz-kbd">Ctrl</kbd>
              <span class="wz-kbd-plus">+</span>
              <kbd class="wz-kbd">Space</kbd>
              搜功能
            </div>
            <div class="wz-list-desc">命令面板可以直接搜索功能、笔记、待办、习惯，回车直达。</div>
          </div>
        </li>
        <li class="wz-list-item">
          <LucideIcon name="LayoutGrid" :size="18" class="wz-list-icon" />
          <div class="wz-list-text">
            <div class="wz-list-title">侧边栏按用途分组</div>
            <div class="wz-list-desc">通用、系统与资源、效率工具、开发工具、关于；用不到的可以在「路由配置」里隐藏。</div>
          </div>
        </li>
      </ul>

      <div class="wz-subtitle">推荐先试这几个</div>
      <div class="wz-chips">
        <button
          v-for="item in highlights"
          :key="item.name"
          class="wz-chip"
          @click="emit('open-feature', item.name)"
        >
          <LucideIcon :name="item.icon" :size="14" />
          <span>{{ item.title }}</span>
        </button>
      </div>
    </div>

    <template #footer>
      <div class="wz-footer">
        <el-button link class="wz-skip" @click="emit('skip')">跳过</el-button>
        <div class="wz-footer-right">
          <el-button v-if="step > 0" @click="step -= 1">上一步</el-button>
          <el-button v-if="step < SCREENS.length - 1" type="primary" @click="step += 1">
            下一步
          </el-button>
          <el-button v-else type="primary" @click="emit('start')">
            开始演示
          </el-button>
        </div>
      </div>
    </template>
  </el-dialog>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue';
import LucideIcon from '@/components/LucideIcon.vue';
import { FEATURE_DOCS, GUIDE_HIGHLIGHTS } from '@/constants/featureDocs';
import { enrichedRouters } from '@/constants/menu';

defineProps<{
  /** 是否可见（由 OnboardingHost 按 store.phase 传入） */
  modelValue: boolean;
}>();

const emit = defineEmits<{
  (e: 'update:modelValue', value: boolean): void;
  (e: 'start'): void;
  (e: 'skip'): void;
  (e: 'open-settings'): void;
  (e: 'open-feature', name: string): void;
}>();

const step = ref(0);

/** 三屏元信息（只用于标题与步骤计数） */
const SCREENS = [
  { title: '欢迎使用渐离App' },
  { title: '它是怎么工作的' },
  { title: '入口与快捷键' },
];

const current = computed(() => SCREENS[step.value] || SCREENS[0]);

/** 第一屏的四条能力 */
const CAPABILITIES = [
  { icon: 'Timer', title: '番茄钟 + 强制休息', desc: '工作到点自动提醒休息，支持休息锁屏' },
  { icon: 'LayoutGrid', title: '桌面小组件', desc: '首页可放时钟、待办、诗词、诗词歌单等内容' },
  { icon: 'Toolbox', title: '40+ 效率工具', desc: '待办、笔记、习惯、倒计时、阅读、PDF、记账等' },
  { icon: 'HardDrive', title: '数据全部本地', desc: '保存在本机数据库，支持备份与多设备同步' },
];

/** 第三屏推荐项：从 GUIDE_HIGHLIGHTS 取，标题/图标与侧边栏保持一致 */
const highlights = computed(() =>
  GUIDE_HIGHLIGHTS.map((name) => {
    const route = enrichedRouters.find((r) => r.name === name);
    return {
      name,
      title: (route?.meta?.title as string) || name,
      icon: (route?.meta?.icon as string) || 'Settings',
      desc: FEATURE_DOCS[name]?.desc || '',
    };
  }).filter((item) => Boolean(item.title)),
);

/** 关闭（右上角 × / Esc）等价于跳过，避免用户以为还能「下次再说」却再也不弹 */
function onVisibleChange(value: boolean): void {
  emit('update:modelValue', value);
  if (!value) emit('skip');
}
</script>

<style scoped lang="scss">
.wz-header {
  display: flex;
  align-items: center;
  gap: 8px;
  padding-right: 24px;

  &-icon {
    color: var(--color-primary, #409eff);
  }

  &-title {
    font-size: 16px;
    font-weight: 650;
    color: var(--text-primary, #303133);
  }

  &-step {
    margin-left: auto;
    font-size: 12px;
    color: var(--text-muted, #909399);
    font-variant-numeric: tabular-nums;
  }
}

.wz-body {
  min-height: 240px;
}

.wz-lead {
  margin: 0 0 14px;
  font-size: 13px;
  line-height: 1.8;
  color: var(--text-primary, #303133);
}

.wz-note {
  margin: 12px 0 0;
  font-size: 12px;
  line-height: 1.7;
  color: var(--text-muted, #909399);
}

.wz-list {
  display: flex;
  flex-direction: column;
  gap: 12px;
  margin: 0;
  padding: 0;
  list-style: none;

  &-item {
    display: flex;
    align-items: flex-start;
    gap: 10px;
  }

  &-icon {
    flex-shrink: 0;
    margin-top: 1px;
    color: var(--color-primary, #409eff);
  }

  &-text {
    min-width: 0;
  }

  &-title {
    display: flex;
    align-items: center;
    gap: 2px;
    font-size: 13px;
    font-weight: 600;
    color: var(--text-primary, #303133);
    line-height: 1.6;
  }

  &-desc {
    font-size: 12px;
    line-height: 1.7;
    color: var(--text-secondary, #606266);
  }
}

.wz-flow {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  margin: 18px 0 4px;

  &-node {
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 8px 12px;
    border-radius: 10px;
    font-size: 12px;
    font-weight: 600;
    color: #fff;
  }

  &-work {
    background: linear-gradient(135deg, #6366f1, #818cf8);
  }

  &-rest {
    background: linear-gradient(135deg, #22a06b, #4ade80);
  }

  &-lock {
    background: linear-gradient(135deg, #64748b, #94a3b8);
  }

  &-arrow {
    color: var(--text-muted, #909399);
  }
}

.wz-inline-actions {
  margin-top: 14px;
  text-align: center;
}

.wz-subtitle {
  margin: 16px 0 8px;
  font-size: 12px;
  font-weight: 600;
  color: var(--text-secondary, #606266);
}

.wz-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.wz-chip {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 6px 10px;
  border: 1px solid var(--el-border-color, #dcdfe6);
  border-radius: 999px;
  background: transparent;
  font-size: 12px;
  color: var(--text-primary, #303133);
  cursor: pointer;
  transition: border-color 0.2s, color 0.2s, background-color 0.2s;

  &:hover {
    border-color: var(--color-primary, #409eff);
    color: var(--color-primary, #409eff);
    background: color-mix(in srgb, var(--color-primary, #409eff) 8%, transparent);
  }
}

.wz-kbd {
  display: inline-block;
  margin: 0 2px;
  padding: 1px 6px;
  border: 1px solid var(--el-border-color, #dcdfe6);
  border-bottom-width: 2px;
  border-radius: 4px;
  background: var(--bg-active-btn, #f5f7fa);
  font-size: 11px;
  font-weight: 600;
  line-height: 1.6;
  color: var(--text-primary, #303133);
}

.wz-kbd-plus {
  color: var(--text-muted, #909399);
}

.wz-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;

  &-right {
    display: flex;
    align-items: center;
    gap: 8px;
  }
}

.wz-skip {
  color: var(--text-muted, #909399);

  &:hover {
    color: var(--text-primary, #303133);
  }
}
</style>
