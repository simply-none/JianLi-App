# 简历模块（resume）

## 功能概述
简历编辑与 PDF 导出工具（`/resume`，侧边栏「效率工具」分组）。顶部工具条（左：标题+简历选择+新建 / 右：排版预设+填充示例+保存+导出 PDF）+ 下方左编辑右纸张实时预览。支持多份简历管理（切换/新建/重命名/删除/另存为，收纳在顶部选择器下拉）。

**原子化排版引擎**（2026-08-31 重构核心，2026-10-02 扩展增强）：渲染从「模板硬编码」迁移为「配置驱动」——
- 简历拆分为 模块（可排序/显隐）→ 组件（章节标题/装饰线/条目头/列表/纯文本/圆点）→ 原子字段（姓名/日期/学校…每个可独立调试：显隐/字号档/字重/斜体/灰阶）
- **固定 6 模块 + 自定义模块（行结构 v2）**：自定义模块 = 标题 + `rows[]`；每行 = `blocks[]`（heading 标题 / text 单行文本 / list 列表 / textbox 多行段落）。heading/text 可同块多块并排并按 `span`（left/center/right）分区（多区 space-between 三栏布局），list/textbox 独占整行。数据存 `ResumeData.customSections[]` 副本（简历**不引用**模板 id）；排版以 `custom:<数据id>` 为 id，样式组 `ModuleStyle.customRows`（rowGap + blockGap 行内块间距 + heading/text/textbox TextStyle + list ListStyle）
- **自定义模块模板表** `resume_custom_section`（name 唯一索引 + structure JSON）：编辑器自定义模块内「存为模板 / 从模板加载」（加载时深拷贝并重生成行/块 id）；db 读取时 `migrateCustomSections` 自动把 v1 无损迁移为行结构
- 自定义模块渲染：`ms.id.startsWith('custom:')` → `renderCustomRowsSection`（engine/sections/customRows.ts）；数据缺失自动空隐藏；编辑器删除模块 = 数据+排版一并删；改名经 `onDataChange` 同步 `customTitle`
- **自定义模块排版项自动并集 `ensureCustomModuleStyles`**（engine/defaultConfig.ts）：应用预设/弹窗 draft（index.vue `applyLayout`/`handleApplyPreset`）与 `renderResume` 渲染层双层补齐缺失的 `custom:<id>` 项——修复「应用不含该模块的预设后自定义模块从预览消失」的缺陷；渲染层并集只影响渲染不写回配置
- **模块标题文案覆盖 `titleText`**（固定模块专属）：`教育背景/工作经历/项目经验/技能特长/自我评价` 内置名可在排版弹窗改为任意文案（自定义模块文案跟内容层）；engine 渲染入口统一 `ms.titleText?.trim() || 内置名`
- 预览工具条「排版」按钮打开**全屏弹窗**：左侧配置面板、右侧实时渲染（优先用当前简历内容，无内容回退 mock，120ms 防抖），「完成」应用 draft，「取消」丢弃
- 弹窗顶部按钮：**保存**（输入名字，同名覆盖=编辑/新名=新增）、**另存为**（强制新增，同名拒绝）、恢复默认排版；保存的预设进入 `resume_layout_preset` 表
- 主页面「选择排版」按钮（el-popover，搜索+删除管理）：选中预设即应用到当前简历排版（置 dirty，随「保存」落库）
- **模块卡片能力**（ModuleList）：显隐（眼睛）/↑↓排序/**重置本模块**（RotateCcw，恢复默认样式保留显隐与位置）/手风琴展开；有标题的模块可**一键同步标题样式**（文本/装饰线/contentGap）到其余带标题模块
- 预览纸张 **fit-width 按容器宽度自适应缩放**（非固定 100%），iframe 高度随内容自适应（多页完整展示）；缩放标签 fit 模式显示「适应宽度」（不显示失真百分比）
- 默认配置 = 原 compact 视觉（零回归），`mergeConfig` 负责库中存量配置与默认值补全合并

当前模板仍为 **紧凑高效（compact）** 一套（即引擎默认皮肤）；其余灰黑白模板已规划待扩展（`template_id` 列与 `ResumeTemplate.desc` 为多模板预留，暂无画廊 UI）。

## 入口与文件结构
- 路由：`src/router/index.ts` → `RouteNames.RESUME = "resume"`（layoutRouters，path `/resume`）
- 菜单：`src/layout/index.vue` 与 `src/views/routeSetting/index.vue` 效率工具组均含 `resume`（图标 `FileUser`）
- 页面目录 `src/views/resume/`：
  - `index.vue`：入口（工具条 + 编辑/预览两栏），config 状态与保存/切换/导出编排；预览渲染 150ms 防抖；预设/弹窗应用时经 `ensureCustomModuleStyles` 并集补齐
  - `types.ts`：ResumeData/ResumeRecord/ResumeTemplate + **重导出全部排版类型**（消费方统一从这里 import）
  - `db.ts`：数据层（`resume_data` 内容表 + `resume_layout` 排版表 + `resume_layout_preset` 预设表 + `resume_custom_section` 自定义模块模板表）
  - `mock.ts`：虚构示例数据 `createMockResumeData()`（调试 + 排版弹窗兜底预览共用）
  - **`engine/` 排版引擎（纯函数，无 Vue）**：
    - `types.ts` 排版类型（SizeKey/InkLevel/TextStyle/SeparatorStyle/LineDecoration/SectionTitleStyle/EntryHeaderStyle/ListStyle/SkillsDotStyle/BasicsHeaderStyle/PageSizeDims/ModuleStyle/PageStyle/ResumeLayoutConfig）
    - `tokens.ts` 字号档位（xs…giant，delta 相对正文字号）与灰阶档位（8 档 #1a1a1a→#d9d9d9）映射
    - `defaultConfig.ts` 默认配置（=compact 视觉）+ `mergeConfig` 深合并 + `createCustomModuleStyle` + `ensureCustomModuleStyles`
    - `components/`：`text.ts`（TextStyle→内联 CSS、字段组+分隔符）、`line.ts`（装饰线：after/below、solid/dashed/dotted、渐细、below 居中选项）、`sectionTitle.ts`（含 contentGap）、`entryHeader.ts`（字段顺序+日期位置+dateGap）、`bulletList.ts`（dot/dash/number/custom/none + markerSize + align justify + topGap 上方间距）、`entryHeader.ts` 的 `resolveFieldStyle`
    - `sections/`：`entrySection.ts`（教育/工作/项目共用工厂，titleText 覆盖，条目间距 rfs-gap）、`basics.ts`（联系行位置/头部对齐）、`skills.ts`（flow/rows 布局）、`evaluation.ts`、`customRows.ts`（行间距 rfs-gap）、`index.ts`（`renderResume(data, config)` 入口 + 模块注册表 + `PAGE_SIZE_DIMS` 纸张尺寸唯一来源 + 自动并集）
  - `templates/compact.ts`：薄适配层（mergeConfig → renderResume）
  - `utils/paginate.ts`：切页（纸张尺寸从 body `data-page-w/h` 读取，兜底 A4）
  - `components/`：
    - `ResumeSelect.vue` 顶部选择器；`ResumeEditor.vue` + `editor/*` 编辑器；`ResumePaper.vue` 纸张原子（fit-width + zoom + **pageSize prop** + iframe 高度自适应）；`ResumePreview.vue` 预览工具条（缩放/适应宽度/模块内切断/排版）
    - **`styleDrawer/`**：`StyleDialog.vue` 全屏排版弹窗（渲染走 renderResume 自动并集，无本地 ensure 逻辑）；`groups/` 原子控件：`TextStyleRow`（字段调试行：显隐+字号档+字重+**斜体**+灰阶色板）、`LineDecorationGroup`、`SeparatorGroup`（space/none 时无字形，色板仍展示但无效果）、`PageStyleGroup`（**纸张 a4/letter**+字号/行高/字间距/中西文间距/字体/边距/间距）、`SectionTitleGroup`（+与正文间距 contentGap）、`EntryHeaderGroup`（字段顺序 chips/日期位置/连接符/**日期间距 dateGap**）、`ListStyleGroup`（符号含**自定义字符**/**符号尺寸**/**对齐 justify**/**上方间距 topGap**/缩进下限按符号动态）、`SkillsDotsGroup`（**排布 flow/rows**/**名称-圆点间距**/圆点尺寸间距灰阶）、`BasicsHeaderGroup`（基本信息头部：**对齐 left/center**/**联系行位置 below/above**/装饰线/间距/联系字段顺序/分隔符）、`ModuleList`（模块排序显隐重置手风琴 + 标题文案覆盖 + 标题样式同步 + blockGap）、`moduleMeta.ts`（字段元数据）

