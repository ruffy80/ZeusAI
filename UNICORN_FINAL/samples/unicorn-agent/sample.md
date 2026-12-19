# SAMPLE — Unicorn AI Agent blueprint (AI CFO example)

> **Sample deliverable excerpt · 2026-12-19 · ZeusAI**
> Applies to Unicorn agents ($149–$449) and the Autonomous Agent Runtime
> ($2,999). Figures below are illustrative example inputs, labelled as
> such — they are not measured results and not a promise of savings or
> revenue. The paid delivery provisions your workspace, wires your inputs
> and API access, and issues an Ed25519-signed delivery receipt.

## 1. Agent definition (excerpt)

- **Role:** AI CFO assistant — cash-flow visibility and weekly finance brief.
- **Inputs you connect:** bank/CSV exports or accounting API, invoice list,
  recurring-cost list, runway target. Read-only access is sufficient.
- **Outputs:** weekly cash-flow brief, anomaly flags, invoice-aging list,
  runway estimate with assumptions printed next to every number.
- **Boundaries:** the agent drafts and flags; it does not move money, sign
  contracts, or file taxes. A human approves every external action.

## 2. Example run (illustrative inputs only)

Input snapshot (example): balance €48,200 · monthly burn €11,900 ·
receivables €17,400 (3 invoices, oldest 26 days) · recurring tools €640/mo.

Brief excerpt the agent would produce from those inputs:

> Runway at current burn: ~4.0 months before receivables. Oldest invoice
> (26 days) is the largest single lever: collecting it extends runway by
> roughly 0.6 months. Two tool subscriptions overlap in function; review
> before renewal dates. All figures derive from the inputs above; connect
> live data for a brief about your actual accounts.

## 3. Wiring checklist (paid delivery)

1. Workspace provisioned, scoped API key issued (zai_auto_*).
2. Input connectors configured with your data sources (read-only first).
3. Schedule set (e.g. Monday 08:00 brief) and delivery channel chosen.
4. Guardrails: approval gates, spending limits, audit log of every run.
5. Signed delivery receipt + runbook for changing inputs and thresholds.

## 4. Honesty notes

- A blueprint is not a running finance department. Value depends on the
  data you connect and the decisions you take from the briefs.
- Example numbers above demonstrate format only.
- Fix-or-refund within 14 days if the paid deliverable is not delivered,
  is the wrong product, or is materially not as described/sampled.
  Duplicate charges are always refunded. See /refund.
