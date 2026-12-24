'use strict';
/**
 * PR-A money services: Agency White-Label Audit + Monitor, Done-For-You
 * Fix Implementation, AI Citation & Competitor Monitor.
 * Catalog consistency, BTC payable pricing, sample links, generator
 * outputs, and checkout wiring smoke.
 */
const assert = require('node:assert/strict');

process.env.NODE_ENV = 'test';
process.env.DISABLE_SELF_MUTATION = '1';

const instant = require('../src/commerce/instant-catalog');
const shelf = require('../src/commerce/public-shelf');
const samples = require('../src/commerce/public-samples');
const buyability = require('../src/commerce/commerce-buyability');
const money = require('../src/commerce/money-services');
const shelfDelivery = require('../src/commerce/shelf-delivery');
const negotiator = require('../backend/modules/priceNegotiator');

const EXPECTED = {
  'instant-agency-audit-5': { priceUSD: 149, billing: 'monthly', sample: 'agency-audit-monitor' },
  'instant-agency-audit-20': { priceUSD: 299, billing: 'monthly', sample: 'agency-audit-monitor' },
  'instant-agency-audit-50': { priceUSD: 499, billing: 'monthly', sample: 'agency-audit-monitor' },
  'instant-dfy-fix-starter': { priceUSD: 299, billing: null, sample: 'dfy-fix-implementation' },
  'instant-dfy-fix-growth': { priceUSD: 599, billing: null, sample: 'dfy-fix-implementation' },
  'instant-dfy-fix-scale': { priceUSD: 999, billing: null, sample: 'dfy-fix-implementation' },
  'instant-citation-monitor-starter': { priceUSD: 99, billing: 'monthly', sample: 'citation-competitor-monitor' },
  'instant-citation-monitor-growth': { priceUSD: 149, billing: 'monthly', sample: 'citation-competitor-monitor' },
  'instant-citation-monitor-scale': { priceUSD: 249, billing: 'monthly', sample: 'citation-competitor-monitor' },
};
const IDS = Object.keys(EXPECTED);

// 1) Catalog consistency: one record per SKU, exact prices/billing/inputs.
const all = instant.all();
for (const id of IDS) {
  const rows = all.filter((r) => r.id === id);
  assert.equal(rows.length, 1, id + ' exactly one catalog record');
  const row = rows[0];
  assert.equal(row.priceUSD, EXPECTED[id].priceUSD, id + ' price');
  assert.equal(row.billing || null, EXPECTED[id].billing, id + ' billing');
  assert.ok(row.title && row.description.includes('$' + EXPECTED[id].priceUSD), id + ' description states price');
  assert.ok(Array.isArray(row.inputs) && row.inputs.length >= 3, id + ' intake fields');
  assert.ok(row.inputs.some((f) => f.key === 'email'), id + ' delivery email intake');
  assert.ok(!/white[-_]?label/i.test(id), id + ' id must not trip enterprise fulfillment gate');
}
// Intake specifics.
const agencyInputs = instant.byId('instant-agency-audit-20').inputs.map((f) => f.key);
for (const k of ['agencyName', 'logoUrl', 'brandColor', 'clientDomains']) assert.ok(agencyInputs.includes(k), 'agency intake ' + k);
const dfyInputs = instant.byId('instant-dfy-fix-growth').inputs.map((f) => f.key);
for (const k of ['domain', 'handoffMethod']) assert.ok(dfyInputs.includes(k), 'dfy intake ' + k);
assert.ok(!dfyInputs.some((k) => /password|credential|login/i.test(k)), 'dfy never collects credentials');
const citationInputs = instant.byId('instant-citation-monitor-growth').inputs.map((f) => f.key);
for (const k of ['domain', 'trackedQueries', 'competitors']) assert.ok(citationInputs.includes(k), 'citation intake ' + k);

// Counts: unified catalog and shelf include all 9 exactly once.
const unified = require('../src/commerce/unified-catalog');
const unifiedIds = unified.all().map((r) => r.id);
for (const id of IDS) assert.equal(unifiedIds.filter((x) => x === id).length, 1, id + ' in unified catalog');
assert.equal(unified.summarize().products, unified.all().length, 'unified count is derived, not hardcoded');

