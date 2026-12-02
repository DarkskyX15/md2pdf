# Design

## Context

- `convert` (bash, repo root) is the single conversion engine. It `cd`s to the repository root, resolves `--src` (default `src`) and `--out` (default `dist`), renders each document with `md-to-pdf`, then moves the produced PDF from the source directory to the output directory.
- `md-to-pdf` writes its output next to the input file unless the config supplies a `dest`, so the move step exists only because no `dest` was set.
- The configuration (`config/md-to-pdf.config.js`) is already parameterised by environment variables set per run: `MD2PDF_THEME`, `MD2PDF_SOURCE_DIR`, `MD2PDF_OUTPUT_DIR`, `MD2PDF_LINK_SUFFIX`, `MD2PDF_MERMAID_CACHE`, plus the sandbox/profile flags. Adding one more variable fits the existing pattern.
- Mermaid diagrams are pre-rendered by `convert` into `<repo>/.cache/mermaid` before documents are printed; nothing else uses `.cache`.
- The repository is a CLI toolchain, not a library: scripts at the root, assets vendored under `assets/`, docs in `README.md` and `README.zh-CN.md`.

See `proposal.md` for motivation.

## Goals / Non-Goals

**Goals:**

- A user can convert Markdown that lives anywhere, in place, with one command and no preparation step.
- The conversion engine keeps a single implementation; the new entry point only maps arguments.
- Conversion never writes into a read-only source directory, and never leaves intermediate files in it.
- The repository’s own `src/` → `dist/` workflow keeps working unchanged.

**Non-Goals:**

- Recursive directory walking, glob patterns, or watching for changes.
- Additional output types (`html`, `docx`); only the dispatch point is reserved.
- Carrying non-Markdown assets (images, linked PDFs) across directories; those links continue to degrade to plain text per existing rules.
- Concurrency control between simultaneous `mdconv.sh` runs.
- Cross-platform support beyond Linux/macOS bash.

## Decisions

### D1 — Write directly to the target path instead of staging copies

`config/md-to-pdf.config.js` SHALL pass `dest: process.env.MD2PDF_DEST` when that variable is set, and `convert-to-pdf.sh` SHALL export it before each conversion (`<out>/<name><suffix>.pdf`). The legacy "move the PDF that appeared next to the source" branch stays as a fallback.

- Rationale: removes the only reason the source directory must be writable, eliminates an intermediate file, and makes the move step a no-op.
- Alternatives rejected: (a) staging sources into `.cache/src` and moving results back — copies data, risks stranding files, creates a second source of truth; (b) converting to a temporary path and renaming — still needs the config change and adds bookkeeping.
- Constraint: `md-to-pdf` only applies the default output path when `config.dest` is undefined, so a `dest` from the config file wins; front-matter `dest:` in a document would still override it, which is treated as user intent.

### D2 — `mdconv.sh` is a thin delegating wrapper

`mdconv.sh` parses its own arguments, resolves the source list and the destination directory, then invokes `convert-to-pdf.sh` with absolute `--src`/`--out` paths and passes through supported flags.

- Rationale: one engine, one place for KaTeX/Mermaid/link logic; the wrapper stays small and testable.
- Alternatives rejected: (a) copy conversion logic into `mdconv.sh` — duplicates behaviour and drifts; (b) make `convert-to-pdf.sh` accept an arbitrary CLI shape and drop the wrapper — the user asked for a distinct `mdconv <type>` entry point and type dispatch.
- Absolute paths are mandatory because `convert-to-pdf.sh` changes directory to the repository root before resolving relative arguments.

### D3 — Rename `convert` to `convert-to-pdf.sh`

The engine keeps its arguments, defaults and behaviour; only the filename, help text and documentation change. No compatibility alias is created (explicitly declined by the user), so this is a breaking rename documented in the READMEs.

### D4 — Destination resolution rule

`--out` wins. Otherwise: a single source directory → that directory; multiple source directories or explicit `.md` arguments → the current working directory.

- Rationale: matches user expectation for the dominant cases (`cd notes && mdconv pdf`, `mdconv pdf ~/notes`) while keeping mixed-file invocations predictable instead of guessing one of several directories.

### D5 — Type dispatch in the wrapper

`mdconv.sh` parses `<type>` first and dispatches through a `case`; only `pdf` is implemented. Unknown or missing types print usage and exit non-zero before any source resolution or conversion happens.

- Rationale: reserves the CLI shape for future types without committing to an abstraction now.

### D6 — Option handling

- `--theme`, `--no-sandbox`, `--no-relative-links` are forwarded verbatim to the conversion script.
- `--no-clobber` is implemented in the wrapper by computing the expected target filenames (`<name>.pdf` for single themes, `<name>.<theme>.pdf` for `both`) and skipping documents whose target already exists; skipped documents are reported in the summary.
- `--dry-run` prints the resolved type, source list, destination and the delegated command, then exits 0 without writing anything.
- Duplicate output basenames across different source directories are rejected before conversion (the engine already rejects duplicates within one batch).

### D7 — Failure and cleanup semantics

- `convert-to-pdf.sh` keeps its current behaviour: stale target removed before conversion, partial output removed on failure, remaining documents processed, non-zero exit at the end.
- `mdconv.sh` propagates that exit status and reports the delegated failures; it never deletes or modifies source files, so there is nothing to roll back.
- A pre-flight check refuses to run when the destination is not writable and `--out` was not supplied to redirect output, producing a clear message instead of a browser-level failure.

### D8 — Documentation and repository layout

`README.md` and `README.zh-CN.md` gain the new script in the layout tree, a `mdconv.sh` usage section, and all `./convert` references switch to `./convert-to-pdf.sh`. No new dependencies, no `.gitignore` change.

## Risks / Trade-offs

- [Breaking rename: existing scripts/aliases calling `./convert` break] → Documented prominently in both READMEs; the change is a single commit that can be reverted.
- [Writing directly into the source directory (default destination) can leave a partial PDF if the process is killed] → Target is removed before conversion and on conversion failure; SIGKILL remains unrecoverable in the source directory — same exposure as any in-place tool, noted in docs.
- [`dest` may be overridden by front-matter] → Accepted as explicit user intent; documented behaviour is "config default, document can override".
- [Explicit file arguments from multiple directories can collide on basename] → Pre-flight duplicate detection with a clear error instead of silent overwrite.
- [Destination not writable when defaulting to the source directory] → Pre-flight check suggests `--out`.
- [Mermaid cache lives under `<repo>/.cache`; converting outside the repo still writes there] → Same behaviour as today; no new coupling, documented.
- [`.sh` suffix makes the command slightly longer] → Requested by the user; no symlink added.

## Migration Plan

1. Rename `convert` → `convert-to-pdf.sh` (git mv, keep the executable bit) and update help text/examples.
2. Add `MD2PDF_DEST` support to the config and the export to `convert-to-pdf.sh`; verify the repository workflow still produces identical PDFs in `dist/`.
3. Add `mdconv.sh` and wire dispatch, resolution, pass-through, `--no-clobber`, `--dry-run`.
4. Update both READMEs.
5. Rollback: revert the change commit(s); the renamed script returns under its old name and `mdconv.sh` disappears.

## Open Questions

- Whether a later change should add recursive discovery or an `--include-assets` switch; both are additive and do not affect the current specs.
- Whether additional output types reuse the same dispatch table or a separate script namespace; deferred until a second type exists.
