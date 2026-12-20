'use strict';
process.env.SNM_STATE_DIR = require('node:fs').mkdtempSync(require('node:path').join(require('node:os').tmpdir(), 'guardian-test-'));
process.env.NODE_ENV = 'test';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const read = (p) => fs.readFileSync(path.join(__dirname, '..', p), 'utf8');

test('expired PH25 promo banner is gone from homepage and tools hub', () => {
  for (const f of ['src/site/v2/shell.js', 'src/site/revenue-tools-hub.js']) {
    const src = read(f);
    assert.ok(!src.includes('Claim -25%'), f + ' must not promise expired -25%');
    assert.ok(!src.includes('$14.25'), f + ' must not advertise expired PH25 price');
    assert.ok(!src.includes('zeusPhLaunchBar'), f + ' must not render PH launch bar');
  }
});

test('hero carries $49 audit clarity + sample/proof/refund above the fold', () => {
  const shell = require('../src/site/v2/shell').getHtml('/');
  const start = shell.indexOf('id="costHero"');
  const hero = shell.slice(start, shell.indexOf('id="heroExecutiveCard"', start));
  assert.ok(hero.includes('hero-proof-strip'));
  assert.ok(hero.includes('$49 Website Audit'));
  assert.ok(hero.includes('href="/samples"'));
  assert.ok(hero.includes('href="/witness"'));
  assert.ok(hero.includes('Fix-or-refund within 14 days'));
  assert.ok(!hero.includes('760+'), 'stale unverifiable module count removed');
});

test('duplicated witness tree delegates /api/autonomy/* (prod 404 fix)', () => {
  const routes = read('modules/witness/routes.js');
  assert.ok(routes.includes("require('../../backend/modules/autonomy-innovations').handleSite"));
});

test('guardian default collector reads real order ledger, funnel stays unmeasured', () => {
  const src = read('backend/modules/autonomy-innovations.js');
  assert.ok(src.includes('collectRealOrders'));
  assert.ok(src.includes("require('../../src/commerce/customer-portal')"));
  const ai = require('../backend/modules/autonomy-innovations');
  const input = ai.collectRealOrders();
  assert.ok(input === null || input.source === 'customer-portal-ledger');
  if (input) {
    assert.equal(typeof input.ordersPaid, 'number');
    assert.ok(!('sessions' in input), 'sessions must not be invented');
    const ev = ai.evaluateGuardian(input);
    assert.ok(['ok', 'alert', 'insufficient_data'].includes(ev.status));
  }
});

test('backend mounts autonomy innovations + starts guardian loop (/api 404 fix)', () => {
  const idx = read('backend/index.js');
  assert.ok(idx.includes("require('./modules/autonomy-innovations')"));
  assert.ok(idx.includes('_autonomyInnovations.mount(app)'));
  assert.ok(idx.includes('_autonomyInnovations.startGuardianLoop()'));
  assert.ok(idx.includes("require('./modules/autonomy-public-routes').mount(app,"));
});

async function publicApi(t, env, spine) {
  const app = require('express')();
  const ai = require('../backend/modules/autonomy-innovations');
  const guardianLoop = ai.startGuardianLoop({ env, collect: () => ({}) });
  if (guardianLoop.started) t.after(() => guardianLoop.stop());
  require('../backend/modules/autonomy-public-routes').mount(app, { env, guardianLoop, spine });
  const server = app.listen(0, '127.0.0.1');
  await require('node:events').once(server, 'listening');
  t.after(() => server.close());
  return async (url, status = 200) => {
    const res = await fetch('http://127.0.0.1:' + server.address().port + url);
    assert.equal(res.status, status);
    assert.match(res.headers.get('content-type'), /^application\/json/);
    assert.equal(res.headers.get('cache-control'), 'no-store');
    const body = await res.json();
    assert.doesNotMatch(JSON.stringify(body), /private-fixture|stack|password|orderId|token|pid/i);
    return body;
  };
}

