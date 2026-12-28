'use strict';

/**
 * WP-096: Repeated-sampling citation statistics (pure, zero side effects).
 *
 * Because AI Overviews and LLM answers vary run to run, one-shot citation
 * probes confuse sampling noise with real movement. Every probe samples at
 * least `minRuns` (default 3) runs and reports the hit distribution plus a
 * Wilson 95% confidence interval.
 */

const DEFAULT_MIN_RUNS = 3;
const Z_95 = 1.959963984540054;

function wilsonInterval95(hits, runs) {
  if (!(runs > 0)) return { low: null, high: null };
  const p = hits / runs;
  const z2 = Z_95 * Z_95;
  const denom = 1 + z2 / runs;
  const center = (p + z2 / (2 * runs)) / denom;
  const margin = (Z_95 * Math.sqrt((p * (1 - p) + z2 / (4 * runs)) / runs)) / denom;
  return {
    low: Number(Math.max(0, center - margin).toFixed(4)),
    high: Number(Math.min(1, center + margin).toFixed(4)),
  };
}

function summarizeSamples(samples, opts = {}) {
  const minRuns = Math.max(1, Number(opts.minRuns) || DEFAULT_MIN_RUNS);
  const rows = Array.isArray(samples) ? samples : [];
  const runs = rows.length;
  const hits = rows.filter((r) => Boolean(r && r.hit)).length;
  const misses = runs - hits;
  const hitRate = runs > 0 ? Number((hits / runs).toFixed(4)) : null;
  const ci95 = wilsonInterval95(hits, runs);

  let consistency = 'insufficient_runs';
  if (runs >= minRuns) {
    if (hits === runs) consistency = 'always_cited';
    else if (hits === 0) consistency = 'never_cited';
    else consistency = 'intermittent';
  }

  return {
    protocol: 'zeusai-citation-sampler/1.0',
    minRuns,
    runs,
    hits,
    misses,
    hitRate,
    ci95,
    consistency,
    distribution: `${hits}/${runs}`,
    sufficient: runs >= minRuns,
    note: runs < minRuns
      ? `Only ${runs} run(s) recorded — need at least ${minRuns} runs before reporting citation consistency.`
      : `Observed ${hits}/${runs} hits (${Math.round(hitRate * 100)}%, 95% Wilson CI ${Math.round(ci95.low * 100)}%–${Math.round(ci95.high * 100)}%).`,
  };
}

function compareDistributions(beforeSamples, afterSamples, opts = {}) {
  const before = summarizeSamples(beforeSamples, opts);
  const after = summarizeSamples(afterSamples, opts);
  if (!before.sufficient || !after.sufficient) {
    return { status: 'insufficient_samples', before, after, deltaHitRate: null };
  }
  const deltaHitRate = Number((after.hitRate - before.hitRate).toFixed(4));
  let status = 'no_significant_change';
  if (after.ci95.low > before.ci95.high) status = 'improved';
  else if (after.ci95.high < before.ci95.low) status = 'regressed';
  return { status, before, after, deltaHitRate };
}

module.exports = {
  DEFAULT_MIN_RUNS,
  wilsonInterval95,
  summarizeSamples,
  compareDistributions,
};
