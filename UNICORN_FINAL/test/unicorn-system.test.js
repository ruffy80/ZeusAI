'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
Object.assign(process.env, {
  NODE_ENV: 'test', DISABLE_SELF_MUTATION: '1', UNICORN_RUNTIME_PROFILE: 'stable',
  ZEUS_STATE_DIR: fs.mkdtempSync(path.join(os.tmpdir(), 'unicorn-system-')),
  DB_PATH: ':memory:', ARRE_SCHEDULED_WATCHES: '', ZEUS_SOCIAL_AUTO_POST: '0', IAK_START_TIMEOUT_MS: '100',
  AUTONOMY_KILL_SWITCH: '0', UNICORN_AUTONOMY: 'on', DISABLE_AUTONOMY_LOOP: '0',
});
const { IntegratedAutonomyKernel } = require('../backend/modules/integrated-autonomy-kernel');
const { inventory, dependenciesReady } = require('../backend/lib/module-links');
const discovery = require('../backend/modules/iak/module-discovery');
const sal = require('../backend/modules/sovereign-autonomy-loop');
const flush = () => new Promise(resolve => setImmediate(resolve));

function stub(name, value) {
  const filename = require.resolve('../backend/modules/' + name);
  require.cache[filename] = { filename, exports: value, loaded: true, children: [] };
}

async function startTests() {
  const k = new IntegratedAutonomyKernel();
  k._log = () => {};
  const history = [];
  let release;
  const root = {
    init() { return new Promise(resolve => { release = resolve; }); },
    start() { history.push('root'); },
    getStatus() { return { ok: true }; },
  };
  const child = { start() { history.push('child'); } };
  k.register('child', child, { tier: 'infra', dependsOn: ['root'] });
  k.register('root', root, { tier: 'infra' });
  k.register('alias', root, { tier: 'infra' });
  assert.equal(k.causalStart().pending, 1);
  k.causalStart();
  assert.deepEqual(history, []);
  release({ ok: true });
  await flush();
  assert.deepEqual(history, ['root']);
  assert.equal(dependenciesReady(k, 'child'), false);
  await k._phaseHealth();
  k.causalStart();
  assert.deepEqual(history, ['root', 'child']);
  k.unregister('root');
  assert.equal(dependenciesReady(k, 'child'), false);
  k.register('root', { start: async () => { throw new Error('sensitive'); } }, { tier: 'infra' });
  k.causalStart();
  await flush();
  assert.equal(k.registry.get('root').startError, true);
  assert.equal(k._startedByIak.has('root'), false);
  k.register('cycle', {}, { dependsOn: ['cycle'] });
  assert.equal(dependenciesReady(k, 'cycle'), false);
  assert.equal(discovery.isCommerceConfigured({ isConfigured: async () => false }), false);
  const cyclic = {};
  cyclic.default = cyclic;
  assert.equal(discovery.unwrapExport(cyclic), null);
  const pending = { init: () => new Promise(resolve => { release = resolve; }), start: () => history.push('late') };
  k.register('late', pending, { tier: 'infra' });
  k.causalStart();
  process.env.AUTONOMY_KILL_SWITCH = '1';
  release();
  await flush();
  assert.ok(!history.includes('late'));
  assert.equal((await sal.runLoopTick('atro')).reason, 'disabled');
  process.env.AUTONOMY_KILL_SWITCH = '0';
  const late = new IntegratedAutonomyKernel();
  late._log = () => {};
  late.register('slow', pending, { tier: 'infra' });
  assert.equal(late.causalStart().pending, 1);
  await new Promise(resolve => setTimeout(resolve, 125));
  assert.equal(late.registry.get('slow').startError, true);
  assert.equal(late.causalStart().pending, 1);
  release();
  await flush();
  assert.ok(!history.includes('late'));
  assert.equal(late.registry.get('slow').starting, false);
}

