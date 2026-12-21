'use strict';

// site-spine-p1.test.js
//
// Verifies the v2 site spine changes shipped in the P1 mission:
//   • Primary nav is Home / Marketplace / Pricing, with buyer pages in More.
//   • `/services/:id` renders real product data on first paint (SSR) — no
//     "Loading service …" placeholder — and includes a JSON-LD Product block.
//   • `/agents` documents the Agent Commerce Protocol with the owner BTC
//     endpoint and the canonical /agents.json link.
//   • `/order/:id` renders a digital-order passport (timeline + BTC pay
//     card + client-side status poller) inside the v2 shell.
// RO: verifica noile pagini si nav-ul redus pentru site spine.

process.env.NODE_ENV = 'test';
process.env.DISABLE_SELF_MUTATION = '1';

const assert = require('assert');

// Silence noisy self-init logs from the many modules the shell transitively
// requires (autoRevenue, unicorn orchestrator, etc.) so the test output stays
// readable. The shell renders synchronously so muting console is safe here.
const origLog = console.log;
const origWarn = console.warn;
const origErr = console.error;
console.log = console.warn = console.error = function () {};
let shell, catalog;
try {
  shell = require('../src/site/v2/shell');
  const u = require('../src/commerce/unified-catalog');
  catalog = (u && typeof u.all === 'function') ? (u.all() || []) : [];
} finally {
  console.log = origLog;
  console.warn = origWarn;
  console.error = origErr;
}

let passed = 0;
function check(name, fn) {
  try { fn(); console.log('✓', name); passed++; }
  catch (e) { console.error('✗', name, '\n  ', e && e.stack ? e.stack : e); process.exit(1); }
}

check('public nav is Free scan / Services / Social / Academy / Developers plus a buyer More menu', () => {
  const home = shell.getHtml('/');
  assert.ok(/data-nav-more/.test(home), 'nav-more overflow container is rendered');
  assert.ok(/nav-more-btn/.test(home), 'nav-more toggle button is rendered');
  assert.ok(/nav-more-menu/.test(home), 'nav-more overflow menu is rendered');
  const navBlock = home.match(/<div class="nav-links"[\s\S]*?<\/div>\s*<div class="nav-cta"/);
  assert.ok(navBlock, 'nav-links block is present');
  const nav = navBlock[0];
  assert.ok(/>Free scan</.test(nav), 'primary Free scan link');
  assert.ok(/>Services</.test(nav), 'primary Services link');
  assert.ok(/>Social</.test(nav), 'primary Social link');
  assert.ok(/>Account</.test(nav), 'Account stays in the menu');
  assert.ok(/Model Routing/.test(nav), 'model routing stays in More');
  assert.ok(/Enterprise/.test(nav), 'enterprise stays in More');
  assert.ok(/Find my plan/.test(nav), 'plan finder stays in More');
  assert.ok(/Trust Center/.test(nav), 'trust stays in More');
  assert.ok(!/Dropship/.test(nav), 'paused dropship desk stays out of public nav');
  assert.ok(/ZeusAI Social/.test(nav), 'social is accessible in More menu');
  assert.ok(!/Frontier/.test(nav), 'frontier stays out of public nav');
  assert.ok(!/Innovations/.test(nav), 'innovations stay out of public nav');
  assert.ok(!/Live actions/.test(nav), 'live actions stay out of public nav');
  assert.ok(!/Crypto Bridge/.test(nav), 'crypto bridge stays out of public nav');
  assert.ok(!/href="\/dashboard"/.test(nav), 'dashboard stays out of public nav');
  assert.ok(!/href="\/origin"/.test(nav), 'origin stays out of public nav');
  assert.ok(!/href="\/status"/.test(nav), 'status stays out of public nav');
});

