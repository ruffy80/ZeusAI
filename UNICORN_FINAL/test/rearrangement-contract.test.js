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

check('marketplace merged into /services#bundles (301, sitemap, llms, links)', () => {
  const html = '<!doctype html><html><head><title>x</title></head><body>'
    + '<a href="/marketplace">m</a><a href="/marketplace/">m2</a>'
    + '<a href="/marketplace/unicorn">u</a>'
    + '<a href="https://zeusai.pro/marketplace/unicorn">u2</a></body></html>';
  const out = R.transformHtml(html, { route: '/services', shelfCount: 77 });
  assert.ok(!out.includes('href="/marketplace'), 'internal marketplace links rewritten');
  assert.ok(!out.includes('zeusai.pro/marketplace'), 'absolute marketplace links rewritten');
  assert.ok(out.includes('id="bundles"'), 'bundles section present');
  assert.ok(out.includes('77 offers'), 'derived count in bundles section');
  const sov = read('src/site/sovereign-extensions.js');
  assert.ok(sov.includes("mpPath === '/marketplace/unicorn'"), 'unicorn 301 wired');
  assert.ok(sov.includes("'#bundles'"), 'redirect target is bundles section');
  assert.ok(sov.includes('301-redirect to /services#bundles'), 'llms states the merge');
  assert.ok(!sov.includes('lists modules & bundles'), 'llms old marketplace claim gone');
  const seo = require('../src/seo/sitemap-helpers');
  const tools = seo.toolsUrlset('https://zeusai.pro');
  assert.ok(!tools.includes('/marketplace'), 'sitemap has no marketplace URL');
  assert.ok(tools.includes('https://zeusai.pro/services<'), 'sitemap keeps canonical catalog');
  assert.strictEqual(seo.isBlockedPath('/marketplace/unicorn'), true);
});

console.log('✅ rearrangement-contract: ' + passed + ' tests passed'); // CI rerun after supersede cancel (2)
