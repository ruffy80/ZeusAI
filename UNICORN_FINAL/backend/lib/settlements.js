'use strict';

// Read only. The commerce writers append complete snapshots. An older UAIC
// receipt must never override the final state of a sovereign order.
const fs = require('fs');
const path = require('path');

const DATA = path.resolve(__dirname, '..', '..', 'data');
const TEST_EMAIL = /^(smoke@zeusai\.pro|test@test\.com|example@example\.com)$/i;
const BTC_TXID = /^[a-f0-9]{64}$/i;
const FEES = {
  btc: [0, 0],
  paypal: [0.0349, 0.49],
  nowpayments: [0.01, 0],
  stripe: [0.029, 0.30],
  card: [0.029, 0.30],
};
const round = value => Number(value.toFixed(2));
const text = value => typeof value === 'string' ? value.trim() : '';

function resolveCommerceDir() {
  return process.env.ATRO_COMMERCE_DIR || process.env.COMMERCE_DATA_DIR
    || path.join(process.env.UNICORN_DATA_DIR || DATA, 'commerce');
}

function latestRows(file, receipt) {
  const latest = new Map();
  try {
    for (const line of fs.readFileSync(file, 'utf8').split('\n')) {
      if (!line.trim()) continue;
      const row = JSON.parse(line);
      const id = text(row.orderId) || (receipt && text(row.id));
      if (!id || !text(row.status)) throw new Error('incomplete_row');
      latest.set(id, row);
    }
    return latest;
  } catch (error) {
    // One writer can be unused. A damaged ledger, however, may contain a
    // lost refund. Do not retain earlier paid rows in that case.
    return error.code === 'ENOENT' ? latest : null;
  }
}

function latestOrders() {
  return latestRows(path.join(resolveCommerceDir(), 'orders.jsonl'), false);
}

function paymentRail(row, receipt) {
  const provider = receipt && (text(row.provider) || row.confirmation?.network || row.method);
  const rail = text(row.paid_via || provider || 'btc').toLowerCase();
  return rail === 'bitcoin' ? 'btc' : rail;
}

function paymentProof(row, rail, receipt) {
  const conf = row.confirmation || {};
  const settle = row.provider_settle || {};
  if (rail === 'btc') {
    const txids = receipt ? [conf.txid] : (Array.isArray(row.txids) ? row.txids : []);
    return text(txids.find(t => BTC_TXID.test(text(t)) && !/^0+$/.test(text(t)))).toLowerCase();
  }
  if (!Object.hasOwn(FEES, rail)) return '';
  if (settle.provider && text(settle.provider).toLowerCase() !== rail) return '';
  if (settle.meta?.currency && text(settle.meta.currency).toUpperCase() !== 'USD') return '';
  if (settle.meta?.captureStatus && settle.meta.captureStatus !== 'COMPLETED') return '';
  if (settle.meta?.amount != null && Number(settle.meta.amount) !== Number(row.subtotal_fiat)) return '';
  const refs = Array.isArray(row.provider_refs) ? row.provider_refs : [];
  const ref = refs.find(r => text(r?.provider).toLowerCase() === rail && text(r.ref));
  if (receipt && rail === 'paypal' && conf.by === 'capture') {
    // uaic.js persists completed captures under confirmation.
    return conf.status === 'COMPLETED' ? text(conf.captureId) : '';
  }
  return text(settle.providerRef) || text(ref?.ref) || (receipt && text(row.providerRef));
}