async function loopTests() {
  process.env.MARKETING_SCHEDULER_QUEUE = path.join(process.env.ZEUS_STATE_DIR, 'marketing.jsonl');
  process.env.MARKETING_SCHEDULER_DISABLED = '1';
  const scheduler = require('../backend/modules/marketing-innovations/scheduler');
  const outcomes = [{ ok: false }, { ok: true, dryRun: true }, { ok: true }];
  stub('marketing-innovations/outbound-publisher', { publish: async () => outcomes.shift() });
  for (let i = 0; i < 3; i++) scheduler.schedule({ platform: 'rss', body: 'test', atMs: Date.now() - 10 });
  process.env.AUTONOMY_KILL_SWITCH = '1';
  assert.equal(await scheduler._drainOnce(), 0);
  process.env.AUTONOMY_KILL_SWITCH = '0';
  await Promise.all([scheduler._drainOnce(), scheduler._drainOnce()]);
  assert.equal(scheduler.status().failed, 1);
  assert.equal(scheduler.status().dryRun, 1);
  assert.equal(scheduler.status().sent, 1);
  let notify;
  let calls = 0;
  stub('autonomous-client-magnet', {
    runProofBeforePayTeaser: () => { calls++; return new Promise(resolve => { notify = resolve; }); },
  });
  const arre = require('../backend/modules/autonomous-recurring-revenue-engine');
  const { watch } = arre.registerDriftWatch({ domain: 'example.com', cadenceDays: 99 });
  assert.equal(watch.cadenceDays, 30);
  watch.nextRunAt = '2020-01-01T00:00:00Z';
  assert.equal((await sal.runLoopTick('arre')).deferred, true);
  assert.equal(calls, 0);
  process.env.ARRE_SCHEDULED_WATCHES = watch.watchId + '@example.com';
  const work = sal.runLoopTick('arre');
  assert.equal((await sal.runLoopTick('arre')).reason, 'in_flight');
  assert.equal((await arre.runDriftWatchCycle(watch.watchId)).deferred, true);
  notify({ ok: true, liveScore: 90 });
  assert.equal((await work).completed, 1);
  assert.equal((await sal.runLoopTick('arre')).deferred, true);
  assert.equal(calls, 1);
  assert.equal(watch.runsCompleted, 1);
  assert.equal((await sal.runLoopTick('arsp')).reason, 'disabled');
  assert.equal((await sal.runLoopTick('__proto__')).ok, false);
  stub('unicorn-site-synaptic-bridge', { runSynapticSync: () => ({ ok: true, sync: { siteLinkOk: false } }) });
  assert.equal((await sal.runLoopTick('ussb')).ok, false);
  stub('cognitive-growth-optimizer', {});
  assert.equal((await sal.runLoopTick('cego')).ok, false);
  stub('cognitive-growth-optimizer', { runEvolutionCheckpoint: async () => { throw new Error('sensitive'); } });
  assert.equal((await sal.runLoopTick('cego')).error, 'task_failed');
  const view = sal.getStatus();
  view.loops.cego.runs = 500;
  assert.equal(sal.getStatus().loops.cego.runs, 2);
  assert.ok(!JSON.stringify(view).includes('sensitive'));
}

async function organismTests() {
  let sweeps = 0;
  let deliveries = 0;
  const totals = { economicsReady: false, trailing30dProfitUsd: null, trailing30dPaidOrders: 2,
    trailing30dAiCostUsd: 4, realPaidOrders: 2, trailing30dGrossUsd: 10, trailing30dNetUsd: 9,
    trueNetProfitUsd: 5, aiFulfillmentCostUsd: 4 };
  const treasury = {
    getStatus() { throw new Error('unexpected status probe'); },
    reconcileLedger: () => ({ ok: true, totals }),
    runRecoverySweep() { sweeps++; return { ok: true, candidatesFound: 0 }; },
  };
  stub('autonomous-treasury-reconciler', treasury);
  stub('autonomous-service-provisioning', { runScheduledCycles() { deliveries++; return { ok: true }; } });
  stub('neural-swarm-llm-cascade', { health: () => ({ ok: true }) });
  stub('cognitive-evolution-genome', { health: () => ({ ok: true }) });
  const organism = require('../backend/modules/autonomous-organism-orchestrator');
  const k = new IntegratedAutonomyKernel();
  k._log = () => {};
  k.register('custom-treasury', treasury);
  k.discoverAndRegister({ softRequireMissing: false });
  const audit = inventory(k);
  const row = audit.rows.find(x => x.file === 'autonomous-organism-orchestrator/index.js');
  assert.ok(k.registry.get(row.owner).dependsOn.includes('custom-treasury'));
  assert.equal(organism.getStatus().homeostasisScore, null);
  assert.equal(organism.getOrganismManifest().payload.specialistAgents.length, 6);
  assert.equal(organism.health().measured, false);
  assert.deepEqual([sweeps, deliveries], [0, 0]);
  assert.equal((await sal.runLoopTick('atro')).completed, 2);
  assert.equal((await sal.runLoopTick('aspe')).completed, 1);
  organism.verifyExternalRegistryPresence = async () => {};
  organism.runSrePerformanceAgent = () => { throw new Error('sensitive'); };
  organism.runGrowthAgent = () => {
    organism.lastMeasuredRevenueLoop = { available: true, kpis: { checkoutOpens: 50 }, conversion: { checkoutToPaidPct: 4 } };
    return { organ: 'growth_acquisition', ok: true, score: 80 };
  };
  organism.runRedTeamAudit = () => ({ organ: 'redteam_security', ok: true, score: 90 });
  const beat = await organism.runOrganismHeartbeat();
  assert.equal(beat.ok, false);
  assert.equal(beat.organs.length, 6);
  assert.equal(beat.latestBlueprint.objective.baselineAvailable, false);
  beat.organs[0].score = -5;
  assert.equal(organism.getStatus().specialistAgents[0].score, 80);
  assert.deepEqual([sweeps, deliveries], [1, 1]);
  totals.economicsReady = true;
  totals.trailing30dProfitUsd = -1;
  const loss = await organism.runOrganismHeartbeat();
  assert.equal(loss.latestBlueprint.objective.id, 'verify_unit_economics_before_growth');
  totals.trailing30dProfitUsd = 5;
  const gain = await organism.runOrganismHeartbeat();
  assert.equal(gain.latestBlueprint.objective.baselineAvailable, true);
  assert.equal(gain.latestBlueprint.objective.baseline, undefined);
  assert.equal(gain.latestBlueprint.evidence.commercialBottleneckAvailable, true);
}

async function main() {
  const free = os.freemem;
  os.freemem = () => os.totalmem() / 2;
  try {
    await startTests();
    await loopTests();
    await organismTests();
  } finally { os.freemem = free; }
  console.log('PASS UNICORN dependency, lifecycle, watch, scheduler, heartbeat and financial integration');
}
main().then(() => process.exit(0), err => { console.error(err); process.exit(1); });
