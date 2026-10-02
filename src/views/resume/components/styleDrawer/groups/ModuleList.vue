<template>
  <div class="module-list">
    <div v-for="(m, idx) in modules" :key="m.id" class="module-card" :class="{ 'is-hidden': !m.visible }">
      <!-- 卡片头：显隐 / 名称 / 排序 / 重置 / 展开 -->
      <div class="card-head" @click="toggleExpand(m.id)">
        <el-tooltip :content="m.visible ? '隐藏模块' : '显示模块'" placement="top">
          <button class="icon-btn" @click.stop="toggleVisible(m)">
            <LucideIcon :name="m.visible ? 'Eye' : 'EyeOff'" :size="14" />
          </button>
        </el-tooltip>
        <span class="card-title">
          {{ moduleLabel(m) }}
          <span v-if="isCustom(m)" class="custom-badge">自定义</span>
        </span>
        <span class="card-spacer" />
        <el-tooltip content="上移" placement="top">
          <button class="icon-btn" :disabled="idx === 0" @click.stop="move(idx, -1)">
            <LucideIcon name="ArrowUp" :size="13" />
          </button>
        </el-tooltip>
        <el-tooltip content="下移" placement="top">
          <button class="icon-btn" :disabled="idx === modules.length - 1" @click.stop="move(idx, 1)">
            <LucideIcon name="ArrowDown" :size="13" />
          </button>
        </el-tooltip>
        <el-tooltip content="重置本模块排版" placement="top">
          <button class="icon-btn" @click.stop="resetModule(m, idx)">
            <LucideIcon name="RotateCcw" :size="13" />
          </button>
        </el-tooltip>
        <LucideIcon :name="expandedId === m.id ? 'ChevronUp' : 'ChevronDown'" :size="14" class="expand-icon" />
      </div>

      <!-- 卡片体：按模块类型展开对应配置组 + 原子字段行 -->
      <div v-if="expandedId === m.id" class="card-body" @click.stop>
        <!-- 标题文案覆盖 + 标题样式同步（有标题的模块共用；自定义模块文案跟内容层，不提供覆盖） -->
        <div v-if="m.title" class="g-row title-row">
          <template v-if="!isCustom(m)">
            <span class="g-label">标题文案</span>
            <el-input
              :model-value="m.titleText || ''"
              size="small"
              class="title-text-input"
              maxlength="20"
              clearable
              :placeholder="`默认「${moduleLabel(m)}」`"
              @update:model-value="setTitleText(m, $event)"
            />
          </template>
          <el-button v-if="otherTitledCount(m) > 0" size="small" text class="sync-btn" @click="syncTitleStyle(m)">
            <LucideIcon name="Copy" :size="12" />
            <span>同步标题样式（{{ otherTitledCount(m) }}）</span>
          </el-button>
        </div>

        <!-- 基本信息 -->
        <template v-if="m.id === 'basics' && m.header">
          <BasicsHeaderGroup :model="m.header" @change="notify" />
        </template>

        <!-- 自定义模块（行结构样式组） -->
        <template v-else-if="isCustom(m)">
          <div class="group-caption">章节标题</div>
          <SectionTitleGroup v-if="m.title" :model="m.title" @change="notify" />
          <template v-if="m.customRows">
            <div class="g-row">
              <span class="g-label">行间距 {{ m.customRows.rowGap }}px</span>
              <el-slider v-model="m.customRows.rowGap" size="small" :min="0" :max="20" :step="1" class="slider" @input="notify" />
            </div>
            <div class="g-row">
              <span class="g-label">行内块间距 {{ m.customRows.blockGap }}px</span>
              <el-slider v-model="m.customRows.blockGap" size="small" :min="0" :max="24" :step="1" class="slider" @input="notify" />
            </div>
            <div class="group-caption">行内块样式（标题/文本同行可分区，列表/段落独占整行）</div>
            <TextStyleRow label="标题块" :model="m.customRows.heading" @change="notify" />
            <TextStyleRow label="文本块" :model="m.customRows.text" @change="notify" />
            <TextStyleRow label="段落块" :model="m.customRows.textbox" @change="notify" />
            <div class="group-caption">列表</div>
            <ListStyleGroup :model="m.customRows.list" @change="notify" />
          </template>
        </template>

        <!-- 条目型固定模块（教育/工作/项目） -->
        <template v-else-if="m.title && m.entryHeader && m.list">
          <div class="group-caption">章节标题</div>
          <SectionTitleGroup :model="m.title" @change="notify" />
          <div class="group-caption">条目头</div>
          <EntryHeaderGroup :model="m.entryHeader" :field-labels="ENTRY_FIELD_LABELS[m.id] || {}" @change="notify" />
          <div class="group-caption">描述列表</div>
          <ListStyleGroup :model="m.list" @change="notify" />
        </template>

        <!-- 技能特长 -->
        <template v-else-if="m.id === 'skills' && m.dots">
          <div class="group-caption">章节标题</div>
          <SectionTitleGroup :model="m.title!" @change="notify" />
          <div class="group-caption">熟练度圆点</div>
          <SkillsDotsGroup :model="m.dots" @change="notify" />
        </template>

        <!-- 自我评价 -->
        <template v-else-if="m.id === 'evaluation' && m.title">
          <div class="group-caption">章节标题</div>
          <SectionTitleGroup :model="m.title" @change="notify" />
        </template>

        <!-- 原子字段调试行 -->
        <div class="group-caption">原子字段（实时调试）</div>
        <TextStyleRow
          v-for="meta in fieldMetas(m)"
          :key="meta.id"
          :label="meta.label"
          :model="ensureField(m, meta.id, fieldBase(m, meta.id))"
          @change="notify"
        />
      </div>
    </div>
    <div class="module-tip">模块按此顺序渲染，可用 ↑ ↓ 调整；眼睛控制显隐；自定义模块在编辑器底部添加</div>
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import LucideIcon from '@/components/LucideIcon.vue'
import TextStyleRow from './TextStyleRow.vue'
import BasicsHeaderGroup from './BasicsHeaderGroup.vue'
import SectionTitleGroup from './SectionTitleGroup.vue'
import EntryHeaderGroup from './EntryHeaderGroup.vue'
import ListStyleGroup from './ListStyleGroup.vue'
import SkillsDotsGroup from './SkillsDotsGroup.vue'
import { MODULE_FIELD_META, ENTRY_FIELD_LABELS, type FieldMeta } from './moduleMeta'
import { MODULE_LABELS, defaultLayoutConfig, createCustomModuleStyle } from '../../../engine/defaultConfig'
import type { ModuleId, ModuleStyle, TextStyle } from '../../../engine/types'

