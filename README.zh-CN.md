[English](README.md) | **简体中文**

# md2pdf (`mdconv`)

一个跨平台（Windows & Linux）的离线 Markdown 转 PDF 命令行工具，支持 KaTeX 数学公式、亮色/暗色双主题、Mermaid 矢量图预渲染，以及整体搬移后依然可点击的相对 PDF 内部链接。

底层由 `marked` + `highlight.js` + `katex` + `pdf-lib` + `puppeteer-core` 驱动本机 Chrome / Edge / Chromium 浏览器完成排版与导出。字体、样式与 Mermaid 脚本均已内置在 `assets/` 与 `styles/` 中，**构建过程完全离线**，无需连接 CDN。

## 特性

- **跨平台独立命令行程序**：通过 Bun 编译为 Windows (`mdconv.exe`) 与 Linux (`mdconv`) 独立可执行文件，终端用户无需安装 Node.js 或 Bun。
- **不捆绑庞大浏览器**：自动探测本机 Chrome、Microsoft Edge（Windows 10/11 开箱自带）或 Chromium；也可通过 `--chrome` 或 `MD2PDF_CHROME_PATH` 显式指定。
- **数学公式**：`$...$` 行内与 `$$...$$` 块级公式在 Markdown 解析阶段由 KaTeX 直接渲染，`\,`、`\|`、`\\` 不会被 Markdown 转义规则破坏。
- **亮色 / 暗色主题**：暗色模式通过 `@page` 铺满整页；`--theme both` 一次输出 `{name}.light.pdf` 与 `{name}.dark.pdf`。
- **可搬移的相对链接**：`[上一篇](01-intuition.md)` 自动重写为 `./01-intuition.pdf`，整个输出目录拷到其他机器依然可点击。
- **Mermaid 图表**：` ```mermaid ` 代码块在构建阶段共用同一浏览器实例预渲染为矢量 SVG 并做内容哈希缓存（支持亮/暗两套配色），PDF 不依赖阅读器执行 JS。
- **中文友好排版**：A4 版式、CJK 字体栈、代码块自动换行、表格跨页重复表头、公式与引用块防断页。

## 目录结构

```text
md2pdf/
├── app/
│   ├── cli.ts                    # CLI 入口（mdconv <type>）
│   ├── browser.ts                # 跨平台 Chrome / Edge / Chromium 探测与会话管理
│   ├── paths.ts                  # 运行时资源目录与系统缓存目录解析
│   ├── commands/
│   │   └── pdf.ts                # 源/目标路径解析、预检与批量转换编排
│   └── pipeline/
│       ├── markdown.ts           # marked + KaTeX + highlight.js + 链接改写
│       ├── mermaid.ts            # Mermaid SVG 预渲染与哈希缓存
│       ├── pdf.ts                # 本地 127.0.0.1 资源服务与 printToPDF
│       └── relativize-links.ts   # 将 PDF 内 file:// 链接改写为 ./ 相对链接
├── assets/
│   ├── highlight/                # highlight.js GitHub 亮/暗配色 CSS
│   ├── katex/                    # KaTeX 样式、字体与许可证
│   └── mermaid/                  # mermaid 12.4.0 离线脚本
├── styles/
│   ├── base.css                  # 版式、代码块、表格、分页规则
│   ├── light.css                 # 亮色配色
│   └── dark.css                  # 暗色配色
├── scripts/
│   └── build.ts                  # Windows & Linux 双平台打包脚本
├── tests/
│   └── cli.test.ts               # 单元测试与端到端 PDF 转换测试
└── .github/workflows/
    └── release.yml               # Windows & Linux 自动构建发布工作流
```

## 环境要求

| 依赖 | 说明 |
| --- | --- |
| Chrome / Edge / Chromium | 自动探测（Windows 10/11 默认自带 Edge）；也可用 `--chrome <path>` 指定 |
| 中文字体（Linux） | 建议安装：`sudo apt install -y fonts-noto-cjk` |
| Bun（仅开发与打包需要） | ≥ 1.1；使用打包好的二进制文件时无需安装 Bun 或 Node.js |

## 使用方法

```bash
# 就地转换当前目录第一层所有 *.md 文件
mdconv pdf

# 指定目录并同时生成亮/暗两套主题
mdconv pdf --theme both ./notes

# 输出到指定目录（源目录可只读，绝不拷贝或修改源文件）
mdconv pdf --out ./exports ./notes

# 转换指定文件（未指定 --out 时默认输出到当前工作目录）
mdconv pdf chapter-1.md chapter-2.md

# 跳过已存在目标 PDF 的文档
mdconv pdf --no-clobber ./notes

# 仅预览解析结果，不执行转换也不写入文件
mdconv pdf --dry-run ./notes

# 容器/CI 环境或手动指定浏览器路径
mdconv pdf --no-sandbox --chrome /usr/bin/chromium ./notes
```

### 选项说明

| 选项 | 说明 |
| --- | --- |
| `-o, --out <dir>` | 输出目录（默认：单源目录时就地输出，否则输出到当前工作目录） |
| `-t, --theme <light\|dark\|both>` | 主题，默认 `light` |
| `--no-clobber` | 目标 PDF 已存在时跳过对应文档 |
| `--dry-run` | 仅打印解析出的转换计划，不执行转换也不创建目录或写文件 |
| `--no-sandbox` | 以 `--no-sandbox` 启动浏览器（适用于容器 / CI） |
| `--no-relative-links` | 保留 `file://` 绝对链接，不改写为 `./` 相对链接 |
| `--chrome <path>` | 显式指定 Chrome / Edge / Chromium 路径（也可用 `MD2PDF_CHROME_PATH`） |
| `--cache-dir <dir>` | 覆盖 Mermaid SVG 缓存目录（也可用 `MD2PDF_MERMAID_CACHE`） |
| `-v, --version` | 显示版本号 |
| `-h, --help` | 显示帮助信息 |

## 开发与打包

```bash
# 安装依赖
bun install

# 直接从源码运行
bun run dev -- pdf --help

# 类型检查与测试（含端到端 PDF 生成测试）
bun run typecheck
bun test

# 打包双平台独立分发目录（输出到 dist-pkg/）
bun run build:win     # dist-pkg/mdconv-windows-x64/（mdconv.exe + assets + styles）
bun run build:linux   # dist-pkg/mdconv-linux-x64/  （mdconv + assets + styles）
bun run build:all     # 同时构建 Windows 与 Linux
```

分发时保留整个 `mdconv-windows-x64/` 或 `mdconv-linux-x64/` 目录（确保 `assets/` 与 `styles/` 与可执行文件同级），将其加入 `PATH` 或通过软链链接到 `~/.local/bin` 即可在任意目录直接运行 `mdconv`。

## 缓存与环境变量

- **Mermaid 缓存**：默认存放在系统用户缓存目录（Windows `%LOCALAPPDATA%\md2pdf\cache\mermaid`，Linux `~/.cache/md2pdf/mermaid`），即使二进制安装在只读目录也能正常缓存。
- `MD2PDF_CHROME_PATH`：未传 `--chrome` 时的默认浏览器路径。
- `MD2PDF_MERMAID_CACHE`：覆盖 Mermaid 缓存根目录。
- `MD2PDF_RESOURCE_DIR`：覆盖包含 `assets/` 与 `styles/` 的资源目录。
- `MD2PDF_MEDIA_TYPE`：设为 `screen` 时使用屏幕媒体类型替代 `print`。
