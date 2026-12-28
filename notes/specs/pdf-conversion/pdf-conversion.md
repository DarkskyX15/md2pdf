# pdf-conversion 规范

## 职责边界

`app/pipeline/*`、`app/browser.ts` 与 `app/paths.ts` 构成内置的 Markdown 转 PDF 渲染管线，配合 `styles/` 与 `assets/`，在不依赖外部 `md-to-pdf` CLI 的前提下，将 Markdown 转换为支持 KaTeX 数学公式、highlight.js 代码高亮、亮/暗主题、Mermaid 矢量图与相对内部链接的 PDF。

## 核心需求与行为约定

### 1. 浏览器探测与共享会话 (`app/browser.ts`)

- 使用 `puppeteer-core` 替代捆绑 Chromium 的 `puppeteer`。
- 探测优先级：`--chrome` > `MD2PDF_CHROME_PATH` > 本机常见路径与 `PATH` 中的 Chrome / Edge / Chromium。
- 单次批量转换仅启动一个浏览器实例，供 Mermaid 预渲染与所有文档 PDF 导出共用；`--no-sandbox` 时创建临时 profile 目录并在退出时自动清理。

### 2. Markdown 与离线渲染管线 (`app/pipeline/markdown.ts` & `pdf.ts`)

- 使用 `gray-matter` 解析 front-matter（支持 `document_title` 与 `dest` 覆盖），标题默认取首个 `#` 一级标题或回退至文件名。
- 使用 `marked` 扩展在解析阶段直接渲染 KaTeX（`$...$` / `$$...$$`）与注入预渲染 Mermaid SVG；使用 `highlight.js` 进行语法高亮（样式来自离线 `assets/highlight/`）。
- 链接改写过滤脚本类协议（`javascript:`/`vbscript:`/`data:`），保留外部链接，将 `#` 锚点与不存在或跨目录 `.md` 退化为纯文本，将同目录 `.md` 映射为目标 PDF 的 `file://` URL。
- 通过仅监听 `127.0.0.1` 随机端口的本地 HTTP 服务托管 `assets/`、`styles/` 与源文档相对图片，使用 `page.pdf()` 按 A4（边距 20mm/18mm）与 `printBackground: true` 导出。

### 3. Mermaid 预渲染与缓存 (`app/pipeline/mermaid.ts`)

- 与 Markdown 扩展共用同一套 ` ```mermaid ` 围栏正则与 SHA-256 哈希规则（包含渲染版本、Mermaid 版本、主题与换行归一化后的源码）。
- 缓存默认存于 OS 标准用户缓存目录（Windows `%LOCALAPPDATA%\md2pdf\cache\mermaid`，Linux `~/.cache/md2pdf/mermaid`），可通过 `--cache-dir` 或 `MD2PDF_MERMAID_CACHE` 覆盖。
- 单个图表渲染失败不中断整体转换，文档中自动回退为代码块展示。

### 4. PDF 相对链接重写 (`app/pipeline/relativize-links.ts`)

- 使用 `pdf-lib` 扫描 PDF 页面 `/Link` 注释中的 `file://` `/URI`，将指向输出目录内部的链接转换为带 `./` 前缀的 POSIX 风格相对路径（兼容 Windows 盘符 URL），并通过临时文件原子替换写回。
