'use strict';

/**
 * BUYMAP/1.0 — every canonical shelf SKU (81) maps to a cluster with a
 * price at/above its pricing-floors floor, a resolvable sample link
 * pattern, and its own checkout link; completed modules buy through
 * the shelf bundle; prototypes/shims/quantum get no checkout.
 */

process.env.NODE_ENV = 'test';
process.env.DISABLE_SELF_MUTATION = '1';
process.env.UNICORN_RUNTIME_PROFILE = 'stable';

const assert = require('assert');
const fs = require('fs');
const path = require('path');

const mapping = require('../src/commerce/buyable-mapping');
const floors = require('../src/commerce/pricing-floors');
const samples = require('../src/commerce/public-samples');

let passed = 0;
function check(name, fn) {
  try {
    fn();
    console.log('✓', name);
    passed += 1;
  } catch (e) {
    console.error('✗', name);
    console.error((e && e.stack) || e);
    process.exit(1);
  }
}

const data = mapping.sheet();

check('canonical shelf is 87 SKUs and every one is mapped buyable', () => {
  assert.strictEqual(data.protocol, 'BUYMAP/1.0');
  assert.strictEqual(data.inventsSkus, false);
  assert.strictEqual(data.shelfCount, 87, `shelfCount=${data.shelfCount}`);
  assert.strictEqual(data.buyableCount, 87, `buyableCount=${data.buyableCount}`);
  assert.strictEqual(new Set(data.skus.map((r) => r.sku)).size, 87);
  for (const row of data.skus) assert.ok(row.cluster, `${row.sku} unmapped`);
  const clustered = data.clusters.reduce((acc, c) => acc + c.skuCount, 0);
  assert.strictEqual(clustered, 87);
  for (const cluster of data.clusters) {
    assert.ok(cluster.entrySku, cluster.id);
    assert.strictEqual(cluster.bundleCheckoutHref, '/checkout/?plan=' + encodeURIComponent(cluster.entrySku));
  }
});

check('every price and BTC payable price is at or above its floor', () => {
  for (const row of data.skus) {
    const floor = floors.floorFor({ id: row.sku, billing: row.billing, tier: row.tier }, row.listPriceUsd);
    assert.strictEqual(row.priceFloorUsd, floor, row.sku);
    assert.ok(row.priceUsd + 0.001 >= floor, `${row.sku} price ${row.priceUsd} < floor ${floor}`);
    assert.ok(row.btcPayableAfterFloorUsd + 0.001 >= floor, `${row.sku} BTC payable ${row.btcPayableAfterFloorUsd} < floor ${floor}`);
  }
  const hero = mapping.forSku('instant-website-audit');
  assert.strictEqual(hero.priceFloorUsd, 39);
  assert.strictEqual(hero.listPriceUsd, 49);
  assert.ok(hero.priceUsd >= hero.priceFloorUsd);
});

check('sample and checkout links resolve by pattern for every SKU', () => {
  const sampleIds = new Set(samples.SAMPLES.map((s) => s.id));
  for (const row of data.skus) {
    assert.ok(/^\/samples(\/[a-z0-9-]+)?$/.test(row.sampleHref), `${row.sku} sample ${row.sampleHref}`);
    if (row.sampleKind === 'category') {
      assert.ok(sampleIds.has(row.sampleCategory), `${row.sku} category ${row.sampleCategory}`);
      assert.strictEqual(row.sampleHref, '/samples/' + row.sampleCategory);
      const sample = samples.getSample(row.sampleCategory);
      assert.ok(sample && sample.text.length > 0, `${row.sku} sample file missing`);
    } else {
      assert.strictEqual(row.sampleHref, '/samples', row.sku);
    }
    assert.strictEqual(row.checkoutHref, '/checkout/?plan=' + encodeURIComponent(row.checkoutPlan || row.sku), row.sku); // WP-113: plan-fulfilled SKUs link their checkout plan
    assert.strictEqual(row.serviceHref, '/services/' + encodeURIComponent(row.sku), row.sku);
    assert.strictEqual(row.quoteHref, null, row.sku);
  }
});

