'use strict';

const { dependenciesReady } = require('./module-links');
const { autonomyKillSwitch } = require('../modules/autonomy-kill-switch');
const discovery = require('../modules/iak/module-discovery');
const boundary = require('../modules/world-standard/mutation-boundary-enforcer');

const MAX_ATTEMPTS = 3;
const MAX_PER_PHASE = 4;
const BACKOFF_MS = 90_000;
const TIMEOUT_MS = Math.max(25, Math.min(30_000, Number(process.env.IAK_REPAIR_TIMEOUT_MS) || 5000));

// Bound asynchronous work without blocking the harmonic scheduler. The hook
// itself may still be running after the deadline, so keep its instance locked.
function withDeadline(work) {
  let timer;
  const deadline = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error('iak_timeout')), TIMEOUT_MS);
  });
  return Promise.race([work, deadline]).finally(() => clearTimeout(timer));
}

// Observe-only surfaces are valid for monitoring, but cannot prove a repair.
function confirmsHealth(status) {
  if (!status || status.ok === false || status.healthy === false || status.running === false) return false;
  const signal = String(status.health || status.status || '').toLowerCase();
  if (['unknown', 'observe', 'idle', 'disabled', 'degraded', 'paused'].includes(signal)) return false;
  return status.ok === true || status.healthy === true
    || ['ok', 'healthy', 'ready', 'up', 'live', 'running', 'active'].includes(signal);
}

class IakRecovery {
  constructor() {
    this.records = new WeakMap(); // aliases of the same instance share the budget
    this.busy = new WeakSet();
    this.pendingHooks = new WeakSet();
    this.cursor = 0;
    this.counts = { attempted: 0, verified: 0, failed: 0, inFlight: 0 };
  }

  status(registry) {
    const seen = new Set();
    let exhausted = 0;
    let deferred = 0;
    for (const { instance } of registry.values()) {
      const rec = this.records.get(instance);
      if (!rec || seen.has(instance)) continue;
      seen.add(instance);
      if (rec.state === 'exhausted') exhausted++;
      if (rec.state === 'backoff') deferred++;
    }
    return { ...this.counts, exhausted, deferred, maxAttempts: MAX_ATTEMPTS, maxPerPhase: MAX_PER_PHASE, timeoutMs: TIMEOUT_MS };
  }

  // Only a new positive probe clears the budget. A passive recovery after a
  // failed hook is kept distinct from a verified repair by the kernel.
  observe(entry, status) {
    const rec = this.records.get(entry.instance);
    if (!rec || !rec.attempts) return true;
    if (!confirmsHealth(status)) return false;
    if (rec.state !== 'repairing') {
      Object.assign(rec, { state: 'healthy', attempts: 0, retryAt: null });
    }
    return true;
  }

  phase(kernel) {
    if (!['safe-autonomy', 'full', 'standard'].includes(kernel.mode)) return;
    const jobs = [];
    const order = kernel.bootOrder;
    const start = this.cursor;
    for (let k = 0; k < order.length && jobs.length < MAX_PER_PHASE && this.counts.inFlight < MAX_PER_PHASE; k++) {
      const idx = (start + k) % order.length;
      this.cursor = (idx + 1) % order.length;
      const name = order[idx];
      const entry = kernel.registry.get(name);
      if (!entry || entry.healthy || entry.checking || entry.starting || entry.startError || !entry.hasHeal || !entry.statusFn) continue;
      if (kernel.quarantine.has(name) || !entry.depsReady || !dependenciesReady(kernel, name)) continue;
      const tiers = [entry.tier, entry.honestyClass, discovery.classify(name).tier];
      if (tiers.includes('mutator') || tiers.includes('commerce')) continue;
      const rec = this.records.get(entry.instance);
      if (rec && (rec.attempts >= MAX_ATTEMPTS || rec.retryAt > Date.now() || rec.state === 'repairing')) continue;
      if (this.busy.has(entry.instance) || this.pendingHooks.has(entry.instance)) continue;
      jobs.push(this.repair(kernel, name, entry));
    }
    return Promise.all(jobs);
  }

  async repair(kernel, name, entry) {
    const { instance } = entry;
    const epoch = kernel._healthEpoch;
    const current = () => !autonomyKillSwitch() && epoch === kernel._healthEpoch && kernel.registry.get(name) === entry
      && !entry.starting && !entry.startError && !kernel.quarantine.has(name)
      && ['safe-autonomy', 'full', 'standard'].includes(kernel.mode) && dependenciesReady(kernel, name);
    let rec;
    this.busy.add(instance);
    entry.recovering = true;
    this.counts.inFlight++;
    try {
      // Health is sliced across hundreds of modules. A cached fault can be
      // several minutes old by the next repair phase. Confirm it first.
      const before = kernel._healthOne(name, {}, true);
      if (before && typeof before.then === 'function') await before;
      if (!current() || entry.healthy || !entry.depsReady) return;
      const status = entry.lastStatus;
      if (!status || kernel._isHealthy(status) || status.configured === false || status.disabled === true) return;
      if (status.running === false || status.active === false || status.started === false) return;
      if ((entry.hasStart || entry.hasInit) && ![status.running, status.active, status.started].includes(true)) return;
      if (!('heal' in instance) || typeof instance.heal !== 'function') return;
      const gate = boundary.enforce({ type: 'health.repair', engine: 'iak:' + name, targets: ['data/iak-heal/' + name] });
      if (!gate || !gate.ok) return;

      const prior = this.records.get(instance);
      rec = { state: 'repairing', attempts: (prior?.attempts || 0) + 1, attemptedAt: Date.now(), retryAt: null };
      this.records.set(instance, rec);
      this.counts.attempted++;
      let reason = 'hook_failed';
      try {
        let result = instance.heal();
        if (result && typeof result.then === 'function') {
          this.pendingHooks.add(instance);
          const work = Promise.resolve(result).finally(() => this.pendingHooks.delete(instance));
          result = await withDeadline(work);
        }
        if (result === false || result?.ok === false) return;
        if (!current()) { reason = 'stale'; return; }
        reason = 'unverified';
        const after = kernel._healthOne(name, {}, true);
        if (after && typeof after.then === 'function') await after;
        if (!current() || !entry.healthy) return;
        Object.assign(rec, { state: 'verified', attempts: 0, verifiedAt: Date.now() });
        this.counts.verified++;
      } catch (err) {
        if (err?.message === 'iak_timeout') reason = 'timeout';
      } finally {
        if (rec.state === 'repairing') {
          this.counts.failed++;
          rec.reason = reason;
          rec.state = rec.attempts >= MAX_ATTEMPTS ? 'exhausted' : 'backoff';
          if (rec.state === 'backoff') rec.retryAt = Date.now() + BACKOFF_MS * (2 ** (rec.attempts - 1));
        }
        kernel._log(`IAK heal ${name}: ${rec.state}${rec.reason ? ' (' + rec.reason + ')' : ''}`);
      }
    } catch (err) {
      kernel._log(`IAK heal ${name}: preflight failed`);
    } finally {
      entry.recovering = false;
      this.busy.delete(instance);
      this.counts.inFlight--;
    }
  }
}

module.exports = { IakRecovery, withDeadline };
