# mdconv 规范

## 职责边界

`mdconv`（入口 `app/cli.ts`，命令实现 `app/commands/pdf.ts`）是跨平台（Windows & Linux）的纯命令行 Markdown 转换工具，支持在任意目录就地转换 Markdown 或输出到指定目录，不复制、不移动、不暂存任何源文件。

## 核心需求与行为约定

### 1. 必选输出类型参数

- `mdconv <type> [options] [source ...]` 必须将输出类型作为第一个位置参数；当前仅支持 `pdf`。
- 缺少类型参数或传入不支持的类型时，输出用法或错误提示（包含支持的类型列表），不执行任何转换，并以非零状态退出。
- 支持 `-h`/`--help` 与 `-v`/`--version`。

### 2. 源路径解析

- 不传源位置参数时，默认扫描当前工作目录第一层的 `*.md` 文件（大小写不敏感扩展名，按路径排序）。
- 传入位置参数时，支持目录（仅取第一层 `*.md`，不递归）与显式 `.md` 文件路径。
- 未找到任何 `.md` 文件时打印提示信息、不产生输出，并以状态码 `0` 退出。

### 3. 目标目录解析与预检

- 指定 `-o` / `--out <dir>` 时输出到该目录（不存在时自动创建，`--dry-run` 下仅打印将创建提示）。
- 未指定 `--out` 时：
  - 传入显式文件参数时默认输出到当前工作目录。
  - 所有源来自单个目录时默认输出到该源目录（就地生成 PDF）。
  - 传入多个源目录时默认输出到当前工作目录。
- 转换前检查跨目录同名输出冲突（Windows 不区分大小写，Linux 区分大小写）以及目标目录（或最近已存在父目录）可写性。

### 4. 零拷贝与选项语义

- 直接读取源 Markdown 并将 PDF 写入目标路径，严禁复制、移动、重命名或修改源文件。
- 支持选项：`-t`/`--theme <light|dark|both>`、`-o`/`--out <dir>`、`--no-clobber`、`--dry-run`、`--no-sandbox`、`--no-relative-links`、`--chrome <path>`、`--cache-dir <dir>`。
- 单篇文档失败时清理其目标位置的残留文件，继续转换其余文档，最终列出失败项并以非零状态退出。

### 5. 双平台打包与资源定位

- 通过 `scripts/build.ts`（`bun build --compile`）分别构建 `mdconv-windows-x64`（`mdconv.exe`）与 `mdconv-linux-x64`（`mdconv`），随包携带 `assets/` 与 `styles/`。
- `app/paths.ts` 通过 `fs.realpathSync(process.execPath)` 支持从任意路径、软链或 `PATH` 调用并定位资源目录；Mermaid 缓存默认写入系统用户缓存目录，兼容只读安装目录。
