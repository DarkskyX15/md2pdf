# Proposal

## Why

The repository can only convert the Markdown that lives in its own `src/` directory: the entry script is called `convert`, it is bound to repo-relative defaults, and md-to-pdf writes the intermediate PDF next to the source file before the script moves it. Users who keep notes elsewhere must copy files into the repo first, and conversion fails outright when the source directory is read-only.

A thin, folder-oriented entry point is needed so that `mdconv pdf` in any directory converts that directory's Markdown in place, without staging copies.

## What Changes

- **BREAKING** Rename the conversion entry script `convert` to `convert-to-pdf.sh`; its arguments and defaults (`src/` → `dist/`) stay the same.
- Write PDFs **directly to the target path**: `config/md-to-pdf.config.js` gains a `MD2PDF_DEST` override and `convert-to-pdf.sh` sets it per file, so md-to-pdf no longer creates an intermediate PDF beside the source. The fallback "move the PDF that md-to-pdf wrote next to the source" path is kept for compatibility.
- Add `mdconv.sh`, a wrapper with a mandatory `<type>` argument (`pdf` only for now) that:
  - discovers Markdown in its current working directory (or the paths given on the command line),
  - resolves the output directory (defaults: single source directory → that directory; multiple or explicit files → current working directory),
  - invokes `convert-to-pdf.sh` with `--src`/`--out`/`--theme`, without copying or moving any source file and without using `.cache/src` or `.cache/dist`,
  - forwards `--no-sandbox` and `--no-relative-links`, and supports `--no-clobber`, `--dry-run`, `--help`.
- Update the English and Chinese READMEs for the renamed script and the new entry point.
- Extension point: `mdconv.sh` dispatches on `<type>` so future output types can be added without changing the CLI shape.

## Capabilities

### New Capabilities

- `pdf-conversion`: the conversion entry script's observable contract — name, arguments, output naming, writing results directly to the target directory, and how source files are treated.
- `mdconv`: the folder-oriented wrapper — mandatory output type, source and destination resolution, zero-copy behaviour, option pass-through, and failure handling.

### Modified Capabilities

None. No capability specs existed before this change.

## Impact

- `convert` → `convert-to-pdf.sh` (renamed, executable bit kept); every `./convert` reference in docs and examples changes.
- `config/md-to-pdf.config.js`: new `dest` handling driven by `MD2PDF_DEST`.
- New `mdconv.sh` at the repository root.
- `README.md`, `README.zh-CN.md`: usage, repository layout, and examples.
- No change to `src/`, `dist/`, `.cache/mermaid` handling, KaTeX, Mermaid pre-rendering, or link rewriting.
- No new dependencies; `mdconv.sh` reuses the installed `md-to-pdf`, Chromium, and the repository's vendored assets.
