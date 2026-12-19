'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const seo = require('../src/seo/sitemap-helpers');
const shell = require('../src/site/v2/shell');
const sov = require('../src/site/sovereign-extensions');
const hub = require('../src/site/revenue-tools-hub');
const worldIndex = require('../src/site/world-index-page');
const academyPage = require('../src/site/academy-page');

test('AIOS/1.0: Conditional 304 Not Modified + ETag + HTTP Link rel="canonical" on XML sitemaps, /llms.txt & PDF/CSV docs', async () => {
  const call = async (url, headers = {}) => {
    let status = 0;
    let outHeaders = {};
    let body = '';
    const res = {
      getHeader: () => null,
      setHeader: (k, v) => { outHeaders[k.toLowerCase()] = v; },
      writeHead: (c, h) => {
        status = c;
        for (const [k, v] of Object.entries(h || {})) outHeaders[k.toLowerCase()] = v;
      },
      end: (b) => { body = String(b || ''); },
    };
    const handled = await sov.handle({ url, method: 'GET', headers }, res, {});
    return { handled, status, headers: outHeaders, body };
  };

  for (const p of ['/sitemap-index.xml', '/sitemap.xml', '/sitemap-tools.xml', '/llms.txt', '/facts.csv']) {
    const r1 = await call(p);
    assert.equal(r1.handled, true, `${p} must be handled`);
    assert.equal(r1.status, 200, `${p} first request must be 200`);
    assert.ok(r1.headers.etag && r1.headers.etag.startsWith('W/"'), `${p} must send weak ETag`);
    assert.ok(r1.headers.link && r1.headers.link.includes(`rel="canonical"`), `${p} must send HTTP Link rel="canonical"`);

    const r2 = await call(p, { 'if-none-match': r1.headers.etag });
    assert.equal(r2.handled, true);
    assert.equal(r2.status, 304, `${p} with matching If-None-Match must return 304 Not Modified`);
    assert.equal(r2.body, '');
  }
});

test('AIOS/1.0: Canonical subdomain 301 consolidator, legacy 404->301 aliases & Disallow /services?buy=', () => {
  const indexSrc = fs.readFileSync(path.join(__dirname, '../src/index.js'), 'utf8');
  assert.ok(indexSrc.includes("rawHost === 'm.zeusai.pro' || rawHost === 'www.zeusai.pro' || rawHost === 'app.zeusai.pro'"));
  assert.ok(indexSrc.includes("Location: 'https://zeusai.pro' + targetPath"));
  assert.ok(indexSrc.includes("'/en': '/'"));
  assert.ok(indexSrc.includes("'/mo': '/'"));
  assert.ok(indexSrc.includes("'/plan': '/pricing'"));
  assert.ok(indexSrc.includes("'/evaluate': '/tools/ai-readiness-audit'"));
  assert.ok(indexSrc.includes("'X-Robots-Tag': 'noindex, follow'"));

  const robots = seo.robotsTxt('https://zeusai.pro');
  assert.ok(robots.includes('Disallow: /services?buy='));
});

test('AIOS/1.0: Google AI Overviews SpeakableSpecification, HowTo & DefinedTermSet schemas emitted across flagship surfaces', () => {
  const homeHtml = shell.getHtml('/', { nonce: 'nHome1041' });
  assert.ok(homeHtml.includes('"@type":"SpeakableSpecification"'));

  const solHtml = shell.getHtml('/solutions/model-routing', { nonce: 'nSol1041' });
  assert.ok(solHtml.includes('"@type":"SpeakableSpecification"'));

  const toolHtml = hub.renderToolPageHtml('ai-readiness-audit', 'nTool1041');
  assert.ok(toolHtml.includes('"@type":"HowTo"'));
  assert.ok(toolHtml.includes('"@type":"SpeakableSpecification"'));
  assert.ok(toolHtml.includes('content="index, follow"'));

  const idxHtml = worldIndex.renderWorldIndexHtml('nIdx1041');
  assert.ok(idxHtml.includes('"@type":"DefinedTermSet"'));
  assert.ok(idxHtml.includes('"@type":"SpeakableSpecification"'));

  const acadHtml = academyPage.renderAcademyPageHtml('nAcad1041');
  assert.ok(acadHtml.includes('"@type":"SpeakableSpecification"'));
});
