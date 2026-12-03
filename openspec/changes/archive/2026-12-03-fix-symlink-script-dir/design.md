# Design

## Context

- Both `mdconv.sh` and `convert-to-pdf.sh` start with `SCRIPT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"`. `BASH_SOURCE[0]` is the path used to invoke the script; when that path is a symlink, its `dirname` is the symlink's directory, and `cd` normalises the directory without following the link.
- `convert-to-pdf.sh` derives `$SCRIPT_DIR/assets`, `$SCRIPT_DIR/config`, `$SCRIPT_DIR/tools`, `$SCRIPT_DIR/styles` and passes `$SCRIPT_DIR` as `--basedir` to `md-to-pdf`.
- `mdconv.sh` derives `CONVERT="$SCRIPT_DIR/convert-to-pdf.sh"` and nothing else from its own location.
- The scripts target Linux and macOS shells; macOS ships bash 3.2 and BSD userland, so GNU-only helpers such as `realpath` or `readlink -f` cannot be required.
- Reproduction: a symlink in `/tmp/lbin` produced `conversion engine not found: /tmp/lbin/convert-to-pdf.sh`, and a symlinked engine produced `missing tools/relativize-links.js`.

See `proposal.md` - Why.

## Goals / Non-Goals

**Goals:**

- Direct, relative-path, absolute-symlink, relative-symlink, chained-symlink and `PATH` invocations all resolve to the real repository.
- Zero new dependencies; identical behaviour for existing direct invocation.
- A symlink loop cannot hang the script.

**Non-Goals:**

- Installing the scripts automatically (no `make install`, no package manager integration).
- Resolving symlinks for user data paths (`--src`, `--out`, project directories) — only the script's own location changes.
- Windows/Git-Bash support.
- A shared shell library; the snippet stays duplicated in the two scripts.

## Decisions

### D1 — Resolve the script path with a `readlink` loop

```bash
SCRIPT_PATH="${BASH_SOURCE[0]}"
while [[ -L "$SCRIPT_PATH" ]]; do
  target="$(readlink -- "$SCRIPT_PATH")"
  if [[ "$target" = /* ]]; then
    SCRIPT_PATH="$target"
  else
    SCRIPT_PATH="$(dirname -- "$SCRIPT_PATH")/$target"
  fi
done
SCRIPT_DIR="$(cd -- "$(dirname -- "$SCRIPT_PATH")" >/dev/null 2>&1 && pwd -P)"
```

- Rationale: plain `readlink` exists on both Linux and macOS; the loop handles relative targets and chains; `pwd -P` normalises the final directory.
- Alternatives rejected: `realpath`/`readlink -f` (absent or non-portable on macOS), `cd -P "$(dirname "$0")"` alone (does not follow a symlinked *file*).

### D2 — Bound the loop

Add a hop counter (for example `hops=$((hops + 1)); (( hops <= 40 )) || die ...`) so a symlink cycle terminates with an explanatory error rather than spinning forever.

- Rationale: cheap insurance for a user-created cycle; the spec requires a bounded failure.

### D3 — Duplicate the snippet instead of sourcing a helper

- Rationale: sourcing a shared file would itself need a resolved script path, which is the problem being solved. Eleven duplicated lines in two scripts are simpler and keep each script standalone.
- Alternatives rejected: `tools/bootstrap.sh` sourced by both, environment variable pointing at the library.

### D4 — Apply to both scripts

`mdconv.sh` needs it to find the engine; `convert-to-pdf.sh` needs it to find its assets and to behave consistently if a user symlinks the engine too. Fixing only the wrapper would leave a half-broken setup.

### D5 — Documentation and verification

Both READMEs get a short "put it on PATH" example (`ln -s "$PWD/mdconv.sh" ~/.local/bin/mdconv`) and a note that symlinks are supported. Verification covers direct, absolute, relative, chained, cyclic and `PATH` invocations for both scripts, plus a repository regression run comparing page counts.

## Risks / Trade-offs

- [A symlink chain longer than the hop cap fails] → cap is 40, far beyond realistic layouts; error message names the limit.
- [Broken symlink (target missing) still yields a `SCRIPT_DIR` that may not exist] → `[[ -L ]]` is true but the target path is derived from the possibly-missing path; the script then fails at its normal "missing engine/assets" check with a clear message, which is the same failure mode as today.
- [Duplicated snippet can drift between the two scripts] → both blocks carry the same comment; the verification task runs both scripts through every invocation mode.
- [macOS `pwd -P` on a path with symlinked ancestors resolves them, changing `--basedir` for `md-to-pdf`] → that is the desired behaviour (assets live in the real repository); no document relies on the symlinked path.

## Migration Plan

1. Patch `mdconv.sh`, verify all invocation modes (spec scenarios).
2. Patch `convert-to-pdf.sh`, verify `--help`, a real conversion through a symlink, and direct invocation.
3. Update both READMEs.
4. Run the repository regression (`./convert-to-pdf.sh`) and compare page counts with the previous run.
5. Rollback: revert the change commit; the resolution block is self-contained, no data or state is touched.

## Open Questions

- Whether a future change should also provide an installer that writes wrapper scripts into `~/.local/bin` (instead of relying on user-created symlinks); it is additive and does not affect these specs.
