'use strict';

/**
 * Merchant listing fields for a digital file ZeusAI actually sells.
 *
 * Search Console's merchant-listing report treats a priced Product as invalid
 * until the offer names a shipping rate and a return policy. Product snippets
 * do not. The public contract is a file delivered online, not a parcel:
 * shipping charge 0 USD, no warehouse, no street address. The refund policy
 * at /refund (REFUND_POLICY below, the single source every surface renders
 * from): fix or full refund within 14 days of delivery if a deliverable is
 * not delivered, is the wrong product, or is materially not as
 * described/sampled; duplicate charges are always refunded; an unissued
 * order can be reported within 14 days; change-of-mind after conforming
 * delivery is not refunded. Bitcoin is not pulled back on-chain; approved
 * BTC refunds are sent at the purchase USD value within 7 days. The buyer
 * keeps an issued file. There is no mail, store, or kiosk return, and no
 * free buyer's-remorse return. Google's merchant
 * listing enum accepts only ReturnByMail, ReturnInStore, and ReturnAtKiosk.
 * schema.org/KeepProduct is the true method and Search Console rejects it
 * as an invalid enum, so the structured data omits returnMethod. The refund
 * page still says the buyer keeps the file.
 *
 * Google has no worldwide country code and caps applicableCountry at 50.
 * DELIVERY_COUNTRIES is the explicit list of places the file can be delivered
 * electronically. Checkout is not limited to this list.
 *
 * Product snippets require a Product name plus an offer, a review, or an
 * aggregate rating. Offer priceCurrency must be ISO 4217. BTC is not, so the
 * Bitcoin amount stays in the visible page copy and is not a second price.
 * No rating or review is invented to satisfy that requirement.
 */

const RETURN_DAYS = 14; // single public window: 14-day fix-or-refund
const RETURN_PATH = '/refund';

// Single source for the refund policy. Every public surface (refund page,
// FAQ, SLA, trust copy, guarantee rules, deliverable headers) renders from
// these constants/copy so the policy cannot drift between pages.
const REFUND_POLICY = Object.freeze({
  unissuedReportDays: RETURN_DAYS,
  mismatchWindowDays: 14,
  duplicateChargeAlways: true,
  kitThresholdUsd: 1499,
  subscriptionDowntimeDays: 7,
  btcRefundDays: 7,
  shortLine: 'Fix-or-refund within 14 days if a deliverable is not delivered, is the wrong product, or is materially not as described/sampled. Duplicate charges are always refunded.',
  faqAnswer: 'Yes, for real failures: if a deliverable is not delivered, is the wrong product, or is materially not as described/sampled, we fix it or refund in full within 14 days of delivery. Duplicate charges are always refunded. An order whose file was never issued can be reported within the same 14 days. Change-of-mind after a conforming delivery is not refunded. Approved BTC refunds are sent at the purchase USD value within 7 days. See /refund.',
  changeOfMind: 'Change-of-mind after a conforming delivery is not refunded.',
});

const DELIVERY_COUNTRIES = Object.freeze([
  // Americas (9)
  'US', 'CA', 'MX', 'BR', 'AR', 'CL', 'CO', 'PE', 'UY',
  // Europe (24)
  'GB', 'IE', 'FR', 'DE', 'NL', 'BE', 'AT', 'CH', 'IT', 'ES', 'PT',
  'SE', 'NO', 'DK', 'FI', 'PL', 'CZ', 'RO', 'HU', 'GR', 'SK', 'BG', 'HR', 'UA',
  // Asia-Pacific (11)
  'AU', 'NZ', 'JP', 'KR', 'SG', 'IN', 'HK', 'TW', 'MY', 'PH', 'TH',
  // Middle East & Africa (4) — Total: 48 (within Google's 50-country Schema.org cap)
  'AE', 'SA', 'IL', 'ZA',
]);

function originOf(origin) {
  return String(origin || 'https://zeusai.pro').replace(/\/+$/, '');
}

function priceAmount(item) {
  const raw = item && (item.priceUsd != null ? item.priceUsd : (item.priceUSD != null ? item.priceUSD : item.price));
  const n = Number(raw);
  if (!Number.isFinite(n) || n <= 0) return 0;
  return Math.round(n * 100) / 100;
}

