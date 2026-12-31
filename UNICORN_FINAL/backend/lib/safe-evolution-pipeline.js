'use strict';

/**
 * EVOLVE-PIPE/1.0 — Unified PR-Gated Safe Self-Innovation & Self-Improvement Pipeline.
 *
 * Connects all real measured signal sources across ZeusAI into one deterministic,
 * deduplicated, risk-classified, outcome-learning evolution queue:
 *   1. SAOS/1.0 source patch proposals   (data/patches/*.json)
 *   2. LOOPGUARD-XRAY/1.0 / BRIDGE/1.0   (inbox.jsonl / queue.jsonl event_loop_lag)
 *   3. ZEUS-LEARN/1.0 underperformers    (outcomes.jsonl: total >= 3 && weight < 0.75)
 *   4. COST-CAP/1.0 / EVIDENCE-CATALOG   (LLM SKUs gated until runtime cap ships)
 *
 * Hard safety contract (non-negotiable):
 *   - ZERO source-code mutation on disk (DISABLE_SELF_MUTATION=1 strictly honored).
 *   - ZERO automatic git push / deploy from the runtime process.
 *   - Any path touching secrets/.env/auth/keys/wallets/payouts is marked
 *     `owner_only_blocked` and excluded from PR automation.
 *   - Source changes (`backend/`, `src/`, `scripts/`, `.github/`) are emitted as
 *     structured `pr_required` PR Specs (tested via CI -> canary 3100 -> sentinel).
 *   - Pure on require(): zero timers, zero network I/O, zero disk writes on import.
 *
 * Outcome-learning feedback loop:
 *   - recordProposalVerdict({ category, fingerprint, outcome }) tracks merged /
 *     rejected / reverted / no_effect verdicts and computes Bayesian-smoothed
 *     categoryTrustWeight clamped strictly to [0.5, 1.5] so the pipeline learns
 *     which proposal classes actually help over time.
 */

const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const PROTOCOL = 'EVOLVE-PIPE/1.0';
const MAX_QUEUE_ITEMS = 50;
const MAX_VERDICTS = 1000;
const TRUST_MIN = 0.5;
const TRUST_MAX = 1.5;

const OWNER_ONLY_RE = /(?:^|\/)(?:\.env(?:\.|$)|secrets?|credentials?|keys?|wallets?|btc-wallet|payouts?|auth|oauth|session|tokens?|id_rsa|\.pem$)/i;
const SOURCE_PATH_RE = /^(?:UNICORN_FINAL\/)?(?:backend|src|scripts|\.github|modules)\//i;

const BASE_SCORE_BY_CATEGORY = Object.freeze({
  event_loop_lag: 85,
  cost_cap_gate: 72,
  saos_patch_proposal: 68,
  learning_regression: 76,
  world_intel: 74,
});

function _dataRoot(override) {
  if (override) return override;
  if (process.env.EVOLVE_PIPE_DIR) return process.env.EVOLVE_PIPE_DIR;
  return path.join(process.env.UNICORN_COMMERCE_DIR || path.resolve(__dirname, '..', '..', 'data'), 'evolution');
}

function _patchDir(override) {
  if (override) return override;
  if (process.env.SAFE_PATCH_DIR) return process.env.SAFE_PATCH_DIR;
  return path.resolve(__dirname, '..', '..', 'data', 'patches');
}

function _bridgeDir(override) {
  if (override) return override;
  if (process.env.RESIDENT_BRIDGE_DIR) return process.env.RESIDENT_BRIDGE_DIR;
  return path.resolve(__dirname, '..', '..', 'data', 'bridge');
}

function _fingerprint(category, targetPath, title) {
  return crypto
    .createHash('sha256')
    .update(`${category}|${String(targetPath || '').toLowerCase()}|${String(title || '').toLowerCase().trim()}`)
    .digest('hex')
    .slice(0, 16);
}

