// =====================================================================
// OWNERSHIP: Acest fișier este proprietatea exclusivă a lui Vladoi Ionut
// BTC: bc1q4f7e66z87mdfj56kz0dj5hvcnpmh0qh4wuv22e
// =====================================================================
// unicornGuardian.js — Modul suprem de inteligență & securitate
// FAZA 2 / VAL 3 (consolidare supremă)
//
// SURSE absorbite:
//   Grupa F (intelligence):
//     ai-cfo-agent, ai-crisis-anticipator, ai-crisis-forecast,
//     ai-digital-ethics, ai-ethics, ai-product-generator,
//     ai-sales-closer-pro, ai-sales-closer, ai-sdr-agent,
//     competitor-spy-agent, customer-success-autopilot,
//     customerHealth, feedback-ai, predictive-market-intelligence,
//     swarm-intelligence, unicorn-super-intelligence
//   Grupa G (security/legal/quantum):
//     FeatureFlagManager, QuantumSecurityLayer, autonomousLegalEntity,
//     blockchain-audit, legalContract, legalFortress, quantumBlockchain,
//     quantumIntegrityShield, quantumPaymentNexus, quantumResilienceCore,
//     quantumResistantBaaS, quantumVault, security-scanner,
//     sovereignAccessGuardian, sovereignRevenueRouter
//
// NOTE: nu rupem pm2 — există deja un proces 'unicorn-guardian' (autoscaler);
// acest modul nu cere PM2-app suplimentar.
// =====================================================================

'use strict';

const fs = require('fs');
const path = require('path');
const EventEmitter = require('events');

const DEFAULT_DATA_DIR = path.resolve(__dirname, '..', '..', 'data', 'guardian');
const MAIN_INTERVAL = 30000; // 30s
const DEFAULT_BOOT_DELAY = 5000; // 5s

function getDataDir() {
  return process.env.UNICORN_GUARDIAN_DATA_DIR
    ? path.resolve(process.env.UNICORN_GUARDIAN_DATA_DIR)
    : DEFAULT_DATA_DIR;
}

function getLedgerPath() {
  return process.env.UNICORN_GUARDIAN_LEDGER_PATH
    ? path.resolve(process.env.UNICORN_GUARDIAN_LEDGER_PATH)
    : path.join(getDataDir(), 'guardian-ledger.json');
}

const guardianBus = new EventEmitter();

const SUBMODULES = {
  // Intelligence
  aiCfoAgent: 'ai-cfo-agent',
  aiCrisisAnticipator: 'ai-crisis-anticipator',
  aiCrisisForecast: 'ai-crisis-forecast',
  aiDigitalEthics: 'ai-digital-ethics',
  aiEthics: 'ai-ethics',
  aiProductGenerator: 'ai-product-generator',
  aiSalesCloserPro: 'ai-sales-closer-pro',
  aiSalesCloser: 'ai-sales-closer',
  aiSdrAgent: 'ai-sdr-agent',
  competitorSpy: 'competitor-spy-agent',
  customerSuccess: 'customer-success-autopilot',
  customerHealth: 'customerHealth',
  feedbackAi: 'feedback-ai',
  predictiveMarket: 'predictive-market-intelligence',
  swarmIntelligence: 'swarm-intelligence',
  unicornSuperIntel: 'unicorn-super-intelligence',
  // Security / Legal / Quantum
  featureFlagManager: 'FeatureFlagManager',
  quantumSecurityLayer: 'QuantumSecurityLayer',
  autonomousLegalEntity: 'autonomousLegalEntity',
  blockchainAudit: 'blockchain-audit',
  legalContract: 'legalContract',
  legalFortress: 'legalFortress',
  quantumBlockchain: 'quantumBlockchain',
  quantumIntegrityShield: 'quantumIntegrityShield',
  quantumResilienceCore: 'quantumResilienceCore',
  quantumResistantBaaS: 'quantumResistantBaaS',
  quantumVault: 'quantumVault',
  securityScanner: 'security-scanner',
  sovereignAccessGuardian: 'sovereignAccessGuardian',
};

const loadedSubmodules = Object.create(null);

function safeRequire(name) {
  try { return require('./' + name); } catch (_) { return null; }
}

function getSubmodule(key) {
  if (Object.prototype.hasOwnProperty.call(loadedSubmodules, key)) {
    return loadedSubmodules[key];
  }
  const name = SUBMODULES[key];
  if (!name) return null;
  loadedSubmodules[key] = safeRequire(name);
  return loadedSubmodules[key];
}

function peekSubmodule(key) {
  if (Object.prototype.hasOwnProperty.call(loadedSubmodules, key)) {
    return loadedSubmodules[key];
  }
  const name = SUBMODULES[key];
  if (!name) return null;
  try {
    const resolved = require.resolve('./' + name);
    if (require.cache[resolved]) {
      loadedSubmodules[key] = require.cache[resolved].exports;
      return loadedSubmodules[key];
    }
  } catch (_) { /* not resolvable */ }
  return null;
}

