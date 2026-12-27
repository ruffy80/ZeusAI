'use strict';

/**
 * qr-digital-identity-require-isolation.test.js
 *
 * Regression guard for backend/modules/qrDigitalIdentity.js (module
 * repaired in PR #1227): a plain require() must be side-effect-free —
 * zero timers started, no event-loop hold, no subsystem started at load —
 * and the module must stay callable in isolation (Tier-1 criterion 5).
 * The exported singleton's constructor only initialises in-memory maps;
 * identities are created only via explicit generateIdentity() calls.
 * Functional behaviour (generateIdentity/sign/verify roundtrip, honest
 * `simulated: true` labelling) is unchanged.
 */

const assert = require('assert');
const path = require('path');
const { execFileSync } = require('child_process');

const MODULE_PATH = path.resolve(__dirname, '../backend/modules/qrDigitalIdentity.js');

// ── 1. Plain require() in an isolated child: no timers, clean exit ──────────
const childScript = `
  const intervals = [], timeouts = [];
  const osi = global.setInterval, ost = global.setTimeout;
  global.setInterval = (fn, ms, ...a) => { intervals.push(ms); return osi(fn, ms, ...a); };
  global.setTimeout = (fn, ms, ...a) => { timeouts.push(ms); return ost(fn, ms, ...a); };
  const m = require(${JSON.stringify(MODULE_PATH)});
  global.setInterval = osi; global.setTimeout = ost;
  if (!m || typeof m.generateIdentity !== 'function' || typeof m.sign !== 'function' || typeof m.verify !== 'function') {
    console.error('missing generateIdentity/sign/verify exports'); process.exit(2);
  }
  console.log(JSON.stringify({ intervals, timeouts }));
`;
const out = execFileSync(process.execPath, ['-e', childScript], { timeout: 8000, encoding: 'utf8' });
const probe = JSON.parse(out.trim().split('\n').pop());
assert.deepStrictEqual(probe.intervals, [], 'require() must not start setInterval');
assert.deepStrictEqual(probe.timeouts, [], 'require() must not start setTimeout');
console.log('  ✓ plain require(): 0 intervals, 0 timeouts, child exits cleanly (event loop not held)');

// ── 2. In-process functional roundtrip (unchanged API behaviour) ────────────
delete require.cache[require.resolve(MODULE_PATH)];
const identity = require(MODULE_PATH);

const created = identity.generateIdentity('isolation-probe', { suite: 'require-isolation' });
assert.ok(typeof created.publicKey === 'string' && created.publicKey.length > 0, 'identity exposes a public key');
assert.strictEqual(created.simulated, true, 'honest simulated labelling retained');

const signed = identity.sign('isolation-probe', 'zeusai require isolation');
assert.ok(typeof signed.signature === 'string' && signed.signature.length > 0, 'sign returns a signature');
assert.strictEqual(signed.simulated, true, 'signature carries simulated labelling');

const good = identity.verify(created.publicKey, 'zeusai require isolation', signed.signature);
assert.strictEqual(good.valid, true, 'verify accepts the genuine signature');
const bad = identity.verify(created.publicKey, 'tampered message', signed.signature);
assert.strictEqual(bad.valid, false, 'verify rejects a tampered message');
console.log('  ✓ functional roundtrip: generateIdentity/sign/verify unchanged');

console.log('✅ qr-digital-identity-require-isolation: passed');
