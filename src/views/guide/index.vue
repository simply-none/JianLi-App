<template>
  <layout-vue>
    <template #main>
      <div class="guide-page">
        <!-- 顶部说明 + 重播引导 -->
        <div class="guide-hero">
          <div class="hero-main">
            <h2 class="hero-title">
              <LucideIcon name="GraduationCap" :size="20" />
              使用指南
            </h2>
            <p class="hero-desc">
              渐离App 以「工作到点强制休息」为核心：番茄钟提醒你起身，桌面小组件把常用信息摆在首页，
              剩下的 40 多项功能按用途收在侧边栏里。下面是全部功能的一句话说明，点卡片即可直达。
            </p>
            <div class="hero-kbd">
              随时按
              <kbd>Ctrl</kbd>
              <span class="kbd-plus">+</span>
              <kbd>Space</kbd>
              打开命令面板，直接搜索功能、笔记、待办和习惯。
            </div>
          </div>
          <div class="hero-actions">
            <el-button type="primary" @click="replayGuide">
              <LucideIcon name="Play" :size="14" style="margin-right: 6px" />
              重新播放新手引导
            </el-button>
          </div>
        </div>

        <!-- 搜索 -->
        <div class="guide-toolbar">
          <el-input
            v-model="keyword"
            class="guide-search"
            placeholder="搜索功能，例如 记账 / 截图 / 备份 / 番茄钟"
            clearable
          >
            <template #prefix>
              <LucideIcon name="Search" :size="14" class="search-icon" />
            </template>
          </el-input>
          <span class="result-count">共 {{ total }} 项功能</span>
        </div>

        <div v-if="!groups.length" class="guide-empty">
          没有找到匹配的功能，换个关键词试试。
        </div>

        <!-- 分组卡片 -->
        <div v-for="group in groups" :key="group.label" class="guide-group">
          <div class="group-head">
            <span class="group-label">{{ group.label }}</span>
            <span class="group-desc">{{ group.desc }}</span>
          </div>
          <div class="card-grid">
            <button
              v-for="item in group.items"
              :key="item.name"
              class="guide-card"
              :title="item.desc"
              @click="openFeature(item.name)"
            >
              <LucideIcon :name="item.icon" :size="18" class="card-icon" />
              <div class="card-body">
                <div class="card-title">{{ item.title }}</div>
                <div class="card-desc">{{ item.desc }}</div>
              </div>
              <LucideIcon name="ChevronRight" :size="14" class="card-arrow" />
            </button>
          </div>
        </div>

        <!-- 快捷键速查 -->
        <div class="guide-shortcuts">
          <div class="shortcut-title">快捷键与入口速查</div>
          <ul class="shortcut-list">
            <li v-for="item in SHORTCUTS" :key="item.keys" class="shortcut-item">
              <span class="shortcut-keys">
                <kbd v-for="key in item.keys.split('+')" :key="key">{{ key.trim() }}</kbd>
              </span>
              <span class="shortcut-desc">{{ item.desc }}</span>
            </li>
          </ul>
        </div>
      </div>
    </template>
  </layout-vue>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue';
import { useRouter } from 'vue-router';
import { ElMessage } from 'element-plus';
import LayoutVue from '@/components/layout.vue';
import LucideIcon from '@/components/LucideIcon.vue';
import { enrichedRouters, menuGroupDefs } from '@/constants/menu';
import { GROUP_DOCS, getFeatureDesc } from '@/constants/featureDocs';
import { ONBOARDING_RESTART_EVENT } from '@/store/useOnboarding';

const router = useRouter();
const keyword = ref('');

/**
 * 功能清单：数据来自 constants/menu（侧边栏单一数据源），但**不**按用户隐藏配置过滤 ——
 * 「有哪些功能」属于引导内容，隐藏菜单项的用户也应该能在指南里看到。
 */
const allGroups = computed(() =>
  menuGroupDefs.map((group) => ({
    label: group.label,
    desc: GROUP_DOCS[group.label] || '',
    items: group.names
      .map((name) => enrichedRouters.find((r) => r.name === name))
      .filter((r): r is NonNullable<typeof r> => Boolean(r))
      .map((r) => ({
        name: String(r.name),
        title: (r.meta?.title as string) || String(r.name),
        icon: (r.meta?.icon as string) || 'Settings',
        desc: getFeatureDesc(String(r.name)),
      })),
  })),
);

/** 关键词过滤（标题 + 说明，不区分大小写） */
const groups = computed(() => {
  const kw = keyword.value.trim().toLowerCase();
  if (!kw) return allGroups.value;
  return allGroups.value
    .map((group) => ({
      ...group,
      items: group.items.filter(
        (item) =>
          item.title.toLowerCase().includes(kw) || item.desc.toLowerCase().includes(kw),
      ),
    }))
    .filter((group) => group.items.length > 0);
});

const total = computed(() => groups.value.reduce((sum, group) => sum + group.items.length, 0));

/** 快捷键速查：文案与现有实现一致，不新增真实绑定 */
const SHORTCUTS = [
  { keys: 'Ctrl+Space', desc: '打开命令面板，搜索功能 / 笔记 / 待办 / 习惯 / 倒计时' },
  { keys: '左上返回键', desc: '任意页面回到番茄钟首页' },
  { keys: 'PanelTop / PanelLeft', desc: '顶部栏与侧边栏的显示/隐藏按钮（在顶部栏右侧）' },
  { keys: '右上齿轮', desc: '首页进入设置（番茄钟时长、缓存、安全等）' },
];

