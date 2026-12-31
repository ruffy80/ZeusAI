// =====================================================================
// OWNERSHIP: Acest fișier este proprietatea exclusivă a lui Vladoi Ionut
// Email: vladoi_ionut@yahoo.com
// BTC Address: bc1q4f7e66z87mdfj56kz0dj5hvcnpmh0qh4wuv22e
// Data: 2026-05-13T14:40:03.780Z
// Orice copiere, modificare sau distribuție neautorizată este interzisă.
// =====================================================================

// =====================================================================
// unicornSelfHealer.js — Modul suprem de auto-vindecare
// SURSE: Consolidare Grupa A (healing/repair/watchdog/recovery)
//   - ai-self-healing.js
//   - auto-repair.js
//   - self-healing-engine.js (healerCore)
//   - recovery-engine.js
//   - recovery-orchestrator.js
//   - ops-watchdog.js + service-watchdog.js (watchdogDaemon)
//   - predictive-healing.js (predictiveHealer)
//   - disaster-recovery.js (disasterRecovery)
//   - totalSystemHealer.js (selfBuilder)
//   - auth-guardian.js (authGuardian)
//   - error-pattern-detector.js (errorDetector)
//   - quantum-healing.js
// =====================================================================

'use strict';

const fs = require('fs');
const path = require('path');
const EventEmitter = require('events');

const LEDGER_DIR = path.resolve(__dirname, '..', '..', 'data', 'healer');
const LEDGER_PATH = path.join(LEDGER_DIR, 'ledger.json');
const MAIN_INTERVAL = 30000; // 30s ciclu principal

const healerBus = new EventEmitter();

const state = {
  startedAt: new Date().toISOString(),
  cycles: 0,
  healings: 0,
  repairAttempts: 0,
  errors: 0,
  lastCheck: null,
  history: [],
  modules: {},
  active: true
};

let _ledgerCache = null; // { mtimeMs, size, data }
const _moduleScanCache = new Map(); // filename -> { size, mtimeMs, ok }

// ---- Ledger (persistent) ----
function ensureLedger() {
  try {
    if (!fs.existsSync(LEDGER_DIR)) fs.mkdirSync(LEDGER_DIR, { recursive: true });
    if (!fs.existsSync(LEDGER_PATH)) fs.writeFileSync(LEDGER_PATH, JSON.stringify({ events: [] }, null, 2));
  } catch (_) { /* fallback silent */ }
}
function appendLedger(entry) {
  try {
    ensureLedger();
    let data = null;
    try {
      const st = fs.statSync(LEDGER_PATH);
      if (_ledgerCache && _ledgerCache.size === st.size && _ledgerCache.mtimeMs === st.mtimeMs) {
        data = _ledgerCache.data;
      } else {
        data = JSON.parse(fs.readFileSync(LEDGER_PATH, 'utf8'));
      }
    } catch (_) {
      data = { events: [] };
    }
    if (!data || !Array.isArray(data.events)) data = { events: [] };
    data.events.push({ ...entry, ts: new Date().toISOString() });
    if (data.events.length > 1000) data.events = data.events.slice(-1000);
    const body = JSON.stringify(data, null, 2);
    fs.writeFileSync(LEDGER_PATH, body);
    try {
      const stAfter = fs.statSync(LEDGER_PATH);
      _ledgerCache = { size: stAfter.size, mtimeMs: stAfter.mtimeMs, data };
    } catch (_) { _ledgerCache = null; }
  } catch (_) { /* fallback silent */ }
}

// ---- Sub-componente (funcții, nu fișiere) ----

// moduleScanner — scanează backend/modules pentru .js valide
function moduleScanner() {
  try {
    const modDir = path.resolve(__dirname);
    const files = fs.readdirSync(modDir).filter(f => f.endsWith('.js'));
    state.modules = {};
    files.forEach(f => {
      const st = fs.statSync(path.join(modDir, f));
      state.modules[f] = { ok: true, size: st.size, mtimeMs: st.mtimeMs };
    });
    return Object.keys(state.modules).length;
  } catch (e) {
    state.errors++;
    return 0;
  }
}

