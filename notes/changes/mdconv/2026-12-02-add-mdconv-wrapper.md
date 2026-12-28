# 新增 mdconv.sh 目录级入口与直写目标路径

## 变更目的与主要内容

此前仓库仅支持通过根目录 `convert` 脚本转换 `src/` 下的 Markdown，且 `md-to-pdf` 会先在源文件旁生成中间 PDF 再搬移至输出目录，导致仓库外转换需要先拷贝文件，且只读源目录会直接失败。

本次变更完成以下核心改造（源自 `openspec/changes/archive/2026-12-02-add-mdconv-wrapper`）：

1. **重命名转换引擎（破坏性变更）**：将 `convert` 重命名为 `convert-to-pdf.sh`（保留可执行权限），原有参数、默认 `src/` → `dist/` 行为与渲染管线保持不变。
2. **支持直接写入目标路径**：在 `config/md-to-pdf.config.js` 中新增 `MD2PDF_DEST` 环境变量支持并传给 `md-to-pdf` 的 `dest` 字段；`convert-to-pdf.sh` 逐文件导出 `MD2PDF_DEST`，不再要求源目录可写，也不在源目录残留中间 PDF（保留原搬移逻辑作兜底）。
3. **新增目录级入口 `mdconv.sh`**：提供 `mdconv.sh <type> [options] [source ...]` 入口（当前仅支持 `pdf`，通过 `case` 预留扩展点），支持自动解析当前目录/目录参数/显式文件源与默认目标目录、零拷贝直接委托 `convert-to-pdf.sh`、透传 `--theme`/`--no-sandbox`/`--no-relative-links`，并支持 `--no-clobber` 与 `--dry-run`。
4. **同步中英文文档**：更新 `README.md` 与 `README.zh-CN.md` 中的脚本名称、目录结构与仓库外转换用法。

## 文件变更清单

| 文件路径（相对于仓库根目录） | 变更说明 |
| --- | --- |
| `convert` → `convert-to-pdf.sh` | 重命名转换引擎脚本，更新帮助信息，并在逐文件转换前导出 `MD2PDF_DEST` 实现直写目标路径与失败清理。 |
| `config/md-to-pdf.config.js` | 读取环境变量 `MD2PDF_DEST`，设置时作为 `dest` 传给 `md-to-pdf`。 |
| `mdconv.sh` | 新增目录级转换包装脚本，实现 `<type>` 分发、源/目标解析、写权限与重名预检、选项透传、`--no-clobber` 与 `--dry-run`。 |
| `README.md` | 更新所有 `./convert` 引用为 `./convert-to-pdf.sh`，补充目录结构与 `mdconv.sh` 仓库外转换说明。 |
| `README.zh-CN.md` | 同步更新中文文档中的脚本引用、目录结构与 `mdconv.sh` 用法说明。 |