function classifyPathSafety(targetPaths) {
  const paths = (Array.isArray(targetPaths) ? targetPaths : [targetPaths])
    .map((p) => String(p || '').replace(/\\/g, '/').trim())
    .filter(Boolean);
  if (paths.length === 0) return { safetyClass: 'pr_required', reason: 'unspecified_target_defaults_to_pr_review' };
  for (const p of paths) {
    if (p.includes('..') || OWNER_ONLY_RE.test(p)) {
      return { safetyClass: 'owner_only_blocked', reason: `sensitive_path:${p}` };
    }
  }
  if (paths.some((p) => SOURCE_PATH_RE.test(p))) {
    return { safetyClass: 'pr_required', reason: 'source_code_requires_ci_pr_and_canary' };
  }
  return { safetyClass: 'artifact_safe', reason: 'data_docs_catalog_scope' };
}

function _readJsonSafe(file) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch (_) {
    return null;
  }
}

function _readJsonlTailSafe(file, maxLines = 400) {
  try {
    if (!fs.existsSync(file)) return [];
    const lines = fs.readFileSync(file, 'utf8').split('\n').filter(Boolean);
    const slice = lines.slice(-maxLines);
    const out = [];
    for (const line of slice) {
      try {
        const obj = JSON.parse(line);
        if (obj && typeof obj === 'object') out.push(obj);
      } catch (_) { /* skip corrupt line */ }
    }
    return out;
  } catch (_) {
    return [];
  }
}

function _verdictsFile(dir) {
  return path.join(_dataRoot(dir), 'pipeline-verdicts.jsonl');
}

function _queueFile(dir) {
  return path.join(_dataRoot(dir), 'pipeline-queue.json');
}

/**
 * Record an evolution verdict so future scoring learns which categories help.
 * outcome: 'merged' | 'rejected' | 'reverted' | 'no_effect'
 */
function recordProposalVerdict(entry, opts = {}) {
  const e = entry && typeof entry === 'object' ? entry : {};
  const category = String(e.category || '').trim();
  const outcome = String(e.outcome || '').trim();
  const validOutcomes = new Set(['merged', 'rejected', 'reverted', 'no_effect']);
  if (!category || !validOutcomes.has(outcome)) {
    return { ok: false, error: 'invalid_verdict' };
  }
  const row = {
    protocol: PROTOCOL,
    at: new Date().toISOString(),
    category,
    fingerprint: e.fingerprint ? String(e.fingerprint).slice(0, 32) : null,
    outcome,
    note: e.note ? String(e.note).slice(0, 200) : null,
  };
  if (opts.persist === false) return { ok: true, row, persisted: false };
  try {
    const dir = _dataRoot(opts.pipeDir);
    fs.mkdirSync(dir, { recursive: true });
    const file = _verdictsFile(opts.pipeDir);
    fs.appendFileSync(file, JSON.stringify(row) + '\n', 'utf8');
    const st = fs.statSync(file);
    if (st.size > MAX_VERDICTS * 240) {
      const lines = fs.readFileSync(file, 'utf8').split('\n').filter(Boolean);
      if (lines.length > MAX_VERDICTS) {
        const tmp = file + '.tmp';
        fs.writeFileSync(tmp, lines.slice(-MAX_VERDICTS).join('\n') + '\n', 'utf8');
        fs.renameSync(tmp, file);
      }
    }
    return { ok: true, row, persisted: true };
  } catch (err) {
    return { ok: false, error: String((err && err.message) || err) };
  }
}

function readVerdicts(opts = {}) {
  return _readJsonlTailSafe(_verdictsFile(opts.pipeDir), MAX_VERDICTS);
}

/**
 * Bayesian-smoothed trust weight per proposal category, clamped [0.5, 1.5].
 * Prior: alpha=2, beta=2 (center 1.0 with zero observations).
 */
function computeCategoryTrust(verdicts) {
  const buckets = {};
  for (const v of Array.isArray(verdicts) ? verdicts : []) {
    if (!v || !v.category) continue;
    const cat = String(v.category);
    if (!buckets[cat]) buckets[cat] = { wins: 0, losses: 0, total: 0 };
    buckets[cat].total += 1;
    if (v.outcome === 'merged') buckets[cat].wins += 1;
    else if (v.outcome === 'rejected' || v.outcome === 'reverted') buckets[cat].losses += 1;
  }
  const out = {};
  for (const [cat, b] of Object.entries(buckets)) {
    const posterior = (2 + b.wins) / (4 + b.total);
    const weight = Math.max(TRUST_MIN, Math.min(TRUST_MAX, Math.round(posterior * 2 * 1000) / 1000));
    out[cat] = { weight, wins: b.wins, losses: b.losses, total: b.total };
  }
  return out;
}

