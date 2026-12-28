# 修复脚本经软链或 PATH 调用时的真实路径解析

## 变更目的与主要内容

此前 `mdconv.sh` 与 `convert-to-pdf.sh` 均通过 `dirname "${BASH_SOURCE[0]}"` 计算仓库根目录 `SCRIPT_DIR`。当用户将脚本软链到 `~/.local/bin` 等 `PATH` 目录调用时，`SCRIPT_DIR` 会落到软链所在目录，导致 `mdconv.sh` 找不到 `convert-to-pdf.sh`，`convert-to-pdf.sh` 找不到仓库内的 `assets/`、`config/`、`tools/` 与 `styles/`。

本次变更完成以下修复（源自 `openspec/changes/archive/2026-12-03-fix-symlink-script-dir`）：

1. **解析脚本真实路径**：在 `mdconv.sh` 与 `convert-to-pdf.sh` 顶部增加基于 `readlink` 循环与 `pwd -P` 的路径解析逻辑，兼容绝对软链、相对软链、多级软链与 `PATH` 调用，且不依赖 GNU `readlink -f` 或 `realpath`（兼容 macOS bash 3.2）。
2. **防环路保护**：为软链解析循环增加 40 跳上限，遇到软链环路时报错退出而非死循环；直接调用行为保持不变。
3. **补充文档示例**：在中英文 README 中补充将 `mdconv.sh` 与 `convert-to-pdf.sh` 软链到 `~/.local/bin` 的用法说明。

## 文件变更清单

| 文件路径（相对于仓库根目录） | 变更说明 |
| --- | --- |
| `mdconv.sh` | 顶部新增带 40 跳上限的 `readlink` 循环与 `pwd -P`，确保经软链或 `PATH` 调用时正确定位 `convert-to-pdf.sh`。 |
| `convert-to-pdf.sh` | 顶部新增相同的真实路径解析逻辑，确保经软链或 `PATH` 调用时正确定位 `assets/`、`config/`、`tools/`、`styles/` 与 `--basedir`。 |
| `README.md` | 补充将脚本软链到 `PATH`（`~/.local/bin`）的配置示例与说明。 |
| `README.zh-CN.md` | 同步补充中文版软链到 `PATH` 的配置示例与说明。 |
