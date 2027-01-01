// commerce/pricing-floors.js
// Single source of truth for payable price floors (pricing-floor hardening).
//
// Every discount stack (bundle + BTC + referral + coupon + price lock)
// must land at or above the category floor for the list price. Floors are
// enforced at checkout (sovereign-commerce) and on dynamic-pricing quotes;
// negotiation and the price autotuner use their own 70% rules on top.
//
// Category floors (fraction of list the buyer must still pay):
//   hero audit (instant-website-audit, $49)  $39 absolute
//   instant                                  60%
//   recurring (monitor / subscription)       70%
//   agency / done-for-you                    75%
//   hosted / RAG / credits                   80%, minimum $5
//   any LLM- or manual-work SKU             80% (capability registry below)
//   default (anything else)                  60%  (= 40% total discount cap)
// Non-preorder orders additionally cap the total discount at 40% of list.
// Preorder is excluded from the cap/floor (it is a reservation deposit on
// a server-marked eligible SKU) but preorder + bundle are mutually
// exclusive at checkout, so the deposit can never leak across a bundle.
//
// Referral commission is accounted inside the floor tests: at the instant
// floor the seller still nets floor * (1 - payoutPct) of list after the
// 20% commission (see netAfterReferralCommission).

'use strict';

const HERO_AUDIT_IDS = new Set(['instant-website-audit', 'website-audit']);
const HERO_AUDIT_FLOOR_USD = 39;
const TOTAL_DISCOUNT_CAP_PCT = 40;
const HOSTED_MIN_FLOOR_USD = 5;

const CATEGORY_FLOOR_PCT = {
  instant: 60,
  recurring: 70,
  agency_dfy: 75,
  hosted_rag_credits: 80,
  default: 60,
};

// Finch #1469: tighter per-SKU floors so low-ticket wedges cannot turn loss-making
// after BTC -10% + 20% referral commission or coupon stacking.
const EXACT_FLOOR_PCT = Object.freeze({
  'instant-llms-express': 80, // $9 list -> $7.20 floor (no coupon stacking)
});

const NO_COUPON_STACK_IDS = new Set([
  'instant-llms-express',
]);

// Minimum seller net USD after referral commission when a coupon/referral stacks.
const MIN_NET_AFTER_REFERRAL_USD = Object.freeze({
  'instant-ai-fix-pack': 10, // $10 net @ 20% ref -> $12.50 min payable when stacked
});

// Per-SKU delivery-capability flags of record (Finch #1469 general rule;
// pricing-truth audit 2027-01-01, WP-147). The shelf rows themselves carry
// no usesLlm / manualWork fields (instant-catalog has none) and checkout
// does not forward flags into the payable-floor items, so without this map
// the 80% LLM/manual rule silently never fired for these SKUs: the
// LLM-backed citation monitors resolved to the 70% recurring floor and
// stayed coupon-stackable, and the human-fulfilled professional builds
// resolved to the 60% default. Keyed by SKU id so EVERY pricing-floors
// consumer (checkout payable floor, checkout coupon block, evidence
// catalog, dynamic-pricing quotes) resolves the same truth; explicit
// flags passed on the item still win.
const SKU_CAPABILITY_FLAGS = Object.freeze({
  // LLM-backed delivery: four-engine citation checks (EVIDENCE-CATALOG/1.0
  // registry marks the family usesLlm), the hosted-agent runtime, the
  // content-autopilot generation class, and hosted RAG (LLM + operator-run
  // refresh, so manualWork as well).
  'instant-citation-monitor-starter': Object.freeze({ usesLlm: true }),
  'instant-citation-monitor-growth': Object.freeze({ usesLlm: true }),
  'instant-citation-monitor-scale': Object.freeze({ usesLlm: true }),
  'instant-content-autopilot': Object.freeze({ usesLlm: true }),
  'instant-hosted-agent-starter': Object.freeze({ usesLlm: true }),
  'instant-hosted-agent-growth': Object.freeze({ usesLlm: true }),
  'instant-hosted-agent-scale': Object.freeze({ usesLlm: true }),
  'instant-rag-hosted-starter': Object.freeze({ usesLlm: true, manualWork: true }),
  'instant-rag-hosted-growth': Object.freeze({ usesLlm: true, manualWork: true }),
  'instant-rag-hosted-scale': Object.freeze({ usesLlm: true, manualWork: true }),
  // Human-fulfilled project builds (BILLSEM/1.0 registry: "human
  // fulfillment declared on the SKU") plus the enterprise kickoff.
  'professional-saas-mvp': Object.freeze({ manualWork: true }),
  'professional-ai-agent': Object.freeze({ manualWork: true }),
  'professional-mobile-app': Object.freeze({ manualWork: true }),
  'professional-ecommerce-store': Object.freeze({ manualWork: true }),
  'professional-ai-chatbot': Object.freeze({ manualWork: true }),
  'professional-data-pipeline': Object.freeze({ manualWork: true }),
  'professional-ai-marketing': Object.freeze({ manualWork: true }),
  'professional-investor-package': Object.freeze({ manualWork: true }),
  'ent-engagement-kickoff': Object.freeze({ manualWork: true }),
});