function _collectSaosPatches(opts) {
  const items = [];
  if (Array.isArray(opts.saosPatches)) {
    for (const p of opts.saosPatches) if (p && typeof p === 'object') items.push(p);
  } else {
    const dir = _patchDir(opts.patchDir);
    try {
      if (fs.existsSync(dir)) {
        const files = fs.readdirSync(dir).filter((f) => f.endsWith('.json')).slice(-80);
        for (const f of files) {
          const parsed = _readJsonSafe(path.join(dir, f));
          if (parsed && parsed.applied !== true) items.push(parsed);
        }
      }
    } catch (_) { /* fail-soft */ }
  }
  return items.map((p) => {
    const targetPaths = Array.isArray(p.targetPaths) ? p.targetPaths : (p.targetPath ? [p.targetPath] : []);
    return {
      category: 'saos_patch_proposal',
      source: 'SAOS/1.0',
      title: String(p.title || p.id || 'SAOS patch proposal').slice(0, 140),
      detail: String(p.description || p.reason || '').slice(0, 280),
      targetPaths,
      evidenceCount: 1,
      severityBoost: targetPaths.some((t) => /sovereign-commerce|pricing-floors|payment/i.test(String(t))) ? 12 : 0,
      hint: 'Convert into an isolated PR with unit tests; never apply directly on VPS.',
      seenAt: p.proposedAt || null,
    };
  });
}

function _collectBridgeLagEvents(opts) {
  const raw = Array.isArray(opts.bridgeEvents)
    ? opts.bridgeEvents
    : [
      ..._readJsonlTailSafe(path.join(_bridgeDir(opts.bridgeDir), 'inbox.jsonl'), 200),
      ..._readJsonlTailSafe(path.join(_bridgeDir(opts.bridgeDir), 'queue.jsonl'), 200),
    ];

  const grouped = new Map();
  for (const ev of raw) {
    if (!ev || typeof ev !== 'object') continue;
    const type = String(ev.type || ev.kind || '');
    if (type !== 'event_loop_lag') continue;
    const frame = String((ev.topSuspect && ev.topSuspect.frame) || ev.culprit || ev.frame || 'cpu_or_external_wait').slice(0, 160);
    const prev = grouped.get(frame) || { count: 0, maxLagMs: 0, hint: '', lastAt: null };
    prev.count += 1;
    const lag = Number(ev.lagP95Ms || ev.lagMs || ev.maxLagMs || 0);
    if (lag > prev.maxLagMs) prev.maxLagMs = lag;
    if (ev.hint) prev.hint = String(ev.hint).slice(0, 240);
    if (ev.ts || ev.at) prev.lastAt = String(ev.ts || ev.at);
    grouped.set(frame, prev);
  }

  const out = [];
  for (const [frame, g] of grouped.entries()) {
    const isFile = /\.js(?::\d+)?/i.test(frame);
    out.push({
      category: 'event_loop_lag',
      source: 'LOOPGUARD-XRAY/1.0',
      title: `Eliminate event-loop stall at ${frame}`,
      detail: `Observed ${g.count} lag event(s), max ${Math.round(g.maxLagMs)}ms.`,
      targetPaths: isFile ? [frame.split(':')[0]] : ['UNICORN_FINAL/backend/'],
      evidenceCount: g.count,
      severityBoost: g.maxLagMs >= 1000 ? 14 : (g.maxLagMs >= 400 ? 8 : 0),
      hint: g.hint || 'Profile synchronous fs/JSON work and replace with cached or async bounded I/O.',
      seenAt: g.lastAt,
    });
  }
  return out;
}

