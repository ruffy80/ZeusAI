// =====================================================================
// OWNERSHIP: Acest fișier este proprietatea exclusivă a lui Vladoi Ionut
// Email: vladoi_ionut@yahoo.com
// BTC Address: bc1q4f7e66z87mdfj56kz0dj5hvcnpmh0qh4wuv22e
// Orice copiere, modificare sau distribuție neautorizată este interzisă.
// =====================================================================

// future-state-ai.js
// Deterministic capacity, cost-breakdown, scenario & multi-period projection model.
// No random draws or fabricated market forecasts.

'use strict';

function round2(n) {
  return Math.round(n * 100) / 100;
}

function finiteOr(val, fallback) {
  const n = Number(val);
  return Number.isFinite(n) ? n : fallback;
}

function clamp(val, min, max) {
  return Math.max(min, Math.min(max, val));
}

function computeScenario({ traffic, baseCost, scaling, fixedCost, variableCost, cacheHitRate, maxConcurrency }) {
  const ratio = Math.max(0, traffic / 100);
  const effectiveFixed = fixedCost !== null ? Math.max(0, fixedCost) : 0;
  const rawVariable = variableCost !== null ? Math.max(0, variableCost) * ratio : Math.max(0, baseCost) * ratio;
  const hitRate = clamp(cacheHitRate, 0, 0.98);
  const cacheSavings = rawVariable * hitRate;
  const effectiveVariable = rawVariable - cacheSavings;
  const totalCost = round2(effectiveFixed + effectiveVariable);
  const recommendedScaling = Math.max(0, Math.ceil(Math.max(0, scaling) * ratio));
  const headroomPct = maxConcurrency !== null && maxConcurrency > 0
    ? round2(((maxConcurrency - recommendedScaling) / maxConcurrency) * 100)
    : null;

  return {
    traffic: round2(traffic),
    projectedCost: totalCost,
    recommendedScaling,
    cacheSavings: round2(cacheSavings),
    headroomPct,
  };
}

function simulate(params = {}) {
  const traffic = finiteOr(params.traffic, 100);
  const cost = finiteOr(params.cost, 0);
  const scaling = finiteOr(params.scaling, 1);

  const hasBreakdown = params.fixedCost !== undefined || params.variableCost !== undefined || params.cacheHitRate !== undefined;
  const fixedCost = params.fixedCost !== undefined ? Math.max(0, finiteOr(params.fixedCost, 0)) : null;
  const variableCost = params.variableCost !== undefined ? Math.max(0, finiteOr(params.variableCost, 0)) : null;
  const cacheHitRate = params.cacheHitRate !== undefined ? clamp(finiteOr(params.cacheHitRate, 0), 0, 0.98) : 0;
  const maxConcurrency = params.maxConcurrency !== undefined ? Math.max(1, finiteOr(params.maxConcurrency, 1)) : null;
  const unitPriceUsd = params.unitPriceUsd !== undefined ? Math.max(0, finiteOr(params.unitPriceUsd, 0)) : null;
  const conversionRate = params.conversionRate !== undefined ? clamp(finiteOr(params.conversionRate, 0), 0, 1) : null;

  // Preserve exact backward-compatible formula when only { traffic, cost, scaling } are passed.
  const ratio = traffic / 100;
  const rawVariable = variableCost !== null ? variableCost * ratio : cost * ratio;
  const cacheSavings = rawVariable * cacheHitRate;
  const effectiveVariable = rawVariable - cacheSavings;
  const effectiveFixed = fixedCost !== null ? fixedCost : 0;
  const projectedCost = hasBreakdown
    ? round2(effectiveFixed + effectiveVariable)
    : cost * ratio;
  const recommendedScaling = Math.ceil(scaling * ratio);

  const headroomPct = maxConcurrency !== null
    ? round2(((maxConcurrency - recommendedScaling) / maxConcurrency) * 100)
    : null;

  let projectedRevenueUsd = null;
  let projectedNetUsd = null;
  let breakEvenTraffic = null;
  if (unitPriceUsd !== null && conversionRate !== null && unitPriceUsd > 0 && conversionRate > 0) {
    projectedRevenueUsd = round2(traffic * conversionRate * unitPriceUsd);
    projectedNetUsd = round2(projectedRevenueUsd - projectedCost);
    const revPerTrafficUnit = conversionRate * unitPriceUsd;
    const varCostPerTrafficUnit = (variableCost !== null ? variableCost : cost) * (1 - cacheHitRate) / 100;
    const contributionMargin = revPerTrafficUnit - varCostPerTrafficUnit;
    if (contributionMargin > 0) {
      breakEvenTraffic = effectiveFixed > 0
        ? round2(effectiveFixed / contributionMargin)
        : 0;
    }
  }

  const advice = [];
  if (projectedCost > 1000) {
    advice.push('Optimizează AI cache și scaling pentru costuri mari anticipate.');
  }
  if (recommendedScaling > 8) {
    advice.push('Pregătește infrastructura pentru scaling peste 8 procese.');
  }
  if (headroomPct !== null && headroomPct < 20) {
    advice.push(`Headroom critic (${headroomPct}%): crește maxConcurrency sau activează throttling.`);
  }
  if (projectedNetUsd !== null && projectedNetUsd < 0) {
    advice.push('Marjă negativă la traficul simulat: crește cacheHitRate, prețul unitar sau conversia.');
  }
  if (advice.length === 0) {
    advice.push('Sistemul este pregătit pentru creștere.');
  }

  const baseArgs = { baseCost: cost, scaling, fixedCost, variableCost, cacheHitRate, maxConcurrency };
  const scenarios = {
    conservative: computeScenario({ ...baseArgs, traffic: traffic * 0.7 }),
    base: computeScenario({ ...baseArgs, traffic }),
    aggressive: computeScenario({ ...baseArgs, traffic: traffic * 1.5 }),
  };

  return {
    projectedCost,
    recommendedScaling,
    advice,
    costBreakdown: {
      fixedCost: round2(effectiveFixed),
      variableCostBeforeCache: round2(rawVariable),
      cacheSavings: round2(cacheSavings),
      effectiveVariableCost: round2(effectiveVariable),
      projectedTotalCost: round2(projectedCost),
    },
    scenarios,
    headroomPct,
    projectedRevenueUsd,
    projectedNetUsd,
    breakEvenTraffic,
    method: 'deterministic-capacity-and-economics-model',
    inventsForecasts: false,
  };
}

