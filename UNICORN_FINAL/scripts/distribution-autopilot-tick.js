#!/usr/bin/env node
'use strict';

/**
 * Distribution autopilot tick — run by cron (WP-102 · DA-QUEUE/1.0).
 * Enforces autonomyKillSwitch(), WP-098 weekly per-channel allocation caps,
 * WP-100 winter holiday guard (Dec 23–Jan 3), and owner-approval gating.
 *   node scripts/distribution-autopilot-tick.js [--dry-run] [--max-actions 3]
 * Exit code is 0 even when paused/guarded; skips and blocks are reported honestly.
 */

const path = require('path');

function parseMaxActions(argv) {
  const idx = argv.indexOf('--max-actions');
  if (idx >= 0 && argv[idx + 1]) {
    const n = Number(argv[idx + 1]);
    if (Number.isFinite(n) && n >= 1) return Math.floor(n);
  }
  return 3;
}

function main() {
  const da = require(path.join(__dirname, '..', 'backend', 'lib', 'distribution-autopilot'));
  const dryRun = process.argv.includes('--dry-run');
  const maxActions = parseMaxActions(process.argv);
  const result = da.runDue({ dryRun, maxActions });
  console.log(JSON.stringify({
    protocol: da.PROTOCOL,
    workPlanItem: 'WP-102',
    at: new Date().toISOString(),
    dryRun,
    skipped: result.skipped,
    reason: result.reason,
    executed: result.executed,
    ledgerLogged: result.ledgerLogged,
    plannedCount: result.planned ? result.planned.length : 0,
    blockedCount: result.blocked ? result.blocked.length : 0,
    topChannel: result.rankedChannels && result.rankedChannels[0] ? result.rankedChannels[0].channel : null,
    dispatchWindow: result.dispatchWindow || null,
  }, null, 2));
}

try {
  main();
} catch (err) {
  console.error('[distribution-autopilot-tick]', err && err.message);
  process.exit(1);
}
