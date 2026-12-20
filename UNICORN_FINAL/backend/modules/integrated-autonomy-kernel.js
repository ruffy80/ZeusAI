// =====================================================================
// OWNERSHIP: Acest fișier este proprietatea exclusivă a lui Vladoi Ionut
// Email: vladoi_ionut@yahoo.com
// BTC Address: bc1q4f7e66z87mdfj56kz0dj5hvcnpmh0qh4wuv22e
// =====================================================================

'use strict';

/**
 * Integrated Autonomy Kernel — IAK/1.1
 * =====================================
 * Single master orchestrator that consolidates the former competing
 * meta-orchestrators into one harmonic runtime:
 *
 *   • Mesh registry / health / heal / sync  (ex unicornMeshOrchestrator)
 *   • Guardian 8-engine activation          (ex unicornOrchestrator)
 *   • External sense (Hetzner/DNS/GitHub)   (ex central-orchestrator)
 *   • Multi-tenant AI task queue            (ex saas-orchestrator-v4)
 *
 * Innovations:
 *   1. Harmonic Phased Tick — one master clock; phases sense→health→heal→sync→report
 *   2. Causal Boot Graph — register({ dependsOn }) delays "live" until deps healthy.
 *   3. Conflict Quarantine — duplicate capability claims cannot fight over one role.
 *   4. Total Module Continuum — discover → causalStart → health → heal → rediscover forever.
 *   5. Honesty Fence — commerce/mutator modules never auto-start when unsafe/unconfigured.
 *
 * Public legacy entry points re-export facets of this singleton (shims).
 */

const { EventEmitter } = require('events');

// Facets live under ./iak and MUST NOT be loaded via public shims (cycle-safe).
const externalSense = require('./iak/external-sense');
const tenantQueue = require('./iak/tenant-queue');
const guardianEngines = require('./iak/guardian-engines');
const moduleDiscovery = require('./iak/module-discovery');
const moduleCoverage = require('./iak/module-coverage');
const { dependenciesReady, bindDependencies, ownersByInstance } = require('../lib/module-links');
const { startOnce } = require('../lib/module-start');
const { autonomyKillSwitch } = require('./autonomy-kill-switch');
const { IakRecovery, withDeadline } = require('../lib/iak-recovery');

const HARMONIC_MS = parseInt(process.env.IAK_HARMONIC_MS || '15000', 10);
const REPORT_EVERY = Math.max(1, parseInt(process.env.IAK_REPORT_EVERY || '20', 10)); // every N ticks
const SYNC_EVERY = Math.max(1, parseInt(process.env.IAK_SYNC_EVERY || '4', 10));
const HEALTH_SLICE_MS = Math.max(10, parseInt(process.env.IAK_HEALTH_SLICE_MS || '40', 10));
const HEALTH_SLICE_MAX = Math.max(8, parseInt(process.env.IAK_HEALTH_SLICE_MAX || '48', 10));
const HEALTH_FRESH_MS = Math.max(5000, parseInt(process.env.IAK_HEALTH_FRESH_MS || '20000', 10));
const DISCOVER_MIN_MS = Math.max(15000, parseInt(process.env.IAK_DISCOVER_MIN_MS || '45000', 10));
const KERNEL_ID = 'IAK/1.1';

const PHASES = Object.freeze(['sense', 'health', 'heal', 'sync', 'report']);

class IntegratedAutonomyKernel extends EventEmitter {
  constructor() {
    super();
    this.cache = new Map();
    this.cacheTTL = 60000;
    this.setMaxListeners(100);

    this.id = KERNEL_ID;
    this.registry = new Map();
    this.capabilities = new Map(); // capability → ownerName
    this.quarantine = new Map(); // name → { reason, since, capability }
    this.bootOrder = [];
    this.eventLog = [];
    this.healthLog = [];
    this.startedAt = Date.now();
    this.cycleCount = 0;
    this.phaseIndex = 0;
    this._timers = [];
    this.running = false;
    this.mode = null;
    this._facetBoot = { external: false, tenants: false, guardian: false };
    this._discovery = {
      lastScan: null,
      registered: 0,
      started: 0,
      skipped: 0,
      continuumCycles: 0,
      lastCausalStart: null,
      lastSolution: null,
    };
    this._startedByIak = new Set();
    this._healthCursor = 0;
    this._healthEpoch = 0;
    this._recovery = new IakRecovery();
    this._continuumEvery = Math.max(2, parseInt(process.env.IAK_CONTINUUM_EVERY || '8', 10));

    // Facet handles (same instances as public shims export)
    this.external = externalSense;
    this.tenants = tenantQueue;
    this.guardian = guardianEngines;
    this.discovery = moduleDiscovery;
  }

  // ------------------------------------------------------------------ registry