const state = {
  startedAt: null,
  cycles: 0,
  threats: 0,
  audits: 0,
  decisions: 0,
  active: false,
};

function ensureLedger() {
  try {
    const ledgerPath = getLedgerPath();
    const dir = path.dirname(ledgerPath);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    if (!fs.existsSync(ledgerPath)) fs.writeFileSync(ledgerPath, JSON.stringify({ events: [] }, null, 2));
  } catch (_) { /* silent */ }
}
let _ledgerCache = null; // { path, size, mtimeMs, data }

function appendLedger(entry) {
  try {
    ensureLedger();
    const ledgerPath = getLedgerPath();
    let data = null;
    try {
      const st = fs.statSync(ledgerPath);
      if (_ledgerCache && _ledgerCache.path === ledgerPath && _ledgerCache.size === st.size && _ledgerCache.mtimeMs === st.mtimeMs) {
        data = _ledgerCache.data;
      } else {
        data = JSON.parse(fs.readFileSync(ledgerPath, 'utf8') || '{"events":[]}');
      }
    } catch (_) {
      data = { events: [] };
    }
    if (!data || !Array.isArray(data.events)) data = { events: [] };
    data.events.push(Object.assign({ at: new Date().toISOString() }, entry));
    if (data.events.length > 3000) data.events = data.events.slice(-3000);
    fs.writeFileSync(ledgerPath, JSON.stringify(data, null, 2));
    try {
      const stAfter = fs.statSync(ledgerPath);
      _ledgerCache = { path: ledgerPath, size: stAfter.size, mtimeMs: stAfter.mtimeMs, data };
    } catch (_) { _ledgerCache = null; }
  } catch (_) { /* silent */ }
}

// ---- Sub-components ----
const intelligenceHub = {
  getStatus() {
    return {
      name: 'intelligenceHub',
      cfo: !!peekSubmodule('aiCfoAgent'),
      crisisAnticipator: !!peekSubmodule('aiCrisisAnticipator'),
      crisisForecast: !!peekSubmodule('aiCrisisForecast'),
      productGenerator: !!peekSubmodule('aiProductGenerator'),
      salesCloser: !!(peekSubmodule('aiSalesCloser') || peekSubmodule('aiSalesCloserPro')),
      sdr: !!peekSubmodule('aiSdrAgent'),
      competitorSpy: !!peekSubmodule('competitorSpy'),
      customerSuccess: !!peekSubmodule('customerSuccess'),
      customerHealth: !!peekSubmodule('customerHealth'),
      feedback: !!peekSubmodule('feedbackAi'),
      predictiveMarket: !!peekSubmodule('predictiveMarket'),
      swarm: !!peekSubmodule('swarmIntelligence'),
      superIntel: !!peekSubmodule('unicornSuperIntel'),
    };
  },
  decide(context = {}) {
    state.decisions += 1;
    const ev = { type: 'intelligence_decision', context };
    appendLedger(ev);
    guardianBus.emit('guardian:decision', ev);
    const superIntel = getSubmodule('unicornSuperIntel');
    return { ok: true, decision: 'observe', confidence: 0.5, source: superIntel ? 'super-intel' : 'fallback-policy', degraded: !superIntel };
  },
};

const ethicsGate = {
  getStatus() { return { name: 'ethicsGate', digital: !!peekSubmodule('aiDigitalEthics'), ai: !!peekSubmodule('aiEthics') }; },
  evaluate(action = {}) {
    try {
      const digital = getSubmodule('aiDigitalEthics');
      if (digital && typeof digital.evaluate === 'function') return digital.evaluate(action);
      const ai = getSubmodule('aiEthics');
      if (ai && typeof ai.evaluate === 'function') return ai.evaluate(action);
    } catch (_) { /* silent */ }
    return { ok: true, approved: true, source: 'fallback-policy', degraded: true };
  },
};

const crisisManager = {
  getStatus() { return { name: 'crisisManager', anticipator: !!peekSubmodule('aiCrisisAnticipator'), forecast: !!peekSubmodule('aiCrisisForecast') }; },
  scan() {
    state.threats += 1;
    try {
      const anticipator = getSubmodule('aiCrisisAnticipator');
      if (anticipator && typeof anticipator.scan === 'function') return anticipator.scan();
    } catch (_) { /* silent */ }
    return { ok: true, level: 'green', threats: [], source: 'fallback-local', degraded: true };
  },
};

