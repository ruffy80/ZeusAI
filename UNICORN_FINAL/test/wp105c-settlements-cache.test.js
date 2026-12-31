'use strict';

/**
 * WP-105c — settlements.js incremental ledger reads (JSONL-STORE/1.0).
 *
 * settlements.latestRows() used to re-read and re-parse the WHOLE
 * orders.jsonl / uaic-receipts.jsonl on every readSettlementLedger() call
 * (fs.readFileSync), and readCosts() did the same to the AI cost ledger.
 * readSettlementLedger() sits on status / snapshot / refresh paths of
 * reality-metrics, ai-cfo-agent, profit-autopilot, earn-then-lease and
 * the treasury reconciler, so the blocking cost grew with the ledgers
 * (BRIDGE 2026-12-31: 15–33 s cumulative over ~90–190 calls, lagP95 peaks
 * of 8.1 s). This suite proves the conversion to the WP-105b-style
 * incremental tail-cache fold (plus the jsonl-store stat cache for the
 * AI cost ledger) keeps every observable semantic of the old whole-file
 * read:
 *
 *   - latest row per order id wins (refunds override stale paid rows);
 *   - missing file == empty ledger (old ENOENT behaviour);
 *   - ANY damaged or incomplete line invalidates the whole ledger
 *     (fail-closed: a lost refund may hide in the damage), and the
 *     invalidation persists across later appends until the file is
 *     replaced;
 *   - steady-state repeat reads consume ZERO additional bytes;
 *   - an append is consumed as a bounded delta (appended bytes + the
 *     <= 512 B tail fingerprints), never as a whole-file re-read;
 *   - a wholesale replacement — including by a LARGER file, which a pure
 *     offset cache would misread as an append — is detected by the tail
 *     fingerprint and re-read fresh;
 *   - the unterminated tail segment is evaluated like the old read's
 *     last split segment: blank is ignored, complete JSON counts, and a
 *     torn append fails the ledger closed until it is completed;
 *   - the AI cost ledger is re-read only when its stat changes.
 */

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'wp105c-settlements-'));
process.env.ATRO_COMMERCE_DIR = tmp;
process.env.UNICORN_COMMERCE_DIR = tmp;
process.env.ATRO_AI_COST_FILE = path.join(tmp, 'costs.json');

const settlements = require('../backend/lib/settlements');
const jsonlStore = require('../backend/lib/jsonl-store');

const ordersFile = path.join(tmp, 'orders.jsonl');
const costsFile = process.env.ATRO_AI_COST_FILE;
const iso = new Date().toISOString();
const paid = (orderId, txid, extra = {}) => JSON.stringify({
  status: 'paid', orderId, serviceId: 'starter', paid_via: 'btc',
  subtotal_fiat: 80, txids: [txid], paid_at: iso, amount_sats: 80000,
  buyer: { email: 'buyer@example.org' },
  // Padding makes the ledger several KB so a whole-file re-read is
  // measurably larger than a delta + fingerprint read.
  note: 'x'.repeat(1500),
  ...extra,
});
const line = (s) => s + '\n';

let passed = 0;
function check(name, fn) {
  fn();
  passed += 1;
  console.log('✓', name);
}

check('missing ledgers read as an empty, valid settlement (old ENOENT semantics)', () => {
  const ledger = settlements.readSettlementLedger({ withCosts: false });
  assert.equal(ledger.ok, true);
  assert.equal(ledger.totals.realPaidOrders, 0);
});

check('full first read folds the ledger; latest row per id wins', () => {
  fs.writeFileSync(ordersFile, line(paid('o1', 'a'.repeat(64))) + line(paid('o2', 'b'.repeat(64))));
  const ledger = settlements.readSettlementLedger({ withCosts: false });
  assert.equal(ledger.ok, true);
  assert.equal(ledger.totals.realPaidOrders, 2);
  assert.equal(ledger.totals.grossRevenueUsd, 160);
});

check('steady-state repeat reads consume zero additional bytes', () => {
  const before = settlements._ledgerIoStats().bytesRead;
  settlements.readSettlementLedger({ withCosts: false });
  settlements.readSettlementLedger({ withCosts: false });
  assert.equal(settlements._ledgerIoStats().bytesRead, before);
});

check('an append is consumed as a bounded delta, never a whole-file re-read', () => {
  const appended = line(paid('o3', 'c'.repeat(64)));
  const before = settlements._ledgerIoStats().bytesRead;
  fs.appendFileSync(ordersFile, appended);
  const ledger = settlements.readSettlementLedger({ withCosts: false });
  assert.equal(ledger.totals.realPaidOrders, 3);
  const read = settlements._ledgerIoStats().bytesRead - before;
  assert.ok(read >= Buffer.byteLength(appended), 'delta bytes were read');
  assert.ok(read <= Buffer.byteLength(appended) + 1024, 'only delta + tail fingerprints were read');
  assert.ok(read < fs.statSync(ordersFile).size, 'strictly less than the whole file');
});