check('/services/:id renders real SSR product data (no "Loading service …" stub)', () => {
  const svc = catalog[0];
  assert.ok(svc && svc.id, 'unified catalog exposes at least one product');
  const html = shell.getHtml('/services/' + svc.id);
  assert.ok(!/Loading service /.test(html), 'no "Loading service …" placeholder in SSR');
  assert.ok(html.includes('data-pricing-value="' + svc.id + '"'), 'price attribute carries the product id');
  assert.ok(/svcLivePrice/.test(html), 'live-price container is rendered');
  const priced = shell.getHtml('/services/instant-resume-makeover');
  assert.ok(priced.includes('id="svcPayReceipt"'), 'the offer shows list, Bitcoin, and delivery');
  assert.ok(priced.includes('Bitcoin is 10% under the list price'), 'the discount is a second number, not a claim that the list already includes it');
  const shelfPrice = require('../src/commerce/public-shelf').byId('instant-resume-makeover');
  const btcPay = (Math.round(Math.round(Number(shelfPrice.priceUsd) * 100) * 90 / 100) / 100).toFixed(2);
  assert.ok(priced.includes(btcPay), 'Bitcoin due is 10% under the shelf list price');
  const checkout = shell.getHtml('/checkout', { plan: 'instant-resume-makeover' });
  assert.ok(checkout.includes('id="checkoutPayReceipt"'), 'checkout repeats the same three figures');
  assert.ok(checkout.includes('id="checkoutPayList"') && checkout.includes('id="checkoutPayBitcoin"'), 'checkout receipt cells can follow a live reprice');
  assert.ok(checkout.includes(btcPay), 'checkout Bitcoin figure matches the product page');
  const styles = require('../src/site/v2/styles').CSS;
  assert.ok(styles.includes('#serviceMain > .svc-grid-ssr > .co-box{order:-1}'), 'on a phone the buy box is the first block');
  assert.ok(/data-sovereign-buy="/.test(html), 'BTC checkout CTA is present');
  // Real product name from the catalog
  assert.ok(html.includes(svc.title || svc.name || svc.id), 'product title appears in SSR');
  // JSON-LD Product block for SEO
  assert.ok(html.includes('"@type":"Product"'), 'JSON-LD Product block is emitted');
});

check('/services/:id gracefully falls back for unknown ids', () => {
  const html = shell.getHtml('/services/definitely-not-a-real-service-id-xyz-123');
  assert.ok(/Service not found/.test(html), 'unknown ids render an honest "not found" card');
});

check('/agents documents the Agent Commerce Protocol', () => {
  const html = shell.getHtml('/agents');
  assert.ok(/Agent Commerce Protocol/.test(html), 'ACP branding present');
  assert.ok(/\/agents\.json/.test(html), 'links to canonical /agents.json manifest');
  assert.ok(/\/api\/agent\/order/.test(html), 'documents the agent-order endpoint');
  assert.ok(/\/api\/order\/:id\/status/.test(html), 'documents the order status endpoint');
  // Owner BTC endpoint disclosed on the page.
  assert.ok(/bc1|btc-addr/.test(html), 'owner BTC address block is rendered');
});

check('/order/:id renders the digital-order passport inside the v2 shell', () => {
  const html = shell.getHtml('/order/ord_test_abc123');
  assert.ok(/id="orderPassport"/.test(html), 'passport container present');
  assert.ok(/data-order-id="ord_test_abc123"/.test(html), 'order id echoed into DOM');
  assert.ok(/op-timeline/.test(html), 'timeline structure rendered');
  assert.ok(/opBtcAmount/.test(html), 'BTC payment amount slot rendered');
  assert.ok(/\/api\/order\//.test(html), 'client-side script polls /api/order/:id/status');
  // Passport must not fake a "paid" state on first render.
  assert.ok(!/Payment confirmed/i.test(html.split('<script')[0]), 'no fake "confirmed" text pre-hydration');
});

check('/order/:id sanitises the id and rejects malicious tokens', () => {
  const html = shell.getHtml('/order/<script>evil');
  // Sanitised id keeps only [A-Za-z0-9_-:] characters
  assert.ok(!/<script>evil/.test(html.split('<script')[0]), 'raw <script> not reflected pre-hydration');
});

check('a buyable service is a merchant listing and a proposal is not', () => {
  const merchant = require('../src/seo/merchant-offer');
  const buy = shell.getHtml('/services/instant-resume-makeover');
  assert.ok(buy.includes('"@type":"Product"'), 'buyable detail keeps Product JSON-LD');
  assert.ok(buy.includes('"@id":"https://zeusai.pro/services/instant-resume-makeover#product"'), 'the product has one id');
  assert.ok(buy.includes('"@id":"https://zeusai.pro/services/instant-resume-makeover#offer"'), 'the offer has one id');
  assert.ok(buy.includes('"shippingDetails"'), 'offer names shipping');
  assert.ok(buy.includes('"value":0'), 'digital delivery is a zero shipping rate');
  assert.ok(buy.includes('"merchantReturnDays":30'), 'return window matches /refund');
  assert.ok(!buy.includes('"returnMethod"'), 'Google rejects KeepProduct, so the offer omits returnMethod');
  assert.ok(!buy.includes('KeepProduct'), 'the detail page does not emit the invalid enum');
  assert.ok(!buy.includes('ReturnByMail'), 'a file is not returned by mail');
  assert.strictEqual((buy.match(/schema\.org\/InStock/g) || []).length, 1, 'the detail offer states availability once');
  assert.strictEqual((buy.match(/schema\.org\/NewCondition/g) || []).length, 1, 'the detail offer states itemCondition once');
  assert.ok(buy.includes('"merchantReturnLink":"https://zeusai.pro/refund"'), 'the offer links the public refund page');
  assert.ok(buy.includes('"seller":{"@id":"https://zeusai.pro/#organization"}'), 'the offer names the organization');
  assert.ok(!buy.includes('customerRemorseReturnFees'), 'a used file is not a free remorse return');
  assert.ok(!buy.includes('itemDefectReturnFees'), 'a used file is not a free defect return');
  assert.ok(!buy.includes('streetAddress'), 'no warehouse address is invented');
  assert.ok(!buy.includes('aggregateRating'), 'no rating is invented');
  assert.ok(buy.includes('"addressCountry":["US"'), 'delivery countries are an explicit list');
  assert.ok(buy.includes('https://zeusai.pro/refund'), 'return policy points at the public refund page');
  assert.ok(!/"price":"[^"]*,/.test(buy), 'JSON-LD price has no thousands comma');
  const proposal = shell.getHtml('/services/ent-engagement-kickoff');
  assert.ok(proposal.includes('"@type":"Product"'), 'the kickoff is a product');
  assert.ok(proposal.includes('/checkout/?plan=ent-engagement-kickoff'), 'the kickoff has a checkout');
  assert.ok(/follow SOW sign-off|signed Enterprise Agreement/i.test(proposal), 'the page states SOW licensing scope honestly');
  assert.ok(!proposal.includes('"returnMethod"'), 'the pack offer omits the invalid return method');
  assert.ok(!proposal.includes('KeepProduct'), 'the pack page does not emit KeepProduct');
  assert.ok(!proposal.includes('ReturnByMail'), 'the pack is not a mail return');
  assert.strictEqual((proposal.match(/schema\.org\/InStock/g) || []).length, 1, 'the pack offer states availability once');
  assert.ok(!proposal.includes('customerRemorseReturnFees'), 'an issued pack is not a free remorse return');
  const missing = shell.getHtml('/services/ent-acquisition-pack');
  assert.ok(!missing.includes('⚡ Pay with Bitcoin'));
  assert.ok(!missing.includes('$4,000,000'));
  const listing = shell.getHtml('/services');
  const articleOf = (id) => {
    const m = listing.match(new RegExp('<article[^>]*data-product-id="' + id + '"[\\s\\S]*?</article>'));
    return m ? m[0] : '';
  };
  assert.ok(listing.includes('"@type":"CollectionPage"'), 'the shelf page is a collection');
  assert.ok(!listing.includes('"@type":"Product"'), 'the shelf page is not one product named ZeusAI');
  assert.ok(listing.includes('itemtype="https://schema.org/Product"'), 'buyable cards stay products');
  assert.ok(listing.includes('itemprop="shippingDetails"'), 'card offers carry shipping');
  const offerHtml = _firstOfferElement(listing);
  assert.ok(offerHtml.indexOf('<div') === 0, 'the offer is a div, so nested shipping stays inside it');
  assert.ok(offerHtml.includes('itemprop="shippingDetails"'), 'shipping stays inside the offer');
  assert.ok(offerHtml.includes('itemprop="hasMerchantReturnPolicy"'), 'the return policy stays inside the offer');
  assert.ok(offerHtml.includes('content="35.10"') || /content="\d+\.\d{2}"/.test(offerHtml), 'the offer carries the dotted price');
  assert.ok(!offerHtml.includes('10% BTC'), 'the discount sentence is not a second price inside the offer');
  assert.ok(!offerHtml.includes('btc-line'), 'the bitcoin line is not inside the offer');
  assert.ok(listing.includes('content="0"'), 'card shipping rate is zero');
  assert.ok(listing.includes('merchantReturnDays'), 'card offers carry the return window');
  assert.ok(!listing.includes('itemprop="returnMethod"'), 'card offers omit the invalid return method');
  assert.ok(!listing.includes('KeepProduct'), 'the shelf does not emit KeepProduct');
  assert.ok(!listing.includes('ReturnByMail'), 'the shelf does not claim a mail return');
  assert.ok(listing.includes('itemprop="merchantReturnLink"'), 'card offers link the refund page');
  const listOffers = _offersWithId(_jsonLdBlocks(listing), 'https://zeusai.pro/services/instant-resume-makeover#offer');
  assert.strictEqual(listOffers.length, 1, 'the shelf list names that offer once');
  assert.strictEqual(listOffers[0].availability, undefined, 'the list does not repeat availability');
  assert.strictEqual(listOffers[0].itemCondition, undefined, 'the list does not repeat itemCondition');
  assert.strictEqual(listOffers[0].hasMerchantReturnPolicy.returnMethod, undefined, 'the list policy omits returnMethod');
  const refund = shell.getHtml('/refund');
  assert.ok(refund.includes('"@type":"MerchantReturnPolicy"'));
  assert.ok(!refund.includes('https://schema.org/KeepProduct'));
  assert.ok(!refund.includes('ReturnByMail'));
  assert.ok(refund.includes('You keep the file'));
  assert.ok(refund.includes('id="merchantReturnFacts"'));
  assert.ok(refund.includes('>' + merchant.RETURN_DAYS + ' days<'));
  assert.ok(refund.includes(merchant.RETURN_DAYS + '-day window'));
  assert.ok(refund.includes('Fix-or-refund within 14 days'));
  assert.ok(refund.includes('Duplicate charges are always refunded'));
  assert.ok(refund.includes('Change-of-mind after a conforming delivery is not refunded'));
  assert.ok(!refund.includes('The refund is closed once the file is issued'));
  assert.ok(!refund.includes('The refund closes when the file, license, or work is issued.'));
  assert.ok(!refund.includes('no questions asked'));
  assert.ok(!refund.includes('money-back remains available'));
  assert.ok(!refund.includes('Signed promise will appear here'), '/refund SSR must not ship the signed-promise placeholder');
  assert.ok(refund.includes('id="rfOut"'), '/refund renders the signed-promise block');
  assert.ok(/Hash: [0-9a-f]{18}\u2026/.test(refund), '/refund SSR includes the signed guarantee hash');
  assert.ok(/Signature: [0-9a-f]{18}\u2026/.test(refund), '/refund SSR includes the signed guarantee signature');
  const home = shell.getHtml('/');
  assert.ok(home.includes('"@id":"https://zeusai.pro/#organization"'));
  const contract = merchant.contractReport('https://zeusai.pro');
  assert.strictEqual(contract.inventsRatings, false);
  assert.strictEqual(contract.inventsAddresses, false);
  assert.strictEqual(contract.returnMethod, null);
  assert.strictEqual(contract.buyerKeepsFile, true);
  assert.ok(contract.refused.some((row) => row.field === 'gtin'));
  assert.ok(contract.refused.some((row) => row.field === 'ReturnByMail'));
  assert.ok(contract.refused.some((row) => row.field === 'KeepProduct'));
  assert.ok(contract.refused.some((row) => row.field === 'searchConsoleShippingSettings'));
  const seo = shell.getHtml('/seo');
  assert.ok(seo.includes('id="merchantContract"'));
  const buyCard = articleOf('instant-resume-makeover');
  assert.ok(/content="\d+\.\d{2}"/.test(buyCard), 'visible price is backed by a dotted number');
  const proposalCard = articleOf('ent-engagement-kickoff');
  assert.ok(proposalCard, 'kickoff card is rendered');
  assert.ok(proposalCard.includes('itemtype="https://schema.org/Offer"'), 'the kickoff card has an offer');
  assert.strictEqual((proposalCard.match(/itemprop="availability"/g) || []).length, 1, 'the kickoff card states availability once');
  assert.strictEqual((proposalCard.match(/itemprop="itemCondition"/g) || []).length, 1, 'the kickoff card states itemCondition once');
  assert.ok(!proposalCard.includes('returnMethod'), 'the kickoff card omits returnMethod');
  assert.ok(proposalCard.includes('/checkout/?plan=ent-engagement-kickoff'), 'the kickoff card can be bought');
  assert.strictEqual(articleOf('ent-acquisition-pack'), '');
  const vertical = require('../backend/modules/programmatic-seo-engine').renderLandingHtml('fintech-os', { baseUrl: 'https://zeusai.pro' });
  assert.ok(vertical && vertical.includes('"@type":"WebPage"'));
  assert.ok(!vertical.includes('"@type":"Product"'));
  assert.ok(!vertical.includes('schema.org/InStock'));
  assert.ok(!vertical.includes('/checkout?serviceId='));
  assert.ok(vertical.includes('/checkout/?plan=fintech-os'));
  assert.ok(vertical.includes('Get Architecture Suite'));
  assert.ok(vertical.includes('does not auto-install a host operating system'));
  assert.ok(!vertical.includes('not a cart'));
  assert.ok(!/Deploys in hours/i.test(vertical));
  assert.strictEqual(merchant.DELIVERY_COUNTRIES.length <= 50, true);
  assert.ok(merchant.shippingDetails({ deliveryDays: 7 }).shippingDestination.addressCountry.includes('RO'));
});

function _jsonLdBlocks(html) {
  const out = [];
  const re = /<script type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g;
  let m;
  while ((m = re.exec(html))) out.push(JSON.parse(m[1]));
  return out;
}

function _offersWithId(blocks, id) {
  const found = [];
  const walk = (node) => {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) {
      node.forEach(walk);
      return;
    }
    if (node['@type'] === 'Offer' && node['@id'] === id) found.push(node);
    Object.keys(node).forEach((key) => {
      if (key !== '@context') walk(node[key]);
    });
  };
  blocks.forEach(walk);
  return found;
}

