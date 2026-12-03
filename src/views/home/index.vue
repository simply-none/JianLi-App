<template>
  <layout-vue>
    <template #main>
      <component :is="curComponent" />
      <!-- 新手引导高亮目标：设置 + 使用指南两个常显入口 -->
      <div
        id="guide-home-entry"
        class="home-quick-entries"
        :class="{ 'is-locked': currentStateKey === 'lock' }"
      >
        <el-popover placement="right" :width="100" trigger="contextmenu" :auto-close="3000">
          <template #reference>
            <LucideIcon class="entry-icon" name="Settings" @click="toSetting" :padding="12" :size="24" />
          </template>
          <div class="home-btns">
            <el-button type="primary" v-if="currentStateKey !== 'lock'" @click="startLockedFn">
              开启锁屏状态
            </el-button>
            <el-button v-if="currentStateKey === 'lock'" @click="closeLockedFn">
              开始工作
            </el-button>
            <el-button @click="closeHomeBtnsFn">隐藏操作按钮</el-button>
          </div>
        </el-popover>
        <LucideIcon
          class="entry-icon"
          name="CircleHelp"
          title="使用指南"
          @click="toGuide"
          :padding="12"
          :size="24"
        />
      </div>
      <!-- 首启提示：未看过引导时提示命令面板与使用指南，跳过/完成后消失 -->
      <div v-if="showGuideTip" class="guide-tip">
        <kbd>Ctrl</kbd>+<kbd>Space</kbd> 打开命令面板
        <span class="tip-divider">·</span>
        <span class="tip-link" @click="toGuide">看使用指南</span>
      </div>
    </template>
  </layout-vue>

</template>

<script setup>
import { ref, reactive, watch, computed, onMounted, onUnmounted, shallowRef } from 'vue';
import { useRouter, useRoute } from 'vue-router';
import { storeToRefs } from 'pinia';

import custom from '@/views/home/custom.vue';
import ImitationWindowsUpdate from '@/views/home/imitationWindowsUpdate.vue';
import MinimalClock from '@/views/home/minimalClock.vue';
import GitHubTheme from '@/views/home/githubTheme.vue';
import MotivationalQuote from '@/views/home/motivationalQuote.vue';
import TerminalTheme from '@/views/home/terminalTheme.vue';
import MusicPlayerTheme from '@/views/home/musicPlayerTheme.vue';
import WindowsDesktop from '@/views/home/windowsDesktop.vue';
import MacOSDesktop from '@/views/home/macOSDesktop.vue';
import NewsReader from '@/views/home/newsReader.vue';
import CodeEditorTheme from '@/views/home/codeEditorTheme.vue';
import SearchEngine from '@/views/home/searchEngine.vue';
import PoetryHome from '@/views/home/poetryHome.vue';
import LayoutVue from '@/components/layout.vue';
import useGlobalSetting from '@/store/useGlobalSetting';
import useTipsRuntime from '@/store/useTipsRuntime';
import useSafetyProtection from '@/store/useSafetyProtection';
import useOnboarding from '@/store/useOnboarding';
import { useTipsActions } from '@/store/useTipsActions';
import { ElMessage, ElMessageBox } from 'element-plus';

const router = useRouter();
const isHiddenHomeBtns = ref(false)
const { homeModeC, isIdleNow } = storeToRefs(useGlobalSetting());
const { currentStateKey } = storeToRefs(useTipsRuntime());
const { startScreenSaverFn, closeScreenSaverFn, injectState, endInjectedState } = useTipsActions();
const { verifyPassword } = useSafetyProtection();
const onboarding = useOnboarding();

/**
 * 首启提示条：只在「从没看过引导」且不在向导/演示中时出现；
 * 锁屏态不打扰（此时本来就是强制休息画面）。
 */
const showGuideTip = computed(
  () => onboarding.phase === 'idle' && onboarding.shouldShow && currentStateKey.value !== 'lock'
);
const curComponent = shallowRef(custom)

// 性能注意（见 2026-09-28 修复）：
// 此处监听「当前生效的 homeMode 条目」，原实现带 deep:true —— 而 getter 依赖
// isIdleNow → idleNow（1s 定时器），导致每秒对该深层对象（含 widgets 数组 / style 对象）
// 做一次完整递归遍历，并伴随 console.log 打印整个响应式对象，持续占用渲染主线程。
// homeMode 的写入均为整体替换引用，故只需浅层比较；日志同步移除。
// 另：getter 改为返回原始值（条目的 value，即模式编号），而非条目对象——
// 对象字面量在 key 缺失时每次都新建 {}，浅比较会恒不相等，导致 handler 空转。
const curHomeModeValue = computed(() => {
  const key = isIdleNow.value ? 'idle' : currentStateKey.value
  return homeModeC.value[key]?.value || ''
})

