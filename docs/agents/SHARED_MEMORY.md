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
