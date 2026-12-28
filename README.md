**English** | [简体中文](README.zh-CN.md)

# md2pdf (`mdconv`)

A cross-platform (Windows & Linux) offline Markdown-to-PDF command-line tool with KaTeX math, light/dark themes, pre-rendered Mermaid vector diagrams, and portable relative PDF links.

Under the hood it uses `marked` + `highlight.js` + `katex` + `pdf-lib` + `puppeteer-core` driving your local Chrome, Edge, or Chromium browser. All fonts, stylesheets, and Mermaid bundles are vendored under `assets/` and `styles/`, so **builds run fully offline** — no CDN required.

## Features

- **Cross-platform standalone CLI**: compiles via Bun into standalone Windows (`mdconv.exe`) and Linux (`mdconv`) executables with zero Node.js runtime dependency.
- **Zero bundled browser bloat**: automatically discovers your system Chrome, Microsoft Edge (preinstalled on Windows 10/11), or Chromium; override anytime with `--chrome` or `MD2PDF_CHROME_PATH`.
- **Math**: inline `$...$` and display `$$...$$` rendered by KaTeX during Markdown parsing, so `\,`, `\|`, and `\\` survive intact.
- **Light / dark themes**: the dark theme paints the entire page via `@page`; `--theme both` emits `{name}.light.pdf` and `{name}.dark.pdf`.
- **Portable links**: `[previous](01-intuition.md)` is rewritten to `./01-intuition.pdf`, so you can move the whole output folder across machines.
- **Mermaid diagrams**: fenced ` ```mermaid ` blocks are pre-rendered to cached vector SVGs (light and dark palettes) using a shared headless browser instance.
- **CJK-friendly layout**: A4 page size, CJK font stack, wrapped code blocks, repeating table headers, and page-break protection.

## Repository layout

```text
md2pdf/
├── app/
│   ├── cli.ts                    # CLI entry point (mdconv <type>)
│   ├── browser.ts                # Cross-platform Chrome / Edge / Chromium discovery
│   ├── paths.ts                  # Resource & OS cache directory resolution
│   ├── commands/
│   │   └── pdf.ts                # Source/destination planning & orchestration
│   └── pipeline/
│       ├── markdown.ts           # marked + KaTeX + highlight.js + link rewriting
│       ├── mermaid.ts            # Mermaid SVG pre-rendering & content-hash cache
│       ├── pdf.ts                # Local 127.0.0.1 asset server & printToPDF
│       └── relativize-links.ts   # Rewrites file:// PDF links to ./ relative links
├── assets/
│   ├── highlight/                # highlight.js GitHub light/dark CSS
│   ├── katex/                    # KaTeX CSS, fonts, license
│   └── mermaid/                  # mermaid 12.4.0 bundle
├── styles/
│   ├── base.css                  # Layout, code blocks, tables, page breaks
│   ├── light.css                 # Light palette
│   └── dark.css                  # Dark palette
├── scripts/
│   └── build.ts                  # Windows & Linux standalone packaging script
├── tests/
│   └── cli.test.ts               # Unit & end-to-end tests
└── .github/workflows/
    └── release.yml               # Automated Windows & Linux release builds
```

## Requirements

| Dependency | Notes |
| --- | --- |
| Chrome / Edge / Chromium | Auto-detected (Windows 10/11 includes Edge out of the box); or pass `--chrome <path>` |
| CJK fonts (Linux) | Recommended: `sudo apt install -y fonts-noto-cjk` |
| Bun (development / build only) | ≥ 1.1 for running from source or compiling binaries; end users of packaged binaries do not need Bun or Node.js |

## Usage

```bash
# Convert all first-level *.md files in the current directory (in-place)
mdconv pdf

# Convert a directory with both light and dark themes
mdconv pdf --theme both ./notes

# Convert into a separate output directory
mdconv pdf --out ./exports ./notes

# Convert specific files (defaults to current directory when --out is omitted)
mdconv pdf chapter-1.md chapter-2.md

# Skip documents whose PDF already exists
mdconv pdf --no-clobber ./notes

# Preview the resolved plan without converting or writing files
mdconv pdf --dry-run ./notes

# Explicit browser path or CI/container mode
mdconv pdf --no-sandbox --chrome /usr/bin/chromium ./notes
```

### Options

| Option | Description |
| --- | --- |
| `-o, --out <dir>` | Output directory (default: single source directory, otherwise current working directory) |
| `-t, --theme <light\|dark\|both>` | Theme selection, default `light` |
| `--no-clobber` | Skip documents whose target PDF already exists |
| `--dry-run` | Print resolved plan without converting or writing files |
| `--no-sandbox` | Launch browser with `--no-sandbox` (containers / CI) |
| `--no-relative-links` | Keep absolute `file://` links instead of rewriting to `./` relative links |
| `--chrome <path>` | Explicit path to Chrome / Edge / Chromium (or set `MD2PDF_CHROME_PATH`) |
| `--cache-dir <dir>` | Override Mermaid SVG cache directory (or set `MD2PDF_MERMAID_CACHE`) |
| `-v, --version` | Show version |
| `-h, --help` | Show help |

## Development & Packaging

```bash
# Install dependencies
bun install

# Run directly from source
bun run dev -- pdf --help

# Typecheck and run tests (including E2E PDF generation)
bun run typecheck
bun test

# Build standalone packages into dist-pkg/
bun run build:win     # dist-pkg/mdconv-windows-x64/ (mdconv.exe + assets + styles)
bun run build:linux   # dist-pkg/mdconv-linux-x64/   (mdconv + assets + styles)
bun run build:all     # both targets
```

Distribute the entire `mdconv-windows-x64/` or `mdconv-linux-x64/` directory (keep `assets/` and `styles/` alongside the binary) and add it to your `PATH` (or symlink the binary into `~/.local/bin`).

## Cache & Environment Variables

- **Mermaid cache**: stored in the OS user cache directory by default (`%LOCALAPPDATA%\md2pdf\cache\mermaid` on Windows, `~/.cache/md2pdf/mermaid` on Linux), so the binary can be installed in read-only directories.
- `MD2PDF_CHROME_PATH`: default browser executable path when `--chrome` is not passed.
- `MD2PDF_MERMAID_CACHE`: override Mermaid cache root.
- `MD2PDF_RESOURCE_DIR`: override directory containing `assets/` and `styles/`.
- `MD2PDF_MEDIA_TYPE`: set to `screen` to emulate screen media instead of `print`.
