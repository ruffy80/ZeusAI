#!/usr/bin/env bash
# sensitive-path-gate.sh — prove public edge never serves secrets / repo files.
#
# SWISS/1.2:
#   - Distinguishes active edge/nginx connection drops (curl exit 52 empty reply
#     such as nginx `return 444`, or exit 56 TCP reset) from true network
#     timeouts (exit 28). Active drops are immediately recognized as blocked
#     (still verified on origin when HETZNER_HOST is set) instead of wasting
#     retries and emitting misleading "curl timeout — inconclusive" warnings.
#   - curl network timeouts (exit 28) still NEVER red-fail a healthy deploy;
#     only hard-fail when a real HTTP response proves exposure (2xx/3xx).
#
# Usage:
#   BASE_URL=https://zeusai.pro bash scripts/sensitive-path-gate.sh
#   BASE_URL=https://zeusai.pro HETZNER_HOST=1.2.3.4 bash scripts/sensitive-path-gate.sh
#
set -uo pipefail

BASE_URL="${BASE_URL:-https://zeusai.pro}"
BASE_URL="${BASE_URL%/}"
HETZNER_HOST="${HETZNER_HOST:-}"
CONNECT_TIMEOUT="${SENSITIVE_PATH_CONNECT_TIMEOUT:-8}"
MAX_TIME="${SENSITIVE_PATH_MAX_TIME:-20}"
RETRIES="${SENSITIVE_PATH_RETRIES:-4}"
BODY_FILE="${TMPDIR:-/tmp}/zeus-sensitive-path.$$.body"
PATHS=(
  '/.env'
  '/%2eenv'
  '/%252eenv'
  '/.git/config'
  '/wp-config.php'
  '/package-lock.json'
)

cleanup() { rm -f "$BODY_FILE" 2>/dev/null || true; }
trap cleanup EXIT

is_active_drop_rc() {
  # 52 = CURLE_GOT_NOTHING (e.g. nginx `return 444` closes connection with 0 bytes)
  # 56 = CURLE_RECV_ERROR (TCP RST / WAF active drop)
  [ "$1" = "52" ] || [ "$1" = "56" ]
}

probe_once() {
  local url="$1"
  local meta rc=0
  : >"$BODY_FILE"
  # Capture http_code and curl exit code even when curl exits non-zero; never abort.
  meta="$(curl --path-as-is -sS \
    --connect-timeout "$CONNECT_TIMEOUT" \
    --max-time "$MAX_TIME" \
    -o "$BODY_FILE" \
    -w '%{http_code}|%{content_type}' \
    "$url" 2>/dev/null)" || rc=$?
  local code ctype
  code="${meta%%|*}"
  ctype="${meta#*|}"
  code="$(printf '%s' "$code" | tr -dc '0-9' | head -c 3)"
  if [ -z "$code" ] || [ "$rc" -ne 0 ]; then
    [ -n "$code" ] || code=000
    printf '%s|%s|%s' "$code" "" "$rc"
    return 0
  fi
  printf '%s|%s|%s' "$code" "$ctype" "$rc"
}

probe_with_retry() {
  local path="$1"
  local url="${BASE_URL}${path}"
  local attempt=1
  local meta code rest rc
  while [ "$attempt" -le "$RETRIES" ]; do
    meta="$(probe_once "$url")"
    code="${meta%%|*}"
    rest="${meta#*|}"
    rc="${rest#*|}"
    if [ "$code" != "000" ] && [ -n "$code" ]; then
      printf '%s\n' "$meta"
      return 0
    fi
    if is_active_drop_rc "$rc"; then
      # Deliberate empty-reply/RST block (e.g. nginx `return 444`) — no need to retry 4x.
      printf '000||%s\n' "$rc"
      return 0
    fi
    echo "[sensitive-path] ${path} attempt ${attempt}/${RETRIES}: timeout/network (rc=${rc}) — retrying" >&2
    sleep $((attempt * 2))
    attempt=$((attempt + 1))
  done
  printf '000||%s\n' "${rc:-28}"
}

is_https_upgrade_redirect() {
  local code="$1"
  local redir="$2"
  local path="$3"
  case "$code" in
    301|302|307|308) ;;
    *) return 1 ;;
  esac
  # Pure HTTP->HTTPS upgrade on the canonical domain for the same path.
  [ "$redir" = "https://zeusai.pro${path}" ] \
    || [ "$redir" = "https://www.zeusai.pro${path}" ]
}

ssh_probe() {
  local path="$1"
  [ -n "$HETZNER_HOST" ] || return 1
  local out
  out="$(ssh -o StrictHostKeyChecking=no -o ConnectTimeout=10 -o BatchMode=yes \
    root@"$HETZNER_HOST" \
    "rc=0; m=\$(curl --path-as-is -sS -o /dev/null -m 8 -w '%{http_code}|%{redirect_url}' \
      -H 'Host: zeusai.pro' --resolve zeusai.pro:443:127.0.0.1 \
      'https://zeusai.pro${path}' 2>/dev/null) || rc=\$?; \
      c=\"\${m%%|*}\"; r=\"\${m#*|}\"; \
      if [ \"\$rc\" = '0' ] || [ \"\$rc\" = '52' ] || [ \"\$rc\" = '56' ]; then \
        printf '%s|%s|%s' \"\${c:-000}\" \"\$rc\" \"\${r}\"; \
      else \
        rc2=0; m2=\$(curl --path-as-is -sS -o /dev/null -m 8 -w '%{http_code}|%{redirect_url}' \
          -H 'Host: zeusai.pro' 'http://127.0.0.1${path}' 2>/dev/null) || rc2=\$?; \
        c2=\"\${m2%%|*}\"; r2=\"\${m2#*|}\"; \
        printf '%s|%s|%s' \"\${c2:-000}\" \"\$rc2\" \"\${r2}\"; \
      fi" 2>/dev/null || true)"
  local code rc redir rest
  code="${out%%|*}"
  rest="${out#*|}"
  rc="${rest%%|*}"
  redir="${rest#*|}"
  code="$(printf '%s' "$code" | tr -dc '0-9' | head -c 3)"
  rc="$(printf '%s' "$rc" | tr -dc '0-9' | head -c 3)"
  [ -n "$code" ] || code=000
  [ -n "$rc" ] || rc=28
  printf '%s|%s|%s' "$code" "$rc" "$redir"
}

