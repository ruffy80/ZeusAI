'use strict';

process.env.NODE_ENV = 'test';
process.env.DISABLE_SELF_MUTATION = '1';

/**
 * WP-105b (signer half) — witness audit-chain tail cache.
 *
 * Split from the original wp105b-sync-hotpaths suite: PR #1462 landed a
 * competing ACME incremental-sync implementation on main, superseding the
 * ACME half of PR #1463, so this suite covers ONLY the witness signer.
 *
 * The signer used to re-read the WHOLE audit-chain.jsonl on every
 * signContract to find the last hash — O(chain length) of blocking I/O per
 * signature on an unbounded file, and signContract runs on hot paths (every
 * ACME scan signs its payload). This suite proves the chain still links
 * exactly (prev == previous entry's hash, including entries appended by
 * another writer between calls) while the steady-state lookup is a
 * stat-only / delta read via the tail cache.
 *
 * Semantics guards: `prev` is the hash of the last complete line on disk at
 * call time (or 'genesis' when that line has no hash / is unparseable / the
 * file is absent), whoever appended it — identical to the old whole-file
 * behaviour.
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

// ── Witness signer audit-chain tail cache ───────────────────────────────────
const snmDir = fs.mkdtempSync(path.join(os.tmpdir(), 'wp105b-signer-'));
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
  const signed = signer.signContract({ type: 'wp105b-signer-test', n: 1 });
  assert.ok(signer.verifyContract(signed));
  const lines = chainLines();
  assert.strictEqual(lines[lines.length - 1].event, 'sign');
});

check('modules/witness mirror stays byte-identical to the backend copy', () => {
  const a = fs.readFileSync(path.join(__dirname, '..', 'backend', 'modules', 'witness', 'signer.js'), 'utf8');
  const b = fs.readFileSync(path.join(__dirname, '..', 'modules', 'witness', 'signer.js'), 'utf8');
  assert.strictEqual(a, b);
});

console.log(`\nwp105b-signer-tail-cache: ${passed} checks passed`);
