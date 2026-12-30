'use strict';
/** MREG/1.0 — public registry: live clusters buy via canonical checkout,
 * prototype/dormant/shim/quantum rows never get a checkout. */
process.env.NODE_ENV = 'test';
process.env.DISABLE_SELF_MUTATION = '1';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const reg = require('../src/site/module-registry-public');
let passed = 0;
function check(name, fn) {
  try { fn(); console.log('✓', name); passed += 1; }
  catch (e) { console.error('✗', name); console.error((e && e.stack) || e); process.exit(1); }
}
const r = reg.registry();
check('registry derives from canonical 87 shelf, invents nothing', () => {
  assert.strictEqual(r.protocol, 'MREG/1.0');
  assert.strictEqual(r.shelfCount, 87);
  assert.strictEqual(r.buyableCount, 87);
  assert.strictEqual(r.inventsSkus, false);
  assert.strictEqual(r.inventsPrices, false);
  assert.ok(r.clusterCount >= 10);
  assert.strictEqual(r.clusters.reduce((a, c) => a + c.skuCount, 0), 87);
});
check('every live cluster/SKU has canonical checkout + sample proof', () => {
  for (const c of r.clusters) {
    assert.strictEqual(c.status, 'live', c.id);
    assert.strictEqual(c.bundleCheckoutHref, '/checkout/?plan=' + encodeURIComponent(c.entrySku), c.id);
    assert.ok(/^\/samples/.test(c.sampleHref), c.id);
    assert.ok(c.deliveryLabel, c.id);
  }
  for (const s of r.skus) {
    assert.strictEqual(s.status, 'live', s.sku);
    assert.strictEqual(s.checkoutHref, '/checkout/?plan=' + encodeURIComponent(s.checkoutPlan || s.sku), s.sku); // WP-113: plan-fulfilled SKUs link their checkout plan
  }
});
check('taxonomy is complete and counts add up', () => {
  for (const k of ['live', 'prototype', 'dormant', 'shim']) assert.ok(r.taxonomy[k], k);
  const sum = Object.values(r.moduleCounts).reduce((a, b) => a + b, 0);
  assert.strictEqual(sum, r.moduleTotal);
  assert.ok(r.moduleTotal > 600, 'census rows ' + r.moduleTotal);
  assert.ok(r.moduleCounts.shim >= 144, 'adaptive+engine shims ' + r.moduleCounts.shim);
});
check('non-live modules have no checkout, only waitlist/quote', () => {
  for (const m of r.modules) {
    assert.strictEqual(m.checkoutHref, null, m.id);
    if (m.status !== 'live') {
      assert.strictEqual(m.buyableVia, null, m.id);
      assert.strictEqual(m.quoteHref, '/enterprise#enterprise-contact', m.id);
    }
    if (/quantum/i.test(m.id)) assert.strictEqual(m.status, 'prototype', m.id);
    else if (m.kind === 'alias' || m.kind === 'virtual') assert.strictEqual(m.status, 'shim', m.id);
  }
  for (const q of r.quoteOnly) assert.strictEqual(q.checkoutHref, null, q.id);
  assert.strictEqual(reg.classify({ id: 'quantumVault', kind: 'file' }).status, 'prototype');
  assert.strictEqual(reg.classify({ id: 'AdaptiveModule01', kind: 'virtual' }).status, 'shim');
  assert.strictEqual(reg.classify({ id: 'gone', kind: 'absent' }).status, 'dormant');
});
check('page + wiring: /modules, well-known JSON, buyable routeHandler, sitemap, llms', () => {
  const html = reg.pageHtml();
  assert.ok(html.includes('Module registry'));
  assert.ok(html.includes('/.well-known/buyable.json'));
  assert.ok(html.includes('Waitlist / quote'));
  assert.ok(html.includes('/checkout/?plan=instant-website-audit'));
  const root = path.join(__dirname, '..');
  const index = fs.readFileSync(path.join(root, 'src/index.js'), 'utf8');
  assert.ok(index.includes("'/.well-known/module-registry.json'"));
  assert.ok(index.includes("'/.well-known/buyable.json'"));
  assert.ok(index.includes('buyable-mapping').valueOf() && index.includes('routeHandler'));
  assert.ok(index.includes('module-registry-public'));
  const sitemap = fs.readFileSync(path.join(root, 'src/seo/sitemap-helpers.js'), 'utf8');
  assert.ok(sitemap.includes("path: '/modules'"));
  const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
  assert.ok(String(pkg.scripts['test:chain']).includes('module-registry-public.test.js'));
  assert.ok(reg.llmsLines('https://zeusai.pro').join('\n').includes('/.well-known/module-registry.json'));
});
check('wave 1 tier-1 promotions: 45 PASS-F modules prototype with evidence, none live', () => {
  assert.strictEqual(Object.keys(reg.TIER1_EVIDENCE).length, 45);
  const t1 = r.modules.filter((m) => m.reason === 'tier1_functional_probe_pass_2026-12-24');
  assert.strictEqual(t1.length, 45, 'tier1 rows ' + t1.length);
  for (const m of t1) {
    assert.strictEqual(m.status, 'prototype', m.path);
    assert.strictEqual(m.checkoutHref, null, m.path);
    assert.strictEqual(m.buyableVia, null, m.path);
    assert.ok(m.evidence && m.evidence.tier === 1 && m.evidence.grade === 'PASS-F'
      && m.evidence.date === '2026-12-24' && m.evidence.probe === 'wave1-cluster-a-g-probe-2026-12-24.json', m.path);
  }
  assert.strictEqual(r.moduleCounts.prototype, 127, 'prototype ' + r.moduleCounts.prototype);
  assert.strictEqual(r.moduleCounts.dormant, 460, 'dormant ' + r.moduleCounts.dormant);
  assert.strictEqual(r.moduleCounts.live, 2, 'live ' + r.moduleCounts.live);
  // mechanism: file rows promote, alias rows never do, unproven files stay dormant
  assert.strictEqual(reg.classify({ id: 'analyzer', path: 'score/analyzer.js', kind: 'file' }).status, 'prototype');
  assert.strictEqual(reg.classify({ id: 'analyzer', path: 'score/analyzer.js', kind: 'alias' }).status, 'shim');
  assert.strictEqual(reg.classify({ id: 'snmBridge', path: 'score/snmBridge.js', kind: 'file' }).status, 'dormant');
});
check('wave 2 tier-1 promotions: 27 PASS-F cluster B modules prototype with evidence, none live; witness/index stays unpromoted', () => {
  assert.strictEqual(Object.keys(reg.TIER1_EVIDENCE_WAVE2).length, 27);
  const t2 = r.modules.filter((m) => m.reason === 'tier1_functional_probe_pass_2026-12-25');
  assert.strictEqual(t2.length, 27, 'tier1 wave2 rows ' + t2.length);
  for (const m of t2) {
    assert.strictEqual(m.status, 'prototype', m.path);
    assert.strictEqual(m.checkoutHref, null, m.path);
    assert.strictEqual(m.buyableVia, null, m.path);
    assert.ok(m.evidence && m.evidence.tier === 1 && m.evidence.grade === 'PASS-F'
      && m.evidence.cluster === 'B'
      && m.evidence.date === '2026-12-25' && m.evidence.probe === 'wave2-cluster-b-reprobe-2026-12-25.json', m.path);
  }
  // witness/index.js re-probe stayed PASS-P (its own testEmptyState() returns
  // false — render empty-state copy mismatch): not promoted, stays dormant.
  assert.strictEqual(reg.classify({ id: 'index', path: 'witness/index.js', kind: 'file' }).status, 'dormant');
  assert.strictEqual(reg.classify({ id: 'signer', path: 'witness/signer.js', kind: 'file' }).status, 'prototype');
  assert.strictEqual(reg.classify({ id: 'signer', path: 'witness/signer.js', kind: 'alias' }).status, 'shim');
});
check('wave 3 tier-1 promotions: 40 PASS-F cluster E modules prototype with evidence, none live; FAIL-F and PASS-P stays unpromoted', () => {
  assert.strictEqual(Object.keys(reg.TIER1_EVIDENCE_WAVE3).length, 40);
  const t3 = r.modules.filter((m) => m.reason === 'tier1_functional_probe_pass_2026-12-26');
  assert.strictEqual(t3.length, 40, 'tier1 wave3 rows ' + t3.length);
  for (const m of t3) {
    assert.strictEqual(m.status, 'prototype', m.path);
    assert.strictEqual(m.checkoutHref, null, m.path);
    assert.strictEqual(m.buyableVia, null, m.path);
    assert.ok(m.evidence && m.evidence.tier === 1 && m.evidence.grade === 'PASS-F'
      && m.evidence.cluster === 'E'
      && m.evidence.date === '2026-12-26' && m.evidence.probe === 'wave3-cluster-e-reprobe-2026-12-26.json', m.path);
  }
  // The 3 FAIL-F modules (repair issues #1290/#1291/#1292) stay dormant.
  assert.strictEqual(reg.classify({ id: 'ai-smart-cache', path: 'ai-smart-cache.js', kind: 'file' }).status, 'dormant');
  assert.strictEqual(reg.classify({ id: 'llamaBridge', path: 'llamaBridge.js', kind: 'file' }).status, 'dormant');
  assert.strictEqual(reg.classify({ id: 'multi-model-router', path: 'multi-model-router.js', kind: 'file' }).status, 'dormant');
  // PASS-P modules stay dormant (provider-gated, spec stubs, static/fabricated outputs).
  assert.strictEqual(reg.classify({ id: 'index', path: 'universal-ai-connector/index.js', kind: 'file' }).status, 'dormant');
  assert.strictEqual(reg.classify({ id: 'aiOpenAi', path: 'ai_future_innovations/aiOpenAi.js', kind: 'file' }).status, 'dormant');
  // PASS-F but not promotable: fulfillment-ai-os census row is duty
  // 'customer', which the Tier-1 branches exclude — stays dormant.
  assert.strictEqual(reg.classify({ id: 'fulfillment-ai-os', path: 'fulfillment-ai-os.js', kind: 'file', duty: 'customer', registered: false }).status, 'dormant');
  // Mechanism still holds for wave 3: file rows promote, alias rows never do.
  assert.strictEqual(reg.classify({ id: 'unicornBrain', path: 'unicornBrain.js', kind: 'file' }).status, 'prototype');
  assert.strictEqual(reg.classify({ id: 'unicornBrain', path: 'unicornBrain.js', kind: 'alias' }).status, 'shim');
});
console.log(`✅ module-registry-public: ${passed} tests passed`);
