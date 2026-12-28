'use strict';

// WP-072 (Monitor $49/mo honest dated comparison) &
// WP-095 (free scan -> paid Fix + Signed Proof differentiation).
process.env.DISABLE_SELF_MUTATION = '1';

const assert = require('assert');
const R = require('../src/site/rearrangement');

const shell = (route) => {
  const html = '<!doctype html><html><head><title>t</title></head><body><main><h1>h</h1></main></body></html>';
  return R.transformHtml(html, { route, shelfCount: 78 });
};

// 1. WP-072 appears on /pricing and /services/instant-website-audit-monitor, idempotent
for (const route of ['/pricing', '/services/instant-website-audit-monitor']) {
  const once = shell(route);
  assert.ok(once.includes('id="monitorCompareWp072"'), `${route}: missing WP-072 block`);
  assert.ok(once.includes('2026-12-26'), `${route}: must carry snapshot check date`);
  assert.ok(once.includes('citations: not measured yet'), `${route}: must disclose citations honestly`);
  assert.ok(once.includes('$89/mo') && once.includes('$95/mo') && once.includes('$99/mo'), `${route}: must include verified competitor anchors`);
  assert.ok(!/guarantee[ds]?\s+(?:ai\s+)?citations?/i.test(once), `${route}: must not guarantee citations`);
  const twice = R.transformHtml(once, { route, shelfCount: 78 });
  assert.strictEqual(twice, once, `${route}: transformHtml must be idempotent`);
}

// 2. WP-095 appears on /tools/ai-readiness-audit and /services/instant-website-audit, idempotent
for (const route of ['/tools/ai-readiness-audit', '/services/instant-website-audit']) {
  const once = shell(route);
  assert.ok(once.includes('id="freeFunnelDiffWp095"'), `${route}: missing WP-095 block`);
  assert.ok(once.includes('You pay for the fix and signed proof'), `${route}: must differentiate on fix + proof`);
  assert.ok(once.includes('does not guarantee AI citations'), `${route}: must pass honesty framing`);
  assert.ok(once.includes('$149–$499/mo'), `${route}: must preserve retainer ladder`);
  const twice = R.transformHtml(once, { route, shelfCount: 78 });
  assert.strictEqual(twice, once, `${route}: transformHtml must be idempotent`);
}

// 3. Does not leak onto unrelated route (/refund)
const refund = shell('/refund');
assert.ok(!refund.includes('id="monitorCompareWp072"'));
assert.ok(!refund.includes('id="freeFunnelDiffWp095"'));

console.log('wp095-wp072-conversion OK: honest comparison, differentiation & idempotency verified');
