'use strict';

process.env.NODE_ENV = 'test';
process.env.DISABLE_SELF_MUTATION = '1';
process.env.UNICORN_RUNTIME_PROFILE = 'stable';
process.env.DB_PATH = ':memory:';
process.env.IAK_REPAIR_TIMEOUT_MS = '50';

const assert = require('node:assert/strict');
const { IntegratedAutonomyKernel } = require('../backend/modules/integrated-autonomy-kernel');
const { createEngine } = require('../backend/modules/engine-core');
const boundary = require('../backend/modules/world-standard/mutation-boundary-enforcer');

let passed = 0;
async function check(name, run) {
  const kernel = new IntegratedAutonomyKernel();
  kernel.mode = 'safe-autonomy';
  kernel._log = () => {};
  await run(kernel, () => kernel._recovery.status(kernel.registry));
  console.log('✓', name);
  passed++;
}

function deferred() {
  let resolve;
  const promise = new Promise((done) => { resolve = done; });
  return { promise, resolve };
}

async function main() {
  await check('a real paused Engine circuit is repaired and a subsequent job succeeds', async (k, stats) => {
    const engine = createEngine('local-worker', {
      failThreshold: 1,
      cooldownMs: 60_000,
      work(input) {
        if (input.fault) throw new Error('injected');
        return input.value;
      },
    });
    await engine.process({ value: 1 });
    await engine.process({ value: 2 });
    await engine.process({ fault: true });
    assert.equal((await engine.process()).status, 'paused');
    k.register('local-worker', engine);
    k._phaseHealth();
    const entry = k.registry.get('local-worker');
    assert.equal(entry.healthy, false);
    await k._phaseHeal();
    assert.equal(entry.live, true);
    assert.equal(entry.errors, 0);
    assert.equal(stats().verified, 1);
    assert.equal((await engine.process({ value: 42 })).result, 42);
  });

  await check('async probes publish settled results in dependency order and never store a Promise', async (k) => {
    const pending = deferred();
    k.register('root', { getStatus: () => pending.promise });
    k.register('child', { getStatus: () => ({ healthy: true }) }, { dependsOn: ['root'] });
    const work = k._phaseHealth();
    const root = k.registry.get('root');
    assert.equal(root.healthy, false);
    assert.equal(root.checking, true);
    assert.equal(root.lastStatus, null);
    pending.resolve({ ok: true });
    await work;
    assert.equal(root.checking, false);
    assert.equal(k.registry.get('child').live, true);
    assert.equal(k.getHealthHistory()[0].snapshot.child.healthy, true);
    k.register('root', { getStatus: async () => { throw new Error('offline'); } });
    await k._phaseHealth();
    assert.equal(k.registry.get('root').healthy, false);
    assert.equal(k.registry.get('child').live, false);
    assert.equal(k.getHealthHistory().at(-1).snapshot.root.error, 'offline');
  });

  await check('aliases and overlapping phases cannot duplicate an async repair', async (k, stats) => {
    let healthy = false;
    let calls = 0;
    const pending = deferred();
    const mod = {
      getStatus: async () => ({ healthy }),
      async heal() { calls++; await pending.promise; healthy = true; },
    };
    k.register('same', mod);
    k.register('alias', mod);
    await k._phaseHealth();
    const work = k._phaseHeal();
    await new Promise((done) => setImmediate(done));
    await k._phaseHeal();
    assert.equal(calls, 1);
    assert.equal(stats().verified, 0);
    pending.resolve();
    await work;
    assert.equal(stats().verified, 1);
    assert.equal(stats().inFlight, 0);
  });

  await check('failures back off exponentially, stop at the retry limit and reset on a positive probe', async (k, stats) => {
    let healthy = false;
    let calls = 0;
    const mod = {
      getStatus: () => ({ healthy }),
      async heal() {
        calls++;
        if (calls === 1) throw new Error('rejected');
        return { ok: true };
      },
    };
    const now = Date.now;
    let time = now();
    Date.now = () => time;
    try {
      k.register('broken', mod);
      k._phaseHealth();
      await k._phaseHeal();
      const rec = () => k._recovery.records.get(mod);
      const firstWait = rec().retryAt - time;
      assert.ok(firstWait > 0);
      await k._phaseHeal();
      assert.equal(calls, 1);
      time += firstWait;
      await k._phaseHeal();
      assert.equal(rec().retryAt - time, firstWait * 2);
      assert.equal(rec().reason, 'unverified');
      time = rec().retryAt;
      await k._phaseHeal();
      time += 86400_000;
      await k._phaseHeal();
      assert.equal(calls, stats().maxAttempts);
      assert.equal(stats().failed, 3);
      assert.equal(stats().verified, 0);
      assert.equal(stats().exhausted, 1);
      healthy = true;
      k._phaseHealth();
      assert.equal(stats().exhausted, 0);
      assert.equal(stats().verified, 0);
      healthy = false;
      k._phaseHealth();
      await k._phaseHeal();
      assert.equal(calls, 4);
    } finally { Date.now = now; }
  });

  await check('an unresolved hook times out without overlap or late success', async (k, stats) => {
    const pending = deferred();
    const mod = { getStatus: () => ({ ok: false }), heal: () => pending.promise };
    k.register('stuck', mod);
    k._phaseHealth();
    await k._phaseHeal();
    const rec = k._recovery.records.get(mod);
    assert.equal(rec.reason, 'timeout');
    rec.retryAt = 0;
    await k._phaseHeal();
    assert.equal(stats().attempted, 1);
    pending.resolve({ ok: true });
    await new Promise((done) => setImmediate(done));
    assert.equal(stats().verified, 0);
    assert.equal(k.registry.get('stuck').healthy, false);
  });

  await check('a late probe cannot replace a newer assessment or survive stop()', async (k) => {
    const pending = deferred();
    k.register('stuck', { getStatus: () => pending.promise });
    await k._phaseHealth();
    assert.equal(k.getHealthHistory()[0].snapshot.stuck.error, 'iak_timeout');
    k.register('stuck', { getStatus: () => ({ healthy: true }) });
    k._phaseHealth();
    pending.resolve({ healthy: false });
    const late = deferred();
    k.register('late', { getStatus: () => late.promise });
    const work = k._phaseHealth();
    k.stop();
    late.resolve({ healthy: true });
    await work;
    assert.equal(k.registry.get('late').lastSeen, null);
    assert.equal(k.registry.get('stuck').healthy, true);
    assert.equal(k.getHealthHistory().length, 2);
  });

  await check('no starts or restarts, healing idle, commerce or mutator modules, or bypassing the boundary', async (k, stats) => {
    let calls = 0;
    const hit = () => { calls++; };
    const bad = () => ({ health: 'critical' });
    k.register('start-only', { getStatus: bad, start: hit });
    k.register('restart-only', { getStatus: bad, restart: hit });
    k.register('mutator', { getStatus: bad, heal: hit }, { tier: 'mutator' });
    k.register('billingEngine', { getStatus: bad, heal: hit });
    k.register('idle', { getStatus: () => ({ healthy: false, running: false }), heal: hit });
    k.register('unarmed', { getStatus: bad, heal: hit, start: hit });
    k.register('blocked', { getStatus: bad, heal: hit }, { dependsOn: ['missing'] });
    k.register('quarantined', { getStatus: bad, heal: hit });
    k.quarantine.set('quarantined', {});
    for (let i = 0; i < 5; i++) k._phaseHealth();
    await k._phaseHeal();
    k.mode = 'full';
    await k._phaseHeal();
    k.register('local', { getStatus: bad, heal: hit });
    k._phaseHealth();
    k.mode = 'monitor';
    await k._phaseHeal();
    k.mode = 'safe-autonomy';
    const original = boundary.enforce;
    try {
      boundary.enforce = () => ({ ok: false });
      await k._phaseHeal();
      boundary.enforce = () => { throw new Error('unavailable'); };
      await k._phaseHeal();
    } finally { boundary.enforce = original; }
    assert.equal(calls, 0);
    assert.equal(stats().attempted, 0);
  });

  await check('a stale fault, a newly failed dependency and observe-only feedback cannot verify a repair', async (k, stats) => {
    let calls = 0;
    let healthy = false;
    k.register('root', { getStatus: () => ({ healthy: true }) });
    k.register('child', { getStatus: () => ({ healthy: false }), heal: () => { calls++; } }, { dependsOn: ['root'] });
    k.register('transient', { getStatus: () => ({ healthy }), heal: () => { calls++; } });
    k.register('observer', {
      getStatus: () => calls ? { ok: true, health: 'observe' } : { health: 'critical' },
      heal() { calls++; },
    });
    k._phaseHealth();
    k.registry.get('root').healthy = false;
    healthy = true;
    await k._phaseHeal();
    assert.equal(calls, 1);
    assert.equal(stats().verified, 0);
    assert.equal(k.registry.get('observer').healthy, false);
    assert.equal(k.registry.get('transient').healthy, true);
  });

  await check('rotating repair slices give later modules a chance', async (k, stats) => {
    for (let i = 0; i < 9; i++) {
      let ok = false;
      k.register('worker-' + i, { getStatus: () => ({ ok }), heal() { ok = true; } });
    }
    k._phaseHealth();
    await k._phaseHeal();
    assert.equal(stats().verified, stats().maxPerPhase);
    await k._phaseHeal();
    await k._phaseHeal();
    assert.equal(stats().verified, 9);
  });

  console.log(`✅ iak-recovery: ${passed} tests passed`);
}

main().catch((err) => { console.error(err); process.exitCode = 1; });