const securityMesh = {
  getStatus() {
    return {
      name: 'securityMesh',
      quantumSecurityLayer: !!peekSubmodule('quantumSecurityLayer'),
      quantumIntegrityShield: !!peekSubmodule('quantumIntegrityShield'),
      quantumResilienceCore: !!peekSubmodule('quantumResilienceCore'),
      quantumResistantBaaS: !!peekSubmodule('quantumResistantBaaS'),
      quantumVault: !!peekSubmodule('quantumVault'),
      quantumBlockchain: !!peekSubmodule('quantumBlockchain'),
      securityScanner: !!peekSubmodule('securityScanner'),
      sovereignAccessGuardian: !!peekSubmodule('sovereignAccessGuardian'),
      featureFlagManager: !!peekSubmodule('featureFlagManager'),
    };
  },
  scan() {
    try {
      const scanner = getSubmodule('securityScanner');
      if (scanner && typeof scanner.scan === 'function') return scanner.scan();
    } catch (_) { /* silent */ }
    return { ok: true, vulnerabilities: [], source: 'fallback-local', degraded: true };
  },
};

const legalMesh = {
  getStatus() {
    return {
      name: 'legalMesh',
      autonomousLegalEntity: !!peekSubmodule('autonomousLegalEntity'),
      legalContract: !!peekSubmodule('legalContract'),
      legalFortress: !!peekSubmodule('legalFortress'),
      blockchainAudit: !!peekSubmodule('blockchainAudit'),
    };
  },
  audit(entity = {}) {
    state.audits += 1;
    try {
      const auditMod = getSubmodule('blockchainAudit');
      if (auditMod && typeof auditMod.audit === 'function') return auditMod.audit(entity);
    } catch (_) { /* silent */ }
    return { ok: true, audit: 'pass', source: 'fallback-policy', degraded: true };
  },
};

const flagManager = {
  getStatus() { return { name: 'flagManager', composed: !!peekSubmodule('featureFlagManager') }; },
  isEnabled(flag) {
    try {
      const ff = getSubmodule('featureFlagManager');
      if (ff && typeof ff.isEnabled === 'function') return ff.isEnabled(flag);
    } catch (_) { /* silent */ }
    return false;
  },
};

// ---- Main cycle ----
function tick() {
  state.cycles += 1;
  guardianBus.emit('guardian:tick', { cycle: state.cycles, threats: state.threats, audits: state.audits });
}

let interval = null;
let bootTimer = null;

function start(opts = {}) {
  if (interval) return getStatus();
  const intervalMs = (opts && Number.isFinite(Number(opts.intervalMs)) && Number(opts.intervalMs) > 0)
    ? Number(opts.intervalMs)
    : MAIN_INTERVAL;
  const bootDelayMs = (opts && Number.isFinite(Number(opts.bootDelayMs)) && Number(opts.bootDelayMs) >= 0)
    ? Number(opts.bootDelayMs)
    : DEFAULT_BOOT_DELAY;
  ensureLedger();
  state.startedAt = new Date().toISOString();
  state.active = true;
  interval = setInterval(tick, intervalMs);
  if (interval && typeof interval.unref === 'function') interval.unref();
  bootTimer = setTimeout(() => {
    bootTimer = null;
    if (state.active) tick();
  }, bootDelayMs);
  if (bootTimer && typeof bootTimer.unref === 'function') bootTimer.unref();
  // AI CFO Agent is lazy since issue #1236 (no auto-arm on require): this
  // owning entrypoint arms it explicitly so production keeps the CFO's
  // 30-minute reality refresh exactly as before.
  try {
    const cfo = getSubmodule('aiCfoAgent');
    if (cfo && typeof cfo.init === 'function') cfo.init();
  } catch (_) { /* silent */ }
  return getStatus();
}

function stop() {
  const wasActive = Boolean(interval || bootTimer || state.active);
  if (interval) {
    clearInterval(interval);
    interval = null;
  }
  if (bootTimer) {
    clearTimeout(bootTimer);
    bootTimer = null;
  }
  state.active = false;
  return { ok: true, stopped: wasActive, active: state.active };
}

function getStatus() {
  return {
    name: 'unicornGuardian',
    startedAt: state.startedAt,
    cycles: state.cycles,
    threats: state.threats,
    audits: state.audits,
    decisions: state.decisions,
    active: state.active,
    running: Boolean(interval),
    intelligence: intelligenceHub.getStatus(),
    security: securityMesh.getStatus(),
    legal: legalMesh.getStatus(),
  };
}

const exported = {
  getStatus,
  start,
  stop,
  getBus: () => guardianBus,
  intelligenceHub,
  ethicsGate,
  crisisManager,
  securityMesh,
  legalMesh,
  flagManager,
};

// Lazy re-exports: preserve property names & compatibility without eager require() on load.
for (const key of Object.keys(SUBMODULES)) {
  Object.defineProperty(exported, key, {
    enumerable: true,
    configurable: true,
    get() {
      return getSubmodule(key);
    },
  });
}

module.exports = exported;