  /**
   * @param {string} name
   * @param {object} instance
   * @param {object} [opts]
   * @param {string} [opts.statusFn]
   * @param {string[]} [opts.dependsOn]
   * @param {string|string[]} [opts.capability] — unique role claim(s)
   * @param {number} [opts.bootPriority] — lower boots first (causal order hint)
   */
  register(name, instance, opts = {}) {
    if (!name || !instance) return { ok: false, reason: 'invalid_args' };

    // Conflict Quarantine: refuse / quarantine duplicate capability owners
    const caps = []
      .concat(opts.capability || [])
      .map((c) => String(c || '').trim())
      .filter(Boolean);
    for (const cap of caps) {
      const owner = this.capabilities.get(cap);
      if (owner && owner !== name) {
        this.quarantine.set(name, {
          reason: 'capability_conflict',
          capability: cap,
          owner,
          since: new Date().toISOString(),
        });
        this._log(`🚧 Quarantine ${name}: capability "${cap}" already owned by ${owner}`);
        this.emit('module:quarantined', { name, capability: cap, owner });
        return { ok: false, reason: 'capability_conflict', capability: cap, owner };
      }
    }

    if (this.quarantine.has(name)) {
      // Re-register after conflict cleared
      this.quarantine.delete(name);
    }

    const statusFn = opts.statusFn
      || (instance.getStatus ? 'getStatus' : null)
      || (instance.getRevenueStatus ? 'getRevenueStatus' : null)
      || (instance.getViralStatus ? 'getViralStatus' : null)
      || (instance.getMetrics ? 'getMetrics' : null)
      || null;

    const dependsOn = Array.isArray(opts.dependsOn)
      ? opts.dependsOn.map(String).filter(Boolean)
      : [];

    // Merge if already registered — preserve health counters, upgrade metadata
    const registered = this.registry.get(name);
    const prev = registered && registered.instance === instance ? registered : null;
    if (!prev) this._startedByIak.delete(name);
    this.registry.set(name, {
      instance,
      statusFn,
      lastStatus: prev ? prev.lastStatus : null,
      lastSeen: prev ? prev.lastSeen : null,
      healthy: prev ? prev.healthy : true,
      errors: prev ? prev.errors : 0,
      dependsOn,
      bootPriority: Number.isFinite(opts.bootPriority) ? opts.bootPriority : 100,
      capabilities: caps,
      depsReady: dependsOn.length === 0,
      live: dependsOn.length === 0 && (!prev || prev.healthy),
      tier: opts.tier || (prev && prev.tier) || 'observe',
      honestyClass: opts.honestyClass || (prev && prev.honestyClass) || 'observe',
      hasStart: typeof instance.start === 'function',
      hasInit: typeof instance.init === 'function',
      hasHeal: typeof instance.heal === 'function' && 'heal' in Object(instance),
      startedByIak: prev ? !!prev.startedByIak : false,
    });

    for (const cap of caps) this.capabilities.set(cap, name);

    this._recomputeBootOrder();
    this._log(`✅ Modul înregistrat: ${name}${caps.length ? ` [${caps.join(',')}]` : ''}`);
    this.emit('module:registered', { name, ts: new Date().toISOString(), capabilities: caps });
    return { ok: true, name };
  }

  unregister(name) {
    const entry = this.registry.get(name);
    if (!entry) return false;
    for (const cap of entry.capabilities || []) {
      if (this.capabilities.get(cap) === name) this.capabilities.delete(cap);
    }
    this.registry.delete(name);
    this._startedByIak.delete(name);
    this.quarantine.delete(name);
    this._recomputeBootOrder();
    return true;
  }

  _recomputeBootOrder() {
    const names = [...this.registry.keys()];
    names.sort((a, b) => {
      const ea = this.registry.get(a);
      const eb = this.registry.get(b);
      const pa = (ea && ea.bootPriority) || 100;
      const pb = (eb && eb.bootPriority) || 100;
      if (pa !== pb) return pa - pb;
      return a.localeCompare(b);
    });
    // Kahn-ish: push modules whose deps appear earlier
    const ordered = [];
    const placed = new Set();
    let guard = 0;
    while (ordered.length < names.length && guard < names.length * 3) {
      guard++;
      let progressed = false;
      for (const n of names) {
        if (placed.has(n)) continue;
        const deps = (this.registry.get(n) && this.registry.get(n).dependsOn) || [];
        if (deps.every((d) => placed.has(d) || !this.registry.has(d))) {
          ordered.push(n);
          placed.add(n);
          progressed = true;
        }
      }
      if (!progressed) {
        for (const n of names) {
          if (!placed.has(n)) {
            ordered.push(n);
            placed.add(n);
          }
        }
      }
    }
    this.bootOrder = ordered;
  }

  // ------------------------------------------------------------------ start / stop

  /**
   * Idempotent master start. Starts harmonic tick + optionally facets.
   * @param {object} [opts]
   * @param {string} [opts.mode] — 'full' | 'monitor' | 'standard'
   * @param {boolean} [opts.ensureFacets=false]
   * @param {string} [opts.guardianMode]
   */
  start(opts = {}) {
    this.mode = (opts && opts.mode) || 'full';

    if (opts && opts.ensureFacets) {
      this.ensureFacets({
        guardianMode: opts.guardianMode || (this.mode === 'monitor' ? 'idle' : 'full'),
      });
    }

    if (this.running) {
      return this.getStatus();
    }

    this.running = true;
    this.startedAt = this.startedAt || Date.now();
    this._log(`🚀 ${KERNEL_ID} pornit — mode=${this.mode} (harmonic ${HARMONIC_MS}ms)`);

    // Immediate first phase slice (non-blocking)
    this._timers.push(setTimeout(() => this._harmonicTick(), 2000));
    this._timers.push(setInterval(() => this._harmonicTick(), HARMONIC_MS));

    this.emit('orchestrator:started', { ts: new Date().toISOString(), mode: this.mode, id: KERNEL_ID });
    this.emit('iak:started', { ts: new Date().toISOString(), mode: this.mode });
    return this.getStatus();
  }

