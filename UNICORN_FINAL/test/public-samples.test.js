'use strict';
/**
 * Public samples guardrail (PR4): every $349+ shelf offer and the $49
 * Website Audit must link to a dated, labelled sample excerpt, because the
 * refund policy references "as described/sampled".
 */
const assert = require('assert');
const fs = require('fs');
const path = require('path');

process.env.NODE_ENV = 'test';
process.env.DISABLE_SELF_MUTATION = '1';

const samples = require('../src/commerce/public-samples');

// 1) Registry: all samples exist on disk, dated, labelled, honest.
const list = samples.listSamples();
assert.strictEqual(list.length, samples.SAMPLES.length, 'every registered sample file must exist');
for (const s of list) {
  assert.ok(s.text.includes('SAMPLE'), s.id + ' must be labelled SAMPLE');
  assert.ok(s.text.includes(s.date), s.id + ' must carry its sample date');
  assert.ok(/excerpt/i.test(s.text), s.id + ' must say it is an excerpt');
  assert.ok(s.text.includes('Fix-or-refund within 14 days'), s.id + ' must carry the fix-or-refund line');
  assert.ok(!/guarantee[ds]? (revenue|sales|traffic|rankings|roi)/i.test(s.text), s.id + ' must not promise unmeasured results');
  assert.ok(!/\b\d+(\.\d+)?%\s+(more|increase|growth|roi|savings)\b/i.test(s.text), s.id + ' must not claim unmeasured percentages');
  assert.strictEqual(s.url, '/samples/' + s.id);
}

// 2) SKU mapping: representative expensive offers resolve.
const cases = [
  ['instant-website-audit', 49, 'website-audit'],
  ['professional-ai-chatbot', 1499, 'rag-chatbot'],
  ['professional-ai-agent', 2999, 'unicorn-agent'],
  ['unicorn:ai-cfo-agent', 399, 'unicorn-agent'],
  ['unicorn:mcp-a2a-enterprise-bridge', 349, 'unicorn-agent'],
  ['fintech-os', 4999, 'industry-os'],
  ['govtech-os', 5999, 'industry-os'],
  ['ent-engagement-kickoff', 2500, 'enterprise-sandbox'],
  ['ent-platform-license', 250000, 'enterprise-sandbox'],
  ['professional-saas-mvp', 1999, 'professional-kit'],
  ['instant-security-program', 349, 'professional-kit'],
  ['frontier-outcome-pricing', 399, 'professional-kit'],
];
for (const [id, price, category] of cases) {
  assert.strictEqual(samples.sampleCategoryForSku(id, price), category, id + ' -> ' + category);
  assert.ok(samples.sampleForSku(id, price), id + ' sample must resolve to a file');
}
assert.strictEqual(samples.sampleCategoryForSku('instant-resume-makeover', 39), null, 'cheap offers without a category stay unmapped');

// 3) Every $349+ shelf offer carries a resolving sampleUrl.
const shelf = require('../src/commerce/public-shelf').publicShelf();
const expensive = shelf.filter((row) => Number(row.priceUsd) >= 349);
assert.ok(expensive.length > 0, 'shelf must contain $349+ offers');
for (const row of expensive) {
  assert.ok(row.sampleUrl, row.id + ' ($' + row.priceUsd + ') must have sampleUrl');
  const category = row.sampleUrl.replace('/samples/', '');
  assert.ok(samples.getSample(category), row.id + ' sampleUrl must resolve: ' + row.sampleUrl);
}
const audit = shelf.find((row) => row.id === 'instant-website-audit');
assert.ok(audit && audit.sampleUrl === '/samples/website-audit', 'audit hero links its sample');

// 4) Surfaces: sample link + fix-or-refund render above price.
const shell = fs.readFileSync(path.join(__dirname, '..', 'src', 'site', 'v2', 'shell.js'), 'utf8');
assert.ok(shell.includes('See a sample deliverable'), 'shell renders sample link');
assert.ok(shell.includes("case '/samples': return pageSamples();"), 'samples index route exists');
assert.ok(shell.includes("route.startsWith('/samples/')"), 'sample detail route exists');
const aside = shell.slice(shell.indexOf('<aside class="co-box">'));
assert.ok(aside.indexOf('_sampleLinkHtml(safeId, price)') > -1
  && aside.indexOf('_sampleLinkHtml(safeId, price)') < aside.indexOf('id="svcLivePrice"'),
  'sample link renders above the price in the pricing aside');

const four = fs.readFileSync(path.join(__dirname, '..', 'src', 'site', 'v2', 'four-products.js'), 'utf8');
assert.ok(four.indexOf('See a sample deliverable') > -1
  && four.indexOf('See a sample deliverable') < four.indexOf('Live price'),
  'four-products sample link renders above price');

