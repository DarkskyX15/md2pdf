# Spec Delta

## ADDED Requirements

### Requirement: Wrapper works when invoked through a symlink or PATH

`mdconv.sh` SHALL resolve its own real filesystem location before locating the conversion engine, so that invoking it through a symlink — including a symlink on `PATH`, a relative symlink, or a chain of symlinks — finds `convert-to-pdf.sh` and the repository it lives in instead of the symlink's directory.

#### Scenario: Absolute symlink on PATH

- **WHEN** `~/bin/mdconv` is a symlink to `<repo>/mdconv.sh` and the user runs `mdconv pdf` from another directory
- **THEN** the wrapper locates `<repo>/convert-to-pdf.sh`, performs the conversion, and exits with status 0

#### Scenario: Relative and chained symlinks

- **WHEN** the script is reached through a relative symlink or through two symlinks in sequence
- **THEN** the wrapper resolves to the real `<repo>/mdconv.sh` location and finds the engine

#### Scenario: Direct invocation unchanged

- **WHEN** the wrapper is invoked directly as `./mdconv.sh pdf`
- **THEN** behaviour, output and exit status are identical to the behaviour before symlink support was added

#### Scenario: Symlink cycle does not hang

- **WHEN** the script path is a symlink cycle
- **THEN** the wrapper stops resolving after a bounded number of hops and fails with an explanatory error instead of looping forever
