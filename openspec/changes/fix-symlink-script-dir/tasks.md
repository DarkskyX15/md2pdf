# Tasks

## 1. Resolve the wrapper's own location

- [x] 1.1 Add the bounded `readlink` resolution block to `mdconv.sh` and verify direct invocation (`./mdconv.sh pdf --dry-run` in a fixture directory) still prints the same engine path as before.
- [x] 1.2 Verify symlinked invocation: create `/tmp/lbin/mdconv -> <repo>/mdconv.sh`, then confirm `PATH=/tmp/lbin:$PATH mdconv pdf --dry-run` resolves the engine to `<repo>/convert-to-pdf.sh` and exits 0. Repeat with a relative symlink and with a two-link chain.
- [x] 1.3 Verify the cycle guard: build a self-referential symlink pair and confirm `mdconv` exits non-zero with an explanatory message instead of hanging (use `timeout 10`).

## 2. Resolve the engine's own location

- [x] 2.1 Apply the same resolution block to `convert-to-pdf.sh` and verify `bash -n convert-to-pdf.sh` plus `./convert-to-pdf.sh --help` from the repository still work.
- [x] 2.2 Verify the symlinked engine: link `<repo>/convert-to-pdf.sh` into `/tmp/lbin/convert-to-pdf`, run it with `--help`, then convert a fixture document with `--out /tmp/out` and confirm the PDF is produced with the repository's assets (formula and Mermaid rendering intact).

## 3. Documentation

- [x] 3.1 Add a "Put it on PATH" note with the `ln -s` example to `README.md`, and state that symlinks are resolved. Verify the documented commands work in a shell.
- [x] 3.2 Mirror the note in `README.zh-CN.md`. Verify both files describe the same commands by diffing the code blocks added in 3.1/3.2.

## 4. Integration verification

- [x] 4.1 Run the repository regression `./convert-to-pdf.sh` and confirm `dist/` is rebuilt with page counts identical to the previous build.
- [x] 4.2 Run `openspec validate fix-symlink-script-dir --strict` and confirm the change validates cleanly.

## Workflow follow-up

- Archive the change with `/openspec-archive-change` once the tasks above are complete.
