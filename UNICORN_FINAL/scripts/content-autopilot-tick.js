#!/usr/bin/env node
'use strict';

/**
 * Content autopilot tick — run by cron every 6 hours (CAP/1.0).
 * The module itself enforces the conservative cadence (at most one new
 * article per 24h, one refresh per run) and the master kill-switch, so
 * this script is a dumb trigger:
 *   node scripts/content-autopilot-tick.js [--force]
 * Exit code is 0 even when a draft is held; holds and skips are recorded
 * in the module runs log (data/content-autopilot/runs.jsonl).
 */

const path = require('path');

async function main() {
  const cap = require(path.join(__dirname, '..', 'src', 'seo', 'content-autopilot'));
  const force = process.argv.includes('--force');
  const result = await cap.runDue({ force });
  console.log(JSON.stringify({
    protocol: cap.PROTOCOL,
    at: new Date().toISOString(),
    articles: cap.listArticles().length,
    result,
  }, null, 2));
}

main().catch((err) => {
  console.error('[content-autopilot-tick]', err && err.message);
  process.exit(1);
});