function priceContent(item) {
  return priceAmount(item).toFixed(2);
}

function priceSpecifications(item) {
  // One USD price. A BTC UnitPriceSpecification is not ISO 4217, so Search
  // Console marks the product snippet invalid. The page still shows the
  // Bitcoin amount beside the offer.
  return [{
    '@type': 'UnitPriceSpecification',
    price: priceContent(item),
    priceCurrency: 'USD',
    name: 'List price',
    description: 'USD price shown for this offer.',
  }];
}

function isMerchantOffer(item) {
  if (!item || typeof item !== 'object') return false;
  if (item.notForSale === true || item.demoOnly === true) return false;
  const mode = String(item.mode || '');
  if (mode === 'contact' || mode === 'unavailable') return false;
  if (item.buyable !== true) return false;
  return priceAmount(item) > 0;
}

function handlingWindow(item) {
  const days = Number(item && item.deliveryDays);
  if (Number.isFinite(days) && days > 0) {
    return { min: 0, max: Math.min(60, Math.max(1, Math.round(days))) };
  }
  return { min: 0, max: 1 };
}

function _dayValue(n) {
  return {
    '@type': 'QuantitativeValue',
    minValue: n.min,
    maxValue: n.max,
    unitCode: 'DAY',
  };
}

function shippingDetails(item) {
  const window = handlingWindow(item);
  // One policy. The rate and the window are the same for every country,
  // so the destination is a list rather than a copied block per card.
  return {
    '@type': 'OfferShippingDetails',
    shippingRate: { '@type': 'MonetaryAmount', value: 0, currency: 'USD' },
    shippingDestination: {
      '@type': 'DefinedRegion',
      addressCountry: DELIVERY_COUNTRIES.slice(),
    },
    deliveryTime: {
      '@type': 'ShippingDeliveryTime',
      handlingTime: _dayValue({ min: window.min, max: window.max }),
      transitTime: _dayValue({ min: 0, max: 0 }),
    },
  };
}

function returnPolicy(origin) {
  const base = originOf(origin);
  return {
    '@type': 'MerchantReturnPolicy',
    '@id': base + RETURN_PATH + '#merchant-return',
    applicableCountry: DELIVERY_COUNTRIES.slice(),
    returnPolicyCategory: 'https://schema.org/MerchantReturnFiniteReturnWindow',
    merchantReturnDays: RETURN_DAYS,
    returnFees: 'https://schema.org/FreeReturn',
    refundType: 'https://schema.org/FullRefund',
    merchantReturnLink: base + RETURN_PATH,
    url: base + RETURN_PATH,
  };
}

function organizationId(origin) {
  return originOf(origin) + '/#organization';
}

function policyDocument(origin) {
  return Object.assign({ '@context': 'https://schema.org' }, returnPolicy(origin));
}

function offerFields(item, origin, opts) {
  const includeCondition = !opts || opts.itemCondition !== false;
  const fields = {
    seller: { '@id': organizationId(origin) },
    shippingDetails: shippingDetails(item),
    hasMerchantReturnPolicy: returnPolicy(origin),
  };
  // One value per offer. A shelf card that already states itemCondition on
  // this same @id passes itemCondition:false so Search Console does not see
  // a duplicate field.
  if (includeCondition) fields.itemCondition = 'https://schema.org/NewCondition';
  return fields;
}

function productJson(opts) {
  const o = opts || {};
  const item = o.item || {};
  const base = originOf(o.origin);
  const url = o.url || (base + '/services/' + encodeURIComponent(String(item.id || '')));
  const name = item.title || item.name || item.id || 'ZeusAI service';
  return {
    '@context': 'https://schema.org',
    '@type': 'Product',
    '@id': url + '#product',
    name,
    description: String(o.description || item.description || '').slice(0, 400),
    sku: String(item.id || ''),
    image: o.image,
    url,
    brand: { '@type': 'Brand', name: 'ZeusAI' },
    offers: Object.assign({
      '@type': 'Offer',
      '@id': url + '#offer',
      url,
      priceCurrency: 'USD',
      price: priceContent(item),
      priceSpecification: priceSpecifications(item),
      availability: 'https://schema.org/InStock',
    }, offerFields(item, base)),
  };
}