  /**
   * Start facet runtimes idempotently (external sense, tenant queue, guardian).
   */
  ensureFacets(opts = {}) {
    try {
      if (this.external && typeof this.external.start === 'function') {
        const s = typeof this.external.getStatus === 'function' ? this.external.getStatus() : {};
        if (!s.running) this.external.start();
        this._facetBoot.external = true;
      }
    } catch (e) {
      this._log(`⚠️ external.start failed: ${e.message}`);
    }

    try {
      if (this.tenants && typeof this.tenants.start === 'function') {
        this.tenants.start(); // idempotent via this.active
        this._facetBoot.tenants = true;
      }
    } catch (e) {
      this._log(`⚠️ tenants.start failed: ${e.message}`);
    }

    try {
      if (this.guardian && typeof this.guardian.start === 'function') {
        const gMode = opts.guardianMode || 'full';
        this.guardian.start(gMode);
        this._facetBoot.guardian = true;
      }
    } catch (e) {
      this._log(`⚠️ guardian.start failed: ${e.message}`);
    }

    return { ...this._facetBoot };
  }

  stop() {
    this._healthEpoch++;
    this._timers.forEach((t) => clearInterval(t));
    this._timers = [];
    this.running = false;
    this._log(`⏹️  ${KERNEL_ID} oprit`);
  }

  // ------------------------------------------------------------------ harmonic tick

  _harmonicTick() {
    this.cycleCount++;
    const phase = PHASES[this.phaseIndex % PHASES.length];
    this.phaseIndex++;

    try {
      switch (phase) {
        case 'sense':
          this._phaseSense();
          break;
        case 'health':
          this._phaseHealth();
          break;
        case 'heal':
          this._phaseHeal();
          break;
        case 'sync':
          if (this.cycleCount % SYNC_EVERY === 0) this._phaseSync();
          break;
        case 'report':
          if (this.cycleCount % REPORT_EVERY === 0) this._phaseReport();
          break;
        default:
          break;
      }
    } catch (err) {
      this._log(`❌ Harmonic phase ${phase} failed: ${err.message}`);
      this.emit('iak:phase-error', { phase, error: err.message });
    }

    this.emit('iak:tick', {
      cycle: this.cycleCount,
      phase,
      ts: new Date().toISOString(),
    });

    // Research pipeline is daily, not per harmonic tick. noteTick no-ops
    // unless RESEARCH_PIPELINE_SCHEDULE=1 and 24h have elapsed.
    this._noteResearchPipeline();
  }

  _noteResearchPipeline() {
    if (String(process.env.RESEARCH_PIPELINE_SCHEDULE || '') !== '1') return;
    try {
      const pipeline = require('./research-pipeline');
      if (typeof pipeline.noteTick !== 'function') return;
      Promise.resolve(pipeline.noteTick()).catch((err) => {
        this._log(`research-pipeline tick: ${err.message}`);
      });
    } catch (err) {
      this._log(`research-pipeline unavailable: ${err.message}`);
    }
  }

  _phaseSense() {
    try {
      // Perpetual Module Continuum — rediscover + causal-start gaps forever
      if (this.cycleCount > 0 && this.cycleCount % this._continuumEvery === 0) {
        this._continuumReconcile();
      }
      if (this.mode === 'monitor') {
        this.emit('iak:sense', { mode: 'monitor', continuum: this._discovery });
        return;
      }
      this.emit('iak:sense', {
        external: typeof this.external.getStatus === 'function' ? this.external.getStatus() : null,
        tenants: typeof this.tenants.getHealthReport === 'function' ? this.tenants.getHealthReport() : null,
        continuum: this._discovery,
      });
    } catch (_) { /* sense is best-effort */ }
  }

  _healthSliceEnabled() {
    if (process.env.NODE_ENV === 'test') return false;
    if (process.env.IAK_HEALTH_SLICE === '0') return false;
    return true;
  }