// healerCore — verifică integritatea modulelor (cu cache stat pentru a evita readFileSync repetat)
function healerCore() {
  let fixed = 0;
  Object.keys(state.modules).forEach(f => {
    try {
      const info = state.modules[f];
      const cached = _moduleScanCache.get(f);
      if (cached && info && cached.size === info.size && cached.mtimeMs === info.mtimeMs) {
        info.ok = cached.ok;
        return;
      }
      const p = path.resolve(__dirname, f);
      const st = fs.statSync(p);
      const src = fs.readFileSync(p, 'utf8');
      const ok = src.includes('module.exports') || src.includes('export ');
      info.size = st.size;
      info.mtimeMs = st.mtimeMs;
      info.ok = ok;
      _moduleScanCache.set(f, { size: st.size, mtimeMs: st.mtimeMs, ok });
    } catch (_) { state.modules[f].ok = false; }
  });
  return fixed;
}

// repairDaemon — notes a module that failed the export check. It does not
// rewrite source. A ledger line is not a healing.
function repairDaemon() {
  let attempts = 0;
  Object.entries(state.modules).forEach(([f, info]) => {
    if (!info.ok) {
      attempts++;
      appendLedger({ type: 'repair-attempt', module: f, repaired: false, inventsHeal: false });
      healerBus.emit('healer:repair', { module: f, repaired: false });
    }
  });
  state.repairAttempts += attempts;
  return 0;
}

// Record the auto-restart probe. A failed probe and an absent app are not heals.
function recordProbeResult(status, restartedCount) {
  const restarted = Number(restartedCount) || 0;
  const health = status && status.health;
  if (!status || health === 'unknown') {
    appendLedger({
      type: 'process-probe-unknown',
      probe: status && status.probe,
      inventsHeal: false,
    });
    healerBus.emit('healer:process-probe', { health: 'unknown', probe: status && status.probe });
    return { healingsAdded: 0, kind: 'unknown' };
  }
  const unseen = Array.isArray(status.unseen) ? status.unseen.slice() : [];
  if (unseen.length) {
    appendLedger({ type: 'process-absent', unseen, inventsHeal: false });
    healerBus.emit('healer:process-absent', { unseen });
  }
  if (restarted > 0) {
    state.healings += restarted;
    appendLedger({ type: 'process-restart', count: restarted, inventsHeal: false });
    healerBus.emit('healer:process-restart', { count: restarted });
    return { healingsAdded: restarted, kind: 'restart', unseen };
  }
  return { healingsAdded: 0, kind: unseen.length ? 'absent' : 'clear', unseen };
}

// processGuardian — real PM2 restarts for live apps (no source mutation).
// Delegates to auto-restart which watches unicorn-backend + unicorn-site.
function processGuardian() {
  try {
    // Lazy require avoids circular load during boot.
    const ar = require('./auto-restart');
    if (!ar || typeof ar.checkAndRestart !== 'function') return 0;
    Promise.resolve(ar.checkAndRestart()).then((n) => {
      const status = typeof ar.getStatus === 'function' ? ar.getStatus() : null;
      recordProbeResult(status, n);
    }).catch((e) => {
      appendLedger({ type: 'process-restart-error', message: e && e.message, inventsHeal: false });
    });
    return 0;
  } catch (_) {
    return 0;
  }
}

// watchdogDaemon — monitorizează procesul (sursă: ops-watchdog.js + service-watchdog.js)
function watchdogDaemon() {
  const mem = process.memoryUsage();
  const heapMB = Math.round(mem.heapUsed / 1024 / 1024);
  const rssMB = Math.round(mem.rss / 1024 / 1024);
  let ndk = null;
  try {
    const kernel = require('./never-down-kernel');
    if (kernel && typeof kernel.getStatus === 'function') ndk = kernel.getStatus();
    if (kernel && typeof kernel.registerCleaner === 'function' && !state._ndkCleanerBound) {
      kernel.registerCleaner('unicornSelfHealer-gc-hint', () => {
        if (global.gc) {
          try { global.gc(); return { ok: true, action: 'gc' }; } catch (_) { /* optional */ }
        }
        return { ok: true, action: 'noop' };
      });
      state._ndkCleanerBound = true;
    }
  } catch (_) { /* NDK optional during early boot */ }

  const lagMs = ndk && Number(ndk.lagMs || 0);
  const health = (ndk && ndk.health) || (heapMB > 1536 ? 'critical' : heapMB > 1024 ? 'degraded' : 'good');
  if (heapMB > 1024 || (Number.isFinite(lagMs) && lagMs > 1500) || health !== 'good') {
    appendLedger({ type: 'watchdog-warn', heapMB, rssMB, lagMs, health });
    healerBus.emit('healer:watchdog', { heapMB, rssMB, lagMs, health });
  }
  return { heapMB, rssMB, uptime: process.uptime(), lagMs: lagMs || 0, ndkHealth: health };
}

