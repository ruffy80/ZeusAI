# SAMPLE — RAG Knowledge Chatbot ($1,499)

> **Sample deliverable excerpt · 2026-12-19 · ZeusAI**
> Source: built on a small fictional sample corpus (a made-up help centre
> for "ExampleStore") so you can inspect structure, citations and
> guardrails. No customer documents are in this sample. The paid delivery
> ingests YOUR corpus, provisions your workspace and API/widget access,
> and is signed with an Ed25519 delivery receipt. Credentials are never
> included in samples.

## 1. What you receive (paid package contents)

1. Ingestion plan for your corpus (sources, formats, refresh cadence).
2. Chunking + embedding configuration, tuned to your document types.
3. Retrieval API + embeddable chat widget, wired to your workspace.
4. Evaluation set: question/answer pairs with expected citations.
5. Guardrail policy: refusal rules, citation requirement, escalation path.
6. Runbook: re-indexing, quality checks, cost controls.

## 2. Ingestion plan (excerpt, sample corpus)

| Source | Format | Documents | Refresh |
|--------|--------|-----------|---------|
| Help centre articles | Markdown/HTML | 42 (sample) | On publish webhook |
| Product manuals | PDF | 6 (sample) | Weekly |
| Policy pages | HTML | 9 (sample) | Daily |

Chunking: 600–900 tokens per chunk, 120-token overlap, heading-aware
splitting; tables kept intact; each chunk stores source URL + section
anchor so answers can cite the exact passage.

## 3. Evaluation Q&A with citations (excerpt)

**Q:** How long do refunds take for ExampleStore orders?
**A:** Approved refunds are issued to the original payment method within
5 business days. [Source: policies/refunds.md §2]
**Expected behaviour:** answer only from retrieved passages; cite section.

**Q:** Can I return a gift without a receipt?
**A:** The sample corpus does not cover gift returns, so the assistant
says it does not know and offers the support contact instead of guessing.
**Expected behaviour:** refuse + escalate, never fabricate a policy.

## 4. Guardrails (excerpt)

- Answer only from retrieved context; every factual claim needs a citation.
- No citation, no answer: respond with a refusal and an escalation link.
- Never request or accept passwords, payment card data, seed phrases or
  private keys in chat; warn and redirect to official channels.
- Log unanswered questions weekly so documentation gaps become visible.

## 5. Honesty notes

- Answer quality depends on your corpus quality and coverage; the eval set
  makes that measurable before launch, it does not guarantee outcomes.
- This sample shows structure and depth. Your paid package contains your
  corpus configuration, keys, widget embed code and full eval set.
- Fix-or-refund within 14 days if the paid deliverable is not delivered,
  is the wrong product, or is materially not as described/sampled.
  Duplicate charges are always refunded. See /refund.
