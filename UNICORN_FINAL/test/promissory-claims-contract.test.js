'use strict';

/**
 * Promissory-claims contract (PROMISE/1.0).
 *
 * Owner's standing rule (2027-01-01): if a service's copy promises
 * something, the mechanism must really exist and deliver it.
 *
 * This suite scans every public-shelf row's copy (title + when +
 * description) with the fixed claim patterns of
 * src/commerce/promissory-claims.js and fails when:
 *   - a promissory hit (cadence, monitoring, alerts, quantity,
 *     signed receipt, refund/guarantee, term billing,
 *     founding-assisted, turnaround, engine/check counts) has no
 *     registry coverage for that SKU;
 *   - a registered backing module does not exist, or its required
 *     symbol is absent from the module text ("exists and is wired"
 *     is checked for the schedulers against the fulfillment fan-out);
 *   - the registry names a SKU that is not on the shelf;
 *   - 'in-flight' entries (a claim whose mechanism is being built in
 *     another PR) exceed the cap or lack a note — they are a
 *     temporary, visible state, never a quiet permanent exception.
 */

process.env.NODE_ENV = 'test';
process.env.DISABLE_SELF_MUTATION = '1';
process.env.UNICORN_RUNTIME_PROFILE = 'stable';

const assert = require('assert');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const registry = require('../src/commerce/promissory-claims');
const shelf = require('../src/commerce/public-shelf');

let passed = 0;
function check(name, fn) {
  try {
    fn();
    console.log('✓', name);
    passed += 1;
  } catch (e) {
    console.error('✗', name);
    console.error(e && e.stack || e);
    process.exit(1);
  }
}

const rows = shelf.publicShelf();

check('the shelf is the full public shelf', () => {
  assert.ok(rows.length >= 85, 'expected the full shelf, got ' + rows.length);
});

check('every promissory claim in shelf copy is registered', () => {
  const uncovered = [];
  for (const row of rows) {
    const copy = [row.title, row.when, row.description].filter(Boolean).join(' || ');
    const covered = registry.claimsFor(row.id);
    for (const hit of registry.scanCopy(copy)) {
      if (!covered[hit.claim]) {
        uncovered.push(row.id + ' :: ' + hit.claim + ' :: "' + hit.match + '"');
      }
    }
  }
  assert.deepStrictEqual(uncovered, []);
});

check('every registered backing module exists and carries its symbol', () => {
  const missing = [];
  for (const e of registry.ENTRIES) {
    for (const [claim, backing] of Object.entries(e.claims)) {
      if (!backing || !backing.module) continue; // declaration backing
      const file = path.join(ROOT, backing.module);
      if (!fs.existsSync(file)) { missing.push(claim + ' -> missing module ' + backing.module); continue; }
      if (backing.symbol) {
        const text = fs.readFileSync(file, 'utf8');
        if (!text.includes(backing.symbol)) missing.push(claim + ' -> symbol "' + backing.symbol + '" absent from ' + backing.module);
      }
    }
  }
  assert.deepStrictEqual(missing, []);
});

check('declaration backings are explicit, never empty', () => {
  for (const e of registry.ENTRIES) {
    for (const [claim, backing] of Object.entries(e.claims)) {
      assert.ok(backing && (backing.module || backing.declaration),
        'claim ' + claim + ' has an empty backing');
      if (backing.declaration) {
        assert.ok(backing.declaration.length >= 40, 'declaration for ' + claim + ' must state the operating truth');
      }
    }
  }
});

check('the registry names only shelf SKUs', () => {
  const ids = new Set(rows.map((r) => r.id));
  const orphans = [...registry.registeredSkus()].filter((id) => !ids.has(id));
  assert.deepStrictEqual(orphans, []);
});

check('in-flight entries are capped, noted, and few', () => {
  const inFlight = registry.ENTRIES.filter((e) => e.status === 'in-flight');
  assert.ok(inFlight.length <= 2, 'in-flight entries must stay exceptional, got ' + inFlight.length);
  for (const e of inFlight) {
    assert.ok(e.note && e.note.length >= 40, 'an in-flight entry must carry an explanatory note');
  }
});

check('the recurring schedulers are wired into the fulfillment fan-out', () => {
  const engine = fs.readFileSync(path.join(ROOT, 'src/site/v2/fulfillment-engine.js'), 'utf8');
  for (const mod of ['monitor-scheduler', 'citation-runner', 'brand-runner', 'content-autopilot-service', 'dfy-automation']) {
    assert.ok(engine.includes(mod + "').enrollFromReceipt"), mod + ' enrollFromReceipt is wired in fulfillment-engine');
  }
  for (const tick of ['monitor-scheduler-tick', 'citation-runner-tick', 'brand-runner-tick']) {
    assert.ok(fs.existsSync(path.join(ROOT, 'scripts', tick + '.js')), tick + ' exists');
  }
});

check('BRANDRUN owns the brand-monitor cadence the copy promises', () => {
  const runner = require('../src/commerce/brand-runner');
  assert.strictEqual(runner.PROTOCOL, 'BRANDRUN/1.0');
  assert.strictEqual(runner.cadenceMsFor('instant-brand-monitor-starter'), 7 * 24 * 3600 * 1000);
  assert.strictEqual(runner.cadenceMsFor('instant-brand-monitor-scale'), 24 * 3600 * 1000);
  const tiers = require('../src/commerce/money-services').BRAND_MONITOR_TIERS;
  assert.strictEqual(tiers['instant-brand-monitor-starter'].variants, 200);
  assert.strictEqual(tiers['instant-brand-monitor-scale'].variants, 5000);
});

console.log('\n✅ promissory-claims-contract: ' + passed + ' tests passed');
process.exit(0);
