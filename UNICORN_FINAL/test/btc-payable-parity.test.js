'use strict';

// WP-112 + WP-113 parity — repair wave 1 (council audits 2026-12-30).
//
// WP-112: ONE payable BTC amount per SKU. The amount a buyer (human or
// agent) actually pays in BTC is the discounted payable — list less
// COMMERCE_BTC_DISCOUNT_PCT (default 10%) — exactly as priceBtc and
// /llms.txt document. paymentOptions[].btcAmount and dynamicPrice.btc
// must equal priceBtc, never the full-list conversion.
//
// WP-113: the promoted entry tiers ($9 Express, $19 Fix Pack) are real
// catalog SKUs whose buy surfaces route to their existing checkout
// plans (unicorn:llms-express, unicorn:ai-fix-pack), and every
// promoted ladder rung has a matching catalog SKU.

process.env.NODE_ENV = 'test';
process.env.DISABLE_SELF_MUTATION = '1';

const assert = require('assert');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const negotiator = require('../backend/modules/priceNegotiator');
const commercialLayer = require('../backend/modules/commercial-layer');
const shelf = require('../src/commerce/public-shelf');
const instantCatalog = require('../src/commerce/instant-catalog');
const unifiedCatalog = require('../src/commerce/unified-catalog');
const R = require('../src/site/rearrangement');

let passed = 0;
async function check(name, fn) {
  await fn();
  passed += 1;
  console.log('  ok - ' + name);
}