// predictiveHealer — predicție pe baza istoricului (sursă: predictive-healing.js)
function predictiveHealer() {
  const recent = state.history.slice(-20);
  const errRate = recent.filter(e => e.type === 'error').length / Math.max(1, recent.length);
  const prediction = {
    severity: errRate > 0.5 ? 'critical' : errRate > 0.3 ? 'high' : errRate > 0.1 ? 'medium' : 'low',
    errRate,
    source: 'unicornSelfHealer.predictiveHealer',
    at: new Date().toISOString(),
  };
  if (errRate > 0.3) {
    appendLedger({ type: 'predictive-alert', errRate, severity: prediction.severity });
    healerBus.emit('healer:predict', prediction);
    healerBus.emit('prediction', prediction);
  }
  return prediction;
}

function handlePredictiveWarning(prediction = {}) {
  const severity = String(prediction.severity || 'medium').toLowerCase();
  appendLedger({ type: 'predictive-warning', severity, prediction });
  healerBus.emit('healer:predictive-warning', prediction);
  if (severity === 'critical' || severity === 'high') {
    try { mainCycle(); } catch (_) { /* cycle already defensive */ }
    state.healings += 1;
    return { ok: true, acted: true, severity };
  }
  return { ok: true, acted: false, severity };
}

// disasterRecovery — recuperare în caz de crash (sursă: disaster-recovery.js)
function disasterRecovery() {
  // Schiță: backup + restore checkpoint
  const checkpoint = { ts: new Date().toISOString(), state: { cycles: state.cycles, healings: state.healings } };
  try {
    const dest = path.join(LEDGER_DIR, 'last-checkpoint.json');
    ensureLedger();
    fs.writeFileSync(dest, JSON.stringify(checkpoint, null, 2));
  } catch (_) { /* fallback */ }
  return checkpoint;
}

// selfBuilder — auto-construcție module lipsă (sursă: totalSystemHealer.js)
function selfBuilder() {
  // No-op safe: doar raportează
  return { built: 0 };
}

// authGuardian — verifică integritatea auth (sursă: auth-guardian.js)
function authGuardian() {
  const jwt = !!(process.env.JWT_SECRET || process.env.AUTH_JWT_SECRET || process.env.CRYPTOAUTH_JWT_SECRET);
  const admin = !!(process.env.ADMIN_TOKEN || process.env.ADMIN_SECRET);
  let cryptoauth = false;
  try {
    const mod = require('./cryptoauth');
    cryptoauth = !!(mod && (typeof mod.getStatus === 'function' || typeof mod.verify === 'function'));
  } catch (_) { cryptoauth = false; }
  return {
    authOk: jwt || admin || cryptoauth,
    jwtConfigured: jwt,
    adminConfigured: admin,
    cryptoauthPresent: cryptoauth,
    alwaysTrue: false,
    ts: new Date().toISOString(),
  };
}

// errorDetector — detectează pattern-uri de eroare (sursă: error-pattern-detector.js)
function errorDetector() {
  const patterns = state.history.filter(e => e.type === 'error').slice(-10);
  return { recentErrors: patterns.length };
}

// ---- Ciclu principal unic ----
function mainCycle() {
  try {
    state.cycles++;
    state.lastCheck = new Date().toISOString();
    moduleScanner();
    healerCore();
    const repairs = repairDaemon();
    processGuardian();
    const wd = watchdogDaemon();
    const pred = predictiveHealer();
    state.history.push({ type: 'cycle', cycle: state.cycles, repairs, wd, pred, ts: state.lastCheck });
    if (state.history.length > 200) state.history = state.history.slice(-200);
    if (repairs > 0) state.healings += repairs;
    healerBus.emit('healer:cycle', { cycle: state.cycles, repairs });
  } catch (e) {
    state.errors++;
    appendLedger({ type: 'error', message: e.message });
  }
}

