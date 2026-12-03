**English** | [简体中文](README.zh-CN.md)

# md2pdf

A small, opinionated wrapper around [md-to-pdf](https://github.com/simonhaenisch/md-to-pdf) that turns a folder of Markdown into print-ready PDFs with KaTeX math, light/dark themes and internal links that keep working after you copy the whole output folder elsewhere.

Under the hood it is md-to-pdf (marked + Puppeteer + Chromium). KaTeX and the PDF post-processing library are vendored under `assets/`, so **builds run fully offline** — no CDN required.

## Features

- **Math**: inline `$...$` and display `$$...$$`, including `aligned`, `underbrace`, `\left[ \|...\| \right]` and `\text{中文}` inside formulas. KaTeX renders during Markdown parsing, so `\,`, `\|` and `\\` are not eaten by Markdown's escape rules.
- **Light / dark themes**: the dark theme paints the whole page via `@page`, not just the content column.
- **Both themes at once**: `--theme both` emits `{name}.light.pdf` and `{name}.dark.pdf`.
- **Portable links**: `[previous](01-intuition.md)` becomes a link to `./01-intuition.pdf`, so the output folder works on any machine.
- **CJK-friendly layout**: A4, CJK font stack, wrapped code blocks, repeating table headers, and page-break rules for formulas and blockquotes.
- **Mermaid diagrams**: fenced ` ```mermaid ` blocks are pre-rendered to SVG at build time (vector output, light and dark palettes), so the PDF never depends on JavaScript in the viewer.

## Repository layout

```text
md2pdf/
├── convert-to-pdf.sh           # conversion engine (bash)
├── mdconv.sh                   # folder entry point: mdconv <type> (bash)
├── src/                        # Markdown sources (default input folder, gitignored)
├── config/
│   └── md-to-pdf.config.js      # math extensions, theme, margins, link rewriting
├── styles/
│   ├── base.css                 # layout, code blocks, tables, page breaks
│   ├── light.css                # light palette
│   └── dark.css                 # dark palette
├── assets/
│   ├── katex/                   # KaTeX 0.16.10 (JS, CSS, fonts, license)
│   ├── mermaid/                 # mermaid 12.4.0 bundle (for pre-rendering)
│   └── pdf-lib/                 # pdf-lib 1.17.1 (link post-processing)
├── tools/
│   ├── relativize-links.js      # rewrites file:// links into relative ones
│   ├── render-mermaid.js        # pre-renders ```mermaid blocks to SVG
│   └── mermaid-cache.js         # shared hashing / cache-path rules
├── .cache/mermaid/              # rendered SVG cache (gitignored)
└── dist/                        # generated output (gitignored)
```

## Requirements

| Dependency | Notes |
| --- | --- |
| Node.js | ≥ 18 (developed and tested on v22) |
| md-to-pdf | 5.x, installed globally |
| Chromium / Chrome | driven by Puppeteer; downloads automatically on install |
| CJK fonts | Noto Sans CJK SC recommended (Debian/Ubuntu: `fonts-noto-cjk`) |
| bash, coreutils | for the `convert-to-pdf.sh` script itself |

KaTeX, pdf-lib and the highlight.js stylesheets are already vendored or shipped with `md-to-pdf`; **no extra `npm install` is needed**.

### Install dependencies

```bash
# 1. Node.js 18+ (example uses nvm)
nvm install 22 && nvm use 22

# 2. md-to-pdf (also pulls in Puppeteer and Chromium)
npm install -g md-to-pdf

# 3. CJK fonts (missing glyphs render as boxes otherwise)
sudo apt install -y fonts-noto-cjk

# 4. Verify
md-to-pdf --version      # expect 5.x
node -v                  # expect v18 or newer
```

## Installing Puppeteer and Chrome

`md-to-pdf` depends on Puppeteer, and `npm install -g md-to-pdf` runs Puppeteer's install script, which downloads a matching **Chrome for Testing** into the Puppeteer cache (`~/.cache/puppeteer` on Linux, `~/Library/Caches/puppeteer` on macOS). In the common case there is nothing else to do — `./convert-to-pdf.sh` just works.

Check what is already cached (using the Puppeteer bundled with your global md-to-pdf):

```bash
node "$(npm root -g)/md-to-pdf/node_modules/puppeteer/lib/puppeteer/node/cli.js" browsers list
```

```text
chrome@157.0.8103.50 (linux) /home/you/.cache/puppeteer/chrome/linux-157.0.8103.50/chrome-linux64/chrome
```

If nothing is listed — for example the download was skipped in CI, `PUPPETEER_SKIP_DOWNLOAD=1` was set, or you have no network during `npm install` — download it explicitly:

```bash
# Option A: use the Puppeteer that md-to-pdf already ships (recommended)
node "$(npm root -g)/md-to-pdf/node_modules/puppeteer/lib/puppeteer/node/cli.js" browsers install chrome

# Option B: run Puppeteer's installer script directly
node "$(npm root -g)/md-to-pdf/node_modules/puppeteer/install.mjs"

# Option C: fetch a browser with npx (picks a stable Chrome)
npx puppeteer browsers install chrome
```

`install.mjs` accepts Puppeteer's usual flags; the CLI form (`browsers install chrome@stable`) lets you pin a channel or version.

**Already have Chrome?** Skip the download and point Puppeteer at your system binary:

```bash
export PUPPETEER_EXECUTABLE_PATH=/usr/bin/google-chrome
./convert-to-pdf.sh
```

**Custom cache location** (read-only home directories, containers):

```bash
export PUPPETEER_CACHE_DIR="$HOME/.local/share/puppeteer"
```

Version note: md-to-pdf pins a specific Puppeteer version, so prefer Option A/B over installing a newer standalone Puppeteer globally — the bundled CLI always downloads a browser revision that md-to-pdf can actually launch.

## Quick start

```bash
git clone git@github.com:DarkskyX15/md2pdf.git
cd md2pdf

cp /path/to/your/*.md src/   # put your Markdown into src/ (not tracked by git)
./convert-to-pdf.sh                    # src/*.md -> dist/*.pdf (light theme)
ls dist
```

`src/` is intentionally gitignored: this repository ships the toolchain only, and the Markdown you convert stays on your machine.

### Put the tools on PATH

Both scripts resolve their own real path, so symlinks (absolute, relative or chained) work:

```bash
mkdir -p ~/.local/bin
ln -sf "$PWD/mdconv.sh"         ~/.local/bin/mdconv
ln -sf "$PWD/convert-to-pdf.sh" ~/.local/bin/convert-to-pdf

cd ~/notes && mdconv pdf        # works from any directory
```

The scripts follow the symlink back to the checkout, so `assets/`, `config/` and the conversion engine are still found.

## Converting Markdown outside this repository

`mdconv.sh` converts Markdown that lives anywhere, in place, without copying it into `src/` first:

```bash
cd ~/notes
/path/to/md2pdf/mdconv.sh pdf            # ~/notes/*.md -> ~/notes/*.pdf
/path/to/md2pdf/mdconv.sh pdf --theme both ~/notes
/path/to/md2pdf/mdconv.sh pdf --out ~/exports ~/notes
```

```text
Usage: ./mdconv.sh <type> [options] [source ...]

Types:
  pdf               Convert Markdown files to PDF

Options:
  -o, --out <dir>   Output directory (default: single source directory,
                    otherwise the current working directory)
  -t, --theme <light|dark|both>   Forwarded to convert-to-pdf.sh, default light
      --no-clobber  Skip documents whose PDF already exists in the output directory
      --dry-run     Print the resolved work without converting or writing files
      --no-sandbox  Forwarded to convert-to-pdf.sh (containers / CI)
      --no-relative-links         Forwarded to convert-to-pdf.sh
  -h, --help        Show help
```

Behaviour:

- The source defaults to the current working directory; positional arguments may be directories (their first-level `*.md` files) or explicit `.md` files.
- The destination is `--out` when given, otherwise the source directory for a single directory source, and the current working directory when several sources or explicit files are used.
- Sources are **never copied, moved or staged**: there is no `.cache/src` or `.cache/dist`, and the Markdown files keep their content and timestamps. Conversion itself is delegated to `./convert-to-pdf.sh`, which writes each PDF straight to its target path.
- `--theme`, `--no-sandbox` and `--no-relative-links` are forwarded unchanged; `--theme both` produces `{name}.light.pdf` and `{name}.dark.pdf`.
- `--no-clobber` skips documents whose PDFs already exist, and `--dry-run` prints the resolved source, destination and documents without writing anything.

## CLI

```text
Usage: ./convert-to-pdf.sh [options] [file.md ...]

Options:
  -t, --theme <light|dark|both>  Theme, default light
  -o, --out <dir>                Output folder, default dist
  -s, --src <dir>                Source folder (discovers *.md), default src
      --no-sandbox               Launch Chrome with --no-sandbox (containers/CI)
      --no-relative-links        Keep absolute file:// links instead of relative
  -h, --help                     Show help
```


Common invocations:

```bash
./convert-to-pdf.sh                              # every document, light theme
./convert-to-pdf.sh --theme dark                 # every document, dark theme
./convert-to-pdf.sh --theme both                 # every document, light + dark
./convert-to-pdf.sh chapter-1.md                 # one document (resolved against src/ or cwd)
./convert-to-pdf.sh --theme dark chapter-1.md chapter-7.md
./convert-to-pdf.sh --src notes --out build      # different source and output folders
./convert-to-pdf.sh --no-sandbox                 # containers / CI without a Chrome sandbox
```

`--src` only discovers `*.md` directly inside the given folder (no recursion). The source folder may live outside this repository; in that case only Markdown files **in the same folder** link to each other.

### Output naming

| Mode | Files |
| --- | --- |
| `--theme light` (default) | `dist/{name}.pdf` |
| `--theme dark` | `dist/{name}.pdf` (overwrites the light one) |
| `--theme both` | `dist/{name}.light.pdf`, `dist/{name}.dark.pdf` |

Existing PDFs with the same name are overwritten. `dist/` is not versioned — run `./convert-to-pdf.sh` to rebuild.

## Mermaid diagrams

A fenced block tagged `mermaid` becomes a vector diagram in the PDF:

````markdown
```mermaid
graph LR
  A[Markdown] --> B[HTML]
  B --> C[PDF]
```
````

Diagrams are **pre-rendered at build time**, not at PDF-open time:

1. `./convert-to-pdf.sh` scans the Markdown for ` ```mermaid ` blocks.
2. `tools/render-mermaid.js` drives the same headless Chrome and the bundled mermaid (`assets/mermaid/`, no extra `npm install`, no network) to render each block into SVG.
3. Results are cached under `.cache/mermaid/<theme>/<hash>.svg`; the marked extension inlines the SVG into the printed HTML.
4. PDFs therefore contain static vector graphics — they render the same in any viewer, and dark-theme PDFs get mermaid's dark palette.

Notes:

- Output is vector (mermaid's `look: classic` avoids drop-shadow filters, which Chromium would otherwise rasterize).
- Diagrams are rendered per theme, so `--theme both` produces light and dark variants.
- The cache is keyed by a hash of the diagram source, theme and renderer version. Edit a diagram and only that one re-renders; delete `.cache/mermaid` to force a full rebuild.
- Only top-level fences are supported (not inside list items or blockquotes), and `securityLevel: 'strict'` is used (no HTML labels, no click handlers).
- If pre-rendering fails, the block degrades to a labelled code block instead of breaking the conversion.

## How it works

```text
src/*.md
  └─ mermaid blocks ──────────────────► pre-rendered SVG (.cache/mermaid, build time)
  └─ marked + custom math extensions ──► KaTeX HTML (rendered during parsing)
       └─ custom link renderer ─────────► file:// links to the final PDFs
            └─ Chromium print ──────────► A4 PDF (theme CSS, local KaTeX fonts)
                 └─ pdf-lib ────────────► file:// rewritten to ./name.pdf
```

Why the extra pdf-lib step: to resolve relative paths (CSS, fonts), md-to-pdf serves the page from `http://localhost:<port>/` and then prints it. Chromium therefore bakes every relative link into `http://localhost:<port>/...`, which is dead as soon as the browser closes. `config/md-to-pdf.config.js` first rewrites those links to the final `file://` paths, and `tools/relativize-links.js` strips the prefix afterwards.

Relative links always carry a `./` prefix: Chrome's PDF viewer treats a name with several dots — such as `01-intuition.light.pdf` — as a host and resolves it to `http://01-intuition.light.pdf/`. The `./` makes it resolve as a path.

## Link behavior

| Markdown | Resulting PDF link |
| --- | --- |
| `[x](https://example.com)` | kept as an external link |
| `[x](01-intuition.md)` (same folder, file exists) | `./01-intuition.pdf` (`.light.pdf` / `.dark.pdf` in both mode) |
| `[x](paper.pdf)` (local file exists) | absolute `file://` link (the file is not copied into `dist/`) |
| `[x](../other/note.md)` (different folder) | text only |
| `[x](../papers/foo.pdf)` (file missing) | text only |
| `[x](#anchor)` | text only (PDF has no matching heading anchors) |

## Customization

- **Colors and fonts**: CSS variables (`--bg`, `--fg`, `--link`, …) at the top of `styles/light.css` and `styles/dark.css`.
- **Body typography**: `styles/base.css` — 10.5pt body text, 1.7 line height, spacing, page-break rules.
- **Margins / paper / header-footer**: `pdf_options` in `config/md-to-pdf.config.js` (`format`, `margin`, `headerTemplate`, …).
- **Code highlighting**: `highlight_style` in the config (`github` for light, `github-dark` for dark; `monokai` etc. also work).
- **Math support**: the `mathBlock` / `mathInline` marked extensions in `config/md-to-pdf.config.js`.

## Troubleshooting

**`No usable sandbox!` when Chrome starts**

Ubuntu 23.10+ and most containers disable unprivileged user namespaces:

```bash
./convert-to-pdf.sh --no-sandbox
```

**`Read-only file system` while writing `~/.config/google-chrome`**

`--no-sandbox` points Chrome's profile and cache at a temporary directory that is cleaned up afterwards. If it still fails, check that `$TMPDIR` is writable or set `PUPPETEER_CACHE_DIR` to a writable path.

**Chinese text renders as boxes**

Install `fonts-noto-cjk`, or replace the `font-family` in `styles/base.css` with a CJK font you already have.

**Formulas appear as raw LaTeX**

The formula was not picked up by KaTeX — this project only understands `$...$` and `$$...$$` (not `\(...\)`), and a `$$` block must be its own paragraph.

**Literal `**` in the README table of contents**

The pattern `**[title](link)**：` (bold wrapping a link, immediately followed by a full-width punctuation) degrades to plain text in marked 4.x; adding a space before the punctuation (`**[x](y)** ：`) fixes it. This is a known marked issue with CJK punctuation boundaries, unrelated to link rewriting.

**`mermaid diagram not pre-rendered` warning / diagram shows as code**

The SVG cache was missing when the PDF was printed — usually because `md-to-pdf` was invoked directly instead of through `./convert-to-pdf.sh`. Run `./convert-to-pdf.sh` (it pre-renders first), or delete `.cache/mermaid` and convert again.

**Slow conversions**

Every document and theme starts its own headless Chrome (about 1–2 seconds each); 8 documents × 2 themes takes roughly 20–30 seconds.

## Third-party components

| Component | Version | License | Location |
| --- | --- | --- | --- |
| [md-to-pdf](https://github.com/simonhaenisch/md-to-pdf) | 5.2.5 | MIT | external dependency |
| [KaTeX](https://katex.org/) | 0.16.10 | MIT (fonts: SIL OFL 1.1) | `assets/katex/` |
| [mermaid](https://mermaid.js.org/) | 12.4.0 | MIT | `assets/mermaid/` |
| [pdf-lib](https://pdf-lib.js.org/) | 1.17.1 | MIT | `assets/pdf-lib/` |

Markdown sources under `src/` are gitignored and are not part of this repository.
