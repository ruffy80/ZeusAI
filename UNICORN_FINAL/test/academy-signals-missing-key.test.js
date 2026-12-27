'use strict';
/**
 * Regression test for academy/signals getEducationalSignals() (#1335).
 *
 * Defect: getEducationalSignals() threw an unhandled ENOENT when the
 * witness signing key (snm_private.key) was unavailable, because
 * signContract() propagated the filesystem error.
 * Fix: signing failure degrades gracefully — the signals are returned
 * with an explicit unsigned/unavailable witness; the signed path is
 * unchanged when the key is available.
 *
 * Standalone: node UNICORN_FINAL/test/academy-signals-missing-key.test.js
 */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');

const SIGNALS_PATH = path.join(__dirname, '..', 'backend', 'modules', 'academy', 'signals.js');
const SIGNER_PATH = path.join(__dirname, '..', 'backend', 'modules', 'witness', 'signer.js');

function freshSignals() {
  delete require.cache[require.resolve(SIGNALS_PATH)];
  delete require.cache[require.resolve(SIGNER_PATH)];
  return require(SIGNALS_PATH);
}

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'academy-signals-'));
try {
  // 1. Happy path: writable state dir -> signed + verified witness.
  process.env.SNM_STATE_DIR = path.join(tmp, 'state-ok');
  let mod = freshSignals();
  let out = mod.getEducationalSignals({ btcUsdRate: 100000 });
  assert.strictEqual(out.ok, true);
  assert.strictEqual(out.signals.length, 2);
  assert.ok(out.witness.signature, 'signed witness must carry a signature');
  assert.strictEqual(out.witness.verified, true, 'signed witness must verify');

  // 2. Missing/unusable key: state dir path is blocked by a regular file,
  //    so key creation/read fails (the probe's ENOENT class). Must NOT throw.
  const blocker = path.join(tmp, 'blocker');
  fs.writeFileSync(blocker, 'not a directory');
  process.env.SNM_STATE_DIR = path.join(blocker, 'state');
  mod = freshSignals();
  out = mod.getEducationalSignals();
  assert.strictEqual(out.ok, true, 'must still return ok when signing is unavailable');
  assert.strictEqual(out.signals.length, 2, 'signals must still be returned');
  assert.strictEqual(out.label, 'AI-generated, not financial advice');
  assert.strictEqual(out.witness.signature, null);
  assert.strictEqual(out.witness.pubkey, null);
  assert.strictEqual(out.witness.verified, false);
  assert.strictEqual(out.witness.signed, false);
  assert.strictEqual(out.witness.unavailable, true);
  assert.ok(typeof out.witness.reason === 'string' && out.witness.reason.length > 0);
  assert.ok(out.witness.payload && out.witness.payload.content_hash, 'payload must be retained');
} finally {
  delete process.env.SNM_STATE_DIR;
  fs.rmSync(tmp, { recursive: true, force: true });
}

console.log('academy-signals missing-key graceful degradation: PASS');
