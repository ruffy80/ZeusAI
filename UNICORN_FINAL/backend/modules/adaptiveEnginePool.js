'use strict';

/**
 * adaptiveEnginePool — AdaptiveModule01–82 + Engine1–62 continuum
 * 🇨🇭 Swiss Clockwork Precision Architecture.
 * Transformă cele 144 de module în unități de calcul reale, specializate pe domenii,
 * interconectate printr-un arbore de roți dințate (Gear Trains) cu latență de microsecundă.
 */

const fs = require('fs');
const path = require('path');
const { Engine } = require('./engine-core');
const { clockwork, microtime } = require('./swissClockworkOrchestrator');
const registry = require('./adaptiveEngineRegistry');

// Worker identity (name/alias/kind/index/shim file) is defined once in
// adaptiveEngineRegistry; this pool only owns worker lifecycle/state.
const { adaptiveCount: ADAPTIVE_COUNT, engineCount: ENGINE_COUNT } = registry.countsFromEnv();
const MODULES_DIR = __dirname;

const _adaptive = [];
const _engines = [];
const _byName = new Map();

function _makeWorker(name, kind, index, alias) {
  const spec = clockwork.getSpecs(name);
  const state = {
    name,
    id: name,
    kind,
    index,
    domain: spec ? spec.domain : kind,
    label: spec ? spec.label : name,
    running: false,
    startedAt: null,
    invocations: 0,
    lastInvokeAt: null,
    lastInvocationOk: null,
    errors: 0,
    lastLatencyUs: 0,
    totalLatencyUs: 0,
  };

  function linked() {
    return !!spec && typeof spec.work === 'function' && typeof worker.process === 'function'
      && clockwork.getSpecs(name) === spec && clockwork.getWorker(name) === worker
      && clockwork.getWorker(alias) === worker;
  }

  const worker = {
    name,
    id: name,
    alias,
    kind,
    index,
    domain: state.domain,
    label: state.label,
    spec,

    start() {
      state.running = linked();
      if (state.running && !state.startedAt) state.startedAt = new Date().toISOString();
      return this.getStatus();
    },

    stop() {
      state.running = false;
      return this.getStatus();
    },

    init() {
      return this.start();
    },

    heal() {
      // Reattach a missing worker without replacing another registered handler.
      if (!clockwork.getWorker(name) && spec && typeof spec.work === 'function') {
        clockwork.registerWorker(name, worker, alias);
      }
      const ready = linked();
      const healed = ready && state.lastInvocationOk !== false;
      return { ok: healed, healed, module: name, clockworkCalibrated: ready };
    },

    process(input = {}) {
      const t0 = microtime();
      state.invocations += 1;
      state.lastInvokeAt = new Date().toISOString();

      let work = null;
      let domainResult;
      try {
        if (!linked()) throw new Error('worker_unavailable');
        work = Engine.defaultWork(input);
        domainResult = spec.work(input);
        if (!domainResult || typeof domainResult.ok !== 'boolean') {
          throw new Error('invalid_worker_result');
        }
      } catch (err) {
        domainResult = { ok: false, domainError: err.message, recoveredByTourbillon: false };
      }
      state.lastInvocationOk = domainResult.ok;
      if (!domainResult.ok) state.errors += 1;

      const durationUs = Math.round(microtime() - t0);
      state.lastLatencyUs = durationUs;
      state.totalLatencyUs += durationUs;

      return {
        module: name,
        kind,
        domain: state.domain,
        label: state.label,
        receivedKeys: Object.keys(input || {}).slice(0, 20),
        checksum: work && work.checksum,
        bytes: work && work.bytes,
        durationMicroseconds: durationUs,
        ...domainResult,
        executionScope: spec && spec.simulation ? 'simulation' : 'local',
        at: state.lastInvokeAt,
      };
    },

    getStatus() {
      const ready = linked();
      return {
        ok: ready && state.lastInvocationOk !== false,
        module: name,
        name,
        alias,
        kind,
        domain: state.domain,
        label: state.label,
        precision: 'swiss-calibrated',
        gearTrainReady: ready,
        running: ready && state.running,
        startedAt: state.startedAt,
        invocations: state.invocations,
        lastInvokeAt: state.lastInvokeAt,
        lastInvocationOk: state.lastInvocationOk,
        lastLatencyUs: state.lastLatencyUs,
        errors: state.errors,
        honesty: {
          stubTheater: false,
          executionScope: spec && spec.simulation ? 'simulation' : 'local',
          note: 'Invocation metrics concern local processing only.',
        },
        timestamp: new Date().toISOString(),
      };
    },
  };

  _byName.set(name, worker);
  _byName.set(alias, worker);
  clockwork.registerWorker(name, worker, alias);
  return worker;
}

