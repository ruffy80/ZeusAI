'use strict';
/** Anti-fragmentation contract (2026-12-21 rearrangement). */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const R = require('../src/site/rearrangement');
let passed = 0;
function check(name, fn) { fn(); passed += 1; console.log('✓', name); }

check('fmtScore never renders null/NaN as a measurement', () => {
  assert.strictEqual(R.fmtScore(null), 'not measured yet');
  assert.strictEqual(R.fmtScore(undefined), 'not measured yet');
  assert.strictEqual(R.fmtScore(NaN), 'not measured yet');
  assert.strictEqual(R.fmtScore(87.4), '87/100');
  assert.strictEqual(R.fmtScore(101), 'not measured yet');
});

check('manifest is derived from the shelf it is given', () => {
  const shelf = [
    { id: 'instant-website-audit', title: 'Audit', priceUsd: 49 },
    { id: 'instant-website-audit-monitor', title: 'Monitor', priceUsd: 49, billing: 'monthly' },
  ];
  const m = R.buildProofManifest({ domain: 'https://zeusai.pro', shelf, sign: () => 'sig' });
  assert.strictEqual(m.catalog.count, 2);
  assert.strictEqual(m.catalog.derived, true);
  assert.strictEqual(m.heroOffers[1].priceLabel, '$49/mo');
  assert.strictEqual(m.refund.days, 14);
  assert.ok(/^[a-f0-9]{64}$/.test(m.offersSha256));
  assert.strictEqual(m.signature, 'sig');
});

check('transform defragments counts, refund, prices, scores; idempotent', () => {
  const html = '<!doctype html><html><head><title>x</title></head><body>'
    + '<p>87 services · 84+ commercial services · score null/100</p>'
    + '<p>30-day outcome guarantee. No questions asked.</p>'
    + '<p>Fix Pack $49 · Monitor $49 · <a href="/leaderboard">board</a></p>'
    + '<img src="/a.png"></body></html>';
  const once = R.transformHtml(html, { route: '/services', shelfCount: 77 });
  assert.ok(once.includes('77 services'));
  assert.ok(!/\b87 services\b/.test(once));
  assert.ok(once.includes('not measured yet'));
  assert.ok(!/30-day outcome guarantee/i.test(once));
  assert.ok(!/no questions asked/i.test(once));
  assert.ok(once.includes('Fix Pack $19'));
  assert.ok(once.includes('Monitor $49/mo'));
  assert.ok(once.includes('href="/index/ai-readiness"'));
  assert.ok(once.includes('loading="lazy"'));
  assert.ok(once.includes('id="bundles"'));
  assert.ok(once.includes('zeusai-proof-manifest'));
  assert.strictEqual(R.transformHtml(once, { route: '/services', shelfCount: 77 }), once);
});

check('key surfaces carry no old counts or refund phrases', () => {
  const files = [
    'src/site/unicorn-marketplace-page.js',
    'src/site/flagship-funnel-page.js',
    'client/src/pages/Pricing.jsx',
    'backend/modules/zacc/builder.js',
  ];
  for (const f of files) {
    const src = read(f);
    assert.ok(!/\b(?:84|86|87)\s+(?:Live\s+)?(?:services|SKUs|products|modules)\b/i.test(src), f + ' old count');
    assert.ok(!/no questions asked/i.test(src), f + ' refund phrase');
    assert.ok(!/30-day (?:outcome )?guarantee/i.test(src), f + ' 30-day guarantee');
  }
});

check('social is in global nav/footer; hero is scan-to-audit', () => {
  const shell = read('src/site/v2/shell.js');
  assert.ok(shell.includes("L('/social-network', 'Social')"), 'nav social');
  assert.ok(shell.includes('<li><a href="/social-network" data-link>ZeusAI Social</a></li>'), 'footer social');
  assert.ok(shell.includes('See how AI engines read your site'), 'hero promise');
  assert.ok(!shell.includes('Cut Your AI API Costs by ' + '70% Automatically'), 'enterprise hero demoted');
  const academy = read('src/site/academy-page.js');
  assert.ok(academy.includes('<a href="/social-network">Social</a>'), 'academy nav social');
  assert.ok(academy.includes('<a href="/services">Services</a>'), 'academy nav services');
});

check('sovereign wires manifest, /social alias, sitemap index, transform', () => {
  const sov = read('src/site/sovereign-extensions.js');
  for (const needle of ['zeusai-proof-manifest.json', "'/social': '/social-network'",
    'sitemap-marketing.xml', 'installHtmlTransform', 'buildProofManifest']) {
    assert.ok(sov.includes(needle), needle);
  }
  assert.ok(!sov.includes('seven URLs'), 'llms sitemap copy updated');
});

check('score renderers guard non-finite scores', () => {
  for (const f of ['backend/modules/score/render.js', 'backend/modules/score/ogImage.js', 'backend/modules/score/badge.js']) {
    assert.ok(read(f).includes('fmtScore'), f);
  }
});

check('phase2-D: academy global nav, canonical prices, single 14-day refund', () => {
  const viral = read('src/site/academy-viral.js');
  for (const href of ['/tools/ai-readiness-audit', '/services', '/social-network', '/academy', '/docs']) {
    assert.ok(viral.includes('href="' + href + '"'), 'academy subpage nav ' + href);
  }
  const academy = read('src/site/academy-page.js');
  assert.ok(academy.includes('20% Partner Commission on zeusai.pro (30% on Whop)'), 'affiliate labelled by channel');
  assert.ok(academy.includes('14-day fix-or-refund'), 'academy refund window');
  assert.ok(!academy.includes('c.priceUsd || 49'), 'no $49 campus fallback');
  const outreach = read('backend/modules/surgical-audit-outreach.js');
  assert.ok(!outreach.includes("priceLabel: '$29 (or -10% BTC)'"), 'fix pack not $29 in outreach');
  assert.ok(outreach.includes("priceLabel: '$19 (or -10% BTC)'"), 'fix pack $19 canonical');
  const merchant = read('src/seo/merchant-offer.js');
  assert.ok(merchant.includes('const RETURN_DAYS = 14;'), 'single 14-day return window');
  assert.ok(!/reported within 30 days/.test(merchant), 'no 30-day refund claim');
});

console.log('✅ rearrangement-contract: ' + passed + ' tests passed'); // CI rerun after supersede cancel (2)
