'use strict';

process.env.NODE_ENV = 'test';
process.env.DISABLE_SELF_MUTATION = '1';

const assert = require('node:assert/strict');
const pn = require('../backend/modules/priceNegotiator');
const money = require('../src/commerce/money-catalog');
const instant = require('../src/commerce/instant-catalog');
const enterprise = require('../src/commerce/enterprise-catalog');

function expectNegotiated(row) {
  const floor = Number(row.priceUSD != null ? row.priceUSD : row.priceUsd);
  const list = Math.round(floor * 100) / 100;
  const quote = pn.getPriceSync(row.id, { userId: null, btcRate: 80000 });
  // Public USD is the catalog list price (card/PayPal). quote.btc is the
  // discounted amount payable in Bitcoin (PR5): list minus the 10% BTC
  // discount, converted at spot — identical semantics to checkout.
  // The full-list conversion is only exposed labelled as listBtc.
  assert.equal(quote.ok, true, row.id + ' ' + quote.error);
  assert.equal(quote.usd, list, row.id + ' public usd ' + quote.usd + ' list ' + list);
  assert.equal(quote.listUsd, list, row.id);
  assert.equal(quote.btcPayUsd, Math.round(list * 90) / 100, row.id);
  assert.equal(quote.btc, (quote.btcPayUsd / 80000).toFixed(8), row.id);
  assert.equal(quote.listBtc, (list / 80000).toFixed(8), row.id);
  assert.equal(quote.btcDiscountPct, 10, row.id);
  assert.notEqual(quote.baseSource, 'fallback-default', row.id);
}

const rows = []
  .concat(instant.all() || [])
  .concat(enterprise.all() || [])
  .concat(money.shelfRows() || []);
assert.ok(rows.length >= 55, 'catalog should cover the public shelf');
for (const row of rows) {
  if (!row || !row.id || !(Number(row.priceUSD || row.priceUsd) > 0)) continue;
  expectNegotiated(row);
}

const unknown = pn.getPriceSync('nonexistent-xyz-abc-price-check', { userId: null, btcRate: 80000 });
assert.equal(unknown.ok, false);
assert.equal(unknown.error, 'no_catalog_price');

const audit = pn.getPriceSync('website-audit', { userId: null, btcRate: 80000 });
assert.equal(audit.ok, true);
assert.equal(audit.serviceId, 'instant-website-audit');
assert.equal(audit.usd, 49);
assert.equal(audit.listUsd, 49);
assert.equal(audit.btcPayUsd, 44.1);
assert.equal(audit.btc, (44.1 / 80000).toFixed(8));
// No-rate fallback hint is also discounted payable, never full list.
const auditFallback = pn.getPriceSync('website-audit', { userId: null });
assert.ok(Number(auditFallback.btc) < Number(auditFallback.listBtc), 'fallback btc must be discounted');
assert.equal(auditFallback.btc, (Number(auditFallback.listBtc) * 0.9).toFixed(8));

console.log('price-negotiator-catalog.test.js: ok', rows.length);