  _healthOne(name, snapshot, force = false) {
    if (this.quarantine.has(name)) {
      snapshot[name] = { healthy: false, quarantined: true };
      return 'quarantined';
    }
    const entry = this.registry.get(name);
    if (!entry) return 'missing';
    if (entry.starting || entry.checking || (entry.recovering && !force)) {
      snapshot[name] = { healthy: entry.healthy, pending: true };
      return 'pending';
    }
    entry.depsReady = dependenciesReady(this, name);

    if (
      !force && entry.depsReady && this._healthSliceEnabled()
      && entry.healthy
      && entry.lastSeen
      && (Date.now() - entry.lastSeen) < HEALTH_FRESH_MS
    ) {
      snapshot[name] = {
        healthy: true,
        depsReady: entry.depsReady !== false,
        live: !!entry.live,
        ts: entry.lastSeen,
        skippedFresh: true,
      };
      return 'fresh';
    }

    const epoch = this._healthEpoch;
    const current = () => epoch === this._healthEpoch && this.registry.get(name) === entry && !this.quarantine.has(name);
    const record = (status) => {
      if (!current()) return 'stale';
      const depsReady = entry.depsReady = dependenciesReady(this, name);
      entry.lastStatus = status;
      entry.lastSeen = Date.now();
      const selfHealthy = !entry.startError && this._isHealthy(status);
      entry.healthy = selfHealthy && depsReady && this._recovery.observe(entry, status);
      entry.live = entry.healthy;
      entry.errors = entry.healthy ? 0 : entry.errors + 1;

      snapshot[name] = {
        healthy: entry.healthy,
        depsReady,
        live: entry.live,
        ts: entry.lastSeen,
      };

      if (!entry.healthy) {
        this._log(`⚠️  Modul degradat: ${name} (erori: ${entry.errors}${depsReady ? '' : ', deps-blocked'})`);
        this.emit('module:unhealthy', { name, status, depsReady, ts: new Date().toISOString() });
      }
      return 'probed';
    };
    const failure = (err) => {
      if (!current()) return 'stale';
      const message = String(err?.message || 'status_failed').slice(0, 180);
      entry.lastStatus = null;
      entry.lastSeen = Date.now();
      entry.errors++;
      entry.healthy = false;
      entry.live = false;
      this._log(`❌ Eroare status ${name}: ${message}`);
      this.emit('module:error', { name, error: message, ts: new Date().toISOString() });
      snapshot[name] = { healthy: false, error: message };
      return 'error';
    };
    try {
      const status = entry.statusFn && typeof entry.instance[entry.statusFn] === 'function'
        ? entry.instance[entry.statusFn]()
        : { ok: true, health: 'observe', note: 'no_status_fn' };
      if (status && typeof status.then === 'function') {
        entry.checking = true;
        if (!entry.lastSeen) entry.healthy = entry.live = false;
        return withDeadline(status).then(record).catch(failure).finally(() => { entry.checking = false; });
      }
      return record(status);
    } catch (err) {
      return failure(err);
    }
  }

  _phaseHealth() {
    const snapshot = {};
    const pending = new Map();
    const epoch = this._healthEpoch;
    const cycle = this.cycleCount;
    const order = this.bootOrder.length ? this.bootOrder : [...this.registry.keys()];
    const slice = this._healthSliceEnabled() && order.length > HEALTH_SLICE_MAX;
    const start = slice ? (this._healthCursor || 0) % Math.max(1, order.length) : 0;
    const t0 = Date.now();
    let processed = 0;
    let probed = 0;

    for (let k = 0; k < order.length; k++) {
      const idx = (start + k) % order.length;
      const name = order[idx];
      // Wait only on async parents in this slice. Otherwise a synchronous
      // child of an async parent would be reported blocked on every cycle.
      const entry = this.registry.get(name);
      const parents = (entry?.dependsOn || []).map((id) => pending.get(id)).filter(Boolean);
      const kind = parents.length
        ? Promise.all(parents).then(() => {
          if (epoch === this._healthEpoch && this.registry.get(name) === entry) return this._healthOne(name, snapshot);
        })
        : this._healthOne(name, snapshot);
      processed += 1;
      if (kind && typeof kind.then === 'function') {
        pending.set(name, kind);
        probed++;
      } else if (kind === 'probed' || kind === 'error') probed += 1;
      if (slice && (probed >= HEALTH_SLICE_MAX || (Date.now() - t0) >= HEALTH_SLICE_MS)) {
        this._healthCursor = (idx + 1) % order.length;
        break;
      }
      if (k === order.length - 1) this._healthCursor = 0;
    }

    const publish = () => {
      if (epoch !== this._healthEpoch) return;
      this.healthLog.push({ cycle, ts: new Date().toISOString(), snapshot, processed, probed });
      if (this.healthLog.length > 100) this.healthLog.shift();
      this.emit('mesh:heartbeat', { cycle, modules: snapshot, ts: new Date().toISOString() });
    };
    if (!pending.size) return publish();
    return Promise.all(pending.values()).then(publish).catch(() => this._log('IAK health: async phase failed'));
  }

  _phaseHeal() {
    if (autonomyKillSwitch()) return;
    return this._recovery.phase(this);
  }

  _phaseSync() {
    this._log(`🔄 Sincronizare IAK (${this.registry.size} module, ${this.quarantine.size} quarantine)`);
    const aggregated = this._collectAggregate();
    for (const [name, entry] of this.registry) {
      if (this.quarantine.has(name)) continue;
      try {
        if (typeof entry.instance.onMeshSync === 'function') {
          entry.instance.onMeshSync(aggregated);
        }
      } catch { /* optional hook */ }
    }
    this.emit('mesh:sync', { aggregated, ts: new Date().toISOString() });
  }

  _phaseReport() {
    const report = this.getStatus();
    this._log(
      `📊 IAK raport: ${report.healthyModules}/${report.totalModules} sănătoase | ` +
      `q=${report.quarantined} | uptime: ${Math.floor(report.uptimeMs / 60000)} min`
    );
    this.emit('mesh:report', { report, ts: new Date().toISOString() });
  }