watch(curHomeModeValue, (modeValue) => {
  switch (modeValue) {
    case '1':
      curComponent.value = ImitationWindowsUpdate
      break;
    case '3':
      curComponent.value = custom
      break;
    case '4':
      curComponent.value = MinimalClock
      break;
    case '5':
      curComponent.value = GitHubTheme
      break;
    case '6':
      curComponent.value = MotivationalQuote
      break;
    case '7':
      curComponent.value = TerminalTheme
      break;
    case '8':
      curComponent.value = MusicPlayerTheme
      break;
    case '9':
      curComponent.value = WindowsDesktop
      break;
    case '10':
      curComponent.value = MacOSDesktop
      break;
    case '11':
      curComponent.value = NewsReader
      break;
    case '12':
      curComponent.value = CodeEditorTheme
      break;
    case '13':
      curComponent.value = SearchEngine
      break;
    case '14':
      curComponent.value = PoetryHome
      break;
  }
}, { immediate: true })

// 打开操作按钮
function openHomeBtnsFn() {
  isHiddenHomeBtns.value = true
  console.log('打开操作按钮')
}

// 关闭操作按钮
function closeHomeBtnsFn() {
  isHiddenHomeBtns.value = false
  console.log('关闭操作按钮')
}

function toggleComponent(status) {
  switch (status) {
    case 'work':
      return 'work'
    case 'rest':
      return 'rest'
  }
}

watch(() => currentStateKey.value, () => {
  // 首页展示组件模式变更
  toggleComponent(currentStateKey.value)
}, { immediate: true })

// 开启锁屏状态：向番茄钟（多状态提醒 id='pomodoro'）注入「强制锁屏」非序列状态（sequential:false），
// 结束后由主进程自动归位到 work/rest 序列循环
function startLockedFn() {
  injectState("pomodoro", "lock")
  closeHomeBtnsFn()
}

// 关闭锁屏状态
function closeLockedFn() {
  // 结束锁屏需要输入密码确认
  ElMessageBox.prompt('请输入密码', '确认关闭锁屏', {
    confirmButtonText: '确定',
    cancelButtonText: '取消',
    inputType: 'password',
  }).then(async ({ value }) => {
    const same = await verifyPassword(value);
    if (same) {
      closeScreenSaverFn()
      // 让主进程状态机解除「强制锁屏」非序列状态：
      // 按 lock 的 continueLoop（默认 true）归位到 work/rest 序列继续循环
      endInjectedState()
      closeHomeBtnsFn()
    }
    else {
      // 密码校验失败（新架构下密钥本机存在即可解密，失败即密码不匹配）：
      // 提供密保问题重置密码的出口
      ElMessageBox.confirm(
        '密码校验失败。可通过密保问题重置密码后重新设置。是否前往安全防护页重置密码？',
        '密码错误',
        {
          confirmButtonText: '前往重置密码',
          cancelButtonText: '再试一次',
          type: 'warning',
        }
      ).then(() => {
        // 先解除锁屏置顶，再跳转安全防护页重设密码
        // closeScreenSaverFn()
        endInjectedState()
        closeHomeBtnsFn()
        router.push('/safetyProtection')
      }).catch(() => {
        // 用户选择再试一次，保持锁屏状态
      })
    }
  }).catch(() => {
    ElMessage({
      type: 'info',
      message: '已取消'
    });
  });
}

function toSetting() {
  router.push('/setting');
}

// 使用指南 / 功能地图页
function toGuide() {
  router.push('/guide');
}
</script>

<style lang="scss" scoped>
.layout {
  :deep(.content) {
    .main {
      overflow: hidden;
    }
  }
}

// 右上角入口（设置 + 使用指南）：常显但低透明度，hover 恢复；锁屏态完全隐藏，
// 避免强制休息时可随手进设置绕过（原实现是 visibility: hidden + 仅 hover 显示，
// 新用户根本发现不了，故改为常显低透明度）。
.home-quick-entries {
  z-index: 9999;
  position: fixed;
  top: 0;
  right: 0;
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 2px;
  padding: 4px;

  .entry-icon {
    cursor: pointer;
    border-radius: 50%;
    opacity: 0.35;
    transition: opacity 0.18s, box-shadow 0.18s;

    &:hover {
      opacity: 1;
      box-shadow: 0px 0px 15px #818181;
    }
  }

  &.is-locked .entry-icon {
    opacity: 0;
    pointer-events: none;
  }
}

// 首启提示条：右下角一行小字，不拦截鼠标事件
.guide-tip {
  z-index: 9998;
  position: fixed;
  right: 12px;
  bottom: 10px;
  display: flex;
  align-items: center;
  gap: 3px;
  font-size: 12px;
  line-height: 1.6;
  color: var(--text-muted, #909399);
  opacity: 0.75;
  user-select: none;

  kbd {
    display: inline-block;
    padding: 0 4px;
    border: 1px solid var(--el-border-color, #dcdfe6);
    border-bottom-width: 2px;
    border-radius: 3px;
    background: var(--bg-active-btn, #f5f7fa);
    font-size: 11px;
    font-family: inherit;
    color: var(--text-secondary, #606266);
  }

  .tip-divider {
    margin: 0 2px;
  }

  .tip-link {
    color: var(--color-primary, #409eff);
    cursor: pointer;

    &:hover {
      text-decoration: underline;
    }
  }
}

.home-btns {
  width: 100%;

  display: flex;
  flex-direction: column;
  justify-content: center;
  align-items: center;
  gap: 18px;

  .el-button {
    width: 100%;
  }

  .el-button+.el-button {
    margin-left: 0px;
  }
}
</style>