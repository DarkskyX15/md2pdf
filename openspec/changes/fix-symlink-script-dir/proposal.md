# Proposal

## Why

Both entry scripts locate the repository through `BASH_SOURCE[0]`, which is the path the user typed, not the script's real location. Invoking either script through a symlink such as `~/.local/bin/mdconv` therefore makes `SCRIPT_DIR` resolve to the symlink's directory (`~/.local/bin`): `mdconv.sh` reports `conversion engine not found: ~/.local/bin/convert-to-pdf.sh`, and `convert-to-pdf.sh` reports missing `tools/`, `config/`, `assets/` files. Putting the toolchain on `PATH` — the normal way to make a CLI usable outside the checkout — is currently impossible with plain symlinks.

## What Changes

- Both `mdconv.sh` and `convert-to-pdf.sh` SHALL resolve their own real path (following absolute, relative and chained symlinks) before computing `SCRIPT_DIR`, so they work when invoked directly, through a symlink, or from `PATH`.
- The resolution SHALL stay dependency-free and portable: plain `readlink` plus `pwd -P` (no `readlink -f`, which macOS bash does not provide), with a bounded loop so a symlink cycle cannot hang the script.
- Direct invocation behaviour is unchanged: same defaults, same output, same exit codes.
- Document that symlinking the scripts onto `PATH` is a supported setup, with the exact commands, in both READMEs.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `mdconv`: add a requirement that the wrapper locates the conversion engine and repository assets correctly when the wrapper itself is reached through a symlink or `PATH`.
- `pdf-conversion`: add a requirement that the conversion entry script resolves its own real location when invoked through a symlink, so its vendored assets and configuration are found.

## Impact

- `mdconv.sh`, `convert-to-pdf.sh`: one additional path-resolution block at the top of each script; no other logic changes.
- `README.md`, `README.zh-CN.md`: a short note plus example symlink commands.
- No new dependencies, no change to output naming, themes, Mermaid pre-rendering, link rewriting, or `MD2PDF_DEST` handling.
- Users who already invoke the scripts by relative or absolute path see no difference; users who tried symlinking them currently get an error and will start working.
