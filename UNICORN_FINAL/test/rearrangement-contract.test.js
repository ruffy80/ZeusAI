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
    "'/tools/ai-readiness': '/tools/ai-readiness-audit'",
    "'/tools/ai-readiness-index': '/index/ai-readiness'",
    "'/services/website-audit-monitor': '/services/instant-website-audit-monitor'",
    "'/monitor': '/services/instant-website-audit-monitor'",
    "'/merchant': '/feeds/google-merchant.xml'",
    "'/sitemap': '/sitemap.xml'",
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


check('phase2 homepage: duplicate doors removed, enterprise/API-cost demoted', () => {
  const html = '<!doctype html><html><head><title>x</title></head><body><main>'
    + '<section id="homeDoors"><h2>Three autonomous Unicorn services</h2><article>audit dup</article></section>'
    + '<section id="homeFeaturedServices"><h2>Six autonomous Unicorn services</h2></section>'
    + '<section id="arbitrageMatrix"><h2>LLM Arbitrage</h2></section>'
    + '<section id="roiSimulator"><h2>Enterprise ROI</h2></section>'
    + '<section id="instantAudit"><h2>AI Cost Audit</h2></section>'
    + '<p>87 Autonomous Digital Services · 86 live services · 79-service catalog · all 84</p>'
    + '<p>30-day money-back · refunds within 30 days · 30-day roadmap stays</p>'
    + '</main></body></html>';
  const once = R.transformHtml(html, { route: '/', shelfCount: 77 });
  assert.ok(!once.includes('id="homeDoors"'), 'duplicate Three section removed');
  assert.ok(!once.includes('audit dup'), 'duplicate audit card removed');
  assert.ok(once.includes('Six autonomous Unicorn services'), 'one featured section kept');
  for (const id of ['arbitrageMatrix', 'roiSimulator', 'instantAudit']) {
    assert.ok(once.includes('id="' + id + '" data-demoted="1"'), id + ' demoted, id preserved');
  }
  assert.strictEqual((once.match(/data-demoted="enterprise-api-cost"/g) || []).length, 3);
  assert.ok(once.includes('77 Autonomous Digital Services'));
  assert.ok(once.includes('77 live services'));
  assert.ok(once.includes('77-service catalog'));
  assert.ok(once.includes('all 77'));
  assert.ok(!/\b(?:76|79|84|86|87)\b[^<]{0,24}services/.test(once), 'no stale count');
  assert.ok(once.includes('14-day fix-or-refund'));
  assert.ok(once.includes('30-day roadmap stays'), 'roadmap is not a refund promise');
  assert.strictEqual(R.transformHtml(once, { route: '/', shelfCount: 77 }), once, 'idempotent');
});

check('phase2 detail pages: consistent count/refund; money paths excluded', () => {
  assert.ok(R.shouldTransform('/services/instant-website-audit'));
  assert.ok(R.shouldTransform('/services/instant-website-audit-monitor'));
  for (const route of ['/checkout', '/checkout/', '/buy', '/products', '/marketplace/unicorn', '/academy/x', '/services/a/b']) {
    assert.ok(!R.shouldTransform(route), route + ' untouched');
  }
  const html = '<!doctype html><html><head><title>d</title></head><body><main>'
    + '<h1>Audit</h1><p>$49 · 87 services · 30-day guarantee</p>'
    + '<a href="/checkout/?plan=instant-website-audit">Buy</a></main></body></html>';
  const once = R.transformHtml(html, { route: '/services/instant-website-audit', shelfCount: 77 });
  assert.ok(once.includes('77 services'));
  assert.ok(once.includes('data-rearrangement-detail="1"'));
  assert.ok(once.includes('catalog of 77 services'));
  assert.ok(once.includes('Fix-or-refund within 14 days'));
  assert.ok(once.includes('href="/checkout/?plan=instant-website-audit"'), 'checkout link preserved');
  assert.ok(once.includes('$49'), 'shelf price label preserved');
  assert.strictEqual(R.transformHtml(once, { route: '/services/instant-website-audit', shelfCount: 77 }), once, 'idempotent');
});

