'use strict';

process.env.NODE_ENV = 'test';
process.env.DB_PATH = ':memory:';
process.env.DISABLE_SELF_MUTATION = '1';

const assert = require('assert');
const { execFileSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const mll = require('../backend/lib/marketing-learning-ledger');
const sil = require('../backend/lib/distribution-experiments');
const da = require('../backend/lib/distribution-autopilot');

let passed = 0;
function check(name, fn) {
  fn();
  passed += 1;
  console.log(`✓ ${name}`);
}

function withTempDir(fn) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'zeus-wp102-'));
  try {
    return fn(dir);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

check('require() isolation: zero timers/handles on plain import of WP-102 and WP-103', () => {
  const script = `
    require(${JSON.stringify(path.resolve(__dirname, '../backend/lib/distribution-experiments.js'))});
    require(${JSON.stringify(path.resolve(__dirname, '../backend/lib/distribution-autopilot.js'))});
    const active = process._getActiveHandles ? process._getActiveHandles().filter(h => h && h.constructor && (h.constructor.name === 'Timeout' || h.constructor.name === 'Immediate')).length : 0;
    console.log(JSON.stringify({ ok: true, timerHandles: active }));
  `;
  const out = execFileSync(process.execPath, ['-e', script], { encoding: 'utf8', timeout: 10_000 }).trim();
  const parsed = JSON.parse(out.split(/\r?\n/).pop());
  assert.strictEqual(parsed.ok, true);
  assert.strictEqual(parsed.timerHandles, 0);
});

check('loads real approved packs verbatim (Fiverr/Upwork Gigs #1-#5, directories, Social Drafts 1-7)', () => {
  const items = da.loadApprovedPackItems();
  const mpItems = items.filter((i) => i.channel === 'marketplace_fiverr_upwork');
  const dirItems = items.filter((i) => i.channel === 'directory');
  const socialItems = items.filter((i) => i.channel === 'social_meta');
  const emailItems = items.filter((i) => i.channel === 'outreach_email');

  assert.ok(mpItems.length >= 6, `expected >= 6 marketplace items, got ${mpItems.length}`);
  assert.ok(dirItems.length >= 4, `expected >= 4 directory items, got ${dirItems.length}`);
  assert.strictEqual(socialItems.length, 7, `expected 7 social drafts, got ${socialItems.length}`);
  assert.strictEqual(emailItems.length, 1, `expected 1 outreach pack, got ${emailItems.length}`);

  const draft4 = socialItems.find((i) => i.packId === 'social_meta_draft_4');
  assert.ok(draft4 && draft4.externalDraftId === '533480963480688_1214393494497935');
  assert.ok(socialItems.every((i) => i.requiresOwnerApproval === true));
  assert.ok(items.some((i) => i.sku === 'instant-ai-skill-safety-kit'));
  assert.ok(items.some((i) => i.sku === 'instant-scam-clone-shield-kit'));
  assert.ok(items.some((i) => i.sku === 'instant-eaa-wcag-fix-kit'));
});

check('WP-102 enforces autonomyKillSwitch dynamically and skips all actions', () => {
  const res = da.buildDistributionPlan({
    env: { AUTONOMY_KILL_SWITCH: '1' },
    now: '2026-12-30T12:00:00Z',
    ledgerEvents: [],
  });
  assert.strictEqual(res.ok, true);
  assert.strictEqual(res.skipped, true);
  assert.strictEqual(res.reason, 'autonomy_kill_switch');
  assert.strictEqual(res.planned.length, 0);
});

check('WP-102 ranks marketplace_fiverr_upwork first and enforces Dec 23-Jan 3 holiday guard', () => {
  const plan = da.buildDistributionPlan({
    env: {},
    now: '2026-12-30T11:00:00Z', // inside Dec 23 - Jan 3 holiday window
    country: 'RO',
    ledgerEvents: [],
    maxActions: 6,
  });
  assert.strictEqual(plan.skipped, false);
  assert.strictEqual(plan.rankedChannels[0].channel, 'marketplace_fiverr_upwork');
  assert.strictEqual(plan.canonicalCounts.skus, 87);
  assert.strictEqual(plan.canonicalCounts.instantSkus, 49);
  assert.strictEqual(plan.canonicalCounts.instantCoreSkus, 45);
  assert.strictEqual(plan.canonicalCounts.instantSecurityKits, 4);
  assert.strictEqual(plan.canonicalCounts.mcpTools, 28);
  assert.strictEqual(plan.dispatchWindow.open, false);
  assert.strictEqual(plan.dispatchWindow.reason, 'holiday_reopening_guard_dec23_jan03');

  // Zero cold email actions inside holiday guard window.
  assert.strictEqual(plan.planned.filter((a) => a.channel === 'outreach_email').length, 0);
  const blockedEmail = plan.blocked.find((b) => b.channel === 'outreach_email');
  assert.ok(blockedEmail, 'outreach_email pack must appear in blocked list');
  assert.strictEqual(blockedEmail.reason, 'holiday_reopening_guard_dec23_jan03');

  // marketplace_fiverr_upwork capped at 5 (prioritize_active_demand_test weeklyCap).
  const mpPlanned = plan.planned.filter((a) => a.channel === 'marketplace_fiverr_upwork');
  assert.strictEqual(mpPlanned.length, 5);
  assert.ok(plan.planned.every((a) => a.autoPublished === false));
  assert.ok(plan.planned.every((a) => a.requiresOwnerApproval === true));
  assert.ok(plan.planned.every((a) => a.mode === 'prepared_awaiting_approval'));
});

check('WP-102 runDue logs actions + idempotent MLL/1.0 entries without demoting marketplace #1', () => {
  withTempDir((dir) => {
    const actionsPath = path.join(dir, 'actions.jsonl');
    const ledgerPath = path.join(dir, 'events.jsonl');

    const run1 = da.runDue({
      env: {},
      now: '2026-12-30T11:00:00Z',
      actionsFilePath: actionsPath,
      ledgerFilePath: ledgerPath,
      maxActions: 3,
    });
    assert.strictEqual(run1.executed, 3);
    assert.strictEqual(run1.ledgerLogged, 3);
    assert.ok(run1.recordedActions.every((a) => a.channel === 'marketplace_fiverr_upwork'));

    // Second run sees 3/5 weekly cap used and only schedules remaining 2 marketplace items + 1 other.
    const run2 = da.runDue({
      env: {},
      now: '2026-12-30T12:00:00Z',
      actionsFilePath: actionsPath,
      ledgerFilePath: ledgerPath,
      maxActions: 3,
    });
    assert.strictEqual(run2.rankedChannels[0].channel, 'marketplace_fiverr_upwork');
    assert.strictEqual(run2.rankedChannels[0].weeklyUsed, 3);
    assert.strictEqual(run2.rankedChannels[0].weeklyRemaining, 2);
    assert.strictEqual(run2.recordedActions.filter((a) => a.channel === 'marketplace_fiverr_upwork').length, 2);

    // Verify all 6 ledger entries are persisted with honest prep campaignId.
    const ledgerRows = mll.readEvents(ledgerPath);
    assert.strictEqual(ledgerRows.length, 6);
    assert.ok(ledgerRows.every((r) => r.campaignId === 'wp102_queue_prep' && r.dedupKey.startsWith('wp102:')));

    // Verify 3rd run cannot exceed weekly cap of 5 on marketplace_fiverr_upwork.
    const run3 = da.buildDistributionPlan({
      env: {},
      now: '2026-12-30T13:00:00Z',
      actionsFilePath: actionsPath,
      ledgerFilePath: ledgerPath,
      maxActions: 5,
    });
    assert.strictEqual(run3.planned.filter((a) => a.channel === 'marketplace_fiverr_upwork').length, 0);
  });
});

check('WP-102 blocks pause_and_clean channels (weeklyCap=0) and obeys owner approval env', () => {
  const highBounceEvents = Array.from({ length: 10 }, (_, idx) => ({
    at: '2026-12-28T10:00:00Z',
    channel: 'outreach_email',
    type: idx < 2 ? 'outreach_bounce' : 'outreach_send',
    count: 1,
  }));
  const plan = da.buildDistributionPlan({
    env: {},
    now: '2027-01-06T11:00:00Z', // business hours, outside holiday window
    country: 'RO',
    ledgerEvents: highBounceEvents,
    maxActions: 10,
  });
  assert.strictEqual(plan.dispatchWindow.open, true);
  assert.strictEqual(plan.planned.filter((a) => a.channel === 'outreach_email').length, 0);
  const emailCh = plan.rankedChannels.find((c) => c.channel === 'outreach_email');
  assert.strictEqual(emailCh.action, 'pause_and_clean');
  assert.strictEqual(emailCh.weeklyCap, 0);

  // Standing approval alone still blocks social_meta unless ZEUS_SOCIAL_AUTO_POST=1.
  assert.strictEqual(da.canAutoPublishChannel('social_meta', { ZEUS_DISTRIBUTION_APPROVED: '1' }), false);
  assert.strictEqual(da.canAutoPublishChannel('social_meta', { ZEUS_DISTRIBUTION_APPROVED: '1', ZEUS_SOCIAL_AUTO_POST: '1' }), true);
  assert.strictEqual(da.canAutoPublishChannel('social_meta', { ZEUS_DISTRIBUTION_APPROVED: '1', ZEUS_SOCIAL_AUTO_POST: '1', AUTONOMY_KILL_SWITCH: '1' }), false);
});

check('WP-103 enforces $0 cost cap and registers 3 valid frontier-radar seed experiments', () => {
  const exps = sil.loadExperiments({ filePath: path.join(os.tmpdir(), 'nonexistent-wp103.json') });
  assert.strictEqual(exps.length, 3);
  assert.ok(exps.every((e) => e.costCapUsd === 0 && e.freeChannelsOnly === true));
  assert.ok(exps.every((e) => e.finchApproved === false));

  assert.throws(() => sil.validateExperiment({
    ...exps[0],
    id: 'EXP-999',
    costCapUsd: 50,
  }), /free_channels_only_cost_cap_must_be_zero/);

  const emptyEvals = sil.evaluateAllExperiments([], { now: '2026-12-30T15:00:00Z', experiments: exps });
  assert.ok(emptyEvals.every((ev) => ev.verdict === 'pending_data'));
  assert.ok(emptyEvals.every((ev) => ev.observed.paidOrders === 0 && ev.observed.revenueUsd === 0));
});

check('WP-103 computes adopt/drop verdicts strictly from MLL/1.0 and feeds WP-102 modifiers', () => {
  const baseExps = sil.loadExperiments({ filePath: path.join(os.tmpdir(), 'nonexistent-wp103-b.json') });
  const expApproved = { ...baseExps[0], finchApproved: true }; // marketplace_fiverr_upwork
  const expDropped = { ...baseExps[1] }; // organic_scan

  const events = [
    { at: '2027-01-02T10:00:00Z', channel: 'marketplace_fiverr_upwork', type: 'order_paid', amountUsd: 49, count: 1 },
    // 100 organic scans with 0 paid orders triggers dropThreshold on EXP-002.
    { at: '2027-01-05T10:00:00Z', channel: 'organic_scan', type: 'scan', count: 100 },
  ];

  const mods = sil.buildExperimentModifiers(events, {
    now: '2027-01-10T10:00:00Z',
    experiments: [expApproved, expDropped, baseExps[2]],
  });
  assert.deepStrictEqual(mods.adoptedIds, ['EXP-001']);
  assert.deepStrictEqual(mods.droppedIds, ['EXP-002']);
  assert.strictEqual(mods.channelMultipliers.marketplace_fiverr_upwork, 1.25);
  assert.ok(mods.blockedPatterns.includes('free_scanner_to_manifest_cta'));

  // WP-102 blocks social drafts sharing the dropped pattern so nothing is retried blindly.
  const plan = da.buildDistributionPlan({
    env: {},
    now: '2027-01-10T10:00:00Z',
    ledgerEvents: events,
    experiments: [expApproved, expDropped, baseExps[2]],
    maxActions: 10,
  });
  assert.strictEqual(plan.planned.filter((a) => a.actionPattern === 'free_scanner_to_manifest_cta').length, 0);
  assert.ok(plan.blocked.some((b) => b.reason === 'wp103_dropped_pattern:free_scanner_to_manifest_cta'));
  assert.ok(plan.rankedChannels[0].effectivePriority > plan.rankedChannels[0].basePriority);
});

check('WP-103 registerExperiment persists new experiments cleanly', () => {
  withTempDir((dir) => {
    const fp = path.join(dir, 'experiments.json');
    const created = sil.registerExperiment({
      id: 'EXP-004',
      title: 'A2A dual-stack card discovery test',
      channel: 'a2a',
      radarSource: 'docs/agents/WORK_PLAN.md#WP-069',
      hypothesis: 'Publishing JWS-signed A2A v1.0 card increases agent-originated free-scan events within 14 days.',
      costCapUsd: 0,
      freeChannelsOnly: true,
      windowDays: 14,
      windowStart: '2027-01-01T00:00:00Z',
      windowEnd: '2027-01-15T23:59:59Z',
      minSampleSize: 5,
      adoptThreshold: { minInboundEvents: 5 },
      actionPattern: 'a2a_signed_card_test',
    }, { filePath: fp });
    assert.strictEqual(created.id, 'EXP-004');
    const loaded = sil.loadExperiments({ filePath: fp });
    assert.strictEqual(loaded.length, 4);
  });
});

console.log(`✅ distribution-autopilot-and-experiments: ${passed} tests passed`);
