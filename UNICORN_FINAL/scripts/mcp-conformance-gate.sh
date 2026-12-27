#!/usr/bin/env bash
# WP-079 — MCP conformance dual-version gate.
#
# Runs the official MCP conformance kit (@modelcontextprotocol/conformance,
# pinned 0.2.0 — the first kit testing spec 2026-07-28) against the LIVE
# production endpoint for both spec versions the WP-049 migration spans:
#
#   * 2026-07-28  (target spec; stateless lifecycle)
#   * 2025-11-25  (last stateful spec; the endpoint still answers 2025-03-26)
#
# Known failures are baselined per check in test/conformance/*.yml
# (kit --expected-failures semantics): the gate is green while only the
# baselined failures occur, and goes red on ANY new failure (regression)
# or ANY baselined check that starts passing (stale baseline — remove the
# entry in the same PR that fixes it).
#
# Usage: scripts/mcp-conformance-gate.sh [base-url]
#   base-url defaults to https://zeusai.pro/api/mcp
#   (MCP_CONFORMANCE_URL env var also honoured).
set -euo pipefail

KIT="@modelcontextprotocol/conformance@0.2.0"
URL="${1:-${MCP_CONFORMANCE_URL:-https://zeusai.pro/api/mcp}}"
ROOT="$(cd "$(dirname "$0")/.." && pwd)"

for ver in 2026-07-28 2025-11-25; do
  echo "=== MCP conformance — spec ${ver} — ${URL} ==="
  npx -y "${KIT}" server \
    --url "${URL}" \
    --spec-version "${ver}" \
    --expected-failures "${ROOT}/test/conformance/mcp-baseline-${ver}.yml"
done

echo "WP-079 gate: both spec versions match their baselines."
