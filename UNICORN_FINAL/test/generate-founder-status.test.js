'use strict';

const assert = require('assert');
const { summarizeWorkPlan, collectSnapshot, renderMarkdown } = require('../scripts/generate-founder-status');

// 1. summarizeWorkPlan counts accurately
const wp = summarizeWorkPlan([
  '| WP-001 | DONE 2026-12-26 | Finch | x |',
  '| WP-002 | IN PROGRESS | Codex | y |',
  '| WP-003 | PARKED | Ionut | z |',
  '| WP-004 | READY — landed (#123) | Finch | w |',
  '| WP-005 | READY | Finch | q |',
].join('\n'));
assert.deepStrictEqual(wp, { total: 5, DONE: 1, IN_PROGRESS: 1, PARKED: 1, LANDED_PENDING_VERIFY: 1, READY: 1 });

// 2. Live snapshot returns real verified repo counts with zero invented revenue
const snap = collectSnapshot();
assert.ok(snap.shelfCount >= 70, `expected >= 70 SKUs, got ${snap.shelfCount}`);
assert.strictEqual(snap.moduleTotal, 926);
assert.strictEqual(snap.mcp.tools, 28);
assert.ok(snap.testChainCount >= 390);
assert.strictEqual(snap.ledger, null);

const mdNoLedger = renderMarkdown(snap);
assert.ok(mdNoLedger.includes('fără date'), 'missing ledger must explicitly say fără date');
assert.ok(mdNoLedger.includes(String(snap.shelfCount)), 'must embed live shelf count');

// 3. Explicit ledger JSON renders exact passed figures
const mdWithLedger = renderMarkdown({
  ...snap,
  ledger: { revenueUsd: 0, payingClients: 0, settledUsd: 0 },
});
assert.ok(mdWithLedger.includes('| Revenue collected | $0 |'));
assert.ok(mdWithLedger.includes('| Paying clients | 0 |'));

console.log('generate-founder-status OK: 3/3 checks passed (WP-093)');
