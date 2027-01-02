'use strict';

/**
 * da-queue-plan.test.js — WP-163 (Atlas F-3).
 *
 * Proves DA-QUEUE/1.0 consumes the WP-162 service x channel
 * ranked-plan JSON (artifact WP-162-RANKED-PLAN/1.0) as its work
 * source:
 *   1. every cycle's plan carries a per-service work queue covering
 *      all 87 atlas services (queue + blocked), each entry stamped
 *      with serviceId + the CURRENT atlas plan version and the
 *      WP-098 MLL intent row for its channel (WP-111 conformance);
 *   2. each queue entry's channel is exactly the service's own
 *      top-ranked live channel from the WP-162 plan;
 *   3. a channel whose kill threshold is crossed for a service is
 *      demoted out of that service's queue entry, and a pack action
 *      aimed at the killed channel is blocked by the plan guard;
 *   4. stale plan versions, missing intent rows, all-killed services
 *      and exhausted weekly caps are blocked with named reasons —
 *      never queued.
 */

process.env.NODE_ENV = 'test';
process.env.DISABLE_SELF_MUTATION = '1';

const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'wp163-'));
process.env.UNICORN_COMMERCE_DIR = tmp;

const mll = require('../backend/lib/marketing-learning-ledger');
const da = require('../backend/lib/distribution-autopilot');
const atlas = require('../src/commerce/service-client-atlas');
const hunter = require('../src/commerce/upwork-hunter');

let passed = 0;
function check(name, fn) {
  try {
    fn();
    passed += 1;
    console.log('  ✓', name);
  } catch (e) {
    console.error('  ✗', name);
    console.error((e && e.stack) || e);
    process.exit(1);
  }
}

const NOW = '2027-01-05T12:00:00.000Z'; // Tuesday, outside the holiday guard

function recByChannelFrom(plan) {
  const map = {};
  for (const rc of plan.rankedChannels) map[rc.channel] = rc;
  return map;
}

check('work queue covers all 87 services, stamped with serviceId + current atlas version + MLL intent rows', () => {
  const plan = da.buildDistributionPlan({
    env: {},
    now: NOW,
    country: 'RO',
    ledgerEvents: [],
    actionRows: [],
    packItems: [],
  });
  assert.strictEqual(plan.rankedPlanArtifact, 'WP-162-RANKED-PLAN/1.0');
  assert.strictEqual(plan.rankedPlanVersion, atlas.ATLAS_VERSION);
  assert.strictEqual(plan.serviceWorkQueue.length + plan.serviceWorkBlocked.length, 87,
    'queue + blocked must account for every atlas service');
  const seen = new Set();
  for (const entry of plan.serviceWorkQueue) {
    assert.ok(entry.serviceId, 'entry carries serviceId');
    assert.ok(!seen.has(entry.serviceId), 'one queue entry per service');
    seen.add(entry.serviceId);
    assert.strictEqual(entry.atlasPlanVersion, atlas.ATLAS_VERSION);
    assert.ok(entry.mllIntentRow && entry.mllIntentRow.channel === entry.channel,
      'WP-111: queue entry carries the MLL intent row for its channel');
    assert.ok(entry.weeklyCap > 0, 'queued entry has a positive weekly cap');
    assert.ok(entry.atlasChannel, 'entry names its atlas channel code');
  }
});

check('each queue entry channel is the service\'s own top-ranked live channel from the WP-162 plan', () => {
  const report = mll.buildWeeklyReallocationReport([], { generatedAt: NOW });
  const plan = da.buildDistributionPlan({
    env: {}, now: NOW, country: 'RO', ledgerEvents: [], actionRows: [], packItems: [],
  });
  const queue = da.buildServiceWorkQueue(report, recByChannelFrom(plan));
  const byService = new Map(queue.queue.map((e) => [e.serviceId, e]));
  for (const p of report.rankedServicePlans.plans) {
    const entry = byService.get(p.serviceId);
    if (!entry) continue; // blocked entries are proven in the guard checks below
    assert.strictEqual(entry.channel, p.topMllChannel, `${p.serviceId} follows its plan top channel`);
    assert.strictEqual(entry.atlasChannel, p.topChannel);
    assert.strictEqual(entry.atlasPlanVersion, atlas.ATLAS_VERSION);
  }
  assert.ok(queue.queue.length >= 80, 'the overwhelming majority of services queue on an empty ledger');
});

