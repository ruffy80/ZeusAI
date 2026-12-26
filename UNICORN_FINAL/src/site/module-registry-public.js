'use strict';

/**
 * PUBLIC MODULE REGISTRY — MREG/1.0
 *
 * One honest, comparable sheet over three existing sources of truth:
 * BUYMAP/1.0 (src/commerce/buyable-mapping.js — canonical 77-SKU shelf,
 * clusters, checkout/sample links), MCO/1.0 census
 * (backend/modules/module-census-os.js — every module file/registry
 * name) and MDT/1.0 duty (completed customer/support modules).
 *
 * Taxonomy (same meaning everywhere on this surface):
 *   live      — buyable now through a canonical shelf checkout, or a
 *               completed module that delivers that shelf (bundle path).
 *   prototype — Tier-1 functional-verified in isolation (measured probe
 *               evidence, no live route yet), unfinished placeholder or
 *               quantum-named; waitlist/quote only, NO checkout, no
 *               hardware capability claimed.
 *   dormant   — absent/unregistered name, or an internal organ with no
 *               measured public proof and no customer offer; quote only.
 *   shim      — alias/virtual delegate (incl. AdaptiveModule/Engine
 *               pool workers); not a separate product, no checkout.
 *
 * Nothing here invents a SKU, price or checkout: live links are copied
 * from buyable-mapping; every non-live row has checkoutHref: null.
 */

const PROTOCOL = 'MREG/1.0';
const QUOTE_HREF = '/enterprise#enterprise-contact';

const TAXONOMY = Object.freeze({
  live: 'Buyable now via the canonical shelf checkout (founding-assisted where labelled), or a completed module delivering that shelf.',
  prototype: 'Tier-1 functional-verified in isolation (measured probe evidence; no live route or public proof yet), unfinished placeholder, or quantum-named (classical simulation only). Waitlist/quote only; no checkout and no quantum-hardware claim.',
  dormant: 'Absent/unregistered registry name, or internal organ with no measured public proof and no customer offer. Quote only.',
  shim: 'Alias/virtual delegate (including AdaptiveModule01-82 + Engine1-62 pool workers). Not a separate product; no checkout.',
});

const PROOF_LINKS = Object.freeze([
  { label: 'Buyable sheet (BUYMAP/1.0)', href: '/.well-known/buyable.json' },
  { label: 'This registry (JSON)', href: '/.well-known/module-registry.json' },
  { label: 'Canonical shelf (77 SKUs)', href: '/services' },
  { label: 'Dated samples', href: '/samples' },
  { label: 'Module census (MCO/1.0)', href: '/.well-known/module-census.json' },
  { label: 'LLM swarm status (honest taxonomy)', href: '/.well-known/llm-swarm.json' },
  { label: 'MCP discovery (28 tools)', href: '/.well-known/mcp.json' },
  { label: 'Quantum research (QRES/1.0, classical simulation, prototype)', href: '/quantum' },
  { label: 'Agency tenant isolation (ATEN/1.0, founding-assisted)', href: '/agency-tenants' },
  { label: 'LLM routing benchmark (LRB/1.0, fixtures, no savings claim)', href: '/llm-routing-benchmark' },
  { label: 'SDK docs (SDKD/1.0, zeusai-sdk 1.1.0, 28 MCP tools)', href: '/sdk' },
]);

// Tier-1 functional evidence (activation logic, zeusai-activare-module-logica-2026-12-24.md §1):
// a module's main function was proven by an isolated probe with a harmless
// fixture (example.com) on the production server — PASS-F grade. Keyed by
// census path (relative to backend/modules); value = probe cluster.
// Only real file rows can hold a tier: alias/virtual delegates never promote
// (one file = one module), and Tier-1 is NOT live — Tier-2 additionally
// requires a live route, CI tests and public proof (logic §1, criteria 6-8).
const TIER1_PROBE = Object.freeze({
  date: '2026-12-24',
  grade: 'PASS-F',
  file: 'wave1-cluster-a-g-probe-2026-12-24.json',
  program: 'zeusai-activare-module-logica-2026-12-24.md §4 (Wave 1, clusters A+G)',
});

