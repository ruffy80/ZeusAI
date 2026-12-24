'use strict';

/**
 * Public storefront catalog filter.
 *
 * ZACC / trend-clone / unicorn-auto-module SKUs remain in internal data sinks
 * and admin/opt-in views, but must not appear as default buyable finished goods.
 */

const SYNTHETIC_GROUPS = new Set([
  'zacc',
  'unicorn-auto-module',
  'auto-module',
  'trend-clone',
  'synthetic',
]);

function truthyQueryFlag(value) {
  const v = String(value == null ? '' : value).trim().toLowerCase();
  return v === '1' || v === 'true' || v === 'yes' || v === 'on';
}

function wantsIncludeSynthetic(requestUrlOrQuery) {
  if (!requestUrlOrQuery) return false;
  if (typeof requestUrlOrQuery.get === 'function') {
    return truthyQueryFlag(requestUrlOrQuery.get('includeSynthetic'));
  }
  if (requestUrlOrQuery.searchParams && typeof requestUrlOrQuery.searchParams.get === 'function') {
    return truthyQueryFlag(requestUrlOrQuery.searchParams.get('includeSynthetic'));
  }
  if (typeof requestUrlOrQuery === 'object') {
    return truthyQueryFlag(requestUrlOrQuery.includeSynthetic);
  }
  return false;
}

/**
 * A "fulfillment recipe" is a real, curated definition of what the customer
 * actually receives when they pay. It can take three shapes:
 *   1) An explicit `fulfillmentRecipe` / `recipe` / `deliveryRecipe` object
 *      attached to the item (populated by e.g. the ZACC publisher).
 *   2) An implicit recipe — the item lives in one of the CURATED_RECIPE_GROUPS
 *      (canonical service tiers, curated verticals, enterprise packages, etc.)
 *      which are hand-authored deliverables inside this codebase.
 *   3) A canonical core plan id (`starter`, `pro`, `enterprise`, ...) — these
 *      are the ZeusAI-native plans with fixed activation recipes.
 * Items that are none of the above have no honest way to be fulfilled and
 * MUST NOT appear on the public storefront.
 */
const CURATED_RECIPE_GROUPS = new Set([
  'instant',
  'professional',
  'enterprise',
  'vertical',
  'frontier',
  'service',
  'strategic',
  'core-plan',
]);

// Aspirational / not-yet-deliverable shelf — kept for admin/?includeSynthetic=1
// but excluded from the default public storefront (Commercial Cycle OS).
const ASPIRATIONAL_GROUPS = new Set([
  'future-invention',
  'billion-scale-package',
  'billion-scale-activation',
  'strategic-package',
]);
// Only core plans that have an honest self-serve or contact path.
// Ghost metered SKUs (api-call, wealth-engine, …) are NOT treated as
// fulfillment recipes for the public storefront.
const CANONICAL_CORE_PLAN_IDS = new Set([
  'starter', 'pro', 'enterprise', 'ai-analysis', 'data-export',
]);

// Metered / $0 ghosts — not first-dollar products. Hidden on the public shelf.
const GHOST_METERED_IDS = new Set([
  'api-call',
  'free',
]);

// Legacy module SKUs with no honest self-serve delivery. Hidden on the
// default public catalog the same way ghosts are. Group rules in
// hasFulfillmentRecipe are unchanged — checkout may still accept the ids
// as aliases. Opt-in ?includeSynthetic=1 can still see them.
const LEGACY_UNDELIVERABLE_IDS = new Set([
  'adaptive-ai',
  'predictive-engine',
  'quantum-nexus',
  'viral-growth',
  'automation-blocks',
]);

// Free public tools — real pages (/pledge, /cancel), never products. They
// are deliberately absent from the money-catalog shelf (shelf.byId returns
// null for them) and commerce-buyability marks them buyable:false with
// reason 'free_tool', so they must not be counted as services by the
// public catalog APIs. Opt-in ?includeSynthetic=1 can still see them.
const FREE_TOOL_IDS = new Set([
  'frontier-pledge-pack',
  'frontier-universal-cancel',
]);

// Alias ids that duplicate a shelf SKU under a second id. Checkout may
// still resolve them as aliases (commercial-layer marks website-audit as
// aliasOf instant-website-audit), but the public storefront counts the
// product once, under its canonical shelf id.
const PUBLIC_ALIAS_IDS = new Set([
  'website-audit',
]);

function isGhostMeteredItem(item) {
  if (!item) return false;
  const id = String(item.id || item.serviceId || '').trim();
  return GHOST_METERED_IDS.has(id);
}

function isLegacyUndeliverableItem(item) {
  if (!item) return false;
  const id = String(item.id || item.serviceId || '').trim();
  return LEGACY_UNDELIVERABLE_IDS.has(id);
}

function isFreeToolItem(item) {
  if (!item) return false;
  const id = String(item.id || item.serviceId || '').trim();
  return FREE_TOOL_IDS.has(id);
}

function isPublicAliasItem(item) {
  if (!item) return false;
  const id = String(item.id || item.serviceId || '').trim();
  return PUBLIC_ALIAS_IDS.has(id);
}

function hasExplicitFulfillmentRecipe(item) {
  if (!item || typeof item !== 'object') return false;
  if (item.fulfillmentRecipe && (item.fulfillmentRecipe.kind || item.fulfillmentRecipe.type)) return true;
  if (item.recipe || item.deliveryRecipe) return true;
  return false;
}

function isPhysicalOrDropshipItem(item) {
  if (!item || typeof item !== 'object') return false;
  const type = String(item.type || '').trim().toLowerCase();
  const niche = String(item.niche || '').trim().toLowerCase();
  const group = String(item.group || '').trim().toLowerCase();
  return type === 'physical' || niche === 'dropship' || group === 'dropship';
}

