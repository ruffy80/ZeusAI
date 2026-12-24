#!/usr/bin/env node
'use strict';

/**
 * Monitor scheduler tick — run by cron every 6 hours.
 * The scheduler itself decides which enrollments are due (weekly cadence),
 * so this script is a dumb trigger: node scripts/monitor-scheduler-tick.js [--force]
 * Exit code is 0 even when individual runs fail; failures are recorded in
 * the scheduler runs log (data/monitor-scheduler/runs.jsonl).
 */

const path = require('path');

async function main() {
  const scheduler = require(path.join(__dirname, '..', 'src', 'commerce', 'monitor-scheduler'));
  const force = process.argv.includes('--force');
  const results = await scheduler.runDue({ force });
  const failed = results.filter((r) => !r.ok);
  console.log(JSON.stringify({
    protocol: scheduler.PROTOCOL,
    at: new Date().toISOString(),
    enrollments: scheduler.listEnrollments().length,
    runs: results.length,
    failed: failed.length,
    results,
  }, null, 2));
}

main().catch((err) => {
  console.error('[monitor-scheduler-tick]', err && err.message);
  process.exit(1);
});
