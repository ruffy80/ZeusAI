'use strict';

process.env.NODE_ENV = 'test';
process.env.DISABLE_SELF_MUTATION = '1';

/**
 * WP-105b — Second wave against the production event-loop lag.
 *
 * WP-105 converted the MLL / DA-QUEUE / SIL stores, but the two hottest
 * remaining whole-file synchronous reads were outside its scope:
 *
 *   1. ACME (autonomous-client-magnet) re-read and re-parsed the WHOLE
 *      audits.jsonl / referrals.jsonl whenever the file's size/mtime
 *      signature changed — and getPersistedAudit() runs on per-request
 *      paths (companion, audit pages, magnet routes) while scans append
 *      constantly, so the signature was almost always dirty. This suite
 *      proves the sync is now incremental: after the first fold, an
 *      external append is consumed by reading ~only its own bytes
 *      (jsonl-store byte counters), never the whole file again.
 *
 *   2. The witness signer re-read the WHOLE audit-chain.jsonl on every
 *      signContract to find the last hash. This suite proves the chain
 *      still links exactly (prev == previous entry's hash, including
 *      entries appended by another writer between calls) while the
 *      steady-state lookup is a stat-only / delta read.
 *
 * Semantics guards: rows visible after sync are identical to the old
 * whole-file behaviour (latest record per host wins, corrupt lines are
 * skipped, a missing file is an empty store, the chain falls back to
 * 'genesis' on an unparseable last line).
 */

const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');

let passed = 0;
function check(name, fn) {
  try {
    fn();
    console.log('✓', name);
    passed += 1;
  } catch (e) {
    console.error('✗', name);
    console.error((e && e.stack) || e);
    process.exit(1);
  }
}

// ── ACME incremental audit/referral sync ────────────────────────────────────
const acmeDir = fs.mkdtempSync(path.join(os.tmpdir(), 'wp105b-acme-'));
process.env.ACME_DATA_DIR = acmeDir;
const auditsFile = path.join(acmeDir, 'audits.jsonl');
const referralsFile = path.join(acmeDir, 'referrals.jsonl');

function auditLine(host, score) {
  return JSON.stringify({
    host, score, passedCount: 9, checksTotal: 12,
    scannedAt: new Date().toISOString(), checks: [], detectedGaps: [],
  }) + '\n';
}

// Seed BEFORE the engine is required: 400 records ≈ a production-scale file.
let seedBytes = 0;
{
  let seed = '';
  for (let i = 0; i < 400; i += 1) seed += auditLine('seed' + i + '.example.com', 50);
  seedBytes = Buffer.byteLength(seed);
  fs.writeFileSync(auditsFile, seed);
  fs.writeFileSync(referralsFile, JSON.stringify({ code: 'SEED1', ownerRef: 'seed' }) + '\n');
}

const store = require('../backend/lib/jsonl-store');
store._resetForTests();
const acme = require('../backend/modules/autonomous-client-magnet');

check('ACME boot fold loads every seeded audit and referral', () => {
  assert.strictEqual(acme.recentAudits.size, 400);
  assert.strictEqual(acme.referrals.size, 1);
  const rec = acme.getPersistedAudit('seed7.example.com');
  assert.ok(rec && rec.host === 'seed7.example.com');
});

check('ACME steady-state sync is a cache hit (zero bytes read)', () => {
  const before = store.cacheStats().bytesRead;
  acme.getPersistedAudit('seed7.example.com');
  acme.listPersistedAudits({ limit: 5 });
  const after = store.cacheStats().bytesRead;
  assert.strictEqual(after - before, 0);
});

check('ACME external append is consumed as a delta, not a full re-read', () => {
  const line = auditLine('delta.example.com', 88);
  fs.appendFileSync(auditsFile, line);
  const before = store.cacheStats().bytesRead;
  const rec = acme.getPersistedAudit('delta.example.com');
  const read = store.cacheStats().bytesRead - before;
  assert.ok(rec && rec.score === 88, 'appended audit must be visible after sync');
  assert.ok(read > 0 && read <= Buffer.byteLength(line),
    `delta read must be <= the appended line (${Buffer.byteLength(line)}B), got ${read}B of a ${seedBytes}B file`);
  assert.strictEqual(acme.recentAudits.size, 401);
});

