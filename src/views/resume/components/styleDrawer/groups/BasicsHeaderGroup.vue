<template>
  <div class="basics-header-group">
    <div class="g-row">
      <span class="g-label">对齐</span>
      <el-radio-group v-model="model.headerAlign" size="small" @change="notify">
        <el-radio-button value="left">左对齐</el-radio-button>
        <el-radio-button value="center">居中</el-radio-button>
      </el-radio-group>
      <span class="g-label">联系行位置</span>
      <el-radio-group v-model="model.contactPosition" size="small" @change="notify">
        <el-radio-button value="below">线下方</el-radio-button>
        <el-radio-button value="above">线上方</el-radio-button>
      </el-radio-group>
    </div>
    <div class="group-caption">头部装饰线</div>
    <LineDecorationGroup :model="model.line" @change="notify" />
    <div class="g-row">
      <span class="g-label">姓名-意向间距 {{ model.intentGap }}px</span>
      <el-slider v-model="model.intentGap" size="small" :min="0" :max="24" class="slider" @input="notify" />
    </div>
    <div class="g-row">
      <span class="g-label">联系行间距 {{ model.contactGap }}px</span>
      <el-slider v-model="model.contactGap" size="small" :min="0" :max="16" class="slider" @input="notify" />
    </div>
    <div class="group-caption">联系字段顺序</div>
    <div class="order-chips">
      <span v-for="(fid, cIdx) in model.contactOrder" :key="fid" class="chip">
        {{ fieldLabel(fid) }}
        <button class="chip-btn" :disabled="cIdx === 0" @click="moveContact(cIdx, -1)">
          <LucideIcon name="ArrowUp" :size="11" />
        </button>
        <button class="chip-btn" :disabled="cIdx === model.contactOrder.length - 1" @click="moveContact(cIdx, 1)">
          <LucideIcon name="ArrowDown" :size="11" />
        </button>
      </span>
    </div>
    <SeparatorGroup label="联系分隔" :model="model.contactSeparator" @change="notify" />
  </div>
</template>

<script setup lang="ts">
import LucideIcon from '@/components/LucideIcon.vue'
import LineDecorationGroup from './LineDecorationGroup.vue'
import SeparatorGroup from './SeparatorGroup.vue'
import { MODULE_FIELD_META } from './moduleMeta'
import type { BasicsHeaderStyle, ModuleId } from '../../../engine/types'

/**
 * 基本信息头部配置组（自 ModuleList 抽出）
 * 对齐/联系行位置/装饰线/间距/联系字段顺序/分隔符。
 * 模板与函数统一动态访问 props.model（不缓存引用），mutate 后通知父级。
 */
const props = defineProps<{
  /** 基本信息头部配置（draft 内引用） */
  model: BasicsHeaderStyle
}>()

const emit = defineEmits<{
  /** 配置变更通知 */
  (e: 'change'): void
}>()

/** 通知父级配置变更 */
function notify() {
  emit('change')
}

/**
 * 移动联系方式字段顺序
 * @param idx 字段下标
 * @param dir 方向（-1 上移 / 1 下移）
 */
function moveContact(idx: number, dir: -1 | 1) {
  const order = props.model.contactOrder
  const target = idx + dir
  if (target < 0 || target >= order.length) return
  const arr = [...order]
  ;[arr[idx], arr[target]] = [arr[target], arr[idx]]
  props.model.contactOrder = arr
  notify()
}

/**
 * 取联系字段显示名
 * @param fid 字段 id
 */
function fieldLabel(fid: string): string {
  return MODULE_FIELD_META.basics.find((f) => f.id === fid)?.label || fid
}
</script>

<style scoped>
.basics-header-group {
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
}
.slider {
  flex: 1;
}
.order-chips {
  display: flex;
  gap: 6px;
  flex-wrap: wrap;
}
.chip {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  font-size: 12px;
  padding: 2px 6px;
  border: 1px solid var(--border-subtle);
  border-radius: 6px;
  background: var(--bg-hover);
}
.chip-btn {
  border: none;
  background: transparent;
  cursor: pointer;
  color: inherit;
  padding: 2px;
  border-radius: 3px;
  display: inline-flex;
}
.chip-btn:hover:not(:disabled) {
  background: var(--bg-hover);
}
.chip-btn:disabled {
  opacity: 0.3;
  cursor: default;
}
</style>
