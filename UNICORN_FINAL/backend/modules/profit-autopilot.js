// =====================================================================
// OWNERSHIP: Acest fișier este proprietatea exclusivă a lui Vladoi Ionut
// Email: vladoi_ionut@yahoo.com
// BTC Address: bc1q4f7e66z87mdfj56kz0dj5hvcnpmh0qh4wuv22e
// Data: 2026-07-10T14:57:37.339Z
// Orice copiere, modificare sau distribuție neautorizată este interzisă.
// =====================================================================

'use strict';

const { readSettlementLedger } = require('../lib/settlements');
const NAME = 'profit-autopilot';
const REFRESH_MS = Number(process.env.PROFIT_AUTOPILOT_REFRESH_MS || 15 * 60 * 1000);

const deps = {
  marketplace: null,
  dynamicPricing: null,
  livePricingBroker: null,
  autoMarketing: null,
  tenantBilling: null,
  zacc: null,
  socialViralizer: null,
  upsellEngine: null,
  subscriptionEngine: null,
  enterpriseDealDesk: null,
  cryptoBridge: null,
};

const state = {
  lastSyncAt: 0,
  lastError: null,
  timer: null,
  inventory: [],
  campaigns: [],
  topOffers: [],
};

function configure(nextDeps = {}) {
  Object.assign(deps, nextDeps || {});
  if (!state.timer) start();
  refresh();
  return { ok: true };
}

function start() {
  if (state.timer) return;
  state.timer = setInterval(() => { try { refresh(); } catch (_) {} }, REFRESH_MS);
  if (typeof state.timer.unref === 'function') state.timer.unref();
}

function _safe(fn, fallback = null) {
  try { return fn(); } catch (_) { return fallback; }
}

function _envOn(name) {
  const v = String(process.env[name] || '').trim();
  return !!v && !/^(0|false|no|off|null|undefined)$/i.test(v);
}

function _statusFrom(value, extraCheck) {
  if (!value) return 'inactive';
  if (typeof extraCheck === 'function') {
    try { return extraCheck(value); } catch (_) { return 'degraded'; }
  }
  return 'active';
}

function _profitRangeUsd(base, multiplier = 1) {
  const low = Math.round(base * multiplier);
  const high = Math.round(low * 2.4);
  return { low, high };
}