  // ------------------------------------------------------------------ discovery + continuum

  /**
   * Compat for sovereign_innovations registerSovereignInnovations.js
   */
  registerModule(instance, opts = {}) {
    if (!instance) return { ok: false, reason: 'invalid_args' };
    const name = opts.name
      || instance.name
      || instance.id
      || instance.module
      || instance.constructor && instance.constructor.name
      || null;
    if (!name || name === 'Object') {
      return { ok: false, reason: 'missing_name' };
    }
    const cls = moduleDiscovery.classify(name);
    return this.register(String(name), instance, {
      statusFn: opts.statusFn,
      dependsOn: opts.dependsOn,
      capability: opts.capability || name,
      bootPriority: opts.bootPriority != null ? opts.bootPriority : cls.bootPriority,
      tier: opts.tier || cls.tier,
      honestyClass: opts.honestyClass || cls.honestyClass,
    });
  }

  /**
   * Discover all runtime-capable modules and register them on the mesh.
   * Idempotent — skips names already registered unless opts.replace.
   */
  discoverAndRegister(opts = {}) {
    const manifest = moduleDiscovery.scan({
      softRequireMissing: opts.softRequireMissing !== false,
      maxSoftRequires: opts.maxSoftRequires,
    });
    let registered = 0;
    let skipped = 0;
    const owners = ownersByInstance(this);
    for (const m of manifest.modules) {
      if (m.instance === this || (owners.has(m.instance) && owners.get(m.instance) !== m.name)) {
        skipped++;
        continue;
      }
      if (this.registry.has(m.name) && !opts.replace) {
        skipped++;
        continue;
      }
      // Capability: use name-scoped capability so we don't quarantine everything
      const r = this.register(m.name, m.instance, {
        statusFn: m.statusFn || undefined,
        dependsOn: opts.ignoreDepends ? [] : moduleDiscovery.defaultDependsOn(m.name, m.tier),
        capability: opts.uniqueCapabilities ? m.name : undefined,
        bootPriority: m.bootPriority,
        tier: m.tier,
        honestyClass: m.honestyClass,
      });
      if (r && r.ok) {
        registered++;
        owners.set(m.instance, m.name);
      }
      else skipped++;
    }
    if (!opts.ignoreDepends) bindDependencies(this);
    this._discovery.lastScan = new Date().toISOString();
    this._discovery.registered += registered;
    this._discovery.skipped += skipped;
    try {
      this._discovery.coverage = moduleCoverage.summarize(
        [...this.registry.keys()],
        moduleDiscovery.loadErrors(),
      );
    } catch (e) {
      this._discovery.coverage = {
        id: 'MCOV/1.0',
        ok: false,
        error: String(e && e.message || e).slice(0, 180),
      };
    }
    this._log(`🔎 Discovery: ${manifest.count} found · +${registered} registered · ${skipped} skipped · soft=${manifest.softRequires}`);
    this.emit('iak:discovered', { found: manifest.count, registered, skipped });
    return { found: manifest.count, registered, skipped, softRequires: manifest.softRequires, totalModules: this.registry.size };
  }

  /**
   * Walk causal boot order and start modules allowed by profile + honesty fence.
   */
  causalStart(opts = {}) {
    let bootImmortal = null;
    try { bootImmortal = require('./boot-immortal-os'); } catch (_) { bootImmortal = null; }
    const stable = bootImmortal && typeof bootImmortal.isStableProfile === 'function'
      ? bootImmortal.isStableProfile()
      : (String(process.env.UNICORN_RUNTIME_PROFILE || '').toLowerCase() === 'stable'
        || String(process.env.UNICORN_RUNTIME_PROFILE || '').toLowerCase() === 'safe');
    const selfMutationDisabled = String(process.env.DISABLE_SELF_MUTATION || '') === '1';

    const order = this.bootOrder.length ? this.bootOrder : [...this.registry.keys()];
    let started = 0;
    let skipped = 0;
    let pending = 0;
    const seen = new Set();
    const details = [];

    for (const name of order) {
      if (this.quarantine.has(name)) { skipped++; continue; }
      if (autonomyKillSwitch()) { skipped++; continue; }
      const entry = this.registry.get(name);
      if (!entry) { skipped++; continue; }

      const probe = {
        name,
        instance: entry.instance,
        hasStart: entry.hasStart || typeof entry.instance.start === 'function',
        hasInit: entry.hasInit || typeof entry.instance.init === 'function',
        tier: entry.tier || 'observe',
        honestyClass: entry.honestyClass || 'observe',
      };

      if (seen.has(entry.instance) || !dependenciesReady(this, name)) {
        skipped++;
        details.push({ name, action: 'skip', reason: seen.has(entry.instance) ? 'alias' : 'dependencies_pending' });
        continue;
      }
      const gate = moduleDiscovery.mayStart(probe, { stable, selfMutationDisabled });
      if (!gate.ok) {
        skipped++;
        details.push({ name, action: 'skip', reason: gate.reason });
        continue;
      }

      seen.add(entry.instance);
      if (this._startedByIak.has(name) && !opts.force) {
        skipped++;
        details.push({ name, action: 'already_iak_started' });
        continue;
      }

      // Already running? startOnce checks only after the IAK-started fast path.
      const allowed = () => !autonomyKillSwitch() && moduleDiscovery.mayStart(probe, {
        stable: stable || !!bootImmortal?.isStableProfile?.(),
        selfMutationDisabled,
      }).ok;
      const action = startOnce(this, name, entry, allowed, opts.startArg);
      if (action === 'started') started++;
      else if (action === 'pending') pending++;
      else skipped++;
      details.push({ name, action, reason: gate.reason });
    }
    const skipReasons = {};
    for (const d of details) {
      if (d.action === 'skip' && d.reason) {
        skipReasons[d.reason] = (skipReasons[d.reason] || 0) + 1;
      }
    }
    this._discovery.lastCausalStart = {
      at: new Date().toISOString(),
      started,
      skipped,
      pending,
      stable,
      selfMutationDisabled,
      skipReasons,
      details: details.slice(0, 80),
    };
    this._log(`▶️  Causal start: +${started} started · ${skipped} skipped (stable=${stable})`);
    this.emit('iak:causal-start', { started, skipped, stable, skipReasons });
    return { started, skipped, pending, stable, skipReasons, details: details.slice(0, 80) };
  }

