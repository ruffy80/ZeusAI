#!/usr/bin/env node
'use strict';

/**
 * Citation runner tick — run by cron every 6 hours.
 * The runner itself decides which enrollments are due (weekly cadence),
 * so this script is a dumb trigger: node scripts/citation-runner-tick.js [--force]
 * Exit code is 0 even when individual runs fail; failures are recorded
 * in the runner runs log (data/citation-runner/runs.jsonl).
 */

const path = require('path');

async function main() {
  const runner = require(path.join(__dirname, '..', 'src', 'commerce', 'citation-runner'));
  const force = process.argv.includes('--force');
  const results = await runner.runDue({ force });
  const failed = results.filter((r) => !r.ok);
  console.log(JSON.stringify({
    protocol: runner.PROTOCOL,
    at: new Date().toISOString(),
    enrollments: runner.listEnrollments().length,
    runs: results.length,
    failed: failed.length,
    results,
  }, null, 2));
}

main().catch((err) => {
  console.error('[citation-runner-tick]', err && err.message);
  process.exit(1);
});
