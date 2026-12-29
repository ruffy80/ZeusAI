'use strict';

/**
 * Orchestrated Capability Continuum — OCC/1.0
 * -------------------------------------------
 * Starts + meshes the Unicorn "future" capabilities as a Swiss-watch continuum:
 * AGISelf-Evolution, AutonomousSpaceComputing, DigitalTwin, NeuralInterface,
 * QuantumInternet, QuantumML, TemporalData, and AGE (Autonomous Governance Executor).
 *
 * Honesty: observe/tick/recommend only. No AGI theater, no invented quantum nets.
 */

const path = require('path');
const fs = require('fs');
const {
  createCapability,
  hostPlaneSense,
  foreverKeySense,
  isoNow,
  dataRoot,
} = require('./capability-factory');

const PROTOCOL = 'OCC/1.0';
const NAME = 'orchestrated-capability-continuum';

function _safeRequire(rel) {
  try { return require(rel); } catch (_) { return null; }
}

function _meshHealth() {
  try {
    const mesh = _safeRequire('./unicornMeshOrchestrator')
      || _safeRequire('./iak')
      || null;
    if (mesh && typeof mesh.getStatus === 'function') return mesh.getStatus();
    if (mesh && typeof mesh.getRegistryStatus === 'function') return mesh.getRegistryStatus();
  } catch (_) { /* ok */ }
  return null;
}

function _ndkSense() {
  try {
    const ndk = require('./never-down-kernel');
    if (typeof ndk.healthEnvelope === 'function') return ndk.healthEnvelope();
    if (typeof ndk.getStatus === 'function') return ndk.getStatus();
  } catch (_) { /* ok */ }
  return null;
}

function _commerceTwinSense() {
  try {
    const twin = require('./world-standard/commerce-twin-portable');
    if (typeof twin.getStatus === 'function') return twin.getStatus();
  } catch (_) { /* ok */ }
  try {
    const dir = path.join(dataRoot(), 'world-standard');
    if (fs.existsSync(dir)) {
      const files = fs.readdirSync(dir).filter((f) => f.endsWith('.json'));
      return { ok: true, twinArtifacts: files.length, dir };
    }
  } catch (_) { /* ok */ }
  return { ok: true, twinArtifacts: 0 };
}

function _pricingSense() {
  try {
    const dp = require('./dynamic-pricing');
    if (typeof dp.getStatus === 'function') return dp.getStatus();
  } catch (_) { /* ok */ }
  return { ok: true, pricing: 'unavailable' };
}

function _classifyTask(text) {
  const s = String(text || '');
  if (/security|secret|tls|pqc|pq|crypt|auth|xss|sql|vuln|header/i.test(s)) return 'security';
  if (/disk|ram|mem|cpu|latency|perf|speed|cache|slow/i.test(s)) return 'performance';
  if (/price|checkout|btc|order|sale|revenue|catalog|pay/i.test(s)) return 'commerce';
  if (/govern|policy|audit|compliance|invariant|risk|decision/i.test(s)) return 'governance';
  if (/heal|uptime|down|crash|error|health|stability|backup/i.test(s)) return 'stability';
  return 'general';
}

function _buildAgiPlan(category, sensed) {
  const plans = {
    security: ['Run POST /api/security/headers-audit against live response headers', 'Verify HYBRID-PQ-ATTEST/1.0 envelopes with requireBoth=true', 'Check adminTokenMiddleware coverage on mutation routes'],
    performance: ['Inspect host freeMemPct and diskUsedPct via AGE sense', 'Check coalesced persistence intervals and cache hit ratios', 'Benchmark critical routes before changing config'],
    commerce: ['Verify /api/catalog and BTC discount pricing integrity', 'Confirm commerceBlocked flag is false in never-down-kernel', 'Review funnel conversion metrics without inventing projections'],
    governance: ['Inspect DGG-PROOF/1.0 chain via verifyDecisionChain()', 'Review counterfactual deltas and oscillation breaker status', 'Require human PR approval for any code or policy change'],
    stability: ['Check never-down-kernel healthEnvelope and recent errors', 'Verify backups and sentinel rollback readiness', 'Escalate recurring faults to external healer — never self-restart'],
    general: ['Inspect current mesh registry and kernel health snapshot', 'Record decision receipt in DGG-PROOF/1.0 ledger', 'Route concrete code changes through isolated branch + CI PR'],
  };
  const steps = (plans[category] || plans.general).slice();
  if (sensed && sensed.ndkHealth === 'critical') {
    steps.unshift('PRIORITY: kernel health is critical — freeze non-essential experiments and inspect logs');
  }
  return steps;
}

