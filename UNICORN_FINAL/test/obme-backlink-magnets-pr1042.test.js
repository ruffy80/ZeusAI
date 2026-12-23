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
  // GSC Dataset fix: creator must be a typed Organization object (a bare
  // { "@id": ... } reference is an invalid object type) and license is required.
  assert.ok(rStudy.body.includes('"creator":{"@type":"Organization"'), 'Dataset creator must be a typed Organization object');
  assert.ok(!rStudy.body.includes('"creator":{"@id"'), 'Dataset creator must not be a bare @id reference');
  assert.ok(rStudy.body.includes('"license":"https://creativecommons.org/licenses/by/4.0/"'), 'Dataset must carry its CC-BY-4.0 license URL');
  assert.ok(rStudy.body.includes('"publisher":{"@type":"Organization"'), 'ScholarlyArticle publisher must be a typed Organization object');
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
  assert.ok(homeHtml.includes('href="https://zeusai.pro/research/feed.xml"'));
  assert.ok(homeHtml.includes('href="https://zeusai.pro/research/feed.json"'));
  assert.ok(homeHtml.includes('https://ruffy80.github.io/ai-readiness-open-dataset/'));
});

test('OBME/2.0: /embed/badge.js Shadow-DOM trust widget, /research/feed.{xml,json} (ETag/304) & strict external Referer badge adopter telemetry', async () => {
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

  // 1. One-line Shadow-DOM trust seal script with CORS + ETag/304
  const w1 = await call('/embed/badge.js');
  assert.equal(w1.handled, true);
  assert.equal(w1.status, 200);
  assert.equal(w1.headers['access-control-allow-origin'], '*');
  assert.ok(w1.body.includes('attachShadow'));
  assert.ok(w1.body.includes('/cert/'));
  const w2 = await call('/embed/badge.js', { 'if-none-match': w1.headers.etag });
  assert.equal(w2.status, 304);

  // 2. Research RSS 2.0 & JSON Feed 1.1 with ETag/304 + rel=canonical
  const rss1 = await call('/research/feed.xml');
  assert.equal(rss1.handled, true);
  assert.equal(rss1.status, 200);
  assert.ok(rss1.body.includes('<rss version="2.0"'));
  assert.ok(rss1.body.includes('https://zeusai.pro/research/state-of-ai-search'));
  const rss2 = await call('/research/feed.xml', { 'if-none-match': rss1.headers.etag });
  assert.equal(rss2.status, 304);

  const jf1 = await call('/research/feed.json');
  assert.equal(jf1.handled, true);
  assert.equal(jf1.status, 200);
  const parsedFeed = JSON.parse(jf1.body);
  assert.equal(parsedFeed.version, 'https://jsonfeed.org/version/1.1');
  assert.ok(Array.isArray(parsedFeed.items) && parsedFeed.items.length >= 10);
  const jf2 = await call('/research/feed.json', { 'if-none-match': jf1.headers.etag });
  assert.equal(jf2.status, 304);

  // 3. Strict public external Referer filter (ignores own host, localhost, private IPs)
  assert.equal(obme.recordBadgeEmbedReferer('zeusai.pro', 'https://zeusai.pro/badges'), null);
  assert.equal(obme.recordBadgeEmbedReferer('zeusai.pro', 'http://localhost:3001/'), null);
  assert.equal(obme.recordBadgeEmbedReferer('zeusai.pro', 'http://127.0.0.1/'), null);

  // 4. Verified adopters JSON endpoint renders cleanly
  const ad = await call('/research/verified-adopters.json');
  assert.equal(ad.handled, true);
  assert.equal(ad.status, 200);
  const adJson = JSON.parse(ad.body);
  assert.equal(adJson.ok, true);
  assert.equal(adJson.protocol, 'OBME/2.0');
  assert.ok(Array.isArray(adJson.adopters));
});
