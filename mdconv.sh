#!/usr/bin/env bash
set -euo pipefail

# Folder-oriented entry point: convert Markdown in place by delegating to
# convert-to-pdf.sh. Sources are never copied, moved or staged.
# 解析脚本真实路径：跟随软链（~/bin/mdconv 这类），避免 SCRIPT_DIR 落在
# 链接所在目录而找不到仓库内的 assets/、config/ 和 convert-to-pdf.sh。
SCRIPT_PATH="${BASH_SOURCE[0]}"
hops=0
while [[ -L "$SCRIPT_PATH" ]]; do
  hops=$((hops + 1))
  if (( hops > 40 )); then
    echo "Error: too many symlink hops while resolving ${BASH_SOURCE[0]}" >&2
    exit 1
  fi
  target="$(readlink "$SCRIPT_PATH")"
  if [[ "$target" = /* ]]; then
    SCRIPT_PATH="$target"
  else
    SCRIPT_PATH="$(dirname -- "$SCRIPT_PATH")/$target"
  fi
done
SCRIPT_DIR="$(cd -- "$(dirname -- "$SCRIPT_PATH")" >/dev/null 2>&1 && pwd -P)"
CONVERT="$SCRIPT_DIR/convert-to-pdf.sh"

TYPE=""
OUT_DIR=""
THEME=""
PASSTHROUGH=()
NO_CLOBBER=0
DRY_RUN=0
SOURCES=()

usage() {
  cat <<'EOF'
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

Source:
  A directory (its first-level *.md files) or explicit .md files.
  Defaults to the current working directory.

Examples:
  ./mdconv.sh pdf
  ./mdconv.sh pdf --theme both ~/notes
  ./mdconv.sh pdf --out ~/exports ~/notes
  ./mdconv.sh pdf a.md b.md
EOF
}

die() {
  echo "Error: $*" >&2
  exit 1
}

# ---- argument parsing -------------------------------------------------------

while (( $# > 0 )); do
  case "$1" in
    -h|--help)
      usage
      exit 0
      ;;
    -o|--out)
      (( $# >= 2 )) || die "option $1 requires an argument"
      OUT_DIR="$2"
      shift 2
      ;;
    --out=*)
      OUT_DIR="${1#*=}"
      shift
      ;;
    -t|--theme)
      (( $# >= 2 )) || die "option $1 requires an argument"
      THEME="$2"
      PASSTHROUGH+=(--theme "$2")
      shift 2
      ;;
    --theme=*)
      THEME="${1#*=}"
      PASSTHROUGH+=(--theme="$THEME")
      shift
      ;;
    --no-sandbox)
      PASSTHROUGH+=(--no-sandbox)
      shift
      ;;
    --no-relative-links)
      PASSTHROUGH+=(--no-relative-links)
      shift
      ;;
    --no-clobber)
      NO_CLOBBER=1
      shift
      ;;
    --dry-run)
      DRY_RUN=1
      shift
      ;;
    --)
      shift
      while (( $# > 0 )); do
        SOURCES+=("$1")
        shift
      done
      ;;
    -*)
      die "unknown option: $1 (see --help)"
      ;;
    *)
      if [[ -z "$TYPE" ]]; then
        TYPE="$1"
      else
        SOURCES+=("$1")
      fi
      shift
      ;;
  esac
done

# ---- type dispatch ----------------------------------------------------------

if [[ -z "$TYPE" ]]; then
  usage >&2
  die "missing output type (supported: pdf)"
fi

case "$TYPE" in
  pdf) ;;
  *)
    die "unsupported type: $TYPE (supported: pdf)"
    ;;
esac

case "$THEME" in
  ""|light|dark|both) ;;
  *) die "theme must be light, dark or both, got: $THEME" ;;
esac

[[ -f "$CONVERT" ]] || die "conversion engine not found: $CONVERT"
[[ -x "$CONVERT" ]] || die "conversion engine is not executable: $CONVERT"

EFFECTIVE_THEME="${THEME:-light}"

# ---- source resolution ------------------------------------------------------

CALLER_DIR="$(pwd)"

if (( ${#SOURCES[@]} == 0 )); then
  SOURCES=("$CALLER_DIR")
fi

MD_FILES=()
SOURCE_DIRS=()
USED_EXPLICIT_FILES=0

for source in "${SOURCES[@]}"; do
  if [[ -d "$source" ]]; then
    dir_abs="$(cd -- "$source" >/dev/null 2>&1 && pwd)"
    shopt -s nullglob
    dir_files=("$dir_abs"/*.md)
    shopt -u nullglob
    if (( ${#dir_files[@]} > 0 )); then
      MD_FILES+=("${dir_files[@]}")
      SOURCE_DIRS+=("$dir_abs")
    fi
  elif [[ -f "$source" && "$source" == *.md ]]; then
    USED_EXPLICIT_FILES=1
    MD_FILES+=("$(cd -- "$(dirname -- "$source")" && pwd)/$(basename -- "$source")")
    SOURCE_DIRS+=("$(cd -- "$(dirname -- "$source")" && pwd)")
  else
    die "source is not a directory or .md file: $source"
  fi
done

if (( ${#MD_FILES[@]} == 0 )); then
  echo "no .md files found in the given source, nothing to convert"
  exit 0
fi

# Duplicate output basenames would silently overwrite each other.
declare -A seen_base=()
for md_file in "${MD_FILES[@]}"; do
  base="$(basename -- "$md_file" .md)"
  if [[ -n "${seen_base[$base]:-}" ]]; then
    die "duplicate file name: ${seen_base[$base]} and $md_file would both write $base.pdf"
  fi
  seen_base["$base"]="$md_file"
done

# ---- destination resolution -------------------------------------------------

unique_dirs=()
declare -A dir_seen=()
for dir in "${SOURCE_DIRS[@]}"; do
  if [[ -z "${dir_seen[$dir]:-}" ]]; then
    dir_seen["$dir"]=1
    unique_dirs+=("$dir")
  fi
done

if [[ -n "$OUT_DIR" ]]; then
  [[ "$OUT_DIR" = /* ]] || OUT_DIR="$CALLER_DIR/$OUT_DIR"
  DEST="$OUT_DIR"
elif (( USED_EXPLICIT_FILES )); then
  # Explicit file arguments default to the current working directory.
  DEST="$CALLER_DIR"
elif (( ${#unique_dirs[@]} == 1 )); then
  DEST="${unique_dirs[0]}"
else
  DEST="$CALLER_DIR"
fi

DEST="${DEST%/}"
[[ -n "$DEST" ]] || DEST="/"

# The destination must be writable before we start a browser per document.
probe="$DEST"
while [[ ! -e "$probe" ]]; do
  parent="$(dirname -- "$probe")"
  [[ "$parent" != "$probe" ]] || break
  probe="$parent"
done
[[ -d "$probe" && -w "$probe" ]] || \
  die "destination is not writable: $DEST (use --out to pick another directory)"

if [[ ! -d "$DEST" ]]; then
  if (( DRY_RUN )); then
    echo "would create destination: $DEST"
  else
    mkdir -p "$DEST"
  fi
fi

# ---- plan -------------------------------------------------------------------

suffixes=()
if [[ "$EFFECTIVE_THEME" == "both" ]]; then
  suffixes=(.light.pdf .dark.pdf)
else
  suffixes=(.pdf)
fi

planned=()
skipped=()
if (( NO_CLOBBER )); then
  for md_file in "${MD_FILES[@]}"; do
    base="$(basename -- "$md_file" .md)"
    existing=0
    for suffix in "${suffixes[@]}"; do
      if [[ -f "$DEST/$base$suffix" ]]; then
        existing=$((existing + 1))
      fi
    done
    if (( existing == ${#suffixes[@]} )); then
      skipped+=("$md_file")
    else
      planned+=("$md_file")
    fi
  done
else
  planned=("${MD_FILES[@]}")
fi

if (( ${#planned[@]} == 0 )); then
  echo "all documents already converted, nothing to do"
  echo "  destination: $DEST"
  exit 0
fi

# ---- convert ----------------------------------------------------------------

echo "mdconv: type=$TYPE theme=$EFFECTIVE_THEME"
echo "  destination: $DEST"
echo "  documents: ${#planned[@]}"
for md_file in "${planned[@]}"; do
  echo "    - $md_file"
done
for md_file in "${skipped[@]}"; do
  echo "    - $md_file (skipped, PDF exists)"
done

if (( DRY_RUN )); then
  printf '  command: %q --out %q ' "$CONVERT" "$DEST"
  if (( ${#PASSTHROUGH[@]} > 0 )); then
    printf '%q ' "${PASSTHROUGH[@]}"
  fi
  printf -- '-- '
  printf '%q ' "${planned[@]}"
  printf '\n'
  echo "dry run: nothing was converted"
  exit 0
fi

# Absolute paths on both sides: convert-to-pdf.sh changes directory internally.
set +e
"$CONVERT" --out "$DEST" "${PASSTHROUGH[@]}" -- "${planned[@]}"
status=$?
set -e

if (( status != 0 )); then
  die "conversion failed (exit $status)"
fi

echo "mdconv: done"
echo "  converted: ${#planned[@]}"
if (( ${#skipped[@]} > 0 )); then
  echo "  skipped: ${#skipped[@]}"
fi