/**
 * 模块列表（排版核心区）
 * 每个模块一张卡片：显隐/上下移排序/重置/手风琴展开；自定义模块按形态展示配置组。
 * 支持标题文案覆盖与标题样式一键同步；控件直接 mutate 传入的 modules 数组（reactive draft 子树）并通知父级。
 */
const props = defineProps<{
  /** 模块配置数组（draft 内引用，直接修改） */
  modules: ModuleStyle[]
}>()

const emit = defineEmits<{
  /** 配置变更通知 */
  (e: 'change'): void
}>()

/** 当前展开的模块 id（手风琴） */
const expandedId = ref<string | null>(null)

/** 通用兜底基础样式 */
const BASE_TEXT: TextStyle = {
  visible: true,
  size: 'base',
  weight: 400,
  ink: 900,
  italic: false,
}

/** 通知父级配置变更 */
function notify() {
  emit('change')
}

/**
 * 是否自定义模块
 * @param m 模块配置
 */
function isCustom(m: ModuleStyle): boolean {
  return m.id.startsWith('custom:')
}

/**
 * 模块卡片显示名
 * @param m 模块配置
 */
function moduleLabel(m: ModuleStyle): string {
  if (isCustom(m)) return m.customTitle || '自定义模块'
  return (MODULE_LABELS as Record<string, string>)[m.id] || m.id
}

/**
 * 切换手风琴展开
 * @param id 模块 id
 */
function toggleExpand(id: string) {
  expandedId.value = expandedId.value === id ? null : id
}

/**
 * 切换模块显隐
 * @param m 模块配置
 */
function toggleVisible(m: ModuleStyle) {
  m.visible = !m.visible
  notify()
}

/**
 * 移动模块顺序
 * @param idx 模块下标
 * @param dir 方向（-1 上移 / 1 下移）
 */
function move(idx: number, dir: -1 | 1) {
  const target = idx + dir
  if (target < 0 || target >= props.modules.length) return
  const arr = props.modules
  ;[arr[idx], arr[target]] = [arr[target], arr[idx]]
  notify()
}

/**
 * 重置本模块排版为默认值（保留显隐与位置；自定义模块按其标题重建行结构默认样式）
 * @param m 模块配置
 * @param idx 模块下标（原位替换，保持顺序与响应式）
 */
async function resetModule(m: ModuleStyle, idx: number) {
  try {
    await ElMessageBox.confirm(`确定将「${moduleLabel(m)}」的排版恢复为默认？`, '重置模块', {
      type: 'warning',
      confirmButtonText: '重置',
      cancelButtonText: '取消',
    })
  } catch {
    return
  }
  const d = isCustom(m)
    ? createCustomModuleStyle(m.id.slice('custom:'.length), m.customTitle || '')
    : JSON.parse(JSON.stringify(defaultLayoutConfig.modules.find((x) => x.id === m.id) || null))
  if (!d) return
  props.modules.splice(idx, 1, { ...d, visible: m.visible })
  notify()
  ElMessage.success('模块排版已重置（点击「完成」应用）')
}

/**
 * 标题文案覆盖：空值时删除覆盖键，回退模块内置名
 * @param m 模块配置
 * @param value 输入的标题文案
 */
function setTitleText(m: ModuleStyle, value: string) {
  const t = String(value || '').trim()
  if (t) m.titleText = t
  else delete m.titleText
  notify()
}