  /**
   * Forever reconcile: rediscover gaps + retry causal starts for modules that should be live.
   */
  _continuumReconcile() {
    if (autonomyKillSwitch()) return;
    this._discovery.continuumCycles++;
    try {
      const last = this._discovery.lastScan && Date.parse(this._discovery.lastScan);
      const due = !last || !Number.isFinite(last) || (Date.now() - last) >= DISCOVER_MIN_MS;
      if (due) {
        const already = this.registry.size;
        this.discoverAndRegister({
          // After the mesh is populated, skip bulk soft-require — requiring
          // 50 heavy modules on the continuum tick stalled /api/health/live.
          softRequireMissing: already < 120,
          maxSoftRequires: already < 120 ? 50 : 8,
        });
      }
    } catch (e) {
      this._log(`⚠️ continuum discover failed: ${e.message}`);
    }
    try {
      // Under monitor/safe-autonomy still allow stable allowlist starts (infra forever-on)
      this.causalStart();
    } catch (e) {
      this._log(`⚠️ continuum causalStart failed: ${e.message}`);
    }
    // Master duty: drive TAAC armAll under safe-autonomy / full (never invent GMV)
    try {
      this.ensureSafeAutonomyActivation({ source: 'iak-continuum' });
    } catch (e) {
      this._log(`⚠️ TAAC arm via IAK failed: ${e.message}`);
    }
  }

  /**
   * IAK master → TAAC activation organ.
   * Idempotent. Never enables file mutators.
   */
  ensureSafeAutonomyActivation(opts = {}) {
    if (autonomyKillSwitch()) return { ok: false, skipped: true, reason: 'kill_switch' };
    const mode = this.mode || 'monitor';
    if (mode === 'monitor' && process.env.IAK_FORCE_TAAC !== '1') {
      return { ok: false, skipped: true, reason: 'iak_monitor_no_taac' };
    }
    try {
      const taac = require('./total-autonomy-activation-continuum');
      if (!taac) return { ok: false, reason: 'taac_unavailable' };
      if (typeof taac.start === 'function' && process.env.TAAC_DISABLED !== '1') {
        try { taac.start({ bootDelayMs: 1000 }); } catch (_) { /* already running */ }
      }
      if (typeof taac.armAll !== 'function') return { ok: false, reason: 'taac_no_armAll' };
      const p = taac.armAll({ source: opts.source || 'iak', dryRun: !!opts.dryRun });
      this._discovery.lastSafeActivation = {
        at: new Date().toISOString(),
        source: opts.source || 'iak',
        pending: !!(p && typeof p.then === 'function'),
      };
      if (p && typeof p.then === 'function') {
        p.then((r) => {
          this._discovery.lastSafeActivation = {
            at: new Date().toISOString(),
            source: opts.source || 'iak',
            armedOk: r && r.armedOk,
            ok: !!(r && r.ok),
          };
        }).catch((e) => {
          this._discovery.lastSafeActivation = {
            at: new Date().toISOString(),
            ok: false,
            error: String(e && e.message || e).slice(0, 120),
          };
        });
        return { ok: true, queued: true };
      }
      this._discovery.lastSafeActivation = {
        at: new Date().toISOString(),
        source: opts.source || 'iak',
        armedOk: p && p.armedOk,
        ok: !!(p && p.ok),
      };
      return Object.assign({ ok: !!(p && p.ok) }, p || {});
    } catch (e) {
      return { ok: false, error: String(e && e.message || e).slice(0, 120) };
    }
  }

  /** Public alias used by /api/mesh/sync and legacy callers */
  syncNow() {
    this._phaseSync();
    return { ok: true, ts: new Date().toISOString() };
  }

  /** Legacy UnicornMeshOrchestrator API */
  _syncCycle() {
    return this.syncNow();
  }

  _healthCycle() {
    return this._phaseHealth();
  }

  _reportCycle() {
    return this._phaseReport();
  }

  // ------------------------------------------------------------------ helpers


