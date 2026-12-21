'use strict';

process.env.NODE_ENV = 'test';
process.env.DISABLE_SELF_MUTATION = '1';
process.env.ZEUS_STATE_DIR = require('os').tmpdir();
process.env.SNM_STATE_DIR = require('os').tmpdir();
process.env.COMMERCIAL_DB_PATH = require('path').join(require('os').tmpdir(), `zeus-rev-test-${Date.now()}.sqlite`);
process.env.WITNESS_DB = require('path').join(require('os').tmpdir(), `zeus-rev-wit-${Date.now()}.sqlite`);

const test = require('node:test');
const assert = require('node:assert/strict');

test('$9 Express Starter SKU (unicorn:llms-express) registered, priced on checkout, and fulfills 2 files', async () => {
  const usc = require('../backend/modules/unicorn-sovereign-catalog');
  const sku = usc.UNICORN_PRODUCTS.find((p) => p.id === 'unicorn:llms-express');
  assert.ok(sku, 'unicorn:llms-express must exist');
  assert.equal(sku.priceUsd, 9);

  const shell = require('../src/site/v2/shell');
  const coHtml = shell.getHtml('/checkout/', { plan: 'unicorn:llms-express', nonce: 'n1' });
  assert.ok(coHtml.includes('Express /llms.txt'));
  assert.ok(coHtml.includes('$9.00'));

  const fe = require('../src/site/v2/fulfillment-engine');
  const art = await fe.fulfillService(
    { id: 'test-express-1', plan: 'unicorn:llms-express', meta: { url: 'https://demo-express.io' }, amount: 9 },
    'unicorn:llms-express'
  );
  const body = String((art && art.content) || '');
  assert.ok(body.includes('/llms.txt'));
  assert.ok(body.includes('OAI-SearchBot'));
  assert.ok(body.includes('npx zeusai-audit demo-express.io'));
});

test('Homepage renders above-the-fold Hero 4-Engine AI X-Ray Bar with valid CSP nonce', () => {
  const shell = require('../src/site/v2/shell');
  const html = shell.getHtml('/', { nonce: 'heroNonce88' });
  assert.ok(html.includes('id="heroXrayForm"'));
  assert.ok(html.includes('id="heroXrayUrl"'));
  assert.ok(html.includes('4-Engine AI-Search X-Ray'));
  assert.ok(html.includes('/partners'));
  const scripts = [...html.matchAll(/<script\b([^>]*)>/gi)];
  for (const [, attrs] of scripts) {
    assert.ok(attrs.includes('nonce="heroNonce88"'));
  }
});

test('Embeddable Partner AI-Checker Widget (/embed/ai-checker.js) & /partners page are live, valid ES5 & CORS-open', async () => {
  const pw = require('../src/site/partners-widget-page');
  const js = pw.buildEmbedAiCheckerJs();
  assert.doesNotThrow(() => new Function(js), 'Embeddable AI-checker widget must be valid JS');
  assert.ok(js.includes('/api/magnet/instant-audit-teaser'));
  assert.ok(js.includes('attachShadow'));
  assert.ok(js.includes('Powered by ZeusAI'));

  const sov = require('../src/site/sovereign-extensions');
  const callRoute = async (url) => {
    let status = 0;
    let headers = {};
    let body = '';
    const res = {
      writeHead: (c, h) => { status = c; headers = h || {}; },
      end: (b) => { body = String(b || ''); },
      setHeader: () => {},
    };
    const handled = await sov.handle({ url, method: 'GET', headers: { 'x-csp-nonce': 'ptNonce7' } }, res, {});
    return { handled, status, headers, body };
  };

  const rJs = await callRoute('/embed/ai-checker.js');
  assert.equal(rJs.handled, true);
  assert.equal(rJs.status, 200);
  assert.equal(rJs.headers['Access-Control-Allow-Origin'], '*');

  const rPage = await callRoute('/partners');
  assert.equal(rPage.handled, true);
  assert.equal(rPage.status, 200);
  assert.ok(rPage.body.includes('/embed/ai-checker.js'));
  assert.ok(rPage.body.includes('unicorn%3Aagency-ai-pack'));
});

test('Dynamic /sitemap-tools.xml includes /partners & curated /vs/ duels, and socialMediaViralizer stops Mastodon/Bluesky spam', () => {
  const sm = require('../src/seo/sitemap-helpers');
  const xml = sm.toolsUrlset('https://zeusai.pro');
  assert.ok(xml.includes('https://zeusai.pro/partners'));
  assert.ok(xml.includes('https://zeusai.pro/vs/shopify.com-vs-woocommerce.com'));
  assert.ok(xml.includes('https://zeusai.pro/vs/deepseek.com-vs-openai.com'));

  const fs = require('fs');
  const path = require('path');
  const virSrc = fs.readFileSync(path.join(__dirname, '../backend/modules/socialMediaViralizer.js'), 'utf8');
  assert.ok(!virSrc.includes('setTimeout(() => this.postToAllPlatforms()'), 'Boot-time social spam must stay removed');
  assert.ok(virSrc.includes('VIRALIZER_LEGACY_SOCIAL'), 'Legacy viralizer must defer Mastodon/Bluesky to ARSP/1.0');
});

test('scan result proof metadata and conditional upsell are wired', () => {
  const fs = require('fs'); const path = require('path');
  const magnet = fs.readFileSync(path.join(__dirname, '../backend/modules/autonomous-client-magnet/index.js'), 'utf8');
  const shell = fs.readFileSync(path.join(__dirname, '../src/site/v2/shell.js'), 'utf8');
  assert.ok(magnet.includes('scanProof') && magnet.includes('engineLabel') && magnet.includes("kind: 'monitor'"));
  assert.ok(shell.includes('12-point scan ·') && shell.includes('SHA-256') && shell.includes('Keep 100/100 — Monthly Monitor'));
});