/**
 * 其他带标题的模块数量（为 0 时隐藏同步按钮）
 * @param m 当前模块
 */
function otherTitledCount(m: ModuleStyle): number {
  return props.modules.filter((x) => x !== m && x.title).length
}

/**
 * 把当前模块的标题样式（文本/装饰线/与正文间距）一键同步到其余带标题的模块
 * @param m 源模块
 */
async function syncTitleStyle(m: ModuleStyle) {
  const targets = props.modules.filter((x) => x !== m && x.title)
  if (!m.title || targets.length === 0) return
  try {
    await ElMessageBox.confirm(
      `将把「${moduleLabel(m)}」的标题样式同步到其余 ${targets.length} 个模块，确定？`,
      '同步标题样式',
      { type: 'warning', confirmButtonText: '同步', cancelButtonText: '取消' }
    )
  } catch {
    return
  }
  const snapshot = JSON.parse(JSON.stringify(m.title))
  targets.forEach((x) => {
    x.title = JSON.parse(JSON.stringify(snapshot))
  })
  notify()
  ElMessage.success(`已同步到 ${targets.length} 个模块`)
}

/**
 * 取字段行元数据（固定模块查表；自定义模块无原子字段行——样式走 customRows 组）
 * @param m 模块配置
 * @returns 字段元数据列表
 */
function fieldMetas(m: ModuleStyle): FieldMeta[] {
  if (isCustom(m)) return []
  return MODULE_FIELD_META[m.id as ModuleId] || []
}

/**
 * 取字段继承基础样式（fields 覆盖前的基础，保证覆盖语义正确）
 * @param m 模块配置
 * @param fid 字段 id
 * @returns 基础 TextStyle
 */
function fieldBase(m: ModuleStyle, fid: string): TextStyle {
  // 描述类字段继承列表文本样式
  if (fid === 'description' && m.list) return m.list.text
  // 文本类字段继承模块文本样式（skills 的 skillName / evaluation 的 text）
  if (m.textStyle && (fid === 'text' || fid === 'skillName')) return m.textStyle
  // 条目头字段继承条目头基础样式（basics 无条目头，走通用默认）
  if (m.entryHeader && fid !== 'date') return m.entryHeader.textStyle
  return BASE_TEXT
}

/**
 * 取字段完整样式对象（不存在或为 Partial 时按 base 补全一次并写回，之后幂等返回同一引用，
 * 避免每次渲染都新建对象触发递归更新）
 * @param m 模块配置
 * @param fid 字段 id
 * @param base 字段继承基础样式
 * @returns 完整 TextStyle 引用
 */
function ensureField(m: ModuleStyle, fid: string, base: TextStyle): TextStyle {
  if (!m.fields) m.fields = {}
  const existing = m.fields[fid]
  // 已是完整对象（含 visible 布尔标记）时直接返回，不重复写回
  if (existing && typeof existing.visible === 'boolean') {
    return existing as TextStyle
  }
  const full: TextStyle = {
    ...base,
    ...(existing || {}),
  }
  m.fields[fid] = full
  return full
}
</script>

<style scoped>
.module-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.module-card {
  border: 1px solid var(--border-subtle);
  border-radius: 8px;
  background: var(--bg-card);
  overflow: hidden;
}
.module-card.is-hidden .card-title {
  opacity: 0.45;
}
.card-head {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 8px 10px;
  cursor: pointer;
}
.card-head:hover {
  background: var(--bg-hover);
}
.card-title {
  font-size: 13px;
  font-weight: 600;
  color: var(--text-primary);
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
}
.custom-badge {
  font-size: 10px;
  font-weight: 400;
  color: var(--text-muted);
  border: 1px solid var(--border-subtle);
  border-radius: 4px;
  padding: 0 4px;
  line-height: 16px;
  flex-shrink: 0;
}
.card-spacer {
  flex: 1;
}
.icon-btn {
  border: none;
  background: transparent;
  cursor: pointer;
  color: inherit;
  padding: 3px;
  border-radius: 4px;
  display: inline-flex;
}
.icon-btn:hover:not(:disabled) {
  background: var(--bg-hover);
}
.icon-btn:disabled {
  opacity: 0.3;
  cursor: default;
}
.expand-icon {
  color: var(--text-muted);
  flex-shrink: 0;
}
.card-body {
  padding: 4px 10px 10px;
  border-top: 1px solid var(--border-subtle);
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.group-caption {
  font-size: 11px;
  color: var(--text-muted);
  margin-top: 4px;
}
.g-row {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.g-label {
  font-size: 12px;
  color: var(--text-secondary);
  flex-shrink: 0;
  min-width: 96px;
}
.title-row .g-label {
  min-width: auto;
}
.title-text-input {
  flex: 1;
  min-width: 120px;
}
.sync-btn {
  margin-left: auto;
  flex-shrink: 0;
}
.slider {
  flex: 1;
}
.module-tip {
  font-size: 11px;
  color: var(--text-muted);
  text-align: center;
  padding: 4px 0;
}
</style>
