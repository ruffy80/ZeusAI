# llms.txt honesty audit (WP-081) — 2026-12-27

**Rule (Google generative-AI guidance, updated 2026-12-02):** no new
machine-readable files, AI text files, special markup or Markdown are
required to appear in AI Overviews / AI Mode. Therefore /llms.txt may be
presented only as an **agent-readiness surface** — never as a Google
requirement, a ranking factor, or a promise of citations/recommendations —
and a missing llms.txt must not be worded as a Google/search-visibility
defect.

## Grep-level inventory of public surfaces + scoring code

| Surface | Verdict |
|---|---|
| `backend/modules/autonomous-client-magnet/index.js` (ACME scanner — check label/fix copy, Fix Pack preview) | **DEFECT — fixed in this PR** (see below) |
| `src/commerce/money-services.js` (DFY + Monitor sales documents) | **DEFECT — fixed in this PR** ("gates citation"; DFY file title) |
| `src/site/audit-dossier.js` (public dossier) | Clean — renders the ACME label/fix, fixed at the source |
| `src/site/llms-txt-generator-page.js` (public generator tool) | Clean — tool description only ("spec-compliant"), no efficacy claim |
| `src/site/four-engine-xray.js` | Clean |
| `backend/modules/ai-readiness-world-index.js` | Clean |
| `src/seo/content-autopilot.js` (CAP/1.0) | Clean |
| `src/commerce/content-autopilot-service.js` (CAPWATCH) | Clean — its llms.txt deliverable copy states the file's purpose factually ("engines can identify the site… without guessing") |
| `src/site/v2/seo-surface.js` | Clean |

Wider grep (112 files mention `llms.txt`, incl. READMEs, samples, server.json,
docs): the claim-bearing surfaces are the ones above; the rest are file
listings, generator plumbing, or historical reports.

## Defects found and fixed

1. **ACME check `llms_txt_present`** (in `CANONICAL_CHECKS` and the runtime
   checks array — the copy every dossier, badge email and outreach scan
   shows):
   - Label: `AI Search Discovery (/llms.txt)` → **`AI Agent Readiness (/llms.txt)`**
   - Fix: `Publish /llms.txt at site root so ChatGPT, Claude & Perplexity recommend your exact offers.`
     → `Publish /llms.txt at the site root as an agent-readiness surface: a structured Markdown map AI assistants can read. It is not a search-engine requirement — Google (guidance updated 2026-12-02) states no special AI files or markup are needed to appear in AI Overviews or AI Mode — and publishing it does not guarantee citations or recommendations.`
   - The check itself stays one of the 12 measured readiness signals —
     **scores do not change**; what changes is that the gap is no longer
     worded as a search-visibility defect or an outcome promise. (The
     dossier already tells visitors a gap "is a fixable configuration item,
     not a penalty or an emergency" and that the scan does "not measure
     rankings or traffic, or guarantee AI citations".)
   - Fix Pack preview `afterSummary`: `AI assistants (ChatGPT, Claude, Perplexity) read structured Markdown offers & links`
     → `Adds a structured Markdown map of your offers & links for AI assistants that fetch /llms.txt`.
2. **Monitor document** (`money-services.js`): "the machine-readable
   readiness that **gates citation**" → "the machine-readable readiness
   signals: … (the presence of these signals does not guarantee citation)".
   DFY file title `/llms.txt — AI-search discovery file` → `/llms.txt — AI agent-readiness file`.

## The gate

`test/llms-honesty-gate.test.js` (wired into `test:chain` after
`mcp-app-visibility`): extracts the exact `llms_txt_present` check objects
from the ACME source and asserts the agent-readiness label + the
no-requirement / no-guarantee fix copy with the guidance date; then asserts
none of the banned claim patterns (`recommend your exact offers`,
`gates citation`, `llms.txt is required`, `requires a/the llms.txt`,
ranking-factor/required-for phrasings, guaranteed citation/recommendation
phrasings) appears in any of the nine inventoried surfaces. All nine
surfaces were verified clean against the pattern set before the gate was
wired.

## Live verification

After merge + deploy, a fresh scan of a host without /llms.txt must show
the gap with the new label and fix copy on its public dossier
(verification result appended to the WP-081 PR / issue).