const TIER1_EVIDENCE = Object.freeze({
  'FeatureFlagManager.js': 'G',
  'TemporalDataProcessor.js': 'G',
  'ab-test-engine.js': 'G',
  'ab-testing.js': 'G',
  'adi-core/world-scanner.js': 'A',
  'ai-readiness-world-index.js': 'A',
  'analytics.js': 'G',
  'aposAuditEngine.js': 'A',
  'blockchain-audit.js': 'A',
  'improvements-pack/csp-report.js': 'G',
  'innovations-50y/tamper-evident-audit.js': 'A',
  'integrations/ab-test-engine.js': 'G',
  'kpi-analytics.js': 'G',
  'log-monitor.js': 'G',
  'market-scanner-engine.js': 'A',
  'marketing-innovations/programmatic-seo.js': 'A',
  'marketing-innovations/seo-engine.js': 'A',
  'performance-monitor.js': 'G',
  'programmatic-seo-engine.js': 'A',
  'reality-metrics.js': 'G',
  'resource-monitor.js': 'G',
  'score/analyzer.js': 'A',
  'score/badge.js': 'A',
  'score/index.js': 'A',
  'score/ogImage.js': 'A',
  'score/priceBridge.js': 'A',
  'score/rateLimit.js': 'A',
  'score/render.js': 'A',
  'score/witnessBridge.js': 'A',
  'security-scanner.js': 'A',
  'seo-aeo-geo-singularity/index.js': 'A',
  'seo-optimizer.js': 'A',
  'seo-viral-desk.js': 'A',
  'sovereign_innovations/temporalDataSovereignty.js': 'G',
  'surgical-audit-outreach.js': 'A',
  'tenant-analytics.js': 'G',
  'zacc/scanner.js': 'A',
  'zeusAutonomousCore/ecosystemScanner.js': 'A',
  'zeusAutonomousCore/index.js': 'A',
  'zeusAutonomousCore/profitMaximizer.js': 'A',
  'zeusAutonomousCore/selfDeveloper.js': 'A',
  'zeusAutonomousCore/selfHealer.js': 'A',
  'zeusAutonomousCore/selfInnovator.js': 'A',
  'zeusAutonomousCore/siteCompleter.js': 'A',
  'zeusAutonomousCore/siteSyncBridge.js': 'A',
});

// Wave 2 (cluster B, security / integrity / compliance & proof): Antigravity
// probed 30 modules on 2026-12-24 (24 PASS-F / 4 PASS-P / 2 FAIL-F; reports/
// wave2-cluster-b-probe-2026-12-24.json). Finch re-probed all 28 non-FAIL
// modules on 2026-12-25 in an environment WITH node_modules (production
// server, isolated children, same safety flags): the 24 PASS-F re-passed and
// 3 of the 4 sandbox PASS-P resolved to PASS-F (cryptoauth/index.js — real
// jsonwebtoken; sovereignAccessGuardian.js — real bcryptjs; witness/
// contracts.js — real better-sqlite3). witness/index.js stays PASS-P: its
// own testEmptyState() still returns false (render empty-state copy mismatch,
// already reported in the Wave 2 probe), so it is NOT in this table.
const TIER1_PROBE_WAVE2 = Object.freeze({
  date: '2026-12-25',
  grade: 'PASS-F',
  file: 'wave2-cluster-b-reprobe-2026-12-25.json',
  program: 'zeusai-activare-module-logica-2026-12-24.md §5 (Wave 2, cluster B) — Antigravity probe 2026-12-24 + Finch re-probe with node_modules 2026-12-25',
});