check('phase2 sources carry no stale catalog counts', () => {
  for (const f of ['backend/modules/autonomous-viral-strategy-os.js', 'backend/modules/cognitive-growth-optimizer.js']) {
    assert.ok(!/\b(?:76|79|84|86|87)\b[^'"]{0,24}services/i.test(read(f)), f + ' stale count');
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
  assert.ok(tools.includes('https://zeusai.pro/wizard<'), 'sitemap includes /wizard');
  assert.ok(!tools.includes('/tools/ai-readiness-index'), 'sitemap has no 404 tool slug');
  assert.strictEqual(seo.isBlockedPath('/marketplace/unicorn'), true);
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

check('gridinsoft ownership verification meta + well-known token', () => {
  const html = '<!doctype html><html><head><title>x</title></head><body><main>hi</main></body></html>';
  const out = R.transformHtml(html, { route: '/', shelfCount: 77 });
  assert.ok(out.includes('<meta name="trustpilot-one-time-domain-verification-id" content="ce1252d1-f339-42ad-a24c-aaab35dbf6f3"/>'), 'trustpilot meta on homepage head');
  assert.ok(out.includes('<meta name="gridinsoft-key" content="6m3q3wtsvvp0ep7u4pjtwvfov3gdatcbxdqeplhgxa08fl1ia5xq4ye62g5n4tu4"/>'), 'gridinsoft meta on homepage head');
  const polish = read('backend/modules/polish-pack/index.js');
  assert.ok(polish.includes('/.well-known/gridinsoft-verify.txt'), 'well-known route');
  assert.ok(polish.includes('6m3q3wtsvvp0ep7u4pjtwvfov3gdatcbxdqeplhgxa08fl1ia5xq4ye62g5n4tu4'), 'well-known token updated');
  const client = read('client/index.html');
  assert.ok(client.includes('name="trustpilot-one-time-domain-verification-id" content="ce1252d1-f339-42ad-a24c-aaab35dbf6f3"'), 'client trustpilot meta');
  assert.ok(client.includes('name="gridinsoft-key" content="6m3q3wtsvvp0ep7u4pjtwvfov3gdatcbxdqeplhgxa08fl1ia5xq4ye62g5n4tu4"'), 'client index meta');
});

check('payment rails + counts consistency (audit 2026-12-21)', () => {
  const html = '<!doctype html><html><head><title>x</title></head><body><main>'
    + '<p>Bitcoin is live. Card and PayPal appear on checkout when they are configured.</p>'
    + '<p>Card and PayPal pay the list price when configured.</p>'
    + '<p>21 Live Tools</p><p>77 live products · 39 instant · 8 professional · 1 enterprise</p>'
    + '</main></body></html>';
  const out = R.transformHtml(html, { route: '/services', shelfCount: 77 });
  assert.ok(out.includes('Bitcoin (-10%), PayPal, and NOWPayments (multi-crypto + card) are live at checkout.'));
  assert.ok(out.includes('PayPal and NOWPayments (card/crypto) pay the list price.'));
  assert.ok(out.includes('28 Live Tools') && !out.includes('21 Live Tools'));
  assert.ok(!out.includes('39 instant · 8 professional · 1 enterprise'), 'partial breakdown removed');
  assert.ok(out.includes('77 live products across instant, professional, frontier, industry, dropship and enterprise tiers'));
  const umap = read('backend/modules/universal-mcp-a2a-mesh/index.js');
  assert.ok(!umap.includes('10% referrer bounty') && !umap.includes('10% partner commission'));
  assert.ok(umap.includes('referrer earns 20% commission, buyer gets 10% off'));
  assert.ok(umap.includes("const SERVER_VERSION = '1.2.2';") && !umap.includes("version: '1.5.0'"));
  const install = read('src/site/mcp-install-page.js');
  assert.ok(!install.includes('87-SKU') && install.includes('77-SKU'));
});

check('homepage honesty: unmeasured savings/SLA/counts qualified', () => {
  const html = '<!doctype html><html><head><title>x</title></head><body><main>'
    + '<section id="arbitrageMatrix"><p>94.4% Net Savings &lt; 3.1 ms</p></section>'
    + '<p>70.0% Net Capital Saved</p><p>24/7 autonomous monitoring &amp; 99.999% SLA</p>'
    + '<p>zero-downtime hot-reload</p><h2>Autonomous Synaptic Hyper-Mesh (728 Neurons Online)</h2>'
    + '<p>31 core manifest modules &amp; 900+ Unicorn modules</p><p>100% Untampered</p>'
    + '</main></body></html>';
  const out = R.transformHtml(html, { route: '/', shelfCount: 77 });
  for (const bad of ['94.4% Net Savings', '70.0% Net Capital Saved', '99.999% SLA', 'zero-downtime', '728 Neurons', '900+ Unicorn', '100% Untampered']) {
    assert.ok(!out.includes(bad), 'unqualified claim remains: ' + bad);
  }
  assert.ok(out.includes('savingsClaim: null'));
  assert.ok(out.includes('926 rows (2 live, 127 prototype, 460 dormant, 337 shim/alias)'));
  assert.ok(out.includes('data-honesty-note="savings"'));
  assert.strictEqual(R.transformHtml(out, { route: '/', shelfCount: 77 }), out, 'idempotent');
});

check('consistency: $49/mo9 typo, payment variants, stale counts/titles at source', () => {
  const html = '<!doctype html><html><head><title>x</title></head><body><main>'
    + '<p>Agency Monitor $499/mo · Website Audit Monthly Monitor $49 · Unicorn Store (87) · 84+ Module Store</p>'
    + '<p>Bitcoin is the live rail. Card and PayPal appear only when they are configured.</p>'
    + '<p>Card and PayPal pay the list price when they are configured.</p>'
    + '<p>Bitcoin live · card and PayPal when configured</p>'
    + '</main></body></html>';
  const out = R.transformHtml(html, { route: '/pricing', shelfCount: 77 });
  assert.ok(out.includes('Monitor $499/mo'), 'monitor $499 untouched');
  assert.ok(!out.includes('$49/mo9'), 'no $49/mo9 typo');
  assert.ok(out.includes('Monthly Monitor $49/mo'), 'monitor period added');
  assert.ok(out.includes('Unicorn Store (77)'), 'store count derived');
  assert.ok(!/84\+/.test(out), 'no 84+ count');
  assert.ok(!out.includes('when they are configured'), 'stale payment conditional gone');
  assert.ok(!out.includes('when configured'), 'stale payment conditional gone (short)');
  assert.ok(out.includes('NOWPayments (multi-crypto + card) are live at checkout'));
  const shell = read('src/site/v2/shell.js');
  for (const stale of ['84+ services', '86-SKU', 'Enterprise AI Marketplace and Model Router',
    'AI Automation Pricing ($9', '87 AI services', 'when they are configured',
    'Bitcoin is the live rail', 'can be configured later']) {
    assert.ok(!shell.includes(stale), 'shell stale copy: ' + stale);
  }
  assert.ok(shell.includes('AI Services Catalog'), 'services title canonical');
  assert.ok(shell.includes('_btcPayTitle'), 'BTC quantity carries rate provenance');
  const idx = read('src/index.js');
  assert.ok(!idx.includes('external providers optional later'), 'trust payment mode derived');
  assert.ok(!idx.includes('can be enabled later as optional rails'), 'trust payment action derived');
  assert.ok(!idx.includes('NOWPayments/PayPal optional later'), 'security summary derived');
  assert.ok(idx.includes('no direct Stripe rail'), 'honest Stripe story');
});


check('homepage power atlas: total platform visible, honest, idempotent', () => {
  const html = '<!doctype html><html><head><title>x</title></head><body><main>'
    + '<section class="hero" id="costHero"><p class="lead" id="dtHeroLead">Start free.</p>'
    + '<div id="heroXrayBox"></div><a id="dtHeroCta" href="/services/instant-website-audit">Buy</a></section>'
    + '<section id="freeToolsHubHome"><h2>Free tools</h2></section>'
    + '</main></body></html>';
  const out = R.transformHtml(html, { route: '/', shelfCount: 77 });
  assert.ok(out.includes('id="heroPowerStats"'), 'hero stats present');
  assert.ok(out.includes('id="homePowerAtlas"'), 'atlas present');
  assert.ok(out.indexOf('id="heroPowerStats"') < out.indexOf('id="heroXrayBox"'), 'stats in first screen');
  assert.ok(out.indexOf('id="homePowerAtlas"') < out.indexOf('id="freeToolsHubHome"'), 'atlas is second screen');
  for (const needle of ['77 buyable services', '28 MCP tools', '926 registry rows',
    '2 live, 127 prototype, 460 dormant, 337 shim/alias', 'Ed25519',
    'Agency White-Label', '$149–$699/mo', 'ZeusAI Social', 'Academy',
    'Proof first:', 'Dated sample', 'Signed proof example', 'zeusai-proof-manifest.json', 'Verify a signature', 'Public benchmark',
    '$9 Express', '$19 Fix Pack', '$49 Audit', '$49/mo Monitor', '$99/mo Citation Monitor', '$99/mo Academy Pro',
    '$349/mo Brand Monitor', 'Industry OS from $2,499', 'Premium Monitors & Industry OS', 'nav-console-btn', '$2,500 kickoff', 'fix-or-refund within 14 days',
    '@media(max-width:768px)']) {
    assert.ok(out.includes(needle), 'atlas needle: ' + needle);
  }
  assert.ok(!/926 live modules|guaranteed revenue|billions/i.test(out), 'no fabricated power claim');
  assert.strictEqual(R.transformHtml(out, { route: '/', shelfCount: 77 }), out, 'idempotent');
  const other = R.transformHtml(html, { route: '/pricing', shelfCount: 77 });
  assert.ok(!other.includes('id="homePowerAtlas"'), 'atlas homepage-only');
  assert.ok(other.includes('id="pricingLadder"') && other.includes('$49/mo Monitor'), 'pricing opens with same ladder');
  assert.strictEqual(R.transformHtml(other, { route: '/pricing', shelfCount: 77 }), other, 'pricing idempotent');
  const legacy = R.transformHtml(html.replace('Start free.',
    '<a href="/tools/ai-readiness">scan</a><a href="/services/website-audit-monitor">monitor</a>'),
    { route: '/', shelfCount: 77 });
  assert.ok(legacy.includes('href="/tools/ai-readiness-audit"'), 'bare tool slug canonical');
  assert.ok(legacy.includes('href="/services/instant-website-audit-monitor"'), 'monitor slug canonical');
  const counts = R.transformHtml(html.replace('Start free.', '82 services and 926 registry rows'), { route: '/', shelfCount: 77 });
  assert.ok(counts.includes('77 services') && counts.includes('926 registry rows'), '77/82/926 unified');
});

check('homepage top 3 flagship innovations: positioned above grid, exact prices, honest, idempotent', () => {
  const html = '<!doctype html><html><head><title>x</title></head><body><main>'
    + '<section class="hero" id="costHero"><p class="lead" id="dtHeroLead">Start free.</p></section>'
    + '<section id="freeToolsHubHome"><h2>Free tools</h2></section>'
    + '</main></body></html>';
  const out = R.transformHtml(html, { route: '/', shelfCount: 82 });
  assert.ok(out.includes('id="homeTop3Innovations"'), 'top3 section present');
  assert.ok(out.indexOf('id="homeTop3Innovations"') < out.indexOf('<div class="zpa-grid">'), 'top3 above platform grid');
  for (const needle of [
    'Verified Fix Guarantee',
    'Agent Flight Recorder &amp; Firewall',
    'Public Verifiable Badge',
    'POF/1.0',
    'DGG-PROOF/1.0',
    'MCP-TRUST-ENVELOPE/1.0',
    'HYBRID-PQ-ATTEST/1.0',
    'X25519MLKEM768',
    'Free scan · $49 Audit (BTC $44.10) · $299 DFY (BTC $269.10) · $49/mo Monitor',
    'Kits $99 / $249 / $299 · All 3 Bundle $499 (BTC $449.10 · Save $148)',
    'href="/tools/ai-readiness-audit"',
    'href="/services/instant-website-audit"',
    'href="/checkout/?plan=instant-security-pqc-governance-bundle"',
    'href="/security-audit"',
    'href="/samples/website-audit"',
    'Zero quantum hardware or AGI claimed.',
    'does not guarantee search citations',
    'zpa-top3-grid{grid-template-columns:minmax(0,1fr)',
  ]) {
    assert.ok(out.includes(needle), 'top3 needle: ' + needle);
  }
  assert.ok(!/world[- ]first|nobody in the world|nobody else in the world|nimeni din lume|unbreakable quantum/i.test(out), 'no hype claims');
  assert.ok(!/href="\/api\//i.test(out), 'no raw /api/ anchor hrefs in top3');
  assert.strictEqual(R.transformHtml(out, { route: '/', shelfCount: 82 }), out, 'top3 idempotent');
  const other = R.transformHtml(html, { route: '/pricing', shelfCount: 82 });
  assert.ok(!other.includes('id="homeTop3Innovations"'), 'top3 homepage-only');
});

console.log('✅ rearrangement-contract: ' + passed + ' tests passed'); // CI rerun after supersede cancel (2)