function _moduleInventory() {
  const zaccStatus = deps.zacc && typeof deps.zacc.status === 'function' ? _safe(() => deps.zacc.status(), null) : null;
  const publishedDropship = Number(zaccStatus?.publisher?.published || 0);
  const pendingDropship = Number(zaccStatus?.fulfillment?.pending || 0);
  const subStatus = deps.subscriptionEngine && typeof deps.subscriptionEngine.getStatus === 'function'
    ? _safe(() => deps.subscriptionEngine.getStatus(), null)
    : null;
  const brokerSnap = deps.livePricingBroker && typeof deps.livePricingBroker.getSnapshot === 'function'
    ? _safe(() => deps.livePricingBroker.getSnapshot(), null)
    : null;
  const btcRateSource = brokerSnap?.btcRate?.source || null;
  const viralProviders = deps.socialViralizer && typeof deps.socialViralizer.getProviderStatus === 'function'
    ? _safe(() => deps.socialViralizer.getProviderStatus(), null)
    : null;
  const activeSocialProviders = viralProviders && Array.isArray(viralProviders.liveReady)
    ? viralProviders.liveReady.length
    : 0;
  const enterpriseStatus = deps.enterpriseDealDesk && typeof deps.enterpriseDealDesk.getStatus === 'function'
    ? _safe(() => deps.enterpriseDealDesk.getStatus(), null)
    : null;
  const cryptoStatus = deps.cryptoBridge && typeof deps.cryptoBridge.health === 'function'
    ? _safe(() => deps.cryptoBridge.health(), null)
    : null;

  return [
    {
      name: 'dynamic-pricing',
      status: _statusFrom(deps.dynamicPricing, (mod) => {
        const s = typeof mod.getFallbackStatus === 'function' ? mod.getFallbackStatus() : null;
        return s && s.fallbackCount > 0 ? 'degraded' : 'active';
      }),
      profitPotentialUsd: _profitRangeUsd(15000),
      dependencies: ['serviceMarketplace', 'live-pricing-broker'],
      note: 'AI pricing live; fallback IDs indicate catalog gaps.',
    },
    {
      name: 'live-pricing-broker',
      status: _statusFrom(deps.livePricingBroker, () => btcRateSource === 'fallback-static' ? 'degraded' : 'active'),
      profitPotentialUsd: _profitRangeUsd(8000),
      dependencies: ['dynamic-pricing', 'paymentGateway', 'serviceMarketplace'],
      note: 'Refreshes live BTC/USD snapshot and sellable catalog prices.',
    },
    {
      name: 'serviceMarketplace',
      status: _statusFrom(deps.marketplace, (mod) => (_safe(() => (mod.getAllServices() || []).length, 0) > 0 ? 'active' : 'degraded')),
      profitPotentialUsd: _profitRangeUsd(22000),
      dependencies: ['dynamic-pricing'],
      note: 'Primary marketplace registry backing /api/marketplace/* and /api/services.',
    },
    {
      name: 'zacc-dropshipping',
      status: _statusFrom(deps.zacc, () => publishedDropship > 0 ? 'active' : 'degraded'),
      profitPotentialUsd: _profitRangeUsd(18000 + publishedDropship * 40),
      dependencies: ['zacc.scraper', 'zacc.publisher', 'zacc.fulfillment', 'btc checkout'],
      note: `Published=${publishedDropship}; pending fulfillment=${pendingDropship}. CJ/webhook fallback queue enabled.`,
    },
    {
      name: 'subscription-engine',
      status: _statusFrom(deps.subscriptionEngine, () => subStatus && subStatus.ok ? 'active' : 'degraded'),
      profitPotentialUsd: _profitRangeUsd(Math.max(10000, Number(subStatus?.mrr || 0) * 12 || 10000)),
      dependencies: ['tenant-billing', 'multi-payment-rails'],
      note: `MRR=${Number(subStatus?.mrr || 0)} USD; ARR=${Number(subStatus?.arr || 0)} USD.`,
    },
    {
      name: 'tenant-billing',
      status: _statusFrom(deps.tenantBilling),
      profitPotentialUsd: _profitRangeUsd(12000),
      dependencies: ['tenants', 'invoices'],
      note: 'SaaS tenant plan management and billing lifecycle.',
    },
    {
      name: 'auto-marketing',
      status: _statusFrom(deps.autoMarketing),
      profitPotentialUsd: _profitRangeUsd(9000),
      dependencies: ['socialMediaViralizer', 'campaign feeds'],
      note: 'Campaigns are proposals only. Budget allocation is modeled only with a measured snapshot and an explicit budget cap; this module does not execute spend.',
    },
    {
      name: 'socialMediaViralizer',
      status: _statusFrom(deps.socialViralizer, () => activeSocialProviders > 0 ? 'active' : 'degraded'),
      profitPotentialUsd: _profitRangeUsd(activeSocialProviders > 0 ? 7000 : 1500),
      dependencies: ['X_BEARER_TOKEN', 'TELEGRAM_BOT_TOKEN', 'PINTEREST_TOKEN', 'YOUTUBE_API_KEY'],
      note: `Active providers=${activeSocialProviders}. Can post now; tokens determine real distribution reach.`,
    },
    {
      name: 'upsell-engine',
      status: _statusFrom(deps.upsellEngine),
      profitPotentialUsd: _profitRangeUsd(11000),
      dependencies: ['catalog snapshot'],
      note: 'Raises AOV through bundle and next-best-offer logic.',
    },
    {
      name: 'crypto-bridge',
      status: _statusFrom(deps.cryptoBridge, () => {
        if (!cryptoStatus || cryptoStatus.ok !== true) return 'degraded';
        return Array.isArray(cryptoStatus.blockedServices) && cryptoStatus.blockedServices.length > 0 ? 'degraded' : 'active';
      }),
      profitPotentialUsd: _profitRangeUsd(6000),
      dependencies: ['mounted cryptoBridge health adapter', 'public exchange feeds', 'OWNER_BTC_ADDRESS'],
      note: cryptoStatus
        ? 'Mounted non-custodial services; provider blocks are reflected as degraded. No transaction volume or fee revenue is inferred.'
        : 'No cryptoBridge adapter is wired into Profit Autopilot.',
    },
    {
      name: 'enterprise-deal-desk',
      status: _statusFrom(deps.enterpriseDealDesk, () => enterpriseStatus && enterpriseStatus.active === true ? 'active' : 'degraded'),
      profitPotentialUsd: _profitRangeUsd(30000),
      dependencies: ['enterpriseSales', 'enterprise-router', 'tenant provisioning'],
      note: enterpriseStatus
        ? 'Enterprise Sales module is wired. Pipeline ACV and generated offers are not paid revenue.'
        : 'No enterprise deal desk adapter is wired into Profit Autopilot.',
    },
  ];
}

