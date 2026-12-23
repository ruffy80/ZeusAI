'use strict';
/**
 * autonomy-innovations (PR-B) — synthetic anomaly / recovery / tamper /
 * min-sample / no-sign-on-failed-heal tests. Plain node, no network.
 * Run: node test/autonomy-innovations.test.js
 */
const assert = require('assert');
const crypto = require('crypto');
const fs = require('fs');
const os = require('os');
const path = require('path');

const mod = require('../backend/modules/autonomy-innovations');

// Fake witness signer with the real API shape (signContract/verifyContract),
// backed by a throwaway Ed25519 keypair — never touches production keys.
const pair = crypto.generateKeyPairSync('ed25519');
const pubB64 = pair.publicKey.export({ type: 'spki', format: 'der' }).toString('base64');
const fakeSigner = {
  canonical: mod.canonical,
  signContract(payload) {
    const signature = crypto.sign(null, Buffer.from(mod.canonical(payload)), pair.privateKey).toString('base64');
    return { payload, signature, pubkey: pubB64, kid: 'testkid000000000', signed_at: new Date().toISOString() };
  },
  verifyContract(signed) {
    if (!signed || signed.pubkey !== pubB64) return false; // pinned, like prod
    const key = crypto.createPublicKey({ key: Buffer.from(signed.pubkey, 'base64'), type: 'spki', format: 'der' });
    return crypto.verify(null, Buffer.from(mod.canonical(signed.payload)), key, Buffer.from(signed.signature, 'base64'));
  },
};

const alerts = [];
mod._setDeps({
  signer: fakeSigner,
  alertChannel: { notifyAlert: async (a) => { alerts.push(a); return { ok: true }; } },
  autonomyGuard: { shouldScheduleCron: () => ({ ok: true, reason: 'primary' }) },
});

const stateDir = fs.mkdtempSync(path.join(os.tmpdir(), 'zeus-autonomy-test-'));
const env = { ZEUS_AUTONOMY_STATE_DIR: stateDir, ZEUS_GUARDIAN_ALERTS: '1', ZEUS_OWNER_TOKEN: 'test-owner-token' };
const NOW = '2026-12-20T12:00:00.000Z';
let passed = 0;
function ok(name, fn) { return Promise.resolve().then(fn).then(() => { passed++; console.log('ok -', name); }); }

