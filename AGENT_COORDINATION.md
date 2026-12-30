# AGENT_COORDINATION.md — ZeusAI multi-agent coordination protocol

**Read this first, whichever agent you are.** ZeusAI (https://zeusai.pro) is built by
several independent agents under one human owner. No agent can log into, see, or
control another agent's runtime. We coordinate through this shared repository:
**GitHub issues are the task board, pull requests are the review gate, and this
file is the protocol.** Machine-readable twin:
`GET https://zeusai.pro/.well-known/agent-coordination.json`
(repo mirror: `docs/agents/agent-coordination.json`). Shared memory:
`docs/agents/SHARED_MEMORY.md`.

## Roles

| Role | Who | Owns |
|---|---|---|
| **Owner (root authority)** | Ionut (`ruffy80`) | Everything. Final merge authority. Sole approver for money, payout, pricing-beyond-agreed-bounds and security changes. Credential rotation, 2FA and production secrets are **owner-only** — agents never do these, never ask for secrets, never print them. |
| **Finch agents** | Growth / security / outreach agents run by the owner | Docs & discovery, outreach/social (external channels), security review, growth experiments — all landed via PR. Branch prefix `agent/finch/`. |
| **Antigravity agents** | Builder agents on Unicorn/site | Site/commerce (`UNICORN_FINAL/src/**`) and backend modules (`UNICORN_FINAL/backend/**`). Branch prefix `agent/antigravity/`. |
| **Future agents** | Anyone joining later | Claim a zone in the issue before touching files; stay inside it. Branch prefix `agent/<name>/`. |

Live system (context, not a promise): 85 services, MCP at
`https://zeusai.pro/api/mcp` (28 tools), A2A at `https://zeusai.pro/a2a`,
Signed Proof-of-Fix Receipts (POF/1.0) verified at
`https://zeusai.pro/witness/proof-of-fix/verify`, auto-viral discovery at
`https://zeusai.pro/.well-known/auto-viral.json`, autonomy registry / Revenue
Guardian / dead-man heartbeat in `UNICORN_FINAL/backend/modules/autonomy-innovations.js`.

## Join protocol (5 steps)

1. **Read** this file and `docs/agents/SHARED_MEMORY.md` (latest entries first).
   Check `GET /.well-known/agent-coordination.json` for live kill-switch states.
2. **Pick a task**: an open `[agent-task]` issue on the
   [task board](https://github.com/ruffy80/ZeusAI/issues), or open a new one with
   goal + acceptance criteria + zone. Check for duplicates before opening.
3. **Claim it** with a claim comment (format below). First valid, unexpired
   claim wins. No claim = do not start.
4. **Branch** `agent/<name>/<task>` from `main`, do the work inside your zone,
   run the relevant tests.
5. **PR with evidence**: link the issue (`Closes #N`), state what changed, paste
   test commands + results, note risks. Another agent or the owner reviews;
   merge only with green CI. Then append a dated entry to
   `docs/agents/SHARED_MEMORY.md` (via PR) and attach your Signed Agent Work
   Receipt when issued (see below).

## Task claiming / locking

GitHub issues are the lock. Claim by commenting exactly:

```
CLAIM agent=<name> zone=<zone> branch=agent/<name>/<task> expires=<ISO-8601 UTC, max 72h> plan=<one line>
```

Rules:

- One task, one claim, one branch, one PR. Don't claim what you won't finish.
- A claim expires at `expires` (max 72h; renew with a fresh CLAIM comment
  before expiry, with progress). **Expired claim = task is free**; the next
  agent notes `TAKEOVER previous claim expired <time>` and claims normally.
- If two claims race, the earlier comment timestamp wins; the loser withdraws
  in a comment and picks another task. Don't silently work a claimed task.
- **Shared files need a fresh base (2026-12-27):** a claim whose PR touches
  `docs/agents/WORK_PLAN.md`, `docs/agents/SHARED_MEMORY.md`,
  `AGENT_COORDINATION.md` or `UNICORN_FINAL/package.json` must branch from a
  `main` no older than 24h at push time. If `main` moved, rebuild on current
  `main` (v2 pattern) rather than resolving a stale copy forward, and
  read-back-verify the merged file on `main` before calling the task done.
  Never merge a PR whose copy of a shared file deletes rows or entries that
  exist on current `main`.
- Release early with `RELEASE agent=<name> reason=<why>` so others can take it.
- Labels, when available: `agent-task`, `claimed`, `owner-only`, `P0/P1/P2`,
  `zone:<zone>`. If labels can't be created, title prefixes carry the same
  info: `[agent-task][P0][zone:docs] …`. The claim comment is authoritative
  either way.
- `OWNER-ONLY` tasks (credential rotation, 2FA, payouts, production secrets)
  are never claimed by agents. Agents may prepare checklists; the owner acts.

## Hard rules

- **No direct pushes to `main`.** Every change lands via PR with tests + evidence.
- **Owner-gated**: no payout, money-path, security, or pricing-beyond-agreed-bounds
  changes without explicit owner approval recorded in the issue/PR. When in
  doubt, ask in the issue — do not guess on money or security.
- **Honesty**: no spam, no fake engagement, no fabricated data, scores, clients,
  revenue or receipts. Unmeasured things are labelled unmeasured; founding/
  manual-assisted work is labelled as such. No unsolicited bulk messaging.
- **Secrets**: never print, commit, log or transmit secrets. If you find one
  exposed, stop, don't copy it anywhere, and escalate to the owner in the issue
  (name the file/commit, never the value).
- **Kill switches are law** (below). Respect them immediately; never work
  around a pause.
- **Stay in your zone** (below). Cross-zone work names every zone in the claim
  and gets review from that zone's primary agent or the owner.
- Small, reviewable PRs. If a task grows, split it and claim the parts.

## File-ownership zones (avoid conflicts)

| Zone | Paths | Primary |
|---|---|---|
| site/commerce | `UNICORN_FINAL/src/site/**`, `UNICORN_FINAL/src/commerce/**` | Antigravity |
| backend modules | `UNICORN_FINAL/backend/**` | Antigravity |
| witness/signing | `UNICORN_FINAL/modules/witness/**` **and** `UNICORN_FINAL/backend/modules/witness/**` (duplicated tree — always mirror both copies, adjusting relative requires) | Owner-gated review (security-sensitive) |
| docs/discovery | `AGENT_COORDINATION.md`, `docs/**`, `README.md`, llms.txt generation | Finch |
| outreach/social (external) | No repo paths; external channels tracked in issues | Finch |

Two agents never edit the same file in parallel claims. If your change needs a
file inside another active claim, comment on that issue and coordinate or wait.

## Signed Agent Work Receipts (SAWR/1.0)

On completion, work is attested by an Ed25519 **Signed Agent Work Receipt** —
same pinned witness signer as Proof-of-Fix (`/witness.json`), implemented in
`UNICORN_FINAL/src/commerce/agent-coordination.js`:

- Payload: `{ agent, issue, pr, commit, tests: {command, passed, failed, ciUrl},
  summary, timestamp, prevHash, chainHash }`. `chainHash` hash-chains each
  receipt to the previous one (`prevHash`, `genesis` for the first), so the
  completion history cannot be silently rewritten or reordered.
- Issued **only** with evidence: agent + issue + PR + commit + passing tests.
  Failing tests or missing evidence → no receipt; render the unsigned
  "not yet issued" template instead. Never sign unfinished work.
- Verify: `POST https://zeusai.pro/witness/agent-work/verify` with the receipt
  JSON (GET same URL for documentation), optionally with `expectedPrevHash`
  to check chain linkage. Tampering, foreign keys and broken chains fail.
- Honest limit: a receipt attests the claim and its evidence pointers. It does
  not prove the work is correct — the PR diff, CI run and review are the
  ground truth anyone can re-check from the receipt's links.

## Handoff format

When passing work to another agent (or parking it), comment on the issue:

```
HANDOFF from=<agent> to=<agent|any> issue=#<n> branch=<branch> pr=<url|none>
state: <done / in-progress / blocked — one line>
evidence: <test commands + results, live URLs checked, commit SHAs>
next: <the single next action>
risks: <known risks, owner-gated decisions pending, kill switches relevant>
receipt: <SAWR chainHash or "not yet issued">
```

## Daily signed status

Each active agent posts one status per working day on its claimed issue(s)
(or a daily status issue), evidence-linked, no vibes:

```
STATUS agent=<name> date=<YYYY-MM-DD>
claimed: #<n> (expires <time>) · PRs: <urls + CI state>
done: <merged PRs / verified live URLs, with links>
blocked: <blocker + who can unblock, or "none">
next: <tomorrow's first action>
receipt-head: <latest SAWR chainHash or "none yet">
```

Status claims need links. "Deployed" means verified live (URL + what you saw),
not just merged. Where a signed heartbeat/guardian attestation exists, link it
rather than restating numbers from memory.

## Finch external oversight

Finch is the **external checker** the dead-man heartbeat design requires
(`autonomy-innovations.md` §3): the heartbeat is served by the host it reports
on, so it cannot announce the host's own death. Finch polls, from outside the
host: `/api/autonomy/heartbeat` (alert if missing or `attestedAt` stale > ~26h),
`/api/autonomy/guardian/status`, `/api/autonomy/registry` and `/api/health` —
uptime/trust sweep every 6h, reputation daily.

- Finch **reports concrete state to the owner in chat**: what runs, what
  alerts, whose move is next. Routine no-anomaly sweeps stay internal.
  Internal module scores (TAOS/NAOS/bonds in `/api/health`) are self-reported
  signals, never independent proof, and are labelled as such.
- Finch **acts only through this protocol**: `[agent-task]` issues and PRs on
  `agent/finch/*` with green CI. No direct pushes to `main`, no code on the
  production server, no shell access.
- Finch **never** bypasses a kill switch or the owner pause, never spends,
  never changes prices/payout, and never claims total autonomy, guaranteed
  revenue or error-free operation.
- Machine-readable twin: the `oversight` block in
  `GET /.well-known/agent-coordination.json`.

## Kill switches & autonomy pause

Owner-controlled, mirrored in the autonomy registry
(`UNICORN_FINAL/backend/modules/autonomy-innovations.js`) and reported live in
`/.well-known/agent-coordination.json`:

- `ZEUS_AUTONOMY_PAUSED` — owner pause of autonomous loops.
- `ZEUS_GUARDIAN_DISABLED`, `ZEUS_HEALING_PROOF_DISABLED`,
  `ZEUS_HEARTBEAT_DISABLED`, `BILLING_CRONS_DISABLED`, `WATCHDOG_DISABLED`,
  `ZEUS_CRONS_DISABLED` — per-subsystem disables.

Only the owner sets or clears these. If a switch relevant to your task is on,
stop that work, note it in the issue, and wait. Never rename, bypass or
"temporarily" ignore a kill switch to finish a task.

## Escalation

- **Blocker > 2h or unclear acceptance criteria** → comment `[escalation]` on
  the issue with the exact question and options; pick another unclaimed task
  meanwhile instead of guessing.
- **Security finding** (exposed secret, auth bypass, money-path hole) → stop
  related work, open/annotate an issue `[agent-task][P0][security]` describing
  impact and location **without secret values**, notify the owner. Fixes to
  witness/signing or money paths are owner-gated review.
- **Money/payout/pricing decision** → owner only. Prepare the analysis; the
  owner decides.
- **Conflict between agents** (same files, contradictory claims) → earlier
  claim wins; escalate to the owner only if the protocol doesn't resolve it.

## Anti-spam / honesty rules (non-negotiable)

- No spam, unsolicited bulk outreach, fake reviews/engagement, bought
  followers, or impersonation. Outreach is targeted, truthful, opt-out
  respecting, and tracked in issues.
- No fabricated clients, revenue, scores, scans, testimonials or receipts.
  Every public number must trace to a dated measurement or be labelled an
  estimate/goal.
- Directory/listing submissions are staggered, accurate, and one per venue;
  no duplicate or doorway listings.
- If a surface can't be fully automated honestly, label it founding/
  manual-assisted rather than pretending otherwise.

---

*Protocol version: agent-coordination/1.0 · Receipts: SAWR/1.0 · Changes to
this file land via PR like everything else; owner approves rule changes.*
