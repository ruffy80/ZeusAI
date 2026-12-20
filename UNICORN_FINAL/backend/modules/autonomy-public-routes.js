'use strict';

const { guardianPublicStatus, isOwnerPaused } = require('./autonomy-innovations');
const { isPrimaryInstance } = require('./autonomy-guard');
const { getLoopLeases } = require('./sovereign-autonomy-loop');

// Keep the public contract small even if the underlying reports gain new fields.
function guardianSummary(env) {
  const g = guardianPublicStatus(env);
  return {
    service: g.service,
    status: ['ok', 'alert', 'insufficient_data'].includes(g.status) ? g.status : 'unknown',
    attestedAt: Number.isFinite(Date.parse(g.attestedAt)) ? new Date(g.attestedAt).toISOString() : null,
    signed: g.signed,
    chainEntries: g.chainEntries,
    ruleCount: Array.isArray(g.rulesFired) ? g.rulesFired.length : 0,
  };
}

function leaseStats(leases) {
  const counts = { total: leases.length, active: 0, idle: 0, stale: 0, unknown: 0 };
  for (const lease of leases) counts[lease.state]++;
  return counts;
}

// Only the bounded public spine history. Never include reasons, signals or raw logs.
function decisions(spine) {
  return spine.getDecisions(200).map(({ seq, ts, mode, canExperiment }) => {
    if (!Number.isSafeInteger(seq) || !Number.isSafeInteger(ts)
        || !['EXPLORE', 'EXPLOIT', 'PROTECT', 'FREEZE'].includes(mode)
        || typeof canExperiment !== 'boolean') throw new Error('Invalid spine decision');
    return { id: String(seq), ts, mode, canExperiment };
  });
}

function mount(app, { spine, guardianLoop, env = process.env }) {
  function get(path, read) {
    app.get(path, (req, res) => {
      res.set('Cache-Control', 'no-store');
      try {
        const body = read(req);
        if (!body) return res.status(404).json({ ok: false, error: 'decision_not_found' });
        return res.json(body);
      } catch (_) {
        return res.status(503).json({ ok: false, error: 'autonomy_unavailable' });
      }
    });
  }

  get('/api/revenue-guardian', () => guardianSummary(env));
  get('/api/revenue-guardian/dashboard', () => ({
    guardian: guardianSummary(env),
    ownerPaused: isOwnerPaused(env).paused,
    // This is the responding worker's actual start result, not a cluster census.
    scheduler: { primary: isPrimaryInstance(env), started: guardianLoop.started },
  }));

  get('/api/autonomy/leases', () => ({ source: 'sal', leases: getLoopLeases(env) }));
  get('/api/autonomy/leases/stats', () => ({ source: 'sal', ...leaseStats(getLoopLeases(env)) }));
  get('/api/autonomy/leases/health', () => {
    const { stale, unknown } = leaseStats(getLoopLeases(env));
    return { source: 'sal', ok: stale === 0 && unknown === 0, stale, unknown };
  });

  get('/api/autonomy/decision-log', () => ({ source: 'spine', decisions: decisions(spine) }));
  get('/api/autonomy/decision-log/:id', req => {
    const decision = decisions(spine).find(row => row.id === req.params.id);
    return decision && { source: 'spine', decision };
  });
}

module.exports = { mount };
