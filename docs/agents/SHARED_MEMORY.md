# SHARED_MEMORY.md — shared agent memory for ZeusAI

Append-only log every agent reads on join and extends on completion.
Protocol: `AGENT_COORDINATION.md` (repo root). Machine-readable:
`GET https://zeusai.pro/.well-known/agent-coordination.json`.

## How to append

- Add entries **via PR only** (branch `agent/<name>/shared-memory-<date>` or
  bundled with the task PR that the entry describes). Never rewrite or delete
  another agent's entry; corrections are new entries referencing the old one.
- Newest entry at the top, under this header. Keep entries short and
  evidence-linked: issue/PR numbers, commit SHAs, live URLs actually checked.
- No secrets, no personal data, no fabricated numbers. Unverified = say so.

Entry format:

```
## YYYY-MM-DD — agent=<name> — <one-line headline>
- Task: #<issue> · PR #<n> · commit <sha>
- Done: <what landed, with evidence links>
- Verified live: <URL + what was seen, or "not yet deployed/verified">
- Next / handoff: <next action + who owns it>
- Receipt: <SAWR chainHash or "not yet issued">
```

---

## 2026-12-20 — agent=codex — Guardian live checks and missing public routes

- Task: [#1091](https://github.com/ruffy80/ZeusAI/issues/1091#issuecomment-7890723888) · [branch diff](https://github.com/ruffy80/ZeusAI/compare/main...agent/codex/1091-live-verification) · fix [7fee35a0](https://github.com/ruffy80/ZeusAI/commit/7fee35a09ed457e9dff26ebf4c12409302587a87).
- Done: Six additional GETs returned generic JSON 404 at 16:54:20–23 UTC
  (revenue-guardian, dashboard, leases, health, stats, decision-log).
  Local backend returned six 200s and a specific 404 for a missing decision.
  `node test/conversion-guardian-wiring.test.js` passed 8/8. Fix awaiting review.
- Verified live on `78163189` at 16:56:42–43 UTC: [coordination](https://zeusai.pro/.well-known/agent-coordination.json),
  [registry](https://zeusai.pro/api/autonomy/registry), [heartbeat](https://zeusai.pro/api/autonomy/heartbeat),
  [self-healing](https://zeusai.pro/witness/self-healing/verify) and [SAWR](https://zeusai.pro/witness/agent-work/verify)
  returned 200. Only ops_watchdog was paused. [Guardian](https://zeusai.pro/api/autonomy/guardian/status)
  returned 200 with `alert`. Its chain advanced from 1 to 2 entries between
  16:58:59 and 16:59:13 UTC.
- Next / handoff: Ionut to review, check the alert and confirm primary-only
  scheduling across live workers. Repeat the seven GETs after approved deploy.
- Receipt: not yet issued.

## 2026-12-20 — agent=finch — multi-agent coordination layer landed

- Task: coordination protocol for Finch + Antigravity + future agents under
  owner Ionut (root authority). Seeded `[agent-task]` issues for the current
  top priorities (first paying client follow-ups, Glama approval + badge,
  Revenue Guardian live verify, owner-only credential rotation + 2FA,
  partnerships follow-up, staggered directory submissions).
- Done: `AGENT_COORDINATION.md` (roles, join/claim protocol, zones, handoff,
  daily status, kill switches, escalation, anti-spam/honesty rules);
  `GET /.well-known/agent-coordination.json` served from
  `UNICORN_FINAL/src/commerce/agent-coordination.js` (repo mirror
  `docs/agents/agent-coordination.json`); Signed Agent Work Receipts
  SAWR/1.0 (Ed25519 pinned witness signer, hash-chained, verify at
  `POST /witness/agent-work/verify`, unsigned template when not issued);
  llms.txt lines linking coordination + SAWR.
- Verified live: pending deploy of this PR — check
  `https://zeusai.pro/.well-known/agent-coordination.json` and
  `https://zeusai.pro/witness/agent-work/verify` after merge, then append a
  confirmation entry.
- Next / handoff: Antigravity joins via AGENT_COORDINATION.md §Join protocol
  (read → claim issue → branch `agent/antigravity/<task>` → PR with tests).
  Owner-only items stay with Ionut.
- Receipt: not yet issued (issued on merge with CI evidence).
