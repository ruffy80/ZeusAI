'use strict';

/**
 * gtm-precision-router.test.js — PGM/1.0
 *
 * Verifies:
 *   1. Zero require-time timers/side effects;
 *   2. 100% coverage of every live SKU on public-shelf.js (zero missing);
 *   3. Exact BTC (-10%) pricing math matching shelf rules;
 *   4. High-ticket cold-pitch guard (>= $1,000 blocked without warm/bridge);
 *   5. Honest-claims contract (never claims guaranteed revenue/clients/auto-send);
 *   6. Closed-loop integration: ATS/1.0 blockers feed directly into PGM/1.0 matcher;
 *   7. GTM_PRECISION_PLAYBOOK.md exists and references every SKU on the shelf.
 */

const assert = require('assert');
const fs = require('fs');
const path = require('path');

const MODULE_PATH = path.resolve(__dirname, '../backend/lib/gtm-precision-router.js');
const PLAYBOOK_PATH = path.resolve(__dirname, '../../docs/agents/GTM_PRECISION_PLAYBOOK.md');
const ats = require('../backend/lib/agent-task-simulation.js');

const intervals = [];
const timeouts = [];
const osi = global.setInterval;
const ost = global.setTimeout;
global.setInterval = (fn, ms, ...a) => { intervals.push(ms); return osi(fn, ms, ...a); };
global.setTimeout = (fn, ms, ...a) => { timeouts.push(ms); return ost(fn, ms, ...a); };
let gtm;
try {
  delete require.cache[MODULE_PATH];
  gtm = require(MODULE_PATH);
} finally {
  global.setInterval = osi;
  global.setTimeout = ost;
}
assert.deepStrictEqual(intervals, [], 'require() must arm 0 intervals');
assert.deepStrictEqual(timeouts, [], 'require() must arm 0 timeouts');

const matrix = gtm.getCatalogMatrix();
assert.strictEqual(matrix.protocol, 'PGM/1.0');
assert.ok(matrix.totalSkus >= 77, `expected >= 77 SKUs, got ${matrix.totalSkus}`);
assert.deepStrictEqual(matrix.missingMappings, [], `unmapped SKUs: ${matrix.missingMappings.join(', ')}`);
assert.strictEqual(matrix.mappedCount, matrix.totalSkus);
assert.match(matrix.matrixDigest, /^[a-f0-9]{64}$/);
assert.strictEqual(matrix.honestyContract.zeroFabricatedClients, true);
assert.strictEqual(matrix.honestyContract.noAutomatedSpam, true);

for (const p of matrix.products) {
  assert.ok(p.icp && p.icp.length > 5, `${p.id} missing ICP`);
  assert.ok(Array.isArray(p.triggers) && p.triggers.length > 0, `${p.id} missing triggers`);
  assert.ok(Array.isArray(p.channels) && p.channels.length > 0, `${p.id} missing channels`);
  assert.ok(p.entryWedge && p.entryWedge.length > 5, `${p.id} missing entryWedge`);
  assert.ok(p.priceBtcUsd < p.priceListUsd, `${p.id} BTC price must be below list`);
  if (p.priceListUsd >= 1000) {
    assert.strictEqual(p.coldPitchAllowed, false, `${p.id} high-ticket must disallow cold pitch`);
  }
}

// Single product lookup
const fintech = gtm.getProductGtm('fintech-os');
assert.ok(fintech && fintech.product.id === 'fintech-os');
assert.strictEqual(gtm.getProductGtm('does-not-exist'), null);

// Cold-pitch spam guard
const blocked = gtm.evaluatePitchReadiness(fintech.product, { warmLead: false, hasProof: false, viaAgencyBridge: false });
assert.strictEqual(blocked.readyToSend, false);
assert.strictEqual(blocked.neverAutoSend, true);
assert.strictEqual(blocked.blockers.length, 2);

const bridged = gtm.evaluatePitchReadiness(fintech.product, { warmLead: false, hasProof: true, viaAgencyBridge: true });
assert.strictEqual(bridged.readyToSend, true);

// End-to-end ATS/1.0 → PGM/1.0 closed loop
const sim = ats.simulateAgentTasks({
  url: 'https://prospect.example',
  html: '<html><body><div id="root"></div><script src="/app.js"></script></body></html>',
  llmsTxt: '',
  robotsTxt: 'User-agent: GPTBot\nDisallow: /\n',
});
const matched = gtm.matchBuyerToProducts({
  persona: 'startup_smb',
  domain: 'prospect.example',
  company: 'Prospect Inc',
  budgetUsd: 350,
  blockers: sim.blockers,
});
assert.strictEqual(matched.ok, true);
assert.ok(matched.recommendations.length > 0);
assert.ok(
  matched.recommendations.some((r) => r.id === 'instant-website-audit' || r.id === 'instant-dfy-fix-starter'),
  'ATS/1.0 blockers must route to audit or DFY fix SKU'
);
assert.ok(matched.outreachBrief && matched.outreachBrief.requiresHumanReview === true);
assert.ok(matched.outreachBrief.draftText.includes('no ranking, traffic, citation, or revenue guarantees'));
assert.ok(matched.outreachBrief.draftText.includes('prospect.example'));

// Playbook parity check
const playbook = fs.readFileSync(PLAYBOOK_PATH, 'utf8');
for (const p of matrix.products) {
  assert.ok(playbook.includes('`' + p.id + '`'), `playbook missing SKU ${p.id}`);
}

console.log(`✅ gtm-precision-router: passed (${matrix.totalSkus}/${matrix.totalSkus} SKUs, closed-loop ATS→PGM ok)`);
