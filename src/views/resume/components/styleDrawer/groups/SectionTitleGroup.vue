<template>
  <div class="section-title-group">
    <div class="group-caption">标题文本</div>
    <TextStyleRow label="标题" :model="model.text" @change="notify" />
    <div class="group-caption">装饰线</div>
    <LineDecorationGroup :model="model.line" @change="notify" />
    <div class="g-row">
      <span class="g-label">与正文间距 {{ model.contentGap }}px</span>
      <el-slider v-model="model.contentGap" size="small" :min="0" :max="20" :step="1" class="slider" @input="notify" />
    </div>
  </div>
</template>

<script setup lang="ts">
import TextStyleRow from './TextStyleRow.vue'
import LineDecorationGroup from './LineDecorationGroup.vue'
import type { SectionTitleStyle } from '../../../engine/types'

/**
 * 章节标题配置组
 * 标题文本样式（字号档/字重/灰阶）+ 装饰线全套。
 * 子控件直接绑定 props.model 子对象（动态访问），变更经 change 上报。
 */
defineProps<{
  /** 标题组件配置（draft 内引用） */
  model: SectionTitleStyle
}>()

const emit = defineEmits<{
  /** 配置变更通知 */
  (e: 'change'): void
}>()

/** 通知父级配置变更 */
function notify() {
  emit('change')
}
</script>

<style scoped>
.section-title-group {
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
}
.g-label {
  font-size: 12px;
  color: var(--text-secondary);
  flex-shrink: 0;
}
.slider {
  flex: 1;
}
</style>
