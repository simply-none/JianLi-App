<template>
  <div class="list-style-group">
    <div class="g-row">
      <span class="g-label">符号</span>
      <el-radio-group v-model="model.marker" size="small" @change="notify">
        <el-radio-button value="dot">圆点</el-radio-button>
        <el-radio-button value="dash">短横</el-radio-button>
        <el-radio-button value="number">数字</el-radio-button>
        <el-radio-button value="custom">字符</el-radio-button>
        <el-radio-button value="none">无</el-radio-button>
      </el-radio-group>
      <el-input
        v-if="model.marker === 'custom'"
        v-model="model.markerChar"
        size="small"
        class="char-input"
        maxlength="4"
        placeholder="如 ▪"
        title="自定义符号字符"
        @input="notify"
      />
    </div>
    <div class="g-row">
      <span class="g-label">缩进 {{ model.indent }}px</span>
      <el-slider v-model="model.indent" size="small" :min="indentMin" :max="24" :step="1" class="slider" @input="notify" />
      <span v-if="showSize" class="g-label">符号尺寸 {{ model.markerSize > 0 ? model.markerSize + 'px' : '默认' }}</span>
      <el-slider
        v-if="showSize"
        v-model="model.markerSize"
        size="small"
        :min="0"
        :max="12"
        :step="0.5"
        class="slider"
        title="符号尺寸（0 = 跟随默认：圆点 4px / 短横 8px / 字符随正文）"
        @input="notify"
      />
      <div class="ink-swatches" title="符号颜色">
        <button
          v-for="i in INK_LEVELS"
          :key="i.level"
          class="swatch"
          :class="{ 'is-active': model.markerInk === i.level }"
          :style="{ background: i.color }"
          :title="i.label"
          @click="setMarkerInk(i.level)"
        />
      </div>
    </div>
    <div class="g-row">
      <span class="g-label">条目间距 {{ model.itemGap }}px</span>
      <el-slider v-model="model.itemGap" size="small" :min="0" :max="10" :step="1" class="slider" @input="notify" />
      <span class="g-label">对齐</span>
      <el-radio-group v-model="model.align" size="small" @change="notify">
        <el-radio-button value="left">左对齐</el-radio-button>
        <el-radio-button value="justify">两端对齐</el-radio-button>
      </el-radio-group>
    </div>
    <div class="g-row">
      <span class="g-label">上方间距 {{ model.topGap }}px</span>
      <el-slider
        v-model="model.topGap"
        size="small"
        :min="0"
        :max="12"
        :step="1"
        class="slider"
        title="列表与上方内容的间距（条目模块中即条目头与描述列表的间距）"
        @input="notify"
      />
    </div>
    <TextStyleRow label="列表文本" :model="model.text" @change="notify" />
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { INK_LEVELS } from '../../../engine/tokens'
import TextStyleRow from './TextStyleRow.vue'
import type { ListStyle } from '../../../engine/types'

/**
 * 列表配置组
 * 符号形态（圆点/短横/数字/自定义字符/无）+ 符号尺寸/颜色/缩进/条目间距
 * + 文本对齐（左/两端）+ 文本样式。
 * 缩进滑条下限按符号宽度动态约束（圆点实际下限 8px、短横/数字/字符 12px），与渲染一致。
 * 模板与函数统一动态访问 props.model（不缓存引用），mutate 后通知父级。
 */
const props = defineProps<{
  /** 列表配置（draft 内引用） */
  model: ListStyle
}>()

const emit = defineEmits<{
  /** 配置变更通知 */
  (e: 'change'): void
}>()

/** 通知父级配置变更 */
function notify() {
  emit('change')
}

/** 缩进下限：与引擎渲染公式一致（符号宽 + 最小 4px 间距） */
const indentMin = computed(() => (props.model.marker === 'dot' ? 8 : props.model.marker === 'none' ? 0 : 12))

/** 是否显示符号尺寸（数字符号尺寸固定随正文） */
const showSize = computed(() => props.model.marker === 'dot' || props.model.marker === 'dash' || props.model.marker === 'custom')

/**
 * 设置符号灰阶
 * @param level 灰阶档位
 */
function setMarkerInk(level: ListStyle['markerInk']) {
  props.model.markerInk = level
  notify()
}
</script>

<style scoped>
.list-style-group {
  display: flex;
  flex-direction: column;
  gap: 8px;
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
  min-width: 70px;
}
.char-input {
  width: 84px;
  flex-shrink: 0;
}
.ink-swatches {
  display: flex;
  gap: 3px;
  margin-left: auto;
}
.swatch {
  width: 14px;
  height: 14px;
  border-radius: 4px;
  border: 1px solid var(--border-subtle);
  cursor: pointer;
  padding: 0;
}
.swatch.is-active {
  outline: 2px solid var(--color-primary);
  outline-offset: 1px;
}
</style>
