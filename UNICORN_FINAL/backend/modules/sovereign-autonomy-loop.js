'use strict';

/**
 * SAL/1.0 — Sovereign Autonomy & Agent-Economy Singularity Loop
 *
 * Unifies the Unicorn autonomous backend into a genuine 24/7 closed-loop
 * organism with adaptive load shedding (protects /health and /api/checkout/*
 * under memory pressure) and a machine-readable Agent-Economy matrix for
 * external AI agents (MCP, A2A, x402, Ed25519 Witness, Multi-Rail Checkout).
 *
 * Zero fabricated metrics: every counter and timestamp reflects real executions.
 */

const os = require('os');

const PROTOCOL = 'SAL/1.0';
const PUBLIC_BASE = String(process.env.PUBLIC_APP_URL || process.env.APP_BASE_URL || 'https://zeusai.pro').replace(/\/+$/, '');

const state = {
  started: false,
  startedAt: null,
  loadSheddingActive: false,
  lastLoadCheckAt: null,
  freeMemRatio: 1,
  loops: {
    atro: { intervalMs: 15 * 60 * 1000, runs: 0, lastRunAt: null, lastOk: null, lastError: null },
    aspe: { intervalMs: 30 * 60 * 1000, runs: 0, lastRunAt: null, lastOk: null, lastError: null },
    arre: { intervalMs: 60 * 60 * 1000, runs: 0, lastRunAt: null, lastOk: null, lastError: null },
    aoso: { intervalMs: 10 * 60 * 1000, runs: 0, lastRunAt: null, lastOk: null, lastError: null },
    acre: { intervalMs: 10 * 60 * 1000, runs: 0, lastRunAt: null, lastOk: null, lastError: null },
    aode: { intervalMs: 6 * 60 * 60 * 1000, runs: 0, lastRunAt: null, lastOk: null, lastError: null },
    ussb: { intervalMs: 5 * 60 * 1000, runs: 0, lastRunAt: null, lastOk: null, lastError: null },
    aiwi: { intervalMs: 30 * 60 * 1000, runs: 0, lastRunAt: null, lastOk: null, lastError: null },
    cego: { intervalMs: 60 * 60 * 1000, runs: 0, lastRunAt: null, lastOk: null, lastError: null },
    arsp: { intervalMs: 12 * 60 * 60 * 1000, runs: 0, lastRunAt: null, lastOk: null, lastError: null },
    driftMonitor: { intervalMs: 6 * 60 * 60 * 1000, runs: 0, lastRunAt: null, lastOk: null, lastError: null },
  },
};

const timers = [];

function checkLoadShedding() {
  const total = os.totalmem() || 1;
  const free = os.freemem();
  const ratio = Math.round((free / total) * 1000) / 1000;
  state.freeMemRatio = ratio;
  state.lastLoadCheckAt = new Date().toISOString();
  // Protect checkout & health whenever free system RAM drops below 12%
  state.loadSheddingActive = ratio < 0.12;
  return state.loadSheddingActive;
}

const { autonomyKillSwitch, socialAutoPostEnabled } = require('./autonomy-kill-switch');
const { shouldScheduleCron, withLeaderLock, defaultLockState } = require('./autonomy-guard');
const { sharedCycle } = require('../lib/shared-cycle');

function tasks(name, batchSize) {
  switch (name) {
    case 'atro': return [
      () => require('./autonomous-treasury-reconciler').reconcileLedger(),
      () => sharedCycle(require('./autonomous-treasury-reconciler'), 'runRecoverySweep'),
    ];
    case 'aspe': return [() => sharedCycle(require('./autonomous-service-provisioning'), 'runScheduledCycles')];
    case 'arre': return [() => require('./autonomous-recurring-revenue-engine').runDueDriftWatches()];
    case 'aoso': return [() => require('./autonomous-organism-orchestrator').runOrganismHeartbeat()];
    case 'acre': return [() => require('./abandoned-checkout-recovery').runRecoverySweep()];
    case 'aode': return [
      () => require('./autonomous-organic-distribution').pushIndexNow(),
      () => {
        const gsc = require('./search-console-bridge');
        return gsc.armedEngines().includes('google') ? gsc.runGoogle({}) : { skipped: true };
      },
    ];
    case 'ussb': return [() => require('./unicorn-site-synaptic-bridge').runSynapticSync()];
    case 'aiwi': return [() => require('./ai-readiness-world-index').runIndexScanTick({ batchSize })];
    case 'cego': return [() => require('./cognitive-growth-optimizer').runEvolutionCheckpoint()];
    case 'arsp': {
      const methods = ['syndicateToBluesky', 'syndicateToMastodon'];
      if (process.env.DEV_AUTO_PUBLISH === '1') methods.push('syndicateToDevto');
      return methods.map(method => () => require('./autonomous-research-syndicator')[method]({}));
    }
    case 'driftMonitor': return [() => require('../../src/site/audit-email-delivery').runDriftMonitorTick({})];
    default: throw new Error('unknown_loop');
  }
}

