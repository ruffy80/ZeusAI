# SAMPLE — MCP API Paid Credits

> **Sample deliverable excerpt · 2026-12-20 · ZeusAI**
> Account id below is an example. This is an excerpt in the same
> structure as the paid credit pack ($49 for 500 credits · $149 for
> 2,000 · $499 for 10,000).

## 1. Credit account record (excerpt format)

```json
{
  "accountId": "mcp_example",
  "creditsGranted": 2000,
  "balance": 2000,
  "status": "founding-assisted activation"
}
```

## 2. Credit costs

Bulk audit 10 credits/domain · competitor duel 15 · drift check
5/domain. Zero-auth single-domain MCP tools stay free and
rate-limited; credits meter bulk operations only. Debits are
idempotent per operation id.

## 3. Honesty notes

- Fix-or-refund within 14 days if the paid deliverable is not delivered,
  is the wrong product, or is materially not as described/sampled.
  Duplicate charges are always refunded. See /refund.
