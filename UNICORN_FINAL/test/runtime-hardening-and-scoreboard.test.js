'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');

async function main() {
  let passed = 0;
  async function check(name, fn) {
    await fn();
    passed += 1;
    console.log(`✓ ${name}`);
  }

  // 1. COST-CAP/1.0 runtime enforcement in src/modules/ai-router.js
  await check('ai-router.js enforces COST-CAP/1.0 fail-closed and records usage when allowed', async () => {
    const aiRouter = require('../src/modules/ai-router');
    let calledProvider = false;
    const mockChain = [['mock', async () => {
      calledProvider = true;
      return { provider: 'mock', text: 'ok', usage: { total_tokens: 1000 } };
    }]];

    // Over-cap -> must fail closed BEFORE calling provider
    let overCapErr = null;
    try {
      await aiRouter.infer(
        {
          prompt: 'hi',
          subscriber: { skuId: 'instant-hosted-agent-starter', subscriberId: 'u1', listPriceUsd: 49, nextCallEstUsd: 1 },
        },
        {
          chain: mockChain,
          costGuardDeps: { getMonthlySpendUsd: () => 50 },
        }
      );
    } catch (e) { overCapErr = e; }
    assert.ok(overCapErr, 'expected cost_cap_exceeded error');
    assert.strictEqual(overCapErr.code, 'cost_cap_exceeded');
    assert.strictEqual(overCapErr.mode, 'deterministic_only');
    assert.strictEqual(calledProvider, false, 'provider must not be called when over cap');

    // Ledger unavailable -> must fail closed
    let ledgerErr = null;
    try {
      await aiRouter.infer(
        {
          prompt: 'hi',
          subscriber: { skuId: 'instant-hosted-agent-starter', subscriberId: 'u1', listPriceUsd: 49, nextCallEstUsd: 0.01 },
        },
        {
          chain: mockChain,
          costGuardDeps: { getMonthlySpendUsd: () => { throw new Error('disk_down'); } },
        }
      );
    } catch (e) { ledgerErr = e; }
    assert.ok(ledgerErr && ledgerErr.code === 'cost_cap_exceeded', 'ledger failure must fail closed');
    assert.strictEqual(ledgerErr.budget.reason, 'ledger_unavailable');
    assert.strictEqual(calledProvider, false);

    // Within cap -> calls provider and records real cost into injected ledger
    const recorded = [];
    const okRes = await aiRouter.infer(
      {
        prompt: 'hi',
        model: 'gpt-4o-mini',
        subscriber: { skuId: 'instant-hosted-agent-starter', subscriberId: 'u2', listPriceUsd: 49, nextCallEstUsd: 0.01 },
      },
      {
        chain: mockChain,
        costGuardDeps: {
          getMonthlySpendUsd: () => 0,
          ledger: { record: (e) => { recorded.push(e); return e; } },
        },
      }
    );
    assert.strictEqual(calledProvider, true);
    assert.strictEqual(okRes.costRecorded, true);
    assert.strictEqual(recorded.length, 1);
    assert.strictEqual(recorded[0].task, 'sub:instant-hosted-agent-starter:u2');
  });

  // 2. COST-CAP/1.0 runtime enforcement in backend/modules/multi-model-router.js
  await check('multi-model-router.js blocks over-cap subscribers fail-closed before cache/providers', async () => {
    const Module = require('module');
    const origLoad = Module._load;
    let multi;
    try {
      multi = require('../backend/modules/multi-model-router');
    } catch (e) {
      if (e && e.code !== 'MODULE_NOT_FOUND') throw e;
      Module._load = function (request, parent, isMain) {
        if (request === 'axios') return { post: async () => { throw new Error('axios_stub_must_not_be_called'); } };
        return origLoad.apply(this, arguments);
      };
      try {
        multi = require('../backend/modules/multi-model-router');
      } finally {
        Module._load = origLoad;
      }
    }
    let err = null;
    try {
      await multi.ask('hello', {
        subscriber: { skuId: 'instant-content-autopilot', subscriberId: 's1', listPriceUsd: 29, nextCallEstUsd: 0.5 },
        costGuardDeps: { getMonthlySpendUsd: () => 99 },
      });
    } catch (e) { err = e; }
    assert.ok(err, 'expected error from MultiRouter over-cap');
    assert.strictEqual(err.code, 'cost_cap_exceeded');
    assert.strictEqual(err.mode, 'deterministic_only');
  });

  // 3. DOC-RADAR/1.0 scheduler lifecycle & kill-switch
  await check('doc-radar.js scheduler is pure on require, honors kill-switch, starts and stops cleanly', async () => {
    const radar = require('../backend/lib/doc-radar');
    assert.strictEqual(typeof radar.startScheduler, 'function');
    assert.strictEqual(typeof radar.stopScheduler, 'function');
    assert.strictEqual(typeof radar.getSchedulerStatus, 'function');

    const before = radar.getSchedulerStatus();
    assert.strictEqual(before.running, false);

    // Kill-switch test
    const prev = process.env.DISABLE_DOC_RADAR_SCHEDULER;
    process.env.DISABLE_DOC_RADAR_SCHEDULER = '1';
    try {
      const dis = radar.startScheduler({ intervalMs: 60000 });
      assert.strictEqual(dis.started, false);
      assert.strictEqual(dis.reason, 'disabled_by_env');
    } finally {
      if (prev === undefined) delete process.env.DISABLE_DOC_RADAR_SCHEDULER;
      else process.env.DISABLE_DOC_RADAR_SCHEDULER = prev;
    }

    const st = radar.startScheduler({ intervalMs: 60000 });
    assert.strictEqual(st.started, true);
    assert.strictEqual(st.running, true);
    const dup = radar.startScheduler({ intervalMs: 60000 });
    assert.strictEqual(dup.started, false);
    assert.strictEqual(dup.reason, 'already_running');
    const stopped = radar.stopScheduler();
    assert.strictEqual(stopped.running, false);
  });

  // 4. PROFIT-BOARD/1.0 honest truth scoreboard & fail-soft reads
  await check('profit-scoreboard.js reports observed metrics, fails soft per dep, and lists open blockers', async () => {
    const board = require('../backend/lib/profit-scoreboard');
    const snap = board.buildScoreboard({
      nowMs: Date.UTC(2027, 0, 1),
      settlements: {
        readSettlementLedger: () => ({
          ok: true,
          totals: {
            grossRevenueUsd: 0,
            paymentRailFeesUsd: 0,
            affiliateLiabilityUsd: 0,
            aiFulfillmentCostUsd: 0,
            trueNetProfitUsd: 0,
            netMarginPct: null,
            trailing30dNetUsd: 0,
            trailing30dAiCostUsd: 0,
            trailing30dProfitUsd: 0,
            economicsReady: true,
          },
          records: [],
        }),
      },
      aiCostLedger: { summary: () => { throw new Error('ledger_boom'); } },
      docRadar: { OFFICIAL_DOC_SOURCES: [{ id: 'a' }], getSchedulerStatus: () => ({ running: false }) },
      worldIntel: { summarize: () => ({ totalSignals: 3, freshCount: 3, staleCount: 0, byCategory: { standards_update: 3 } }) },
      evolutionPipeline: { buildEvolutionQueue: () => ({ topProposals: [{}], blockedOwnerOnly: [{}], totalCandidates: 2 }) },
      learningLoop: { computeWeights: () => ({ totalOutcomes: 0, weights: {} }) },
    });

    assert.strictEqual(snap.ok, true);
    assert.strictEqual(snap.protocol, 'PROFIT-BOARD/1.0');
    assert.strictEqual(snap.truthPolicy, 'observed_only_no_estimates');
    assert.strictEqual(snap.revenue.available, true);
    assert.strictEqual(snap.revenue.grossRevenueUsd, 0);
    assert.strictEqual(snap.aiSpend.available, false);
    assert.strictEqual(snap.costGuard.runtimeWired, true);
    assert.strictEqual(snap.intelligence.worldIntel.totalSignals, 3);
    assert.ok(snap.openBlockers.some((b) => b.id === 'issue-1092'));
  });

  // 5. Wiring contract in backend/index.js
  await check('backend/index.js exposes /api/profit/scoreboard and starts DOC-RADAR/1.0 scheduler safely', async () => {
    const src = fs.readFileSync(path.join(ROOT, 'backend', 'index.js'), 'utf8');
    assert.ok(src.includes("app.get('/api/profit/scoreboard'"), 'missing scoreboard route');
    assert.ok(src.includes('radar.getSchedulerStatus()'), 'missing scheduler status on /api/doc-radar/sources');
    assert.ok(src.includes('docRadar.startScheduler('), 'missing docRadar.startScheduler startup hook');
    assert.ok(src.includes("DISABLE_DOC_RADAR_SCHEDULER !== '1'"), 'missing scheduler kill-switch guard');
    assert.ok(src.includes("process.env.NODE_ENV !== 'test'"), 'missing test-env guard for scheduler');
  });

  console.log(`✅ runtime-hardening-and-scoreboard: ${passed} tests passed`);
}

main().catch((err) => {
  console.error('FAIL:', err);
  process.exit(1);
});