async function runLoopTick(name) {
  if (!Object.hasOwn(state.loops, name)) return { ok: false, error: 'unknown_loop' };
  const slot = state.loops[name];
  const defer = reason => {
    slot.deferred = (slot.deferred || 0) + 1;
    slot.lastDeferredReason = reason;
    return { ok: true, deferred: true, reason };
  };
  const stopped = () => autonomyKillSwitch() || process.env.DISABLE_AUTONOMY_LOOP === '1'
    || (name === 'arsp' && !socialAutoPostEnabled());
  if (stopped()) return defer('disabled');
  if (slot.running) return defer('in_flight');
  if (checkLoadShedding() && name !== 'atro') return defer('load_shedding');
  let batchSize;
  if (name === 'aiwi') {
    const load = (os.loadavg()[0] || 0) / Math.max(1, os.cpus().length);
    if (load > 1.5 && process.env.NODE_ENV !== 'test') return defer('cpu_load_shedding');
    batchSize = state.freeMemRatio < 0.22 || load > 0.9 ? 1 : (state.freeMemRatio >= 0.35 && load < 0.6 ? 5 : 2);
  }
  slot.running = true;
  slot.lastRunAt = new Date().toISOString();
  slot.runs++;
  let completed = 0;
  let failed = 0;
  try {
    for (const run of tasks(name, batchSize)) {
      if (stopped()) break;
      try {
        const result = await run();
        if (result?.armed === false || result?.disabled || result?.deferred || result?.skipped || result?.reused) continue;
        if (result?.ok !== true || result.sync?.siteLinkOk === false || result.degraded === true) failed++;
        else completed++;
      } catch (_) { failed++; }
    }
    slot.lastCompletedTasks = completed;
    slot.lastFailedTasks = failed;
    if (!completed && !failed) return defer('no_work');
    slot.lastOk = failed === 0;
    slot.lastError = failed ? 'task_failed' : null;
    if (failed) slot.failures = (slot.failures || 0) + 1;
    else slot.successes = (slot.successes || 0) + 1;
    return { ok: slot.lastOk, loop: name, runs: slot.runs, completed, failed, error: slot.lastError };
  } finally {
    slot.running = false;
  }
}

// Only inspect the fixed SAL job names below. Other locks may identify tenants.
function getLoopLeases(env) {
  return Object.keys(state.loops).map(name => ({
    name, state: defaultLockState('sal-' + name, env),
  }));
}

function scheduleTick(name) {
  if (!shouldScheduleCron('sal-' + name).ok || autonomyKillSwitch()) return;
  return withLeaderLock('sal-' + name, () => runLoopTick(name)).catch(() => {
    state.loops[name].lastError = 'scheduler_failed';
    state.loops[name].lastOk = false;
  });
}

function start() {
  if (state.started || autonomyKillSwitch() || !shouldScheduleCron('sal').ok || process.env.DISABLE_AUTONOMY_LOOP === '1') {
    return getStatus();
  }
  state.started = true;
  state.startedAt = new Date().toISOString();
  checkLoadShedding();
  for (const [name, cfg] of Object.entries(state.loops)) {
    const t = setInterval(() => {
      scheduleTick(name);
    }, cfg.intervalMs);
    if (typeof t.unref === 'function') t.unref();
    timers.push(t);
  }
  // Fire AODE/1.0 + Search Console sitemap sync once 45s after boot so deploys never starve indexing!
  const bootAode = setTimeout(() => {
    scheduleTick('aode');
  }, 45 * 1000);
  if (typeof bootAode.unref === 'function') bootAode.unref();
  timers.push(bootAode);
  return getStatus();
}

function stop() {
  while (timers.length) {
    clearInterval(timers.pop());
  }
  state.started = false;
}