function readCosts(since, monthStart, now) {
  const file = process.env.ATRO_AI_COST_FILE || path.join(DATA, 'ai-cost', 'ledger.json');
  try {
    const raw = JSON.parse(fs.readFileSync(file, 'utf8'));
    // ai-cost-ledger writes a rolling array of {ts, costUsd}. Older single
    // totals can support a lifetime figure, never a monthly one.
    const entries = Array.isArray(raw) ? raw : raw?.entries;
    if (!Array.isArray(entries)) {
      if (Number.isFinite(raw?.totalCostUsd) && raw.totalCostUsd >= 0) {
        return { total: raw.totalCostUsd, trailing: null, month: null };
      }
      return null;
    }
    if (!entries.length) return null;
    let total = 0;
    let trailing = 0;
    let month = 0;
    let oldest = Infinity;
    for (const entry of entries) {
      if (!Number.isFinite(entry?.costUsd) || entry.costUsd < 0
          || !Number.isSafeInteger(entry.ts) || entry.ts <= 0 || entry.ts > now) return null;
      total += entry.costUsd;
      if (entry.ts >= since) trailing += entry.costUsd;
      if (entry.ts >= monthStart) month += entry.costUsd;
      oldest = Math.min(oldest, entry.ts);
    }
    if (!Number.isFinite(total)) return null;
    const max = parseInt(process.env.AI_COST_MAX_ENTRIES, 10);
    const capped = entries.length >= (max > 0 ? max : 20000);
    return {
      total: capped ? null : Number(total.toFixed(8)),
      trailing: capped && oldest > since ? null : Number(trailing.toFixed(8)),
      month: capped && oldest > monthStart ? null : Number(month.toFixed(8)),
    };
  } catch (_) {
    return null;
  }
}