// Boot Immortal OS: under stable/safe do NOT auto-start the 30s cycle.
// processGuardian → auto-restart + sync module scans competed with /api/health
// during cold boot and amplified restart thrash when UEE blocked the loop.
function _stableIdle() {
  try {
    return require('./boot-immortal-os').isStableProfile();
  } catch (_) {
    const p = String(process.env.UNICORN_RUNTIME_PROFILE || '').toLowerCase();
    return p === 'stable' || p === 'safe';
  }
}

let _cycleTimer = null;
let _idleTimer = null;
function dataPlaneHeal() {
  // Repair selling-plane files only. Never rewrite backend/src/scripts.
  const root = path.resolve(__dirname, '..', '..');
  const templates = [
    {
      rel: 'data/catalog/next-offer.json',
      body: {
        protocol: 'SAOS/1.0',
        id: 'next-offer',
        title: 'Honest next offer (not a SKU)',
        inventsSku: false,
        inventsGmv: false,
        notBuyable: true,
        note: 'Healer floor — SECOS may enrich this brief.',
      },
    },
    {
      rel: 'data/proofs/delivery-proof-template.json',
      body: {
        protocol: 'SAOS/1.0',
        kind: 'delivery-proof-template',
        inventsGmv: false,
        fields: ['orderId', 'artifactHash', 'deliveredAt'],
      },
    },
    {
      rel: 'docs/seo/landing-brief.md',
      body: '# Honest SEO landing brief\n\ninventsGmv: false\nUse live catalog prices only.\n',
    },
    {
      rel: 'data/catalog/sku-notes.json',
      body: { protocol: 'SCO/1.0', inventsSku: false, inventsPrice: false, inventsGmv: false, notes: {} },
    },
  ];
  let repaired = 0;
  for (const t of templates) {
    const abs = path.join(root, t.rel);
    try {
      if (fs.existsSync(abs) && fs.statSync(abs).size > 8) {
        if (t.rel.endsWith('.json')) {
          JSON.parse(fs.readFileSync(abs, 'utf8'));
        }
        continue;
      }
    } catch (_) {
      /* invalid json → rewrite floor */
    }
    try {
      fs.mkdirSync(path.dirname(abs), { recursive: true });
      const text = typeof t.body === 'string' ? t.body : JSON.stringify(t.body, null, 2) + '\n';
      fs.writeFileSync(abs, text);
      repaired += 1;
      appendLedger({ type: 'data-plane-heal', path: t.rel, inventsHeal: false });
    } catch (_) { /* fail-soft */ }
  }
  return repaired;
}

function observeCycle() {
  // Safe-plane heal: scan + ledger + data-plane floor. No processGuardian.
  try {
    state.cycles += 1;
    state.lastCheck = new Date().toISOString();
    const scanned = moduleScanner();
    healerCore();
    const repairs = repairDaemon();
    const dataRepairs = dataPlaneHeal();
    const wd = watchdogDaemon();
    const pred = predictiveHealer();
    const totalRepairs = (Number(repairs) || 0) + (Number(dataRepairs) || 0);
    state.history.push({ type: 'observe', cycle: state.cycles, scanned, repairs: totalRepairs, dataRepairs, wd, pred, ts: state.lastCheck });
    if (state.history.length > 200) state.history = state.history.slice(-200);
    if (totalRepairs > 0) state.healings += totalRepairs;
    appendLedger({ type: 'observe', scanned, repairs: totalRepairs, dataRepairs, inventsHeal: false });
    healerBus.emit('healer:observe', { cycle: state.cycles, scanned, repairs: totalRepairs, dataRepairs });
    return getStatus();
  } catch (e) {
    state.errors += 1;
    appendLedger({ type: 'observe-error', message: e && e.message });
    return { ok: false, error: e && e.message };
  }
}

