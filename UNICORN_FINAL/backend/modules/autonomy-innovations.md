# Autonomy innovations (PR-B)

Guardrailed autonomy systems in `autonomy-innovations.js`. They observe,
attest and alert the owner. They never auto-spend, contact customers,
merge code, or change payout addresses/prices — that code does not exist
in the module, and a test asserts it stays that way.

## 1. Autonomous Revenue Guardian

Evaluates funnel/KPI/order inputs with baseline + minimum-sample guards
(funnel rules need ≥100 sessions and a ≥100-session baseline; refund-rate
rules need ≥10 paid orders; paid-undelivered / stuck-payment fire on a
single order — money already taken has no minimum sample).

Rules: `traffic_no_checkout`, `conversion_collapse`, `paid_undelivered`,
`stuck_payment`, `refund_spike`.

Each run produces a canonical attestation (sha256 over canonical JSON),
Ed25519-signed via the existing witness signer (`modules/witness/signer`)
when available, appended to a hash-chained log
(`$ZEUS_AUTONOMY_STATE_DIR/guardian-chain.jsonl`, default
`/opt/zeusai/state/autonomy/`). Tampering with any entry breaks
`verifyChain`.

- `GET /api/autonomy/guardian/status` — public, redacted (status, rules
  fired, chain head; no metrics, no order ids).
- `GET /api/autonomy/guardian/detail` — owner token only
  (`ZEUS_OWNER_TOKEN` or `ZEUS_AUTONOMY_TOKEN`, Bearer or `x-owner-token`;
  fail-closed 503 when unconfigured).
- `POST /api/autonomy/guardian/evaluate` — owner token; body is the KPI
  input (or `{input: {...}}`).
- Alerts: existing ZAC channel (`zacAlertChannel.notifyAlert`), only when
  `ZEUS_GUARDIAN_ALERTS=1`, deduped per rule/day/evidence, suppressed
  while owner-paused.
- Loop: `startGuardianLoop({collect})`, primary-instance + kill-switch
  guarded via `autonomy-guard`. Default collector reads
  `ZEUS_GUARDIAN_INPUT_FILE` (JSON) when set; without a KPI source it
  honestly reports `insufficient_data` instead of inventing numbers.
  Wiring a real collector (orders/funnel source) is the remaining
  operator step — the evaluation/attestation/alert path is complete.

## 2. Self-Healing Proof receipts

`buildHealingReceipt({id, service, before, after, probeBefore, probeAfter})`
hashes before/after evidence and signs **only** when `probeAfter.ok` is
true. A failed heal returns an unsigned `heal_failed` record that can
never verify as proof. Verify: `POST /witness/self-healing/verify`
(receipt JSON or `{receipt: {...}}`), `GET` same path for docs.

## 3. Dead-man owner heartbeat

`GET /api/autonomy/heartbeat` — public redacted signed daily attestation
(day, guardian status, kill-switch summary, backup-marker age when
`ZEUS_BACKUP_MARKER_FILE` is set, chain head, kid). Full signed payload:
`GET /api/autonomy/heartbeat/detail` (owner token).

**External checker required:** this endpoint is served by the host it
reports on, so it cannot announce its own death. An external host (cron
on another machine / uptime monitor) must poll it and alert the owner if
it is unreachable or `attestedAt` is older than ~26h. That checker is
intentionally not in this repo — it must live outside the blast radius.

## 4. Registry / kill switches / owner pause

`GET /api/autonomy/registry` — subsystems armed/paused from env flags
(`ZEUS_GUARDIAN_DISABLED`, `ZEUS_HEALING_PROOF_DISABLED`,
`ZEUS_HEARTBEAT_DISABLED`, `BILLING_CRONS_DISABLED`,
`WATCHDOG_DISABLED`, `ZEUS_CRONS_DISABLED`).

Owner pause: `ZEUS_AUTONOMY_PAUSED=1` or the flag file
(`ZEUS_AUTONOMY_PAUSE_FILE`, default `$ZEUS_AUTONOMY_STATE_DIR/PAUSED`).
`POST /api/autonomy/pause` / `POST /api/autonomy/resume` (owner token)
toggle the flag file. The guardian loop honours it on every tick and
alerts are suppressed while paused.

## Tests

`node test/autonomy-innovations.test.js` — synthetic anomaly, recovery,
chain tamper, min-sample silence, no-sign-on-failed-heal, dedupe,
env-gated alerts, owner pause, heartbeat, fail-closed owner auth.
