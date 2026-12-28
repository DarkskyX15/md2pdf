# pdf-conversion 规范

## 职责边界

`convert-to-pdf.sh` 是仓库的核心 Markdown 转 PDF 引擎，配合 `config/md-to-pdf.config.js`、`styles/`、`tools/` 与 `assets/`，将指定目录或显式列表中的 Markdown 文档转换为带有 KaTeX 数学公式、亮/暗主题、Mermaid 矢量图与相对内部链接的 PDF，并直接写入目标目录。

## 核心需求与行为约定

### 1. 入口脚本与 CLI 契约

- 仓库根目录提供可执行脚本 `convert-to-pdf.sh`（由原 `convert` 重命名而来）。
- 支持参数：
  - `-t` / `--theme <light|dark|both>`（默认 `light`）
  - `-o` / `--out <dir>`（默认 `dist`）
  - `-s` / `--src <dir>`（默认 `src`，仅发现第一层 `*.md`）
  - `--no-sandbox`（无沙箱启动 Chrome，适用于容器/CI）
  - `--no-relative-links`（保留 `file://` 绝对链接）
  - `-h` / `--help`（打印帮助并以状态码 `0` 退出）
  - 可选显式 `.md` 文件路径参数
- 无参数调用 `./convert-to-pdf.sh` 时，默认转换 `src/*.md` 并输出到 `dist/`。

### 2. 直接写入目标目录

- 每篇文档的 PDF 直接输出至 `<out>/<name>.pdf`；`--theme both` 时分别输出 `<out>/<name>.light.pdf` 与 `<out>/<name>.dark.pdf`。
- `config/md-to-pdf.config.js` 支持读取环境变量 `MD2PDF_DEST` 并透传为 `md-to-pdf` 的 `dest` 配置；`convert-to-pdf.sh` 在逐文件转换前导出该变量。
- 转换过程不要求源目录可写，也不得在源 Markdown 旁残留中间 PDF（旧的源旁搬移逻辑仅作为兜底保留）。
- 若文档自身 front-matter 显式指定了 `dest:`，允许其覆盖配置默认值（视为用户显式意图）。

### 3. 失败清理与退出语义

- 转换前清理目标路径上的旧产物；若单篇文档转换失败，清理残留/不完整的目标 PDF，继续处理其余文档，最后在汇总中列出失败项并以非零状态退出。

### 4. 内容管线一致性

- 保持既有文档渲染管线不变：
  - KaTeX 数学公式（marked 扩展在解析阶段渲染，离线字体/样式）
  - 亮色 / 暗色主题 CSS（`styles/base.css`、`light.css`、`dark.css`）
  - Mermaid 构建期预渲染为矢量 SVG（缓存在 `<repo>/.cache/mermaid/<theme>/<hash>.svg`）
  - `tools/relativize-links.js` 通过 `pdf-lib` 将 `file://` 链接改写为 `./xxx.pdf` 相对链接

### 5. 引擎自身真实路径解析

- `convert-to-pdf.sh` 在计算仓库根目录（用于定位 `assets/`、`config/`、`tools/`、`styles/` 以及 `md-to-pdf --basedir`）之前，必须通过可移植的 `readlink` 循环与 `pwd -P` 解析自身真实文件路径（跳数上限 40）。
- 通过软链或 `PATH` 调用（如 `~/.local/bin/convert-to-pdf`）时，能够正常读取仓库内配置与离线资源并完成转换，直接调用行为保持不变。

## 设计约束与注意事项

- `config/md-to-pdf.config.js` 通过环境变量参数化单次运行：`MD2PDF_THEME`、`MD2PDF_SOURCE_DIR`、`MD2PDF_OUTPUT_DIR`、`MD2PDF_LINK_SUFFIX`、`MD2PDF_MERMAID_CACHE`、`MD2PDF_DEST` 及沙箱/配置目录相关变量。
- Mermaid 缓存始终位于 `<repo>/.cache/mermaid`，在仓库外转换文档时同样复用该缓存目录。
- 路径解析逻辑在 `convert-to-pdf.sh` 与 `mdconv.sh` 中各自独立维护，不引入外部共享库或 `readlink -f` / `realpath` 依赖。
