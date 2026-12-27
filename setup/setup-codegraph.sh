#!/usr/bin/env bash
# Clones every repo of knowledge-bank/cita-ct-source and builds a codegraph index in each.
#
#   1. Checks git, node and npm.
#   2. Installs codegraph (npm package @colbymchenry/codegraph) when it is missing.
#   3. Clones each repo into knowledge-bank/cita-ct-source/<repo>. An existing clone is not
#      touched, unless --pull is given (fast-forward only).
#   4. Runs `codegraph init -y` in each repo (`codegraph sync` when already indexed).
#   5. Prints a summary table.
#
# No credentials are stored by this script. Git asks for your Bitbucket login the usual way.
# Same behavior as setup-codegraph.ps1 (for Windows).
#
# Usage:
#   ./setup-codegraph.sh                          all repos
#   ./setup-codegraph.sh --only ayo-cita-backend  one or more repos (repeat or comma-separate)
#   ./setup-codegraph.sh --pull                   fast-forward existing clones first
#   ./setup-codegraph.sh --skip-clone             only install codegraph and index existing repos
#   ./setup-codegraph.sh --reindex                rebuild indexes from scratch
#   ./setup-codegraph.sh --root DIR --base-url URL

set -u
set -o pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT="$SCRIPT_DIR/../knowledge-bank/cita-ct-source"
BASE_URL="https://source.app.pconnect.biz/scm/cde"
CODEGRAPH_PACKAGE="@colbymchenry/codegraph"
PULL=0
SKIP_CLONE=0
REINDEX=0
ONLY=()

# "repo|branch". Empty branch means the server's default branch.
# ayo-cita is worked on from 'development'; the others use their default.
REPOS=(
  "ayo-cita|development"
  "ayo-cita-backend|"
  "ayo-control-tower-exim|"
  "ayo-control-tower-go|"
  "ayo-lambda-all|"
  "ayo-principal|"
  "ayo-principal-react|"
  "ayo-trans-service|"
  "ayo-trans-service-v2|"
)

if [ -t 1 ]; then
  C_CYAN=$'\033[36m'; C_GREEN=$'\033[32m'; C_YELLOW=$'\033[33m'; C_RED=$'\033[31m'; C_OFF=$'\033[0m'
else
  C_CYAN=''; C_GREEN=''; C_YELLOW=''; C_RED=''; C_OFF=''
fi
step() { printf '\n%s== %s%s\n' "$C_CYAN" "$1" "$C_OFF"; }
ok()   { printf '   %sOK%s    %s\n' "$C_GREEN" "$C_OFF" "$1"; }
warn() { printf '   %sWARN%s  %s\n' "$C_YELLOW" "$C_OFF" "$1"; }
fail() { printf '   %sFAIL%s  %s\n' "$C_RED" "$C_OFF" "$1"; }

usage() { sed -n '2,20p' "$0" | sed 's/^# \{0,1\}//'; }

# ------------------------------------------------------------------ arguments
while [ $# -gt 0 ]; do
  case "$1" in
    --only)       [ $# -ge 2 ] || { echo "--only needs a value" >&2; exit 2; }
                  IFS=',' read -r -a _o <<< "$2"; ONLY+=("${_o[@]}"); shift 2 ;;
    --root)       [ $# -ge 2 ] || { echo "--root needs a value" >&2; exit 2; }
                  ROOT="$2"; shift 2 ;;
    --base-url)   [ $# -ge 2 ] || { echo "--base-url needs a value" >&2; exit 2; }
                  BASE_URL="$2"; shift 2 ;;
    --pull)       PULL=1; shift ;;
    --skip-clone) SKIP_CLONE=1; shift ;;
    --reindex)    REINDEX=1; shift ;;
    -h|--help)    usage; exit 0 ;;
    *)            echo "Unknown option: $1" >&2; usage >&2; exit 2 ;;
  esac
done

repo_branch() {  # print the branch configured for a repo name
  local entry
  for entry in "${REPOS[@]}"; do
    [ "${entry%%|*}" = "$1" ] && { printf '%s' "${entry#*|}"; return 0; }
  done
  return 1
}

# ------------------------------------------------------------------ 1. prerequisites
step "Checking prerequisites"
missing=()
for tool in git node npm; do
  if command -v "$tool" >/dev/null 2>&1; then ok "$tool found"; else missing+=("$tool"); fi
done
if [ "${#missing[@]}" -gt 0 ]; then
  fail "Missing: ${missing[*]}. Install Git and Node.js 18 or newer (for example: brew install git node), then run again."
  exit 1
fi

# ------------------------------------------------------------------ 2. codegraph
step "Installing codegraph"
if command -v codegraph >/dev/null 2>&1; then
  ok "codegraph already installed ($(codegraph --version 2>&1 | head -1))"
