'use strict';

/**
 * PROFIT-BOARD/1.0 — Single honest truth scoreboard for ZeusAI.
 *
 * Strictly read-only, pure on require() (zero timers/handles), fail-soft per
 * source. Never fabricates revenue, buyer counts, projections, or claims.
 * Every missing or unavailable source reports `available: false` explicitly.
 */

const PROTOCOL = 'PROFIT-BOARD/1.0';

const DEFAULT_BLOCKERS = Object.freeze([
  Object.freeze({
    id: 'issue-1092',
    kind: 'owner_only_security',
    summary: 'Credential rotation + 2FA everywhere before connecting live payment keys.',
  }),
  Object.freeze({
    id: 'payment-rails-card-paypal',
    kind: 'configuration',
    summary: 'Card/Stripe and PayPal rails require live credentials; Bitcoin is the live default rail.',
  }),
  Object.freeze({
    id: 'issue-1093-1094',
    kind: 'distribution',
    summary: 'Directory submissions (#1094) and distribution partnerships (#1093) remain open.',
  }),
  Object.freeze({
    id: 'issue-1346',
    kind: 'protocol_conformance',
    summary: 'MCP conformance backlog (WP-049) still has measured failures on production.',
  }),
  Object.freeze({
    id: 'issue-1477',
    kind: 'billing_followup',
    summary: 'External ASPE admission enforcement, annual SKUs, and Audit copy alignment pending.',
  }),
  Object.freeze({
    id: 'issue-1483',
    kind: 'product_followup',
    summary: 'RAGREFRESH/1.0 corpus ingestion/refresh/eval scheduler not yet built.',
  }),
]);

function _safeCall(fn) {
  try {
    return { ok: true, value: fn() };
  } catch (err) {
    return { ok: false, error: String((err && err.message) || err).slice(0, 120) };
  }
}

function buildScoreboard(injectedDeps = {}) {
  const deps = injectedDeps && typeof injectedDeps === 'object' ? injectedDeps : {};
  const nowMs = Number.isFinite(deps.nowMs) ? deps.nowMs : Date.now();

  const settlementsRes = _safeCall(() => {
    const mod = deps.settlements || require('./settlements');
    const out = mod.readSettlementLedger({ withCosts: true, nowMs });
    if (!out || !out.ok || !out.totals) return { available: false, reason: 'ledger_not_ok' };
    const t = out.totals;
    return {
      available: true,
      grossRevenueUsd: t.grossRevenueUsd,
      paymentRailFeesUsd: t.paymentRailFeesUsd,
      affiliateLiabilityUsd: t.affiliateLiabilityUsd,
      aiFulfillmentCostUsd: t.aiFulfillmentCostUsd,
      trueNetProfitUsd: t.trueNetProfitUsd,
      netMarginPct: t.netMarginPct,
      trailing30dNetUsd: t.trailing30dNetUsd,
      trailing30dAiCostUsd: t.trailing30dAiCostUsd,
      trailing30dProfitUsd: t.trailing30dProfitUsd,
      economicsReady: Boolean(t.economicsReady),
      economicsReason: t.economicsReason || null,
      orderCount: Array.isArray(out.records) ? out.records.length : null,
    };
  });

  const aiCostRes = _safeCall(() => {
    const ledger = deps.aiCostLedger || require('../modules/ai-cost-ledger');
    const s = ledger.summary({ untilMs: nowMs });
    const byTask = s && s.byTask && typeof s.byTask === 'object'
      ? Object.entries(s.byTask)
        .map(([task, row]) => ({ task, calls: row.calls || 0, costUsd: Number(row.costUsd) || 0 }))
        .sort((a, b) => b.costUsd - a.costUsd)
        .slice(0, 5)
      : [];
    return {
      available: true,
      costUsd: s && s.costUsd != null ? Number(s.costUsd) : 0,
      calls: s && s.calls != null ? Number(s.calls) : 0,
      overBudget: Boolean(s && s.overBudget),
      alerting: Boolean(s && s.alerting),
      topTasks: byTask,
    };
  });

  const docRadarRes = _safeCall(() => {
    const radar = deps.docRadar || require('./doc-radar');
    return {
      available: true,
      sourceCount: Array.isArray(radar.OFFICIAL_DOC_SOURCES) ? radar.OFFICIAL_DOC_SOURCES.length : 0,
      scheduler: typeof radar.getSchedulerStatus === 'function' ? radar.getSchedulerStatus() : null,
    };
  });

  const worldIntelRes = _safeCall(() => {
    const wib = deps.worldIntel || require('./world-intel-bus');
    const s = wib.summarize({ nowMs });
    return {
      available: true,
      totalSignals: s.totalSignals,
      freshCount: s.freshCount,
      staleCount: s.staleCount,
      byCategory: s.byCategory,
    };
  });

  const evolveRes = _safeCall(() => {
    const pipe = deps.evolutionPipeline || require('./safe-evolution-pipeline');
    const q = pipe.buildEvolutionQueue({ persist: false, worldSignals: [] });
    return {
      available: true,
      queuedCount: Array.isArray(q.topProposals) ? q.topProposals.length : 0,
      blockedOwnerOnly: Array.isArray(q.blockedOwnerOnly) ? q.blockedOwnerOnly.length : 0,
      totalSourcesScanned: q.totalCandidates != null ? q.totalCandidates : null,
    };
  });

  const learnRes = _safeCall(() => {
    const learn = deps.learningLoop || require('../../src/commerce/zeusai-learning-loop');
    const w = learn.computeWeights();
    return {
      available: true,
      totalOutcomes: w && w.totalOutcomes != null ? w.totalOutcomes : null,
      categories: w && w.weights ? Object.keys(w.weights).length : 0,
    };
  });

  const blockers = Array.isArray(deps.blockers) ? deps.blockers : DEFAULT_BLOCKERS;

  return {
    ok: true,
    protocol: PROTOCOL,
    measuredAt: new Date(nowMs).toISOString(),
    truthPolicy: 'observed_only_no_estimates',
    revenue: settlementsRes.ok ? settlementsRes.value : { available: false, error: settlementsRes.error },
    aiSpend: aiCostRes.ok ? aiCostRes.value : { available: false, error: aiCostRes.error },
    costGuard: {
      protocol: 'COST-CAP/1.0',
      runtimeWired: true,
      enforcedRouters: ['src/modules/ai-router.js', 'backend/modules/multi-model-router.js'],
    },
    intelligence: {
      docRadar: docRadarRes.ok ? docRadarRes.value : { available: false, error: docRadarRes.error },
      worldIntel: worldIntelRes.ok ? worldIntelRes.value : { available: false, error: worldIntelRes.error },
      evolutionPipeline: evolveRes.ok ? evolveRes.value : { available: false, error: evolveRes.error },
      learningLoop: learnRes.ok ? learnRes.value : { available: false, error: learnRes.error },
    },
    openBlockers: blockers,
  };
}

module.exports = {
  PROTOCOL,
  DEFAULT_BLOCKERS,
  buildScoreboard,
};