function openFeature(name: string): void {
  router.push({ name }).catch(() => {
    ElMessage.warning('该功能暂不可用，可稍后重试');
  });
}

/** 重播引导：由常驻的 OnboardingHost 监听（会先把用户带回首页） */
function replayGuide(): void {
  window.dispatchEvent(new Event(ONBOARDING_RESTART_EVENT));
  ElMessage.success('已重新开始新手引导');
}
</script>

<style scoped lang="scss">
.guide-page {
  width: 100%;
  min-height: 100%;
  padding: 16px 18px 24px;
  box-sizing: border-box;
}

/* ===== 顶部 ===== */
.guide-hero {
  display: flex;
  align-items: flex-start;
  gap: 16px;
  justify-content: space-between;
  padding: 16px 18px;
  margin-bottom: 16px;
  border-radius: var(--radius-card, 12px);
  background: var(--bg-card, rgba(255, 255, 255, 0.6));
  border: 1px solid var(--border-subtle, rgba(0, 0, 0, 0.06));
}

.hero-main {
  min-width: 0;
}

.hero-title {
  display: flex;
  align-items: center;
  gap: 8px;
  margin: 0 0 8px;
  font-size: 18px;
  font-weight: 700;
  color: var(--text-primary, #303133);
}

.hero-desc {
  margin: 0 0 10px;
  font-size: 13px;
  line-height: 1.8;
  color: var(--text-secondary, #606266);
}

.hero-kbd {
  font-size: 12px;
  line-height: 1.8;
  color: var(--text-muted, #909399);
}

.hero-actions {
  flex-shrink: 0;
}

/* ===== 搜索 ===== */
.guide-toolbar {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-bottom: 18px;
}

.guide-search {
  max-width: 420px;
}

.search-icon {
  color: var(--text-muted, #909399);
}

.result-count {
  font-size: 12px;
  color: var(--text-muted, #909399);
  font-variant-numeric: tabular-nums;
}

.guide-empty {
  padding: 48px 0;
  text-align: center;
  font-size: 13px;
  color: var(--text-muted, #909399);
}

/* ===== 分组 ===== */
.guide-group {
  margin-bottom: 20px;
}

.group-head {
  display: flex;
  align-items: baseline;
  gap: 10px;
  margin-bottom: 10px;
  padding-left: 2px;
}

.group-label {
  font-size: 14px;
  font-weight: 700;
  color: var(--text-primary, #303133);
}

.group-desc {
  font-size: 12px;
  color: var(--text-muted, #909399);
}

.card-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(268px, 1fr));
  gap: 10px;
}

.guide-card {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  width: 100%;
  padding: 12px 14px;
  text-align: left;
  border-radius: var(--radius-card, 10px);
  border: 1px solid var(--border-subtle, rgba(0, 0, 0, 0.07));
  background: var(--bg-card, rgba(255, 255, 255, 0.55));
  color: inherit;
  cursor: pointer;
  transition: border-color 0.18s, transform 0.18s, background-color 0.18s;

  &:hover {
    border-color: var(--color-primary, #409eff);
    transform: translateY(-1px);

    .card-arrow {
      color: var(--color-primary, #409eff);
      opacity: 1;
    }
  }
}

.card-icon {
  flex-shrink: 0;
  margin-top: 1px;
  color: var(--color-primary, #409eff);
}

.card-body {
  min-width: 0;
  flex: 1;
}

.card-title {
  font-size: 13px;
  font-weight: 650;
  color: var(--text-primary, #303133);
  line-height: 1.5;
}

.card-desc {
  margin-top: 2px;
  font-size: 12px;
  line-height: 1.6;
  color: var(--text-secondary, #606266);
}

.card-arrow {
  flex-shrink: 0;
  margin-top: 2px;
  color: var(--text-muted, #909399);
  opacity: 0.5;
  transition: color 0.18s, opacity 0.18s;
}

/* ===== 快捷键 ===== */
.guide-shortcuts {
  margin-top: 24px;
  padding: 14px 16px;
  border-radius: var(--radius-card, 12px);
  border: 1px dashed var(--border-subtle, rgba(0, 0, 0, 0.1));
}

.shortcut-title {
  margin-bottom: 10px;
  font-size: 13px;
  font-weight: 700;
  color: var(--text-primary, #303133);
}

.shortcut-list {
  margin: 0;
  padding: 0;
  list-style: none;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.shortcut-item {
  display: flex;
  align-items: center;
  gap: 12px;
  font-size: 12px;
  color: var(--text-secondary, #606266);
}

.shortcut-keys {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  min-width: 148px;
}

.shortcut-desc {
  line-height: 1.6;
}

kbd {
  display: inline-block;
  padding: 1px 6px;
  border: 1px solid var(--el-border-color, #dcdfe6);
  border-bottom-width: 2px;
  border-radius: 4px;
  background: var(--bg-active-btn, #f5f7fa);
  font-size: 11px;
  font-weight: 600;
  color: var(--text-primary, #303133);
  font-family: inherit;
}

.kbd-plus {
  color: var(--text-muted, #909399);
}
</style>
