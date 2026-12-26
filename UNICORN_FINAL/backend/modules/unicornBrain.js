// =====================================================================
// OWNERSHIP: Acest fișier este proprietatea exclusivă a lui Vladoi Ionut
// Email: vladoi_ionut@yahoo.com
// BTC Address: bc1q4f7e66z87mdfj56kz0dj5hvcnpmh0qh4wuv22e
// Data: 2026-05-13T14:40:03.779Z
// Orice copiere, modificare sau distribuție neautorizată este interzisă.
// =====================================================================

// =====================================================================
// unicornBrain.js — Modul suprem de orchestrare adaptivă
// SURSE: Consolidare AdaptiveModule01-20 (Grup B)
// Comentarii bilingve pentru trasabilitate
// =====================================================================

'use strict';

const EventEmitter = require('events');
const fs = require('fs');
const path = require('path');

// MeshBus central pentru evenimente interne
class MeshBus extends EventEmitter {}
const meshBus = new MeshBus();

// Factory pentru straturi adaptive (fostele AdaptiveModule01-20)
function createAdaptiveLayer(id) {
  const state = {
    id,
    active: true,
    cycles: 0,
    lastRun: null,
    data: {}
  };
  return {
    process(input = {}) {
      state.cycles++;
      state.lastRun = new Date().toISOString();
      state.data = { ...state.data, ...input };
      meshBus.emit('layer:process', { id, input, cycles: state.cycles });
      return { success: true, module: id, cycles: state.cycles, processed: input };
    },
    getStatus() {
      return { module: id, active: state.active, cycles: state.cycles, lastRun: state.lastRun };
    },
    init() { state.active = true; return true; },
    start() { state.active = true; return true; },
    state
  };
}

// Loader cu whitelist pentru straturi adaptive (AdaptiveModule01..82)
const ADAPTIVE_COUNT = 82;
const ADAPTIVE_IDS = Array.from({length: ADAPTIVE_COUNT}, (_, i) => `AdaptiveModule${(i+1).toString().padStart(2,'0')}`);
const adaptiveLayers = {};
ADAPTIVE_IDS.forEach(id => { adaptiveLayers[id] = createAdaptiveLayer(id); });

// Coordonator de conflicte — detectează și rezolvă conflicte între straturile
// adaptive (ex: un strat care raportează erori repetate). Rezolvarea pune în
// carantină temporară stratul în „error-storm” (>5 erori); va fi reactivat de
// ciclul de auto-recuperare. Conflict coordinator (real, non-destructive).
function conflictCoordinator() {
  const conflicts = [];
  for (const [id, layer] of Object.entries(adaptiveLayers)) {
    const st = (layer && layer.state) || {};
    if (st.errorCount && st.errorCount > 5) conflicts.push({ id, type: 'error-storm', errorCount: st.errorCount });
  }
  let resolved = 0;
  for (const c of conflicts) {
    const layer = adaptiveLayers[c.id];
    if (layer && layer.state && layer.state.active) {
      layer.state.active = false;
      layer.state.quarantinedAt = new Date().toISOString();
      resolved++;
    }
  }
  return conflicts.length ? { ok: true, conflicts: conflicts.length, resolved, details: conflicts } : { ok: true, conflicts: 0 };
}

// Ciclu principal unic
let mainCycleCount = 0;
// IMPORTANT: keep only a SLIM tick snapshot here — never the full getStatus()
// object. getStatus() embeds lastStatus, so storing getStatus() into lastStatus
// creates unbounded self-nesting that makes JSON.stringify (and therefore
// /api/brain/status & /api/supreme/status) hang.
let lastStatus = null;
// Stable/safe / no-mutation profiles: slow the brain tick so it cannot starve
// /api/health under probe bursts (1s → 30s). Keep 1s under NODE_ENV=test so
// tick-dependent unit tests (unicorn-engines-complete) still see a tick in ~1s
// even when the suite forces UNICORN_RUNTIME_PROFILE=stable.
const _brainStable = process.env.NODE_ENV !== 'test'
  && (/^(stable|safe)$/i.test(String(process.env.UNICORN_RUNTIME_PROFILE || ''))
    || process.env.DISABLE_SELF_MUTATION === '1');
