'use strict';
/** Hero recurrence SKU: Website Audit Monthly Monitor $49/mo. */
const assert = require('node:assert/strict');
process.env.NODE_ENV = 'test';
process.env.DISABLE_SELF_MUTATION = '1';
const instant = require('../src/commerce/instant-catalog');
const shelf = require('../src/commerce/public-shelf');
const samples = require('../src/commerce/public-samples');
const money = require('../src/commerce/money-services');
const shelfDelivery = require('../src/commerce/shelf-delivery');
const negotiator = require('../backend/modules/priceNegotiator');
const ID = 'instant-website-audit-monitor';

const rows = instant.all().filter((r) => r.id === ID);
assert.equal(rows.length, 1, 'exactly one catalog record');
assert.equal(rows[0].priceUSD, 49);
assert.equal(rows[0].billing, 'monthly');
assert.ok(rows[0].description.includes('$49 for the first prepaid 30-day term'));
assert.ok(!rows[0].description.includes('cancel any time'), 'MONBILL/1.0: no cancel-any-time promise remains');
for (const k of ['domain', 'alertThreshold', 'email']) {
  assert.ok(rows[0].inputs.some((f) => f.key === k), 'intake ' + k);
}
const shelfRows = shelf.publicShelf();
const row = shelfRows.find((r) => r.id === ID);
assert.ok(row, 'on public shelf');
assert.equal(row.priceFloorUsd, 49);
assert.equal(row.billing, 'monthly');
assert.equal(row.priceBtcPayUsd, 44.1, 'BTC payable USD = 49 -10%');
assert.ok(row.priceBtc > 0 && row.priceBtc < row.listPriceBtc);
assert.equal(row.buyable, true);
assert.equal(row.ctaHref, '/checkout/?plan=' + ID);
assert.equal(row.sampleUrl, '/samples/website-audit-monitor');
const quote = negotiator.getPriceSync(ID, { btcRate: 50000 });
assert.equal(quote.listUsd, 49);
assert.equal(quote.btcPayUsd, Math.round(quote.usd * 90) / 100);
assert.notEqual(quote.btc, quote.listBtc);

const sample = samples.sampleForSku(ID, 49);
assert.ok(sample && sample.text.includes('SAMPLE') && sample.text.includes('2026-12-20'));
assert.ok(sample.text.includes('Fix-or-refund within 14 days'));

const audit = {
  host: 'example.com', score: 58, scannedAt: '2026-12-20T00:00:00.000Z',
  checks: [
    { id: 'llms_txt_present', label: 'AI Search Discovery (/llms.txt)', pass: false, fix: 'Publish /llms.txt' },
    { id: 'structured_jsonld', label: 'AEO/GEO Schema.org JSON-LD', pass: true },
  ],
  detectedGaps: [{ id: 'llms_txt_present', issue: 'AI Search Discovery (/llms.txt)', fix: 'Publish /llms.txt' }],
  aiBotsBlocked: ['GPTBot'],
};
const previous = {
  host: 'example.com', score: 75, scannedAt: '2026-12-13T00:00:00.000Z',
  checks: [
    { id: 'llms_txt_present', label: 'AI Search Discovery (/llms.txt)', pass: true },
    { id: 'structured_jsonld', label: 'AEO/GEO Schema.org JSON-LD', pass: true },
  ],
  detectedGaps: [],
};
const report = money.write(ID, ['domain: example.com', 'alertThreshold: 10'], { id: 'order-monitor-1' },
  { audits: { 'example.com': audit }, previousAudits: { 'example.com': previous } });
assert.ok(report.includes('Website Audit Monthly Monitor — example.com'));
assert.ok(report.includes('75/100 → 58/100 (-17 points)'), 'real drift from dated scans');
assert.ok(report.includes('Alert fired: score drop of 17 points'));
assert.ok(report.includes('autonomous monitor scheduler'));
assert.ok(report.includes('MONSCHED/1.0'));
assert.ok(report.includes('Monitor enrollment record'));
assert.ok(report.includes('Fix-or-refund within 14 days'));
const fresh = money.write(ID, ['domain: unscanned.example'], { id: 'order-monitor-2' }, {});
assert.ok(fresh.includes('not yet scanned') && fresh.includes('not measured'), 'no invented score/drift');
assert.ok(Array.isArray(shelfDelivery.sectionsFor(ID)) && shelfDelivery.sectionsFor(ID).length >= 3);
const viaShelf = shelfDelivery.write({ serviceId: ID, lines: ['domain: example.com'], receipt: { id: 'order-monitor-3' } });
assert.ok(viaShelf && viaShelf.includes('Website Audit Monthly Monitor'), 'shelf-delivery dispatch');
console.log('website-audit-monitor.test.js ok — shelf rows', shelfRows.length);
