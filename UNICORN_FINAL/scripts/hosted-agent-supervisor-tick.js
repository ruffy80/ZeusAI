#!/usr/bin/env node
'use strict';

/**
 * Hosted agent supervisor tick — run by cron every 6 hours.
 * Aggregates the current month per workspace from recorded runs and
 * raises cap/margin/projected-loss alerts (persisted; emailed to
 * ZEUS_OWNER_ALERT_EMAIL when configured):
 * node scripts/hosted-agent-supervisor-tick.js
 */

const path = require('path');

async function main() {
  const sup = require(path.join(__dirname, '..', 'src', 'commerce', 'hosted-agent-supervisor'));
  const alerts = await sup.supervise({});
  console.log(JSON.stringify({
    protocol: sup.PROTOCOL,
    at: new Date().toISOString(),
    workspaces: sup.listWorkspaces().length,
    alertsRaised: alerts.length,
    alerts,
  }, null, 2));
}

main().catch((err) => {
  console.error('[hosted-agent-supervisor-tick]', err && err.message);
  process.exit(1);
});
