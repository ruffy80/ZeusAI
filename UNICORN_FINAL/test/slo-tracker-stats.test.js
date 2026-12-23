// slo-tracker-stats.test.js — regression guard for the single-pass
// _summarize() refactor in backend/modules/slo-tracker.js (auto-evolve
// proposal, [needs-review]). Verifies the public stats contract is
// byte-for-byte equivalent to the pre-refactor semantics:
//   p99 = sorted[floor(n*0.99)] (nearest-rank, clamps to max)
//   errorRate / budgetRemaining rounding, healthy rule, empty-route shape.
'use strict';
const assert = require('assert');
const { SLOTracker } = require('../backend/modules/slo-tracker');

let passed = 0;
function check(name, fn) { fn(); passed++; console.log('ok -', name); }

check('empty route stats keep legacy shape (no thresholds key)', () => {
  const t = new SLOTracker();
  const s = t.getRouteStats('GET /nope');
  assert.deepStrictEqual(s, { route: 'GET /nope', p99: 0, errorRate: 0, budgetRemaining: 0.001, healthy: true, sampleCount: 0 });
  assert.strictEqual(t.getP99('GET /nope'), 0);
  assert.strictEqual(t.getErrorBudgetRemaining('GET /nope'), 0.001);
  assert.strictEqual(t.isHealthy('GET /nope'), true);
});

check('uniform fast samples: p99 equals the value, healthy', () => {
  const t = new SLOTracker();
  for (let i = 0; i < 100; i++) t.record('GET /api/catalog', 10, false);
  const s = t.getRouteStats('GET /api/catalog');
  assert.strictEqual(s.p99, 10);
  assert.strictEqual(s.sampleCount, 100);
  assert.strictEqual(s.errorRate, 0);
  assert.strictEqual(s.budgetRemaining, 0.001);
  assert.strictEqual(s.healthy, true);
  assert.deepStrictEqual(s.thresholds, { p99Ms: 500, errorBudget: 0.001, windowMs: 300000 });
});

check('one slow sample in 100 dominates nearest-rank p99 (documented artifact)', () => {
  const t = new SLOTracker();
  for (let i = 0; i < 99; i++) t.record('GET /api/pricing/live', 9, false);
  t.record('GET /api/pricing/live', 2300, false);
  const s = t.getRouteStats('GET /api/pricing/live');
  assert.strictEqual(s.p99, 2300);
  assert.strictEqual(s.healthy, false);
});

check('error budget: 1 error in 10 samples exhausts the 0.1% budget', () => {
  const t = new SLOTracker();
  for (let i = 0; i < 9; i++) t.record('GET /api/x', 5, false);
  t.record('GET /api/x', 5, true);
  const s = t.getRouteStats('GET /api/x');
  assert.strictEqual(s.errorRate, 0.1);
  assert.strictEqual(s.budgetRemaining, 0);
  assert.strictEqual(s.healthy, false);
  assert.strictEqual(t.isHealthy('GET /api/x'), false);
});

check('getAllStats still exposes every recorded route', () => {
  const t = new SLOTracker();
  t.record('GET /a', 1, false);
  t.record('GET /b', 2, false);
  assert.deepStrictEqual(t.getAllRoutes().sort(), ['GET /a', 'GET /b']);
  assert.strictEqual(t.getAllStats().length, 2);
  assert.strictEqual(t.isHealthy('all'), true);
});

console.log(`slo-tracker-stats: ${passed} checks passed`);
