'use strict';

/**
 * Earn-Then-Lease — ETL/1.0
 *
 * The public model catalog can be read with no key. A priced row becomes
 * callable only after confirmed customer cash exists, and only inside the
 * share of that cash the cost ledger has not already spent.
 *
 * The earned cap uses current UTC month settlements net of estimated
 * payment fees and affiliate liabilities. The same month of AI spend is
 * then subtracted once. Lifetime receipts cannot reopen the next month.
 *
 * inventsProfit stays false. setProbes() is for tests; production never
 * treats a probe as revenue.
 */

const { readSettlementLedger } = require('../lib/settlements');
const PROTOCOL = 'ETL/1.0';
const FREE_FALLBACK = 'mistralai/mistral-7b-instruct:free';

const probes = {
  confirmed: null,
  spentUsd: null,
};

function setProbes(next) {
  if (process.env.NODE_ENV !== 'test') return;
  const n = next || {};
  probes.confirmed = n.confirmed || null;
  probes.spentUsd = Number.isFinite(n.spentUsd) ? n.spentUsd : null;
}

function clearProbes() {
  probes.confirmed = null;
  probes.spentUsd = null;
}

function profitFraction() {
  const n = Number(process.env.MODEL_LEASE_PROFIT_FRACTION);
  if (Number.isFinite(n) && n >= 0 && n <= 1) return n;
  return 0.25;
}

function ownerCapUsd() {
  const n = Number(process.env.MODEL_LEASE_MAX_PROMPT_USD);
  if (Number.isFinite(n) && n > 0) return n;
  return null;
}

function flatBudgetUsd() {
  const n = Number(process.env.AI_MONTHLY_BUDGET_USD || '100');
  if (Number.isFinite(n) && n > 0) return n;
  return 0;
}

function isFreeId(id) {
  return /:free$/i.test(String(id || ''));
}

function isFreeRow(row) {
  if (!row) return false;
  if (row.promptPerM === 0) return true;
  if (row.promptPerM == null && isFreeId(row.id)) return true;
  return false;
}

function _round(n) {
  return Math.round(Number(n) * 100) / 100;
}

function _paidHumans() {
  try {
    const st = require('./origin-gravity-os').getStatus();
    const n = Number(st && st.paidHumans) || 0;
    return n > 0 ? n : 0;
  } catch (_) {
    return 0;
  }
}

function confirmedCash() {
  if (probes.confirmed) {
    const c = probes.confirmed;
    const paidUsd = Number(c.paidUsd) || 0;
    return {
      paidUsd: paidUsd > 0 ? _round(paidUsd) : 0,
      onchainUsd: Number(c.onchainUsd) || 0,
      providerUsd: Number(c.providerUsd) || 0,
      paidOrders: Number(c.paidOrders) || 0,
      paidHumans: Number(c.paidHumans) || 0,
      source: 'test-probe',
    };
  }
  const { month, totals } = readSettlementLedger();
  return {
    paidUsd: _round(month.onchainUsd + month.providerUsd),
    onchainUsd: _round(month.onchainUsd),
    providerUsd: _round(month.providerUsd),
    paidOrders: month.paidOrders,
    paidHumans: _paidHumans(),
    contributionUsd: month.contributionUsd,
    spentUsd: month.spentUsd,
    economicsReady: totals.economicsReady && totals.trailing30dProfitUsd > 0 && month.spentUsd != null,
    source: 'settlement-ledger-current-utc-month',
  };
}

function monthSpentUsd() {
  if (probes.spentUsd != null) return probes.spentUsd;
  try {
    const b = require('./ai-cost-ledger').budget();
    const n = b?.spentUsd;
    return Number.isFinite(n) && n >= 0 ? n : null;
  } catch (_) {
    return null;
  }
}

function rung() {
  const cash = confirmedCash();
  const liveSpent = cash.spentUsd === null ? null : monthSpentUsd();
  const spendKnown = liveSpent != null;
  const spent = spendKnown ? Math.max(liveSpent, cash.spentUsd || 0) : 0;
  const fraction = profitFraction();
  const flat = flatBudgetUsd();
  const basis = cash.source === 'test-probe' ? cash.paidUsd
    : cash.economicsReady ? Math.max(0, cash.contributionUsd) : 0;
  const share = basis * fraction;
  const earnedCapUsd = _round(Math.min(flat, share));
  const remainingUsd = spendKnown ? _round(Math.max(0, earnedCapUsd - spent)) : 0;
  const cap = ownerCapUsd();
  const open = cash.paidUsd > 0 && remainingUsd > 0;
  const maxPromptUsdPerMillion = open
    ? _round(cap == null ? remainingUsd : Math.min(cap, remainingUsd))
    : 0;
  let worldIntel = null;
  try {
    const wib = require('../lib/world-intel-bus');
    worldIntel = wib.evaluateSelfFundingFit({ confirmedBudgetUsd: remainingUsd });
  } catch (_) { worldIntel = null; }
  return {
    protocol: PROTOCOL,
    inventsProfit: false,
    lane: open ? 'earned' : 'free',
    confirmedUsd: cash.paidUsd,
    onchainUsd: cash.onchainUsd,
    providerUsd: cash.providerUsd,
    paidOrders: cash.paidOrders,
    paidHumans: cash.paidHumans,
    cashPending: cash.paidHumans > 0 && cash.paidUsd <= 0,
    source: cash.source,
    fraction,
    flatBudgetUsd: flat,
    ownerCapUsd: cap,
    earnedCapUsd,
    spentUsd: _round(spent),
    spendKnown,
    remainingUsd,
    maxPromptUsdPerMillion,
    worldIntel,
    payers: ['ai-cost-ledger', 'ai-cfo-agent'],
    note: open
      ? 'Confirmed cash opened the earned lane. A priced catalog row is callable inside the remaining share. ai-cost-ledger records the spend. ai-cfo-agent reads the same paid ledger.'
      : 'No confirmed cash is left for AI. Only rows with prompt price 0 or a :free id are callable. Paid rows stay listed. The flat monthly budget does not open them.',
  };
}

function evaluateSelfFundingFit(opts = {}) {
  const r = rung();
  try {
    const wib = require('../lib/world-intel-bus');
    return wib.evaluateSelfFundingFit({
      confirmedBudgetUsd: opts.confirmedBudgetUsd != null ? opts.confirmedBudgetUsd : r.remainingUsd,
      serviceId: opts.serviceId,
      category: opts.category,
      signals: opts.signals,
    });
  } catch (_) {
    return { approved: false, recommendation: 'world_intel_unavailable', marketBacked: false };
  }
}

function providerCallable(name, costTier, modelId, promptPerM) {
  const r = rung();
  const provider = String(name || '');
  if (r.lane === 'earned') return { ok: true, lane: 'earned', reason: null };
  if (provider === 'openrouter') {
    if (promptPerM > 0) {
      return { ok: false, lane: 'free', reason: 'openrouter_paid_before_profit' };
    }
    if (promptPerM === 0 || isFreeId(modelId)) {
      return { ok: true, lane: 'free', reason: null };
    }
    return { ok: false, lane: 'free', reason: 'openrouter_paid_before_profit' };
  }
  if (Number(costTier) >= 2) {
    return { ok: false, lane: 'free', reason: 'paid_provider_before_profit' };
  }
  return { ok: true, lane: 'free', reason: null };
}

module.exports = {
  PROTOCOL,
  FREE_FALLBACK,
  setProbes,
  clearProbes,
  profitFraction,
  ownerCapUsd,
  isFreeId,
  isFreeRow,
  confirmedCash,
  rung,
  evaluateSelfFundingFit,
  providerCallable,
};
