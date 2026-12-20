'use strict';
/**
 * TTS heuristic contract — standalone raw-http ECONNRESET must retry;
 * AssertionError + incidental ECONNRESET log must not.
 */
const assert = require('assert');
const { isTransientFailure } = require('../scripts/run-tests-resilient');

let passed = 0;
function check(name, fn) {
  fn();
  console.log(`✓ ${name}`);
  passed += 1;
}

check('standalone Error: read ECONNRESET is transient (raw http flake)', () => {
  const out = [
    '[zacc] loaded',
    'Error: read ECONNRESET',
    '    at TCP.onStreamRead (node:internal/stream_base_commons:216:20)',
    '{',
    "  errno: -104,",
    "  code: 'ECONNRESET',",
    "  syscall: 'read'",
    '}',
  ].join('\n');
  assert.strictEqual(isTransientFailure(out), true);
});

check('undici [cause] ECONNRESET is still transient', () => {
  const out = [
    'TypeError: fetch failed',
    '    at async run (test/public-surface-guard.test.js:48:18) {',
    '  [cause]: Error: read ECONNRESET',
    '      at TCP.onStreamRead (node:internal/stream_base_commons:216:20) {',
    "    code: 'ECONNRESET',",
    '  }',
    '}',
  ].join('\n');
  assert.strictEqual(isTransientFailure(out), true);
});

check('AssertionError with incidental ECONNRESET log is NOT transient', () => {
  const out = [
    '[btcPaymentVerifier] fetchJSON network error: socket hang up',
    'AssertionError [ERR_ASSERTION]: /api/services count must match',
    '    at Object.<anonymous> (test/api-aliases.test.js:91:12)',
    'Error: read ECONNRESET',
  ].join('\n');
  assert.strictEqual(isTransientFailure(out), false);
});

check('background log alone without uncaught error is NOT transient', () => {
  const out = '[btcPaymentVerifier] fetchJSON network error: ECONNRESET\n';
  assert.strictEqual(isTransientFailure(out), false);
});

check('spawnSync file timeout meta is transient (one retry)', () => {
  assert.strictEqual(isTransientFailure('', { timedOut: true }), true);
});

check('FILE_TIMEOUT_MS is a positive number', () => {
  const { FILE_TIMEOUT_MS } = require('../scripts/run-tests-resilient');
  assert.ok(Number(FILE_TIMEOUT_MS) >= 30_000);
});

check('api.test.js gets a longer TTS wall clock (≥180s)', () => {
  const { fileTimeoutMs, FILE_TIMEOUT_MS } = require('../scripts/run-tests-resilient');
  assert.ok(fileTimeoutMs('test/api.test.js') >= 180_000);
  assert.ok(fileTimeoutMs('test/api.test.js') >= FILE_TIMEOUT_MS);
  assert.equal(fileTimeoutMs('test/health.test.js'), FILE_TIMEOUT_MS);
});

check('NIX helper injects --require node-immortality into NODE_OPTIONS', () => {
  const { nixNodeOptions } = require('../scripts/run-tests-resilient');
  assert.match(nixNodeOptions(''), /node-immortality/);
  assert.match(nixNodeOptions('--no-deprecation'), /no-deprecation/);
});


check('extractTestFiles captures node --test entries too (no silent CI drops)', () => {
  const { extractTestFiles } = require('../scripts/run-tests-resilient');
  const files = extractTestFiles("node test/a.test.js && node --test test/b.test.js && node test/c.test.js");
  assert.deepStrictEqual(files, ['test/a.test.js', 'test/b.test.js', 'test/c.test.js']);
});

check('runner iterates the FULL chain (no diagnostic bisect slice)', () => {
  const fs = require('fs');
  const path = require('path');
  const src = fs.readFileSync(path.join(__dirname, '..', 'scripts', 'run-tests-resilient.js'), 'utf8');
  assert.ok(!/DIAGNOSTIC BISECT/.test(src), 'bisect marker must never return to main');
  assert.ok(!/files\.slice\(/.test(src), 'runner must not slice the file list');
  assert.match(src, /for \(const file of files\)/);
});


check('runner collects ALL failing files instead of fail-fast exit (TTS/1.2)', () => {
  const fs = require('fs');
  const path = require('path');
  const src = fs.readFileSync(path.join(__dirname, '..', 'scripts', 'run-tests-resilient.js'), 'utf8');
  assert.match(src, /const failures = \[\]/);
  assert.match(src, /failures\.push\(\{ file,/);
  assert.match(src, /GITHUB_STEP_SUMMARY/);
  assert.ok(!/process\.exit\(result\.status/.test(src), 'must not exit on first failing file');
});

console.log(`\n✅ run-tests-resilient: ${passed} tests passed\n`);
process.exit(0);