test('Guardian GETs only read public fields and report the real scheduler gate', async t => {
  const dir = process.env.SNM_STATE_DIR;
  const env = { ZEUS_AUTONOMY_STATE_DIR: dir, NODE_ENV: 'production', NODE_APP_INSTANCE: '0' };
  const file = path.join(dir, 'guardian-chain.jsonl');
  const record = JSON.stringify({
    kind: 'revenue_guardian', status: 'alert', rules: ['private-fixture'],
    at: '2026-12-20T12:00:00.000Z', signed: false, orderId: 'private-fixture',
  }) + '\n';
  fs.writeFileSync(file, record);
  const primary = await publicApi(t, env);
  const summary = await primary('/api/revenue-guardian');
  assert.equal(summary.status, 'alert');
  assert.equal(summary.ruleCount, 1);
  const dashboard = await primary('/api/revenue-guardian/dashboard');
  assert.deepEqual(dashboard.guardian, summary);
  assert.deepEqual(dashboard.scheduler, { primary: true, started: true });
  const worker = await publicApi(t, { ...env, NODE_APP_INSTANCE: '1' });
  assert.deepEqual((await worker('/api/revenue-guardian/dashboard')).scheduler,
    { primary: false, started: false });
  for (const flag of ['ZEUS_GUARDIAN_DISABLED', 'ZEUS_CRONS_DISABLED']) {
    const disabled = await publicApi(t, { ...env, [flag]: '1' });
    assert.equal((await disabled('/api/revenue-guardian/dashboard')).scheduler.started, false);
  }
  assert.equal(fs.readFileSync(file, 'utf8'), record);
});

test('lease snapshots exclude tenant names and leave active and stale locks alone', async t => {
  const env = { NODE_ENV: 'test', ZEUS_LOCK_DIR: process.env.SNM_STATE_DIR };
  const { tryAcquireLock } = require('../backend/modules/autonomy-guard');
  const api = await publicApi(t, env);
  assert.equal((await api('/api/autonomy/leases/health')).ok, true);
  for (const name of ['sal-atro', 'sal-aoso', 'tenant-job-private-fixture']) {
    const release = tryAcquireLock(name, { env });
    assert.ok(release);
    t.after(release);
  }
  const stale = path.join(env.ZEUS_LOCK_DIR, 'sal-aoso.lock');
  fs.utimesSync(stale, 1, 1);
  const { leases } = await api('/api/autonomy/leases');
  assert.equal(leases.find(l => l.name === 'atro').state, 'active');
  assert.equal(leases.find(l => l.name === 'aoso').state, 'stale');
  const stats = await api('/api/autonomy/leases/stats');
  assert.equal(stats.total, leases.length);
  assert.equal(stats.active, 1);
  assert.equal(stats.stale, 1);
  assert.equal(stats.idle, leases.length - 2);
  assert.equal((await api('/api/autonomy/leases/health')).ok, false);
  assert.equal(fs.statSync(stale).mtimeMs, 1000);
  assert.equal(tryAcquireLock('sal-atro', { env }), null);
});

test('decision log lists and resolves only public decisions, with fixed errors', async t => {
  const row = { seq: 42, ts: 12345, mode: 'PROTECT', canExperiment: false, reasons: ['private-fixture'] };
  const spine = { getDecisions: () => [row] };
  const api = await publicApi(t, { NODE_ENV: 'test' }, spine);
  const log = await api('/api/autonomy/decision-log');
  assert.deepEqual(log.decisions, [{ id: '42', ts: 12345, mode: 'PROTECT', canExperiment: false }]);
  assert.deepEqual((await api('/api/autonomy/decision-log/42')).decision, log.decisions[0]);
  assert.deepEqual(await api('/api/autonomy/decision-log/private-fixture', 404),
    { ok: false, error: 'decision_not_found' });
  spine.getDecisions = () => { throw new Error('private-fixture'); };
  assert.deepEqual(await api('/api/autonomy/decision-log', 503),
    { ok: false, error: 'autonomy_unavailable' });
});