function _collectLearningRegressions(opts) {
  let weights = opts.learningWeights && typeof opts.learningWeights === 'object' ? opts.learningWeights : null;
  if (!weights) {
    try {
      const zl = require('../../src/commerce/zeusai-learning-loop');
      weights = zl.computeWeights(zl.readOutcomes());
    } catch (_) {
      weights = {};
    }
  }
  const out = [];
  for (const [key, stat] of Object.entries(weights || {})) {
    if (!stat || Number(stat.total) < 3 || Number(stat.weight) >= 0.75) continue;
    const [gapId, serviceId] = key.split('::');
    out.push({
      category: 'learning_regression',
      source: 'ZEUS-LEARN/1.0',
      title: `Review underperforming mapping ${gapId} -> ${serviceId}`,
      detail: `Measured Bayesian weight ${stat.weight} (${stat.wins} wins / ${stat.losses} losses across ${stat.total} events).`,
      targetPaths: ['UNICORN_FINAL/src/commerce/evidence-catalog.js'],
      evidenceCount: Number(stat.total),
      severityBoost: Number(stat.weight) <= 0.6 ? 12 : 6,
      hint: 'Inspect whether copy, fix artefact, or SKU trigger mismatch caused repeated negative outcomes.',
      seenAt: null,
    });
  }
  return out;
}

function _collectCostCapBacklog(opts) {
  let rules = Array.isArray(opts.evidenceRules) ? opts.evidenceRules : null;
  if (!rules) {
    try {
      rules = require('../../src/commerce/evidence-catalog').EVIDENCE_RULES || [];
    } catch (_) {
      rules = [];
    }
  }
  const out = [];
  for (const r of rules) {
    if (!r || !r.usesLlm || r.costCapEnforced) continue;
    out.push({
      category: 'cost_cap_gate',
      source: 'COST-CAP/1.0',
      title: `Wire COST-CAP/1.0 runtime guard before unlocking ${r.serviceId}`,
      detail: `SKU uses LLM and stays fail-closed gated off until subscriber-cost-guard enforces <= ${Math.round((r.variableCostCapRatio || 0.4) * 100)}% of net@floor.`,
      targetPaths: ['UNICORN_FINAL/src/commerce/subscriber-cost-guard.js', 'UNICORN_FINAL/src/commerce/evidence-catalog.js'],
      evidenceCount: 1,
      severityBoost: 0,
      hint: 'Call checkSubscriberBudget() before each LLM call and degrade to deterministic_only on overrun.',
      seenAt: null,
    });
  }
  return out;
}

function _collectWorldIntel(opts) {
  try {
    const wib = require('./world-intel-bus');
    const signals = Array.isArray(opts.worldSignals)
      ? opts.worldSignals
      : wib.collectFromRepoSources({ dir: opts.worldIntelDir });
    return wib.toEvolutionSignals(signals);
  } catch (_) {
    return [];
  }
}

/**
 * Pure builder: returns deduplicated, safety-classified, trust-weighted evolution queue.
 */
