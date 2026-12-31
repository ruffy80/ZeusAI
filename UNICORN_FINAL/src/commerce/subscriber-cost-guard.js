'use strict';

/**
 * COST-CAP/1.0 — Per-Subscriber Fail-Closed Variable-Cost Guard (#1469 Decision 2).
 *
 * Prevents any LLM-backed subscription SKU (e.g. instant-content-autopilot,
 * instant-citation-monitor-starter, instant-hosted-agent-starter) from
 * silently burning past its margin floor.
 *
 * Rule (agreed with Finch on #1469):
 *   - Hard monthly cap per subscriber = 40% of net@floor (via pricing-floors.js).
 *   - Spend is sourced from backend/modules/ai-cost-ledger.js using canonical
 *     task key `sub:<skuId>:<subscriberId>` (zero duplicate ledger).
 *   - Fail-closed: if spent + nextCallEst > cap, OR if the ledger is
 *     unavailable/unreadable, returns `{ allowed: false, mode: 'deterministic_only' }`
 *     — never silently overruns.
 */

const floors = require('./pricing-floors');

const PROTOCOL = 'COST-CAP/1.0';
const DEFAULT_RATIO = 0.4;
const DEFAULT_REFERRAL_PCT = 20;

function _cleanId(v) {
  return String(v || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9:._-]/g, '');
}

function taskKeyFor(skuId, subscriberId) {
  const sku = _cleanId(skuId);
  const sub = _cleanId(subscriberId);
  if (!sku || !sub) return '';
  return `sub:${sku}:${sub}`;
}

function _monthStartMs(nowMs) {
  const d = new Date(Number.isFinite(nowMs) ? nowMs : Date.now());
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1);
}

function _defaultLedger() {
  return require('../../backend/modules/ai-cost-ledger');
}

function capForSku(skuId, listPriceUsd, opts = {}) {
  const item = {
    id: skuId,
    billing: opts.billing || 'monthly',
    usesLlm: true,
  };
  return floors.variableCostCapFor(item, Number(listPriceUsd), {
    payoutPct: opts.payoutPct != null ? opts.payoutPct : DEFAULT_REFERRAL_PCT,
    ratio: opts.ratio != null ? opts.ratio : DEFAULT_RATIO,
  });
}

/**
 * Evaluate whether one subscriber's next LLM call is allowed inside the
 * hard per-subscriber monthly budget. Strictly fail-closed.
 */
function checkSubscriberBudget(input, injectedDeps) {
  const opts = input && typeof input === 'object' ? input : {};
  const deps = injectedDeps && typeof injectedDeps === 'object' ? injectedDeps : {};
  const taskKey = taskKeyFor(opts.skuId, opts.subscriberId);
  const listPriceUsd = Number(opts.listPriceUsd);
  const nextCallEstUsd = Math.max(0, Number(opts.nextCallEstUsd) || 0);
  const nowMs = Number.isFinite(opts.nowMs) ? opts.nowMs : Date.now();
  const sinceMs = _monthStartMs(nowMs);

  if (!taskKey || !Number.isFinite(listPriceUsd) || listPriceUsd <= 0) {
    return {
      protocol: PROTOCOL,
      allowed: false,
      mode: 'deterministic_only',
      taskKey,
      spentUsd: null,
      capUsd: 0,
      remainingUsd: 0,
      reason: 'invalid_budget_params',
    };
  }

  const cap = capForSku(opts.skuId, listPriceUsd, {
    billing: opts.billing || 'monthly',
    payoutPct: opts.payoutPct,
    ratio: opts.ratio,
  });

  let spentUsd;
  try {
    if (typeof deps.getMonthlySpendUsd === 'function') {
      spentUsd = Number(deps.getMonthlySpendUsd({
        skuId: opts.skuId,
        subscriberId: opts.subscriberId,
        taskKey,
        sinceMs,
        untilMs: nowMs,
      }));
    } else {
      const ledger = deps.ledger || _defaultLedger();
      const s = ledger.summary({ sinceMs, untilMs: nowMs });
      const row = s && s.byTask && s.byTask[taskKey];
      spentUsd = row ? Number(row.costUsd) : 0;
    }
  } catch (_) {
    return {
      protocol: PROTOCOL,
      allowed: false,
      mode: 'deterministic_only',
      taskKey,
      spentUsd: null,
      capUsd: cap.maxVariableCostUsd,
      remainingUsd: 0,
      reason: 'ledger_unavailable',
    };
  }

  if (!Number.isFinite(spentUsd) || spentUsd < 0) {
    return {
      protocol: PROTOCOL,
      allowed: false,
      mode: 'deterministic_only',
      taskKey,
      spentUsd: null,
      capUsd: cap.maxVariableCostUsd,
      remainingUsd: 0,
      reason: 'invalid_spend_reading',
    };
  }

  const projectedUsd = Math.round((spentUsd + nextCallEstUsd) * 1e6) / 1e6;
  const remainingUsd = Math.max(0, Math.round((cap.maxVariableCostUsd - spentUsd) * 1e6) / 1e6);
  const allowed = projectedUsd <= cap.maxVariableCostUsd;

  return {
    protocol: PROTOCOL,
    allowed,
    mode: allowed ? 'llm_allowed' : 'deterministic_only',
    taskKey,
    floorUsd: cap.floorUsd,
    netAtFloorUsd: cap.netAtFloorUsd,
    capUsd: cap.maxVariableCostUsd,
    spentUsd: Math.round(spentUsd * 1e6) / 1e6,
    nextCallEstUsd,
    remainingUsd,
    reason: allowed ? 'within_cap' : 'cap_exceeded',
  };
}

/** Record real subscriber LLM usage directly into ai-cost-ledger. */
function recordSubscriberUsage(entry, injectedDeps) {
  const opts = entry && typeof entry === 'object' ? entry : {};
  const deps = injectedDeps && typeof injectedDeps === 'object' ? injectedDeps : {};
  const taskKey = taskKeyFor(opts.skuId, opts.subscriberId);
  if (!taskKey) throw new Error('invalid_subscriber_task_key');
  const ledger = deps.ledger || _defaultLedger();
  return ledger.record({
    provider: opts.provider || 'unknown',
    model: opts.model || 'unknown',
    task: taskKey,
    tokens: opts.tokens || 0,
    costUsd: opts.costUsd,
    ts: opts.ts,
  });
}

module.exports = {
  PROTOCOL,
  DEFAULT_RATIO,
  DEFAULT_REFERRAL_PCT,
  taskKeyFor,
  capForSku,
  checkSubscriberBudget,
  recordSubscriberUsage,
};
