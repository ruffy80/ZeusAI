# SAMPLE — Industry OS Architecture Kit (FinTech OS example, $4,999)

> **Sample deliverable excerpt · 2026-12-19 · ZeusAI**
> Table of contents plus one module section, showing structure and depth.
> The paid kit contains the full architecture blueprint, PostgreSQL
> schema, OpenAPI 3.1 contract, KPI SQL queries, 4-week rollout plan and
> live ASPE/1.0 vertical workspace. It is a deployable engineering kit,
> not a regulated financial product: licensing, certification and
> production operation remain under your control.

## 1. Table of contents (paid kit)

1. Domain model and bounded contexts (accounts, ledger, payments, KYC)
2. PostgreSQL schema (double-entry ledger, idempotency, audit trail)
3. OpenAPI 3.1 contract (auth, payments, webhooks, reconciliation)
4. Event catalogue and outbox pattern
5. KPI SQL pack (activation, payment success, reconciliation breaks)
6. Security and compliance mapping (PSD2/SCA touchpoints, PCI scope notes)
7. 4-week rollout plan with milestone acceptance checks
8. Workspace runbook (environments, secrets, backups, incident clock)

## 2. Module excerpt — double-entry ledger (section 2.1)

Every money movement is two balanced postings; balances are derived, never
stored as mutable totals.

```sql
CREATE TABLE ledger_entries (
  id            uuid PRIMARY KEY,
  journal_id    uuid NOT NULL,
  account_id    uuid NOT NULL REFERENCES accounts(id),
  direction     text NOT NULL CHECK (direction IN ('debit','credit')),
  amount_minor  bigint NOT NULL CHECK (amount_minor > 0),
  currency      char(3) NOT NULL,
  created_at    timestamptz NOT NULL DEFAULT now()
);
-- Invariant enforced by trigger: sum(debits) = sum(credits) per journal_id.
-- Idempotency: journals carry a unique client-supplied idempotency_key.
```

Acceptance check shipped with the kit: post a journal, replay it with the
same idempotency key, and verify exactly one journal exists and account
balances are unchanged by the replay.

## 3. Honesty notes

- This excerpt proves structure and engineering depth; it is not the full
  schema or contract, and it does not make any deployment compliant by
  itself. Regulatory obligations depend on your jurisdiction and licence.
- Fix-or-refund within 14 days if the paid deliverable is not delivered,
  is the wrong product, or is materially not as described/sampled.
  Duplicate charges are always refunded. See /refund.
