# pdf-conversion Specification

## Purpose

Convert a folder of Markdown documents into PDFs with the repository's configured math, theme, link and Mermaid behaviour, writing each result directly into a caller-chosen output directory.

## Requirements

### Requirement: Conversion entry script is `convert-to-pdf.sh`

The repository SHALL expose its conversion entry point as an executable script named `convert-to-pdf.sh` at the repository root. It SHALL accept `-t/--theme <light|dark|both>`, `-o/--out <dir>`, `-s/--src <dir>`, `--no-sandbox`, `--no-relative-links`, `-h/--help`, and optional explicit `.md` paths.

#### Scenario: Default invocation converts the repository sources

- **WHEN** `./convert-to-pdf.sh` runs without arguments in a checkout whose `src/` directory contains Markdown files
- **THEN** every `src/*.md` is converted and the PDFs appear in `dist/`

#### Scenario: Help output

- **WHEN** `./convert-to-pdf.sh --help` runs
- **THEN** it prints usage listing the options above and exits with status 0

### Requirement: PDFs are written directly to the target directory

For every converted document the PDF SHALL be written directly to `<out>/<name>.pdf` (with `--theme both`: `<out>/<name>.light.pdf` and `<out>/<name>.dark.pdf`). Conversion SHALL NOT require write access to the source directory and SHALL NOT leave an intermediate PDF beside the source Markdown.

#### Scenario: Read-only source directory

- **WHEN** the source directory is read-only and `--out` points at a writable directory
- **THEN** conversion succeeds and the source directory contains no new or modified files

#### Scenario: Both themes

- **WHEN** conversion runs with `--theme both`
- **THEN** two files are produced per document, one with the `.light.pdf` suffix and one with `.dark.pdf`

#### Scenario: Explicit output directory

- **WHEN** conversion runs with `-o build`
- **THEN** every generated PDF is located under `build/` and no PDF is left next to the Markdown source

### Requirement: Failed conversions leave no partial output

If converting a document fails, no partial or stale PDF SHALL remain at its target path, the failure SHALL be reported, and the process SHALL exit with a non-zero status after finishing the remaining documents.

#### Scenario: One document fails

- **WHEN** one of several documents cannot be converted
- **THEN** the other documents are still produced, the failed document has no PDF at its target path, the summary names the failure, and the exit status is non-zero

### Requirement: Existing conversion behaviour is preserved

The rename and the direct-write change SHALL NOT alter the document content pipeline: KaTeX math, light/dark themes, Mermaid pre-rendering, relative-link rewriting, output naming, and the exit-code conventions of the previous `convert` script remain in effect.

#### Scenario: Theme and link behaviour unchanged

- **WHEN** a document containing math, Mermaid, and links to sibling Markdown files is converted with `--theme dark`
- **THEN** formulas are rendered, Mermaid diagrams appear as vector graphics, internal links point at the sibling PDFs with relative paths, and the output is placed in the output directory with the pre-existing naming rules

### Requirement: Conversion engine resolves its real location

`convert-to-pdf.sh` SHALL resolve its own real filesystem location before computing the repository root it uses for `assets/`, `config/`, `tools/`, `styles/` and `--basedir`, so that invoking it through a symlink finds those resources on disk.

#### Scenario: Symlinked engine finds its assets

- **WHEN** `~/bin/convert-to-pdf` is a symlink to `<repo>/convert-to-pdf.sh` and the user runs it with `--help` or performs a conversion
- **THEN** the script reads its configuration and vendored assets from `<repo>` and completes successfully

#### Scenario: Symlinked engine converts a document

- **WHEN** the symlinked engine converts a Markdown file with `--out` pointing at a writable directory
- **THEN** a PDF is produced at the requested path, using the repository's KaTeX/Mermaid/link settings

#### Scenario: Direct invocation unchanged

- **WHEN** the engine is invoked directly as `./convert-to-pdf.sh`
- **THEN** defaults, output naming, page counts and exit codes are identical to the behaviour before symlink support was added
