'use strict';

/**
 * witness-empty-state-copy.test.js
 *
 * Regression guard for issue #1325 (witness copy mismatch):
 * witness/index.js testEmptyState() asserted the empty-state copy
 *   "0 contracts signed. This page will populate only when Search
 *    Console returns real query rows. No data is fabricated."
 * while witness/render.js actually renders different empty-state copy,
 * so the module's own self-test returned false. The rendered public
 * copy is canonical (it is what visitors see), so the assertion in
 * index.js — in BOTH copies of the module (UNICORN_FINAL/modules/witness
 * and UNICORN_FINAL/backend/modules/witness) — was aligned to it.
 *
 * This test verifies, for both copies:
 *  1. the exact string testEmptyState() looks for is extracted from
 *     index.js and IS present in renderHTML([]) output, together with
 *     the Ed25519 public key;
 *  2. when better-sqlite3 is resolvable, the real testEmptyState()
 *     self-test returns true.
 */

const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'witness-empty-copy-'));
const prevStateDir = process.env.SNM_STATE_DIR;
const prevWitnessDb = process.env.WITNESS_DB;
process.env.SNM_STATE_DIR = tmpDir;
process.env.WITNESS_DB = path.join(tmpDir, 'witness.sqlite');

const COPIES = [
  path.resolve(__dirname, '../modules/witness'),
  path.resolve(__dirname, '../backend/modules/witness'),
];

try {
  for (const dir of COPIES) {
    const indexSrc = fs.readFileSync(path.join(dir, 'index.js'), 'utf8');
    const match = indexSrc.match(/html\.includes\('([^']+)'\)/);
    assert.ok(match, `testEmptyState() empty-state assertion found in ${dir}/index.js`);
    const expectedCopy = match[1];

    const { renderHTML } = require(path.join(dir, 'render.js'));
    const { publicKeyBase64 } = require(path.join(dir, 'signer.js'));
    const html = renderHTML([]);
    assert.ok(html.includes(expectedCopy), `rendered empty state contains the asserted copy (${dir})`);
    assert.ok(html.includes(publicKeyBase64()), `rendered empty state contains the public key (${dir})`);
    console.log(`  ✓ ${path.relative(path.resolve(__dirname, '..'), dir)}: assertion copy == rendered copy, public key present`);

    // Full self-test where the native db dependency is available.
    let sqliteAvailable = true;
    try { require.resolve('better-sqlite3'); } catch (_) { sqliteAvailable = false; }
    if (sqliteAvailable) {
      const witness = require(path.join(dir, 'index.js'));
      assert.strictEqual(witness.testEmptyState(), true, `testEmptyState() returns true (${dir})`);
      console.log(`  ✓ ${path.relative(path.resolve(__dirname, '..'), dir)}: testEmptyState() === true (real better-sqlite3)`);
    } else {
      console.log(`  • ${path.relative(path.resolve(__dirname, '..'), dir)}: better-sqlite3 not resolvable here — render-level check only`);
    }
  }
} finally {
  if (prevStateDir === undefined) delete process.env.SNM_STATE_DIR;
  else process.env.SNM_STATE_DIR = prevStateDir;
  if (prevWitnessDb === undefined) delete process.env.WITNESS_DB;
  else process.env.WITNESS_DB = prevWitnessDb;
  try { fs.rmSync(tmpDir, { recursive: true, force: true }); } catch (_) {}
}

console.log('✅ witness-empty-state-copy: passed');
