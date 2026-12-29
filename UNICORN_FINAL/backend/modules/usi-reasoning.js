'use strict';

/**
 * usi-reasoning — deterministic ranking, comparison, and deduplication of caller options.
 * Supports:
 *   1. Backward-compatible string length ranking when called as rank(['a', 'longer']).
 *   2. Keyword relevance scoring when opts.goal is supplied.
 *   3. Multi-criteria numeric scoring when options are objects and/or opts.weights is supplied.
 * No random draw, no invented probabilities, no fabricated certainty.
 */

const STOPWORDS = new Set([
  'the', 'and', 'for', 'with', 'that', 'this', 'from', 'into', 'your', 'our', 'are', 'was',
  'sau', 'si', 'și', 'pentru', 'care', 'din', 'cu', 'la', 'pe', 'de', 'in', 'în', 'un', 'una',
]);

const DEFAULT_PENALTY_KEYS = new Set([
  'cost', 'price', 'risk', 'latency', 'error', 'errors', 'blastRadius', 'complexity', 'effort',
]);

function round4(n) {
  return Math.round(n * 10000) / 10000;
}

function tokenize(str) {
  return String(str || '')
    .toLowerCase()
    .split(/[^a-z0-9ăâîșț]+/i)
    .filter((tok) => tok.length >= 2 && !STOPWORDS.has(tok));
}

function extractText(item) {
  if (item === null || item === undefined) return '';
  if (typeof item === 'string' || typeof item === 'number' || typeof item === 'boolean') {
    return String(item);
  }
  if (typeof item === 'object') {
    return String(item.text || item.label || item.name || item.title || JSON.stringify(item));
  }
  return String(item);
}

function scoreOption(rawItem, index, opts = {}) {
  const text = extractText(rawItem);
  const breakdown = {};
  let mode = 'length-rank';
  let score = 0;

  const isObj = rawItem !== null && typeof rawItem === 'object' && !Array.isArray(rawItem);
  const hasWeights = opts.weights && typeof opts.weights === 'object' && Object.keys(opts.weights).length > 0;
  const hasGoal = typeof opts.goal === 'string' && opts.goal.trim().length > 0;
  const goalTokens = hasGoal ? new Set(tokenize(opts.goal)) : null;

  if (isObj) {
    const metricKeys = hasWeights
      ? Object.keys(opts.weights)
      : Object.keys(rawItem).filter((k) => typeof rawItem[k] === 'number' && Number.isFinite(rawItem[k]));

    if (metricKeys.length > 0) {
      mode = 'multi-criteria';
      for (const key of metricKeys) {
        const val = Number(rawItem[key]);
        if (!Number.isFinite(val)) continue;
        const defaultWeight = DEFAULT_PENALTY_KEYS.has(key) ? -1 : 1;
        const weight = hasWeights ? Number(opts.weights[key]) : defaultWeight;
        if (!Number.isFinite(weight)) continue;
        const contribution = round4(val * weight);
        breakdown[key] = contribution;
        score += contribution;
      }
    }
  }

  if (hasGoal && goalTokens.size > 0) {
    const itemTokens = new Set(tokenize(text));
    let overlap = 0;
    for (const tok of goalTokens) {
      if (itemTokens.has(tok)) overlap += 1;
    }
    const relevance = round4((overlap / goalTokens.size) * 10);
    breakdown.goalRelevance = relevance;
    score += relevance;
    mode = mode === 'multi-criteria' ? 'multi-criteria+goal' : 'goal-relevance';
  }

  if (mode === 'length-rank') {
    score = text.length;
    breakdown.textLength = score;
  } else if (mode === 'goal-relevance') {
    // Minor deterministic tie-break by information richness without overriding relevance.
    const lengthTie = round4(Math.min(text.length, 500) * 0.0001);
    breakdown.lengthTieBreak = lengthTie;
    score += lengthTie;
  }

  return {
    text,
    score: round4(score),
    index,
    mode,
    ...(opts.includeBreakdown ? { breakdown } : {}),
    ...(isObj ? { breakdown } : {}),
  };
}

function rank(options, opts = {}) {
  const list = Array.isArray(options) ? options : [];
  const safeOpts = opts && typeof opts === 'object' ? opts : {};
  const scored = list.map((item, index) => scoreOption(item, index, safeOpts));
  const method = scored.length > 0 ? scored[0].mode : (safeOpts.goal ? 'goal-relevance' : 'length-rank');

  scored.sort((a, b) => (b.score - a.score) || (a.index - b.index));
  const ranked = scored.map((entry) => {
    const out = { text: entry.text, score: entry.score, index: entry.index };
    if (safeOpts.includeBreakdown || (list[entry.index] && typeof list[entry.index] === 'object')) {
      out.breakdown = entry.breakdown;
    }
    return out;
  });

  return {
    ok: true,
    method,
    inventsCertainty: false,
    count: ranked.length,
    ranked,
  };
}

function compare(optionA, optionB, opts = {}) {
  const res = rank([optionA, optionB], { ...(opts || {}), includeBreakdown: true });
  const winner = res.ranked[0];
  const loser = res.ranked[1];
  return {
    ok: true,
    method: res.method,
    inventsCertainty: false,
    winner,
    loser,
    tie: winner.score === loser.score,
    delta: round4(winner.score - loser.score),
  };
}

function deduplicate(options) {
  const list = Array.isArray(options) ? options : [];
  const seen = new Set();
  const unique = [];
  for (const item of list) {
    const key = extractText(item).trim().toLowerCase();
    if (!key || seen.has(key)) continue;
    seen.add(key);
    unique.push(item);
  }
  return {
    ok: true,
    originalCount: list.length,
    uniqueCount: unique.length,
    removedCount: list.length - unique.length,
    items: unique,
    inventsCertainty: false,
  };
}

function getStatus() {
  return {
    ok: true,
    name: 'usi-reasoning',
    method: 'deterministic-multi-criteria-with-length-fallback',
    inventsCertainty: false,
    capabilities: ['length-rank-compat', 'goal-relevance-rank', 'multi-criteria-weighted-rank', 'pairwise-compare', 'deduplicate'],
  };
}

module.exports = { rank, compare, deduplicate, getStatus, name: 'usi-reasoning' };