for (const d of registry.descriptorsFor('adaptive', ADAPTIVE_COUNT)) {
  _adaptive.push(_makeWorker(d.name, d.kind, d.index, d.alias));
}
for (const d of registry.descriptorsFor('engine', ENGINE_COUNT)) {
  _engines.push(_makeWorker(d.name, d.kind, d.index, d.alias));
}

function listDescriptors() {
  return registry.descriptors({ adaptiveCount: ADAPTIVE_COUNT, engineCount: ENGINE_COUNT });
}

function listSummary() {
  const status = clockwork.getStatus();
  const adaptiveRunning = _adaptive.filter((w) => w.getStatus().running).length;
  const enginesRunning = _engines.filter((w) => w.getStatus().running).length;
  return {
    ok: status.ok,
    generatedAt: new Date().toISOString(),
    precision: 'swiss-chronometer',
    clockwork: status,
    adaptive: {
      count: _adaptive.length,
      running: adaptiveRunning,
      idle: _adaptive.length - adaptiveRunning,
    },
    engines: {
      count: _engines.length,
      running: enginesRunning,
      idle: _engines.length - enginesRunning,
    },
    total: _adaptive.length + _engines.length,
  };
}

function listWorkers(kind) {
  if (kind === 'adaptive') return _adaptive.map((w) => w.getStatus());
  if (kind === 'engine') return _engines.map((w) => w.getStatus());
  return [..._adaptive, ..._engines].map((w) => w.getStatus());
}

function getWorker(name) {
  return _byName.get(name) || null;
}

function invoke(id, payload = {}) {
  const w = getWorker(id);
  if (!w) return { ok: false, error: 'unknown worker' };
  return w.process({ action: 'invoke', ...payload });
}

function startAll(opts = {}) {
  const soft = opts.soft !== false;
  let started = 0;
  for (const w of [..._adaptive, ..._engines]) {
    try {
      if (!w.start().running) throw new Error('Worker unavailable: ' + w.name);
      started += 1;
    } catch (_) {
      if (!soft) throw _;
    }
  }
  const total = _adaptive.length + _engines.length;
  const synchronized = started === total && clockwork.getStatus().ok;
  return { ok: synchronized, started, total, synchronized };
}

function materializeShims(opts = {}) {
  const names = [..._adaptive, ..._engines].map((w) => w.name).filter((name) => name && name.indexOf('#') < 0);
  const dir = opts.dir || MODULES_DIR;
  if (String(process.env.DISABLE_SELF_MUTATION || '') === '1' && !opts.force) {
    const missing = names.filter((name) => !fs.existsSync(path.join(dir, name + '.js')));
    return {
      ok: !missing.length,
      written: 0,
      existed: names.length - missing.length,
      missing,
      total: names.length,
      skipped: 'self_mutation_disabled',
      aliasesSkipped: true,
    };
  }
  let written = 0;
  let existed = 0;
  for (const name of names) {
    const file = path.join(dir, name + '.js');
    if (fs.existsSync(file) && !opts.force) {
      existed += 1;
      continue;
    }
    const body = registry.shimSource(name);
    try {
      fs.writeFileSync(file, body, 'utf8');
      written += 1;
    } catch (e) {
      return { ok: false, error: e.message, written, existed };
    }
  }
  return { ok: true, written, existed, total: names.length, aliasesSkipped: true };
}

function getStatus() {
  const summary = listSummary();
  return {
    ok: summary.ok,
    module: 'adaptiveEnginePool',
    name: 'Adaptive Engine Pool',
    protocol: 'AEP/2.0-SWISS',
    running: summary.adaptive.running + summary.engines.running > 0,
    adaptive: summary.adaptive.count,
    engines: summary.engines.count,
    total: summary.total,
    clockwork: summary.clockwork,
    summary,
    honesty: { materializesWorkers: true, claimsIndependentAgi: false },
    timestamp: new Date().toISOString(),
  };
}

function start() {
  startAll({ soft: true });
  return getStatus();
}

module.exports = {
  listSummary,
  listWorkers,
  listDescriptors,
  registry,
  getWorker,
  invoke,
  getStatus,
  start,
  startAll,
  materializeShims,
  ADAPTIVE_COUNT,
  ENGINE_COUNT,
  clockwork,
  runChain: clockwork.runChain.bind(clockwork),
};
