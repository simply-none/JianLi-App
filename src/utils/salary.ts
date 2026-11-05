/**
 * 工资设置与「今日累积工资」计算工具。
 * 设置页与番茄钟小窗口共用同一套配置结构与计算口径，避免两端公式漂移。
 * 配置以 JSON 对象存于基础表 basic_info 的 salarySetting 键。
 */

/** 工资设置字段 */
export interface SalarySetting {
  /** 月工资总额（元） */
  monthlySalary: number
  /** 月计算工作日（天） */
  monthlyWorkDays: number
  /** 上班时间，HH:mm */
  workStart: string
  /** 下班时间，HH:mm */
  workEnd: string
  /** 是否用小窗口累积工资替换番茄钟倒计时 */
  replaceCountdown: boolean
}

/** 基础表 basic_info 中的存储键 */
export const SALARY_STORE_KEY = 'salarySetting'

/** 默认配置：8000 元 / 21.75 天 / 09:00-18:00（日工时 9h）/ 不替换 */
export const DEFAULT_SALARY_SETTING: SalarySetting = {
  monthlySalary: 8000,
  monthlyWorkDays: 21.75,
  workStart: '09:00',
  workEnd: '18:00',
  replaceCountdown: false,
}

const HHMM_RE = /^(\d{1,2}):(\d{2})$/

/** 把 HH:mm 解析为当天 0 点起的分钟数；非法值返回 null */
export function parseHHmm(value: unknown): number | null {
  if (typeof value !== 'string') return null
  const matched = HHMM_RE.exec(value.trim())
  if (!matched) return null
  const hour = Number(matched[1])
  const minute = Number(matched[2])
  if (hour < 0 || hour > 23 || minute < 0 || minute > 59) return null
  return hour * 60 + minute
}

/**
 * 配置归一化：兼容历史双重序列化成 JSON 字符串的值，
 * 并对非数值、非正数、非法时间、下班不晚于上班等脏数据回退默认值，杜绝 NaN/除零。
 */
export function normalizeSalarySetting(raw: unknown): SalarySetting {
  let value: any = raw
  if (typeof value === 'string') {
    try {
      value = JSON.parse(value)
    } catch {
      value = null
    }
  }
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return { ...DEFAULT_SALARY_SETTING }
  }

  const positiveNumber = (input: unknown, fallback: number): number => {
    const num = typeof input === 'string' ? Number(input) : input
    return typeof num === 'number' && Number.isFinite(num) && num > 0 ? num : fallback
  }

  const monthlySalary = positiveNumber(value.monthlySalary, DEFAULT_SALARY_SETTING.monthlySalary)
  const monthlyWorkDays = positiveNumber(value.monthlyWorkDays, DEFAULT_SALARY_SETTING.monthlyWorkDays)
  const replaceCountdown = value.replaceCountdown === true || value.replaceCountdown === 1

  // 上下班时间必须同时合法且下班晚于上班，否则整组回退默认作息
  let workStart = parseHHmm(value.workStart) !== null ? (value.workStart as string).trim() : DEFAULT_SALARY_SETTING.workStart
  let workEnd = parseHHmm(value.workEnd) !== null ? (value.workEnd as string).trim() : DEFAULT_SALARY_SETTING.workEnd
  const startMin = parseHHmm(workStart)
  const endMin = parseHHmm(workEnd)
  if (startMin === null || endMin === null || endMin <= startMin) {
    workStart = DEFAULT_SALARY_SETTING.workStart
    workEnd = DEFAULT_SALARY_SETTING.workEnd
  }

  return { monthlySalary, monthlyWorkDays, workStart, workEnd, replaceCountdown }
}

/** 日工时毫秒数 = 下班时间 − 上班时间（不扣午休）；始终为正数 */
export function getDailyWorkMs(setting: SalarySetting): number {
  const s = normalizeSalarySetting(setting)
  const startMin = parseHHmm(s.workStart) ?? 0
  const endMin = parseHHmm(s.workEnd) ?? 0
  const minutes = endMin - startMin
  return minutes > 0 ? minutes * 60_000 : 9 * 60 * 60_000
}

/**
 * 按当前时间重算「今日累积工资」，无状态纯函数：
 * - 上班前返回 0（跨天自然归零）；
 * - 工作区间内按秒线性累加；
 * - 到下班时间封顶为当日满额（月薪 ÷ 月计算工作日），之后不再增长。
 * 不落库累计值，避免关窗、休眠、系统时钟变更导致的漂移。
 */
export function calcTodaySalary(setting: SalarySetting, now: number): number {
  const s = normalizeSalarySetting(setting)
  const daySalary = s.monthlySalary / s.monthlyWorkDays
  const dailyWorkMs = getDailyWorkMs(s)
  if (!Number.isFinite(daySalary) || dailyWorkMs <= 0) return 0

  const nowDate = new Date(now)
  const startMin = parseHHmm(s.workStart) ?? 0
  const startTs = new Date(
    nowDate.getFullYear(),
    nowDate.getMonth(),
    nowDate.getDate(),
    Math.floor(startMin / 60),
    startMin % 60,
    0,
    0,
  ).getTime()

  const elapsed = Math.min(Math.max(now - startTs, 0), dailyWorkMs)
  return daySalary * (elapsed / dailyWorkMs)
}

/** 纯数字 4 位小数、不加千分位分隔符与货币符号，例如 1234.5678 */
export function formatSalary(amount: number): string {
  return Number.isFinite(amount) && amount >= 0 ? amount.toFixed(4) : '0.0000'
}
