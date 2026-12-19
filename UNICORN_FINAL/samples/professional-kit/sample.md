# SAMPLE — Professional Kit (SaaS MVP example, $1,999)

> **Sample deliverable excerpt · 2026-12-19 · ZeusAI**
> Applies to professional kits ($1,799–$4,499: SaaS MVP, mobile app,
> e-commerce store, data pipeline, marketing engine, investor package,
> security program). The paid kit contains the starter codebase or
> document suite, live ASPE/1.0 workspace, contracts and milestone plan.
> This excerpt shows structure and depth; it is not the full kit.

## 1. Table of contents (paid kit, SaaS MVP example)

1. Architecture blueprint (multi-tenant API, auth, billing hooks)
2. Starter codebase layout and local run instructions
3. Database schema and migration plan
4. API contract (OpenAPI) with example requests/responses
5. Deployment checklist (environments, secrets, backups)
6. Milestone plan: what is instant, what is phased, acceptance checks

## 2. API contract excerpt

```http
POST /api/v1/tenants
Authorization: Bearer <scoped-api-key>
Content-Type: application/json

{ "name": "Example Co", "plan": "starter" }

201 Created
{ "id": "ten_01J...", "name": "Example Co", "plan": "starter",
  "created_at": "2026-12-19T00:00:00Z" }
```

Errors use a stable envelope (`error.code`, `error.message`,
`error.request_id`) so clients can retry safely with idempotency keys.

## 3. Milestone honesty

Delivery is instant for the kit and workspace activation; building your
product on top of the starter is phased work with the milestone checks in
section 6. The kit does not include your business logic, customers, or
regulatory approvals, and no revenue outcome is promised.

## 4. Honesty notes

- Fix-or-refund within 14 days if the paid deliverable is not delivered,
  is the wrong product, or is materially not as described/sampled.
  Duplicate charges are always refunded. See /refund.
- $1,499+ kits: full cancellation before issue; after issue, fix or
  refund of the undelivered/nonconforming portion within 14 days.