check('founding-assisted label is present where delivery is manual', () => {
  for (const sku of [
    'instant-website-audit-monitor',
    'instant-agency-audit-5',
    'instant-dfy-fix-starter',
    'instant-citation-monitor-starter',
    'instant-hosted-agent-starter',
    'instant-rag-hosted-starter',
    'instant-brand-monitor-starter',
    'instant-mcp-credits-starter',
    'professional-ai-chatbot',
    'ent-engagement-kickoff',
    'dropship-listing-desk',
  ]) {
    const row = mapping.forSku(sku);
    assert.ok(row, sku);
    assert.strictEqual(row.foundingAssisted, true, sku);
    assert.ok(/founding-assisted/i.test(row.deliveryLabel), sku);
  }
  for (const row of data.skus) assert.ok(row.deliveryLabel, row.sku);
});

check('completed modules get a bundle path, never their own SKU', () => {
  assert.ok(data.completedModules.length >= 14);
  for (const row of data.completedModules) {
    assert.strictEqual(row.status, 'completed', row.path);
    assert.strictEqual(row.checkoutHref, null, row.path);
    assert.ok(row.buyableVia && row.buyableVia.href === '/services', row.path);
    assert.ok(/^\/checkout\/\?plan=/.test(row.buyableVia.checkoutHref), row.path);
    assert.ok(/^\/samples/.test(row.buyableVia.sampleHref), row.path);
  }
});

check('prototypes, shims, dormant and quantum rows have no checkout', () => {
  const cases = [
    { id: 'quantumVault', path: 'quantumVault.js', kind: 'file', registered: true },
    { id: 'QuantumInternetProtocol', path: 'QuantumInternetProtocol.js', kind: 'file', registered: true },
    { id: 'some-shim', path: 'some-shim.js', kind: 'alias', registered: true },
    { id: 'AdaptivePool#01', path: 'adaptiveEnginePool.js', kind: 'virtual', registered: true },
    { id: 'absent-name', path: null, kind: 'absent', registered: true },
    { id: 'unfinished', path: 'unfinished.js', kind: 'file', registered: true, placeholder: true },
    { id: 'unregistered', path: 'unregistered.js', kind: 'file', registered: false },
  ];
  for (const input of cases) {
    const row = mapping.classifyModule(input);
    assert.strictEqual(row.status, 'waitlist_quote', input.id);
    assert.strictEqual(row.checkoutHref, null, input.id);
    assert.strictEqual(row.buyableVia, null, input.id);
    assert.strictEqual(row.quoteHref, '/enterprise#enterprise-contact', input.id);
  }
  const organ = mapping.classifyModule({ id: 'integrated-autonomy-kernel', path: 'integrated-autonomy-kernel.js', kind: 'file', registered: true });
  assert.strictEqual(organ.status, 'internal_organ_not_sold');
  assert.strictEqual(organ.checkoutHref, null);
  const done = mapping.classifyModule({ id: 'fulfillment-ai-os', path: 'fulfillment-ai-os.js', kind: 'file', registered: true });
  assert.strictEqual(done.status, 'completed');
  assert.strictEqual(done.checkoutHref, null);
  assert.ok(done.buyableVia.checkoutHref.startsWith('/checkout/?plan='));
});

check('contract figures and free tools are quote/free only', () => {
  assert.ok(data.quoteOnly.length >= 9);
  for (const row of data.quoteOnly) assert.strictEqual(row.checkoutHref, null, row.id);
  const license = data.quoteOnly.find((r) => r.id === 'ent-platform-license');
  assert.ok(license && license.status === 'quote_only');
  assert.strictEqual(license.buyableVia.entrySku, 'ent-engagement-kickoff');
});

check('audit passes and the test is wired into the CI chain', () => {
  const report = mapping.audit();
  assert.deepStrictEqual(report.failures, []);
  assert.strictEqual(report.ok, true);
  assert.strictEqual(report.shelfCount, 87);
  const pkg = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'package.json'), 'utf8'));
  assert.ok(String(pkg.scripts['test:chain']).includes('buyable-mapping.test.js'));
});

console.log(`\n✅ buyable-mapping: ${passed} tests passed`);
process.exit(0);