## 数据存储（SQLite）
- 表 `resume_data`：`id` 自增主键、`name`（唯一索引）、`template_id`、`data`（ResumeData JSON）、时间戳
- 表 `resume_layout`：`id` 自增主键、`resume_id`（**唯一索引**，每份简历一份排版）、`config`（ResumeLayoutConfig JSON）、`updated_at`
- 表 `resume_layout_preset`：`id` 自增主键、`name`（**唯一索引**）、`config`（JSON）、created_at/updated_at；`saveLayoutPreset(name, config, {overwrite})` 一体承担新增/编辑；读取统一过 `mergeConfig` 补全
- 表 `resume_custom_section`：自定义模块结构模板（name 唯一索引 + structure JSON）
- 均为显式建表 + 唯一索引模式；`deleteResume` 联动删除对应 layout 行（预设表不随简历删除，是全局方案库）
- 排版配置读取统一过 `mergeConfig`（缺字段回退默认）；「保存」按钮同时落库内容 + 排版

## IPC 通道
| 通道 | 方向 | 说明 |
|---|---|---|
| `resume:export-pdf` | 渲染→主 | `{ html, fileName, dir?, pageSize? }`（html 已离屏切页；pageSize=a4/letter）→ `{ ok, path?, canceled?, error? }` |
| `resume:reveal-file` | 渲染→主 | `{ path }` → shell.showItemInFolder（导出提示点击跳转） |