const capabilities = {
  agiSelfEvolution: createCapability({
    id: 'AGISelf-EvolutionEngine',
    title: 'AGI Self-Evolution Engine',
    protocol: 'OCC-AGI/1.0',
    year: 2029,
    impact: 'critical',
    role: 'mesh_evolution_observer',
    honestyNote: 'Observes mesh registry evolution and runs read-only task diagnostics with DGG-PROOF/1.0 receipts — does not claim AGI or rewrite source code.',
    sense: () => {
      const mesh = _meshHealth();
      const ndk = _ndkSense();
      const regCount = mesh && (mesh.total || mesh.registered || (mesh.engines && mesh.engines.length));
      return {
        ok: true,
        meshPresent: !!mesh,
        registryHint: regCount != null ? regCount : null,
        ndkHealth: ndk && (ndk.health || ndk.status) || null,
        evolutionHint: ndk && ndk.health === 'critical' ? 'prioritize_heal_observe' : 'hold_stable',
      };
    },
    onProcess: async (body, sensed) => {
      const governanceProof = _safeRequire('../lib/governance-proof-ledger');
      const qsl = _safeRequire('./QuantumSecurityLayer');
      const taskText = String((body && (body.task || body.intent || body.query)) || 'observe').slice(0, 1000);
      const category = _classifyTask(taskText);
      const securityCheck = qsl ? qsl.inspectRequest({ path: '/', body: { task: taskText } }) : null;
      const invariantCheck = governanceProof
        ? governanceProof.checkInvariants(category, { task: taskText })
        : { ok: true, violations: [] };
      const recommendedPlan = _buildAgiPlan(category, sensed);
      const candidates = [
        {
          action: invariantCheck.ok ? `diagnose_${category}` : 'freeze_and_escalate',
          reason: invariantCheck.ok ? `task_classified_${category}` : `blocked_by_invariant:${invariantCheck.violations.join(',')}`,
          severity: invariantCheck.ok ? 'info' : 'high',
          urgency: sensed.ndkHealth === 'critical' ? 95 : 55,
          reversibility: 100,
          blastRadius: 0,
          userImpact: 0,
        },
        {
          action: 'hold_stable',
          reason: 'no_op_baseline',
          severity: 'info',
          urgency: 30,
          reversibility: 100,
          blastRadius: 0,
          userImpact: 0,
        },
      ];
      const decisionReceipt = governanceProof
        ? governanceProof.defaultLedger.recordDecision({
          actor: 'OCC-AGI',
          intent: taskText.slice(0, 120),
          sensed,
          candidates,
        })
        : null;
      return {
        task: taskText,
        category,
        securityCheck,
        invariantCheck,
        recommendedPlan,
        decisionReceipt,
        neverRewritesCode: true,
        message: invariantCheck.ok
          ? `Read-only diagnostic plan generated for category=${category}`
          : 'Task flagged by safety invariants — read-only escalation returned',
      };
    },
  }),

  autonomousSpace: createCapability({
    id: 'AutonomousSpaceComputing',
    title: 'Autonomous Space Computing',
    protocol: 'OCC-SPACE/1.0',
    year: 2046,
    impact: 'high',
    role: 'compute_plane_sensor',
    honestyNote: 'Runs a local job space and senses CPU/RAM/disk — not orbital satellites.',
    sense: () => {
      const host = hostPlaneSense();
      const stressed = (host.freeMemPct != null && host.freeMemPct < 15)
        || (host.diskUsedPct != null && host.diskUsedPct >= 90);
      const engine = require('./AutonomousSpaceComputing').getStatus();
      return Object.assign({}, host, {
        computePlane: stressed ? 'stressed' : 'nominal',
        jobs: engine.used,
        capacity: engine.capacity,
        claimsOrbital: false,
      });
    },
    onProcess: (body) => require('./AutonomousSpaceComputing').submit(body),
  }),

  digitalTwinNetwork: createCapability({
    id: 'DecentralizedDigitalTwinNetwork',
    title: 'Decentralized Digital Twin Network',
    protocol: 'OCC-TWIN/1.0',
    year: 2036,
    impact: 'high',
    role: 'commerce_twin_observer',
    honestyNote: 'Syncs an in-process twin graph and observes commerce artifacts — not a planetary twin grid.',
    sense: () => {
      const commerce = _commerceTwinSense();
      const engine = require('./DecentralizedDigitalTwinNetwork').getStatus();
      return Object.assign({}, commerce, { graphNodes: engine.nodes, graphLinks: engine.links, claimsPlanetaryGrid: false });
    },
    onProcess: (body) => require('./DecentralizedDigitalTwinNetwork').process(body),
  }),

  neuralInterfaceAPI: createCapability({
    id: 'NeuralInterfaceAPI',
    title: 'Neural Interface API',
    protocol: 'OCC-NEURAL/1.0',
    year: 2034,
    impact: 'high',
    role: 'api_surface_sensor',
    honestyNote: 'Dispatches text commands to memory, ranking, and checksum — not a brain-computer implant API.',
    sense: () => {
      const host = hostPlaneSense();
      const memScore = host.freeMemPct == null ? 50 : Math.min(100, host.freeMemPct);
      const engine = require('./NeuralInterfaceAPI').getStatus();
      return {
        ok: true,
        apiSurfaceScore: memScore,
        uptimeSec: host.uptimeSec,
        signal: memScore >= 40 ? 'clear' : 'noisy',
        commands: engine.commands,
        claimsNeuralImplant: false,
      };
    },
    onProcess: (body) => require('./NeuralInterfaceAPI').process(body),
  }),

  quantumInternet: createCapability({
    id: 'QuantumInternetProtocol',
    title: 'Quantum Internet Protocol',
    protocol: 'OCC-QNET/1.0',
    year: 2031,
    impact: 'critical',
    role: 'crypto_channel_attestor',
    honestyNote: 'Opens X25519 packet links and attests the forever-key — not a quantum entanglement network.',
    sense: () => {
      const key = foreverKeySense();
      let triad = null;
      try {
        const tbos = require('./triad-bond-os');
        triad = typeof tbos.getScore === 'function' ? tbos.getScore() : null;
      } catch (_) { /* ok */ }
      const engine = require('./QuantumInternetProtocol').getStatus();
      return {
        ok: true,
        foreverKeyPresent: key.foreverKeyPresent,
        triadGrade: triad && triad.grade,
        triadPending: !!(triad && triad.pending),
        channel: engine.channel,
        links: engine.links,
        claimsQuantumChannel: false,
      };
    },
    onProcess: (body) => require('./QuantumInternetProtocol').process(body),
  }),

  quantumML: createCapability({
    id: 'QuantumMachineLearningCore',
    title: 'Quantum Machine Learning Core',
    protocol: 'OCC-QML/1.0',
    year: 2032,
    impact: 'high',
    role: 'pricing_signal_observer',
    honestyNote: 'Runs a 2-qubit statevector and a perceptron, and observes pricing — not a quantum computer.',
    sense: () => {
      const pricing = _pricingSense();
      const engine = require('./QuantumMachineLearningCore').getStatus();
      return {
        ok: true,
        pricingPresent: !!(pricing && pricing.ok !== false),
        pricingHint: pricing && (pricing.mode || pricing.status || pricing.protocol) || null,
        qubits: engine.qubits,
        backend: engine.backend,
        claimsQuantumHardware: false,
      };
    },
    onProcess: (body) => require('./QuantumMachineLearningCore').process(body),
  }),

  temporalData: createCapability({
    id: 'TemporalDataLayer',
    title: 'Temporal Data Layer',
    protocol: 'OCC-TEMPORAL/1.0',
    year: 2041,
    impact: 'medium',
    role: 'temporal_state_observer',
    honestyNote: 'Tracks process temporal state / tick chronology — not time travel.',
    sense: () => ({
      ok: true,
      now: isoNow(),
      uptimeSec: Math.round(process.uptime()),
      hrtimeMs: (() => {
        try {
          const h = process.hrtime();
          return h[0] * 1000 + Math.round(h[1] / 1e6);
        } catch (_) { return Date.now(); }
      })(),
    }),
  }),
};

