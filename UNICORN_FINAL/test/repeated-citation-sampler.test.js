'use strict';

process.env.NODE_ENV = 'test';
process.env.DISABLE_SELF_MUTATION = '1';

const assert = require('assert');
const {
  summarizeSamples,
  compareDistributions,
  wilsonInterval95,
} = require('../backend/lib/repeated-citation-sampler');

let passed = 0;
function check(name, fn) {
  fn();
  passed += 1;
  console.log('✓', name);
}

check('flags fewer than 3 runs as insufficient_runs (never reports noise as fact)', () => {
  const s = summarizeSamples([{ hit: true }, { hit: false }]);
  assert.strictEqual(s.sufficient, false);
  assert.strictEqual(s.consistency, 'insufficient_runs');
  assert.strictEqual(s.distribution, '1/2');
  assert.strictEqual(s.hits, 1);
  assert.strictEqual(s.misses, 1);
});

check('classifies always_cited, intermittent, and never_cited at >= 3 runs', () => {
  assert.strictEqual(summarizeSamples([{ hit: true }, { hit: true }, { hit: true }]).consistency, 'always_cited');
  assert.strictEqual(summarizeSamples([{ hit: true }, { hit: false }, { hit: true }]).consistency, 'intermittent');
  assert.strictEqual(summarizeSamples([{ hit: false }, { hit: false }, { hit: false }]).consistency, 'never_cited');
});

check('wilsonInterval95 returns valid bounded probabilities', () => {
  assert.deepStrictEqual(wilsonInterval95(0, 0), { low: null, high: null });
  const ci = wilsonInterval95(3, 3);
  assert.ok(ci.low > 0.4 && ci.low < 0.6, JSON.stringify(ci));
  assert.strictEqual(ci.high, 1);
});

check('compareDistributions stays conservative when CIs overlap or samples < 3', () => {
  const tooSmall = compareDistributions([{ hit: false }], [{ hit: true }]);
  assert.strictEqual(tooSmall.status, 'insufficient_samples');
  assert.strictEqual(tooSmall.deltaHitRate, null);

  const noisy = compareDistributions(
    [{ hit: false }, { hit: false }, { hit: true }],
    [{ hit: true }, { hit: true }, { hit: false }]
  );
  assert.strictEqual(noisy.status, 'no_significant_change');

  const clearGain = compareDistributions(
    Array.from({ length: 10 }, () => ({ hit: false })),
    Array.from({ length: 10 }, () => ({ hit: true }))
  );
  assert.strictEqual(clearGain.status, 'improved');
  assert.strictEqual(clearGain.deltaHitRate, 1);

  const clearDrop = compareDistributions(
    Array.from({ length: 10 }, () => ({ hit: true })),
    Array.from({ length: 10 }, () => ({ hit: false }))
  );
  assert.strictEqual(clearDrop.status, 'regressed');
  assert.strictEqual(clearDrop.deltaHitRate, -1);
});

console.log(`\n✅ repeated-citation-sampler: ${passed} tests passed`);