// 2) Shelf + BTC payable + checkout wiring smoke.
const shelfRows = shelf.publicShelf();
for (const id of IDS) {
  const row = shelfRows.find((r) => r.id === id);
  assert.ok(row, id + ' on public shelf');
  assert.equal(row.priceFloorUsd, EXPECTED[id].priceUSD, id + ' shelf floor price');
  assert.equal(row.billing || null, EXPECTED[id].billing, id + ' shelf billing');
  // priceBtc is the discounted amount payable, never full-list.
  assert.equal(row.priceBtcPayUsd, Math.round(Math.round(row.priceUsd * 100) * 90 / 100) / 100, id + ' BTC payable USD = price -10%');
  assert.ok(row.priceBtc > 0 && row.priceBtc < row.listPriceBtc, id + ' priceBtc discounted vs listPriceBtc');
  assert.equal(row.buyable, true, id + ' buyable');
  assert.equal(row.ctaHref, '/checkout/?plan=' + id, id + ' checkout href');
  const assessed = buyability.assessBuyability(row);
  assert.equal(assessed.buyable, true, id + ' buyability gate');
  assert.equal(assessed.ctaHref, '/checkout/?plan=' + id, id + ' buyability checkout');
  // Quote path (priceNegotiator) agrees: usd = list, btc = payable.
  const quote = negotiator.getPriceSync(id, { btcRate: 50000 });
  assert.ok(quote.usd > 0, id + ' quote usd positive');
  assert.equal(quote.listUsd, EXPECTED[id].priceUSD, id + ' quote list = catalog price');
  assert.equal(quote.btcPayUsd, Math.round(quote.usd * 90) / 100, id + ' quote BTC payable USD = quote -10%');
  assert.equal(quote.btc, (quote.btcPayUsd / 50000).toFixed(8), id + ' quote BTC payable');
  assert.notEqual(quote.btc, quote.listBtc, id + ' quote BTC is not full-list');
}

// 3) Sample links: every new SKU (incl. $349+) resolves to its dated sample.
for (const id of IDS) {
  assert.equal(samples.sampleCategoryForSku(id, EXPECTED[id].priceUSD), EXPECTED[id].sample, id + ' sample category');
  const sample = samples.sampleForSku(id, EXPECTED[id].priceUSD);
  assert.ok(sample && sample.text.includes('SAMPLE'), id + ' sample file labelled');
  assert.ok(sample.text.includes(sample.date), id + ' sample dated');
  assert.ok(sample.text.includes('Fix-or-refund within 14 days'), id + ' sample refund line');
  const row = shelfRows.find((r) => r.id === id);
  assert.equal(row.sampleUrl, '/samples/' + EXPECTED[id].sample, id + ' shelf sampleUrl');
}

// 4) Generators.
const receipt = { id: 'order-test-1', amountUsd: 299 };
const fakeAudit = {
  host: 'client-one.com', score: 58, scannedAt: '2026-12-20T00:00:00.000Z',
  checks: [
    { id: 'llms_txt_present', label: 'AI Search Discovery (/llms.txt)', pass: false, fix: 'Publish /llms.txt' },
    { id: 'robots_txt_ai_crawlers', label: 'AI Crawler Access (/robots.txt)', pass: false, fix: 'Allow AI bots' },
    { id: 'structured_jsonld', label: 'AEO/GEO Schema.org JSON-LD', pass: true },
    { id: 'sitemap_present', label: 'XML Sitemap (/sitemap.xml)', pass: true },
  ],
  detectedGaps: [
    { id: 'llms_txt_present', issue: 'AI Search Discovery (/llms.txt)', fix: 'Publish /llms.txt' },
    { id: 'robots_txt_ai_crawlers', issue: 'AI Crawler Access (/robots.txt)', fix: 'Allow AI bots' },
  ],
  aiBotsBlocked: ['GPTBot'],
};

// Agency bundle contains branding + client domains + enrollment.
const bundle = money.write('instant-agency-audit-20', [
  'agencyName: Acme Agency',
  'logoUrl: https://acme.example/logo.svg',
  'brandColor: #2563eb',
  'clientDomains: client-one.com, client-two.com',
], receipt, { audits: { 'client-one.com': fakeAudit } });
assert.ok(bundle.includes('Acme Agency'), 'bundle branding name');
assert.ok(bundle.includes('https://acme.example/logo.svg'), 'bundle logo');
assert.ok(bundle.includes('#2563eb'), 'bundle brand color');
assert.ok(bundle.includes('client-one.com') && bundle.includes('client-two.com'), 'bundle client domains');
assert.ok(bundle.includes('58/100'), 'bundle uses real recorded score');
assert.ok(bundle.includes('not yet scanned'), 'unscanned client labelled, no invented score');
assert.ok(bundle.includes('Monitor enrollment record') && bundle.includes('"cadence": "weekly"'), 'bundle enrollment');
assert.ok(bundle.includes('Fix-or-refund within 14 days'), 'bundle refund line');