const TIER1_EVIDENCE_WAVE2 = Object.freeze({
  'adi-core/key-vault.js': 'B',
  'autonomy-guard.js': 'B',
  'complianceEngine.js': 'B',
  'cryptoauth/index.js': 'B',
  'defenseModule.js': 'B',
  'iak/guardian-engines.js': 'B',
  'marketing-innovations/abuse-shield.js': 'B',
  'memory-guardian.js': 'B',
  'memory-pressure-guardian.js': 'B',
  'moduleIdentity.js': 'B',
  'proof-of-delivery-ledger.js': 'B',
  'proof-of-margin-exchange.js': 'B',
  'sale-search-witness.js': 'B',
  'social-orchestrator/health-guardian.js': 'B',
  'sovereignAccessGuardian.js': 'B',
  'sovereign_innovations/aiSovereignIdentityMesh.js': 'B',
  'unicorn-case-study-proof-engine.js': 'B',
  'valueProofLedger.js': 'B',
  'web3Identity.js': 'B',
  'witness/contracts.js': 'B',
  'witness/delivery.js': 'B',
  'witness/gsc.js': 'B',
  'witness/render.js': 'B',
  'witness/routes.js': 'B',
  'witness/signer.js': 'B',
  'world-standard/proof-of-outcome-protocol.js': 'B',
  'zk-revenue-proof.js': 'B',
});

// Wave 3 (cluster E, AI / LLM / RAG): Antigravity probed all 54 modules in
// two batches (PR #1253 batch 1: 28 PASS-F / 9 PASS-P / 3 FAIL-F; PR #1279
// remainder: 13 PASS-F / 1 PASS-P after in-PR repairs). Finch re-probed ALL
// 54 on 2026-12-26 in an environment WITH node_modules (production server,
// isolated child per module, network blocked, writes redirected; reports/
// wave3-cluster-e-reprobe-2026-12-26.json): 43 PASS-F / 8 PASS-P / 3 FAIL-F.
// The 40 rows below are the re-probe PASS-F modules whose census row can
// hold the tier. NOT in this table: QuantumMachineLearningCore.js and
// innovation/quantumMemory.js (PASS-F, already prototype via the
// quantum-name rule in classify()) and fulfillment-ai-os.js (PASS-F, but
// its census row is duty 'customer', which the Tier-1 branches exclude —
// the row stays dormant; census mechanics follow-up, not a module defect).
// The 3 FAIL-F (ai-smart-cache.js, llamaBridge.js, multi-model-router.js)
// stay dormant — repair issues #1290, #1291, #1292. The 8 PASS-P stay
// dormant (provider-key-gated fail-closed, spec/echo stubs, static or
// fabricated outputs).
const TIER1_PROBE_WAVE3 = Object.freeze({
  date: '2026-12-26',
  grade: 'PASS-F',
  file: 'wave3-cluster-e-reprobe-2026-12-26.json',
  program: 'zeusai-activare-module-logica-2026-12-24.md §4 (Wave 3, cluster E) — Antigravity probes PR #1253 + PR #1279, Finch re-probe with node_modules 2026-12-26 (WORK_PLAN WP-003)',
});

const TIER1_EVIDENCE_WAVE3 = Object.freeze({
  'NeuralInterfaceAPI.js': 'E',
  'adi-core/evaluator.js': 'E',
  'ai-cost-ledger.js': 'E',
  'ai-crisis-anticipator.js': 'E',
  'ai-dna-engine.js': 'E',
  'ai-ethics.js': 'E',
  'ai-genome-engine.js': 'E',
  'ai-provider-health.js': 'E',
  'ai-semantic-memory.js': 'E',
  'ai_future_innovations/aiFutureDb.js': 'E',
  'autonomous-intelligence-core.js': 'E',
  'chat-keyword-fallback.js': 'E',
  'cognitive-growth-optimizer.js': 'E',
  'content-ai.js': 'E',
  'context-persistence.js': 'E',
  'feedback-ai.js': 'E',
  'frontierAI.js': 'E',
  'future-state-ai.js': 'E',
  'growth-brain.js': 'E',
  'host-llm-fit.js': 'E',
  'innovations-50y/insight-rag.js': 'E',
  'integrations/auto-doc-semantic.js': 'E',
  'integrations/negotiation-chatbot.js': 'E',
  'marketing-innovations/ai-copywriter.js': 'E',
  'memory-fabric-engine.js': 'E',
  'model-lease-os.js': 'E',
  'neural-swarm-llm-cascade/index.js': 'E',
  'omniscient-chatbot.js': 'E',
  'public-ai-spend-gate.js': 'E',
  'sovereignOpenAiProxy.js': 'E',
  'unicorn-super-intelligence.js': 'E',
  'unicorn-super-intelligence/memory.js': 'E',
  'unicorn-super-intelligence/personality.js': 'E',
  'unicorn-super-intelligence/reasoning.js': 'E',
  'unicorn-super-intelligence/skills.js': 'E',
  'unicornBrain.js': 'E',
  'unicornOracle.js': 'E',
  'usi-memory.js': 'E',
  'usi-reasoning.js': 'E',
  'zacc/synthesizer.js': 'E',
});

