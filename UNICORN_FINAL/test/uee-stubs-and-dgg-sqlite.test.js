'use strict';

process.env.NODE_ENV = 'test';
process.env.DISABLE_SELF_MUTATION = '1';
process.env.DB_PATH = ':memory:';

const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');

const ROOT = path.join(__dirname, '..');

let passed = 0;
async function check(name, fn) {
  try {
    await fn();
    console.log('✓', name);
    passed += 1;
  } catch (e) {
    console.error('✗', name);
    console.error((e && e.stack) || e);
    process.exit(1);
  }
}

async function main() {
  const fcb = require('../backend/modules/FutureCompatibilityBridge');
  const tdp = require('../backend/modules/TemporalDataProcessor');
  const tdl = require('../backend/modules/TemporalDataLayer');
  const dgg = require('../backend/lib/governance-proof-ledger');
  const futureState = require('../backend/modules/future-state-ai');
  const usiReasoning = require('../backend/modules/usi-reasoning');

  let sqliteAvailable = false;
  try {
    require('better-sqlite3');
    sqliteAvailable = true;
  } catch (_) {}

  if (process.env.CI === 'true') {
    assert.strictEqual(sqliteAvailable, true, 'CI must verify DGG-PROOF/1.0 SQLite persistence with real better-sqlite3');
  }

  await check('UEE upgraded files keep single ownership header (no 200-line duplication)', () => {
    for (const rel of ['backend/modules/FutureCompatibilityBridge.js', 'backend/modules/TemporalDataProcessor.js']) {
      const src = fs.readFileSync(path.join(ROOT, rel), 'utf8');
      const count = (src.match(/\/\/ OWNERSHIP:/g) || []).length;
      assert.strictEqual(count, 1, `${rel} should have exactly 1 OWNERSHIP header, found ${count}`);
    }
    assert.strictEqual(tdl, tdp, 'TemporalDataLayer must re-export upgraded TemporalDataProcessor');
  });

  await check('FutureCompatibilityBridge checks runtime semver, builtins, schema diffs & protocol negotiation', async () => {
    const status = fcb.getStatus();
    assert.strictEqual(status.ok, true);
    assert.ok(status.capabilities.includes('runtime-semver-check'));
    assert.ok(status.capabilities.includes('api-schema-diff'));
    assert.ok(status.capabilities.includes('protocol-negotiation'));

    const compatOk = fcb.checkRuntimeCompatibility({
      nodeVersion: 'v22.14.0',
      enginesRange: '>=22 <26',
      requiredBuiltins: ['crypto', 'fs'],
    });
    assert.strictEqual(compatOk.ok, true);
    assert.strictEqual(compatOk.satisfiesEngines, true);
    assert.deepStrictEqual(compatOk.missingBuiltins, []);

    const compatBad = fcb.checkRuntimeCompatibility({
      nodeVersion: 'v18.20.0',
      enginesRange: '>=22 <26',
      requiredBuiltins: ['crypto', 'definitely_missing_builtin_xyz'],
    });
    assert.strictEqual(compatBad.ok, false);
    assert.strictEqual(compatBad.satisfiesEngines, false);
    assert.deepStrictEqual(compatBad.missingBuiltins, ['definitely_missing_builtin_xyz']);

    const diffAdditive = fcb.checkApiSchemaDiff(
      { fields: { id: { type: 'string', required: true } }, endpoints: ['GET /api/health'] },
      { fields: { id: { type: 'string', required: true }, note: { type: 'string', required: false } }, endpoints: ['GET /api/health', 'GET /api/status'] }
    );
    assert.strictEqual(diffAdditive.compatible, true);
    assert.strictEqual(diffAdditive.suggestedBump, 'minor');
    assert.strictEqual(diffAdditive.additiveCount, 2);

    const diffBreaking = fcb.checkApiSchemaDiff(
      { fields: { id: { type: 'string', required: true }, count: { type: 'number', required: false } }, endpoints: ['GET /api/old'] },
      { fields: { id: { type: 'number', required: true }, count: { type: 'number', required: true } }, endpoints: [] }
    );
    assert.strictEqual(diffBreaking.compatible, false);
    assert.strictEqual(diffBreaking.suggestedBump, 'major');
    assert.ok(diffBreaking.breakingCount >= 3);

    const neg = fcb.checkProtocolNegotiation(
      ['DGG-PROOF/1.0', 'DGG-PROOF/1.2'],
      ['DGG-PROOF/1.0', 'DGG-PROOF/1.2', 'DGG-PROOF/2.0']
    );
    assert.strictEqual(neg.ok, true);
    assert.strictEqual(neg.negotiated, 'DGG-PROOF/1.2');

    const negDate = fcb.checkProtocolNegotiation(['2025-03-26', '2025-11-25'], ['2025-11-25', '2026-01-01']);
    assert.strictEqual(negDate.negotiated, '2025-11-25');

    const proc = await fcb.process({ action: 'negotiate', clientVersions: ['1.0', '2.1'], serverVersions: ['2.1', '3.0'] });
    assert.strictEqual(proc.status, 'operational');
    assert.strictEqual(proc.mode, 'protocol-negotiation');
    assert.strictEqual(proc.result.negotiated, '2.1');
  });

  await check('TemporalDataProcessor preserves .input echo, aggregates windows & detects anomalies', async () => {
    tdp.reset();
    const echoed = await tdp.process('zeusai.pro');
    assert.strictEqual(echoed.status, 'operational');
    assert.strictEqual(echoed.input, 'zeusai.pro');

    const base = 1700000000000;
    const pts = [
      { ts: base + 0, value: 10 },
      { ts: base + 10000, value: 12 },
      { ts: base + 20000, value: 11 },
      { ts: base + 30000, value: 10 },
      { ts: base + 40000, value: 11 },
      { ts: base + 50000, value: 10 },
      { ts: base + 60000, value: 12 },
      { ts: base + 70000, value: 11 },
      { ts: base + 80000, value: 10 },
      { ts: base + 150000, value: 90 }, // gap + spike
      { ts: base + 140000, value: 11 }, // out of order
    ];

    const processed = await tdp.process({ points: pts, zThreshold: 2.2 });
    assert.strictEqual(processed.input.zThreshold, 2.2);
    assert.strictEqual(processed.aggregation.count, pts.length);
    assert.strictEqual(processed.aggregation.min, 10);
    assert.strictEqual(processed.aggregation.max, 90);
    assert.strictEqual(processed.aggregation.outOfOrderCount, 1);
    assert.ok(processed.aggregation.p95 >= processed.aggregation.p50);
    assert.ok(processed.aggregation.slopePerSec > 0);

    const types = new Set(processed.anomalies.anomalies.map((a) => a.type));
    assert.ok(types.has('zscore_spike'), 'must detect z-score spike');
    assert.ok(types.has('missing_interval_gap'), 'must detect missing interval gap');
    assert.ok(types.has('out_of_order_timestamp'), 'must detect out-of-order timestamp');

    const win = tdp.aggregateWindow(pts, { windowMs: 30000, now: base + 150000 });
    assert.strictEqual(win.count, 2);

    tdp.ingest('latency_ms', { ts: base, value: 42 });
    assert.strictEqual(tdp.getSeries('latency_ms').length, 1);
    assert.strictEqual(tdp.getSeries('latency_ms')[0].value, 42);
  });

  await check('DGG-PROOF/1.0 defaultLedger avoids disk writes under NODE_ENV=test and supports optional SQLite persistence', () => {
    const defStatus = dgg.defaultLedger.getStatus();
    assert.strictEqual(defStatus.persistence, 'memory');
    assert.strictEqual(defStatus.dbConfigured, false);

    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'dgg-sqlite-test-'));
    const dbPath = path.join(tmpDir, 'dgg-test.sqlite');
    try {
      const l1 = new dgg.GovernanceProofLedger({ maxEntries: 50, dbPath });
      const d1 = l1.recordDecision({
        actor: 'AGE',
        intent: 'persist-1',
        candidates: [{ action: 'hold_stable', urgency: 60, reversibility: 100, blastRadius: 0, userImpact: 0 }],
      });
      const d2 = l1.recordDecision({
        actor: 'OCC-AGI',
        intent: 'persist-2',
        candidates: [{ action: 'diagnose_security', urgency: 75, reversibility: 100, blastRadius: 5, userImpact: 0 }],
      });
      assert.strictEqual(d2.prevDecisionHash, d1.decisionHash);

      if (sqliteAvailable) {
        const s1 = l1.getStatus();
        assert.strictEqual(s1.persistence, 'sqlite');
        assert.strictEqual(s1.dbLabel, 'dgg-test.sqlite');
        assert.strictEqual(s1.persistedCount, 2);
        l1.close();

        // Reload into a brand-new instance simulating process restart.
        const l2 = new dgg.GovernanceProofLedger({ maxEntries: 50, dbPath });
        const s2 = l2.getStatus();
        assert.strictEqual(s2.persistence, 'sqlite');
        assert.strictEqual(s2.bufferedDecisions, 2);
        assert.strictEqual(s2.totalRecorded, 2);
        assert.strictEqual(l2.verify({ verifySignatures: false }).ok, true);

        // Append a third decision and confirm hash chain links seamlessly across reload.
        const d3 = l2.recordDecision({
          actor: 'AGE',
          intent: 'persist-3',
          candidates: [{ action: 'audit_headers', urgency: 70, reversibility: 100, blastRadius: 0, userImpact: 0 }],
        });
        assert.strictEqual(d3.seq, 2);
        assert.strictEqual(d3.prevDecisionHash, d2.decisionHash);
        assert.strictEqual(l2.verify({ verifySignatures: false }).ok, true);
        assert.strictEqual(l2.getStatus().persistedCount, 3);
        l2.close();
      } else {
        assert.strictEqual(l1.getStatus().persistence, 'memory');
        assert.strictEqual(l1.getStatus().dbConfigured, true);
        l1.close();
      }
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  await check('future-state-ai preserves exact compat formula and computes breakdown, scenarios & break-even', () => {
    const compat = futureState.simulate({ traffic: 150, cost: 10, scaling: 3 });
    assert.strictEqual(compat.projectedCost, 15);
    assert.strictEqual(compat.recommendedScaling, 5);
    assert.ok(Array.isArray(compat.advice) && compat.advice.length >= 1);
    assert.strictEqual(compat.inventsForecasts, false);
    assert.ok(compat.scenarios.conservative.projectedCost < compat.scenarios.base.projectedCost);
    assert.ok(compat.scenarios.aggressive.projectedCost > compat.scenarios.base.projectedCost);

    const detailed = futureState.simulate({
      traffic: 200,
      cost: 100,
      scaling: 4,
      fixedCost: 50,
      variableCost: 100,
      cacheHitRate: 0.4,
      maxConcurrency: 8,
      unitPriceUsd: 99,
      conversionRate: 0.02,
    });
    assert.strictEqual(detailed.projectedCost, 170); // 50 + 200 * (1 - 0.4)
    assert.strictEqual(detailed.costBreakdown.cacheSavings, 80);
    assert.strictEqual(detailed.recommendedScaling, 8);
    assert.strictEqual(detailed.headroomPct, 0);
    assert.ok(detailed.projectedRevenueUsd > detailed.projectedCost);
    assert.ok(detailed.breakEvenTraffic > 0);
    assert.ok(detailed.advice.some((a) => /Headroom critic/i.test(a)));

    const mp = futureState.simulateMultiPeriod({ traffic: 100, cost: 20, scaling: 2, months: 4, growthCurve: 'compound', monthlyGrowthPct: 20 });
    assert.strictEqual(mp.ok, true);
    assert.strictEqual(mp.periods.length, 4);
    assert.ok(mp.periods[3].traffic > mp.periods[0].traffic);
    assert.ok(mp.cumulativeCost > mp.peakCost);
  });

  await check('usi-reasoning preserves length-rank compat and supports goal, multi-criteria, compare & deduplicate', () => {
    const compat = usiReasoning.rank(['a', 'longer']);
    assert.strictEqual(compat.ok, true);
    assert.strictEqual(compat.inventsCertainty, false);
    assert.strictEqual(compat.ranked[0].text, 'longer');

    const byGoal = usiReasoning.rank(
      ['General copy update', 'Fix TLS security headers and PQC audit'],
      { goal: 'security headers audit' }
    );
    assert.strictEqual(byGoal.method, 'goal-relevance');
    assert.strictEqual(byGoal.ranked[0].text, 'Fix TLS security headers and PQC audit');

    const byCriteria = usiReasoning.rank(
      [
        { label: 'Risky option', value: 90, risk: 80, cost: 50 },
        { label: 'Balanced option', value: 85, risk: 10, cost: 20 },
      ],
      { weights: { value: 1, risk: -0.8, cost: -0.5 } }
    );
    assert.strictEqual(byCriteria.method, 'multi-criteria');
    assert.strictEqual(byCriteria.ranked[0].text, 'Balanced option');
    assert.ok(byCriteria.ranked[0].breakdown && typeof byCriteria.ranked[0].breakdown.value === 'number');

    const cmp = usiReasoning.compare(
      { label: 'A', value: 10, cost: 1 },
      { label: 'B', value: 5, cost: 2 }
    );
    assert.strictEqual(cmp.winner.text, 'A');
    assert.strictEqual(cmp.loser.text, 'B');
    assert.ok(cmp.delta > 0);

    const dedup = usiReasoning.deduplicate(['Alpha', 'alpha ', 'Beta', '']);
    assert.strictEqual(dedup.uniqueCount, 2);
    assert.strictEqual(dedup.removedCount, 2);
  });

  console.log(`✅ uee-stubs-and-dgg-sqlite: ${passed} tests passed (sqliteAvailable=${sqliteAvailable})`);
  process.exit(0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
