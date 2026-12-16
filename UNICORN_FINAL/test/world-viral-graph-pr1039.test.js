'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const shell = require('../src/site/v2/shell');
const zaic = require('../src/site/ai-certification-and-xray');
const vsBattle = require('../src/site/vs-battle-page');
const worldIndex = require('../src/site/world-index-page');
const sov = require('../src/site/sovereign-extensions');

test('Global Entity Knowledge Graph: Organization.sameAs + rel="me" + Footer + /llms.txt fuse all official profiles', async () => {
  const html = shell.getHtml('/', { nonce: 'testNonce1039' });
  const expectedProfiles = [
    'https://www.facebook.com/zeusaiunicorn',
    'https://x.com/Webby09262107',
    'https://whop.com/curious-minds-hub-15e8/',
    'https://discord.gg/rqK7UJVm9H',
    'https://www.producthunt.com/@zeusai',
    'https://www.skool.com/@vladoi-ionut-5899',
    'https://github.com/ruffy80/ZeusAI',
  ];
  for (const url of expectedProfiles) {
    assert.ok(html.includes(url), `Home JSON-LD / HTML must include ${url}`);
  }
  assert.ok(html.includes('<link rel="me" href="https://www.facebook.com/zeusaiunicorn">'));
  assert.ok(html.includes('<link rel="me" href="https://x.com/Webby09262107">'));

  // /llms.txt must also publish the official verified brand profiles
  let status = 0;
  let body = '';
  const res = {
    writeHead: (c) => { status = c; },
    end: (b) => { body = String(b || ''); },
    setHeader: () => {},
  };
  const handled = await sov.handle({ url: '/llms.txt', method: 'GET', headers: {} }, res, {});
  assert.equal(handled, true);
  assert.equal(status, 200);
  for (const url of expectedProfiles) {
    assert.ok(body.includes(url), `/llms.txt must include ${url}`);
  }
});

test('ZAIC/1.0 Certificate (/cert/:host): Challenge a Competitor Duel + GitHub Markdown Badge + Omnichannel Share', () => {
  const html = zaic.renderCertificateHtml('openai.com', {
    host: 'openai.com',
    score: 83,
    passedCount: 10,
    checksTotal: 12,
    checks: [],
    scannedAt: '2026-12-16T00:00:00Z',
  }, 'nonceCert1039');

  assert.ok(html.includes('Challenge a Competitor'), 'Must include rival duel launcher');
  assert.ok(html.includes('id="certDuelForm"'));
  assert.ok(html.includes('/vs/openai.com-vs-zeusai.pro'));
  assert.ok(html.includes('id="certMdPre"'), 'Must include GitHub README Markdown badge');
  assert.ok(html.includes('[![ZeusAI AI-Readiness 83/100]'));
  assert.ok(html.includes('id="copyCertMdBtn"'));
  assert.ok(html.includes('Share on X'));
  assert.ok(html.includes('facebook.com/sharer/sharer.php'));
  assert.ok(html.includes('https://wa.me/'));
  assert.ok(html.includes('https://t.me/share/url'));
  assert.ok(html.includes('https://www.facebook.com/zeusaiunicorn'));
  assert.ok(html.includes('https://whop.com/curious-minds-hub-15e8/'));
  assert.ok(html.includes('https://discord.gg/rqK7UJVm9H'));
});

test('/vs/:pair & /index/ai-readiness include Omnichannel Viral Share Bars (X, FB, LI, WA, TG, Discord, Whop 30%)', () => {
  const vsRes = vsBattle.renderVsBattleHtml('openai.com-vs-anthropic.com', 'nonceVs1039');
  assert.equal(vsRes.ok, true);
  assert.ok(vsRes.html.includes('facebook.com/sharer/sharer.php'));
  assert.ok(vsRes.html.includes('https://wa.me/'));
  assert.ok(vsRes.html.includes('https://t.me/share/url'));
  assert.ok(vsRes.html.includes('https://discord.gg/rqK7UJVm9H'));
  assert.ok(vsRes.html.includes('https://whop.com/curious-minds-hub-15e8/'));

  const idxHtml = worldIndex.renderWorldIndexHtml('nonceIdx1039');
  assert.ok(idxHtml.includes('Share Live World Index'));
  assert.ok(idxHtml.includes('x.com/intent/tweet'));
  assert.ok(idxHtml.includes('facebook.com/sharer/sharer.php'));
  assert.ok(idxHtml.includes('https://wa.me/'));
  assert.ok(idxHtml.includes('https://t.me/share/url'));
  assert.ok(idxHtml.includes('https://www.facebook.com/zeusaiunicorn'));
  assert.ok(idxHtml.includes('https://whop.com/curious-minds-hub-15e8/'));
});