const MAIN_INTERVAL = _brainStable ? 30000 : 1000;
/** One brain cycle — used by the timer and by tests (no wall-clock wait). */
function forceTick() {
  mainCycleCount++;
  let activeLayers = 0;
  Object.values(adaptiveLayers).forEach(layer => {
    if (layer.state.active) {
      activeLayers++;
      layer.process({ tick: mainCycleCount });
    }
  });
  // Under stable/safe, conflictCoordinator already runs far less often because
  // the tick itself is 30× slower; keep the every-30-ticks cadence.
  if (mainCycleCount % 30 === 0) {
    try { conflictCoordinator(); } catch (_) { /* never break the brain cycle */ }
  }
  lastStatus = { mainCycleCount, activeLayers, timestamp: new Date().toISOString() };
  meshBus.emit('brain:tick', { mainCycleCount, status: lastStatus });
  return lastStatus;
}
let _brainTimer = null;
function start() {
  if (_brainTimer) return _brainTimer;
  try { genomeManager(); } catch (e) { /* fallback silent */ }
  _brainTimer = setInterval(forceTick, MAIN_INTERVAL);
  if (_brainTimer && typeof _brainTimer.unref === 'function') _brainTimer.unref();
  return _brainTimer;
}
function stop() {
  if (_brainTimer) {
    clearInterval(_brainTimer);
    _brainTimer = null;
  }
}

// API-uri expuse
function getStatus() {
  return {
    mainCycleCount,
    layers: Object.fromEntries(
      Object.entries(adaptiveLayers).map(([id, layer]) => [id, layer.getStatus()])
    ),
    // Slim, non-recursive snapshot of the most recent tick (see setInterval above).
    lastStatus,
    timestamp: new Date().toISOString()
  };
}

function getLayer(id) {
  return adaptiveLayers[id] || null;
}

function getMeshBus() {
  return meshBus;
}

// =====================================================================
// GENOME MANAGER — ADN auto-evolutiv al Unicornului
// EN: Loads, validates, and backs up unicorn-genome.json
// RO: Citește, validează și face backup la genome la pornire
// =====================================================================
const GENOME_PATH = path.resolve(__dirname, '..', '..', 'unicorn-genome.json');
const GENOME_BACKUP_DIR = path.resolve(__dirname, '..', '..', 'data', 'backups', 'genome');
let cachedGenome = null;
let genomeLoadError = null;

function loadGenome() {
  try {
    if (!fs.existsSync(GENOME_PATH)) {
      genomeLoadError = 'genome file missing';
      cachedGenome = null;
      return null;
    }
    const raw = fs.readFileSync(GENOME_PATH, 'utf8');
    cachedGenome = JSON.parse(raw);
    genomeLoadError = null;
    return cachedGenome;
  } catch (err) {
    genomeLoadError = err.message;
    cachedGenome = null;
    return null;
  }
}

function validateGenome(g = cachedGenome) {
  if (!g || typeof g !== 'object') return { valid: false, reason: 'not-an-object' };
  const required = ['version', 'identity', 'modules'];
  for (const k of required) {
    if (!(k in g)) return { valid: false, reason: `missing-${k}` };
  }
  return { valid: true };
}

function backupGenome() {
  try {
    if (!cachedGenome) return false;
    if (!fs.existsSync(GENOME_BACKUP_DIR)) {
      fs.mkdirSync(GENOME_BACKUP_DIR, { recursive: true });
    }
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    const dest = path.join(GENOME_BACKUP_DIR, `genome-${stamp}.json`);
    fs.writeFileSync(dest, JSON.stringify(cachedGenome, null, 2));
    return dest;
  } catch (err) {
    return false;
  }
}

function getGenome() {
  if (!cachedGenome) loadGenome();
  return cachedGenome;
}

function genomeManager() {
  loadGenome();
  const validation = validateGenome();
  if (validation.valid) backupGenome();
  return { loaded: !!cachedGenome, validation, error: genomeLoadError };
}

module.exports = {
  start,
  stop,
  getStatus,
  getLayer,
  getMeshBus,
  conflictCoordinator,
  forceTick,
  getGenome,
  validateGenome,
  genomeManager,
  // Pentru compatibilitate: expunem și primul strat ca default
  ...adaptiveLayers
};

// EN: Supreme orchestrator module, consolidates all AdaptiveModules (B group)
// RO: Modul suprem de orchestrare, consolidează toate AdaptiveModule (grupa B)
