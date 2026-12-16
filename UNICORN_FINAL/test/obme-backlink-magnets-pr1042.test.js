'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const obme = require('../src/site/backlink-magnet-hub');
const sov = require('../src/site/sovereign-extensions');
const seo = require('../src/seo/sitemap-helpers');
const shell = require('../src/site/v2/shell');

test('OBME/1.0: /research/state-of-ai-search, /hall-of-fame, /badges & 8 /index/category/:cat routes render clean 200 HTML with Rich JSON-LD', async () => {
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

  const rStudy = await call('/research/state-of-ai-search', { 'x-csp-nonce': 'nObme1' });
  assert.equal(rStudy.handled, true);
  assert.equal(rStudy.status, 200);
  assert.ok(rStudy.body.includes('"@type":"ScholarlyArticle"'));
  assert.ok(rStudy.body.includes('"@type":"Dataset"'));
  assert.ok(rStudy.body.includes('"@type":"SpeakableSpecification"'));
  assert.ok(rStudy.body.includes('Copy BibTeX'));

  const rHof = await call('/hall-of-fame', { 'x-csp-nonce': 'nObme2' });
  assert.equal(rHof.handled, true);
  assert.equal(rHof.status, 200);
  assert.ok(rHof.body.includes('Platinum Hall of Fame') || rHof.body.includes('Hall of Fame'));
  assert.ok(rHof.body.includes('"@type":"ItemList"'));

  const rBadges = await call('/badges', { 'x-csp-nonce': 'nObme3' });
  assert.equal(rBadges.handled, true);
  assert.equal(rBadges.status, 200);
  assert.ok(rBadges.body.includes('Badge &amp; Embed Studio'));
  assert.ok(rBadges.body.includes('id="badgeGenForm"'));

  for (const slug of obme.INDUSTRY_SLUGS) {
    const rCat = await call(`/index/category/${slug}`, { 'x-csp-nonce': 'nObmeCat' });
    assert.equal(rCat.handled, true, `/index/category/${slug} must handle`);
    assert.equal(rCat.status, 200);
    assert.ok(rCat.body.includes('"@type":"BreadcrumbList"'));
    assert.ok(rCat.body.includes('Copy Citation HTML'));
  }

  // Open CC-BY-4.0 JSON & CSV datasets support ETag + 304 + HTTP Link rel="canonical"
  for (const p of ['/api/research/open-dataset.json', '/api/research/open-dataset.csv']) {
    const d1 = await call(p);
    assert.equal(d1.handled, true);
    assert.equal(d1.status, 200);
    assert.ok(d1.headers.etag && d1.headers.etag.startsWith('W/"'));
    assert.ok(d1.headers.link && d1.headers.link.includes('rel="canonical"'));
    const d2 = await call(p, { 'if-none-match': d1.headers.etag });
    assert.equal(d2.status, 304);
  }
});

test('OBME/1.0: All 11 linkable backlink assets are indexed in /sitemap-tools.xml (0 noindex leaks) & linked from global footer', () => {
  const xml = seo.toolsUrlset('https://zeusai.pro');
  for (const p of ['/research/state-of-ai-search', '/hall-of-fame', '/badges', '/index/category/ai', '/index/category/crypto', '/index/category/saas']) {
    assert.ok(xml.includes(`https://zeusai.pro${p}</loc>`), `/sitemap-tools.xml must include ${p}`);
  }
  const health = seo.getSitemapHealthReport('https://zeusai.pro');
  assert.equal(health.ok, true);
  assert.equal(health.noindexLeaks, 0);

  const robots = seo.robotsTxt('https://zeusai.pro');
  assert.ok(robots.includes('Allow: /api/research/open-dataset.csv'));

  const homeHtml = shell.getHtml('/', { nonce: 'nObmeFoot' });
  assert.ok(homeHtml.includes('href="/research/state-of-ai-search"'));
  assert.ok(homeHtml.includes('href="/hall-of-fame"'));
  assert.ok(homeHtml.includes('href="/badges"'));
});