async function main() {
  await check('btcPayUsd pins the discount: $49 -> $44.10, $19 -> $17.10, $9 -> $8.10', () => {
    assert.strictEqual(negotiator.btcPayUsd(49), 44.1);
    assert.strictEqual(negotiator.btcPayUsd(19), 17.1);
    assert.strictEqual(negotiator.btcPayUsd(9), 8.1);
    assert.strictEqual(negotiator.BTC_DISCOUNT_PCT, 10);
  });

  await check('priceNegotiator quote: btc is the discounted payable, listBtc the full conversion', () => {
    const q = negotiator.getPriceSync('instant-website-audit', { basePrice: 49, btcRate: 50000 });
    assert.ok(q.usd > 0, 'quote has a USD price');
    assert.strictEqual(q.btcPayUsd, negotiator.btcPayUsd(q.usd));
    assert.strictEqual(q.btc, (q.btcPayUsd / 50000).toFixed(8));
    assert.strictEqual(q.listBtc, (q.usd / 50000).toFixed(8));
    assert.ok(Number(q.btc) < Number(q.listBtc), 'payable is under the full-list conversion');
  });

  await check('every shelf SKU: priceBtc is the discounted payable at the record spot', () => {
    const rows = shelf.publicShelf();
    assert.ok(rows.length >= 87, 'shelf carries the 85 SKUs + the 2 entry tiers');
    for (const row of rows) {
      if (!(row.priceUsd > 0)) continue;
      assert.strictEqual(row.priceBtcPayUsd, negotiator.btcPayUsd(row.priceUsd), row.id + ': priceBtcPayUsd');
      assert.ok(row.listPriceBtc > 0, row.id + ': listPriceBtc present');
      assert.ok(row.priceBtc < row.listPriceBtc, row.id + ': priceBtc is discounted, not full list');
      const spot = row.priceUsd / row.listPriceBtc;
      const expected = row.priceBtcPayUsd / spot;
      assert.ok(Math.abs(row.priceBtc - expected) < 2e-8, row.id + ': priceBtc == priceBtcPayUsd / spot');
    }
  });

  await check('priceServices realigns dynamicPrice/paymentOptions to priceBtc (WP-112)', () => {
    const bogus = [{
      id: 'instant-website-audit',
      title: 'Instant Website SEO, AI-Search & Security Audit',
      price: 49,
      dynamicPrice: { usd: 49, btc: 0.001, usdPerBtc: 49000, source: 'test-full-list' },
      paymentOptions: [{ method: 'BTC', btcAddress: 'bc1qtest', btcAmount: 0.001, btcUri: 'bitcoin:bc1qtest?amount=0.001' }],
    }];
    const out = commercialLayer.priceServices(bogus);
    const row = out.find((r) => r.id === 'instant-website-audit');
    assert.ok(row, 'priced audit row present');
    const payable = Number(row.priceBtc);
    assert.ok(payable > 0, 'priceBtc present');
    assert.strictEqual(row.paymentOptions[0].btcAmount, payable, 'paymentOptions[].btcAmount == priceBtc');
    assert.strictEqual(row.dynamicPrice.btc, payable, 'dynamicPrice.btc == priceBtc');
    assert.ok(String(row.paymentOptions[0].btcUri).includes('amount=' + row.priceBtc), 'payment btcUri carries the payable amount');
  });

  await check('site enrich source carries the discount rule (WP-112 static contract)', () => {
    const src = fs.readFileSync(path.join(ROOT, 'src/index.js'), 'utf8');
    const start = src.indexOf('async function enrichServicesWithLivePricing');
    assert.ok(start >= 0, 'enrich function present');
    const body = src.slice(start, src.indexOf('\n}\n', start));
    assert.ok(body.includes('_btcPayUsd(priceUsd)'), 'enrich computes the payable via _btcPayUsd');
    assert.ok(!body.includes('usdToBtc(priceUsd, usdPerBtc)'), 'enrich must not convert the full list price into the payment amount');
    assert.ok(body.includes('btcAmount: priceBtc'), 'paymentOptions carry the payable priceBtc');
    const master = src.slice(src.indexOf('async function buildMasterCatalog'), src.indexOf('const _masterCatalogCache'));
    assert.ok(master.includes('usdToBtc(_btcPayUsd(item.priceUsd), usdPerBtc)'), 'master catalog priceBtc is the discounted payable');
    assert.ok(master.includes('item.checkoutPlan'), 'master catalog buyUrl honors checkoutPlan');
  });

  await check('entry tiers are catalog SKUs with checkout plans (WP-113)', () => {
    const express = instantCatalog.byId('instant-llms-express');
    assert.ok(express, 'instant-llms-express exists in instant-catalog');
    assert.strictEqual(express.priceUSD, 9);
    assert.strictEqual(express.checkoutPlan, 'unicorn:llms-express');
    const fix = instantCatalog.byId('instant-ai-fix-pack');
    assert.ok(fix, 'instant-ai-fix-pack exists in instant-catalog');
    assert.strictEqual(fix.priceUSD, 19);
    assert.strictEqual(fix.checkoutPlan, 'unicorn:ai-fix-pack');
    const unifiedIds = new Set(unifiedCatalog.all().map((p) => p.id));
    assert.ok(unifiedIds.has('instant-llms-express'), 'unified catalog carries the Express SKU');
    assert.ok(unifiedIds.has('instant-ai-fix-pack'), 'unified catalog carries the Fix Pack SKU');
    const fixUnified = unifiedCatalog.byId('instant-ai-fix-pack');
    assert.strictEqual(fixUnified.checkoutPlan, 'unicorn:ai-fix-pack', 'checkoutPlan survives unified normalization');
  });

  await check('entry tiers are buyable on the shelf, CTA at their existing checkout plans (WP-113)', () => {
    const express = shelf.byId('instant-llms-express');
    assert.ok(express && express.buyable === true, 'Express SKU is buyable');
    assert.strictEqual(express.priceUsd, 9);
    assert.strictEqual(express.priceBtcPayUsd, 8.1);
    assert.strictEqual(express.ctaHref, '/checkout/?plan=unicorn%3Allms-express');
    const fix = shelf.byId('instant-ai-fix-pack');
    assert.ok(fix && fix.buyable === true, 'Fix Pack SKU is buyable');
    assert.strictEqual(fix.priceUsd, 19);
    assert.strictEqual(fix.priceBtcPayUsd, 17.1);
    assert.strictEqual(fix.ctaHref, '/checkout/?plan=unicorn%3Aai-fix-pack');
  });

  await check('homepage ladder: Fix Pack lands on its checkout; every promoted plan rung has a catalog SKU (WP-113)', () => {
    const src = fs.readFileSync(path.join(ROOT, 'src/site/rearrangement.js'), 'utf8');
    assert.ok(!src.includes("rung('/services#bundles', '$19 Fix Pack')"), 'ladder no longer points the Fix Pack at the bundles anchor');
    assert.ok(src.includes("rung('/checkout/?plan=unicorn%3Aai-fix-pack', '$19 Fix Pack')"), 'ladder Fix Pack rung lands on its checkout plan');
    assert.ok(!src.includes('<a href="/services#bundles" style="color:#fff">$19 Fix Pack</a>'), 'funnel strip Fix Pack link no longer points at the bundles anchor');
    const plans = new Set(instantCatalog.all().map((p) => p.checkoutPlan).filter(Boolean));
    const rungs = [...src.matchAll(/rung\('\/checkout\/\?plan=unicorn%3A([a-z0-9-]+)', '(\$[0-9]+[^']*)'\)/g)];
    assert.ok(rungs.length >= 2, 'ladder promotes at least the $9 and $19 checkout rungs');
    for (const [, plan, label] of rungs) {
      assert.ok(plans.has('unicorn:' + plan), 'ladder rung ' + label + ' has a matching catalog SKU (checkoutPlan unicorn:' + plan + ')');
    }
    const home = R.transformHtml('<!doctype html><html><head></head><body><main><section id="freeToolsHubHome"></section></main></body></html>', { route: '/', shelfCount: 87 });
    assert.ok(home.includes('href="/checkout/?plan=unicorn%3Aai-fix-pack"><b>$19 Fix Pack</b>'), 'rendered homepage ladder links the Fix Pack to its checkout');
  });

  console.log(`✅ btc-payable-parity: ${passed} tests passed`);
  process.exit(0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});

// CI trigger nudge: no functional change.