  _isHealthy(status) {
    if (!status || typeof status.then === 'function') return false;
    // NDK observe-plane: event_loop_lag / healerFail paint health=critical but
    // neverKill modules must NOT turn the whole IAK mesh red (522/523 false).
    const reasons = Array.isArray(status.reasons) ? status.reasons : [];
    const lagSignal = reasons.includes('event_loop_lag') || status.healerFail === true;
    if (
      status.neverKill === true
      && typeof status.health === 'string'
      && status.health.toLowerCase() === 'critical'
      && lagSignal
    ) {
      return true;
    }
    if (
      status.protocol === 'NDK/1.0'
      && typeof status.health === 'string'
      && status.health.toLowerCase() === 'critical'
      && lagSignal
    ) {
      return true;
    }
    // 'unknown' / 'observe' are NOT faults — only explicit negative health.
    const BAD_HEALTH = new Set(['error', 'failed', 'down', 'critical', 'compromised', 'crashed']);
    const BAD_STATUS = new Set(['error', 'failed', 'down', 'compromised', 'crashed']);
    if (status.healthy === false || status.ok === false) return false;
    if (status.health && typeof status.health === 'string' && BAD_HEALTH.has(status.health.toLowerCase())) return false;
    if (status.status && typeof status.status === 'string' && BAD_STATUS.has(status.status.toLowerCase())) return false;
    return true;
  }

  _collectAggregate() {
    const aggregate = {
      modules: {},
      quarantined: {},
      ts: new Date().toISOString(),
      meshHealthy: true,
      kernel: KERNEL_ID,
    };
    for (const [name, entry] of this.registry) {
      aggregate.modules[name] = {
        healthy: entry.healthy,
        errors: entry.errors,
        lastSeen: entry.lastSeen,
        status: entry.lastStatus,
        depsReady: entry.depsReady,
        live: entry.live,
      };
      if (!entry.healthy) aggregate.meshHealthy = false;
    }
    for (const [name, q] of this.quarantine) {
      aggregate.quarantined[name] = q;
      aggregate.meshHealthy = false;
    }
    return aggregate;
  }

  _log(message) {
    const ts = new Date().toISOString();
    const line = `[${ts}] ${message}`;
    console.log(`🧬 IAK: ${message}`);
    this.eventLog.push(line);
    if (this.eventLog.length > 200) this.eventLog.shift();
  }

  /**
   * One request, six beats, one published offer. Does not start the mesh.
   */
  solveRequest(text) {
    const clock = require('./iak/request-clock');
    const out = clock.solve(text);
    this._discovery.lastSolution = {
      at: out.at,
      fit: out.fit,
      action: out.action,
      offerId: out.client && out.client.offerId || null,
    };
    return out;
  }

  // ------------------------------------------------------------------ public API

