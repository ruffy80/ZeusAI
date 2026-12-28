'use strict';

// Anti-duplication PR overlap & multi-agent handoff lane analyzer tests.

process.env.NODE_ENV = 'test';
process.env.DISABLE_SELF_MUTATION = '1';

const assert = require('node:assert/strict');
const guard = require('../backend/lib/agent-pr-guard');

// 1. Disjoint PRs → ok, no overlap
const clean = guard.analyzePrOverlaps({
  currentPr: { number: 10, files: ['UNICORN_FINAL/backend/lib/jws-card-signer.js', 'docs/agents/SHARED_MEMORY.md'] },
  openPrs: [
    { number: 11, title: 'unrelated', files: ['UNICORN_FINAL/src/site/faq.js', 'docs/agents/SHARED_MEMORY.md'] },
  ],
});
assert.equal(clean.ok, true);
assert.equal(clean.hasOverlap, false);
assert.deepEqual(clean.conflicts, []);
assert.ok(clean.handoffLanes.includes('finch'));
assert.ok(clean.handoffLanes.includes('antigravity'));
console.log('PASS [1/4] disjoint PRs ignore shared append-only docs');

// 2. High-risk overlap on package.json / witness / workflows → ok: false, severity: high
const high = guard.analyzePrOverlaps({
  currentPr: { number: 10, files: ['UNICORN_FINAL/package.json', 'UNICORN_FINAL/backend/modules/witness/index.js'] },
  openPrs: [
    { number: 12, title: 'dup witness', files: ['UNICORN_FINAL/backend/modules/witness/index.js'] },
  ],
});
assert.equal(high.ok, false);
assert.equal(high.hasOverlap, true);
assert.equal(high.conflicts[0].severity, 'high');
assert.ok(high.handoffLanes.includes('owner'));
assert.ok(high.handoffLanes.includes('codex'));
console.log('PASS [2/4] high-risk witness/package overlap flagged');

// 3. Self PR excluded from conflict check
const self = guard.analyzePrOverlaps({
  currentPr: { number: 10, files: ['UNICORN_FINAL/package.json'] },
  openPrs: [{ number: 10, title: 'self', files: ['UNICORN_FINAL/package.json'] }],
});
assert.equal(self.hasOverlap, false);
console.log('PASS [3/4] current PR excluded from self-conflict');

// 4. Markdown summary renders cleanly
const md = guard.formatHandoffMarkdown(high, { eventName: 'pull_request', ref: 'feat/test' });
assert.match(md, /Team Handoff Board/);
assert.match(md, /PR #12/);
assert.match(md, /dup witness/);
console.log('PASS [4/4] Markdown handoff summary formatted');

console.log('ALL agent-pr-guard TESTS PASSED');
