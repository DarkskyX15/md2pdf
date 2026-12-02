# Tasks

## 1. Rename the conversion engine

- [x] 1.1 Rename `convert` to `convert-to-pdf.sh` with `git mv` (keep the executable bit) and update the script's own usage text, examples and error messages to the new name. Verify with `./convert-to-pdf.sh --help` and with `bash -n convert-to-pdf.sh`.
- [x] 1.2 Update every `./convert` reference in `README.md` and `README.zh-CN.md` to `./convert-to-pdf.sh`, including the CLI section and examples. Verify with `grep -rn './convert\b' README.md README.zh-CN.md` returning nothing.

## 2. Write PDFs directly to the target path

- [x] 2.1 Add `dest` support to `config/md-to-pdf.config.js`: when `MD2PDF_DEST` is set, export it as the `dest` option. Verify with `MD2PDF_DEST=/tmp/x.pdf md-to-pdf <file> --config-file config/md-to-pdf.config.js --basedir .` producing the PDF at `/tmp/x.pdf` and nothing next to the source.
- [x] 2.2 Export `MD2PDF_DEST` from `convert-to-pdf.sh` for each computed target (single and `both` suffix variants), remove any stale target before conversion, and keep the existing "move a PDF that appeared next to the source" fallback. Verify that `./convert-to-pdf.sh` still fills `dist/` and that converting from a `chmod a-w` source directory with `-o /tmp/out` succeeds without writing into the source.

## 3. Add the `mdconv.sh` entry point

- [x] 3.1 Create `mdconv.sh` with argument parsing, the mandatory `<type>` dispatch (`pdf` only), `-h/--help`, and usage text. Verify that `./mdconv.sh` and `./mdconv.sh html` print an explanatory message and exit non-zero, while `./mdconv.sh pdf --help` exits 0.
- [x] 3.2 Implement source resolution: default to the current working directory, accept directories (first-level `*.md`) and explicit `.md` files, and report-and-exit-0 when nothing matches. Verify with a fixture directory containing three Markdown files and with an empty directory.
- [x] 3.3 Implement destination resolution (`--out`, single source directory, otherwise current directory), directory creation, unwritable-destination pre-flight, and duplicate output basename detection. Verify `mdconv.sh pdf <dir>`, `mdconv.sh pdf --out <newdir> <dir>`, `mdconv.sh pdf a.md b.md` and a duplicate-name fixture that must be rejected before conversion.
- [x] 3.4 Delegate to `convert-to-pdf.sh` using absolute paths, forward `--theme`, `--no-sandbox` and `--no-relative-links`, and propagate the exit status. Verify `--theme both` produces `.light.pdf`/`.dark.pdf`, and that a deliberately failing document makes `mdconv.sh` exit non-zero.
- [x] 3.5 Implement `--no-clobber` (skip documents whose target exists, report skips) and `--dry-run` (print planned work, write nothing). Verify both against a fixture where one target PDF already exists.
- [x] 3.6 Verify the zero-copy property: after a successful `mdconv.sh pdf` run, source Markdown files are unchanged (content and mtime), the directory contains only them plus the generated PDFs, and no `.cache/src` or `.cache/dist` exists. Cover this with the fixture used in 3.2.

## 4. Documentation

- [x] 4.1 Document `mdconv.sh` in `README.md`: repository layout (both scripts), usage with options and examples, and the note that sources are converted in place and never copied. Verify every command shown in the new section exists by running `./mdconv.sh --help`.
- [x] 4.2 Mirror the same content in `README.zh-CN.md`. Verify the two files describe the same options by diffing the option lists.

## 5. Integration verification

- [x] 5.1 Run a full regression on a temporary fixture containing math, a Mermaid block and sibling links: `mdconv.sh pdf --theme both`, then confirm PDFs land in the fixture directory, formulas and diagrams render, and relative links open the sibling PDF in Chrome. Also run `./convert-to-pdf.sh` in the repository and confirm `dist/` is rebuilt with unchanged page counts.
- [x] 5.2 Run `openspec validate add-mdconv-wrapper --strict` and confirm the change validates cleanly.

## Workflow follow-up

- Archive the change with `/openspec-archive-change` once the tasks above are complete.
