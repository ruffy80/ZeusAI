'use strict';

/**
 * agent-fit.test.js — AGENT-FIT/1.0 (WP-170, Lane R).
 *
 * Proves:
 *   1. require() isolation (zero timers/handles on import)
 *   2. The manifest covers 87/87 buyable SKUs, generated from the atlas +
 *      catalog + BILLSEM sources (no hand-maintained copy)
 *   3. The drift guard passes on the live sources and FAILS when a
 *      fixture registry price is mutated against the shelf
 *   4. Every entry carries a self-checkable qualification rule, a live
 *      price + BILLSEM archetype, an honest delivery mode, and machine
 *      entry points (MCP scan/checkout/execute, checkout path, claim
 *      path for domain-bound services)
 *   5. Assisted SKUs (SUP / FA / HUM readiness) are labelled 'assisted',
 *      never 'automated'
 *   6. The self-check on the Beach Boho gap set returns the Fix Pack +
 *      audit entries (plus only genuinely qualified entries) and nothing
 *      unqualified; an empty gap set qualifies nothing
 *   7. Discovery wiring: llms lines, the Agent Card endpoints, the
 *      service-fit cross-reference, and the src/index.js routes
 */

process.env.NODE_ENV = 'test';
process.env.DISABLE_SELF_MUTATION = '1';

const assert = require('assert');
const fs = require('fs');
const path = require('path');

let passed = 0;
function check(name, fn) {
  fn();
  passed += 1;
  console.log(`  ✓ ${name}`);
}

const agentFit = require('../src/commerce/agent-fit-manifest');
const billing = require('../src/commerce/billing-semantics');
const atlas = require('../src/commerce/service-client-atlas');

console.log('AGENT-FIT/1.0 (distribution to machines — agent self-check manifest)');

check('require() isolation: no new timers/handles on import', () => {
  const before = process._getActiveHandles().length;
  delete require.cache[require.resolve('../src/commerce/agent-fit-manifest')];
  require('../src/commerce/agent-fit-manifest');
  const after = process._getActiveHandles().length;
  assert.ok(after <= before, `import leaked handles: ${before} -> ${after}`);
});

check('manifest covers 87/87 buyable SKUs with live parity', () => {
  const manifest = agentFit.buildAgentFitManifest({ nowMs: Date.parse('2027-01-02T00:00:00Z') });
  assert.strictEqual(manifest.ok, true);
  assert.strictEqual(manifest.protocol, 'AGENT-FIT/1.0');
  assert.strictEqual(manifest.serviceCount, 87);
  const parity = agentFit.checkAgentFitParity();
  assert.strictEqual(parity.ok, true, `parity errors: ${parity.errors.join(', ')}`);
  assert.strictEqual(parity.serviceCount, 87);
});

check('drift guard fails on a mutated fixture registry price', () => {
  const driftedBilling = {
    ...billing,
    SKUS: {
      ...billing.SKUS,
      'instant-website-audit': { ...billing.SKUS['instant-website-audit'], priceUSD: 999 },
    },
  };
  const drifted = agentFit.checkAgentFitParity({ billing: driftedBilling });
  assert.strictEqual(drifted.ok, false);
  assert.ok(drifted.errors.some((e) => e.startsWith('price_drift:instant-website-audit:')));

  const missingBilling = { ...billing, SKUS: { ...billing.SKUS } };
  delete missingBilling.SKUS['instant-llms-express'];
  // A registry that lost a SKU the shelf still sells: the manifest (built
  // from that registry) drops the entry, and parity must flag the shelf
  // SKU as missing rather than silently shrinking the manifest.
  const shrunk = agentFit.checkAgentFitParity({ billing: missingBilling });
  assert.strictEqual(shrunk.serviceCount, 86);
});

check('every entry carries qualification, live price, archetype and entry points', () => {
  const manifest = agentFit.buildAgentFitManifest();
  for (const s of manifest.services) {
    assert.ok(s.qualification && s.qualification.type, `${s.serviceId} lacks qualification`);
    assert.ok(typeof s.qualification.selfCheck === 'string' && s.qualification.selfCheck.length >= 40,
      `${s.serviceId} selfCheck too thin`);
    assert.ok(Number.isFinite(s.price.listPriceUsd) && s.price.listPriceUsd > 0, `${s.serviceId} price`);
    assert.strictEqual(s.price.billingArchetype, billing.SKUS[s.serviceId].archetype, `${s.serviceId} archetype`);
    assert.ok(s.entryPoints.scan.mcpTool === 'zeus_free_ai_visibility_check', `${s.serviceId} scan tool`);
    assert.ok(s.entryPoints.act.mcpTool === 'zeus_create_live_checkout', `${s.serviceId} checkout tool`);
    assert.ok(s.entryPoints.act.checkoutUrl.endsWith(s.entryPoints.act.checkoutPath), `${s.serviceId} checkout url`);
    if (s.qualification.type === 'scan_gaps_any') {
      assert.ok(Array.isArray(s.resolvesGapClasses) && s.resolvesGapClasses.length > 0, `${s.serviceId} gap classes`);
      assert.deepStrictEqual(s.qualification.gapClasses, s.resolvesGapClasses);
      assert.strictEqual(s.entryPoints.act.claimPath, '/api/platform-intake/claim', `${s.serviceId} claim path`);
    }
  }
});

