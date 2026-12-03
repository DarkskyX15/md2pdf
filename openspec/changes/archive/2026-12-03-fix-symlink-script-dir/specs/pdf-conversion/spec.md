# Spec Delta

## ADDED Requirements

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