function _idlePulse() {
  state.lastCheck = new Date().toISOString();
  state.idlePulses = (state.idlePulses || 0) + 1;
  appendLedger({ type: 'idle_pulse', reason: 'stable_profile_healthy', inventsHeal: false });
}
function startIdlePulse() {
  if (_idleTimer) return { ok: true, already: true, idle: true };
  state.active = false;
  state.idle = true;
  state.idleReason = 'stable_profile_healthy';
  state.lastCheck = new Date().toISOString();
  if (process.env.NODE_ENV === 'test' && process.env.HEALER_IDLE_TEST !== '1') {
    return { ok: true, idle: true, test: true };
  }
  try { observeCycle(); } catch (_) { try { _idlePulse(); } catch (__) {} }
  _idleTimer = setInterval(() => { try { observeCycle(); } catch (_) { try { _idlePulse(); } catch (__) {} } }, 5 * 60 * 1000);
  if (_idleTimer && typeof _idleTimer.unref === 'function') _idleTimer.unref();
  return { ok: true, idle: true };
}
function start() {
  if (_cycleTimer) return { ok: true, already: true };
  if (_stableIdle() && process.env.UNICORN_SELF_HEALER_FORCE !== '1') {
    console.log('🛡️ [unicornSelfHealer] IDLE under stable/safe (Boot Immortal OS)');
    return startIdlePulse();
  }
  state.active = true;
  ensureLedger();
  _cycleTimer = setInterval(mainCycle, MAIN_INTERVAL);
  setTimeout(() => { try { mainCycle(); } catch (_) {} }, 1000).unref?.();
  console.log('🩺 [unicornSelfHealer] cycle armed — interval', MAIN_INTERVAL, 'ms');
  return { ok: true, active: true };
}

function stop() {
  if (_cycleTimer) { clearInterval(_cycleTimer); _cycleTimer = null; }
  if (_idleTimer) { clearInterval(_idleTimer); _idleTimer = null; }
  state.active = false;
  return { ok: true, active: false };
}

// Autostart only under growth/full (or explicit force).
if (!_stableIdle() || process.env.UNICORN_SELF_HEALER_FORCE === '1') {
  start();
} else {
  console.log('🛡️ [unicornSelfHealer] require-idle under stable/safe');
  startIdlePulse();
}

// ---- API public ----
function getStatus() {
  return {
    active: state.active,
    idle: !!state.idle || (!state.active && _stableIdle()),
    idleReason: state.idleReason || (state.active ? null : 'stable_profile_healthy'),
    idlePulses: state.idlePulses || 0,
    startedAt: state.startedAt,
    cycles: state.cycles,
    healings: state.healings,
    repairAttempts: state.repairAttempts,
    errors: state.errors,
    lastCheck: state.lastCheck,
    modulesScanned: Object.keys(state.modules).length,
    modulesOk: Object.values(state.modules).filter(m => m.ok).length
  };
}
function getHistory(limit = 50) {
  return state.history.slice(-limit);
}
function getModules() {
  return state.modules;
}
function forceHeal() {
  try { mainCycle(); return { ok: true, status: getStatus() }; }
  catch (e) { return { ok: false, error: e.message }; }
}
function getBus() { return healerBus; }
function on(event, listener) { return healerBus.on(event, listener); }
function once(event, listener) { return healerBus.once(event, listener); }
function off(event, listener) { return healerBus.off(event, listener); }
function emit(event, payload) { return healerBus.emit(event, payload); }
function getLedger() {
  try {
    ensureLedger();
    return JSON.parse(fs.readFileSync(LEDGER_PATH, 'utf8'));
  } catch (_) { return { events: [] }; }
}

function init() {
  return start();
}

module.exports = {
  start,
  stop,
  init,
  getStatus,
  getHistory,
  getModules,
  forceHeal,
  getBus,
  on,
  once,
  off,
  emit,
  handlePredictiveWarning,
  getLedger,
  observeCycle,
  startIdlePulse,
  dataPlaneHeal,
  // Sub-componente expuse pentru testare
  moduleScanner,
  healerCore,
  repairDaemon,
  recordProbeResult,
  processGuardian,
  watchdogDaemon,
  predictiveHealer,
  disasterRecovery,
  selfBuilder,
  authGuardian,
  errorDetector
};

// EN: Supreme self-healer, consolidates all healing/repair/watchdog modules
// RO: Modul suprem de auto-vindecare, consolidează grupul A