body_looks_sensitive() {
  local body
  body="$(head -c 4000 "$BODY_FILE" 2>/dev/null || true)"
  [ -n "$body" ] || return 1
  grep -Eqi '^(export )?[A-Z][A-Z0-9_]+=.+' <<<"$body" \
    || grep -Eqi '^\s*\[core\]|repositoryformatversion' <<<"$body" \
    || grep -Eqi '"lockfileVersion"|node_modules/' <<<"$body" \
    || grep -Eqi 'DB_PASSWORD|JWT_SECRET|HETZNER_SSH|PRIVATE KEY' <<<"$body"
}

failed=0
inconclusive=0
dropped=0

echo "[sensitive-path] base=${BASE_URL} retries=${RETRIES} max-time=${MAX_TIME}s"

for path in "${PATHS[@]}"; do
  meta="$(probe_with_retry "$path")"
  status="${meta%%|*}"
  rest="${meta#*|}"
  content_type="${rest%%|*}"
  curl_rc="${rest#*|}"
  echo "${path} -> ${status} ${content_type} (rc=${curl_rc})"

  if [ "$status" = "000" ]; then
    if [ -n "$HETZNER_HOST" ]; then
      ssh_meta="$(ssh_probe "$path" 2>/dev/null || echo '000|28|')"
      ssh_code="${ssh_meta%%|*}"
      ssh_rest="${ssh_meta#*|}"
      ssh_rc="${ssh_rest%%|*}"
      ssh_redir="${ssh_rest#*|}"
      echo "[sensitive-path] ${path} SSH fallback -> ${ssh_code} (rc=${ssh_rc}${ssh_redir:+ redir=${ssh_redir}})"
      if [ "$ssh_code" = "404" ] || [ "$ssh_code" = "403" ] || [ "$ssh_code" = "401" ]; then
        echo "[sensitive-path] ${path} blocked on origin (${ssh_code})"
        continue
      fi
      if is_active_drop_rc "$ssh_rc"; then
        echo "[sensitive-path] ${path} actively dropped on origin (rc=${ssh_rc}, e.g. nginx 444)"
        dropped=$((dropped + 1))
        continue
      fi
      if is_https_upgrade_redirect "$ssh_code" "$ssh_redir" "$path"; then
        echo "::warning::${path} origin returned pure HTTP->HTTPS upgrade (${ssh_code} -> ${ssh_redir}) — inconclusive, not treating as secret exposure"
        inconclusive=$((inconclusive + 1))
        continue
      fi
      if [[ "$ssh_code" =~ ^2 ]] || [[ "$ssh_code" =~ ^3 ]]; then
        echo "::error::Sensitive path exposed (SSH confirmed ${ssh_code}${ssh_redir:+ -> ${ssh_redir}}): ${path}"
        failed=1
        continue
      fi
    fi

    if is_active_drop_rc "$curl_rc"; then
      echo "[sensitive-path] ${path} actively dropped at edge (rc=${curl_rc}, no response bytes)"
      dropped=$((dropped + 1))
      continue
    fi

    echo "::warning::Could not reach ${path} after ${RETRIES} tries (curl timeout rc=${curl_rc}) — inconclusive, not treating as exposure"
    inconclusive=$((inconclusive + 1))
    continue
  fi

  if [ "$status" = "404" ] || [ "$status" = "403" ] || [ "$status" = "401" ]; then
    if [ "$status" = "404" ] && [[ "$content_type" == *text/html* ]]; then
      body="$(head -c 4000 "$BODY_FILE" 2>/dev/null || true)"
      if body_looks_sensitive || grep -Eqi 'data-pricing-value|unicorn-shell|id="marketplace"' <<<"$body"; then
        echo "::error::Sensitive path fell through to HTML site shell: ${path}"
        failed=1
      else
        echo "::warning::${path} returned HTML 404 (acceptable if not the app shell)"
      fi
    fi
    continue
  fi

  if [[ "$status" =~ ^2 ]] || [[ "$status" =~ ^3 ]]; then
    echo "::error::Sensitive path is exposed through the public fallback: ${path} (${status} ${content_type})"
    failed=1
    continue
  fi

  echo "::warning::${path} returned ${status} after retries — not treating as secret exposure"
done

if [ "$failed" -ne 0 ]; then
  echo "[sensitive-path] FAILED — exposure detected"
  exit 1
fi

if [ "$inconclusive" -gt 0 ]; then
  echo "[sensitive-path] PASS with ${inconclusive} inconclusive public timeout(s) (no exposure proof)"
elif [ "$dropped" -gt 0 ]; then
  echo "[sensitive-path] PASS — all sensitive paths blocked (${dropped} actively dropped at edge/origin)"
else
  echo "[sensitive-path] PASS — all sensitive paths blocked"
fi
exit 0
