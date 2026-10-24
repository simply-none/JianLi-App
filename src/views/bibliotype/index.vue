<template>
  <layout-vue>
    <template #main>
      <div class="bibliotype-page">
        <div class="section">
          <h2 class="section-title">
            <LucideIcon name="BookMarked" />
            书籍排版
          </h2>
          <div class="info-card">
            <p class="page-desc">
              基于 bibliotype 的书籍级排版工作台（独立窗口运行）：支持 Markdown / HTML /
              TXT / docx / EPUB 导入，书籍级排版阅读、内容编辑，以及矢量 PDF
              导出（主进程打印引擎直出，落盘到缓存目录，文字可选中、体积小）。
            </p>
            <div class="feature-list">
              <div class="feature-item">
                <span class="feature-icon">📥</span>
                <span class="feature-text">导入：md / html / txt / docx / epub，缺字图片自动归入文字流</span>
              </div>
              <div class="feature-item">
                <span class="feature-icon">📖</span>
                <span class="feature-text">排版阅读：单页 / 连续滚动 / 古籍直排，双页对照</span>
              </div>
              <div class="feature-item">
                <span class="feature-icon">✏️</span>
                <span class="feature-text">编辑：书籍级内容编辑，保存后回写预览</span>
              </div>
              <div class="feature-item">
                <span class="feature-icon">📄</span>
                <span class="feature-text">导出：矢量 PDF（推荐）/ EPUB，落盘后可点击路径定位</span>
              </div>
            </div>
            <el-button
              type="primary"
              size="large"
              class="open-button"
              :loading="opening"
              @click="openWorkspace"
            >
              <LucideIcon name="ExternalLink" style="margin-right: 6px" />
              {{ opening ? '正在打开…' : '打开书籍排版工作台' }}
            </el-button>
            <p class="page-tip">
              工作台在独立窗口运行，可与本应用并存；导出的 PDF 落在设置的缓存目录下，
              点击成功提示中的路径即可在资源管理器中定位。
            </p>
            <p v-if="buildTime !== undefined" class="page-tip">
              工作台产物构建时间：{{ buildTimeLabel }}。若在 bibliotype
              仓库更新过导出代码，请在其目录执行 <code>npm run copy:demo</code> 后重启本应用。
            </p>
            <p v-else-if="workspaceReady === false" class="page-tip page-tip--warn">
              尚未发现工作台产物：请在 jianli-app 目录执行 <code>npm run copy:demo</code> 构建并拷贝。
            </p>
          </div>
        </div>
      </div>
    </template>
  </layout-vue>
</template>

<script setup lang="ts">
/**
 * 书籍排版（bibliotype）入口页
 *
 * bibliotype 工作台是独立前端（独立窗口加载，见 electron/main/module/bibliotype.ts），
 * 本页只做说明与入口：点击后经 IPC `bibliotype:open-workspace` 请求主进程
 * 打开 / 聚焦工作台窗口。同时展示工作台产物的构建时间——工作台加载的是
 * 拷贝进本仓库的 demo 构建产物，bibliotype 侧更新后必须 `npm run copy:demo`
 * 重拷，否则窗口里跑的是旧前端（曾因此表现为「改了代码没有任何效果」）。
 */
import { onMounted, ref } from 'vue';
import { ElMessage } from 'element-plus';
import LayoutVue from '@/components/layout.vue';
import LucideIcon from '@/components/LucideIcon.vue';

const opening = ref(false);
/** 工作台产物构建时间（undefined = dev server 模式；null = 产物缺失） */
const buildTime = ref<string | null | undefined>(undefined);
const workspaceReady = ref<boolean | undefined>(undefined);

const buildTimeLabel = ref('');

/** 请求主进程打开（或聚焦）工作台窗口 */
async function openWorkspace(): Promise<void> {
  opening.value = true;
  try {
    const result = (await window.ipcRenderer.handlePromise('bibliotype:open-workspace', {})) as {
      success: boolean;
      error?: string;
    };
    if (!result?.success) {
      ElMessage.error(`打开工作台失败：${result?.error ?? '未知错误'}`);
    }
  } catch (error) {
    ElMessage.error(`打开工作台失败：${error instanceof Error ? error.message : String(error)}`);
  } finally {
    opening.value = false;
  }
}

onMounted(async () => {
  try {
    const info = (await window.ipcRenderer.handlePromise('bibliotype:workspace-info', {})) as {
      entry?: string;
      isFile?: boolean;
      buildTime?: string;
      exists?: boolean;
    };
    workspaceReady.value = info?.exists !== false;
    if (info?.buildTime !== undefined) {
      const date = new Date(info.buildTime);
      buildTime.value = info.buildTime;
      buildTimeLabel.value = `${date.toLocaleString()}`;
    }
  } catch {
    /* 信息读取失败不影响入口功能 */
  }
});
</script>

<style scoped>
.bibliotype-page {
  padding: 16px;
}

.section-title {
  display: flex;
  align-items: center;
  gap: 8px;
  margin: 0 0 12px;
}

.page-desc {
  margin: 0 0 12px;
  line-height: 1.7;
  color: var(--el-text-color-primary);
}

.feature-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin-bottom: 16px;
}

.feature-item {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 13px;
  color: var(--el-text-color-regular);
}

.feature-icon {
  font-size: 16px;
}

.open-button {
  margin-bottom: 12px;
}

.page-tip {
  margin: 0;
  font-size: 12px;
  line-height: 1.6;
  color: var(--el-text-color-secondary);
}

.page-tip--warn {
  color: var(--el-color-warning, #e6a23c);
}

code {
  padding: 1px 5px;
  border-radius: 4px;
  background: var(--el-fill-color, #f0f0f0);
  font-size: 11px;
}
</style>
