'use strict';

process.env.NODE_ENV = 'test';
process.env.DISABLE_SELF_MUTATION = '1';

const assert = require('assert');
const { execFileSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const wib = require('../backend/lib/world-intel-bus');
const pipe = require('../backend/lib/safe-evolution-pipeline');
const etl = require('../backend/modules/earn-then-lease');
const zeusLearn = require('../src/commerce/zeusai-learning-loop');

async function main() {
  let passed = 0;
  async function check(name, fn) {
    await fn();
    passed += 1;
    console.log(`✓ ${name}`);
  }

  await check('require() isolation: world-intel-bus.js spawns zero timers/handles', () => {
    const modPath = path.resolve(__dirname, '../backend/lib/world-intel-bus.js');
    const out = execFileSync(process.execPath, [
      '-e',
      `require(${JSON.stringify(modPath)}); const n = process._getActiveHandles().filter(h => h && h.constructor && (h.constructor.name === 'Timeout' || h.constructor.name === 'Immediate')).length; console.log(JSON.stringify({ n }));`,
    ], { encoding: 'utf8', timeout: 10_000 }).trim();
    assert.strictEqual(JSON.parse(out.split(/\r?\n/).pop()).n, 0);
  });

  await check('strict evidence contract: rejects http://, localhost, private IP, missing date, bad category', () => {
    assert.strictEqual(wib.isSafeHttpsUrl('http://example.com'), false);
    assert.strictEqual(wib.isSafeHttpsUrl('https://localhost/api'), false);
    assert.strictEqual(wib.isSafeHttpsUrl('https://127.0.0.1/x'), false);
    assert.strictEqual(wib.isSafeHttpsUrl('https://192.168.1.1/x'), false);
    assert.strictEqual(wib.isSafeHttpsUrl('https://172.16.0.5/x'), false);
    assert.strictEqual(wib.isSafeHttpsUrl('javascript:alert(1)'), false);
    assert.strictEqual(wib.isSafeHttpsUrl('https://developers.google.com/search'), true);

    assert.strictEqual(wib.validateSignal({ title: 'Bad', sourceUrl: 'http://x.com', publishedAt: '2026-12-20', category: 'market_demand' }).ok, false);
    assert.strictEqual(wib.validateSignal({ title: 'Bad', sourceUrl: 'https://x.com', publishedAt: 'not-a-date', category: 'market_demand' }).ok, false);
    assert.strictEqual(wib.validateSignal({ title: 'Bad', sourceUrl: 'https://x.com', publishedAt: '2026-12-20', category: 'rumor' }).ok, false);
  });

  await check('dedup + staleness flagging (>90d) + repo source aggregation', () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'world-intel-'));
    const nowMs = Date.parse('2026-12-31T23:00:00Z');
    try {
      const fresh = wib.recordSignal({
        title: 'MCP OAuth hardening advisory',
        summary: 'Review dynamic client registration and redirect checks.',
        sourceUrl: 'https://example.org/mcp-oauth-advisory',
        publishedAt: '2026-12-15',
        category: 'security_advisory',
        confidence: 'primary',
        affectedGapIds: ['agentic_manifest_present'],
        serviceIds: ['instant-ai-skill-safety-kit'],
        targetPaths: ['UNICORN_FINAL/backend/modules/mcp.js'],
      }, { dir: tmp, nowMs });
      assert.strictEqual(fresh.ok, true);
      assert.strictEqual(fresh.persisted, true);
      assert.strictEqual(fresh.signal.stale, false);

      const dup = wib.recordSignal({
        title: 'MCP OAuth hardening advisory',
        sourceUrl: 'https://example.org/mcp-oauth-advisory',
        publishedAt: '2026-12-15',
        category: 'security_advisory',
      }, { dir: tmp, nowMs });
      assert.strictEqual(dup.deduplicated, true);

      const old = wib.recordSignal({
        title: 'Old pricing check',
        sourceUrl: 'https://example.org/old-pricing',
        publishedAt: '2026-06-01',
        category: 'competitor_pricing',
      }, { dir: tmp, nowMs });
      assert.strictEqual(old.signal.stale, true);

      const collected = wib.collectFromRepoSources({
        dir: tmp,
        nowMs,
        researchRows: [{
          title: 'New HF open model release',
          description: 'Open weights model published on Hugging Face.',
          source_url: 'https://huggingface.co/org/model-v1',
          created_at: '2026-12-28T00:00:00Z',
        }],
      });
      assert.strictEqual(collected.length, 3);
      const sum = wib.summarize({ dir: tmp, nowMs });
      assert.strictEqual(sum.freshCount, 1);
      assert.strictEqual(sum.staleCount, 1);
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });

  await check('feeds EVOLVE-PIPE/1.0 (source #5), ZEUS-LEARN/1.0 WP-140 forward radar, and ETL/1.0 dual-gate self-funding', () => {
    const freshSig = wib.validateSignal({
      title: 'MCP security standard update',
      summary: 'Updated OAuth requirements for MCP endpoints.',
      sourceUrl: 'https://example.org/mcp-spec',
      publishedAt: '2026-12-20',
      category: 'security_advisory',
      confidence: 'primary',
      affectedGapIds: ['agentic_manifest_present'],
      serviceIds: ['instant-ai-skill-safety-kit'],
    }, Date.parse('2026-12-31T23:00:00Z')).signal;
    const staleSig = wib.validateSignal({
      title: 'Old benchmark',
      sourceUrl: 'https://example.org/old',
      publishedAt: '2026-01-10',
      category: 'competitor_pricing',
    }, Date.parse('2026-12-31T23:00:00Z')).signal;

    // 1. EVOLVE-PIPE/1.0 skips stale signals and queues fresh world_intel signal
    const q = pipe.buildEvolutionQueue({
      verdicts: [], saosPatches: [], bridgeEvents: [], learningWeights: {}, evidenceRules: [],
      worldSignals: [freshSig, staleSig],
    });
    assert.strictEqual(q.totalQueued, 1);
    assert.strictEqual(q.topProposals[0].category, 'world_intel');
    assert.strictEqual(q.topProposals[0].source, 'WORLD-INTEL/1.0');

    // 2. ZEUS-LEARN/1.0 forward radar fires from fresh mapped advisory only
    const changes = wib.toForwardRadarChanges([freshSig, staleSig]);
    const warnings = zeusLearn.buildForwardRadarWarnings([{ gapId: 'agentic_manifest_present' }], changes);
    assert.strictEqual(warnings.length, 1);
    assert.strictEqual(warnings[0].source, 'https://example.org/mcp-spec');

    // 3. ETL/1.0 dual-gate self-funding: requires BOTH cash AND fresh global evidence
    assert.strictEqual(wib.evaluateSelfFundingFit({ confirmedBudgetUsd: 0, signals: [freshSig] }).recommendation, 'defer_no_cash');
    assert.strictEqual(wib.evaluateSelfFundingFit({ confirmedBudgetUsd: 50, signals: [] }).recommendation, 'hold_no_world_evidence');
    assert.strictEqual(wib.evaluateSelfFundingFit({ confirmedBudgetUsd: 50, signals: [staleSig] }).recommendation, 'refresh_stale_evidence');
    const ok = wib.evaluateSelfFundingFit({ confirmedBudgetUsd: 50, serviceId: 'instant-ai-skill-safety-kit', signals: [freshSig] });
    assert.strictEqual(ok.approved, true);
    assert.strictEqual(ok.recommendation, 'fund_within_cap');
    assert.strictEqual(typeof etl.evaluateSelfFundingFit, 'function');
  });

  await check('backend/index.js exposes /api/world-intel/summary and /api/world-intel/record', () => {
    const backendSrc = fs.readFileSync(path.join(__dirname, '..', 'backend', 'index.js'), 'utf8');
    assert.ok(backendSrc.includes("'/api/world-intel/summary'"));
    assert.ok(backendSrc.includes("'/api/world-intel/record'"));
  });

  console.log(`✅ world-intel-bus: ${passed} tests passed`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