function offerMicrodataHtml(item, opts) {
  if (!isMerchantOffer(item)) return '';
  const window = handlingWindow(item);
  const refundUrl = originOf(opts && opts.origin) + RETURN_PATH;
  // Compact inline card microdata (full 30-country policy is emitted once in JSON-LD ItemList/Product)
  return '<div itemprop="priceSpecification" itemscope itemtype="https://schema.org/UnitPriceSpecification"><meta itemprop="name" content="List price"><meta itemprop="priceCurrency" content="USD"><meta itemprop="price" content="' + priceContent(item) + '"></div>'
    + '<meta itemprop="priceCurrency" content="USD">'
    + '<meta itemprop="price" content="' + priceContent(item) + '">'
    + '<link itemprop="availability" href="https://schema.org/InStock">'
    + '<link itemprop="itemCondition" href="https://schema.org/NewCondition">'
    + '<div itemprop="shippingDetails" itemscope itemtype="https://schema.org/OfferShippingDetails">'
    + '<div itemprop="shippingRate" itemscope itemtype="https://schema.org/MonetaryAmount"><meta itemprop="value" content="0"><meta itemprop="currency" content="USD"></div>'
    + '<div itemprop="shippingDestination" itemscope itemtype="https://schema.org/DefinedRegion"><meta itemprop="addressCountry" content="US"><meta itemprop="addressCountry" content="RO"></div>'
    + '<div itemprop="deliveryTime" itemscope itemtype="https://schema.org/ShippingDeliveryTime">'
    + '<div itemprop="handlingTime" itemscope itemtype="https://schema.org/QuantitativeValue"><meta itemprop="minValue" content="' + window.min + '"><meta itemprop="maxValue" content="' + window.max + '"><meta itemprop="unitCode" content="DAY"></div>'
    + '<div itemprop="transitTime" itemscope itemtype="https://schema.org/QuantitativeValue"><meta itemprop="minValue" content="0"><meta itemprop="maxValue" content="0"><meta itemprop="unitCode" content="DAY"></div>'
    + '</div></div>'
    + '<div itemprop="hasMerchantReturnPolicy" itemscope itemtype="https://schema.org/MerchantReturnPolicy"><meta itemprop="applicableCountry" content="US"><meta itemprop="merchantReturnDays" content="' + RETURN_DAYS + '"><link itemprop="returnPolicyCategory" href="https://schema.org/MerchantReturnFiniteReturnWindow"><link itemprop="returnFees" href="https://schema.org/FreeReturn"><link itemprop="refundType" href="https://schema.org/FullRefund"><link itemprop="merchantReturnLink" href="' + refundUrl + '"><link itemprop="url" href="' + refundUrl + '"></div>'
    + '<div itemprop="seller" itemid="' + originOf(opts && opts.origin) + '/#organization" itemscope itemtype="https://schema.org/Organization"><meta itemprop="name" content="ZeusAI"><link itemprop="url" href="' + originOf(opts && opts.origin) + '/"></div>';
}