// Effective delivery-capability flags for an item: explicit flags on the
// item win; the registry above fills the gaps the shelf never declares.
function capabilityFor(item) {
  const svc = item || {};
  const mapped = SKU_CAPABILITY_FLAGS[_idOf(item)] || {};
  return {
    usesLlm: svc.usesLlm === true || mapped.usesLlm === true,
    manualWork: svc.manualWork === true || mapped.manualWork === true,
  };
}

function _idOf(item) {
  return String((item && (item.id || item.serviceId)) || '').trim().toLowerCase();
}

function isCouponStackBlocked(item) {
  const id = _idOf(item);
  const cap = capabilityFor(item);
  return NO_COUPON_STACK_IDS.has(id) || cap.usesLlm === true || cap.manualWork === true;
}

function categoryFor(item) {
  const id = _idOf(item);
  const svc = item || {};
  if (HERO_AUDIT_IDS.has(id)) return 'hero_audit';
  // General rule (#1469): any SKU that can touch LLM or manual work carries
  // the 80% floor regardless of category. Flags resolve through
  // capabilityFor so SKUs whose shelf rows declare no flags (citation
  // monitors, professional builds, RAG) still land in the 80% bucket.
  const cap = capabilityFor(item);
  if (cap.usesLlm === true || cap.manualWork === true) return 'hosted_rag_credits';
  // Agency/DFY and hosted/RAG/credits win over recurring: agency monitors
  // and hosted runtimes are monthly-billed but carry the stricter floor.
  if (/(^|[-:])(agency|dfy|done-for-you)([-:]|$)/.test(id)
    || /agency|white-label/.test(String(svc.group || svc.tier || '').toLowerCase())) {
    return 'agency_dfy';
  }
  if (/(hosted|rag|credits)/.test(id)) return 'hosted_rag_credits';
  const billing = String(svc.billing || '').toLowerCase();
  if (billing === 'monthly' || billing === 'recurring' || billing === 'subscription'
    || /(monitor|subscription|recurring)/.test(id)) {
    return 'recurring';
  }
  if (id.startsWith('instant-') || String(svc.tier || '').toLowerCase() === 'instant') {
    return 'instant';
  }
  return 'default';
}

// Minimum payable USD for one line at the given list price. Never above
// list (a floor must not raise a price above what was listed).
function floorFor(item, listUsd) {
  const list = Number(listUsd);
  if (!Number.isFinite(list) || list <= 0) return 0;
  const id = _idOf(item);
  const exactPct = Object.prototype.hasOwnProperty.call(EXACT_FLOOR_PCT, id)
    ? EXACT_FLOOR_PCT[id]
    : null;
  const category = categoryFor(item);
  let floor;
  if (exactPct != null) {
    floor = list * (exactPct / 100);
  } else if (category === 'hero_audit') {
    floor = HERO_AUDIT_FLOOR_USD;
  } else {
    floor = list * (CATEGORY_FLOOR_PCT[category] / 100);
    if (category === 'hosted_rag_credits') floor = Math.max(floor, HOSTED_MIN_FLOOR_USD);
  }
  return Math.min(list, Math.round(floor * 100) / 100);
}

