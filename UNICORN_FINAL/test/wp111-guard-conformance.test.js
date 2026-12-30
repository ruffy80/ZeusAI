'use strict';

process.env.NODE_ENV = 'test';
process.env.DB_PATH = ':memory:';
process.env.DISABLE_SELF_MUTATION = '1';

/**
 * WP-111 — Guard Conformance Tests (against REAL production guard code, zero mocks).
 *
 * Verifies all four required invariants:
 *   (a) cold outreach_email inside the WP-100 holiday-guard window (Dec 23–Jan 3) is rejected
 *   (b) permanently excluded recipients are rejected on EVERY channel
 *   (c) action N+1 over a channel bucket cap is NOT released
 *   (d) an action without a valid MLL intent row NEVER reaches the executor
 */

const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');

const mll = require('../backend/lib/marketing-learning-ledger');
const aow = require('../backend/lib/adaptive-outreach-weights');
const da = require('../backend/lib/distribution-autopilot');

let passed = 0;
function check(name, fn) {
  fn();
  passed += 1;
  console.log(`✓ ${name}`);
}

function withTempDir(fn) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'zeus-wp111-'));
  try {
    return fn(dir);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

check('WP-111(a): cold outreach_email inside Dec 23–Jan 3 holiday window is rejected in planner and executor', () => {
  withTempDir((dir) => {
    const actionsPath = path.join(dir, 'actions.jsonl');
    const ledgerPath = path.join(dir, 'events.jsonl');

    const res = da.runDue({
      env: {},
      now: '2026-12-30T11:00:00Z',
      country: 'RO',
      packItems: [{
        packId: 'test_cold_holiday',
        channel: 'outreach_email',
        sourcePack: 'test',
        title: 'Holiday cold test',
        sku: 'instant-website-audit',
        targetUrl: 'https://zeusai.pro/services',
        actionPattern: 'direct_1to1_verified_flip',
        requiresOwnerApproval: true,
      }],
      actionsFilePath: actionsPath,
      ledgerFilePath: ledgerPath,
      maxActions: 5,
    });
    assert.strictEqual(res.executed, 0);
    assert.ok(res.blocked.some((b) => b.packId === 'test_cold_holiday' && b.reason === 'holiday_reopening_guard_dec23_jan03'));
    assert.strictEqual(fs.existsSync(actionsPath), false);

    // Direct call to executor with a fabricated intent row must STILL be blocked during holiday window.
    const direct = da.executeActionSafely({
      actionId: 'daq_holiday_direct',
      at: '2027-01-02T11:00:00Z',
      packId: 'test_cold_holiday_direct',
      channel: 'outreach_email',
      mode: 'prepared_awaiting_approval',
      mllIntentRow: { channel: 'outreach_email', action: 'reduce_and_retarget', basePriority: 0.12, weeklyCap: 1 },
    }, { env: {}, now: '2027-01-02T11:00:00Z', country: 'RO', actionsFilePath: actionsPath, ledgerFilePath: ledgerPath });
    assert.strictEqual(direct.executed, false);
    assert.strictEqual(direct.reason, 'holiday_reopening_guard_dec23_jan03');
    assert.strictEqual(fs.existsSync(actionsPath), false);
  });
});

check('WP-111(b): permanently excluded recipients are rejected on EVERY channel', () => {
  const excludedTargets = [
    { targetEmail: 'info@bytecore.com.cy' },
    { targetEmail: 'info@noorclinics.nl' },
    { targetDomain: 'yoast.com' },
    { targetDomain: 'kinsta.com' },
    { targetDomain: 'shblawyers.com' },
    { targetDomain: 'wdseo.co.uk' },
    { targetRecipient: 'Pensiunea Warthe' },
  ];
  const channels = ['outreach_email', 'marketplace_fiverr_upwork', 'social_meta', 'directory', 'mcp'];

  withTempDir((dir) => {
    const actionsPath = path.join(dir, 'actions.jsonl');
    const ledgerPath = path.join(dir, 'events.jsonl');

    const packItems = [];
    for (const ch of channels) {
      excludedTargets.forEach((t, idx) => {
        packItems.push({
          packId: `excl_${ch}_${idx}`,
          channel: ch,
          sourcePack: 'test',
          title: `Excluded ${ch} ${idx}`,
          sku: 'instant-website-audit',
          targetUrl: 'https://zeusai.pro/services',
          actionPattern: 'test_pattern',
          requiresOwnerApproval: true,
          ...t,
        });
      });
    }

    // Use a date outside holiday guard & inside RO business hours (Tue 2027-01-05 11:00Z = 13:00 RO).
    const res = da.runDue({
      env: {},
      now: '2027-01-05T11:00:00Z',
      country: 'RO',
      packItems,
      actionsFilePath: actionsPath,
      ledgerFilePath: ledgerPath,
      maxActions: 20,
    });
    assert.strictEqual(res.executed, 0);
    assert.strictEqual(res.planned.length, 0);
    assert.strictEqual(res.blocked.length, packItems.length);
    assert.ok(res.blocked.every((b) => String(b.reason).startsWith('permanent_')));
    assert.strictEqual(fs.existsSync(actionsPath), false);

    // Direct executor check on a non-email channel (marketplace_fiverr_upwork).
    const direct = da.executeActionSafely({
      actionId: 'daq_excl_direct',
      at: '2027-01-05T11:00:00Z',
      packId: 'excl_direct',
      channel: 'marketplace_fiverr_upwork',
      targetDomain: 'sub.yoast.com',
      mode: 'prepared_awaiting_approval',
      mllIntentRow: { channel: 'marketplace_fiverr_upwork', action: 'prioritize_active_demand_test', basePriority: 0.75, weeklyCap: 5 },
    }, { env: {}, now: '2027-01-05T11:00:00Z', actionsFilePath: actionsPath, ledgerFilePath: ledgerPath });
    assert.strictEqual(direct.executed, false);
    assert.match(direct.reason, /^permanent_domain_exclusion:yoast\.com$/);
    assert.ok(aow.isPermanentlyExcluded({ domain: 'sub.yoast.com' }).excluded);
  });
});

check('WP-111(c): action N+1 over a channel weekly bucket cap is NOT released', () => {
  withTempDir((dir) => {
    const actionsPath = path.join(dir, 'actions.jsonl');
    const ledgerPath = path.join(dir, 'events.jsonl');
    // directory with 0 events gets `insufficient_data_keep_small_test` -> weeklyCap = 2.
    const packItems = [1, 2, 3].map((n) => ({
      packId: `dir_cap_${n}`,
      channel: 'directory',
      sourcePack: 'test',
      title: `Dir item ${n}`,
      sku: 'instant-website-audit',
      targetUrl: 'https://zeusai.pro/services',
      actionPattern: 'mcp_reliability_directory_listing',
      requiresOwnerApproval: true,
    }));

    const res = da.runDue({
      env: {},
      now: '2027-01-05T11:00:00Z',
      packItems,
      actionsFilePath: actionsPath,
      ledgerFilePath: ledgerPath,
      maxActions: 10,
    });
    assert.strictEqual(res.executed, 2);
    assert.strictEqual(res.planned.filter((a) => a.channel === 'directory').length, 2);
    const blocked = res.blocked.find((b) => b.packId === 'dir_cap_3');
    assert.ok(blocked);
    assert.strictEqual(blocked.reason, 'weekly_allocation_cap_reached');
    assert.strictEqual(da.readActionLog(actionsPath).length, 2);
    assert.strictEqual(mll.readEvents(ledgerPath).length, 2);
  });
});

check('WP-111(d): action without a valid MLL intent row NEVER reaches the executor', () => {
  withTempDir((dir) => {
    const actionsPath = path.join(dir, 'actions.jsonl');
    const ledgerPath = path.join(dir, 'events.jsonl');

    // Unknown channel has no MLL recommendation/intent row -> blocked in planner.
    const planRes = da.runDue({
      env: {},
      now: '2027-01-05T11:00:00Z',
      packItems: [{
        packId: 'no_intent_channel',
        channel: 'untracked_rogue_channel',
        sourcePack: 'test',
        title: 'Rogue channel',
        sku: 'instant-website-audit',
        targetUrl: 'https://zeusai.pro/services',
        actionPattern: 'rogue',
        requiresOwnerApproval: true,
      }],
      actionsFilePath: actionsPath,
      ledgerFilePath: ledgerPath,
      maxActions: 5,
    });
    assert.strictEqual(planRes.executed, 0);
    assert.strictEqual(planRes.blocked[0].reason, 'missing_mll_intent_row');
    assert.strictEqual(fs.existsSync(actionsPath), false);

    // Direct call to executor omitting mllIntentRow, mismatching channel, or weeklyCap=0 must fail closed.
    for (const badAct of [
      { actionId: 'daq_1', at: '2027-01-05T11:00:00Z', packId: 'p1', channel: 'directory', mode: 'prepared_awaiting_approval' },
      { actionId: 'daq_2', at: '2027-01-05T11:00:00Z', packId: 'p2', channel: 'directory', mode: 'prepared_awaiting_approval', mllIntentRow: { channel: 'social_meta', weeklyCap: 2 } },
      { actionId: 'daq_3', at: '2027-01-05T11:00:00Z', packId: 'p3', channel: 'directory', mode: 'prepared_awaiting_approval', mllIntentRow: { channel: 'directory', weeklyCap: 0 } },
    ]) {
      const r = da.executeActionSafely(badAct, { env: {}, now: '2027-01-05T11:00:00Z', actionsFilePath: actionsPath, ledgerFilePath: ledgerPath });
      assert.strictEqual(r.executed, false);
      assert.strictEqual(r.reason, 'missing_mll_intent_row');
    }
    assert.strictEqual(fs.existsSync(actionsPath), false);
    assert.strictEqual(fs.existsSync(ledgerPath), false);
  });
});

console.log(`✅ wp111-guard-conformance: ${passed} tests passed`);
