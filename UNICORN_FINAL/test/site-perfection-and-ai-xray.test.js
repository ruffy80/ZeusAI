'use strict';

process.env.NODE_ENV = 'test';
process.env.DISABLE_SELF_MUTATION = '1';
process.env.ZEUS_STATE_DIR = require('os').tmpdir();
process.env.SNM_STATE_DIR = require('os').tmpdir();
process.env.COMMERCIAL_DB_PATH = require('path').join(require('os').tmpdir(), `zeus-comm-test-${Date.now()}.sqlite`);
process.env.WITNESS_DB = require('path').join(require('os').tmpdir(), `zeus-wit-test-${Date.now()}.sqlite`);

const test = require('node:test');
const assert = require('node:assert/strict');

test('CSP nonce stamped centrally onto /trust, /contact, /academy & homepage live-inspect wired', () => {
  const shell = require('../src/site/v2/shell');
  for (const route of ['/trust', '/contact', '/']) {
    const html = shell.getHtml(route, { nonce: 'cspTestNonce42' });
    const scripts = [...html.matchAll(/<script\b([^>]*)>/gi)];
    assert.ok(scripts.length > 0, `${route} should contain script tags`);
    for (const [, attrs] of scripts) {
      assert.ok(attrs.includes('nonce="cspTestNonce42"'), `${route} has unnonced <script${attrs}>`);
    }
  }
  const homeHtml = shell.getHtml('/', { nonce: 'cspTestNonce42' });
  assert.ok(homeHtml.includes('zeusLiveInspect'), 'Homepage must include live-inspect-bootstrap');
  assert.ok(homeHtml.includes('zeusPhLaunchBar'), 'Homepage must include PH25 launch bar support');
  assert.ok(homeHtml.includes('/api/order/'), 'Homepage SSCR recovery bar must query /api/order/:id/status');
  assert.ok(!homeHtml.includes('Live live-scanned'), 'Typo fixed');

  const academy = require('../src/site/academy-page');
  const acHtml = academy.renderAcademyPageHtml('acNonce99');
  assert.ok(acHtml.includes('<script nonce="acNonce99">'));
  assert.ok(!acHtml.includes('/api/customer/logout'), 'Retired 410 logout removed');
});

test('Press Study live-inspect, Flagship $17.10 CTA, llms-txt Copy buttons & entity decoding, Commerce getOrder', async () => {
  const arsp = require('../backend/modules/autonomous-research-syndicator');
  const pressHtml = arsp.renderPressStudyHtml('pressNonce1');
  assert.ok(pressHtml.includes('zeusLiveInspect'), 'Press study must load live-inspect-bootstrap');
  assert.ok(pressHtml.includes('rel="me"'));

  const flagship = require('../src/site/flagship-funnel-page');
  const flHtml = flagship.renderFlagshipHtml('flNonce1');
  assert.ok(flHtml.includes('$17.10'), 'Flagship Card #1 must display $17.10 BTC for unicorn:ai-fix-pack');
  assert.ok(!flHtml.includes('Bitcoin ($44.10)'));
  assert.ok(flHtml.includes('id="flAuditUrl" class="inp" type="text"'), 'Bare domains accepted');

  const gen = require('../src/site/llms-txt-generator-page');
  const genHtml = gen.renderLlmsTxtGeneratorHtml('genNonce1');
  assert.ok(genHtml.includes('copyLlmsBtn') && genHtml.includes('copyRobotsBtn') && genHtml.includes('copyBadgeBtn'));
  assert.ok(genHtml.includes('business-profile-verification'));
  assert.ok(genHtml.includes('rel="me"'));

  const commerce = require('../src/site/sovereign-commerce');
  assert.equal(typeof commerce.getOrder, 'function', 'sovereign-commerce must export getOrder for /invoice/:id');
});

test('ZAIC/1.0 4-Engine AI-Search Citation X-Ray, Ed25519 Signed Certificate (/cert/:host) & Viral Share Strip', async () => {
  const zaic = require('../src/site/ai-certification-and-xray');
  const sampleAudit = {
    host: 'example.com',
    score: 75,
    passedCount: 9,
    checksTotal: 12,
    scannedAt: '2026-12-12T00:00:00Z',
    aiBotsBlocked: ['ClaudeBot'],
    detectedGaps: [{ issue: 'Missing /llms.txt', remediation: 'Publish /llms.txt' }],
  };

  const xray = zaic.computeFourEngineXray(sampleAudit);
  assert.equal(xray.length, 4);
  const claude = xray.find((e) => e.id === 'claude');
  assert.equal(claude.status, 'BLOCKED');

  const cert = zaic.buildSignedCertificatePayload('example.com', sampleAudit);
  assert.equal(cert.ok, true);
  assert.equal(cert.protocol, 'ZAIC/1.0');
  assert.equal(cert.tier, 'GOLD');
  assert.equal(cert.sha256.length, 64);
  assert.ok(cert.signature && cert.signature.length >= 32);

  const sov = require('../src/site/sovereign-extensions');
  const callRoute = async (url) => {
    let status = 0;
    let body = '';
    const res = {
      writeHead: (c) => { status = c; },
      end: (b) => { body = String(b || ''); },
      setHeader: () => {},
    };
    const handled = await sov.handle({ url, method: 'GET', headers: { 'x-csp-nonce': 'certNonce7' } }, res, {});
    return { handled, status, body };
  };

  const rCert = await callRoute('/cert/zeusai.pro');
  assert.equal(rCert.handled, true);
  assert.equal(rCert.status, 200);
  assert.ok(rCert.body.includes('ZAIC/1.0'));
  assert.ok(rCert.body.includes('4-Engine Live AI-Search Citation X-Ray'));
  assert.ok(rCert.body.includes('Share on X'));

  const rCertJson = await callRoute('/api/cert/zeusai.pro.json');
  assert.equal(rCertJson.handled, true);
  assert.equal(rCertJson.status, 200);
  const parsed = JSON.parse(rCertJson.body);
  assert.equal(parsed.ok, true);
  assert.equal(parsed.host, 'zeusai.pro');
  assert.equal(parsed.fourEngineXray.length, 4);

  const rTrack = await callRoute('/api/uaic/affiliate/track?ref=PH25');
  assert.equal(rTrack.handled, true);
  assert.equal(rTrack.status, 200);
  assert.equal(JSON.parse(rTrack.body).ref, 'PH25');

  const hub = require('../src/site/revenue-tools-hub');
  const audOut = hub.renderPublicAuditReportHtml('example.com', sampleAudit, 'n11');
  assert.ok(audOut.html.includes('4-Engine Live AI-Search Citation X-Ray'));
  assert.ok(audOut.html.includes('Share on X'));
  assert.ok(audOut.html.includes('/cert/example.com'));
});