function hasFulfillmentRecipe(item) {
  if (!item || typeof item !== 'object') return false;
  if (hasExplicitFulfillmentRecipe(item)) return true;
  // Physical / dropship SKUs require an explicit recipe — curated digital
  // group membership alone must never invent a shippable fulfillment path.
  if (isPhysicalOrDropshipItem(item)) return false;
  const id = String(item.id || item.serviceId || '').trim();
  if (CANONICAL_CORE_PLAN_IDS.has(id)) return true;
  const group = String(item.group || item.tier || item.segment || '').trim().toLowerCase();
  if (CURATED_RECIPE_GROUPS.has(group)) return true;
  return false;
}

function isAspirationalCatalogItem(item) {
  if (!item || typeof item !== 'object') return false;
  if (item.aspirational === true || item.stub === true) return true;
  const group = String(item.group || item.tier || item.segment || '').trim().toLowerCase();
  if (ASPIRATIONAL_GROUPS.has(group)) return true;
  const id = String(item.id || item.serviceId || '').trim();
  if (/^(activation-|billion-|future-|f\d{2}-)/i.test(id)) return true;
  return false;
}

function isSyntheticCatalogItem(item) {
  if (!item || typeof item !== 'object') return false;
  if (item.synthetic === true) return true;
  if (item.syntheticOnly === true) return true;
  if (isAspirationalCatalogItem(item)) return true;

  const id = String(item.id || item.serviceId || '').trim();
  if (/^zacc-/i.test(id)) return true;
  if (/^unicorn-(auto-)?module-/i.test(id)) return true;
  if (/^synthetic[_-]/i.test(id)) return true;

  const group = String(item.group || '').trim().toLowerCase();
  const segment = String(item.segment || '').trim().toLowerCase();
  const category = String(item.category || '').trim().toLowerCase();
  if (SYNTHETIC_GROUPS.has(group) || SYNTHETIC_GROUPS.has(segment) || SYNTHETIC_GROUPS.has(category)) {
    return true;
  }

  // Physical / dropship SKUs must always carry an explicit fulfillment recipe.
  // If they don't, we have no honest way to deliver them and they are excluded
  // from the public storefront regardless of curated digital group membership.
  // Sole exemption, mirroring commerce-buyability: dropship-listing-desk is a
  // digital listing file (curated sheets + CSV, buyer connects their own
  // supplier key), not a shippable physical product.
  if (id !== 'dropship-listing-desk' && isPhysicalOrDropshipItem(item) && !hasExplicitFulfillmentRecipe(item)) return true;

  // Auto-published marketplace clones without a curated fulfillment recipe.
  if (item.autoPublished === true && (group === 'marketplace' || group === 'strategic' || !group)) {
    if (!hasFulfillmentRecipe(item)) return true;
  }

  return false;
}

function filterPublicCatalogItems(items, options = {}) {
  const list = Array.isArray(items) ? items : [];
  if (options.includeSynthetic === true) {
    return list.slice();
  }
  return list.filter((item) => !isSyntheticCatalogItem(item) && !isGhostMeteredItem(item) && !isLegacyUndeliverableItem(item) && !isFreeToolItem(item) && !isPublicAliasItem(item) && !require('./real-price').isNotAProductPrice(item && item.id));
}

function applyPublicCatalogFilter(catalog, options = {}) {
  if (!catalog || typeof catalog !== 'object') return catalog;
  const includeSynthetic = options.includeSynthetic === true;
  const items = filterPublicCatalogItems(catalog.items, { includeSynthetic });
  const groupCount = (g) => items.filter((x) => x && x.group === g).length;
  const next = {
    ...catalog,
    items,
    publicFilter: {
      includeSynthetic,
      filteredOut: Math.max(0, (Array.isArray(catalog.items) ? catalog.items.length : 0) - items.length),
      rule: 'exclude zacc-*/unicorn-module-*/synthetic:true/auto-module clones from default storefront',
    },
  };
  if (next.counts && typeof next.counts === 'object') {
    next.counts = {
      ...next.counts,
      total: items.length,
      instant: groupCount('instant'),
      professional: groupCount('professional'),
      enterprise: groupCount('enterprise'),
      strategic: groupCount('strategic'),
      frontier: groupCount('frontier'),
      vertical: groupCount('vertical'),
    };
    // Public storefront honesty: aspirational / synthetic shelf counts must
    // reflect what is actually listed, not the internal full catalog.
    if (!includeSynthetic) {
      next.counts.strategicPackages = groupCount('billion-scale-package') + groupCount('strategic-package');
      next.counts.activationProducts = groupCount('billion-scale-activation');
      next.counts.futurePrimitives = groupCount('future-invention');
      next.counts.unicornAuto = groupCount('unicorn-auto-module') + groupCount('auto-module');
      next.counts.zacc = groupCount('zacc');
      next.counts.synthetic = items.filter((x) => x && x.synthetic === true).length;
    }
  }
  return next;
}

module.exports = {
  isSyntheticCatalogItem,
  isAspirationalCatalogItem,
  isGhostMeteredItem,
  isLegacyUndeliverableItem,
  isFreeToolItem,
  isPublicAliasItem,
  hasFulfillmentRecipe,
  hasExplicitFulfillmentRecipe,
  isPhysicalOrDropshipItem,
  filterPublicCatalogItems,
  applyPublicCatalogFilter,
  wantsIncludeSynthetic,
  truthyQueryFlag,
  CURATED_RECIPE_GROUPS,
  ASPIRATIONAL_GROUPS,
  CANONICAL_CORE_PLAN_IDS,
  GHOST_METERED_IDS,
  LEGACY_UNDELIVERABLE_IDS,
  FREE_TOOL_IDS,
  PUBLIC_ALIAS_IDS,
};