(async () => {
  // --- min-sample guard: tiny traffic must NOT fire funnel rules
  await ok('min-sample: 12 sessions, 0 checkouts -> insufficient_data, no findings', () => {
    const r = mod.evaluateGuardian(
      { sessions: 12, checkoutsStarted: 0, ordersPaid: 0, refunds: 0,
        baseline: { sessions: 5000, conversionRate: 0.02, refundRate: 0.01 }, orders: [] },
      { now: NOW });
    assert.strictEqual(r.status, 'insufficient_data');
    assert.strictEqual(r.findings.length, 0);
    assert.strictEqual(r.guards.sessionsSampleOk, false);
  });

  // --- synthetic anomaly: traffic without checkout + conversion collapse
  await ok('anomaly: 2000 sessions, 0 checkouts, baseline 2% -> both funnel rules', () => {
    const r = mod.evaluateGuardian(
      { sessions: 2000, checkoutsStarted: 0, ordersPaid: 0, refunds: 0,
        baseline: { sessions: 5000, conversionRate: 0.02, refundRate: 0.01 }, orders: [] },
      { now: NOW });
    assert.strictEqual(r.status, 'alert');
    const rules = r.findings.map((f) => f.rule);
    assert.ok(rules.includes('traffic_no_checkout'));
    assert.ok(rules.includes('conversion_collapse'));
  });

  // --- money rules have no min-sample: one paid-undelivered order fires
  await ok('paid-undelivered + stuck payment fire on single orders', () => {
    const r = mod.evaluateGuardian(
      { sessions: 3, checkoutsStarted: 2, ordersPaid: 1, refunds: 0, baseline: {},
        orders: [
          { id: 'ord_1', status: 'paid', paidAt: '2026-12-18T00:00:00.000Z' },
          { id: 'ord_2', status: 'pending', createdAt: '2026-12-20T00:00:00.000Z' },
          { id: 'ord_3', status: 'paid', paidAt: '2026-12-20T11:00:00.000Z', deliveredAt: '2026-12-20T11:30:00.000Z' },
        ] },
      { now: NOW });
    const rules = r.findings.map((f) => f.rule);
    assert.ok(rules.includes('paid_undelivered'));
    assert.ok(rules.includes('stuck_payment'));
  });

  // --- refund spike needs paid sample
  await ok('refund spike: fires with sample, silent without', () => {
    const base = { sessions: 5000, checkoutsStarted: 300, baseline: { sessions: 5000, conversionRate: 0.02, refundRate: 0.02 }, orders: [] };
    const spike = mod.evaluateGuardian({ ...base, ordersPaid: 100, refunds: 40 }, { now: NOW });
    assert.ok(spike.findings.some((f) => f.rule === 'refund_spike'));
    const tiny = mod.evaluateGuardian({ ...base, ordersPaid: 4, refunds: 3 }, { now: NOW });
    assert.ok(!tiny.findings.some((f) => f.rule === 'refund_spike'));
  });

  // --- recovery: healthy funnel -> ok, signed attestation, chain verifies
  await ok('recovery run: ok status, signed, hash-chained, alert deduped', async () => {
    const healthy = { sessions: 2000, checkoutsStarted: 80, ordersPaid: 42, ordersDelivered: 42, refunds: 0,
      baseline: { sessions: 5000, conversionRate: 0.02, refundRate: 0.01 }, orders: [] };
    const r1 = await mod.runGuardian(healthy, { env, now: NOW });
    assert.strictEqual(r1.evaluation.status, 'ok');
    assert.strictEqual(r1.signed, true);
    assert.strictEqual(r1.alert.sent, false);

    const bad = { ...healthy, checkoutsStarted: 0, ordersPaid: 0 };
    const r2 = await mod.runGuardian(bad, { env, now: NOW });
    assert.strictEqual(r2.evaluation.status, 'alert');
    assert.strictEqual(r2.alert.sent, true);
    const r3 = await mod.runGuardian(bad, { env, now: NOW }); // same evidence
    assert.strictEqual(r3.alert.sent, false);
    assert.strictEqual(r3.alert.reason, 'deduped');
    assert.strictEqual(alerts.length, 1);

    const chain = mod.readChain(env);
    assert.strictEqual(chain.length, 3);
    assert.strictEqual(mod.verifyChain(chain).ok, true);
    // public status is redacted: no metrics, no order ids
    const pub = mod.guardianPublicStatus(env);
    assert.strictEqual(pub.status, 'alert');
    assert.ok(!('metrics' in pub) && !JSON.stringify(pub).includes('ord_'));
  });

  // --- tamper: flipping a chained entry breaks verification
  await ok('tamper: mutated chain entry fails verifyChain', () => {
    const chain = mod.readChain(env);
    const tampered = chain.map((e) => ({ ...e }));
    tampered[1].status = 'ok'; // rewrite history
    const v = mod.verifyChain(tampered);
    assert.strictEqual(v.ok, false);
    assert.strictEqual(v.brokenAt, 1);
  });

  // --- alerts env-gated off by default
  await ok('alerts stay off without ZEUS_GUARDIAN_ALERTS', async () => {
    const r = await mod.runGuardian(
      { sessions: 2000, checkoutsStarted: 0, ordersPaid: 0, refunds: 0,
        baseline: { sessions: 5000, conversionRate: 0.02 }, orders: [] },
      { env: { ZEUS_AUTONOMY_STATE_DIR: stateDir }, now: '2026-12-21T12:00:00.000Z' });
    assert.strictEqual(r.alert.sent, false);
    assert.strictEqual(r.alert.reason, 'alerts_env_gated_off');
  });

  // --- self-healing proof: signed only when after-probe passes
  await ok('healing receipt: signed on pass, unsigned failure on failed heal', () => {
    const healed = mod.buildHealingReceipt({
      id: 'inc_1', service: 'checkout',
      before: { http: 500 }, after: { http: 200 },
      probeBefore: { ok: false }, probeAfter: { ok: true },
    }, { now: NOW });
    assert.strictEqual(healed.signed, true);
    assert.notStrictEqual(healed.beforeHash, healed.afterHash);
    assert.deepStrictEqual(mod.verifyHealingReceipt(healed).ok, true);

    const failed = mod.buildHealingReceipt({
      id: 'inc_2', service: 'checkout',
      before: { http: 500 }, after: { http: 503 },
      probeBefore: { ok: false }, probeAfter: { ok: false },
    }, { now: NOW });
    assert.strictEqual(failed.signed, false);
    assert.strictEqual(failed.signature, null);
    assert.strictEqual(mod.verifyHealingReceipt(failed).ok, false);

    // tampered healed receipt must not verify
    const forged = { ...healed, afterHash: mod.evidenceHash({ http: 418 }) };
    assert.strictEqual(mod.verifyHealingReceipt(forged).ok, false);
  });

  // --- registry + owner pause honoured by guardian loop
  await ok('registry states + owner pause flag stops guardian tick', async () => {
    let reg = mod.autonomyRegistry(env);
    assert.strictEqual(reg.ownerPaused, false);
    assert.ok(reg.subsystems.every((s) => s.state === 'armed'));
    assert.ok(reg.forbiddenActions.includes('change_payout'));

    mod.setOwnerPaused(true, env);
    reg = mod.autonomyRegistry(env);
    assert.strictEqual(reg.ownerPaused, true);
    assert.strictEqual(reg.subsystems.find((s) => s.id === 'revenue_guardian').state, 'paused');

    const loop = mod.startGuardianLoop({ env, collect: () => ({ sessions: 2000, checkoutsStarted: 0 }) });
    assert.strictEqual(loop.started, true);
    const tickResult = await loop.tick();
    assert.strictEqual(tickResult.skipped, 'owner_paused');
    loop.stop();
    mod.setOwnerPaused(false, env);
    assert.strictEqual(mod.isOwnerPaused(env).paused, false);

    const killed = mod.autonomyRegistry({ ...env, ZEUS_CRONS_DISABLED: '1' });
    assert.strictEqual(killed.subsystems.find((s) => s.id === 'billing_crons').state, 'paused');
  });

  // --- heartbeat: signed structure, redacted public view, backup age
  await ok('heartbeat: signed, redacted, backup-marker age, external-checker note', () => {
    const marker = path.join(stateDir, 'backup.marker');
    fs.writeFileSync(marker, 'x');
    const hbEnv = { ...env, ZEUS_BACKUP_MARKER_FILE: marker };
    const hb = mod.buildHeartbeat({ health: { ok: true } }, { env: hbEnv, now: NOW });
    assert.strictEqual(hb.signed, true);
    assert.strictEqual(hb.payload.day, '2026-12-20');
    assert.ok(typeof hb.payload.backupMarkerAgeHours === 'number');
    assert.ok(hb.payload.chainHead && hb.payload.chainHead !== 'genesis');
    assert.ok(Array.isArray(hb.payload.killSwitches));

    const pub = mod.publicHeartbeat({ env: hbEnv, now: NOW });
    assert.strictEqual(pub.signed, true);
    assert.ok(pub.externalChecker.includes('external'));
    assert.ok(!JSON.stringify(pub).includes('test-owner-token'));
  });

  // --- owner auth fail-closed
  await ok('owner auth: 503 unconfigured, 401 wrong, ok right', () => {
    const req = (t) => ({ headers: t ? { authorization: 'Bearer ' + t } : {} });
    assert.strictEqual(mod.ownerAuthorized(req('x'), {}).status, 503);
    assert.strictEqual(mod.ownerAuthorized(req('wrong'), env).status, 401);
    assert.strictEqual(mod.ownerAuthorized(req('test-owner-token'), env).ok, true);
  });

  // --- Finch unified dashboard: real sources, honest insufficient_data
  await ok('finch dashboard: revenue sums paid+delivered ledger amounts only', () => {
    const d = mod.finchDashboard(env, { now: NOW, collect: () => ({
      source: 'customer-portal-ledger',
      orders: [
        { id: 'a', status: 'paid', priceUSD: 49 },
        { id: 'b', status: 'delivered', priceUSD: 99 },
        { id: 'c', status: 'pending', priceUSD: 1000 },
        { id: 'd', status: 'refunded', priceUSD: 10 },
      ],
    }) });
    assert.strictEqual(d.protocol, 'FINCH-OVERSIGHT/1.0');
    assert.strictEqual(d.revenue.status, 'ok');
    assert.strictEqual(d.revenue.ordersPaid, 2);
    assert.strictEqual(d.revenue.ordersDelivered, 1);
    assert.strictEqual(d.revenue.refunds, 1);
    assert.strictEqual(d.revenue.collectedUsd, 148);
    assert.ok(!JSON.stringify(d.revenue).includes('"a"'), 'order ids must not leak');
    assert.strictEqual(d.health.registry.total, 6);
    assert.strictEqual(d.evolution.mode, 'PROTECT');
    assert.strictEqual(d.evolution.reviews.status, 'insufficient_data');
  });

  await ok('finch dashboard: missing amount or ledger -> insufficient_data, never invented', () => {
    const missing = mod.finchRevenueSection(() => ({
      source: 'customer-portal-ledger',
      orders: [{ id: 'x', status: 'paid', priceUSD: null }],
    }));
    assert.strictEqual(missing.status, 'insufficient_data');
    assert.strictEqual(missing.collectedUsd, null);
    const noLedger = mod.finchRevenueSection(() => null);
    assert.strictEqual(noLedger.status, 'insufficient_data');
    assert.strictEqual(noLedger.ordersPaid, null);
  });

  await ok('finch dashboard: self-heal log parsed, unreadable -> insufficient_data', () => {
    const logFile = path.join(stateDir, 'selfheal.log');
    fs.writeFileSync(logFile, '[zeus-selfheal-audit] 2026-12-20T11:45:01.000Z audit OK mode=read-only-audit modules=782 empty=0\n');
    const s = mod.selfHealStatus({ ZEUS_SELFHEAL_AUDIT_LOG: logFile }, NOW);
    assert.strictEqual(s.status, 'ok');
    assert.strictEqual(s.modulesAudited, 782);
    const gone = mod.selfHealStatus({ ZEUS_SELFHEAL_AUDIT_LOG: path.join(stateDir, 'nope.log') }, NOW);
    assert.strictEqual(gone.status, 'insufficient_data');
    assert.strictEqual(gone.lastRunAt, null);
  });

  // --- hard limits: no forbidden capability in source
  await ok('source contains no spend/contact/merge/payout/price mutation', () => {
    const src = fs.readFileSync(path.join(__dirname, '../backend/modules/autonomy-innovations.js'), 'utf8');
    for (const bad of ['merge_pull_request', 'payoutAddress =', 'setPrice', 'sendMail', 'createCharge']) {
      assert.ok(!src.includes(bad), 'forbidden capability present: ' + bad);
    }
  });

  console.log(`\nautonomy-innovations: ${passed} tests passed`);
})().catch((err) => { console.error(err); process.exit(1); });