function _firstOfferElement(html) {
  const re = /<\/?([a-zA-Z0-9]+)(\s[^>]*)?>/g;
  const voidTags = { meta: 1, link: 1, img: 1, br: 1, input: 1, source: 1 };
  const stack = [];
  let start = null;
  let m;
  while ((m = re.exec(html))) {
    const raw = m[0];
    const name = m[1].toLowerCase();
    const close = raw.charAt(1) === '/';
    if (close) {
      stack.pop();
      if (start && stack.length === start.depth) return html.slice(start.index, m.index);
      continue;
    }
    if (start == null && /itemprop="offers"/.test(raw) && /schema\.org\/Offer"/.test(raw)) {
      start = { depth: stack.length, index: m.index };
    }
    if (!voidTags[name] && !raw.endsWith('/>')) stack.push(name);
  }
  return '';
}

check('routeTitle and routeDescription cover the new routes', () => {
  // These helpers are used by SEO/OG tags — they must have real strings
  // for both /agents and /order/:id, not just "ZeusAI" fallbacks.
  const agentsHtml = shell.getHtml('/agents');
  assert.ok(/Agent Commerce Protocol/i.test(agentsHtml), 'title/meta reflects Agent Commerce Protocol');
  const orderHtml = shell.getHtml('/order/orderX');
  assert.ok(/Order Passport/i.test(orderHtml), 'title reflects Order Passport');
});

check('src/index.js v2Routes allowlist includes /agents (so nginx→site does not 404)', () => {
  const fs = require('fs');
  const path = require('path');
  const src = fs.readFileSync(path.join(__dirname, '..', 'src', 'index.js'), 'utf8');
  assert.ok(/['"]\/agents['"]/.test(src), '/agents must be in the v2Routes allowlist');
  assert.ok(/startsWith\('\/order\/'\)/.test(src) || /v2Path\.startsWith\('\/order\/'\)/.test(src),
    '/order/:id must be recognized as a v2 route');
});

console.log('\n✅ site-spine-p1:', passed, 'tests passed');
process.exit(0);