function classify(row) {
  const r = row || {};
  const id = String(r.id || '');
  const path = String(r.path || '');
  if (/quantum/i.test(id) || /quantum/i.test(path)) {
    return { status: 'prototype', reason: 'quantum_named_no_hardware_capability_claimed' };
  }
  if (r.kind === 'alias' || r.kind === 'virtual') {
    return { status: 'shim', reason: 'alias_or_virtual_delegate_not_a_product' };
  }
  if (r.placeholder === true) {
    return { status: 'prototype', reason: 'unfinished_placeholder' };
  }
  const tier1Cluster = TIER1_EVIDENCE[path];
  if (tier1Cluster && r.kind !== 'alias' && r.kind !== 'virtual'
      && r.duty !== 'customer' && r.customerRole !== 'support') {
    return {
      status: 'prototype',
      reason: 'tier1_functional_probe_pass_2026-12-24',
      evidence: {
        tier: 1, grade: TIER1_PROBE.grade, cluster: tier1Cluster,
        date: TIER1_PROBE.date, probe: TIER1_PROBE.file, program: TIER1_PROBE.program,
      },
    };
  }
  const tier1ClusterW2 = TIER1_EVIDENCE_WAVE2[path];
  if (tier1ClusterW2 && r.kind !== 'alias' && r.kind !== 'virtual'
      && r.duty !== 'customer' && r.customerRole !== 'support') {
    return {
      status: 'prototype',
      reason: 'tier1_functional_probe_pass_2026-12-25',
      evidence: {
        tier: 1, grade: TIER1_PROBE_WAVE2.grade, cluster: tier1ClusterW2,
        date: TIER1_PROBE_WAVE2.date, probe: TIER1_PROBE_WAVE2.file, program: TIER1_PROBE_WAVE2.program,
      },
    };
  }
  const tier1ClusterW3 = TIER1_EVIDENCE_WAVE3[path];
  if (tier1ClusterW3 && r.kind !== 'alias' && r.kind !== 'virtual'
      && r.duty !== 'customer' && r.customerRole !== 'support') {
    return {
      status: 'prototype',
      reason: 'tier1_functional_probe_pass_2026-12-26',
      evidence: {
        tier: 1, grade: TIER1_PROBE_WAVE3.grade, cluster: tier1ClusterW3,
        date: TIER1_PROBE_WAVE3.date, probe: TIER1_PROBE_WAVE3.file, program: TIER1_PROBE_WAVE3.program,
      },
    };
  }
  if (r.kind === 'absent' || r.kind === 'refused' || r.registered === false) {
    return { status: 'dormant', reason: 'absent_or_unregistered_no_public_proof' };
  }
  if (r.duty === 'customer' || r.customerRole === 'support') {
    return { status: 'live', reason: 'completed_customer_or_support_duty_delivers_shelf' };
  }
  return { status: 'dormant', reason: 'internal_organ_not_sold_no_measured_public_proof' };
}

let _cache = null;
let _cacheAt = 0;

