// =====================================================================
// OWNERSHIP: Acest fișier este proprietatea exclusivă a lui Vladoi Ionut
// Email: vladoi_ionut@yahoo.com
// BTC Address: bc1q4f7e66z87mdfj56kz0dj5hvcnpmh0qh4wuv22e
// Data: 2026-05-06T14:29:22.958Z
// Orice copiere, modificare sau distribuție neautorizată este interzisă.
// =====================================================================

'use strict';

// AI-Driven Societal Resilience Engine — Deterministic risk matrix & recovery-readiness scorer.
// Upgraded: removed fake default "Crisis averted by AI." / "mitigated" claim.
function scoreScenario(input) {
  const obj = input && typeof input === 'object' ? input : { description: String(input || '') };
  const desc = String(obj.description || obj.scenario || '');
  const clamp1to5 = (v, fallback) => {
    const n = Number(v);
    return Number.isFinite(n) ? Math.max(1, Math.min(5, Math.round(n))) : fallback;
  };
  const severity = clamp1to5(obj.severity, /critical|outage|ransom|breach|failure/i.test(desc) ? 5 : 3);
  const likelihood = clamp1to5(obj.likelihood, 3);
  const redundancy = clamp1to5(obj.redundancy, 2); // 5 = strong failover, 1 = SPOF
  const rawScore = severity * likelihood; // 1..25
  const residualScore = Math.max(1, Math.round((rawScore * (6 - redundancy)) / 5));
  const tier = residualScore >= 16 ? 'critical' : (residualScore >= 10 ? 'high' : (residualScore >= 5 ? 'medium' : 'low'));

  const steps = [
    { action: 'detect', status: 'checklist_ready', detail: 'Confirm alert source, blast radius, and affected dependencies.' },
    { action: 'contain', status: 'checklist_ready', detail: 'Isolate failing node/credential and enable rate-limiting or read-only mode.' },
    { action: 'recover', status: 'checklist_ready', detail: 'Fail over to redundant replica or restore verified backup.' },
    { action: 'review', status: 'checklist_ready', detail: 'Record timeline, root cause, and regression test before closing.' },
  ];

  const recommendations = [];
  if (redundancy <= 2) recommendations.push('Increase redundancy (multi-zone backup or active-passive failover).');
  if (severity >= 4) recommendations.push('Pre-authorize incident commander and run quarterly tabletop drills.');
  if (likelihood >= 4) recommendations.push('Eliminate recurring root cause with automated canary gates.');

  return {
    scenario: desc,
    severity,
    likelihood,
    redundancy,
    rawScore,
    residualScore,
    tier,
    result: 'assessed',
    mitigated: false,
    steps,
    recommendations,
    details: `Deterministic risk assessment: raw=${rawScore}/25, residual=${residualScore}/25 (${tier}). Automated mitigation is NOT claimed without executed playbooks.`,
    honesty: { automatedCrisisAversion: false, deterministicRiskMatrix: true },
  };
}

module.exports = {
  id: 'societal-resilience-engine',
  name: 'AI-Driven Societal Resilience Engine',
  description: 'Deterministic risk-matrix scorer and incident-readiness checklist (never claims unverified crisis aversion).',
  version: '2.0.0',
  status: 'operational',
  init(engine) {
    if (!engine || typeof engine.registerHook !== 'function') {
      return { registered: false, reason: 'engine.registerHook unavailable' };
    }
    engine.registerHook('crisisSim', this.simulate.bind(this));
    return { registered: true };
  },
  scoreScenario,
  async simulate(scenario, opts = {}) {
    const assessment = scoreScenario(scenario);
    const entry = { ...assessment, timestamp: opts.timestamp || Date.now() };
    const shouldPersist = opts.persist !== undefined ? Boolean(opts.persist) : process.env.NODE_ENV !== 'test';
    if (shouldPersist) {
      try {
        const db = require('./aiFutureDb');
        db.log('simulation', entry);
      } catch (_) {}
    }
    return entry;
  },
};