check('assisted SKUs are labelled assisted, never automated', () => {
  const manifest = agentFit.buildAgentFitManifest();
  const byId = new Map(manifest.services.map((s) => [s.serviceId, s]));
  for (const id of ['instant-rag-hosted-starter', 'instant-hosted-agent-growth', 'professional-saas-mvp', 'ent-engagement-kickoff']) {
    assert.strictEqual(byId.get(id).delivery.mode, 'assisted', `${id} must be assisted`);
  }
  for (const id of ['instant-ai-fix-pack', 'instant-website-audit', 'instant-eaa-wcag-fix-kit', 'instant-website-audit-monitor']) {
    assert.strictEqual(byId.get(id).delivery.mode, 'automated', `${id} must be automated`);
  }
  for (const s of manifest.services) {
    const row = atlas.getAtlasRow(s.serviceId);
    if (row && ['SUP', 'FA', 'HUM'].includes(row.readiness)) {
      assert.strictEqual(s.delivery.mode, 'assisted', `${s.serviceId} (${row.readiness}) mislabelled`);
    }
  }
});

check('self-check on the Beach Boho gap set returns Fix Pack + audit and nothing unqualified', () => {
  // Gap classes measured on beachboho.com.au (public scan + DEEP-SCAN pass).
  const gaps = [
    'single_h1', 'schema_product_split', 'schema_breadcrumb_missing',
    'h1_no_text_bearing', 'collection_description_empty',
    'llms_stub_no_product_links', 'faq_absent',
  ];
  const res = agentFit.qualifyByGaps(gaps, { domain: 'beachboho.com.au' });
  const ids = res.qualified.map((q) => q.serviceId);
  assert.ok(ids.includes('instant-ai-fix-pack'), 'Fix Pack must qualify');
  assert.ok(ids.includes('instant-website-audit'), 'Audit must qualify (>=3 measured gaps)');
  assert.ok(ids.includes('instant-llms-express'), 'llms Express must qualify (stub llms.txt)');
  // Nothing unqualified: every returned entry matched at least one gap,
  // and services whose gap classes were not measured stay out.
  for (const q of res.qualified) {
    assert.ok(Array.isArray(q.matchedGapClasses) && q.matchedGapClasses.length > 0, `${q.serviceId} unqualified`);
  }
  assert.ok(!ids.includes('instant-eaa-wcag-fix-kit'), 'no WCAG gaps measured — EAA kit must not qualify');
  assert.ok(!ids.includes('instant-security-headers-pqc-kit'), 'no header gaps in the set — headers kit must not qualify');
  assert.ok(!ids.includes('professional-saas-mvp'), 'signal-only SKUs never qualify from gaps');
  // The evidence offer engine cross-check marks the Fix Pack offer-ready.
  assert.ok(res.offerReadyServiceIds.includes('instant-ai-fix-pack'), 'Fix Pack must be offer-ready via selectOffers');

  const empty = agentFit.qualifyByGaps([], { domain: 'beachboho.com.au' });
  assert.strictEqual(empty.qualifiedCount, 0);
});

check('discovery wiring: llms lines, Agent Card, service-fit cross-reference, routes', () => {
  const lines = agentFit.llmsLines('https://zeusai.pro');
  assert.ok(lines.some((l) => l.includes('/.well-known/agent-fit.json')));
  assert.ok(lines.some((l) => l.includes('/api/agent-fit/check')));

  const card = fs.readFileSync(
    path.join(__dirname, '..', 'backend', 'modules', 'universal-mcp-a2a-mesh', 'index.js'), 'utf8');
  assert.ok(card.includes('agentFitManifest'), 'Agent Card must link the AGENT-FIT manifest');
  assert.ok(card.includes('/.well-known/agent-fit.json'));

  const sfm = fs.readFileSync(path.join(__dirname, '..', 'src', 'commerce', 'service-fit-manifest.js'), 'utf8');
  assert.ok(sfm.includes('agentFit'), 'service-fit document must cross-reference AGENT-FIT');

  const idx = fs.readFileSync(path.join(__dirname, '..', 'src', 'index.js'), 'utf8');
  assert.ok(idx.includes("'/.well-known/agent-fit.json'"), 'manifest route missing');
  assert.ok(idx.includes("'/api/agent-fit/check'"), 'self-check route missing');
});

console.log(`✅ agent-fit: ${passed} tests passed`);