function registry() {
  if (_cache && Date.now() - _cacheAt < 60000) return _cache;
  const buyable = require('../commerce/buyable-mapping');
  const sheet = buyable.sheet();
  let census = { modules: [], files: 0, virtualWorkers: 0, aliases: 0, absent: 0, placeholders: 0 };
  try { census = require('../../backend/modules/module-census-os').discovery(); } catch (_) { /* honest empty census */ }

  const entryBySku = new Map(sheet.skus.map((s) => [s.sku, s]));
  const clusters = sheet.clusters.map((c) => {
    const entry = entryBySku.get(c.entrySku) || null;
    return {
      ...c,
      status: 'live',
      entryPriceUsd: entry ? entry.priceUsd : null,
      entryBilling: entry ? entry.billing : null,
      proofHref: c.sampleHref,
    };
  });

  const modules = (census.modules || []).map((row) => {
    const judged = classify(row);
    const live = judged.status === 'live';
    return {
      id: row.id,
      path: row.path || null,
      kind: row.kind || 'file',
      category: row.category || null,
      registered: row.registered !== false,
      status: judged.status,
      reason: judged.reason,
      ...(judged.evidence ? { evidence: judged.evidence } : {}),
      checkoutHref: null, // modules never mint their own checkout
      buyableVia: live
        ? { type: 'shelf-bundle', href: '/services', entrySku: 'instant-website-audit', checkoutHref: '/checkout/?plan=instant-website-audit', sampleHref: '/samples' }
        : null,
      quoteHref: live ? null : QUOTE_HREF,
      proofHref: live ? '/samples' : '/.well-known/module-census.json',
    };
  });

  const counts = { live: 0, prototype: 0, dormant: 0, shim: 0 };
  for (const m of modules) counts[m.status] += 1;

  _cache = {
    ok: true,
    protocol: PROTOCOL,
    buyableProtocol: sheet.protocol,
    censusProtocol: census.protocol || 'MCO/1.0',
    inventsSkus: false,
    inventsPrices: false,
    taxonomy: TAXONOMY,
    shelfCount: sheet.shelfCount,
    buyableCount: sheet.buyableCount,
    clusterCount: clusters.length,
    clusters,
    skus: sheet.skus.map((s) => ({ ...s, status: s.buyable ? 'live' : 'dormant', proofHref: s.sampleHref })),
    completedModules: sheet.completedModules.map((m) => ({ ...m, status: 'live', proofHref: m.buyableVia ? m.buyableVia.sampleHref : '/samples' })),
    quoteOnly: sheet.quoteOnly.map((q) => ({ ...q, status: 'prototype', checkoutHref: null })),
    moduleCounts: counts,
    moduleTotal: modules.length,
    census: {
      files: census.files || 0,
      virtualWorkers: census.virtualWorkers || 0,
      aliases: census.aliases || 0,
      absent: census.absent || 0,
      placeholders: census.placeholders || 0,
    },
    modules,
    proofLinks: PROOF_LINKS,
    waitlistHref: QUOTE_HREF,
    generatedAt: new Date().toISOString(),
  };
  _cacheAt = Date.now();
  return _cache;
}

function esc(v) {
  return String(v == null ? '' : v).replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
}

