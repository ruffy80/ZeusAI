#!/usr/bin/env node
'use strict';

/**
 * Enterprise pipeline tick — run by cron every 6 hours.
 * Runs due kickoff pipelines (portfolio scan -> proposal -> pack ->
 * PDF -> checklist -> email) and parks them at the owner legal gate.
 * It never signs anything: node scripts/enterprise-pipeline-tick.js [--force]
 */

const path = require('path');

async function main() {
  const pipe = require(path.join(__dirname, '..', 'src', 'commerce', 'enterprise-pipeline'));
  const force = process.argv.includes('--force');
  const results = await pipe.runDue({ force });
  const failed = results.filter((r) => !r.ok);
  console.log(JSON.stringify({
    protocol: pipe.PROTOCOL,
    at: new Date().toISOString(),
    pipelines: pipe.listPipelines().length,
    runs: results.length,
    failed: failed.length,
    results,
  }, null, 2));
}

main().catch((err) => {
  console.error('[enterprise-pipeline-tick]', err && err.message);
  process.exit(1);
});
