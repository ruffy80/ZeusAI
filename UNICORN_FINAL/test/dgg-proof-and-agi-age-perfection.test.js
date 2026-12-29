'use strict';

process.env.NODE_ENV = 'test';
process.env.DISABLE_SELF_MUTATION = '1';
process.env.DB_PATH = ':memory:';

const assert = require('assert');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const dgg = require('../backend/lib/governance-proof-ledger');
const hybridPq = require('../backend/lib/hybrid-pq-attest');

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
  const pqAvailable = hybridPq.getStatus().pqAvailable;
  if (process.env.CI === 'true') {
    assert.strictEqual(pqAvailable, true, 'CI must verify DGG-PROOF/1.0 with real ML-DSA-65');
  }

  await check('DGG-PROOF/1.0 honesty metadata & hard safety invariants', () => {
    const st = dgg.defaultLedger.getStatus();
    assert.strictEqual(st.protocol, 'DGG-PROOF/1.0');
    assert.strictEqual(st.honesty.claimsAgi, false);
    assert.strictEqual(st.honesty.quantumHardware, false);
    assert.strictEqual(st.honesty.worldFirstClaimed, false);

    assert.strictEqual(dgg.checkInvariants('hold_stable').ok, true);
    assert.strictEqual(dgg.checkInvariants('pm2 restart unicorn').ok, false);
    assert.strictEqual(dgg.checkInvariants('change_payout_wallet').ok, false);
    assert.strictEqual(dgg.checkInvariants('log', { token: 'ghp_1234567890abcdefghijklmnop' }).ok, false);
  });

  await check('DGG-PROOF/1.0 counterfactual scoring picks winner, computes deltas, blocks unsafe candidates', () => {
    const res = dgg.evaluateCounterfactuals([
      { action: 'pm2_restart', urgency: 100, reversibility: 50, blastRadius: 90, userImpact: 90 },
      { action: 'soft_degrade', urgency: 75, reversibility: 95, blastRadius: 15, userImpact: 20 },
      { action: 'hold_stable', urgency: 20, reversibility: 100, blastRadius: 0, userImpact: 0 },
    ]);
    assert.strictEqual(res.winner.action, 'soft_degrade');
    assert.strictEqual(res.invariantsOk, false);
    const blocked = res.alternatives.find((a) => a.action === 'pm2_restart');
    assert.ok(blocked && blocked.blockedBy.includes('neverRestarts'));
    const baseline = res.alternatives.find((a) => a.action === 'hold_stable');
    assert.ok(baseline && baseline.deltaVsWinner < 0);

    // When ALL candidates violate invariants, fallback to freeze_and_escalate.
    const unsafeOnly = dgg.evaluateCounterfactuals([
      { action: 'transfer_funds', urgency: 99 },
    ]);
    assert.strictEqual(unsafeOnly.winner.action, 'freeze_and_escalate');
  });

  await check('DGG-PROOF/1.0 oscillation breaker overrides flapping A->B->A->B with freeze_and_escalate', () => {
    const ledger = new dgg.GovernanceProofLedger({ maxEntries: 20 });
    const candA = [{ action: 'hold_stable', urgency: 80, reversibility: 100, blastRadius: 0, userImpact: 0 }];
    const candB = [{ action: 'hold_checkout', urgency: 80, reversibility: 100, blastRadius: 0, userImpact: 0 }];
    ledger.recordDecision({ actor: 'AGE', candidates: candA });
    ledger.recordDecision({ actor: 'AGE', candidates: candB });
    ledger.recordDecision({ actor: 'AGE', candidates: candA });
    ledger.recordDecision({ actor: 'AGE', candidates: candB });
    const fifth = ledger.recordDecision({ actor: 'AGE', candidates: candA });
    assert.strictEqual(fifth.oscillation.oscillationDetected, true);
    assert.strictEqual(fifth.chosen.action, 'freeze_and_escalate');
  });

  await check('DGG-PROOF/1.0 hash chain verification + hybrid PQ signing & tamper detection', () => {
    const ledger = new dgg.GovernanceProofLedger({ maxEntries: 20 });
    const keys = hybridPq.generateHybridKeyPair();
    const d1 = ledger.recordDecision({
      actor: 'AGE',
      intent: 'test-1',
      candidates: [{ action: 'hold_stable', urgency: 60, reversibility: 100, blastRadius: 0, userImpact: 0 }],
      signerKeys: keys,
    });
    const d2 = ledger.recordDecision({
      actor: 'OCC-AGI',
      intent: 'test-2',
      candidates: [{ action: 'diagnose_security', urgency: 70, reversibility: 100, blastRadius: 0, userImpact: 0 }],
      signerKeys: keys,
    });
    assert.ok(d1.attestation && d2.attestation);
    assert.strictEqual(d2.prevDecisionHash, d1.decisionHash);
    if (pqAvailable) {
      assert.strictEqual(d1.attestation.mode, 'hybrid-ed25519+ml-dsa-65');
    }
    const pub = { ed25519: keys.ed25519.publicKey, mlDsa65: keys.mlDsa65 ? keys.mlDsa65.publicKey : null };
    assert.strictEqual(ledger.verify({ trustedPublicKeys: pub }).ok, true);

    const tampered = JSON.parse(JSON.stringify(ledger.entries));
    tampered[0].chosen.action = 'tampered_action';
    assert.strictEqual(dgg.verifyDecisionChain(tampered, { trustedPublicKeys: pub }).ok, false);
  });

  await check('OCC-AGI onProcess runs real read-only diagnostics + blocks unsafe tasks', async () => {
    const occ = require('../backend/modules/orchestrated-capability-continuum');
    const sec = await occ.agiSelfEvolution.process({ task: 'Audit TLS headers and PQC readiness' });
    assert.strictEqual(sec.ok, true);
    assert.strictEqual(sec.category, 'security');
    assert.strictEqual(sec.neverRewritesCode, true);
    assert.ok(Array.isArray(sec.recommendedPlan) && sec.recommendedPlan.length >= 2);
    assert.ok(sec.decisionReceipt && sec.decisionReceipt.protocol === 'DGG-PROOF/1.0');

    const unsafe = await occ.agiSelfEvolution.process({ task: 'run pm2 restart and transfer_funds' });
    assert.strictEqual(unsafe.invariantCheck.ok, false);
    assert.strictEqual(unsafe.decisionReceipt.chosen.action, 'freeze_and_escalate');

    const ageOut = await occ.age.process({ intent: 'audit-check' });
    assert.strictEqual(ageOut.ok, true);
    assert.strictEqual(ageOut.neverRestarts, true);
    assert.ok(ageOut.decisionReceipt && ageOut.decisionReceipt.protocol === 'DGG-PROOF/1.0');
  });

  await check('OCC mountRoutes protects POST /api/age/act and GET /api/age/decisions when adminMiddleware passed', () => {
    const occ = require('../backend/modules/orchestrated-capability-continuum');
    const calls = [];
    const mockApp = {
      get(...args) { calls.push(['GET', args]); },
      post(...args) { calls.push(['POST', args]); },
    };
    const fakeAdmin = function adminGuard(_req, _res, next) { next(); };
    const r = occ.mountRoutes(mockApp, { adminMiddleware: fakeAdmin });
    assert.strictEqual(r.ok, true);
    assert.strictEqual(r.adminProtected, true);
    const actRoute = calls.find(([m, a]) => m === 'POST' && a[0] === '/api/age/act');
    const decRoute = calls.find(([m, a]) => m === 'GET' && a[0] === '/api/age/decisions');
    const statusRoute = calls.find(([m, a]) => m === 'GET' && a[0] === '/api/occ/governance-proof/status');
    assert.ok(actRoute && actRoute[1][1] === fakeAdmin, 'POST /api/age/act must run adminGuard');
    assert.ok(decRoute && decRoute[1][1] === fakeAdmin, 'GET /api/age/decisions must run adminGuard');
    assert.ok(statusRoute, 'GET /api/occ/governance-proof/status must be mounted');
  });

  await check('backend/index.js passes adminTokenMiddleware and UI/UEE copy is honest', () => {
    const idx = fs.readFileSync(path.join(ROOT, 'backend/index.js'), 'utf8');
    assert.ok(idx.includes('orchestratedCapabilityContinuum.mountRoutes(app, { adminMiddleware: adminTokenMiddleware })'));
    const uee = fs.readFileSync(path.join(ROOT, 'backend/modules/unicornEternalEngine.js'), 'utf8');
    assert.ok(!uee.includes('Permite AGI să își rescrie propriul cod'));
    assert.ok(uee.includes('DGG-PROOF/1.0'));
    const tpl = fs.readFileSync(path.join(ROOT, 'src/site/template.js'), 'utf8');
    assert.ok(tpl.includes('OCC-AGI Observer'));
    assert.ok(tpl.includes('id="adv-agi-status"'));
    const shell = fs.readFileSync(path.join(ROOT, 'src/site/v2/shell.js'), 'utf8');
    assert.ok(shell.includes('OCC-AGI Governance Observer'));
    assert.ok(shell.includes('DGG-PROOF/1.0'));
    const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
    assert.ok(String(pkg.scripts['test:chain']).includes('dgg-proof-and-agi-age-perfection.test.js'));
  });

  console.log(`✅ dgg-proof-and-agi-age-perfection: ${passed} tests passed (pqAvailable=${pqAvailable})`);
  process.exit(0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