function pageHtml() {
  const r = registry();
  const taxRows = Object.entries(r.taxonomy).map(([k, v]) =>
    `<tr><td><strong>${esc(k)}</strong></td><td>${esc(r.moduleCounts[k] || 0)}</td><td>${esc(v)}</td><td>${k === 'live' ? 'Canonical checkout' : 'Waitlist / quote — no checkout'}</td></tr>`).join('');
  const clusterRows = r.clusters.map((c) =>
    `<tr><td>${esc(c.label)}</td><td>live</td><td>${esc(c.skuCount)}</td><td>${esc(c.entrySku)}${c.entryPriceUsd != null ? ' — $' + esc(c.entryPriceUsd) + (c.entryBilling ? '/' + esc(c.entryBilling) : '') : ''}</td><td>${esc(c.deliveryLabel)}</td><td><a href="${esc(c.sampleHref)}">Sample</a> · <a href="${esc(c.bundleCheckoutHref)}">Checkout</a></td></tr>`).join('');
  const moduleRows = r.modules.map((m) =>
    `<tr><td>${esc(m.id)}</td><td>${esc(m.status)}</td><td>${esc(m.kind)}</td><td>${esc(m.reason)}</td><td>${m.status === 'live' && m.buyableVia ? `<a href="${esc(m.buyableVia.sampleHref)}">Sample</a> · <a href="${esc(m.buyableVia.checkoutHref)}">Buy via shelf bundle</a>` : `<a href="${esc(m.quoteHref)}">Waitlist / quote</a>`}</td></tr>`).join('');
  const proof = r.proofLinks.map((p) => `<li><a href="${esc(p.href)}">${esc(p.label)}</a></li>`).join('');
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>ZeusAI Module Registry — live / prototype / dormant / shim</title>
<meta name="description" content="Public ZeusAI module registry: ${esc(r.clusterCount)} live buyable clusters over the canonical ${esc(r.shelfCount)}-SKU shelf, with honest prototype, dormant and shim status. No checkout for unfinished work.">
<link rel="canonical" href="https://zeusai.pro/modules"></head>
<body style="font-family:system-ui,sans-serif;max-width:1100px;margin:0 auto;padding:24px;line-height:1.5">
<nav><a href="/">ZeusAI</a> · <a href="/services">Services</a> · <a href="/samples">Samples</a> · <a href="/pricing">Pricing</a> · <a href="/modules" aria-current="page">Module registry</a></nav>
<main><h1>Module registry</h1>
<p>Every cluster and module on one comparable sheet. <strong>Live</strong> rows buy through the canonical shelf checkout (${esc(r.shelfCount)} SKUs, ${esc(r.clusterCount)} clusters); founding-assisted delivery is labelled where it applies. Prototype, dormant, shim and quantum-named rows have <strong>no checkout</strong> — waitlist/quote only. Machine-readable: <a href="/.well-known/module-registry.json">module-registry.json</a> · <a href="/.well-known/buyable.json">buyable.json (BUYMAP/1.0)</a>.</p>
<h2>Status taxonomy (module census: ${esc(r.moduleTotal)} rows)</h2>
<table><thead><tr><th>Status</th><th>Modules</th><th>Meaning</th><th>Buying path</th></tr></thead><tbody>${taxRows}</tbody></table>
<h2>Live clusters</h2>
<table><thead><tr><th>Cluster</th><th>Status</th><th>SKUs</th><th>Entry offer</th><th>Delivery</th><th>Proof / buy</th></tr></thead><tbody>${clusterRows}</tbody></table>
<h2>All modules</h2>
<p>Completed customer/support modules deliver the shelf and buy through its bundle path — no module is minted as its own SKU. Everything else is waitlist/quote.</p>
<details><summary>Show all ${esc(r.moduleTotal)} module rows</summary>
<table><thead><tr><th>Module</th><th>Status</th><th>Kind</th><th>Reason</th><th>Path</th></tr></thead><tbody>${moduleRows}</tbody></table></details>
<h2>Proof links</h2><ul>${proof}</ul>
<p><a href="/services#unicornModulesMirror">Live modules mirror on Services</a> · Generated ${esc(r.generatedAt)} · Protocol ${esc(r.protocol)}</p>
</main></body></html>`;
}

function llmsLines(domain) {
  const d = String(domain || 'https://zeusai.pro').replace(/\/+$/, '');
  return [
    `- Public module registry (MREG/1.0, honest live/prototype/dormant/shim; checkout only for live canonical shelf rows, waitlist/quote otherwise): ${d}/modules — JSON ${d}/.well-known/module-registry.json`,
    `- Buyable mapping (BUYMAP/1.0, canonical 77-SKU shelf clusters with sample + checkout links): ${d}/.well-known/buyable.json`,
  ];
}

module.exports = { PROTOCOL, TAXONOMY, PROOF_LINKS, TIER1_PROBE, TIER1_EVIDENCE, TIER1_PROBE_WAVE2, TIER1_EVIDENCE_WAVE2, TIER1_PROBE_WAVE3, TIER1_EVIDENCE_WAVE3, classify, registry, pageHtml, llmsLines };
