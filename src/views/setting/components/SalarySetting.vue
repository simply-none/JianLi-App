<template>
  <div class="section">
    <h2 class="section-title">
      <LucideIcon name="Wallet" />
      工资设置
    </h2>

    <div class="salary-card">
      <div class="salary-card-title">薪资与作息</div>
      <div class="salary-row">
        <div class="salary-item">
          <span class="salary-item-label">月工资总额（元）</span>
          <el-input-number
            v-model="monthlySalary"
            :min="0"
            :max="100000000"
            :step="100"
            :precision="2"
            controls-position="right"
          />
        </div>
        <div class="salary-item">
          <span class="salary-item-label">月计算工作日（天）</span>
          <el-input-number
            v-model="monthlyWorkDays"
            :min="0.01"
            :max="31"
            :step="0.25"
            :precision="2"
            controls-position="right"
          />
        </div>
        <div class="salary-item">
          <span class="salary-item-label">上下班时间</span>
          <el-time-picker
            v-model="workRange"
            is-range
            format="HH:mm"
            value-format="HH:mm"
            range-separator="至"
            start-placeholder="上班"
            end-placeholder="下班"
          />
        </div>
      </div>
      <div class="salary-hint">日工时由上下班时间自动推算：{{ dailyWorkHours }} 小时（不扣午休）</div>
    </div>

    <div class="toggle-card">
      <span class="toggle-label">替换番茄钟时钟</span>
      <el-switch v-model="replaceCountdown" inline-prompt active-text="是" inactive-text="否" />
    </div>
    <div class="salary-hint salary-hint-outside">
      开启后，番茄钟小窗口的文本布局每秒显示今日累积工资（4 位小数），翻牌布局仍显示倒计时。
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onUnmounted, ref, watch } from 'vue'
import { storeToRefs } from 'pinia'
import LucideIcon from '@/components/LucideIcon.vue'
import useGlobalSetting from '@/store/useGlobalSetting'
import {
  DEFAULT_SALARY_SETTING,
  getDailyWorkMs,
  normalizeSalarySetting,
  type SalarySetting,
} from '@/utils/salary'

const globalSetting = useGlobalSetting()
const { salarySettingC } = storeToRefs(globalSetting)
const { setSalarySetting } = globalSetting

// 本地表单与 store 解耦：编辑后 200ms 防抖写回，避免每次按键都落库
const monthlySalary = ref<number>(DEFAULT_SALARY_SETTING.monthlySalary)
const monthlyWorkDays = ref<number>(DEFAULT_SALARY_SETTING.monthlyWorkDays)
const workRange = ref<string[] | null>([DEFAULT_SALARY_SETTING.workStart, DEFAULT_SALARY_SETTING.workEnd])
const replaceCountdown = ref<boolean>(DEFAULT_SALARY_SETTING.replaceCountdown)

// 回填期间抑制保存 watch，避免「写回 → 回填 → 再写回」循环
let suppressSync = false
let saveTimer: ReturnType<typeof setTimeout> | null = null

/** 从 store 归一化后回填表单（兼容历史脏数据） */
function fillForm(raw: unknown) {
  const s: SalarySetting = normalizeSalarySetting(raw)
  suppressSync = true
  monthlySalary.value = s.monthlySalary
  monthlyWorkDays.value = s.monthlyWorkDays
  workRange.value = [s.workStart, s.workEnd]
  replaceCountdown.value = s.replaceCountdown
  nextTick(() => { suppressSync = false })
}

watch(salarySettingC, (raw) => fillForm(raw), { immediate: true })

/** 当前表单对应的归一化配置 */
const formSetting = computed<SalarySetting>(() => normalizeSalarySetting({
  monthlySalary: monthlySalary.value,
  monthlyWorkDays: monthlyWorkDays.value,
  workStart: workRange.value?.[0],
  workEnd: workRange.value?.[1],
  replaceCountdown: replaceCountdown.value,
}))

/** 自动推算的日工时小时数，仅用于设置页提示 */
const dailyWorkHours = computed(() =>
  Number((getDailyWorkMs(formSetting.value) / 3_600_000).toFixed(2))
)

/** 防抖保存：归一化后交由 store 落基础表并广播到其它窗口 */
function scheduleSave() {
  if (suppressSync) return
  if (saveTimer) clearTimeout(saveTimer)
  saveTimer = setTimeout(() => {
    saveTimer = null
    setSalarySetting(formSetting.value)
  }, 200)
}

watch([monthlySalary, monthlyWorkDays, workRange, replaceCountdown], scheduleSave, { deep: true })

onUnmounted(() => {
  if (saveTimer) {
    clearTimeout(saveTimer)
    saveTimer = null
  }
})
</script>

<style scoped lang="scss">
.section {
  margin-bottom: 28px;

  .section-title {
    display: flex;
    align-items: center;
    gap: 10px;
    font-size: 16px;
    font-weight: 600;
    color: var(--text-primary);
    margin: 0 0 16px;
    padding-bottom: 10px;
    border-bottom: 1px solid transparent;
    background: linear-gradient(90deg, var(--color-primary), transparent) no-repeat left bottom / 100% 1px;

    .el-icon {
      color: var(--color-primary);
    }
  }
}

.salary-card {
  background: var(--bg-card);
  border: 1px solid var(--border-subtle);
  border-radius: var(--radius-card);
  padding: 20px;
  margin-bottom: 16px;

  .salary-card-title {
    font-size: 14px;
    font-weight: 500;
    color: var(--text-primary);
    margin-bottom: 16px;
  }

  .salary-row {
    display: flex;
    flex-wrap: wrap;
    gap: 24px;
  }

  .salary-item {
    display: flex;
    flex-direction: column;
    gap: 8px;

    .salary-item-label {
      font-size: 13px;
      color: var(--text-secondary);
    }
  }

  .salary-hint {
    margin-top: 16px;
    font-size: 12px;
    color: var(--text-muted);
  }
}

.toggle-card {
  display: flex;
  align-items: center;
  justify-content: space-between;
  background: var(--bg-card);
  border: 1px solid var(--border-subtle);
  border-radius: var(--radius-card);
  padding: 16px 20px;
  margin-bottom: 16px;

  .toggle-label {
    font-size: 14px;
    font-weight: 500;
    color: var(--text-primary);
  }
}

.salary-hint-outside {
  display: block;
  margin: -8px 0 16px;
  font-size: 12px;
  color: var(--text-muted);
}
</style>