function _settlementDecision(totals) {
  let action;
  if (!totals.economicsReady) action = 'reconcile_missing_evidence';
  else if (!totals.trailing30dPaidOrders) action = 'measure_paid_conversion';
  else if (totals.trailing30dProfitUsd <= 0) action = 'review_costs';
  else action = 'prioritize_positive_contribution';
  return {
    action,
    reason: totals.economicsReason,
    windowDays: 30,
    paidOrders: totals.trailing30dPaidOrders,
    grossRevenueUsd: totals.trailing30dGrossUsd,
    contributionBeforeAiUsd: totals.trailing30dNetUsd,
    recordedAiCostUsd: totals.trailing30dAiCostUsd,
    profitAfterRecordedCostsUsd: totals.trailing30dProfitUsd,
    spendExecuted: false,
  };
}

function _collectTopOffers(ledger, decision) {
  const offers = [];
  const liveItems = deps.livePricingBroker && typeof deps.livePricingBroker.getSnapshot === 'function'
    ? _safe(() => deps.livePricingBroker.getSnapshot().items || [], [])
    : [];
  for (const item of liveItems) {
    const usd = Number(item.priceUsd || item.usd || 0);
    if (!(usd > 0)) continue;
    offers.push({
      id: item.id,
      name: item.name,
      kind: 'service',
      priceUsd: usd,
      category: item.category || 'general',
      marginHint: usd >= 499 ? 'high-ticket' : usd >= 99 ? 'mid-ticket' : 'entry',
      source: 'live-pricing-broker',
    });
  }
  if (deps.zacc && deps.zacc.publisher && typeof deps.zacc.publisher.list === 'function') {
    for (const item of _safe(() => deps.zacc.publisher.list({ sort: 'margin', limit: 20 }), [])) {
      const usd = Number(item.priceUsd || item.price || 0);
      if (!(usd > 0)) continue;
      offers.push({
        id: item.id,
        name: item.title || item.name,
        kind: 'dropship',
        priceUsd: usd,
        category: item.category || 'general',
        marginHint: Number(item.marginPct || 0) >= 50 ? 'high-margin' : 'stable-margin',
        source: 'zacc',
      });
    }
  }
  // Rank by retained contribution only when the overall window is positive.
  // Never attribute global AI costs to a SKU. Keep the existing catalog
  // ordering for discovery when no comparison is supported.
  const contribution = new Map();
  for (const rec of ledger.records) {
    if (!rec.trailing || rec.netUsd == null) continue;
    contribution.set(rec.serviceId, (contribution.get(rec.serviceId) || 0) + rec.netUsd);
  }
  for (const offer of offers) {
    const value = contribution.get(offer.id);
    offer.contributionBeforeAi30dUsd = value == null ? null : Number(value.toFixed(2));
    offer.reviewRequired = value == null ? ledger.reversedServices.has(offer.id) : value <= 0;
  }
  const score = offer => decision.action === 'prioritize_positive_contribution'
    ? Math.max(0, offer.contributionBeforeAi30dUsd || 0) : 0;
  offers.sort((a, b) => Number(a.reviewRequired) - Number(b.reviewRequired)
    || score(b) - score(a) || b.priceUsd - a.priceUsd || String(a.name).localeCompare(String(b.name)));
  return offers.slice(0, 25);
}