function buildEvolutionQueue(opts = {}) {
  const verdicts = Array.isArray(opts.verdicts) ? opts.verdicts : readVerdicts(opts);
  const categoryTrust = computeCategoryTrust(verdicts);

  const raw = [
    ..._collectSaosPatches(opts),
    ..._collectBridgeLagEvents(opts),
    ..._collectLearningRegressions(opts),
    ..._collectCostCapBacklog(opts),
    ..._collectWorldIntel(opts),
  ];

  const byFp = new Map();
  for (const item of raw) {
    const primaryPath = (item.targetPaths && item.targetPaths[0]) || '';
    const fp = _fingerprint(item.category, primaryPath, item.title);
    const existing = byFp.get(fp);
    if (existing) {
      existing.evidenceCount += item.evidenceCount;
      continue;
    }
    const safety = classifyPathSafety(item.targetPaths);
    const trustObj = categoryTrust[item.category];
    const trustWeight = trustObj ? trustObj.weight : 1.0;
    const base = BASE_SCORE_BY_CATEGORY[item.category] || 50;
    const evidenceBoost = Math.min(10, Math.max(0, item.evidenceCount - 1) * 2);
    const rawScore = (base + (item.severityBoost || 0) + evidenceBoost) * trustWeight;
    const priorityScore = Math.max(0, Math.min(100, Math.round(rawScore)));

    byFp.set(fp, {
      fingerprint: fp,
      category: item.category,
      source: item.source,
      title: item.title,
      detail: item.detail,
      targetPaths: item.targetPaths,
      evidenceCount: item.evidenceCount,
      hint: item.hint,
      seenAt: item.seenAt,
      safetyClass: safety.safetyClass,
      safetyReason: safety.reason,
      trustWeight,
      priorityScore,
      prSpec: safety.safetyClass === 'owner_only_blocked' ? null : renderPrSpec({
        fingerprint: fp,
        source: item.source,
        category: item.category,
        title: item.title,
        detail: item.detail,
        targetPaths: item.targetPaths,
        hint: item.hint,
      }),
    });
  }

  const all = Array.from(byFp.values())
    .sort((a, b) => (b.priorityScore - a.priorityScore) || (b.evidenceCount - a.evidenceCount));
  const blockedOwnerOnly = all.filter((x) => x.safetyClass === 'owner_only_blocked');
  const actionable = all.filter((x) => x.safetyClass !== 'owner_only_blocked').slice(0, MAX_QUEUE_ITEMS);

  return {
    ok: true,
    protocol: PROTOCOL,
    generatedAt: new Date().toISOString(),
    mutatesSource: false,
    disableSelfMutation: true,
    inventsGmv: false,
    pipeline: ['signals', 'evolve-pipe-queue', 'isolated-pr', 'ci-438-tests-and-guards', 'canary-3100-and-sentinel'],
    totalSignals: raw.length,
    totalQueued: actionable.length,
    blockedOwnerOnlyCount: blockedOwnerOnly.length,
    categoryTrust,
    topProposals: actionable,
    blockedOwnerOnly,
  };
}

function renderPrSpec(item) {
  const safeSlug = String(item.title || 'evolution')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 42) || 'item';
  return {
    branch: `agent/evolve/${safeSlug}-${String(item.fingerprint || '').slice(0, 6)}`,
    title: `chore(evolve): ${String(item.title || 'safe evolution').slice(0, 72)}`,
    body: [
      `## Measured Trigger (${item.source})`,
      item.detail || '',
      '',
      `## Target Paths`,
      ...(item.targetPaths || []).map((p) => `- \`${p}\``),
      '',
      `## Recommended Fix`,
      item.hint || 'Apply minimal tested fix inside an isolated PR.',
      '',
      `## Safety Gate`,
      '- Must pass full CI (`eslint`, chained unit tests, `pricing-floors`, `llms-honesty-gate`).',
      '- Promoted via `deploy-atomic-forward.sh` canary (port 3100) + `zeus-deploy-sentinel.sh`.',
      '- `DISABLE_SELF_MUTATION=1` remains enforced.',
    ].join('\n'),
  };
}

/**
 * Safe cycle invoked by SECOS/1.0: reads signals, writes queue JSON strictly
 * under data/evolution/pipeline-queue.json (never mutates source code).
 */
function runCycle(opts = {}) {
  const queue = buildEvolutionQueue(opts);
  if (opts.persist === false) return queue;
  try {
    const dir = _dataRoot(opts.pipeDir);
    fs.mkdirSync(dir, { recursive: true });
    const file = _queueFile(opts.pipeDir);
    const tmp = file + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(queue, null, 2) + '\n', 'utf8');
    fs.renameSync(tmp, file);
    return { ...queue, persisted: true, queuePath: file };
  } catch (err) {
    return { ...queue, persisted: false, persistError: String((err && err.message) || err) };
  }
}

module.exports = {
  PROTOCOL,
  MAX_QUEUE_ITEMS,
  TRUST_MIN,
  TRUST_MAX,
  classifyPathSafety,
  recordProposalVerdict,
  readVerdicts,
  computeCategoryTrust,
  buildEvolutionQueue,
  renderPrSpec,
  runCycle,
};
