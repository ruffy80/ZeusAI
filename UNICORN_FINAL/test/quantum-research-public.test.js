'use strict';
/** QRES/1.0 — quantum research honesty: classical simulation only,
 * deterministic hashed fixtures, baseline on same fixtures, no
 * hardware/speedup claim, prototype waitlist/quote, never checkout. */
process.env.NODE_ENV = 'test';
process.env.DISABLE_SELF_MUTATION = '1';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const q = require('../src/site/quantum-research-public');
let passed = 0;
function check(name, fn) {
  try { fn(); console.log('✓', name); passed += 1; }
  catch (e) { console.error('✗', name); console.error((e && e.stack) || e); process.exit(1); }
}
const r = q.report();
check('labelled simulation, not hardware, no speedup, no checkout', () => {
  assert.strictEqual(r.protocol, 'QRES/1.0');
  assert.strictEqual(r.status, 'prototype');
  assert.strictEqual(r.stage, 'research');
  assert.strictEqual(r.honesty.quantumHardware, false);
  assert.strictEqual(r.honesty.quantumChannel, false);
  assert.strictEqual(r.honesty.entanglement, false);
  assert.strictEqual(r.honesty.speedupClaimed, false);
  assert.strictEqual(r.honesty.speedupMeasured, false);
  assert.strictEqual(r.honesty.checkout, false);
  assert.strictEqual(r.checkoutHref, null);
  assert.strictEqual(r.waitlistHref, '/enterprise#enterprise-contact');
});
check('experiment deterministic: hashes re-derive and match pinned values', () => {
  const again = q.runExperiment();
  assert.strictEqual(again.fixtureHash, r.experiment.fixtureHash);
  assert.strictEqual(again.resultHash, r.experiment.resultHash);
  assert.strictEqual(r.experiment.fixtureHash, '685e422710ade7da12382788bb20761c266affaaacc2c56498e48da067ecec42');
  assert.strictEqual(r.experiment.resultHash, '150bf6b88536f1ce2139a62eb19e2836a67e9a343d3488e0d29267d5e3961601');
  assert.deepStrictEqual(again.results, r.experiment.results);
});
check('simulation measured honestly vs classical baseline, same fixtures', () => {
  assert.strictEqual(r.experiment.results.length, 4);
  for (const x of r.experiment.results) {
    assert.strictEqual(x.simulation.kind, 'classical-statevector-simulation', x.fixtureId);
    assert.strictEqual(x.simulation.quantumHardware, false, x.fixtureId);
    assert.ok(x.simulation.successProbability > 0.95, x.fixtureId + ' p=' + x.simulation.successProbability);
    assert.ok(Math.abs(x.simulation.statevectorNorm - 1) < 1e-9, x.fixtureId);
    // Simulation cost is counted and exceeds the query count: no speedup.
    assert.strictEqual(x.simulation.classicalAmplitudeUpdates, x.simulation.oracleQueries * x.n, x.fixtureId);
    assert.ok(x.simulation.classicalAmplitudeUpdates > x.classicalBaseline.worstCaseQueries, x.fixtureId);
    assert.strictEqual(x.classicalBaseline.queriesForThisFixture, x.marked + 1, x.fixtureId);
    assert.strictEqual(x.classicalBaseline.expectedQueries, (x.n + 1) / 2, x.fixtureId);
    assert.ok(/no speedup is claimed/.test(x.interpretation), x.fixtureId);
  }
});
check('module inventory: 15 quantum-named modules, all prototype, no checkout', () => {
  assert.strictEqual(r.moduleCount, 15);
  assert.strictEqual(r.moduleInventory.length, 15);
  const realities = new Set(r.moduleInventory.map((m) => m.reality));
  for (const k of ['classical-simulation', 'classical-crypto', 'simulation', 'alias', 'prototype-stub']) assert.ok(realities.has(k), k);
  for (const m of r.moduleInventory) {
    assert.ok(/quantum/i.test(m.path), m.path);
    assert.strictEqual(m.status, 'prototype', m.path);
    assert.strictEqual(m.checkoutHref, null, m.path);
    assert.strictEqual(m.quoteHref, '/enterprise#enterprise-contact', m.path);
  }
});
check('page + wiring: /quantum, well-known JSON, sitemap, llms, registry link', () => {
  const html = q.pageHtml();
  assert.ok(html.includes('classical simulation'));
  assert.ok(html.includes('No quantum hardware'));
  assert.ok(html.includes('no speedup is claimed or measured'));
  assert.ok(html.includes('/.well-known/quantum-research.json'));
  assert.ok(!html.includes('/checkout/'), 'quantum page must not link checkout');
  const root = path.join(__dirname, '..');
  const index = fs.readFileSync(path.join(root, 'src/index.js'), 'utf8');
  assert.ok(index.includes("'/.well-known/quantum-research.json'"));
  assert.ok(index.includes("urlPath === '/quantum'"));
  assert.ok(index.includes('quantum-research-public'));
  const sitemap = fs.readFileSync(path.join(root, 'src/seo/sitemap-helpers.js'), 'utf8');
  assert.ok(sitemap.includes("path: '/quantum'"));
  const registry = fs.readFileSync(path.join(root, 'src/site/module-registry-public.js'), 'utf8');
  assert.ok(registry.includes('/quantum'));
  const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
  assert.ok(String(pkg.scripts['test:chain']).includes('quantum-research-public.test.js'));
  assert.ok(q.llmsLines('https://zeusai.pro').join('\n').includes('NOT quantum hardware'));
});
console.log(`✅ quantum-research-public: ${passed} tests passed`);
