# SAMPLE — Hosted Agent Runtime

> **Sample deliverable excerpt · 2026-12-20 · ZeusAI**
> Agent name below is a fictional example. This is an excerpt in the
> same structure as the paid workspace pack ($149 per prepaid
> 30-day term Starter · $399 Growth · $1,299 Scale).

## 1. Runtime workspace config (excerpt format)

```json
{
  "workspaceId": "agent_example",
  "agentName": "Example Agent (fictional)",
  "limits": { "agents": 5, "runsPerMonth": 1000 },
  "toolsAllowlist": ["website_audit", "llms_txt_generate"],
  "status": "enrolled"
}
```

## 2. Usage limits and run log

- Agents and runs/month per tier, tool allowlist enforced, over-limit
  runs queue — never silently dropped or billed.
- Every run appends one dated run-log entry (queued/running/done/
  failed/refused). No entry exists for a run that did not happen.
- Execution is founding-assisted and operator-reviewed, labelled in
  the paid pack; autonomous scheduling is not claimed before it owns
  the workspace.

## 3. Honesty notes

- Billing is a prepaid term (MONBILL/1.0): ZeusAI stores no payment mandate and never charges automatically — renewal is manual by emailed invoice before the term ends, with a 7-day grace period, and the workspace pauses if a term is unpaid. To stop, simply do not renew.

- Fix-or-refund within 14 days if the paid deliverable is not delivered,
  is the wrong product, or is materially not as described/sampled.
  Duplicate charges are always refunded. See /refund.
