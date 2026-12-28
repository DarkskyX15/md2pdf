# 迁移至跨平台 TypeScript CLI 并支持 Windows / Linux 独立打包

## 变更目的与主要内容

原项目依赖 Bash 脚本（`convert-to-pdf.sh`、`mdconv.sh`）与全局安装的 `md-to-pdf` CLI，无法在 Windows 上原生运行，且每次转换都要通过子进程与环境变量反复拉起浏览器。

本次变更将整个转换工具重构为跨平台 TypeScript 命令行程序（`mdconv`），移除对 Bash 与全局 `md-to-pdf` 的依赖，改用内置 `marked` + `highlight.js` + `katex` + `pdf-lib` + `puppeteer-core` 管线，自动探测本机 Chrome / Edge / Chromium 并复用单一浏览器实例，并通过 Bun 编译为 Windows（`mdconv.exe`）与 Linux（`mdconv`）独立分发包。同时移除了旧版 Bash 脚本、`config/` 与 `tools/` 目录，补齐自动化单元测试、端到端测试与 GitHub Actions 发布工作流。

## 文件变更清单

| 文件路径（相对于仓库根目录） | 变更说明 |
| --- | --- |
| `package.json` | 新增项目清单、运行时依赖（`marked`、`highlight.js`、`gray-matter`、`katex`、`pdf-lib`、`puppeteer-core`）及测试/打包脚本。 |
| `tsconfig.json` | 新增 TypeScript 严格模式编译配置。 |
| `bun.lock` | 新增 Bun 依赖锁文件。 |
| `.gitignore` | 新增忽略 `dist-cli/` 与 `dist-pkg/` 构建产物目录。 |
| `app/cli.ts` | 新增 `mdconv` CLI 参数解析与主入口。 |
| `app/browser.ts` | 新增跨平台 Chrome / Edge / Chromium 自动探测与浏览器会话管理。 |
| `app/paths.ts` | 新增资源目录定位（兼容开发态、单文件二进制与软链调用）与 OS 标准缓存目录解析。 |
| `app/commands/pdf.ts` | 新增 `mdconv pdf` 命令编排：源/目标解析、同名冲突与可写性检查、`--no-clobber`、`--dry-run`、批量转换与错误汇总。 |
| `app/pipeline/markdown.ts` | 迁移并重写 Markdown 渲染管线（KaTeX、Mermaid 占位、代码高亮、链接改写与 front-matter 支持）。 |
| `app/pipeline/mermaid.ts` | 迁移 Mermaid SVG 预渲染与内容哈希缓存，改为复用共享浏览器实例。 |
| `app/pipeline/pdf.ts` | 新增本地 `127.0.0.1` 静态资源服务与 Puppeteer `printToPDF` 导出。 |
| `app/pipeline/relativize-links.ts` | 迁移 PDF 相对链接重写逻辑为直接函数调用并兼容 Windows 路径。 |
| `assets/highlight/*` | 引入离线 `highlight.js` GitHub 亮/暗配色 CSS 与许可证。 |
| `scripts/build.ts` | 新增基于 `bun build --compile` 的 Windows / Linux 双平台打包脚本。 |
| `.github/workflows/release.yml` | 新增 Windows 与 Linux 矩阵构建、冒烟测试与 Release 发布工作流。 |
| `tests/cli.test.ts` | 新增 CLI 参数解析、路径规划、Markdown/链接工具与端到端 PDF 转换测试。 |
| `convert-to-pdf.sh` | 删除旧版 Bash 转换引擎脚本。 |
| `mdconv.sh` | 删除旧版 Bash 目录入口脚本。 |
| `config/md-to-pdf.config.js` | 删除旧版 `md-to-pdf` 配置文件（已迁入 `app/pipeline/markdown.ts`）。 |
| `tools/*` | 删除旧版独立 Node 辅助脚本（已迁入 `app/pipeline/`）。 |
| `README.md` | 同步更新英文文档至跨平台 TypeScript CLI 与打包用法。 |
| `README.zh-CN.md` | 同步更新简体中文文档至跨平台 TypeScript CLI 与打包用法。 |
| `notes/README.md` | 更新 `mdconv` 与 `pdf-conversion` 子级范围描述。 |
| `notes/specs/mdconv/mdconv.md` | 更新 `mdconv` 组件规范以反映跨平台 CLI 与打包设计。 |
| `notes/specs/pdf-conversion/pdf-conversion.md` | 更新 `pdf-conversion` 管线规范以反映内置渲染引擎与浏览器探测机制。 |