function readSettlementLedger({ withCosts = true } = {}) {
  const receiptDir = process.env.ATRO_COMMERCE_DIR || process.env.UNICORN_COMMERCE_DIR || resolveCommerceDir();
  const orders = latestOrders();
  const receipts = latestRows(path.join(receiptDir, 'uaic-receipts.jsonl'), true);
  const now = Date.now();
  const date = new Date(now);
  const monthStart = Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), 1);
  const since = now - 30 * 86400000;
  const records = [];
  const seenProofs = new Set();
  const reversedServices = new Set();
  const totals = {
    realPaidOrders: 0, testOrSmokeOrdersExcluded: 0, testRevenueUsd: 0,
    pendingOrders: 0, expiredOrders: 0, reversedOrders: 0, duplicateProofsExcluded: 0,
    grossRevenueUsd: 0, paymentRailFeesUsd: 0, affiliateLiabilityUsd: 0,
    trailing30dPaidOrders: 0, trailing30dGrossUsd: 0, trailing30dNetUsd: 0,
  };
  const month = { contributionUsd: 0, onchainUsd: 0, providerUsd: 0, paidOrders: 0 };
  const ok = Boolean(orders && receipts);
  let allCostsKnown = ok;
  let trailingCostsKnown = ok;
  let monthCostsKnown = ok;
  function collectReversals(rows, receipt) {
    for (const [id, row] of rows) {
      if (!['refunded', 'revoked', 'chargeback'].includes(row.status)) continue;
      if (receipt && orders.has(id)) continue;
      totals.reversedOrders++;
      const rail = paymentRail(row, receipt);
      const proof = paymentProof(row, rail, receipt);
      if (proof) seenProofs.add(rail + '/' + proof);
      const service = row.serviceId || row.plan;
      if (service) reversedServices.add(service);
    }
  }
  function collect(row, orderId, receipt) {
    if (!receipt && row.status === 'pending') totals.pendingOrders++;
    if (!receipt && row.status === 'expired') totals.expiredOrders++;
    if (row.status !== 'paid') return;
    const conf = row.confirmation || {};
    const rail = paymentRail(row, receipt);
    const proof = paymentProof(row, rail, receipt);
    const proofKey = rail + '/' + proof;
    const amount = receipt ? row.amount : row.subtotal_fiat;
    const grossUsd = typeof amount === 'number' || /^\d+(\.\d+)?$/.test(text(amount)) ? Number(amount) : NaN;
    const isTest = row.mock || row.test || row.sandbox || rail === 'loopback'
      || text(conf.by).toLowerCase() === 'loopback' || conf.txid === 'smoke-test-loopback'
      || TEST_EMAIL.test(text(row.buyer?.email || row.email));
    const paidAt = row.paid_at || row.paidAt || row.provider_settle?.at || conf.at || conf.confirmedAt;
    const paidMs = Date.parse(text(paidAt));
    if (isTest || !proof || !(grossUsd > 0) || round(grossUsd) !== grossUsd || !Number.isSafeInteger(Math.round(grossUsd * 100))
        || text(row.currency || 'USD').toUpperCase() !== 'USD' || paidMs > now) {
      totals.testOrSmokeOrdersExcluded++;
      if (isTest && Number.isFinite(grossUsd) && grossUsd > 0) totals.testRevenueUsd += grossUsd;
      return;
    }
    if (seenProofs.has(proofKey)) { totals.duplicateProofsExcluded++; return; }
    seenProofs.add(proofKey);
    const [pct, fixed] = FEES[rail];
    const feeUsd = round(grossUsd * pct + fixed);
    const payout = row.affiliate?.redemption?.payoutUsd;
    const hasAffiliate = row.affiliate?.ref || row.meta?.affiliateRef || payout != null;
    const affiliateUsd = hasAffiliate ? payout : 0;
    const liability = Number.isFinite(affiliateUsd) && affiliateUsd >= 0 ? affiliateUsd : null;
    if (liability == null) {
      allCostsKnown = false;
      if (!Number.isFinite(paidMs) || paidMs >= since) trailingCostsKnown = false;
      if (!Number.isFinite(paidMs) || paidMs >= monthStart) monthCostsKnown = false;
    }
    const netUsd = liability == null ? null : round(grossUsd - feeUsd - liability);
    const sats = rail === 'btc' ? Number(row.paid_sats_observed || row.amount_sats || 0) : 0;
    records.push({
      orderId, serviceId: row.serviceId || row.plan || 'unknown', rail, grossUsd, feeUsd,
      affiliateUsd: liability, netUsd, sats: Number.isSafeInteger(sats) && sats >= 0 ? sats : 0,
      paidAt, trailing: paidMs >= since, lateSettled: Boolean(row.late_settled),
    });
    totals.realPaidOrders++;
    totals.grossRevenueUsd += grossUsd;
    totals.paymentRailFeesUsd += feeUsd;
    totals.affiliateLiabilityUsd += liability || 0;
    if (paidMs >= since) {
      totals.trailing30dPaidOrders++;
      totals.trailing30dGrossUsd += grossUsd;
      totals.trailing30dNetUsd += netUsd || 0;
    }
    // Keep the paid model budget on the existing BTC, PayPal, NOWPayments
    // and Stripe rails. Additional reporting rails grant no spend authority.
    if (paidMs >= monthStart && rail !== 'card') {
      month.paidOrders++;
      month[rail === 'btc' ? 'onchainUsd' : 'providerUsd'] += grossUsd;
      month.contributionUsd += netUsd || 0;
    }
  }
  if (ok) {
    collectReversals(orders, false);
    collectReversals(receipts, true);
    for (const [id, row] of orders) collect(row, id, false);
    for (const [id, row] of receipts) if (!orders.has(id)) collect(row, id, true);
  }
  for (const key of Object.keys(totals)) totals[key] = round(totals[key]);
  const costs = withCosts ? readCosts(since, monthStart, now) : null;
  if (!allCostsKnown) totals.affiliateLiabilityUsd = null;
  if (!trailingCostsKnown) totals.trailing30dNetUsd = null;
  totals.aiFulfillmentCostUsd = costs?.total ?? null;
  totals.trailing30dAiCostUsd = costs?.trailing ?? null;
  totals.economicsReady = trailingCostsKnown && totals.trailing30dAiCostUsd != null;
  totals.economicsReason = !ok ? 'settlement_ledger_invalid' : !trailingCostsKnown ? 'affiliate_cost_unknown'
    : !totals.economicsReady ? 'ai_cost_window_unavailable' : null;
  totals.trailing30dProfitUsd = totals.economicsReady
    ? round(totals.trailing30dNetUsd - totals.trailing30dAiCostUsd) : null;
  totals.trueNetProfitUsd = allCostsKnown && totals.aiFulfillmentCostUsd != null
    ? round(totals.grossRevenueUsd - totals.paymentRailFeesUsd - totals.affiliateLiabilityUsd - totals.aiFulfillmentCostUsd)
    : null;
  totals.netMarginPct = totals.grossRevenueUsd > 0 && totals.trueNetProfitUsd != null
    ? round(100 * totals.trueNetProfitUsd / totals.grossRevenueUsd) : null;
  month.spentUsd = costs?.month ?? null;
  month.contributionUsd = monthCostsKnown ? round(month.contributionUsd) : null;
  return { ok, totals, records, month, reversedServices };
}

module.exports = { readSettlementLedger, resolveCommerceDir, latestOrders };
