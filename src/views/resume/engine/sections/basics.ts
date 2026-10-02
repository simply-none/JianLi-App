/**
 * 排版引擎 - 基本信息模块
 * ------------------------------------------------------------------
 * 结构（可调）：
 *   第一行：姓名 + 求职意向（同行，间距可调，可整体居中）
 *   头部装饰线（可配）
 *   联系方式行：位置可调（线下方默认 / 线上方），字段顺序/分隔符可调
 */

import type { ModuleStyle, PageStyle, TextStyle } from '../types'
import type { ResumeData } from '../../types'
import { renderField, renderFieldGroup } from '../components/text'
import { renderLineBelow } from '../components/line'
import { resolveFieldStyle } from '../components/entryHeader'

/** 渲染器兜底基础样式（fields 未覆盖时） */
const BASE_TEXT: TextStyle = {
  visible: true,
  size: 'base',
  weight: 400,
  ink: 900,
  italic: false,
}

/**
 * 渲染基本信息模块
 * @param data 简历数据
 * @param ms 模块配置
 * @param page 页面全局配置
 * @returns HTML 片段（全部字段为空返回空串）
 */
export function renderBasics(data: ResumeData, ms: ModuleStyle, page: PageStyle): string {
  const header = ms.header
  if (!header) return ''
  const b = data.basics || ({} as ResumeData['basics'])
  const f = ms.fields || {}
  const centered = header.headerAlign === 'center'

  // 第一行：姓名 + 求职意向
  const nameHtml = renderField(b.name, resolveFieldStyle(BASE_TEXT, f.name), page.fontSize)
  const intentHtml = renderField(b.jobIntent, resolveFieldStyle(BASE_TEXT, f.jobIntent), page.fontSize)
  if (!nameHtml && !intentHtml) {
    // 头部仅有联系方式的场景极少，保持与现状一致：无姓名则整模块隐藏
    return ''
  }
  const headLine = `<div style="display:flex;align-items:baseline;gap:${header.intentGap}px${centered ? ';justify-content:center' : ''}">${nameHtml}${intentHtml}</div>`

  // 头部装饰线（下方；居中模式短线随之居中）
  const lineHtml = renderLineBelow(header.line, { center: centered })

  // 联系方式行
  const contactBase = BASE_TEXT
  const contactSpans = header.contactOrder.map((fid) => {
    const content = (b as any)[fid] as string
    return renderField(content, resolveFieldStyle(contactBase, f[fid]), page.fontSize)
  })
  const contactHtml = renderFieldGroup(contactSpans, header.contactSeparator, page.fontSize)
  const contactLine = contactHtml
    ? `<div style="margin-top:${header.contactGap}px${centered ? ';text-align:center' : ''}">${contactHtml}</div>`
    : ''

  // 联系行位置：below 装饰线下方（默认）/ above 装饰线上方
  const parts = header.contactPosition === 'above' ? [headLine, contactLine, lineHtml] : [headLine, lineHtml, contactLine]
  return `<div>${parts.join('')}</div>`
}