check('guard fixtures: stale version, missing intent row, all-killed and capped channels are blocked, never queued', () => {
  const mkPlan = (serviceId, channels, version) => ({
    serviceId,
    atlasPlanVersion: version || atlas.ATLAS_VERSION,
    topChannel: channels[0] ? channels[0].atlasChannel : null,
    topMllChannel: channels[0] ? channels[0].mllChannel : null,
    rankedChannels: channels,
  });
  const ch = (mllChannel, crossed) => ({
    atlasChannel: 'XX', mllChannel, rank: 1, evidenceTier: 0, hasData: false, killThresholdCrossed: Boolean(crossed),
  });
  const report = {
    rankedServicePlans: {
      atlasVersion: atlas.ATLAS_VERSION,
      plans: [
        mkPlan('svc-stale', [ch('outreach_email', false)], '1999-01-01.0'),
        mkPlan('svc-no-intent', [ch('mystery_channel', false)]),
        mkPlan('svc-all-killed', [ch('outreach_email', true), ch('directory', true)]),
        mkPlan('svc-capped', [ch('outreach_email', false)]),
        mkPlan('svc-live', [ch('directory', false)]),
      ],
    },
  };
  const rec = {
    outreach_email: { channel: 'outreach_email', action: 'maintain_measured_inbound', basePriority: 0.5, effectivePriority: 0.5, weeklyCap: 3, weeklyRemaining: 0 },
    directory: { channel: 'directory', action: 'maintain_measured_inbound', basePriority: 0.4, effectivePriority: 0.4, weeklyCap: 3, weeklyRemaining: 3 },
  };
  const { queue, blocked } = da.buildServiceWorkQueue(report, rec);
  const reasonFor = (sid) => (blocked.find((b) => b.serviceId === sid) || {}).reason;
  assert.strictEqual(reasonFor('svc-stale'), 'superseded_atlas_plan_version');
  assert.strictEqual(reasonFor('svc-no-intent'), 'missing_mll_intent_row');
  assert.strictEqual(reasonFor('svc-all-killed'), 'all_plan_channels_kill_threshold_crossed');
  assert.strictEqual(reasonFor('svc-capped'), 'weekly_allocation_cap_reached');
  assert.deepEqual(queue.map((e) => e.serviceId), ['svc-live']);
});

check('a kill-threshold-crossed channel is demoted out of the service queue entry and blocked for pack actions', () => {
  // 20 submitted Upwork proposals matched to llms-express, zero
  // outcomes -> the WP-162 E1 kill threshold crosses for
  // (instant-llms-express x marketplace_fiverr_upwork).
  for (let i = 0; i < 20; i += 1) {
    hunter.recordDecision({
      jobId: `kill163-${i}`, verdict: 'FIT', reasons: [], classes: [],
      services: [{ serviceId: 'instant-llms-express' }], cheapestServiceUsd: 9,
      domain: null, scanUrl: null, needsScan: false, connectsEstimate: 0,
      title: 'fixture', url: null,
    }, { state: 'submitted', now: () => '2027-01-04T00:00:00.000Z' });
  }

  const summary = hunter.buildOutcomeSummary(hunter.listDecisions());
  const cellRow = summary.rows.find((r) => r.serviceId === 'instant-llms-express');
  assert.ok(cellRow && cellRow.submitted >= 20, 'fixture folds 20 submissions for llms-express');

  const plan = da.buildDistributionPlan({
    env: {},
    now: NOW,
    country: 'RO',
    ledgerEvents: [],
    actionRows: [],
    packItems: [{
      packId: 'kill_probe', channel: 'marketplace_fiverr_upwork', sku: 'instant-llms-express',
      title: 'probe', actionPattern: 'probe_pattern', sourcePack: 'test', requiresOwnerApproval: true,
    }],
  });
  const entry = plan.serviceWorkQueue.find((e) => e.serviceId === 'instant-llms-express');
  assert.ok(!entry || entry.channel !== 'marketplace_fiverr_upwork',
    'the killed marketplace channel is never the llms-express queue channel');
  const blockedRow = plan.blocked.find((b) => b.packId === 'kill_probe');
  assert.ok(blockedRow, 'pack action on the killed channel is blocked');
  assert.strictEqual(blockedRow.reason, 'plan_channel_kill_threshold_crossed');
});

console.log(`\nda-queue-plan: ${passed} checks passed`);
fs.rmSync(tmp, { recursive: true, force: true });
process.exit(0);
