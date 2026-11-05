<template>
  <div class="layout-simple">
    <template v-if="enabled">
    <div class="theme-switch" @click.stop="$emit('cycle-theme')">
      <div class="switch-icon">◉</div>
    </div>

    <div class="status-section">
      <div class="status-indicator">
        <div class="status-dot"></div>
      </div>
      <div class="status-info">
        <div class="status-label">{{ statusLabel }}</div>
      </div>
    </div>

    <div class="countdown-section">
      <div class="countdown-value">{{ showSalary ? salaryText : countdown }}</div>
    </div>
    </template>
    <div v-else class="pomodoro-mini-disabled">番茄钟已关闭</div>
  </div>
</template>

<script setup lang="ts">
// 累积工资显示：showSalary 为真时展示 salaryText，否则仍展示倒计时
withDefaults(defineProps<{
  status: string
  countdown: string
  progress: number
  statusLabel: string
  statusSubtitle: string
  enabled: boolean
  salaryText?: string
  showSalary?: boolean
}>(), {
  enabled: true,
  salaryText: '',
  showSalary: false,
})

defineEmits<{
  (e: 'cycle-theme'): void
}>()
</script>

<style lang="scss" scoped>
.layout-simple {
  width: 100%;
  height: 100%;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 0.5em;
  position: relative;

  .theme-switch {
    position: absolute;
    top: 4%;
    right: 5%;
    width: 1.8em;
    height: 1.8em;
    min-width: 14px;
    min-height: 14px;
    border-radius: 50%;
    display: flex;
    align-items: center;
    justify-content: center;
    cursor: pointer;
    transition: all 0.25s ease;
    background: var(--skin-btn-bg);
    border: 1px solid var(--skin-border);

    &:hover {
      transform: scale(1.15);
      background: var(--skin-btn-hover);
      box-shadow: 0 0 0.8em var(--skin-dot-glow);
    }

    .switch-icon {
      font-size: 0.8em;
      color: var(--skin-dot);
      line-height: 1;
    }
  }

  .status-section {
    display: flex;
    align-items: center;
    gap: 0.5em;
    flex-shrink: 0;

    .status-indicator {
      flex-shrink: 0;
      display: flex;
      align-items: center;
      justify-content: center;
      -webkit-app-region: drag;

      .status-dot {
        width: 1em;
        height: 1em;
        min-width: 8px;
        min-height: 8px;
        border-radius: 50%;
        animation: pulse 2s infinite;
        background: var(--skin-dot);
        box-shadow: 0 0 0.8em var(--skin-dot-glow);
      }
    }

    .status-info {
      display: flex;
      align-items: center;

      .status-label {
        font-size: 1.2em;
        font-weight: 600;
        line-height: 1.2;
        white-space: nowrap;
      }
    }
  }

  .countdown-section {
    display: flex;
    justify-content: center;
    align-items: center;
    flex: 1;
    min-height: 0;

    .countdown-value {
      font-size: clamp(20px, 10vmin, 42px);
      font-weight: 900;
      font-family: 'SF Mono', Monaco, 'Consolas', monospace;
      color: var(--skin-text-primary);
      text-shadow: 0 0.1em 0.3em var(--skin-dot-glow);
      line-height: 1;
      white-space: nowrap;
    }
  }
}

@keyframes pulse {
  0%, 100% {
    transform: scale(1);
    opacity: 1;
  }
  50% {
    transform: scale(1.2);
    opacity: 0.7;
  }
}
</style>
