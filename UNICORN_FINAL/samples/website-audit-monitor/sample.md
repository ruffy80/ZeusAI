# SAMPLE — Website Audit Monthly Monitor

> **Sample deliverable excerpt · 2026-12-20 · ZeusAI**
> The domain below is an example. This is an excerpt in the same
> structure as the paid weekly drift report ($49 per prepaid 30-day
> term, one website; no auto-charge — renewal is manual by emailed
> invoice, with a 7-day grace period before monitoring pauses).

## 1. Baseline audit (excerpt format)

- **example.com** — score printed from the dated scan in the paid
  report, with the permanent report link https://zeusai.pro/audit/example.com
- Engines: ChatGPT Search, Perplexity, Claude Search and Google
  Gemini each shown OPEN / PARTIAL / BLOCKED from that dated scan.
- Open gaps listed with the exact fix for each. A domain not yet
  scanned shows "not yet scanned", never an estimated score.

## 2. Drift versus previous dated scan

- Score movement week-over-week, gaps opened, gaps closed — compared
  only between two dated scans. With one scan, drift is labelled
  **not measured**; no movement is estimated.
- Cached results are labelled cached, never presented as fresh.

## 3. Alert rules

- Score drop at or beyond your threshold (default 10 points).
- Any engine flips to BLOCKED.
- /llms.txt, JSON-LD, sitemap, HSTS or CSP signal lost.
- A check that passed starts failing.

Monitor enrollment record (JSON) is included in the paid report.
Weekly runs are executed by the autonomous monitor scheduler (MONSCHED/1.0), labelled
honestly in every report. Billing is a prepaid term (MONBILL/1.0): ZeusAI stores no
payment mandate and never charges automatically — to stop, simply do not renew.

## 4. Honesty notes

- Resolved gaps earn Signed Proof-of-Fix Receipts (Ed25519, POF/1.0),
  publicly verifiable at https://zeusai.pro/witness/proof-of-fix/verify .
- Fix-or-refund within 14 days if the paid deliverable is not delivered,
  is the wrong product, or is materially not as described/sampled.
  Duplicate charges are always refunded. See /refund.
