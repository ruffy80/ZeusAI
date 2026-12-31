'use strict';

process.env.NODE_ENV = 'test';
process.env.DISABLE_SELF_MUTATION = '1';

const assert = require('assert');
const { execFileSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const pipe = require('../backend/lib/safe-evolution-pipeline');

async function main() {
  let passed = 0;
  async function check(name, fn) {
    await fn();
    passed += 1;
    console.log(`✓ ${name}`);
  }

  await check('require() isolation: zero timers/handles on plain import', () => {
    const modPath = path.resolve(__dirname, '../backend/lib/safe-evolution-pipeline.js');
    const out = execFileSync(process.execPath, [
      '-e',
      `require(${JSON.stringify(modPath)}); const n = process._getActiveHandles().filter(h => h && h.constructor && (h.constructor.name === 'Timeout' || h.constructor.name === 'Immediate')).length; console.log(JSON.stringify({ n }));`,
    ], { encoding: 'utf8', timeout: 10_000 }).trim();
    assert.strictEqual(JSON.parse(out.split(/\r?\n/).pop()).n, 0);
  });

  await check('classifyPathSafety: blocks secrets/.env/wallets/auth as owner_only_blocked and marks source as pr_required', () => {
    assert.strictEqual(pipe.classifyPathSafety(['.env']).safetyClass, 'owner_only_blocked');
    assert.strictEqual(pipe.classifyPathSafety(['UNICORN_FINAL/src/btc-wallet.js']).safetyClass, 'owner_only_blocked');
    assert.strictEqual(pipe.classifyPathSafety(['data/../secrets.json']).safetyClass, 'owner_only_blocked');
    assert.strictEqual(pipe.classifyPathSafety(['UNICORN_FINAL/backend/modules/foo.js']).safetyClass, 'pr_required');
    assert.strictEqual(pipe.classifyPathSafety(['docs/agents/NOTES.md']).safetyClass, 'artifact_safe');
    assert.strictEqual(pipe.classifyPathSafety([]).safetyClass, 'pr_required');
  });

  await check('aggregates all 4 real signal sources, deduplicates by fingerprint, and blocks owner-only items', () => {
    const q = pipe.buildEvolutionQueue({
      verdicts: [],
      saosPatches: [
        { id: 'p1', title: 'Optimize pricing floor', targetPaths: ['UNICORN_FINAL/src/commerce/pricing-floors.js'] },
        { id: 'p2', title: 'Rotate wallet secret', targetPaths: ['UNICORN_FINAL/config/btc-wallet.json'] },
      ],
      bridgeEvents: [
        { type: 'event_loop_lag', lagP95Ms: 1200, topSuspect: { frame: 'UNICORN_FINAL/backend/modules/hot.js:42' }, hint: 'Cache file by mtime' },
        { type: 'event_loop_lag', lagP95Ms: 800, topSuspect: { frame: 'UNICORN_FINAL/backend/modules/hot.js:42' } },
      ],
      learningWeights: {
        'llms_txt_present::instant-llms-express': { weight: 0.58, wins: 0, losses: 5, total: 5 },
        'security_hsts::instant-security-headers-pqc-kit': { weight: 1.25, wins: 4, losses: 0, total: 4 },
      },
      evidenceRules: [
        { serviceId: 'instant-content-autopilot', usesLlm: true, costCapEnforced: false, variableCostCapRatio: 0.4 },
      ],
    });

    assert.strictEqual(q.protocol, 'EVOLVE-PIPE/1.0');
    assert.strictEqual(q.mutatesSource, false);
    assert.strictEqual(q.disableSelfMutation, true);
    assert.strictEqual(q.inventsGmv, false);
    assert.strictEqual(q.blockedOwnerOnlyCount, 1);
    assert.strictEqual(q.blockedOwnerOnly[0].title, 'Rotate wallet secret');
    assert.strictEqual(q.blockedOwnerOnly[0].prSpec, null);

    // 4 actionable: lag (grouped 2x -> evidenceCount=2), pricing patch, learning regression, cost cap gate
    assert.strictEqual(q.totalQueued, 4);
    assert.strictEqual(q.topProposals[0].category, 'event_loop_lag', '1.2s stall ranks #1');
    assert.strictEqual(q.topProposals[0].evidenceCount, 2);
    assert.ok(q.topProposals[0].prSpec && q.topProposals[0].prSpec.branch.startsWith('agent/evolve/'));
    assert.ok(q.topProposals.some((p) => p.category === 'learning_regression'));
    assert.ok(q.topProposals.some((p) => p.category === 'cost_cap_gate'));
    assert.ok(!q.topProposals.some((p) => p.title.includes('Rotate wallet secret')));
  });

  await check('outcome learning: clamped Bayesian category trust shifts priority weights based on real verdicts', () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'evolve-pipe-'));
    try {
      for (let i = 0; i < 6; i += 1) {
        assert.strictEqual(pipe.recordProposalVerdict({ category: 'saos_patch_proposal', outcome: 'rejected' }, { pipeDir: tmp }).ok, true);
        assert.strictEqual(pipe.recordProposalVerdict({ category: 'cost_cap_gate', outcome: 'merged' }, { pipeDir: tmp }).ok, true);
      }
      assert.strictEqual(pipe.recordProposalVerdict({ category: 'cost_cap_gate', outcome: 'invalid' }, { pipeDir: tmp }).ok, false);

      const trust = pipe.computeCategoryTrust(pipe.readVerdicts({ pipeDir: tmp }));
      assert.ok(trust.saos_patch_proposal.weight < 0.7 && trust.saos_patch_proposal.weight >= 0.5);
      assert.ok(trust.cost_cap_gate.weight > 1.3 && trust.cost_cap_gate.weight <= 1.5);

      const cyc = pipe.runCycle({
        pipeDir: tmp,
        saosPatches: [{ id: 'p1', title: 'Minor tweak', targetPaths: ['docs/note.md'] }],
        bridgeEvents: [],
        learningWeights: {},
        evidenceRules: [{ serviceId: 'instant-content-autopilot', usesLlm: true, costCapEnforced: false, variableCostCapRatio: 0.4 }],
      });
      assert.strictEqual(cyc.persisted, true);
      assert.ok(fs.existsSync(cyc.queuePath));
      assert.strictEqual(cyc.topProposals[0].category, 'cost_cap_gate', 'higher-trust category wins priority');
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });

  await check('wiring contracts: SECOS invokes runCycle and backend/index.js exposes GET /api/evolution/pipeline', () => {
    const secosSrc = fs.readFileSync(path.join(__dirname, '..', 'backend', 'modules', 'safe-evolution-os.js'), 'utf8');
    const backendSrc = fs.readFileSync(path.join(__dirname, '..', 'backend', 'index.js'), 'utf8');
    assert.ok(secosSrc.includes("require('../lib/safe-evolution-pipeline')"));
    assert.ok(secosSrc.includes('pipelineQueued'));
    assert.ok(backendSrc.includes("'/api/evolution/pipeline'"));
  });

  console.log(`✅ safe-evolution-pipeline: ${passed} tests passed`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
