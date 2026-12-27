# MCP conformance — measured baseline (WP-079)

**Date:** 2026-12-27 · **Endpoint:** `https://zeusai.pro/api/mcp` (production)
**Kit:** `@modelcontextprotocol/conformance@0.2.0` (official MCP conformance
kit, published 2026-12-17; first kit testing spec 2026-07-28)
**Runs:** three full runs per spec version on 2026-12-27. Runs 1 and 3
produced **identical per-check failure sets** (the deterministic set
baselined in `test/conformance/`). Run 2 showed transient scenario-level
failures in five scenarios (listed at the end); those are baselined as
whole-scenario entries marked `TRANSIENT` and should be removed once they
stay green.

## Protocol facts (live-verified in the same pass)

- `initialize` answers `protocolVersion: 2025-03-26` — the endpoint predates
  both gated spec versions; that gap is the WP-049 migration.
- `tools/list` returns exactly **28 tools**.
- `resources/list` returns exactly **14 resources** (13 `zeus://` + the
  MCP App resource).
- `zeus_free_ai_visibility_check` carries the **nested**
  `_meta.ui.resourceUri = "ui://zeusai/ai-visibility-check"` (WP-040 form,
  not the deprecated flat key), and no other tool carries a `_meta.ui`
  linkage. The in-process contract is also pinned by
  `test/mcp-app-visibility.test.js`.

## Results per spec version

### Spec 2026-07-28 — 40 passed / 65 failed (of 105 checks, 37 scenarios)

Failure clusters (scenario: failed checks):

| Cluster | Failed |
|---|---|
| `server-stateless` (SEP-2575 stateless lifecycle, discover, per-request `_meta`) | 26 |
| `input-required-result-*` (SEP-2322 input-required results) | 11 |
| `caching` (SEP-2549 cache hints / TTL) | 8 |
| `prompts-get-*` + `prompts-list` | 5 |
| `resources-list` / `resources-read-text` / `resources-read-binary` / `resources-templates-read` | 4 |
| `tools-call-*` (audio, embedded-resource, error, image, mixed-content, simple-text, with-progress) | 7 |
| `tools-list` (1 of 4 checks) | 1 |
| `completion-complete` | 1 |
| `dns-rebinding-protection` | 2 |

### Spec 2025-11-25 — 33 passed / 26 failed (of 59 checks, 31 scenarios)

Failure clusters: `tools-call-*` 10 (incl. sampling, elicitation, logging),
`prompts-get-*` 4, `resources-read-binary` / `resources-read-text` /
`resources-templates-read` / `resources-subscribe` / `resources-unsubscribe`
5, `elicitation-sep1034-defaults` 1, `elicitation-sep1330-enums` 1,
`logging-set-level` 1, `ping` 1, `completion-complete` 1,
`dns-rebinding-protection` 2. `tools/list` passes fully at this version (28 tools,
valid structure and names).

## What this means

- The endpoint is a conformant-enough **2025-03-26 stateful** server for the
  surfaces most clients use (tools/list and tools/call basics pass at
  2025-11-25 except rich-content variants), but it does **not** implement
  the 2025-11-25 revisions of prompts/resources wire behaviour, nor any of
  the 2026-07-28 stateless model. This is exactly the WP-049 migration
  backlog, now measured per check instead of estimated.
- No public version claim changes with this report: listings keep saying
  what they can prove today (28 tools, 14 resources).

## The gate

- `scripts/mcp-conformance-gate.sh` runs the kit for both versions with
  `--expected-failures test/conformance/mcp-baseline-<version>.yml`.
- `.github/workflows/mcp-conformance.yml` runs it weekly, on demand, and on
  PRs touching the MCP surface. Green = no new failures and no stale
  baseline entries. Verified locally on 2026-12-27: both baselined runs
  exit 0 ("Baseline check passed: all failures are expected").
- Fix workflow: when a WP-049 fix lands, delete the corresponding baseline
  entries in the same PR; the gate goes red if you forget (stale entry) or
  if the fix regresses something else.

## Transient observations (run 2 of 3, 2026-12-27)

These scenarios passed deterministically in runs 1 and 3 but failed at
scenario level once (no per-check detail — consistent with a transient
connection/lag event on the production endpoint under kit load):

- 2026-07-28: `sep-2164-resource-not-found`,
  `input-required-result-missing-input-response`,
  `input-required-result-ignore-extra-params`, and one check of
  `server-stateless` (`sep-2575-server-identifies-in-result-meta`).
- 2025-11-25: `server-sse-multiple-streams` (produced zero checks).

## CI wiring status (2026-12-27)

In this PR: the gate script (`scripts/mcp-conformance-gate.sh`), both
baselines (`test/conformance/`) and an npm entry point (`test:conformance`)
are in the repo, and the gate was verified green against production from a
local run (both versions exit 0 with the baselines).

Parked, with reason: the scheduled GitHub Actions workflow that runs the
gate weekly cannot be committed by the Muse GitHub App — writing any file
under `.github/workflows/` returns `403 Resource not accessible by
integration` (the App lacks the workflows permission). The complete
workflow YAML is preserved verbatim in
`test/conformance/mcp-conformance.workflow.yml.txt`; activation is either
(a) Ionut granting the workflows permission to the Muse GitHub App, or
(b) anyone with workflow write access committing that file to
`.github/workflows/mcp-conformance.yml`. Until then the gate runs from
Finch work sessions via `npm run test:conformance`. This does not change
any result above: the dated failure list (this report + the baselines) is
the WP-079 acceptance evidence, and the WP-049 repair backlog is filed as
a GitHub issue referencing this report.
