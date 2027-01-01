'use strict';

/**
 * Hosted agent supervisor (HAGENT/1.0) — hermetic test.
 * Uses the REAL ai-cost-ledger price table for $/run (gpt-4o $5/1M,
 * gpt-4o-mini $0.15/1M) with an in-memory fake ledger sink, and verifies:
 * run recording with exact measured cost, month aggregation, ledger
 * measurement by task tag, and the supervision alerts — cap warning /
 * reached, margin watch / critical, and projected_loss raised from the
 * first measured runs on the Scale tier math. Alerts dedupe per month.
 */

const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');

process.env.HOSTED_AGENT_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'hagent-'));

const sup = require('../src/commerce/hosted-agent-supervisor');
const ledgerReal = require('../backend/modules/ai-cost-ledger');

const ledgerEntries = [];
const deps = {
  estimateCost: (model, tokens) => ledgerReal.estimateCost(model, tokens),
  ledgerRecord: (entry) => { ledgerEntries.push(entry); return entry; },
  ledgerSummary: (opts) => {
    const byTask = {};
    for (const e of ledgerEntries) {
      if (e.ts < (opts.sinceMs || 0) || e.ts > (opts.untilMs || Date.now())) continue;
      byTask[e.task] = byTask[e.task] || { costUsd: 0, tokens: 0, calls: 0 };
      byTask[e.task].costUsd = +(byTask[e.task].costUsd + e.costUsd).toFixed(8);
      byTask[e.task].tokens += e.tokens;
      byTask[e.task].calls += 1;
    }
    return { byTask };
  },
  sendMail: async () => ({ ok: true, provider: 'fake' }),
};

(async () => {
  const ws = sup.enroll({
    serviceId: 'instant-hosted-agent-starter', orderId: 'FIXTURE-HA-1',
    email: 'buyer@example.com', agentName: 'support-bot',
  });
  assert.ok(ws && ws.limits.runsPerMonth === 70 && ws.priceUSD === 99);
  assert.strictEqual(sup.enroll({ serviceId: 'instant-dfy-fix-starter', orderId: 'X' }), null);

  // Exact $/run from the real price table: 1M tokens on gpt-4o-mini = $0.15.
  const run = sup.recordRun({
    workspaceId: ws.workspaceId, provider: 'openai', model: 'gpt-4o-mini', tokens: 1000000,
  }, deps);
  assert.ok(run);
  assert.strictEqual(run.costUsd, 0.15);
  assert.strictEqual(ledgerEntries.length, 1);
  assert.strictEqual(ledgerEntries[0].task, 'hosted-agent:' + ws.workspaceId);

  // Ledger measurement by task tag.
  const measured = sup.measureFromLedger(ws.workspaceId, {}, deps);
  assert.strictEqual(measured.measured, true);
  assert.strictEqual(measured.calls, 1);
  assert.strictEqual(measured.avgCostPerRun, 0.15);
  const unmeasured = sup.measureFromLedger('agent_nope', {}, deps);
  assert.strictEqual(unmeasured.measured, false);
  assert.strictEqual(unmeasured.avgCostPerRun, null, 'no entries -> null, never estimated');

  // Month stats after 2 more runs.
  sup.recordRun({ workspaceId: ws.workspaceId, provider: 'openai', model: 'gpt-4o-mini', tokens: 1000000 }, deps);
  sup.recordRun({ workspaceId: ws.workspaceId, provider: 'openai', model: 'gpt-4o-mini', tokens: 1000000 }, deps);
  const stats = sup.monthStats(ws.workspaceId, Date.now());
  assert.strictEqual(stats.runs, 3);
  assert.strictEqual(stats.totalCostUsd, 0.45);
  assert.strictEqual(stats.avgCostPerRun, 0.15);

  // Projected loss: avg $0.15/run x 70-run cap = $10.50 < $99 -> no alert yet.
  let alerts = await sup.supervise({ deps });
  assert.strictEqual(alerts.length, 0, 'healthy workspace raises nothing');

  // Expensive model: gpt-4o at 500k tokens/run = $2.50/run. 32 runs = $80.00
  // (+ $0.45 earlier = $80.45) month cost on the $99 Starter tier repriced by
  // SUBSCRIPTION-REPRICE/1.0 (WP-151) (>= 80% = $79.20) -> margin_critical;
  // avg x cap > $99 -> projected_loss. (Runs recorded in bulk through recordRun.)
  for (let i = 0; i < 32; i++) {
    sup.recordRun({ workspaceId: ws.workspaceId, provider: 'openai', model: 'gpt-4o', tokens: 500000 }, deps);
  }
  alerts = await sup.supervise({ deps });
  const types = alerts.map((a) => a.type).sort();
  assert.ok(types.includes('margin_critical'), 'margin_critical raised: ' + types.join(','));
  assert.ok(types.includes('projected_loss'), 'projected_loss raised: ' + types.join(','));
  const crit = alerts.find((a) => a.type === 'margin_critical');
  assert.ok(crit.stats.totalCostUsd >= 0.8 * 99, 'critical threshold from measured cost');
  assert.strictEqual(crit.emailed, 'not_configured', 'no owner email configured -> recorded honestly');

  // Dedupe: a second sweep in the same month raises nothing new.
  alerts = await sup.supervise({ deps });
  assert.strictEqual(alerts.length, 0, 'alerts dedupe per workspace+type+month');

  // Cap: 35 more runs -> 70 recorded (3 + 32 + 35), exactly at the 70-run
  // Starter cap. (WP-151 landing decision: the Starter cap was cut 100 -> 70
  // so the $99 price keeps worst-case net/run >= the WP-091 $1.00 floor —
  // $71.28 / 70 = $1.02. The margin block above stays 32 runs.)
  for (let i = 0; i < 35; i++) {
    sup.recordRun({ workspaceId: ws.workspaceId, provider: 'openai', model: 'gpt-4o-mini', tokens: 1000 }, deps);
  }
  alerts = await sup.supervise({ deps });
  assert.ok(alerts.some((a) => a.type === 'runs_cap_reached'), 'cap reached alert');

  // Owner email configured -> alert is emailed.
  const ws2 = sup.enroll({ serviceId: 'instant-hosted-agent-growth', orderId: 'FIXTURE-HA-2', agentName: 'ops' });
  for (let i = 0; i < 800; i++) {
    sup.recordRun({ workspaceId: ws2.workspaceId, provider: 'openai', model: 'gpt-4o-mini', tokens: 1000 }, deps);
  }
  const mailed = [];
  alerts = await sup.supervise({
    ownerEmail: 'owner@example.com',
    deps: Object.assign({}, deps, { sendMail: async (m) => { mailed.push(m); return { ok: true }; } }),
  });
  assert.ok(alerts.some((a) => a.type === 'runs_cap_warning' && a.emailed === 'sent'), 'cap warning emailed to owner');
  assert.ok(mailed.length >= 1);

  console.log('hosted-agent-supervisor.test.js: PASS');
})().catch((err) => { console.error(err); process.exit(1); });
