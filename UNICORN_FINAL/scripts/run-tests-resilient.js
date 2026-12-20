#!/usr/bin/env node
'use strict';

/**
 * Transient Test Shield (TTS/1.2)
 * --------------------------------
 * Runs the package.json `test` chain file-by-file. On the known CI flake class
 * (uncaught ECONNRESET / fetch failed / socket hang up while a heavy Express
 * app is still settling listen-callbacks), retries that single file once
 * before failing the job.
 *
 * Real assertion failures still fail immediately — incidental log lines that
 * mention ECONNRESET (e.g. background BTC rate fetch) must NOT trigger a
 * retry. Used by Node Compatibility Matrix + Stable Deploy.
 *
 * TTS/1.1: each file has a hard wall-clock budget (default 120s). Without this,
 * undici's 300s headersTimeout × retries in a single test file can burn the
 * whole 20m Node-compat job (observed on Node 24 / api.test.js).
 *
 * TTS/1.2: collect ALL failing files in one run instead of exiting on the
 * first. Fail-fast hid later deterministic failures behind the first one, so
 * CI went red again after every single-file fix (2026-12-20 chain). The job
 * still fails (exit 1) if any file fails; assertions are unchanged. A
 * per-file summary is appended to $GITHUB_STEP_SUMMARY when available.
 */

const { spawnSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

/** Per-file wall clock (ms). Override with TTS_FILE_TIMEOUT_MS. */
const FILE_TIMEOUT_MS = Math.max(
  30_000,
  Number(process.env.TTS_FILE_TIMEOUT_MS || 120_000) || 120_000
);

/** Heavier Express boot files get a longer wall clock (Node 22/24 compat). */
function fileTimeoutMs(file) {
  const f = String(file || '');
  if (/(^|\/)api\.test\.js$/.test(f) || /(^|\/)site-commerce-smoke\.test\.js$/.test(f)) {
    return Math.max(FILE_TIMEOUT_MS, Number(process.env.TTS_API_TIMEOUT_MS || 180_000) || 180_000);
  }
  return FILE_TIMEOUT_MS;
}

/**
 * Only retry when the process failure itself looks like an uncaught network
 * error near the end of output — not when AssertionError fired and some
 * background module also logged "fetch failed" / ECONNRESET.
 */
function isTransientFailure(out, meta = {}) {
  if (meta.timedOut) {
    // Hang / unbounded fetch under load — one retry is safe; a second hang
    // still fails the file within 2× FILE_TIMEOUT_MS.
    return true;
  }
  const tail = String(out || '').slice(-8000);
  // Explicit assertion / contract failures → never retry.
  if (/\bAssertionError\b/.test(tail)) return false;
  if (/\bERR_ASSERTION\b/.test(tail)) return false;
  // Uncaught network aborts that kill the test process.
  // Include BOTH undici-wrapped causes (`[cause]: Error: read ECONNRESET`)
  // and standalone raw-http throws (`Error: read ECONNRESET` at top of a
  // stack) — the latter is the listen-settling flake class in predictive-
  // prefetch / topology / public-surface-guard.
  return (
    /^TypeError: fetch failed/m.test(tail)
    || /^Error:\s*read ECONNRESET/m.test(tail)
    || /\[cause\]:\s*Error:\s*read ECONNRESET/.test(tail)
    || /\bcode:\s*['"]ECONNRESET['"]/.test(tail)
    || /Error:\s*connect ECONNREFUSED/.test(tail)
    || /Error:\s*socket hang up/.test(tail)
    || /\bUND_ERR_SOCKET\b/.test(tail)
    || /Error:\s*.*ETIMEDOUT/.test(tail)
    || /Error:\s*.*\bEPIPE\b/.test(tail)
    || /AbortError|TimeoutError|The operation was aborted/i.test(tail)
  );
}

/**
 * Extract every test file from the test:chain script, including entries
 * written as `node --test test/x.test.js` (node:test suites also run under
 * plain `node file`, which is how runOne spawns them). Missing the --test
 * form silently dropped suites from CI.
 */
function extractTestFiles(script) {
  return [...String(script || '').matchAll(/node\s+(?:--test\s+)?(test\/[^\s'"]+\.test\.js)/g)].map((m) => m[1]);
}

module.exports = { isTransientFailure, FILE_TIMEOUT_MS, fileTimeoutMs, resolveTestChain, nixNodeOptions, extractTestFiles };

function resolveTestChain(pkg) {
  // NIX/1.0: `npm test` itself is TTS; the raw file list lives in test:chain.
  return String((pkg.scripts && (pkg.scripts['test:chain'] || pkg.scripts.test)) || '');
}

function nixNodeOptions(existing) {
  const flag = '--require=./backend/lib/node-immortality.js';
  const cur = String(existing || '').trim();
  if (cur.includes('node-immortality')) return cur || flag;
  return cur ? `${flag} ${cur}` : flag;
}

function main() {
  const ROOT = path.join(__dirname, '..');
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
  const script = resolveTestChain(pkg);
  const files = extractTestFiles(script);

  if (!files.length) {
    console.error('[tts] no test files found in package.json scripts.test:chain (or scripts.test)');
    process.exit(2);
  }

  function runOne(file) {
    const budget = fileTimeoutMs(file);
    const isolatedStateDir = (!process.env.ZEUS_STATE_DIR && !process.env.SNM_STATE_DIR)
      ? fs.mkdtempSync(path.join(os.tmpdir(), 'zeusai-test-state-'))
      : null;
    const sharedStateDir = process.env.ZEUS_STATE_DIR || process.env.SNM_STATE_DIR || isolatedStateDir;
    const r = spawnSync(process.execPath, [file], {
      cwd: ROOT,
      encoding: 'utf8',
      env: {
        ...process.env,
        DISABLE_SELF_MUTATION: process.env.DISABLE_SELF_MUTATION || '1',
        NODE_ENV: process.env.NODE_ENV || 'test',
        UNICORN_RUNTIME_PROFILE: process.env.UNICORN_RUNTIME_PROFILE || 'stable',
        ZEUS_STATE_DIR: process.env.ZEUS_STATE_DIR || sharedStateDir,
        SNM_STATE_DIR: process.env.SNM_STATE_DIR || sharedStateDir,
        ZACC_ENABLE_ESCUELA: process.env.ZACC_ENABLE_ESCUELA || '0',
        // NIX/1.0 — seal undici/fetch timeouts inside every test child.
        NODE_OPTIONS: nixNodeOptions(process.env.NODE_OPTIONS),
        NIX_QUIET: process.env.NIX_QUIET || '1',
      },
      maxBuffer: 32 * 1024 * 1024,
      timeout: budget,
      killSignal: 'SIGKILL',
    });
    if (isolatedStateDir) fs.rmSync(isolatedStateDir, { recursive: true, force: true });
    if (r.stdout) process.stdout.write(r.stdout);
    if (r.stderr) process.stderr.write(r.stderr);
    // Node sets error.code=ETIMEDOUT on spawnSync timeout; also treat
    // SIGKILL+null status as a timeout so retries always fire in CI.
    const timedOutStrict = Boolean(
      (r.error && (r.error.code === 'ETIMEDOUT' || /ETIMEDOUT/i.test(String(r.error))))
      || (r.signal === 'SIGKILL' && r.status == null)
    );
    if (timedOutStrict) {
      console.warn(`[tts] TIMEOUT ${file} after ${budget}ms`);
    }
    return {
      status: timedOutStrict ? 124 : (r.status == null ? 1 : r.status),
      out: `${r.stdout || ''}\n${r.stderr || ''}\n${timedOutStrict ? 'Error: TTS_FILE_TIMEOUT\n' : ''}`,
      signal: r.signal,
      timedOut: timedOutStrict,
    };
  }

  console.log(`[tts] Transient Test Shield — ${files.length} files (per-file timeout ${FILE_TIMEOUT_MS}ms; api/smoke≤${fileTimeoutMs('test/api.test.js')}ms)`);
  let passed = 0;
  let retried = 0;
  const failures = [];

  for (const file of files) { // full chain — a diagnostic bisect slice here once silently ran only 18 of 263 files in CI
    let result = runOne(file);
    if (result.status === 0) {
      passed += 1;
      continue;
    }
    if (isTransientFailure(result.out, { timedOut: result.timedOut })) {
      console.warn(`[tts] transient failure in ${file} — retrying once`);
      retried += 1;
      result = runOne(file);
      if (result.status === 0) {
        console.log(`[tts] retry OK: ${file}`);
        passed += 1;
        continue;
      }
    }
    console.error(`[tts] FAILED ${file} (exit ${result.status}${result.signal ? ` signal=${result.signal}` : ''}${result.timedOut ? ' timedOut' : ''})`);
    failures.push({ file, status: result.status || 1, timedOut: Boolean(result.timedOut) });
    if (process.env.GITHUB_ACTIONS === 'true') {
      const lines = String(result.out || '').split('\n').filter(Boolean);
      const diag = lines.filter((l) => /not ok|AssertionError|ERR_ASSERTION|✗|❌/.test(l)).slice(0, 4);
      const tail = [...diag, ...lines.slice(-4)].join(' | ').slice(0, 900);
      console.log(`::error title=Failing test file::${file} exit=${result.status} :: ${tail}`);
    }
    // TTS/1.2: keep going so one CI run names every failing file.
  }

  if (failures.length) {
    console.error(`[tts] ${failures.length} failing file(s): ${failures.map((f) => f.file).join(', ')}`);
    if (process.env.GITHUB_STEP_SUMMARY) {
      try {
        const rows = failures.map((f) => `- \`${f.file}\` (exit ${f.status}${f.timedOut ? ', timed out' : ''})`).join('\n');
        fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY,
          `### Application tests — ${failures.length} failing file(s)\n${rows}\n\nPassed: ${passed}/${files.length} (transient retries=${retried})\n`);
      } catch (_) { /* summary is diagnostic only */ }
    }
    process.exit(1);
  }

  console.log(`[tts] all ${passed} tests passed (transient retries=${retried})`);
  process.exit(0);
}

if (require.main === module) {
  main();
}