const lsp = fs.readFileSync(path.join(__dirname, '..', 'backend', 'modules', 'live-service-preview.js'), 'utf8');
assert.ok(lsp.includes('sampleUrl:'), 'live preview exposes sampleUrl');
assert.ok(lsp.includes('Public sample deliverable'), 'live preview artifact references the public sample');


// 5) PR5 dispatcher-level regressions: /samples must survive the
// src/index.js v2Routes allowlist (PR4 registered it only in shell.js,
// so live /samples 404'd), plus sitemap/nav/llms/ecosystem/client gaps.
const indexSrc = fs.readFileSync(path.join(__dirname, '..', 'src', 'index.js'), 'utf8');
assert.ok(/'\/samples'/.test(indexSrc), '/samples in v2Routes allowlist');
assert.ok(indexSrc.includes("v2Path.startsWith('/samples/')"), '/samples/<category> dispatcher prefix');
assert.ok(!indexSrc.includes('priceBtcNum = priceUsd / spot'), 'service fallback BTC must be discounted');

const sitemapHelpers = require('../src/seo/sitemap-helpers');
assert.ok(sitemapHelpers.TOOL_HUB_PAGES.some((e) => e.path === '/samples'), '/samples in sitemap tool-hub pages');
assert.ok(sitemapHelpers.toolsUrlset('https://zeusai.pro').includes('/samples'), '/samples in tools sitemap');
const frontier = fs.readFileSync(path.join(__dirname, '..', 'src', 'frontier-engine.js'), 'utf8');
assert.ok(/SITE_ROUTES = \[[^\]]*'\/samples'/.test(frontier), '/samples in frontier SITE_ROUTES');
assert.ok(shell.includes('href="/samples" data-link>Sample deliverables'), 'footer nav links /samples');

const extensions = fs.readFileSync(path.join(__dirname, '..', 'src', 'site', 'sovereign-extensions.js'), 'utf8');
assert.ok(extensions.includes('priceBtc on the card is the discounted amount payable'), 'llms.txt priceBtc definition discounted');
assert.ok(!extensions.includes('priceBtc on the card is that list price divided'), 'llms.txt must not define priceBtc as full list');

const ecosystem = fs.readFileSync(path.join(__dirname, '..', 'ecosystem.config.js'), 'utf8');
const acmePins = ecosystem.match(/ACME_DATA_DIR: process\.env\.ACME_DATA_DIR \|\| '\/var\/www\/unicorn\/shared\/data\/client-magnet'/g) || [];
assert.strictEqual(acmePins.length, 2, 'ACME_DATA_DIR pinned in backend + site env blocks');

const client = fs.readFileSync(path.join(__dirname, '..', 'src', 'site', 'v2', 'client.js'), 'utf8');
assert.ok(!client.includes('priceBtc: btcSpot && btcSpot.usdPerBtc ? Number((priceUsd / btcSpot.usdPerBtc)'), 'hydrateMasterCatalog must not recompute full-list BTC');
assert.ok(client.includes("(priceUsd * 0.9) / btcSpot.usdPerBtc"), 'hydrateMasterCatalog fallback is discounted');
assert.ok(client.includes("_sseRoute === '/'"), 'pricing SSE hydration runs on homepage');

const magnet = fs.readFileSync(path.join(__dirname, '..', 'backend', 'modules', 'autonomous-client-magnet', 'index.js'), 'utf8');
assert.ok(magnet.includes('auditPersistence'), 'magnet status exposes resolved audits path');


// 6) Sample viewer renders markdown to clean HTML (no raw **, >, #),
//    escape-first so sample text can never inject markup; CmdK FAB is
//    hidden on small screens and hero secondary CTAs are demoted.
assert.ok(shell.includes('function _sampleMarkdownHtml'), 'sample markdown renderer exists');
assert.ok(shell.includes('class="sample-doc"'), 'sample page uses rendered article, not raw <pre>');
assert.ok(!shell.includes('<pre style="white-space:pre-wrap;line-height:1.65;margin-top:20px">'), 'raw-markdown <pre> viewer removed');
assert.ok(shell.includes('.sample-doc blockquote'), 'sample doc premium styles present');
assert.ok(/@media\(max-width:768px\)\{\.cmdk-fab\{display:none!important\}/.test(shell), 'CmdK FAB hidden on mobile (no overlap)');
assert.ok(shell.includes('class="hero-cta-secondary" href="/products"'), 'explore-services demoted to secondary hero link');
assert.ok(shell.includes('class="hero-cta-secondary" href="/social-network"'), 'ZeusAI Social demoted to secondary hero link');
assert.ok(shell.includes('id="heroXrayForm"') && shell.includes('id="dtHeroCta"'), 'primary free scan + $49 audit CTAs remain');

console.log('public-samples.test.js ok —', list.length, 'samples,', expensive.length, 'expensive shelf offers linked');