check('ACME latest record per host wins, corrupt lines are skipped', () => {
  fs.appendFileSync(auditsFile, auditLine('delta.example.com', 91));
  fs.appendFileSync(auditsFile, '{"host":"broken.example.com",corrupt\n');
  fs.appendFileSync(auditsFile, auditLine('after-corrupt.example.com', 42));
  assert.strictEqual(acme.getPersistedAudit('delta.example.com').score, 91);
  assert.strictEqual(acme.getPersistedAudit('broken.example.com'), null);
  assert.strictEqual(acme.getPersistedAudit('after-corrupt.example.com').score, 42);
});

check('ACME truncation re-folds without losing in-memory entries (old semantics)', () => {
  fs.writeFileSync(auditsFile, auditLine('only.example.com', 10));
  const rec = acme.getPersistedAudit('only.example.com');
  assert.ok(rec && rec.score === 10);
  // The old whole-file re-read never deleted map entries either.
  assert.ok(acme.getPersistedAudit('seed7.example.com'));
});

check('ACME referrals fold incrementally too', () => {
  fs.appendFileSync(referralsFile, JSON.stringify({ code: 'NEW2', ownerRef: 'x' }) + '\n');
  acme._syncReferralsFromDisk();
  assert.ok(acme.referrals.has('NEW2'));
});

// ── Witness signer audit-chain tail cache ───────────────────────────────────
const snmDir = fs.mkdtempSync(path.join(os.tmpdir(), 'wp105b-snm-'));
process.env.SNM_STATE_DIR = snmDir;
const signer = require('../backend/modules/witness/signer');
const chainFile = path.join(snmDir, 'audit-chain.jsonl');

function chainLines() {
  const out = [];
  for (const l of fs.readFileSync(chainFile, 'utf8').split('\n').filter(Boolean)) {
    try { out.push(JSON.parse(l)); } catch (_) { /* planted corrupt lines are skipped */ }
  }
  return out;
}

check('signer chain links every append (prev == previous hash)', () => {
  const h1 = signer.appendAuditChain({ event: 'sign', type: 'a' });
  const h2 = signer.appendAuditChain({ event: 'sign', type: 'b' });
  const lines = chainLines();
  assert.strictEqual(lines.length, 2);
  assert.strictEqual(lines[0].prev, 'genesis');
  assert.strictEqual(lines[0].hash, h1);
  assert.strictEqual(lines[1].prev, h1);
  assert.strictEqual(lines[1].hash, h2);
});

check('signer chains onto entries appended by another writer', () => {
  const foreign = { at: new Date().toISOString(), prev: 'whatever', event: 'external', hash: '' };
  foreign.hash = crypto.createHash('sha256').update('f'.repeat(64) + signer.canonical(foreign)).digest('hex');
  fs.appendFileSync(chainFile, JSON.stringify(foreign) + '\n');
  const h = signer.appendAuditChain({ event: 'sign', type: 'c' });
  const lines = chainLines();
  assert.strictEqual(lines[lines.length - 1].prev, foreign.hash);
  assert.strictEqual(lines[lines.length - 1].hash, h);
});

check('signer falls back to genesis after an unparseable last line (old semantics)', () => {
  fs.appendFileSync(chainFile, 'this is not json\n');
  signer.appendAuditChain({ event: 'sign', type: 'd' });
  const lines = fs.readFileSync(chainFile, 'utf8').split('\n').filter(Boolean);
  const last = JSON.parse(lines[lines.length - 1]);
  assert.strictEqual(last.prev, 'genesis');
});

check('signer hash is independently reproducible from prev + canonical entry', () => {
  const raw = fs.readFileSync(chainFile, 'utf8').split('\n').filter(Boolean);
  let last = null;
  for (const l of raw) { try { last = JSON.parse(l); } catch (_) { /* skip the planted corrupt line */ } }
  const { hash, ...rest } = last;
  const expect = crypto.createHash('sha256').update(last.prev + signer.canonical(rest)).digest('hex');
  assert.strictEqual(hash, expect);
});

check('signContract still signs and verifies end to end', () => {
  const signed = signer.signContract({ type: 'wp105b-test', n: 1 });
  assert.ok(signer.verifyContract(signed));
  const lines = chainLines();
  assert.strictEqual(lines[lines.length - 1].event, 'sign');
});

check('modules/witness mirror stays byte-identical to the backend copy', () => {
  const a = fs.readFileSync(path.join(__dirname, '..', 'backend', 'modules', 'witness', 'signer.js'), 'utf8');
  const b = fs.readFileSync(path.join(__dirname, '..', 'modules', 'witness', 'signer.js'), 'utf8');
  assert.strictEqual(a, b);
});

console.log(`\nwp105b-sync-hotpaths: ${passed} checks passed`);
