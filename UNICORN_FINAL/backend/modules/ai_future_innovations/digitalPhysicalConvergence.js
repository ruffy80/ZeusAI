// =====================================================================
// OWNERSHIP: Acest fișier este proprietatea exclusivă a lui Vladoi Ionut
// Email: vladoi_ionut@yahoo.com
// BTC Address: bc1q4f7e66z87mdfj56kz0dj5hvcnpmh0qh4wuv22e
// Data: 2026-05-06T14:29:22.957Z
// Orice copiere, modificare sau distribuție neautorizată este interzisă.
// =====================================================================

'use strict';

// Digital-Physical Convergence Layer — Real telemetry validation & digital-twin drift detector.
function reconcileSystems(systems = [], opts = {}) {
  const list = Array.isArray(systems) ? systems : [];
  const maxSkewMs = Number.isFinite(Number(opts.maxSkewMs)) ? Number(opts.maxSkewMs) : 5000;
  const maxStaleMs = Number.isFinite(Number(opts.maxStaleMs)) ? Number(opts.maxStaleMs) : 60000;
  const nowMs = opts.now !== undefined ? new Date(opts.now).getTime() : Date.now();

  const drifts = [];
  const offline = [];
  const invalid = [];

  for (const sys of list) {
    if (!sys || typeof sys !== 'object' || !sys.id) {
      invalid.push({ reason: 'missing_system_id', sys });
      continue;
    }
    if (sys.online === false || sys.status === 'offline') {
      offline.push({ id: sys.id, status: 'offline' });
      continue;
    }
    const dTs = sys.digitalTs !== undefined ? new Date(sys.digitalTs).getTime() : null;
    const pTs = sys.physicalTs !== undefined ? new Date(sys.physicalTs).getTime() : null;
    if (dTs !== null && pTs !== null && Number.isFinite(dTs) && Number.isFinite(pTs)) {
      const skew = Math.abs(dTs - pTs);
      if (skew > maxSkewMs) drifts.push({ id: sys.id, kind: 'clock_skew', skewMs: skew, maxSkewMs });
    }
    if (pTs !== null && Number.isFinite(pTs) && nowMs - pTs > maxStaleMs) {
      drifts.push({ id: sys.id, kind: 'stale_telemetry', ageMs: nowMs - pTs, maxStaleMs });
    }
    if (sys.digitalState !== undefined && sys.physicalState !== undefined &&
        JSON.stringify(sys.digitalState) !== JSON.stringify(sys.physicalState)) {
      drifts.push({ id: sys.id, kind: 'state_mismatch' });
    }
  }

  let status = 'synced';
  if (list.length === 0) status = 'empty';
  else if (offline.length > 0 || invalid.length > 0) status = 'degraded';
  else if (drifts.length > 0) status = 'drift_detected';

  return {
    status,
    converged: status === 'synced',
    checked: list.length,
    drifts,
    offline,
    invalid,
    thresholds: { maxSkewMs, maxStaleMs },
  };
}

module.exports = {
  id: 'digital-physical-convergence',
  name: 'Digital-Physical Convergence Layer',
  description: 'Digital-twin telemetry validator detecting clock skew, stale sensors, offline nodes, and state mismatches.',
  version: '2.0.0',
  status: 'operational',
  init(engine) {
    if (!engine || typeof engine.registerHook !== 'function') {
      return { registered: false, reason: 'engine.registerHook unavailable' };
    }
    engine.registerHook('converge', this.converge.bind(this));
    return { registered: true };
  },
  reconcileSystems,
  converge(systems, opts = {}) {
    const rec = reconcileSystems(systems, opts);
    const entry = { systems, ...rec, timestamp: opts.timestamp || Date.now() };
    const shouldPersist = opts.persist !== undefined ? Boolean(opts.persist) : process.env.NODE_ENV !== 'test';
    if (shouldPersist) {
      try {
        const db = require('./aiFutureDb');
        db.log('convergence', entry);
      } catch (_) {}
    }
    return entry;
  },
};
