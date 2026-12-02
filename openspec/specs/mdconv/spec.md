# mdconv Specification

## Purpose

Provide a folder-oriented entry point that converts Markdown in place (or into a chosen directory) by delegating to the repository's conversion script, without copying, moving, or staging the source files.

## Requirements

### Requirement: Mandatory output type argument

`mdconv.sh` SHALL require an output type as its first argument. The only supported type SHALL be `pdf`. A missing or unsupported type SHALL produce an explanatory message, SHALL NOT convert anything, and SHALL exit with a non-zero status.

#### Scenario: Missing type

- **WHEN** `mdconv.sh` is invoked with no arguments
- **THEN** it prints usage, converts nothing, and exits with a non-zero status

#### Scenario: Unsupported type

- **WHEN** `mdconv.sh html` is invoked
- **THEN** it reports that `html` is unsupported, lists the supported types, converts nothing, and exits with a non-zero status

### Requirement: Source resolution

Without positional arguments, `mdconv.sh` SHALL convert the Markdown files in the current working directory. With positional arguments it SHALL accept directories (taking their first-level `*.md` files) and explicit `.md` files. If no Markdown file is found it SHALL report that and exit successfully without producing output.

#### Scenario: Current directory

- **WHEN** `cd ~/notes && mdconv.sh pdf` runs and `~/notes` contains three Markdown files
- **THEN** all three are converted

#### Scenario: Directory argument

- **WHEN** `mdconv.sh pdf ~/notes` runs
- **THEN** the Markdown files directly inside `~/notes` are converted

#### Scenario: No Markdown found

- **WHEN** the resolved source contains no `.md` file
- **THEN** `mdconv.sh` prints an informational message, creates no output, and exits with status 0

### Requirement: Destination resolution

If `--out <dir>` is given, results SHALL be written there (created when missing). Otherwise the destination SHALL be the single source directory when all sources come from one directory, and the current working directory when multiple sources or explicit file arguments are used.

#### Scenario: Default destination is the source directory

- **WHEN** `mdconv.sh pdf ~/notes` runs without `--out`
- **THEN** the PDFs are written back into `~/notes`

#### Scenario: Explicit destination

- **WHEN** `mdconv.sh pdf --out ~/exports ~/notes` runs
- **THEN** the PDFs are written into `~/exports` and `~/notes` receives no PDFs

#### Scenario: Explicit files default to the current directory

- **WHEN** `cd ~ && mdconv.sh pdf ~/notes/a.md ~/notes/b.md` runs without `--out`
- **THEN** the PDFs are written into `~/`

### Requirement: Sources are never copied, moved, or staged

`mdconv.sh` SHALL pass the source location to the conversion script directly. It SHALL NOT copy, move, rename, or otherwise modify the source Markdown files, and SHALL NOT create staging directories such as `.cache/src` or `.cache/dist`.

#### Scenario: Source directory after conversion

- **WHEN** `mdconv.sh pdf` finishes successfully in a directory of Markdown files
- **THEN** the directory contains the original Markdown files unchanged plus the generated PDFs, and no `.cache/src` or `.cache/dist` directory has been created or populated

#### Scenario: Read-only source with separate output

- **WHEN** the source directory is read-only and `--out` points elsewhere
- **THEN** conversion succeeds and nothing is written inside the source directory

### Requirement: Option pass-through and result handling

`mdconv.sh` SHALL forward `-t/--theme`, `--no-sandbox`, and `--no-relative-links` to the conversion script, SHALL support `--no-clobber` to skip documents whose PDF already exists, and SHALL support `--dry-run` to print the planned work without converting or writing files. Its exit status SHALL reflect the conversion result.

#### Scenario: Theme pass-through

- **WHEN** `mdconv.sh pdf --theme both` runs
- **THEN** each document yields a `.light.pdf` and a `.dark.pdf`

#### Scenario: No-clobber

- **WHEN** a target PDF already exists and `--no-clobber` is given
- **THEN** that document is skipped, the existing file is left untouched, and the run reports the skip

#### Scenario: Dry run

- **WHEN** `mdconv.sh pdf --dry-run` runs
- **THEN** it prints the resolved source, destination, and documents that would be converted, and writes no files

#### Scenario: Conversion failure

- **WHEN** the delegated conversion fails for at least one document
- **THEN** `mdconv.sh` exits with a non-zero status and reports which documents failed