function _readMeasuredChannelInputs() {
  const provider = deps.autoMarketing;
  if (!provider || typeof provider.getMeasuredChannelInputs !== 'function') {
    return { available: false, reason: 'measured_channel_provider_unconfigured' };
  }

  const snapshot = _safe(() => provider.getMeasuredChannelInputs(), null);
  if (!snapshot || typeof snapshot !== 'object' || !Array.isArray(snapshot.channels)) {
    return { available: false, reason: 'measured_channel_snapshot_invalid' };
  }

  const measuredAtMs = Date.parse(snapshot.generatedAt || '');
  const windowDays = Number(snapshot.windowDays);
  const ageMs = Date.now() - measuredAtMs;
  if (!Number.isFinite(measuredAtMs) || ageMs < -5 * 60 * 1000 || ageMs > 24 * 60 * 60 * 1000) {
    return { available: false, reason: 'measured_channel_snapshot_stale_or_undated' };
  }
  if (snapshot.measured !== true || typeof snapshot.source !== 'string' || !snapshot.source.trim()) {
    return { available: false, reason: 'channel_snapshot_not_verified_as_measured' };
  }
  if (!Number.isFinite(windowDays) || windowDays < 7 || windowDays > 30) {
    return { available: false, reason: 'channel_measurement_window_invalid' };
  }

  const fields = ['impressions', 'clicks', 'spend', 'conversions', 'revenue'];
  const channels = snapshot.channels
    .filter((channel) => channel && typeof channel === 'object')
    .map((channel) => {
      const row = {
        name: String(channel.name || 'channel').slice(0, 80),
        currency: String(channel.currency || '').toUpperCase(),
      };
      for (const field of fields) row[field] = Number(channel[field]);
      return row;
    })
    .filter((channel) => channel.currency === 'USD'
      && fields.every((field) => Number.isFinite(channel[field]) && channel[field] >= 0)
      && channel.clicks > 0
      && channel.spend > 0
      && channel.conversions > 0
      && channel.revenue > channel.spend);

  return channels.length
    ? {
        available: true,
        source: snapshot.source.trim().slice(0, 120),
        generatedAt: new Date(measuredAtMs).toISOString(),
        windowDays,
        channels,
      }
    : { available: false, reason: 'no_positive_roas_paid_channel_evidence' };
}

function _normalizeBudgetModel(modeled, budgetCapUsd) {
  if (!modeled || !Array.isArray(modeled.allocation) || !modeled.allocation.length) return null;
  const allocation = [];
  let allocatedUsd = 0;
  for (const row of modeled.allocation) {
    if (!row || row.allocation == null || row.roas == null) return null;
    const channel = String(row.channel || '').trim().slice(0, 80);
    const amountUsd = Number(row.allocation);
    const roas = Number(row.roas);
    if (!channel || !Number.isFinite(amountUsd) || amountUsd < 0
        || !Number.isFinite(roas) || roas < 0) return null;
    allocatedUsd += amountUsd;
    allocation.push({ channel, allocation: amountUsd, roas });
  }
  if (modeled.projectedRevenue == null || modeled.projectedRoas == null) return null;
  const projectedRevenue = Number(modeled.projectedRevenue);
  const projectedRoas = Number(modeled.projectedRoas);
  if (!Number.isFinite(allocatedUsd) || allocatedUsd <= 0 || allocatedUsd > budgetCapUsd + 1e-8
      || !Number.isFinite(projectedRevenue) || projectedRevenue < 0
      || !Number.isFinite(projectedRoas) || projectedRoas < 0) return null;
  return { allocation, projectedRevenue, projectedRoas };
}

function _buildCampaigns(topOffers, decision) {
  const top = topOffers.filter(offer => !offer.reviewRequired).slice(0, 10);
  const measured = _readMeasuredChannelInputs();
  const configuredUsd = Number(process.env.PROFIT_AUTOPILOT_MARKETING_BUDGET_USD);
  const profitable = decision.action === 'prioritize_positive_contribution';
  const budgetUsd = profitable ? Math.min(configuredUsd, decision.profitAfterRecordedCostsUsd) : 0;
  let allocation = {
    status: 'unavailable',
    reason: measured.reason || 'marketing_budget_cap_not_configured',
    source: null,
    totalBudget: 0,
    allocation: [],
    projectedRevenue: null,
    projectedRoas: null,
    realizedRevenue: null,
  };

  if (measured.available && Number.isFinite(budgetUsd) && budgetUsd > 0) {
    if (deps.autoMarketing && typeof deps.autoMarketing.allocateBudget === 'function') {
      const modeled = _safe(() => deps.autoMarketing.allocateBudget(measured.channels, budgetUsd), null);
      const normalized = _normalizeBudgetModel(modeled, budgetUsd);
      if (normalized) {
        allocation = {
          status: 'modeled_only',
          reason: null,
          source: measured.source,
          measuredAt: measured.generatedAt,
          measurementWindowDays: measured.windowDays,
          totalBudget: budgetUsd,
          allocation: normalized.allocation,
          projectedRevenue: normalized.projectedRevenue,
          projectedRoas: normalized.projectedRoas,
          realizedRevenue: null,
        };
      } else {
        allocation.reason = 'budget_model_output_invalid_or_over_cap';
      }
    } else {
      allocation.reason = 'budget_allocator_unconfigured';
    }
  } else if (measured.available && !profitable) {
    allocation.reason = decision.reason || 'no_positive_trailing_profit';
  }

  const serviceProducts = top.filter((x) => x.kind === 'service').slice(0, 10).map((x) => x.id);
  const dropshipProducts = top.filter((x) => x.kind === 'dropship').slice(0, 6).map((x) => x.id);
  const enterpriseProducts = top.filter((x) => x.priceUsd >= 499).slice(0, 8).map((x) => x.id);
  const campaigns = [
    {
      id: 'cmp-pricing-rotation',
      status: serviceProducts.length ? 'proposed' : 'blocked',
      executionStatus: 'not_started',
      objective: 'maximize_checkout_yield',
      trafficSharePct: null,
      cadence: 'proposed_daily',
      products: serviceProducts,
      activationGate: 'requires_measured_experiment_and_release_path',
      action: 'Propose controlled price/description experiments for top services; record baseline and outcome before promoting any winner.',
    },
    {
      id: 'cmp-dropship-btc-push',
      status: dropshipProducts.length ? 'proposed' : 'blocked',
      executionStatus: 'not_started',
      objective: 'clear_verified_buyable_inventory',
      trafficSharePct: null,
      cadence: 'proposed_after_inventory_and_fulfillment_check',
      products: dropshipProducts,
      activationGate: 'requires_buyability_and_fulfillment_verification',
      action: 'Propose BTC checkout promotion only for verified buyable products with truthful fulfillment and tracking.',
    },
    {
      id: 'cmp-enterprise-upsell',
      status: enterpriseProducts.length ? 'proposed' : 'blocked',
      executionStatus: 'not_started',
      objective: 'raise_aov_and_close_enterprise',
      trafficSharePct: null,
      cadence: 'proposed_continuous',
      products: enterpriseProducts,
      activationGate: 'requires_measured_lead_and_quote_outcomes',
      action: 'Propose high-ticket routing after measuring qualified-lead and quote-to-paid outcomes.',
    },
  ];
  return { campaigns, allocation };
}

