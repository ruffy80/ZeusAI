# Wave 3 — Cluster E (AI / LLM / RAG) Tier-1 re-probe — Finch, 2026-12-26

WORK_PLAN **WP-003**: independent Finch re-probe of the full canonical Cluster E denominator
(54 modules: PR #1253 batch 1, #1–#40, and PR #1279 remainder, #41–#54), in an environment
WITH `node_modules`, following the Wave-1/Wave-2 promotion mechanism. Machine-readable
evidence: `wave3-cluster-e-reprobe-2026-12-26.json` (protocol `TIER1-REPROBE/1.0`).

## Environment and method

Production server (Hetzner ubuntu-8gb-hel1-7), deployed release a555ad08591b5f5c5f33a316c350e5f965c7caf0 (== GitHub main HEAD, PR #1279 merge), Node v22.23.2, UNICORN_FINAL/node_modules present. One isolated child process per module; plain require WITHOUT NODE_ENV=test; outbound network hard-blocked and recorded (fetch/http/https/socket stubs fail closed); every write under the release tree or cwd redirected to a per-module tmp mirror and recorded (reads see redirected writes). No production data written, no production process touched.

Safety flags: `DISABLE_SELF_MUTATION=1`, `SELF_CONSTRUCTION_APPLY=0`, `ZEUS_AUTONOMY_PAUSED=1`, `ZEUS_CRONS_DISABLED=1`.
Extended filter enforced by fixture design: zero calls to methods matching restart|shutdown|reload|stop|delete|drop|send|pay|transfer|pm2Restart|closeServer|exit. Unsafe calls executed: 0.

## Totals (54 modules re-probed — full cluster, not a sample)

- **PASS-F: 43**
- **PASS-P: 8** (2 provider-key-gated fail-closed, 4 spec/echo stubs, 1 static-claim, 1 fabricated-random-score)
- **FAIL-F: 3** (the 3 unrepaired batch-1 defects — all confirmed independently; repair issues opened)
- **Promoted to `prototype`: 40**
- Registry: {"live": 2, "prototype": 87, "dormant": 500, "shim": 337, "total": 926} -> {"live": 2, "prototype": 127, "dormant": 460, "shim": 337, "total": 926} (total 926 unchanged; no Tier-2/`live` promotions)

## Resolved sandbox PASS-P (promoted)

- `autonomous-intelligence-core.js` — express present: all 8 TPEORIM calls succeed, memorize -> recallContext roundtrip verified.
- `memory-fabric-engine.js` — express present: add('short') -> query roundtrip verified; unknown kind refused cleanly.

## PASS-F but NOT promoted (3)

- `QuantumMachineLearningCore.js`, `innovation/quantumMemory.js` — already `prototype` via the quantum-name rule; PASS-F re-verified (exact roundtrips); classify() returns the quantum branch first, so no evidence-table entry applies.
- `fulfillment-ai-os.js` — PASS-F re-verified, but its census row carries `duty='customer'` (and `registered=false`); classify()'s Tier-1 branch excludes customer-duty rows, so the row stays `dormant`. Registry/census mechanics follow-up, not a module defect.

## FAIL-F — confirmed, repair issues opened (3)

- `#13 ai-smart-cache.js` — FAIL-F confirmed independently: plain require() starts 2 setInterval timers (300000ms evict, 600000ms auto-tune) — Tier-1 Rule 2 violation (no subsystems on require). Functional cache API itself passed the Antigravity probe roundtrip. Repair issue opened.
- `#35 llamaBridge.js` — FAIL-F confirmed independently: plain require() executes a top-level probeOllama() — an outbound fetch to http://127.0.0.1:11434/api/tags plus a 5000ms setTimeout that stays pending (clearTimeout skipped on rejection, no finally) — Tier-1 Rule 2 violation. Repair issue opened.
- `#39 multi-model-router.js` — FAIL-F confirmed independently: plain require() eagerly loads ./ai-smart-cache at module load (line 468), starting its 2 setInterval timers transitively — Tier-1 Rule 2 violation inherited from ai-smart-cache.js. Repair issue opened (root fix belongs to ai-smart-cache.js; the router must also lazy-load it).

## PASS-P — not promoted (8)

- `#6 ai-crisis-forecast.js` — Functional calls execute, but the module returns hardcoded static probabilities while claiming real-time signals/news/open data — output is not computed from inputs. Stays PASS-P (not promoted).
- `#7 ai-digital-ethics.js` — auditDecision fabricates scores as 0.7 + Math.random() * 0.3 ignoring the input — confirmed in the re-probe: two identical inputs produced different ethicalScores (nondeterministicRandom=true). Stays PASS-P (not promoted).
- `#15 ai_future_innovations/aiOpenAi.js` — Plain require is clean with node_modules present, but the sole function askOpenAI() fails closed with 'OPENAI_API_KEY missing' — by design; a full functional success needs a configured provider key, unavailable offline. Stays PASS-P (not promoted).
- `#16 ai_future_innovations/digitalPhysicalConvergence.js` — Spec stub (module status 'spec', ~16 exec lines): converge() echoes its input with a hardcoded success note; no real convergence logic. Stays PASS-P (not promoted).
- `#17 ai_future_innovations/globalCollabFabric.js` — Spec stub (status 'spec'): collaborate() returns hardcoded consensus 'reached' with votes [] via an empty catch — consensus is fabricated, not computed. Stays PASS-P (not promoted).
- `#18 ai_future_innovations/selfEvolvingUX.js` — Spec stub (status 'spec', ~16 exec lines): adapt() echoes the context with a hardcoded 'UX auto-evolved' note. Stays PASS-P (not promoted).
- `#19 ai_future_innovations/societalResilienceEngine.js` — Spec stub (status 'spec'): simulate() returns hardcoded result 'mitigated' / 'Crisis averted by AI.' with steps [] regardless of scenario. Stays PASS-P (not promoted).
- `#51 universal-ai-connector/index.js` — Repairs from PR #1279 verified: plain require is now clean WITH node_modules (no timers, no network, no sockets on require; llamaBridge lazy). getStatus()/getModels() execute. But the main call ask() fails closed ('Niciun model AI disponibil') because no provider is configured — full functional success requires a configured provider, unavailable offline. Stays PASS-P (not promoted).

## Promoted to prototype (40)

- `NeuralInterfaceAPI.js`
- `adi-core/evaluator.js`
- `ai-cost-ledger.js`
- `ai-crisis-anticipator.js`
- `ai-dna-engine.js`
- `ai-ethics.js`
- `ai-genome-engine.js`
- `ai-provider-health.js`
- `ai-semantic-memory.js`
- `ai_future_innovations/aiFutureDb.js`
- `autonomous-intelligence-core.js`
- `chat-keyword-fallback.js`
- `cognitive-growth-optimizer.js`
- `content-ai.js`
- `context-persistence.js`
- `feedback-ai.js`
- `frontierAI.js`
- `future-state-ai.js`
- `growth-brain.js`
- `host-llm-fit.js`
- `innovations-50y/insight-rag.js`
- `integrations/auto-doc-semantic.js`
- `integrations/negotiation-chatbot.js`
- `marketing-innovations/ai-copywriter.js`
- `memory-fabric-engine.js`
- `model-lease-os.js`
- `neural-swarm-llm-cascade/index.js`
- `omniscient-chatbot.js`
- `public-ai-spend-gate.js`
- `sovereignOpenAiProxy.js`
- `unicorn-super-intelligence.js`
- `unicorn-super-intelligence/memory.js`
- `unicorn-super-intelligence/personality.js`
- `unicorn-super-intelligence/reasoning.js`
- `unicorn-super-intelligence/skills.js`
- `unicornBrain.js`
- `unicornOracle.js`
- `usi-memory.js`
- `usi-reasoning.js`
- `zacc/synthesizer.js`

Per-module plain-require and functional evidence (calls + assertions) is in the JSON report.
