#!/usr/bin/env bash
# Shared by Actions (via stdin) and the VPS poller. Release entries are
# <sha>-<epoch>/ but the live link normally points *inside* that directory.
set -eu
root=$(cd "${1:?release root}" && pwd -P) || exit 0
link=${2:?deployment link}
keep=${3:?retention}
[[ "$root" != / && "$keep" =~ ^[1-9][0-9]*$ ]] || exit 0

protected() {
  local candidate=$1 alias target item
  for alias in "$link" "$(dirname "$link")/current"; do
    if [[ "$alias" != "$link" && ! -L "$alias" && ! -e "$alias" ]]; then continue; fi
    # Fail closed for a missing, dangling or unreadable deployment.
    [[ -d "$alias" ]] || return 0
    target=$(cd "$alias" && pwd -P) || return 0
    case "$target" in "$candidate"|"$candidate"/*) return 0 ;; esac
  done
  # Preserve real mutable state. A symlink to the shared store is safe.
  for item in .env data db logs backups snapshots; do
    local entry="$candidate/UNICORN_FINAL/$item"
    if [[ -e "$entry" && ! -L "$entry" ]]; then return 0; fi
  done
  return 1
}

cd "$root"
# Only generated names, no traversal or directory symlinks. Count only
# actual release directories, newest first. Protect concurrent staging too.
seen=0
while IFS= read -r name; do
  [[ "$name" =~ ^[0-9a-f]{40}-[0-9]{10}$ ]] || continue
  dir="$root/$name"
  [[ -d "$dir" && ! -L "$dir" ]] || continue
  seen=$((seen + 1))
  if (( seen <= keep )); then continue; fi
  if (( $(date +%s) - ${name##*-} < 3600 )); then continue; fi
  if protected "$dir"; then
    echo "  keep (protected): $name"
    continue
  fi
  echo "  prune: $name"
  rm -rf -- "$dir" || echo "  skipped incomplete cleanup of $name" >&2
done < <(LC_ALL=C ls -1t 2>/dev/null)