## PDF 导出链路
渲染端先经 **`utils/paginate.ts` 的 `buildPaginatedHtml(rawHtml)`**：离屏 iframe 宽度从 HTML 的 `data-page-w` 读取 → 加载原始渲染 HTML → `paginateDocument` 切页（与预览同一套逻辑）→ 序列化切页后的 HTML → IPC `resume:export-pdf`（带 `pageSize`）→ 主进程隐藏窗口 `printToPDF(pageSize 映射 A4/Letter, printBackground, margins 全 0)` → 直写缓存目录。每张 `.rfs-page` 即 PDF 一页（自带页面内边距），预览与导出 100% 一致。导出前 dirty 自动静默保存（内容+排版）。成功提示 `fileNotify`（蓝色可点击路径）。⚠️ 改主进程 resume.ts 需重启 Electron。

## 分页（预览与导出，共享 `utils/paginate.ts`）
- **纸张尺寸动态化**：engine `PAGE_SIZE_DIMS`（a4=210×297 / letter=215.9×279.4mm）是唯一来源，输出到 `.rfs-page` 宽高、body 宽与 `data-page-w/h`；`paginateDocument` 从 body dataset 读取（缺省兜底 A4）；`buildPaginatedHtml` 离屏 iframe 宽度从 html 正则读 `data-page-w`；预览侧 `ResumePaper` 的 pageSize prop 计算缩放基准与包装层宽
- **布局规范**：body 无内边距；纵向间距全部用 padding 计量（进入 offsetHeight，切页测量准确）；**条目间距 / 自定义模块行间距用独立 `.rfs-gap` 间隔元素**（条目之间、行之间各插一个，height=entryGap/rowGap），模块间距同为 `.rfs-gap`；列表与条目头的间距用 ul 的 `padding-top`（ListStyle.topGap，默认 2px）；模块包装 `.rfs-module`；`.rfs-flow` 自带与纸张一致的内边距
- ⚠️ **会被切页拆分克隆的容器（条目 div / 自定义行 div）禁止用 padding 承载「与下一个条目/行」的间距**：切页把条目按「条目头(flex 原子) / 列表(ul→li 克隆)」拆成不同包装克隆，容器 padding-bottom 会错位到条目头之后（表现为条目头紧贴上一条内容、自己下面反而有空隙），条目无描述时间距整段丢失（2026-10-02 已修复，历史用 padding-bottom 的方案即此根因）；容器 padding 只可用于「自身整体」间距（如标题 contentGap）
- **切页三段式**（`paginateDocument(doc, { innerSplit })`）：①预测量（全部节点保持在已挂载 flow 中）→ ②纯数据装箱（贪心，页内容高=页高−2×padY）→ ③一次性移动 DOM（每页建 `.rfs-page`，跨页片段用容器克隆重建）→ ④挂载复核再平衡（溢出页尾块后移、未满页上吸下一页头部块）
- **行首间距清理**：再平衡后每页递归丢弃行首 `.rfs-gap`（跨页时间距元素可能落到新页顶部，含被 `.rfs-items` 包装克隆包住的嵌套情况，剥空后容器一并移除），随后再过滤空页
- **片段化粒度 = 视觉行**（`flattenToLines`）：`flex/grid/inline/list-item` 为不可拆整行；纯文本叶子矮块（≤48px）整块、高块按「平均字符宽估算 + 隐藏容器实测」切成视觉行块；关闭开关=整模块粒度
- **模块内切断开关**（预览工具条「模块内切断」按钮，默认开启；预览与导出共用 `index.vue innerSplit` 状态）：开关变化经 `iframeKey++` 强制 iframe 重建重切
- **预览隔开效果**：切页后 body 加 `preview-mode` 类（灰底 + 纸张阴影）；导出序列化前移除该类
- ⚠️ 新增页面间距字段时必须用 padding 计量（margin 不进 offsetHeight 会破坏切页测量）