function refresh() {
  state.inventory = _moduleInventory();
  const ledger = readSettlementLedger();
  state.settlementDecision = _settlementDecision(ledger.totals);
  state.topOffers = _collectTopOffers(ledger, state.settlementDecision);
  const built = _buildCampaigns(state.topOffers, state.settlementDecision);
  state.campaigns = built.campaigns;
  state.marketingAllocation = built.allocation;
  state.lastSyncAt = Date.now();
  state.lastError = null;
  return getStatus();
}

function getStatus() {
  const active = state.inventory.filter((x) => x.status === 'active').length;
  const degraded = state.inventory.filter((x) => x.status === 'degraded').length;
  const totalLow = state.inventory.reduce((sum, x) => sum + Number(x.profitPotentialUsd?.low || 0), 0);
  const totalHigh = state.inventory.reduce((sum, x) => sum + Number(x.profitPotentialUsd?.high || 0), 0);
  return {
    ok: true,
    name: NAME,
    lastSyncAt: state.lastSyncAt ? new Date(state.lastSyncAt).toISOString() : null,
    refreshMs: REFRESH_MS,
    modulesTracked: state.inventory.length,
    active,
    degraded,
    inactive: state.inventory.filter((x) => x.status === 'inactive').length,
    profitPotentialUsd: { low: totalLow, high: totalHigh },
    profitPotentialBasis: 'unvalidated heuristic estimate; not realized revenue or a forecast',
    topOffers: state.topOffers.slice(0, 10),
    settlementDecision: state.settlementDecision || null,
    marketingAllocation: state.marketingAllocation || null,
    campaignCount: state.campaigns.length,
    lastError: state.lastError,
  };
}

async function runAction(input = {}) {
  const action = String(input.action || 'status').toLowerCase();
  if (!state.lastSyncAt || action === 'refresh') refresh();
  if (action === 'inventory') return { ok: true, inventory: state.inventory, generatedAt: new Date().toISOString() };
  if (action === 'campaigns') return { ok: true, campaigns: state.campaigns, marketingAllocation: state.marketingAllocation, generatedAt: new Date().toISOString() };
  if (action === 'top-offers') return { ok: true, offers: state.topOffers, generatedAt: new Date().toISOString() };
  if (action === 'recommend') {
    const payload = input.payload || input;
    if (deps.upsellEngine && typeof deps.upsellEngine.recommend === 'function') {
      return deps.upsellEngine.recommend(payload);
    }
    return { ok: true, recommendations: state.topOffers.filter(offer => !offer.reviewRequired).slice(0, 3), note: 'fallback-top-offers' };
  }
  return getStatus();
}

module.exports = { name: NAME, configure, start, refresh, getStatus, process: runAction, runAction };
