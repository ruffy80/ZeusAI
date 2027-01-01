#!/usr/bin/env node
'use strict';

/**
 * RAG refresh runner tick — run by cron every 6 hours.
 * The runner itself decides which enrollments are due (monthly, weekly, or
 * daily cadence per tier) and skips paused_unpaid enrollments:
 * node scripts/rag-refresh-tick.js [--force]
 * Exit code is 0 even when individual runs fail; failures are recorded in
 * data/rag-refresh/runs.jsonl.
 */

const path = require('path');

async function main() {
  const runner = require(path.join(__dirname, '..', 'src', 'commerce', 'rag-refresh-runner'));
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
  console.error('[rag-refresh-tick]', err && err.message);
  process.exit(1);
});