function simulateMultiPeriod({
  traffic = 100,
  cost = 10,
  scaling = 1,
  months = 6,
  growthCurve = 'linear',
  monthlyGrowthPct = 15,
  fixedCost,
  variableCost,
  cacheHitRate,
  maxConcurrency,
  unitPriceUsd,
  conversionRate,
} = {}) {
  const n = Math.max(1, Math.min(60, Math.floor(finiteOr(months, 6))));
  const g = finiteOr(monthlyGrowthPct, 0) / 100;
  const curve = growthCurve === 'compound' ? 'compound' : 'linear';
  const periods = [];
  let cumulativeCost = 0;
  let peakCost = 0;
  let peakScaling = 0;

  for (let m = 1; m <= n; m += 1) {
    const stepTraffic = curve === 'compound'
      ? traffic * ((1 + g) ** (m - 1))
      : traffic * (1 + g * (m - 1));
    const res = simulate({
      traffic: round2(stepTraffic),
      cost,
      scaling,
      fixedCost,
      variableCost,
      cacheHitRate,
      maxConcurrency,
      unitPriceUsd,
      conversionRate,
    });
    cumulativeCost += res.projectedCost;
    if (res.projectedCost > peakCost) peakCost = res.projectedCost;
    if (res.recommendedScaling > peakScaling) peakScaling = res.recommendedScaling;
    periods.push({
      month: m,
      traffic: round2(stepTraffic),
      projectedCost: round2(res.projectedCost),
      recommendedScaling: res.recommendedScaling,
      headroomPct: res.headroomPct,
      projectedRevenueUsd: res.projectedRevenueUsd,
      projectedNetUsd: res.projectedNetUsd,
    });
  }

  return {
    ok: true,
    months: n,
    growthCurve: curve,
    monthlyGrowthPct: finiteOr(monthlyGrowthPct, 0),
    cumulativeCost: round2(cumulativeCost),
    peakCost: round2(peakCost),
    peakScaling,
    periods,
    method: 'deterministic-capacity-and-economics-model',
    inventsForecasts: false,
  };
}

function getStatus() {
  return {
    ok: true,
    name: 'future-state-ai',
    method: 'deterministic-capacity-and-economics-model',
    inventsForecasts: false,
    capabilities: ['single-point-simulation', 'cost-breakdown', 'cache-savings', 'scenario-matrix', 'break-even', 'multi-period-projection'],
  };
}

module.exports = { simulate, simulateMultiPeriod, getStatus, name: 'future-state-ai' };