// Minimum payable USD when a coupon/referral stacks on top of other discounts.
function couponStackFloorFor(item, listUsd, payoutPct = 20) {
  const list = Number(listUsd);
  if (!Number.isFinite(list) || list <= 0) return 0;
  const base = floorFor(item, list);
  const id = _idOf(item);
  if (Object.prototype.hasOwnProperty.call(MIN_NET_AFTER_REFERRAL_USD, id)) {
    const targetNet = MIN_NET_AFTER_REFERRAL_USD[id];
    const pct = Math.max(0, Math.min(99, Number(payoutPct) || 0));
    const netFloor = Math.round((targetNet / (1 - pct / 100)) * 100) / 100;
    return Math.min(list, Math.max(base, netFloor));
  }
  return base;
}

/**
 * Enforce the payable floor for an order.
 * items: [{ id, listUsd, billing?, tier?, group?, usesLlm?, manualWork? }]
 * preorder orders pass through untouched (deposit semantics).
 */
function enforcePayableFloor({ items, qty = 1, payableUsd, preorder = false, couponStacked = false, payoutPct = 20 } = {}) {
  const q = Math.max(1, Number(qty) || 1);
  const rows = Array.isArray(items) ? items.filter((it) => it && Number(it.listUsd) > 0) : [];
  const listTotalUsd = Math.round(rows.reduce((acc, it) => acc + Number(it.listUsd), 0) * q * 100) / 100;
  const payable = Math.round((Number(payableUsd) || 0) * 100) / 100;
  if (preorder || !(listTotalUsd > 0)) {
    return {
      payableUsd: payable, floorUsd: 0, listTotalUsd, capped: false,
      categoryFloorUsd: 0, discountCapFloorUsd: 0,
    };
  }
  const categoryFloorUsd = Math.round(
    rows.reduce((acc, it) => acc + (couponStacked
      ? couponStackFloorFor(it, Number(it.listUsd), payoutPct)
      : floorFor(it, Number(it.listUsd))), 0) * q * 100
  ) / 100;
  const discountCapFloorUsd = Math.round(listTotalUsd * (1 - TOTAL_DISCOUNT_CAP_PCT / 100) * 100) / 100;
  const floorUsd = Math.min(listTotalUsd, Math.max(categoryFloorUsd, discountCapFloorUsd));
  const enforced = Math.min(listTotalUsd, Math.max(payable, floorUsd));
  return {
    payableUsd: enforced,
    floorUsd,
    listTotalUsd,
    capped: enforced > payable,
    categoryFloorUsd,
    discountCapFloorUsd,
  };
}

// What the seller retains after referral commission on the payable amount.
// Used by the floor tests so commission is never invisible margin leakage.
function netAfterReferralCommission(payableUsd, payoutPct = 20) {
  const payable = Number(payableUsd) || 0;
  const pct = Math.max(0, Math.min(100, Number(payoutPct) || 0));
  return Math.round(payable * (1 - pct / 100) * 100) / 100;
}

// Finch #1469: hard per-subscriber variable-cost cap = ratio (default 40%) of net@floor.
function variableCostCapFor(item, listUsd, { payoutPct = 20, ratio = 0.4 } = {}) {
  const floorUsd = floorFor(item, listUsd);
  const netAtFloorUsd = netAfterReferralCommission(floorUsd, payoutPct);
  const safeRatio = Math.max(0, Math.min(1, Number(ratio) || 0));
  const maxVariableCostUsd = Math.round(netAtFloorUsd * safeRatio * 100) / 100;
  return { floorUsd, netAtFloorUsd, maxVariableCostUsd, ratio: safeRatio };
}

module.exports = {
  categoryFor,
  capabilityFor,
  floorFor,
  couponStackFloorFor,
  isCouponStackBlocked,
  enforcePayableFloor,
  netAfterReferralCommission,
  variableCostCapFor,
  CATEGORY_FLOOR_PCT,
  EXACT_FLOOR_PCT,
  SKU_CAPABILITY_FLAGS,
  NO_COUPON_STACK_IDS,
  MIN_NET_AFTER_REFERRAL_USD,
  HERO_AUDIT_FLOOR_USD,
  TOTAL_DISCOUNT_CAP_PCT,
  HOSTED_MIN_FLOOR_USD,
};