function getStatus() {
  checkLoadShedding();
  const loops = Object.fromEntries(Object.entries(state.loops).map(([name, slot]) => [
    name, { ...slot, overdue: !!slot.running && Date.now() - Date.parse(slot.lastRunAt) >= slot.intervalMs },
  ]));
  return {
    ok: true,
    protocol: PROTOCOL,
    started: state.started,
    startedAt: state.startedAt,
    loadSheddingActive: state.loadSheddingActive,
    freeMemRatio: state.freeMemRatio,
    lastLoadCheckAt: state.lastLoadCheckAt,
    degraded: Object.values(loops).some(slot => slot.lastOk === false || slot.overdue),
    loops,
  };
}

function getSingularityMatrix() {
  let asriHealth = null;
  try {
    const asri = require('./autonomous-runtime-immunity');
    if (asri && typeof asri.health === 'function') asriHealth = asri.health();
  } catch (_) {}

  let altRails = null;
  try {
    const alt = require('../../src/commerce/alt-rails-os');
    if (alt && typeof alt.getStatus === 'function') altRails = alt.getStatus();
  } catch (_) {}

  let catalogCount = 0;
  try {
    const ussb = require('./unicorn-site-synaptic-bridge');
    const unified = ussb.getUnifiedCatalog();
    catalogCount = Array.isArray(unified.items) ? unified.items.length : 0;
  } catch (_) {}

  return {
    ok: true,
    protocol: PROTOCOL,
    generatedAt: new Date().toISOString(),
    baseUrl: PUBLIC_BASE,
    agentEconomy: {
      mcpEndpoint: `${PUBLIC_BASE}/api/mcp`,
      mcpServerCard: `${PUBLIC_BASE}/.well-known/mcp/server-card.json`,
      glamaDiscovery: `${PUBLIC_BASE}/.well-known/glama.json`,
      a2aAgentCard: `${PUBLIC_BASE}/.well-known/agent.json`,
      x402Execute: `${PUBLIC_BASE}/api/x402/execute`,
      smceCheckout: `${PUBLIC_BASE}/api/smce/checkout`,
      catalogApi: `${PUBLIC_BASE}/api/v1/catalog`,
      pricingApi: `${PUBLIC_BASE}/api/v1/pricing`,
      modelsApi: `${PUBLIC_BASE}/api/v1/public/models`,
      academyUrl: `${PUBLIC_BASE}/academy`,
      verticalsUrl: `${PUBLIC_BASE}/verticals`,
      aiwiIndexUrl: `${PUBLIC_BASE}/index/ai-readiness`,
      aiwiApi: `${PUBLIC_BASE}/api/aiwi/index`,
      aiwiMoversApi: `${PUBLIC_BASE}/api/aiwi/movers`,
      aiReadinessRss: `${PUBLIC_BASE}/feed/ai-readiness.xml`,
      mcpInstallUrl: `${PUBLIC_BASE}/install/mcp`,
      githubActionInstallUrl: `${PUBLIC_BASE}/install/github-action`,
      livePreviewApi: `${PUBLIC_BASE}/api/demo/live-preview`,
      fixPreviewApi: `${PUBLIC_BASE}/api/magnet/fix-preview`,
      growthTelemetryApi: `${PUBLIC_BASE}/api/growth/telemetry`,
      growthEvolutionApi: `${PUBLIC_BASE}/api/growth/evolution`,
      witnessStatus: `${PUBLIC_BASE}/api/witness/status`,
      publicKeys: `${PUBLIC_BASE}/.well-known/keys.json`,
      catalogItems: catalogCount,
    },
    paymentRails: {
      primary: 'btc-direct',
      stripeSettleReady: !!(altRails && altRails.stripeSettleReady),
      paypalArmed: !!(altRails && altRails.paypalArmed),
      nowpaymentsArmed: !!(altRails && altRails.nowpaymentsArmed),
    },
    runtimeImmunity: asriHealth ? {
      score: asriHealth.score,
      grade: asriHealth.grade,
      posture: asriHealth.posture,
    } : null,
    autonomy: getStatus(),
    honesty: 'All telemetry and rail states are measured live; no synthetic revenue or fabricated benchmarks.',
  };
}

module.exports = {
  PROTOCOL,
  start,
  stop,
  runLoopTick,
  getLoopLeases,
  checkLoadShedding,
  getStatus,
  getSingularityMatrix,
};