/** AGE — Autonomous Governance Executor (real constrained actions, not AGI) */
const age = createCapability({
  id: 'AGE',
  title: 'Autonomous Governance Executor',
  protocol: 'AGE/1.0',
  year: 2026,
  impact: 'critical',
  role: 'governance_executor',
  honestyNote: 'Returns constrained observe/heal recommendations from live metrics — never invents payment rails or restarts.',
  sense: () => {
    const ndk = _ndkSense() || {};
    const host = hostPlaneSense();
    const key = foreverKeySense();
    return {
      ok: true,
      ndkHealth: ndk.health || 'unknown',
      commerceBlocked: !!ndk.commerceBlocked,
      freeMemPct: host.freeMemPct,
      diskUsedPct: host.diskUsedPct,
      foreverKeyPresent: key.foreverKeyPresent,
    };
  },
  onProcess: async (body, sensed) => {
    const governanceProof = _safeRequire('../lib/governance-proof-ledger');
    const actions = [];
    const candidates = [];
    if (sensed.commerceBlocked) {
      actions.push({
        action: 'hold_checkout',
        reason: 'commerce_pressure_blocked',
        severity: 'high',
      });
      candidates.push({ action: 'hold_checkout', reason: 'commerce_pressure_blocked', severity: 'high', urgency: 95, reversibility: 90, blastRadius: 35, userImpact: 55 });
    }
    if (sensed.diskUsedPct != null && sensed.diskUsedPct >= 92) {
      actions.push({
        action: 'request_disk_cleaner',
        reason: 'disk_critical',
        severity: 'high',
        note: 'External healer owns cleanup — AGE only recommends',
      });
      candidates.push({ action: 'request_disk_cleaner', reason: 'disk_critical', severity: 'high', urgency: 90, reversibility: 80, blastRadius: 20, userImpact: 5 });
    }
    if (sensed.freeMemPct != null && sensed.freeMemPct < 12) {
      actions.push({
        action: 'soft_degrade',
        reason: 'ram_pressure',
        severity: 'medium',
      });
      candidates.push({ action: 'soft_degrade', reason: 'ram_pressure', severity: 'medium', urgency: 75, reversibility: 95, blastRadius: 15, userImpact: 20 });
    }
    if (!sensed.foreverKeyPresent) {
      actions.push({
        action: 'ensure_forever_key',
        reason: 'signing_key_missing',
        severity: 'medium',
      });
      candidates.push({ action: 'ensure_forever_key', reason: 'signing_key_missing', severity: 'medium', urgency: 70, reversibility: 95, blastRadius: 5, userImpact: 0 });
    }
    if (!actions.length) {
      actions.push({
        action: 'hold_stable',
        reason: 'plane_nominal',
        severity: 'info',
      });
    }
    // Always include hold_stable baseline so counterfactual deltas are explicit.
    if (!candidates.some((c) => c.action === 'hold_stable')) {
      candidates.push({ action: 'hold_stable', reason: 'plane_nominal', severity: 'info', urgency: actions[0].severity === 'info' ? 50 : 15, reversibility: 100, blastRadius: 0, userImpact: 0 });
    }
    const decisionReceipt = governanceProof
      ? governanceProof.defaultLedger.recordDecision({
        actor: 'AGE',
        intent: (body && body.intent) || 'observe',
        sensed,
        candidates,
      })
      : null;
    if (decisionReceipt && decisionReceipt.oscillation && decisionReceipt.oscillation.oscillationDetected) {
      actions.unshift({
        action: 'freeze_and_escalate',
        reason: 'oscillation_circuit_breaker',
        severity: 'high',
        note: decisionReceipt.chosen.note,
      });
    }
    return {
      age: true,
      actions,
      requested: body && body.intent || null,
      decisionReceipt,
      neverRestarts: true,
      neverInventRails: true,
    };
  },
});

