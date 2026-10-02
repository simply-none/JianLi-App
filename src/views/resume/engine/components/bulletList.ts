/**
 * 排版引擎 - 列表组件
 * ------------------------------------------------------------------
 * 渲染多行描述文本：圆点/短横/数字/自定义字符/纯段落 五种符号形态，
 * 支持符号尺寸、文本两端对齐；输入为原始多行字符串（\n 分隔），空行自动过滤。
 */

import { resolveInkColor } from '../tokens'
import { renderContent, textStyleToCss } from './text'
import type { ListStyle, TextStyle } from '../types'

/**
 * 渲染描述列表
 * @param raw 多行文本（\n 分隔）
 * @param ls 列表配置
 * @param fieldsOverride 描述字段样式覆盖（id=description）
 * @param baseFontSize 全局正文字号 pt
 * @returns HTML 片段（无内容返回空串）
 */
export function renderBulletList(
  raw: string,
  ls: ListStyle,
  fieldsOverride: Record<string, Partial<TextStyle> & { visible?: boolean }> | undefined,
  baseFontSize: number
): string {
  // 描述字段显隐：覆盖里 visible=false 时不渲染
  const mergedText: ListStyle['text'] = { ...ls.text, ...(fieldsOverride?.description || {}) }
  if (!mergedText.visible) return ''

  const lines = String(raw ?? '')
    .split(/\r?\n/)
    .map((s) => s.trim())
    .filter(Boolean)
  if (lines.length === 0) return ''

  const css = textStyleToCss(mergedText, baseFontSize)
  const markerColor = resolveInkColor(ls.markerInk)
  const liGap = ls.itemGap > 0 ? `margin-bottom:${ls.itemGap}px;` : ''
  // 文本对齐（justify 需加在块级 li 上；缺省视为左对齐）
  const alignCss = ls.align === 'justify' ? 'text-align:justify;' : ''
  // 符号尺寸：0/缺省 = 各符号默认（圆点 4 / 短横 8 / 其余正文字号）
  const sizePx = ls.markerSize && ls.markerSize > 0 ? ls.markerSize : 0

  // 列表与上方内容的间距：用 padding 计量（进入切页高度测量；缺省回退默认 2px）
  const topGap = typeof ls.topGap === 'number' ? ls.topGap : 2

  const items = lines
    .map((line, i) => {
      const markerHtml =
        ls.marker === 'dot'
          ? `<span style="display:inline-block;width:${sizePx || 4}px;height:${sizePx || 4}px;border-radius:50%;background:${markerColor};margin-right:${Math.max(4, ls.indent - (sizePx || 4))}px;vertical-align:0.28em"></span>`
          : ls.marker === 'dash'
            ? `<span style="display:inline-block;width:${sizePx || 8}px;height:1px;background:${markerColor};margin-right:${Math.max(4, ls.indent - 8)}px;vertical-align:0.35em"></span>`
            : ls.marker === 'number'
              ? `<span style="color:${markerColor};margin-right:${Math.max(4, ls.indent - 8)}px;font-size:${baseFontSize}pt">${i + 1}.</span>`
              : ls.marker === 'custom' && String(ls.markerChar || '').trim()
                ? `<span style="color:${markerColor};margin-right:${Math.max(4, ls.indent - 8)}px;${sizePx ? `font-size:${sizePx}px;` : ''}">${renderContent(String(ls.markerChar).trim())}</span>`
                : ''
      return `<li style="list-style:none;${liGap}${alignCss}line-height:inherit">${markerHtml}<span style="${css}">${renderContent(line)}</span></li>`
    })
    .join('')

  return `<ul style="margin:0;padding:0;padding-top:${topGap}px;padding-left:${ls.marker === 'none' ? ls.indent : 0}px">${items}</ul>`
}