else
  if ! npm install -g "$CODEGRAPH_PACKAGE"; then
    fail "npm install -g $CODEGRAPH_PACKAGE failed. If it is a permissions error, use nvm or: npm config set prefix ~/.npm-global (then add ~/.npm-global/bin to PATH)."
    exit 1
  fi
  hash -r
  if ! command -v codegraph >/dev/null 2>&1; then
    export PATH="$(npm prefix -g)/bin:$PATH"
  fi
  if ! command -v codegraph >/dev/null 2>&1; then
    fail "codegraph installed but not on PATH. Open a new terminal and run this script again."
    exit 1
  fi
  ok "codegraph installed ($(codegraph --version 2>&1 | head -1))"
fi

# ------------------------------------------------------------------ 3. select repos
selected=()
if [ "${#ONLY[@]}" -gt 0 ]; then
  for name in "${ONLY[@]}"; do
    if repo_branch "$name" >/dev/null; then
      selected+=("$name")
    else
      fail "Unknown repo: $name. Known: $(printf '%s ' "${REPOS[@]%%|*}")"
      exit 1
    fi
  done
else
  for entry in "${REPOS[@]}"; do selected+=("${entry%%|*}"); done
fi

mkdir -p "$ROOT"
ROOT="$(cd "$ROOT" && pwd)"
step "Repos folder: $ROOT"

# ------------------------------------------------------------------ 4. clone + index
SUMMARY=()      # "repo|clone|index|note"
failed=0

for name in "${selected[@]}"; do
  step "$name"
  path="$ROOT/$name"
  clone_state="-"; index_state="-"; note=""

  # --- clone or pull
  if [ "$SKIP_CLONE" -eq 0 ]; then
    if [ ! -d "$path/.git" ]; then
      if [ -d "$path" ] && [ -n "$(ls -A "$path" 2>/dev/null)" ]; then
        fail "Folder $path exists, is not empty and is not a git clone. Move or remove it, then run again."
        SUMMARY+=("$name|-|FAILED|folder exists and is not a git clone"); failed=$((failed + 1)); continue
      fi
      branch="$(repo_branch "$name")"
      clone_args=(clone)
      [ -n "$branch" ] && clone_args+=(--branch "$branch")
      clone_args+=("$BASE_URL/$name.git" "$path")
      if out="$(git "${clone_args[@]}" 2>&1)"; then
        clone_state="cloned"; ok "cloned"
      else
        fail "git clone failed: $out"
        SUMMARY+=("$name|failed|FAILED|git clone failed"); failed=$((failed + 1)); continue
      fi
    elif [ "$PULL" -eq 1 ]; then
      if out="$(git -C "$path" pull --ff-only 2>&1)"; then
        clone_state="pulled"; ok "pulled (fast-forward only)"
      else
        fail "git pull --ff-only failed: $out"
        SUMMARY+=("$name|failed|FAILED|git pull failed"); failed=$((failed + 1)); continue
      fi
    else
      clone_state="exists"; ok "already cloned (use --pull to update)"
    fi
  elif [ ! -d "$path" ]; then
    warn "not cloned and --skip-clone given"
    SUMMARY+=("$name|missing|skipped|not cloned"); failed=$((failed + 1)); continue
  fi

  # --- index
  if [ -d "$path/.codegraph" ]; then
    if [ "$REINDEX" -eq 1 ]; then cmd=(index); else cmd=(sync); fi
  else
    cmd=(init -y)
  fi

  if out="$(cd "$path" && codegraph "${cmd[@]}" 2>&1)"; then
    index_state="${cmd[0]}"
    note="$(printf '%s\n' "$out" | grep -E 'Indexed|nodes' | sed -E 's/^[^A-Za-z0-9]+//' | paste -sd '|' - | sed 's/|/ | /g')"
    ok "codegraph ${cmd[*]}  $note"
    if (cd "$path" && codegraph status 2>&1) | grep -Eq 'Files:[[:space:]]+0([^0-9]|$)'; then
      note="no indexable files (empty repo?)"; warn "$note"
    fi
  else
    fail "codegraph ${cmd[*]} failed: $out"
    SUMMARY+=("$name|$clone_state|FAILED|codegraph ${cmd[*]} failed"); failed=$((failed + 1)); continue
  fi

  SUMMARY+=("$name|$clone_state|$index_state|$note")
done

# ------------------------------------------------------------------ 5. summary
step "Summary"
{
  printf 'REPO|CLONE|INDEX|NOTE\n'
  printf '%s\n' "${SUMMARY[@]}"
} | column -t -s '|'

printf '\n%sNext:%s query from a repo folder, for example:\n' "$C_CYAN" "$C_OFF"
printf '  cd "%s/ayo-cita-backend"\n  codegraph query "order_history"\n' "$ROOT"

if [ "$failed" -gt 0 ]; then
  printf '\n%s%d repo(s) need attention (see FAIL lines above).%s\n' "$C_RED" "$failed" "$C_OFF"
  exit 1
fi
printf '\n%sDone.%s\n' "$C_GREEN" "$C_OFF"
