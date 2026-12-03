/**
 * 功能说明文案的单一数据源。
 *
 * 消费端：
 * - `src/views/guide/index.vue`（使用指南 / 功能地图页）
 * - `src/components/onboarding/GuideWizard.vue`（首启向导里的「先试这几个」）
 *
 * 约定：键名必须是 `RouteNames` 里的值（与 `src/constants/menu.ts` 的 menuGroupDefs 一致）。
 * 新增功能时只需在 router 里加路由、在 menu.ts 里加菜单项、再在这里补一句说明；
 * 缺项不会报错，页面会退化为只显示标题。
 *
 * 文案面向普通用户：一句话说清「能干什么」，不写实现细节、不写内部术语。
 */
export interface FeatureDoc {
  /** 一句话功能说明 */
  desc: string;
  /** 可选的补充提示（当前仅作保留字段，页面缺 desc 时回退展示） */
  tip?: string;
}

/** 路由 → 功能说明 */
export const FEATURE_DOCS: Record<string, FeatureDoc> = {
  // ===== 通用 =====
  setting: { desc: '番茄钟时长、休息提醒、缓存与安全等所有设置都在这里。' },
  newTips: { desc: '新建和管理定时提醒，可设置免打扰时段与多状态轮换。' },
  homeMode: { desc: '挑选首页样式：工作、休息、锁屏三种状态各配一套外观。' },
  windowMode: { desc: '管理番茄钟、待办、习惯、倒计时等常驻小窗。' },

  // ===== 系统与资源 =====
  systemInfo: { desc: '查看 CPU、内存、磁盘等本机硬件与系统状态。' },
  routeSetting: { desc: '决定侧边栏显示哪些功能，把用不到的项隐藏起来。' },
  appCache: { desc: '查看与清理应用缓存、数据库文件的占用情况。' },
  backup: { desc: '一键备份或恢复全部数据，也可以导出整库文件。' },
  fileRela: { desc: '批量重命名文件，管理文件类型的打开方式。' },
  resourceManage: { desc: '集中管理图片等资源文件，支持导入、导出与去重。' },
  safetyProtection: { desc: '设置应用锁、密保问题与安全删除，保护隐私数据。' },
  sync: { desc: '配置多设备之间的数据同步。' },
  fileTransfer: { desc: '在局域网内与手机或其他电脑互传文件。' },
  ferry: { desc: '扫码即可把文件、文字在手机和电脑之间传递。' },
  noteSlip: { desc: '手机发来的小纸条，电脑端即时弹出提醒。' },

  // ===== 效率工具 =====
  pomodoroRecord: { desc: '查看每天的番茄钟完成记录与专注时长统计。' },
  clipboard: { desc: '剪贴板历史记录，支持搜索、收藏和快速粘贴。' },
  categorizableNotes: { desc: '可分类的笔记，支持标签、富文本编辑与全文检索。' },
  mindmap: { desc: '思维导图，支持拖拽布局、大纲模式与导出。' },
  themeConversation: { desc: '记录情绪与复盘对话，配合提醒结束后的回顾。' },
  todoList: { desc: '待办事项管理，支持标签、截止提醒与依赖关系。' },
  habit: { desc: '习惯打卡与连续天数统计，支持每日提醒。' },
  countdown: { desc: '倒计时与纪念日，可置顶小窗常驻显示。' },
  accounting: { desc: '记账与收支分类统计，支持关键词自动分类。' },
  stock: { desc: '查询股票行情并按自选清单做简单分析。' },
  earning: { desc: '收益看板，记录并展示收入变化趋势。' },
  resume: { desc: '在线编辑简历并导出成文件。' },
  registerShortcut: { desc: '注册全局快捷键，一键唤出小窗或指定功能。' },
  function: { desc: '零散小工具的集合，例如生成唯一 ID。' },
  weather: { desc: '天气与生活指数，支持多城市、列表与图表切换。' },
  browser: { desc: '内置浏览器，支持下载嗅探与站点权限管理。' },
  ebookReader: { desc: '电子书阅读器，支持 EPUB / PDF 并记住阅读进度。' },
  screenshot: { desc: '截图工具，支持区域截图与简单标注。' },
  downloader: { desc: '下载器，支持多任务与断点续传。' },
  colorPalette: { desc: '调色板，取色、配色并转换色值格式。' },
  qrCode: { desc: '生成二维码，也能识别图片里的二维码。' },
  twoFactor: { desc: '2FA 验证器，集中管理动态验证码。' },
  passwordVault: { desc: '账号密码管理，加密保存并支持快速复制。' },
  pdfTools: { desc: 'PDF 工具箱：压缩、拆分、合并、导出图片。' },
  fileVault: { desc: '私密文件保险箱，加密存放与安全删除。' },

  // ===== 开发工具 =====
  netRequest: { desc: '网络请求调试工作台，构造并查看请求响应。' },
  highPerfSql: { desc: '高性能 SQL 查询与并发写入测试。' },
  flow: { desc: '可视化流程图编排，拖拽连线整理思路。' },
  ttsTest: { desc: '语音朗读与 TTS 引擎效果测试。' },
  dataAcquisition: { desc: '基于浏览器引擎的数据采集任务管理。' },
  devToolbox: { desc: '开发者常用的小工具集合。' },

  // ===== 关于 =====
  guide: { desc: '功能总览、快捷键速查，也可以在这里重播新手引导。' },
  about: { desc: '版本信息与更新检查。' },
};

/** 分组说明（键名与 menu.ts 的 menuGroupDefs.label 一致） */
export const GROUP_DOCS: Record<string, string> = {
  通用: '每天都会用到的设置、提醒与首页外观',
  系统与资源: '本机状态、数据备份、文件与设备互通',
  效率工具: '番茄钟之外最常用的效率、阅读与生活工具',
  开发工具: '调试、数据采集与开发者专用工具',
  关于: '使用指南与版本信息',
};

/** 首启向导「先试这几个」推荐项（顺序即展示顺序） */
export const GUIDE_HIGHLIGHTS: string[] = [
  'todoList',
  'categorizableNotes',
  'habit',
  'countdown',
  'pomodoroRecord',
];

/** 取功能说明；缺项时回退到 tip，再缺则空串 */
export function getFeatureDesc(name: string): string {
  const doc = FEATURE_DOCS[name];
  return doc?.desc || doc?.tip || '';
}