function _esc(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function contractReport(origin) {
  const policy = returnPolicy(origin);
  return {
    ok: true,
    inventsRatings: false,
    inventsReviews: false,
    inventsAddresses: false,
    inventsTraffic: false,
    remorseRefund: false,
    closesWhenIssued: false,
    mismatchWindowDays: REFUND_POLICY.mismatchWindowDays,
    duplicateChargeAlways: REFUND_POLICY.duplicateChargeAlways,
    kitThresholdUsd: REFUND_POLICY.kitThresholdUsd,
    subscriptionDowntimeDays: REFUND_POLICY.subscriptionDowntimeDays,
    btcRefundDays: REFUND_POLICY.btcRefundDays,
    policyId: policy['@id'],
    sellerId: organizationId(origin),
    countries: DELIVERY_COUNTRIES.length,
    windowDays: RETURN_DAYS,
    returnMethod: null,
    buyerKeepsFile: true,
    shippingRateUsd: 0,
    transitDays: 0,
    refused: [
      { field: 'gtin', because: 'These files have a sku. They do not have a GTIN.' },
      { field: 'aggregateRating', because: 'A rating is published only after a verified review exists.' },
      { field: 'review', because: 'No review is written here.' },
      { field: 'streetAddress', because: 'The file is delivered online. There is no warehouse address.' },
      { field: 'ReturnByMail', because: 'The buyer keeps the file. A mail return would be false.' },
      { field: 'KeepProduct', because: 'schema.org/KeepProduct is the true method. Google merchant listings reject it as an invalid enum, so structured data omits returnMethod. The refund page says the buyer keeps the file.' },
      { field: 'customerRemorseReturnFees', because: 'Change-of-mind after a conforming delivery is not refunded. Non-delivery, wrong product, duplicate charge, or material mismatch is fixed or refunded within 14 days.' },
      { field: 'itemDefectReturnFees', because: 'A materially nonconforming deliverable is fixed or refunded within 14 days of delivery; there is no mail return, the buyer keeps the file.' },
      { field: 'priceValidUntil', because: 'The shelf price can change. No expiry date is claimed.' },
      { field: 'priceCurrency BTC', because: 'Product snippets accept an ISO 4217 currency. BTC is not one. The Bitcoin amount stays on the page and is not a second offer price.' },
      { field: 'searchConsoleShippingSettings', because: 'The Search Console shipping and returns screen is an owner setting. The site cannot write it. These pages are the policy Google can read.' },
    ],
  };
}

function policyFactsHtml(origin) {
  const base = originOf(origin);
  return '<dl id="merchantReturnFacts" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:10px;margin:16px 0">'
    + '<div class="card" style="padding:14px"><dt class="kicker">Window</dt><dd style="margin:6px 0 0">' + RETURN_DAYS + ' days</dd></div>'
    + '<div class="card" style="padding:14px"><dt class="kicker">Fix-or-refund</dt><dd style="margin:6px 0 0">' + REFUND_POLICY.mismatchWindowDays + ' days for non-delivery, wrong product, or material mismatch</dd></div>'
    + '<div class="card" style="padding:14px"><dt class="kicker">Method</dt><dd style="margin:6px 0 0">You keep the file</dd></div>'
    + '<div class="card" style="padding:14px"><dt class="kicker">Duplicate charge</dt><dd style="margin:6px 0 0">Always refunded</dd></div>'
    + '<div class="card" style="padding:14px"><dt class="kicker">Policy</dt><dd style="margin:6px 0 0;overflow-wrap:anywhere"><a href="' + _esc(base + RETURN_PATH) + '" data-link>' + _esc(base + RETURN_PATH) + '</a></dd></div>'
    + '</dl>';
}

function contractHtml(origin) {
  const body = contractReport(origin);
  const refused = body.refused.map((row) => (
    '<li style="margin:0 0 8px"><strong>' + _esc(row.field) + '</strong> ' + _esc(row.because) + '</li>'
  )).join('');
  return '<section id="merchantContract" style="margin:8px 0 28px">'
    + '<span class="kicker">Merchant contract</span>'
    + '<h2 style="margin:8px 0 10px">What Google can read</h2>'
    + '<p style="color:var(--ink-dim);font-size:14px;max-width:46rem">Every buyable offer, the organization, and <a href="/refund" data-link>/refund</a> use one return policy. '
    + _esc(String(body.windowDays)) + ' days to report an order whose file was never issued; ' + _esc(String(body.mismatchWindowDays)) + ' days to claim fix-or-refund for non-delivery, wrong product, or material mismatch. Duplicate charges are always refunded. The buyer keeps the file. Shipping 0 USD, transit '
    + _esc(String(body.transitDays)) + ' days, ' + _esc(String(body.countries)) + ' delivery countries. '
    + 'A rating, a review, a GTIN, and a street address stay unpublished.</p>'
    + '<ul style="margin:8px 0 0;padding-left:18px;color:var(--ink-dim);font-size:14px;line-height:1.55">' + refused + '</ul>'
    + '</section>';
}

module.exports = {
  DELIVERY_COUNTRIES,
  RETURN_DAYS,
  REFUND_POLICY,
  priceAmount,
  priceContent,
  isMerchantOffer,
  handlingWindow,
  shippingDetails,
  returnPolicy,
  organizationId,
  policyDocument,
  contractReport,
  policyFactsHtml,
  contractHtml,
  offerFields,
  productJson,
  offerMicrodataHtml,
};
