#!/usr/bin/env node
'use strict';

/**
 * DFY watcher tick — run by cron every 6 hours.
 * The watcher itself decides which enrollments are due, so this script
 * is a dumb trigger: node scripts/dfy-watcher-tick.js [--force]
 * Exit code is 0 even when individual runs fail; failures are recorded
 * in the watcher runs log (data/dfy-watcher/runs.jsonl).
 */

const path = require('path');

async function main() {
  const watcher = require(path.join(__dirname, '..', 'src', 'commerce', 'dfy-automation'));
  const force = process.argv.includes('--force');
  const results = await watcher.runDue({ force });
  const failed = results.filter((r) => !r.ok);
  console.log(JSON.stringify({
    protocol: watcher.PROTOCOL,
    at: new Date().toISOString(),
    enrollments: watcher.listEnrollments().length,
    runs: results.length,
    failed: failed.length,
    results,
  }, null, 2));
}

main().catch((err) => {
  console.error('[dfy-watcher-tick]', err && err.message);
  process.exit(1);
});
