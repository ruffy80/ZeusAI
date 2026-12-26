#!/usr/bin/env node
'use strict';

/**
 * Content Autopilot service tick (CAPWATCH/1.0) — run by cron every 6
 * hours. The watcher itself decides which enrollments are due, so this
 * script is a dumb trigger: node scripts/content-autopilot-service-tick.js
 * Exit code is 0 even when individual runs fail; failures are recorded
 * in the watcher runs log (data/content-autopilot-service/runs.jsonl).
 */

const path = require('path');

async function main() {
  const watcher = require(path.join(__dirname, '..', 'src', 'commerce', 'content-autopilot-service'));
  const result = await watcher.runDue({});
  console.log(JSON.stringify({
    protocol: watcher.PROTOCOL,
    at: new Date().toISOString(),
    status: watcher.status(),
    result,
  }, null, 2));
}

main().catch((err) => {
  console.error('[content-autopilot-service-tick]', err && err.message);
  process.exit(1);
});