check('a later refunded snapshot overrides the earlier paid row for the same id', () => {
  fs.appendFileSync(ordersFile, line(JSON.stringify({ status: 'refunded', orderId: 'o2' })));
  const ledger = settlements.readSettlementLedger({ withCosts: false });
  assert.equal(ledger.totals.realPaidOrders, 2);
  assert.equal(ledger.totals.reversedOrders, 1);
});

check('a torn append fails closed until completed, then folds (old tail semantics)', () => {
  const full = line(paid('o4', 'd'.repeat(64)));
  const half = Math.floor(full.length / 2);
  fs.appendFileSync(ordersFile, full.slice(0, half));
  // The old whole-file read failed JSON.parse on the unterminated tail
  // and invalidated the ledger; the fold must do the same, not serve
  // the previous snapshot as current.
  assert.equal(settlements.readSettlementLedger({ withCosts: false }).ok, false);
  fs.appendFileSync(ordersFile, full.slice(half));
  const ledger = settlements.readSettlementLedger({ withCosts: false });
  assert.equal(ledger.ok, true);
  assert.equal(ledger.totals.realPaidOrders, 3);
});

check('a complete-JSON tail without trailing newline still counts (old split semantics)', () => {
  fs.appendFileSync(ordersFile, paid('o7', '7'.repeat(64)));
  const ledger = settlements.readSettlementLedger({ withCosts: false });
  assert.equal(ledger.ok, true);
  assert.equal(ledger.totals.realPaidOrders, 4);
  fs.appendFileSync(ordersFile, '\n');
  assert.equal(settlements.readSettlementLedger({ withCosts: false }).totals.realPaidOrders, 4);
});

check('a damaged line invalidates the whole ledger and stays invalid across appends', () => {
  fs.appendFileSync(ordersFile, 'this is not json\n');
  assert.equal(settlements.readSettlementLedger({ withCosts: false }).ok, false);
  fs.appendFileSync(ordersFile, line(paid('o5', 'e'.repeat(64))));
  assert.equal(settlements.readSettlementLedger({ withCosts: false }).ok, false);
});

check('replacing the file clears the invalidation and re-reads it fresh', () => {
  fs.writeFileSync(ordersFile, line(paid('o1', 'a'.repeat(64))));
  const ledger = settlements.readSettlementLedger({ withCosts: false });
  assert.equal(ledger.ok, true);
  assert.equal(ledger.totals.realPaidOrders, 1);
});

check('an incomplete row (no status) also invalidates the whole ledger', () => {
  fs.appendFileSync(ordersFile, line(JSON.stringify({ orderId: 'ox' })));
  assert.equal(settlements.readSettlementLedger({ withCosts: false }).ok, false);
  fs.writeFileSync(ordersFile, line(paid('o1', 'a'.repeat(64))) + line(paid('o6', 'f'.repeat(64))));
  const ledger = settlements.readSettlementLedger({ withCosts: false });
  assert.equal(ledger.ok, true);
  assert.equal(ledger.totals.realPaidOrders, 2);
});

check('a wholesale replacement by a LARGER file is re-read fresh, not misread as an append', () => {
  // Regression guard for the pure-offset-cache trap: the new content is
  // longer than the consumed offset, so size alone looks like an append;
  // the tail fingerprint must catch that the earlier bytes changed.
  const bigger = line(paid('n1', '1'.repeat(64))) + line(paid('n2', '2'.repeat(64)))
    + line(paid('n3', '3'.repeat(64))) + line(paid('n4', '4'.repeat(64)));
  assert.ok(Buffer.byteLength(bigger) > fs.statSync(ordersFile).size);
  fs.writeFileSync(ordersFile, bigger);
  const ledger = settlements.readSettlementLedger({ withCosts: false });
  assert.equal(ledger.ok, true);
  assert.equal(ledger.totals.realPaidOrders, 4);
  assert.equal(ledger.totals.grossRevenueUsd, 320);
});

check('the AI cost ledger is served from the stat cache and re-read on change', () => {
  const now = Date.now();
  fs.writeFileSync(costsFile, JSON.stringify([{ ts: now, costUsd: 10 }]));
  assert.equal(settlements.readSettlementLedger().totals.aiFulfillmentCostUsd, 10);
  const before = jsonlStore.cacheStats().bytesRead;
  settlements.readSettlementLedger();
  assert.equal(jsonlStore.cacheStats().bytesRead, before);
  fs.writeFileSync(costsFile, JSON.stringify([{ ts: now, costUsd: 25 }, { ts: now, costUsd: 5 }]));
  assert.equal(settlements.readSettlementLedger().totals.aiFulfillmentCostUsd, 30);
});

check('settlements.js contains no whole-file synchronous read anymore', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'backend', 'lib', 'settlements.js'), 'utf8');
  const code = src.split('\n').filter((l) => !l.trim().startsWith('//')).join('\n');
  assert.equal(code.includes('readFileSync'), false);
});

console.log(`\nwp105c-settlements-cache: ${passed} checks passed\n`);