  getStatus() {
    let healthyModules = 0;
    const moduleList = [];
    for (const [name, entry] of this.registry) {
      if (entry.healthy) healthyModules++;
      const recovery = this._recovery.records.get(entry.instance);
      moduleList.push({
        name,
        healthy: entry.healthy,
        errors: entry.errors,
        depsReady: !!entry.depsReady,
        live: !!entry.live,
        capabilities: entry.capabilities || [],
        dependsOn: entry.dependsOn || [],
        tier: entry.tier || 'observe',
        honestyClass: entry.honestyClass || 'observe',
        startedByIak: !!entry.startedByIak,
        ...(entry.starting ? { starting: true } : {}),
        ...(entry.startError ? { startError: true } : {}),
        ...(entry.checking ? { checking: true } : {}),
        ...(recovery ? { recovery: { ...recovery } } : {}),
        lastSeen: entry.lastSeen ? new Date(entry.lastSeen).toISOString() : null,
      });
    }
    const quarantinedList = [...this.quarantine.entries()].map(([name, q]) => ({ name, ...q }));

    let externalStatus = null;
    let tenantStatus = null;
    let guardianStatus = null;
    try { externalStatus = this.external && this.external.getStatus ? this.external.getStatus() : null; } catch (_) {}
    try { tenantStatus = this.tenants && this.tenants.getStatus ? this.tenants.getStatus() : null; } catch (_) {}
    try { guardianStatus = this.guardian && this.guardian.getStatus ? this.guardian.getStatus() : null; } catch (_) {}

    // Collapse peer autonomy organs into one report (no parallel meta-orchestrator).
    const organs = {};
    const soft = (key, rel) => {
      try {
        const m = require(rel);
        if (m && typeof m.getStatus === 'function') organs[key] = m.getStatus();
        else if (m) organs[key] = { present: true };
      } catch (e) {
        organs[key] = { available: false, error: e && e.message };
      }
    };
    soft('spine', './autonomy-spine');
    soft('pcl', './profit-control-loop');
    soft('cpa', './control-plane-agent');
    soft('aacos', './autonomy-action-continuum-os');
    soft('taos', './totalAutonomyOs');
    soft('taac', './total-autonomy-activation-continuum');
    soft('rocs', './reality-ops-continuum');
    soft('clos', './closed-loop-commerce-os');
    soft('preKeys', './pre-keys-activation');
    soft('workflowEngine', './workflowEngine');
    soft('agde', './autonomousGlobalDominanceEngine');
    soft('tcc', './telegram-credential-continuum');
    soft('traffic', './traffic-engine');
    soft('growthBrain', './growth-brain');
    soft('secos', './safe-evolution-os');
    soft('saos', './safe-apply-os');
    soft('shipGate', './innovation-ship-gate');
    soft('innovator', './unicornInnovator');
    soft('lhos', './live-honesty-os');
    try {
      const rivos = require('../../src/commerce/revenue-invention-continuum-os');
      if (rivos && typeof rivos.status === 'function') organs.rivos = rivos.status();
      else if (rivos && typeof rivos.discovery === 'function') organs.rivos = rivos.discovery();
      else organs.rivos = { present: !!rivos };
    } catch (e) {
      organs.rivos = { available: false, error: e && e.message };
    }
    try {
      const balos = require('../../src/commerce/billion-autonomy-loop-os');
      if (balos && typeof balos.status === 'function') organs.balos = balos.status();
      else organs.balos = { present: !!balos };
    } catch (e) {
      organs.balos = { available: false, error: e && e.message };
    }

    const lastCausal = this._discovery.lastCausalStart;
    let coverage = this._discovery.coverage || null;
    try {
      coverage = moduleCoverage.summarize([...this.registry.keys()], moduleDiscovery.loadErrors());
    } catch (e) {
      coverage = coverage || {
        id: 'MCOV/1.0',
        ok: false,
        error: String(e && e.message || e).slice(0, 180),
      };
    }

    const unhealthy = moduleList
      .filter((m) => m && !m.healthy)
      .map((m) => ({
        name: m.name,
        errors: m.errors,
        depsReady: m.depsReady,
        tier: m.tier,
        lastSeen: m.lastSeen,
      }));

    return {
      ok: true,
      id: KERNEL_ID,
      master: true,
      role: 'Integrated Autonomy Kernel — single master orchestrator',
      running: this.running,
      mode: this.mode || 'full',
      safeAutonomy: this.mode === 'safe-autonomy' || this.mode === 'full',
      uptimeMs: Date.now() - this.startedAt,
      cycleCount: this.cycleCount,
      phase: PHASES[(this.phaseIndex + PHASES.length - 1) % PHASES.length],
      harmonicMs: HARMONIC_MS,
      totalModules: this.registry.size,
      healthyModules,
      unhealthyCount: unhealthy.length,
      unhealthy,
      recovery: this._recovery.status(this.registry),
      meshHealthy: healthyModules === this.registry.size && this.quarantine.size === 0,
      quarantined: this.quarantine.size,
      quarantine: quarantinedList,
      bootOrder: this.bootOrder.slice(),
      modules: moduleList,
      facets: {
        external: !!externalStatus,
        tenants: !!tenantStatus,
        guardian: !!guardianStatus,
        boot: { ...this._facetBoot },
      },
      external: externalStatus,
      tenants: tenantStatus,
      guardian: guardianStatus,
      recentLog: this.eventLog.slice(-20),
      discovery: { ...this._discovery, startedByIak: this._startedByIak.size },
      lastCausalStart: lastCausal,
      lastSafeActivation: this._discovery.lastSafeActivation || null,
      continuum: {
        skipReasons: (lastCausal && lastCausal.skipReasons) || {},
        started: lastCausal && lastCausal.started,
        skipped: lastCausal && lastCausal.skipped,
        stable: lastCausal && lastCausal.stable,
        at: lastCausal && lastCausal.at,
      },
      organs,
      coverage,
      policy: {
        inventGmv: 'never',
        fileMutators: 'never_under_safe_autonomy',
        ueeEternal: 'never_under_safe_autonomy',
        outbound: 'credential_gated',
      },
      innovations: [
        'harmonic_phased_tick',
        'causal_boot_graph',
        'conflict_quarantine',
        'total_module_continuum',
        'honesty_fence',
        'organ_status_collapse',
        'safe_autonomy_plane',
        'taac_master_activation',
        'module_coverage_ledger',
        'request_solution_clock',
      ],
    };
  }

  getHealthHistory(limit = 20) {
    return this.healthLog.slice(-Math.min(limit, 100));
  }

  getEventLog(limit = 50) {
    return this.eventLog.slice(-Math.min(limit, 200));
  }

  getQuarantine() {
    return [...this.quarantine.entries()].map(([name, q]) => ({ name, ...q }));
  }
}

const kernel = new IntegratedAutonomyKernel();

module.exports = kernel;
module.exports.IntegratedAutonomyKernel = IntegratedAutonomyKernel;
module.exports.KERNEL_ID = KERNEL_ID;
module.exports.external = externalSense;
module.exports.tenants = tenantQueue;
module.exports.guardian = guardianEngines;

// Research → router → schema → SQLite. Registered on the singleton so
// discover/causalStart can see it. start() does not fetch; the daily run is
// gated by RESEARCH_PIPELINE_SCHEDULE=1 (see research-pipeline.noteTick).
try {
  const researchPipeline = require('./research-pipeline');
  kernel.register('research-pipeline', researchPipeline, {
    capability: 'research-to-memory',
    statusFn: 'getStatus',
    tier: 'infra',
    honestyClass: 'infra',
    bootPriority: 40,
  });
} catch (err) {
  console.error(`[IAK] research-pipeline register failed: ${err.message}`);
}
