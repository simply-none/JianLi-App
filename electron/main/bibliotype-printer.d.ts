/**
 * bibliotype-printer（vite 别名 → bibliotype 仓库 exporter-pdf 构建产物）的类型声明
 *
 * 真实实现见 C:\cod\note_npm\packages\exporter-pdf\src\print-document.ts 与
 * print-styles.ts；这里只声明主进程用到的导出（均为纯函数，Node 可用、无需 DOM）。
 */
declare module 'bibliotype-printer' {
  /** bibliotype 打印文档选项（PrintDocumentOptions 的宽松投影；完整定义见 exporter-pdf） */
  export interface PrintDocumentOptions {
    /** 版面选项（含 pageSize，px） */
    layout?: { pageSize?: { width: number; height: number } } & Record<string, unknown>;
    /** 主题令牌值表 */
    tokens?: Record<string, string | undefined>;
    /** 正文字体族令牌键 */
    fontToken?: string;
    /** 功能样式表 */
    features?: Record<string, unknown>;
    /** 命名样式集合 */
    namedStyles?: Record<string, unknown>;
    /** 'paged' = 复用渲染端预分页（固定页界，可分段）/ 'auto' = 打印引擎分页 */
    mode?: 'paged' | 'auto';
    /** 逐页模式的实测口径（pageMainSize / bottomSlack / context / 各尺寸表） */
    pageMainSize?: number;
    bottomSlack?: number;
    context?: Record<string, unknown>;
    blockSizes?: Map<string, number>;
    lineOffsets?: Map<string, number[]>;
    lineSizes?: Map<string, number>;
    lineMainSizes?: Map<string, number[]>;
    bodySizes?: Map<string, number>;
    /** 四边出血（mm） */
    bleed?: number;
    [key: string]: unknown;
  }

  /** bibliotype 书档（BookDocument 的宽松投影） */
  export type BookDocument = Record<string, unknown>;

  /** 打印分页器（paged 模式：固定页界，可整本或按区间渲染） */
  export interface PrintPager {
    readonly mode: 'paged' | 'auto';
    /** 页数（paged） */
    readonly pageCount: number;
    /** 页面样式表（bookCss + printCss） */
    readonly documentCss: string;
    /** 渲染单页 `.bt-page` 片段（index 从 0 起） */
    renderPage(index: number): string;
    /** 渲染页区间 [from, to]（0 起含端点，越界收敛）为独立 HTML 文档（分段打印用） */
    renderPageRange(from: number, to: number): string;
    /** 渲染完整 HTML 文档 */
    renderDocument(): string;
  }

  /**
   * 创建打印分页器（一次分页，供整本 / 区间 / 逐页渲染共用）
   *
   * @param document 书档
   * @param options 打印文档选项（主进程分段导出恒以 `mode: 'paged'` 调用）
   */
  export function createPrintPager(
    document: BookDocument,
    options?: PrintDocumentOptions,
  ): PrintPager;

  /** 整本书 → 自包含打印 HTML（一次性字符串，千页级可达几十 MB） */
  export function renderPrintHtml(document: BookDocument, options?: PrintDocumentOptions): string;

  /** 出血 mm → px（96dpi 口径） */
  export function resolveBleedPx(bleedMm: number): number;

  /**
   * 就地把瘦身书档中的令牌 src 还原为真实 URL（原地修改，操作对象须为私有副本）
   *
   * @param resolve 令牌 → URL；返回 undefined 时保持原 src
   */
  export function rehydrateInlineImages(
    document: BookDocument,
    resolve: (token: string) => string | undefined,
  ): void;
}