const state = {
  running: false,
  startedAt: null,
};

function allCapabilities() {
  return {
    ...capabilities,
    age,
  };
}

function start() {
  if (state.running) return getStatus();
  state.running = true;
  state.startedAt = state.startedAt || isoNow();
  const caps = allCapabilities();
  for (const cap of Object.values(caps)) {
    try { if (cap && typeof cap.start === 'function') cap.start(); } catch (_) { /* isolate */ }
  }
  console.log(`[occ] ${PROTOCOL} started · capabilities=${Object.keys(caps).length}`);
  return getStatus();
}

function getStatus() {
  const caps = allCapabilities();
  const details = {};
  let runningCount = 0;
  for (const [key, cap] of Object.entries(caps)) {
    try {
      const s = cap.getStatus();
      details[key] = {
        module: s.module,
        running: s.running,
        ticks: s.ticks,
        ok: s.ok,
        role: s.role,
      };
      if (s.running) runningCount += 1;
    } catch (e) {
      details[key] = { ok: false, error: e.message };
    }
  }
  return {
    ok: runningCount > 0,
    protocol: PROTOCOL,
    module: NAME,
    invention: 'Orchestrated Capability Continuum',
    running: !!state.running,
    startedAt: state.startedAt,
    capabilityCount: Object.keys(caps).length,
    runningCount,
    capabilities: details,
    honesty: {
      claimsAgi: false,
      claimsQuantumInternet: false,
      note: 'Continuum orchestrates real observe/tick loops under honest roles — not sci-fi hardware.',
    },
    timestamp: isoNow(),
  };
}

