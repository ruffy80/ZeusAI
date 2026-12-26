'use strict';

/**
 * llama-bridge-require-isolation.test.js
 *
 * Regression guard for issue #1291 (Tier-1 FAIL-F repair):
 * plain require() of backend/modules/llamaBridge.js must perform no network
 * attempt, start no timers and hold no event loop. The module used to call
 * probeOllama() at load (an outbound fetch to the Ollama tags endpoint) and
 * the probe leaked its 5000 ms abort timeout whenever the fetch rejected
 * (clearTimeout was skipped without a finally). Probing now happens only on
 * explicit probeOllama()/generate() invocation, and the abort timer is
 * always cleared in a finally. Functional API (generate, getStatus,
 * probeOllama, PRIORITY) behaviour is unchanged.
 */

const assert = require('assert');
const path = require('path');
const { execFileSync } = require('child_process');

const MODULE_PATH = path.resolve(__dirname, '../backend/modules/llamaBridge.js');

// ── 1. Plain require() in an isolated child: no fetch, no timers, clean exit ─
const childScript = `
  const intervals = [], timeouts = [];
  let fetches = 0;
  const osi = global.setInterval, ost = global.setTimeout;
  global.setInterval = (fn, ms, ...a) => { intervals.push(ms); return osi(fn, ms, ...a); };
  global.setTimeout = (fn, ms, ...a) => { timeouts.push(ms); return ost(fn, ms, ...a); };
  global.fetch = async () => { fetches++; throw new Error('network disabled in probe'); };
  const m = require(${JSON.stringify(MODULE_PATH)});
  global.setInterval = osi; global.setTimeout = ost;
  for (const k of ['generate', 'getStatus', 'probeOllama']) {
    if (typeof m[k] !== 'function') { console.error('missing export ' + k); process.exit(2); }
  }
  if (!m.PRIORITY || typeof m.PRIORITY !== 'object') { console.error('missing PRIORITY'); process.exit(2); }
  console.log(JSON.stringify({ intervals, timeouts, fetches }));
`;
const out = execFileSync(process.execPath, ['-e', childScript], { timeout: 8000, encoding: 'utf8' });
const probe = JSON.parse(out.trim().split('\n').pop());
assert.deepStrictEqual(probe.intervals, [], 'require() must not start setInterval');
assert.deepStrictEqual(probe.timeouts, [], 'require() must not start setTimeout');
assert.strictEqual(probe.fetches, 0, 'require() must not attempt any fetch');
console.log('  ✓ plain require(): 0 fetches, 0 intervals, 0 timeouts, child exits cleanly');

// ── 2. Probe behaviour with mocked fetch: no leaked abort timer ─────────────
async function main() {
  // Track live timers created through the global setTimeout/clearTimeout.
  const live = new Set();
  const ost = global.setTimeout, oct = global.clearTimeout;
  global.setTimeout = (fn, ms, ...a) => { const h = ost(fn, ms, ...a); live.add(h); return h; };
  global.clearTimeout = (h) => { live.delete(h); return oct(h); };

  const bridge = require(MODULE_PATH);

  // Rejecting fetch (Ollama unreachable): probe reports false, timer cleared.
  global.fetch = async () => { throw new Error('ECONNREFUSED'); };
  const okDown = await bridge.probeOllama();
  assert.strictEqual(okDown, false, 'probeOllama() returns false when Ollama is unreachable');
  assert.strictEqual(live.size, 0, 'no abort timer may survive a rejected fetch');

  // Successful fetch: probe reports true, timer cleared.
  global.fetch = async () => ({ ok: true, json: async () => ({ models: [] }) });
  const okUp = await bridge.probeOllama();
  assert.strictEqual(okUp, true, 'probeOllama() returns true when Ollama answers ok');
  assert.strictEqual(live.size, 0, 'no abort timer may survive a successful fetch');

  global.setTimeout = ost; global.clearTimeout = oct;

  const status = bridge.getStatus();
  assert.ok(status && typeof status === 'object', 'getStatus() returns an object');
  console.log('  ✓ probeOllama with mocked fetch: false on reject / true on ok, 0 leaked timers; getStatus passes');

  console.log('✅ llama-bridge-require-isolation: all tests passed');
}

main().catch((err) => { console.error(err); process.exit(1); });