## 特有约定 / 坑
- **改主进程（electron/main/module/resume.ts）需重启 Electron**；引擎/页面改动热重载即可
- **⚠️ 切页测量容器（measure）绝不能被当作内容模块递归**（2026-08-31 内容丢失事故根因）：模块循环跳过 measure + splitLeafText 克隆测量完立即 `d.remove()`，两条都要保留
- **预览与导出必须同源**：都走 `render(data, config)`，且导出前落库保证一致
- 模板 HTML **自包含**：全部内联样式（引擎按配置拼 style 属性），禁止外部资源
- 排版 UI 采用 **draft 直改模式**：StyleDialog 对 config 深拷贝出 reactive draft，子组件直接 mutate props 引用对象 + emit('change')；「完成」才 apply 回主状态并置 dirty
- **子组件严禁 setup 时快照解构 model**；必须动态访问 `props.model`
- **draft 只在 visible 变化时赋值一次**（watch visible 的 immediate 回调），不要同时绑 el-dialog @open
- 渲染兜底：StyleDialog 用 `watch(draft, deep)` 兜底漏发事件 + `renderTick` 递增作为 ResumePaper 的 **key 强制 iframe 重建**；渲染输入先深拷贝脱离 proxy
- `ensureField`（ModuleList 内）保证字段覆盖对象为**完整 TextStyle**（defaultConfig 里 fields 是 Partial）
- **字段继承基线（fieldBase）**：description→list.text；evaluation 的 text 与 **skills 的 skillName→ms.textStyle**（2026-10-02 修复：此前 skillName 错用通用兜底基线，展开技能卡片会把默认字重 500 静默物化成 400 覆盖）；条目头字段→entryHeader.textStyle
- **历史遗留物化数据**：上述修复前展开过技能卡片并保存的存量配置，`fields.skillName` 可能已是 {weight:400} 覆盖，需在排版弹窗把技能名字重调回「中等」或「恢复默认排版」
- 引擎 `TextStyle.ink` 用灰阶档位（InkLevel）而非自由色，维持灰黑白基调；新增可调维度先扩 engine/types.ts + tokens.ts
- **已移除的死设置（2026-10-02）**：装饰线 `kind:'segment'`（曾与 solid 完全同视觉）与 `lengthMode:'text'`（曾渲染 0 宽线）从类型与 UI 删除，存量配置渲染自动回退 solid/72px 无需迁移；`TextStyle.letterSpacing` 字段删除（字间距统一由 `page.letterSpacing` 全局控制，`textStyleToCss` 从不输出元素级字距，元素不得硬编码字距）；`ModuleStyle.kind` 字段删除——**判断自定义模块统一走 `id.startsWith('custom:')` 前缀**（唯一真源）
- 字段 id 约定：basics= name/jobIntent/phone/email/gender/age/city；条目模块主字段= school/major/degree、company/position、name/role、自定义= field1/field2；`date`、`description`、`skillName`、`text`；排版 UI 字段覆盖行的 base 由 `fieldBase(m, fid)` 按模块取组件基础样式，保证「未配置=继承」语义
- 日期在条目间以 `start|end` 中转（entrySection 提取），最终按 `dateConnector`（–/~ /至/空格）拼接
- 预览防抖 150ms（主页面）/ 120ms（排版弹窗），避免拖滑块高频重渲染 iframe
- 字体：`page.fontFamily`（sans/serif 默认栈）+ `page.fontFamilyName`（自定义字体名，空=跟随默认栈）；引擎 `resolveFontStack` 把自定义字体放栈首、默认栈兜底（防缺字）；字体下拉选项 = `useGlobalSetting().globalFontOpsC`（内置）+ `get-fonts` IPC（系统字体），按 value 去重
- **中西文间距**：`page.cjkGap`（-10~10px，默认 0=关闭）在中文与英文/数字边界插入透明 inline-block 间隔 span（正间距用 width 撑开、负间距用 margin-left 收紧）；实现在 `components/text.ts` 的 `renderContent`（= esc + `insertCjkGaps`），是**全部内容文本的统一出口**；`renderResume` 入口经 `setCjkGap(page.cjkGap)` 注入（模块级状态，纯同步渲染安全）；entryHeader.dateInner 提取日期文本需先剥标签再 `insertCjkGaps`；新增可见文本渲染必须走 renderContent；body 同时显式输出 `text-autospace:no-autospace`（禁浏览器自动中英文间距，勿删）
- **纸张尺寸链路**：`page.pageSize`（a4/letter）→ engine `PAGE_SIZE_DIMS` → `.rfs-page`/body 宽高 + `data-page-w/h` → paginate 读取 → 主进程 printToPDF pageSize 映射（A4/Letter）；四处必须同源，新增纸张尺寸只改 `PAGE_SIZE_DIMS` + 类型 + UI 选项 + 主进程映射

## 后续扩展（已确认方向）
- 其余 9 套灰黑白模板：新模板 = 一组不同的 defaultConfig 预设（或独立 sections 差异渲染），在 `templates/` 增加适配层并在 `templates/index.ts` 注册
- 排版配置导入/导出（JSON 分享）可在 `resume_layout` 基础上直接扩展
- 明确暂缓（用户拍板 2026-10-02）：双栏布局、多页页码、排版 JSON 导入/导出