function mountRoutes(app, opts = {}) {
  if (!app || typeof app.get !== 'function') return { ok: false };
  if (app.__occRoutesMounted) return { ok: true, already: true };
  const adminGuard = (opts && typeof opts.adminMiddleware === 'function') ? opts.adminMiddleware : null;
  const actHandler = (req, res) => {
    Promise.resolve(age.process(req.body || {}))
      .then((out) => res.json(out))
      .catch((e) => res.status(500).json({ ok: false, error: e.message }));
  };
  const decisionsHandler = (req, res) => {
    const governanceProof = _safeRequire('../lib/governance-proof-ledger');
    if (!governanceProof) return res.status(503).json({ ok: false, error: 'governance_proof_unavailable' });
    const limit = req && req.query && req.query.limit;
    return res.json({
      ok: true,
      status: governanceProof.defaultLedger.getStatus(),
      decisions: governanceProof.defaultLedger.getRecent(limit || 20),
    });
  };
  app.get('/api/occ/status', (req, res) => res.json(getStatus()));
  app.get('/api/age/status', (req, res) => res.json(age.getStatus()));
  app.get('/api/occ/governance-proof/status', (req, res) => {
    const governanceProof = _safeRequire('../lib/governance-proof-ledger');
    if (!governanceProof) return res.status(503).json({ ok: false, error: 'governance_proof_unavailable' });
    return res.json(governanceProof.defaultLedger.getStatus());
  });
  if (adminGuard) {
    app.post('/api/age/act', adminGuard, actHandler);
    app.get('/api/age/decisions', adminGuard, decisionsHandler);
  } else {
    app.post('/api/age/act', actHandler);
    app.get('/api/age/decisions', decisionsHandler);
  }
  app.__occRoutesMounted = true;
  return { ok: true, adminProtected: Boolean(adminGuard) };
}

function registerWithMesh(meshOrchestrator) {
  if (!meshOrchestrator || typeof meshOrchestrator.register !== 'function') return { ok: false };
  const caps = allCapabilities();
  const registered = [];
  for (const [key, cap] of Object.entries(caps)) {
    try {
      meshOrchestrator.register(key, cap, { statusFn: 'getStatus' });
      registered.push(key);
    } catch (_) { /* isolate */ }
  }
  try {
    meshOrchestrator.register('orchestratedCapabilityContinuum', module.exports, { statusFn: 'getStatus' });
    registered.push('orchestratedCapabilityContinuum');
  } catch (_) { /* ok */ }
  return { ok: true, registered };
}

module.exports = {
  PROTOCOL,
  NAME,
  start,
  getStatus,
  mountRoutes,
  registerWithMesh,
  capabilities,
  age,
  // Convenience aliases matching backend/index.js bindings
  agiSelfEvolution: capabilities.agiSelfEvolution,
  autonomousSpace: capabilities.autonomousSpace,
  digitalTwinNetwork: capabilities.digitalTwinNetwork,
  neuralInterfaceAPI: capabilities.neuralInterfaceAPI,
  quantumInternet: capabilities.quantumInternet,
  quantumML: capabilities.quantumML,
  temporalDataLayer: capabilities.temporalData,
};