// DFY pack contains checklist + exact files for the given gaps only.
const pack = money.write('instant-dfy-fix-growth', [
  'domain: client-one.com',
  'handoffMethod: repo pull request',
], receipt, { audits: { 'client-one.com': fakeAudit } });
assert.ok(pack.includes('Fix checklist'), 'dfy checklist');
assert.ok(pack.includes('/llms.txt') && pack.includes('OAI-SearchBot'), 'dfy llms + robots files');
assert.ok(!pack.includes('Schema.org JSON-LD — Organization'), 'dfy does not ship files for passing checks');
assert.ok(pack.includes('never ask for passwords'), 'dfy no-credential handoff');
assert.ok(pack.includes('repo pull request'), 'dfy handoff method echoed');
assert.ok(pack.includes('Verification rescan') && pack.includes('/audit/client-one.com'), 'dfy verification rescan');
assert.ok(pack.includes('DFYWATCH/1.0') && pack.includes('deploy.sh'), 'dfy automated bundle + watcher labelled');
assert.ok(!/we (will|have) deploy/i.test(pack), 'dfy never claims deployment');
// Without an audit: verify-first, no claimed gaps.
const packNoAudit = money.write('instant-dfy-fix-starter', ['domain: unscanned.example.com'], receipt, { audits: {} });
assert.ok(packNoAudit.includes('Verify-first') && packNoAudit.includes('no gap is claimed'), 'dfy no-audit honesty');

// Citation report contains queries/competitors/alert rules, honest labels.
const report = money.write('instant-citation-monitor-growth', [
  'domain: client-one.com',
  'trackedQueries: best ai audit, llms txt generator',
  'competitors: rival-one.com, rival-two.com',
], receipt, { audits: { 'client-one.com': fakeAudit } });
assert.ok(report.includes('best ai audit') && report.includes('llms txt generator'), 'citation queries');
assert.ok(report.includes('rival-one.com') && report.includes('rival-two.com'), 'citation competitors');
assert.ok(report.includes('Competitor duel') && report.includes('not measured'), 'citation duel honest');
assert.ok(report.includes('ChatGPT Search') && report.includes('BLOCKED'), 'citation xray from real signals');
for (const rule of ['Score drop', 'Engine blocked', 'Competitor overtakes']) assert.ok(report.includes(rule), 'alert rule ' + rule);
assert.ok(report.includes('not measured') && /never fabricated/.test(report), 'citation data not fabricated');
assert.ok(report.includes('Monitor enrollment record'), 'citation enrollment');

// Shelf-delivery dispatch + sections (the paid-delivery path).
for (const id of IDS) {
  assert.ok(Array.isArray(shelfDelivery.sectionsFor(id)) && shelfDelivery.sectionsFor(id).length >= 3, id + ' deliverable sections');
}
const viaShelf = shelfDelivery.write({
  serviceId: 'instant-citation-monitor-starter',
  quoted: ['domain: client-one.com', 'trackedQueries: ai audit', 'competitors: rival-one.com'],
  receipt,
});
assert.ok(viaShelf && viaShelf.includes('AI Citation & Competitor Monitor'), 'shelf-delivery dispatch');

// Lanes: advisor can find the new services.
const advice = shelf.advise('white label audit for my agency client sites');
assert.ok(advice.primary && advice.primary.id.startsWith('instant-agency-audit-'), 'agency lane');
assert.ok(advice.primary.sampleUrl, 'advisor offer carries sampleUrl');

// 5) Service-integrity publish gate: every new SKU passes proofFor
// (shelf row, checkout href, executable recipe, delivery file sections).
const integrity = require('../src/commerce/service-integrity');
for (const id of IDS) {
  const proof = integrity.proofFor(id);
  assert.equal(proof.onShelf, true, id + ' on shelf for proof');
  assert.deepEqual(proof.failures, [], id + ' service-integrity failures');
  assert.equal(proof.pass, true, id + ' service-integrity proof');
}

console.log('money-services.test.js ok —', IDS.length, 'SKUs, shelf rows', shelfRows.length);
