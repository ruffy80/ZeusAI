'use strict';
/** LRB/1.0 — reproducible fixture benchmark, no provider, no savings. */
process.env.NODE_ENV = 'test';
process.env.DISABLE_SELF_MUTATION = '1';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const b = require('../src/site/llm-routing-benchmark-public');
let passed = 0;
function check(name, fn) {
  try { fn(); console.log('✓', name); passed += 1; }
  catch (e) { console.error('✗', name); console.error((e && e.stack) || e); process.exit(1); }
}
const r = b.report();
check('honest fixture benchmark: no provider, no savings, no ranking claim', () => {
  assert.strictEqual(r.protocol, 'LRB/1.0');
  assert.strictEqual(r.providerCalled, false);
  assert.strictEqual(r.savingsClaim, null);
  assert.strictEqual(r.savingsBasis, 'not_measured_fixture_only');
  assert.strictEqual(r.honesty.liveProviderCalled, false);
  assert.strictEqual(r.honesty.latencyMeasured, false);
  assert.strictEqual(r.honesty.savingsClaimed, false);
  assert.strictEqual(r.honesty.providerRankingClaimed, false);
});
check('reproducible: identical fixtures, identical hash/scoreboard/winner', () => {
  const again = b.report();
  assert.strictEqual(again.fixtureHash, r.fixtureHash);
  assert.deepStrictEqual(again.scoreboard, r.scoreboard);
  assert.deepStrictEqual(again.winner, r.winner);
  assert.ok(/^[0-9a-f]{64}$/.test(r.fixtureHash));
  assert.strictEqual(r.fixtures.length, 4);
  assert.strictEqual(r.scoreboard.length, 4);
  assert.strictEqual(r.winner.provider, r.scoreboard[0].provider);
  // scoreboard sorted by score desc
  for (let i = 1; i < r.scoreboard.length; i += 1) {
    assert.ok(r.scoreboard[i - 1].score >= r.scoreboard[i].score);
  }
});
check('page + wiring: route, sitemap, registry, llms, test chain', () => {
  const html = b.pageHtml();
  assert.ok(html.includes('no savings claim'));
  assert.ok(html.includes('No provider was called'));
  assert.ok(html.includes('/.well-known/llm-routing-benchmark.json'));
  assert.ok(html.includes(r.fixtureHash));
  const root = path.join(__dirname, '..');
  const index = fs.readFileSync(path.join(root, 'src/index.js'), 'utf8');
  assert.ok(index.includes("'/.well-known/llm-routing-benchmark.json'"));
  assert.ok(index.includes("urlPath === '/llm-routing-benchmark'"));
  assert.ok(index.includes('llm-routing-benchmark-public'));
  const sitemap = fs.readFileSync(path.join(root, 'src/seo/sitemap-helpers.js'), 'utf8');
  assert.ok(sitemap.includes("path: '/llm-routing-benchmark'"));
  const registry = fs.readFileSync(path.join(root, 'src/site/module-registry-public.js'), 'utf8');
  assert.ok(registry.includes('/llm-routing-benchmark'));
  const sov = fs.readFileSync(path.join(root, 'src/site/sovereign-extensions.js'), 'utf8');
  assert.ok(sov.includes("require('./llm-routing-benchmark-public').llmsLines"));
  const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
  assert.ok(String(pkg.scripts['test:chain']).includes('llm-routing-benchmark-public.test.js'));
  assert.ok(b.llmsLines('https://zeusai.pro').join('\n').includes('NO savings claim'));
});
console.log(`✅ llm-routing-benchmark-public: ${passed} tests passed`);
