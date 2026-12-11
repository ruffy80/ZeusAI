'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const usc = require('../backend/modules/unicorn-sovereign-catalog');
const ussb = require('../backend/modules/unicorn-site-synaptic-bridge');
const commerce = require('../src/site/sovereign-commerce');
const mp = require('../src/site/unicorn-marketplace-page');

test('USC/1.0 + USSB/1.0 expose 84+ unified 100% buyable SKUs across Unicorn, Enterprise & Academy + dropship-listing-desk buyable', () => {
  const exp = usc.listExpansionProducts();
  assert.ok(exp.length >= 26, `Expected >= 26 expansion SKUs, got ${exp.length}`);
  assert.ok(usc.getById('unicorn:ai-fix-pack'), '$19 AI-Readiness Drop-In Fix Pack SKU must be registered');

  const unified = ussb.getUnifiedCatalog();
  assert.ok(unified.items.length >= 84, `Expected >= 84 unified SKUs, got ${unified.items.length}`);
  const unbuyable = unified.items.filter((i) => !i.buyable);
  assert.equal(unbuyable.length, 0, `Unbuyable SKUs: ${JSON.stringify(unbuyable)}`);

  const cb = require('../src/commerce/commerce-buyability');
  const mc = require('../src/commerce/money-catalog');
  const desk = cb.assessBuyability(mc.byId('dropship-listing-desk'));
  assert.equal(desk.buyable, true, 'dropship-listing-desk digital file must be buyable');
});

test('Autonomous Bundle Quoter applies -15% (2-3 SKUs) and -25% (4+ SKUs) + -10% BTC', () => {
  const q2 = usc.quoteAutonomousBundle(['unicorn:witness-notary-api', 'unicorn:zero-key-organic-distribution']);
  assert.equal(q2.ok, true);
  assert.equal(q2.synergyDiscountPct, 15);
  assert.equal(q2.subtotalUsd, 178);
  assert.equal(q2.finalUsd, 151.3);

  const q4 = usc.quoteAutonomousBundle([
    'unicorn:witness-notary-api',
    'unicorn:ai-search-drift-shield',
    'academy:campus-crypto-trading',
    'academy:campus-ai-automation',
  ]);
  assert.equal(q4.ok, true);
  assert.equal(q4.synergyDiscountPct, 25);
  assert.ok(q4.bundleSku.startsWith('unicorn:bundle-'));
  assert.ok(q4.rails.btc.includes('&rail=btc'));
});

test('sovereign-commerce creates real orders for unicorn:* SKUs and renders Trusted-Types marketplace HTML', async () => {
  const createdRaw = await commerce.createOrder({}, {
    serviceId: 'unicorn:mcp-a2a-enterprise-bridge',
    qty: 1,
    email: 'unicorn-buyer@zeusai.pro',
  });
  assert.equal(createdRaw.error, undefined);
  const order = createdRaw.order || createdRaw;
  assert.equal(order.subtotal_fiat, 349);
  assert.ok(order.orderId);

  const html = mp.renderMarketplaceHtml('noncexyz');
  assert.ok(html.includes('Unicorn Autonomous Module Store'));
  assert.ok(html.includes('trustedTypes.createPolicy'));
  assert.ok(html.includes('nonce="noncexyz"'));
  assert.ok(html.includes('unicorn:witness-notary-api'));
});

test('sovereign-commerce applies -10% BTC discount on unicorn:* and seals unicorn:bundle-* across all client rails', async () => {
  const btcSingle = await commerce.createOrder({}, {
    serviceId: 'unicorn:ai-cfo-agent',
    qty: 1,
    rail: 'btc',
    amountUsd: 1, // tamper attempt must be ignored
  });
  assert.equal(btcSingle.error, undefined);
  assert.equal((btcSingle.order || btcSingle).subtotal_fiat, 359.1);

  const ppSingle = await commerce.createOrder({}, {
    serviceId: 'unicorn:ai-cfo-agent',
    qty: 1,
    rail: 'paypal',
    amountUsd: 1,
  });
  assert.equal(ppSingle.error, undefined);
  assert.equal((ppSingle.order || ppSingle).subtotal_fiat, 399);

  const quote = usc.quoteAutonomousBundle(['unicorn:ai-cfo-agent', 'unicorn:ai-sdr-sales-closer']);
  assert.equal(quote.ok, true);
  assert.ok(quote.bundleToken);
  const btcBundle = await commerce.createOrder({}, {
    serviceId: quote.bundleSku,
    qty: 1,
    rail: 'btc',
    bundleToken: quote.bundleToken,
  });
  assert.equal(btcBundle.error, undefined);
  const bOrder = btcBundle.order || btcBundle;
  assert.equal(bOrder.subtotal_fiat, quote.btcFinalUsd);
  assert.deepEqual(bOrder.meta && bOrder.meta.bundleIds, ['unicorn:ai-cfo-agent', 'unicorn:ai-sdr-sales-closer']);

  const fs = require('fs');
  const path = require('path');
  const clientSrc = fs.readFileSync(path.join(__dirname, '..', 'src', 'site', 'v2', 'client.js'), 'utf8');
  assert.ok(clientSrc.includes("currency: 'USD', rail: 'btc'"), 'sovereignBuy must pass rail: btc');
  assert.ok(clientSrc.includes("const urlBundleTok = urlSearch.get('bundleToken')"), 'sovereignBuy must forward bundleToken');
  assert.ok(clientSrc.includes("if (urlBundleTok) createBody.bundleToken = urlBundleTok;"), 'startCatalogRail must forward bundleToken');
});
