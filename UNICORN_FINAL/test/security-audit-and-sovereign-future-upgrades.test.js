'use strict';

process.env.NODE_ENV = 'test';
process.env.DISABLE_SELF_MUTATION = '1';

const assert = require('assert');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');

const secAudit = require('../src/site/security-audit-public');
const sitemap = require('../src/seo/sitemap-helpers');
const hybridPq = require('../backend/lib/hybrid-pq-attest');

// Sovereign innovations
const sovId = require('../backend/modules/sovereign_innovations/aiSovereignIdentityMesh');
const gvl = require('../backend/modules/sovereign_innovations/globalValueLedger');
const temporal = require('../backend/modules/sovereign_innovations/temporalDataSovereignty');
const uanp = require('../backend/modules/sovereign_innovations/universalAutonomousNegotiationProtocol');
const lawEngine = require('../backend/modules/sovereign_innovations/selfEvolvingLawEngine');
const dtn = require('../backend/modules/sovereign_innovations/interplanetaryCommerceMesh');

// AI future innovations
const collab = require('../backend/modules/ai_future_innovations/globalCollabFabric');
const resilience = require('../backend/modules/ai_future_innovations/societalResilienceEngine');
const uavl = require('../backend/modules/ai_future_innovations/universalValueLedger');
const ux = require('../backend/modules/ai_future_innovations/selfEvolvingUX');
const dpc = require('../backend/modules/ai_future_innovations/digitalPhysicalConvergence');
const sgp = require('../backend/modules/ai_future_innovations/selfGovernanceProtocol');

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
  await check('/security-audit pageHtml + wellKnownJson + sitemap + wiring', () => {
    const html = secAudit.pageHtml({ cspNonce: 'abc123' });
    assert.ok(html.includes('nonce="abc123"'));
    assert.ok(html.includes('/api/security/headers-audit'));
    assert.ok(html.includes('/api/security/verify-hybrid-pq'));
    assert.ok(html.includes('X25519MLKEM768'));
    assert.ok(html.includes('HYBRID-PQ-ATTEST/1.0'));
    assert.ok(html.includes('/services'));
    assert.ok(!/world-first/i.test(html) || /not claimed as an IETF RFC or world-first/i.test(html));
    const wk = secAudit.wellKnownJson();
    assert.strictEqual(wk.protocol, 'HYBRID-PQ-ATTEST/1.0');
    assert.strictEqual(wk.toolPage, 'https://zeusai.pro/security-audit');
    assert.strictEqual(wk.honesty.quantumHardware, false);
    assert.strictEqual(wk.honesty.worldFirstClaimed, false);

    assert.strictEqual(sitemap.MARKETING_PAGES.length, 7);
    assert.ok(sitemap.TOOL_HUB_PAGES.some((e) => e.path === '/security-audit'));
    const idxSrc = fs.readFileSync(path.join(ROOT, 'src/index.js'), 'utf8');
    assert.ok(idxSrc.includes("urlPath === '/security-audit'"));
    assert.ok(idxSrc.includes("'/.well-known/hybrid-pq-attest.json'"));
    const rearSrc = fs.readFileSync(path.join(ROOT, 'src/site/rearrangement.js'), 'utf8');
    assert.ok(rearSrc.includes('freeSecurityAuditStrip'));
    assert.ok(rearSrc.includes('/security-audit'));
  });

  await check('aiSovereignIdentityMesh rejects partial verify args and handles revocation', () => {
    const id = sovId.createIdentity('alice');
    const sig = sovId.signMessage(id.privateKey, 'hello-sovereign');
    assert.strictEqual(sovId.verifyIdentity(id.id, sig, 'hello-sovereign'), true);
    assert.strictEqual(sovId.verifyIdentity(id.id, sig, 'tampered'), false);
    assert.strictEqual(sovId.verifyIdentity(id.id, sig, ''), false);
    assert.strictEqual(sovId.verifyIdentity(id.id, undefined, 'hello-sovereign'), false);
    assert.strictEqual(sovId.verifyIdentity(id.id), true);
    assert.strictEqual(sovId.revokeIdentity(id.id).ok, true);
    assert.strictEqual(sovId.verifyIdentity(id.id, sig, 'hello-sovereign'), false);
  });

  await check('globalValueLedger chains SHA-256 hashes, computes balances, detects tampering', () => {
    const e1 = gvl.record({ from: 'mint', to: 'acctA', asset: 'credit', amount: 100 });
    gvl.record({ from: 'acctA', to: 'acctB', asset: 'credit', amount: 35 });
    assert.strictEqual(gvl.verifyChain().ok, true);
    assert.strictEqual(gvl.getBalance('acctA', 'credit'), 65);
    assert.strictEqual(gvl.getBalance('acctB', 'credit'), 35);
    assert.throws(() => gvl.record({ from: 'a', to: 'b', amount: -5 }));
    assert.strictEqual(gvl.getById(e1.id).amount, 100);
    // Tamper & verify detection, then restore.
    const orig = gvl.ledger[0].amount;
    gvl.ledger[0].amount = 999999;
    assert.strictEqual(gvl.verifyChain().ok, false);
    gvl.ledger[0].amount = orig;
    assert.strictEqual(gvl.verifyChain().ok, true);
  });

  await check('temporalDataSovereignty persists policies, checks expiry/purpose/region/revocation', () => {
    temporal.setPolicy('owner1', 'doc-1', {
      policy: 'private',
      validFrom: '2026-01-01T00:00:00.000Z',
      expiresAt: '2026-12-31T23:59:59.000Z',
      allowedPurposes: ['billing'],
      allowedRegions: ['EU'],
    });
    assert.strictEqual(temporal.getPolicy('doc-1').policy, 'private');
    assert.strictEqual(temporal.checkAccess('doc-1', { actor: 'owner1', purpose: 'billing', region: 'EU', now: '2026-06-01T00:00:00Z' }).allowed, true);
    assert.strictEqual(temporal.checkAccess('doc-1', { actor: 'intruder', purpose: 'billing', region: 'EU', now: '2026-06-01T00:00:00Z' }).reason, 'private_owner_only');
    assert.strictEqual(temporal.checkAccess('doc-1', { actor: 'owner1', purpose: 'ads', region: 'EU', now: '2026-06-01T00:00:00Z' }).reason, 'purpose_not_allowed');
    assert.strictEqual(temporal.checkAccess('doc-1', { actor: 'owner1', purpose: 'billing', region: 'US', now: '2026-06-01T00:00:00Z' }).reason, 'region_not_allowed');
    assert.strictEqual(temporal.checkAccess('doc-1', { actor: 'owner1', purpose: 'billing', region: 'EU', now: '2027-06-01T00:00:00Z' }).reason, 'policy_expired');
    assert.strictEqual(temporal.revokePolicy('doc-1', 'owner1').ok, true);
    assert.strictEqual(temporal.checkAccess('doc-1', { actor: 'owner1', now: '2026-06-01T00:00:00Z' }).reason, 'policy_revoked');
  });

  await check('universalAutonomousNegotiationProtocol handles counter-offers & signed contracts', () => {
    const ag = uanp.negotiate('vendor', 'buyer', { priceUsd: 500, deliverables: ['audit'] });
    const co = uanp.counterOffer(ag.agreementId, 'buyer', { priceUsd: 450, deliverables: ['audit', 'fix'] });
    assert.strictEqual(co.revision, 2);
    const keys = hybridPq.generateHybridKeyPair();
    const doc = uanp.contract(co, { partyAKeys: keys });
    assert.strictEqual(doc.signed, true);
    assert.strictEqual(uanp.verifyContract(doc, { publicKeys: { ed25519: keys.ed25519.publicKey, mlDsa65: keys.mlDsa65 ? keys.mlDsa65.publicKey : null } }).ok, true);
    const bad = JSON.parse(JSON.stringify(doc));
    bad.terms.priceUsd = 1;
    assert.strictEqual(uanp.verifyContract(bad).reason, 'terms_hash_mismatch');
  });

  await check('selfEvolvingLawEngine versions rules and evaluates compliance honestly', () => {
    const st = lawEngine.getStatus();
    assert.strictEqual(st.honesty.statutoryAuthority, false);
    const r = lawEngine.proposeLaw({ id: 'pol-1', title: 'No plaintext secrets', requiredFields: ['owner'], forbiddenPatterns: ['PRIVATE KEY'] });
    assert.strictEqual(r.version, 1);
    const r2 = lawEngine.evolveLaw('pol-1', { note: 'v2 tighten', forbiddenPatterns: ['PRIVATE KEY', 'sk-live'] });
    assert.strictEqual(r2.version, 2);
    assert.strictEqual(r2.history.length, 2);
    assert.strictEqual(lawEngine.evaluateCompliance({ owner: 'zeus' }).ok, true);
    assert.strictEqual(lawEngine.evaluateCompliance({ note: 'sk-live' }).ok, false);
  });

  await check('interplanetaryCommerceMesh computes realistic DTN RTT & store-and-forward plan', () => {
    assert.deepStrictEqual(dtn.listPlanets().slice(0, 3), ['Earth', 'Luna', 'Mars']);
    const plan = dtn.planStoreAndForward({ from: 'Earth', to: 'Luna', payloadBytes: 200000, chunkBytes: 65536, maxRetries: 3 });
    assert.strictEqual(plan.oneWayMs, 1280);
    assert.strictEqual(plan.rttMs, 2560);
    assert.strictEqual(plan.chunks, 4);
    assert.strictEqual(plan.retryScheduleMs.length, 3);
    assert.strictEqual(dtn.getStatus().honesty.liveSpaceNetwork, false);
  });

  await check('globalCollabFabric tallies deterministically without Math.random() votes', async () => {
    const pend = await collab.collaborate(['a', 'b', 'c'], 'launch', { persist: false });
    assert.strictEqual(pend.consensus, 'pending_ballots');
    assert.strictEqual(pend.simulatedVotes, false);
    const yes = await collab.collaborate(['a', 'b', 'c'], 'launch', { ballots: { a: 'yes', b: 'yes', c: 'no' }, quorum: 0.66, persist: false });
    assert.strictEqual(yes.consensus, 'reached');
    const no = await collab.collaborate(['a', 'b', 'c'], 'launch', { ballots: { a: 'yes', b: 'no', c: 'no' }, quorum: 0.66, persist: false });
    assert.strictEqual(no.consensus, 'not_reached');
  });

  await check('societalResilienceEngine scores risk honestly (never claims crisis averted)', async () => {
    const r = await resilience.simulate({ description: 'Critical database outage', severity: 5, likelihood: 4, redundancy: 1 }, { persist: false });
    assert.strictEqual(r.result, 'assessed');
    assert.strictEqual(r.mitigated, false);
    assert.strictEqual(r.tier, 'critical');
    assert.strictEqual(r.honesty.automatedCrisisAversion, false);
  });

  await check('universalValueLedger chains hashes, validates amounts, preserves init guard', async () => {
    assert.deepStrictEqual(uavl.init({}), { registered: false, reason: 'engine.registerHook unavailable' });
    await assert.rejects(() => uavl.transfer('a', 'b', 'usd', -10, { persist: false }));
    const tx = await uavl.transfer('treasury', 'ops', 'credit', 25, { persist: false });
    assert.strictEqual(tx.status, 'recorded_local');
    assert.strictEqual(uavl.verifyChain().ok, true);
    assert.strictEqual(uavl.getBalance('ops', 'credit'), 25);
  });

  await check('selfEvolvingUX computes concrete responsive/a11y/bandwidth profiles', () => {
    const mobile = ux.adapt({ viewportWidth: 390, prefersReducedMotion: true, latencyMs: 1200, lang: 'ro' }, { persist: false });
    assert.strictEqual(mobile.profile.layout, 'mobile-single-column');
    assert.strictEqual(mobile.profile.animations, 'disabled');
    assert.strictEqual(mobile.profile.imageQuality, 'low-bandwidth');
    assert.strictEqual(mobile.profile.minTouchTargetPx, 44);
    assert.strictEqual(mobile.profile.locale, 'ro');
  });

  await check('digitalPhysicalConvergence detects clock skew, stale telemetry, offline nodes', () => {
    const now = '2026-12-29T10:00:00.000Z';
    const synced = dpc.converge([{ id: 's1', digitalTs: now, physicalTs: now, digitalState: { temp: 22 }, physicalState: { temp: 22 } }], { now, persist: false });
    assert.strictEqual(synced.status, 'synced');
    const drifted = dpc.converge([{ id: 's1', digitalTs: now, physicalTs: '2026-12-29T09:50:00.000Z' }], { now, persist: false });
    assert.strictEqual(drifted.status, 'drift_detected');
    const deg = dpc.converge([{ id: 's2', online: false }], { now, persist: false });
    assert.strictEqual(deg.status, 'degraded');
  });

  await check('selfGovernanceProtocol flags secrets/attacks locally and stays pending when LLM offline', async () => {
    const clean = await sgp.audit({ action: 'read-status' }, { skipRemote: true, persist: false });
    assert.strictEqual(clean.result, 'pending');
    assert.strictEqual(clean.localChecks.ok, true);
    const leaked = await sgp.audit({ key: 'ghp_1234567890abcdefghijklmnop' }, { skipRemote: true, persist: false });
    assert.strictEqual(leaked.result, 'fail');
    assert.strictEqual(leaked.localChecks.ok, false);
  });

  await check('test:chain includes security-audit-and-sovereign-future-upgrades.test.js', () => {
    const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
    assert.ok(String(pkg.scripts['test:chain']).includes('security-audit-and-sovereign-future-upgrades.test.js'));
  });

  console.log(`✅ security-audit-and-sovereign-future-upgrades: ${passed} tests passed`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
