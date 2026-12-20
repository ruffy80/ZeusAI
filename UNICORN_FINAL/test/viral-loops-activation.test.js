'use strict';
process.env.SNM_STATE_DIR = require('node:fs').mkdtempSync(require('node:path').join(require('node:os').tmpdir(), 'viral-test-'));

// Viral-loop activation: one honest referral rate everywhere, bare-route
// redirects, sitemap + llms-full coverage, audit-report referral CTA and
// cross-links, homepage strip. Opt-in surfaces only — this suite also pins
// that no auto-posting/outbound module is enabled by these changes.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

const referral = require('../src/commerce/referral-engine-real');
const seo = require('../src/seo/sitemap-helpers');
const sov = require('../src/site/sovereign-extensions');

test('referral terms: engine defaults are the one public rate (20% / 10% off / manual BTC)', () => {
  assert.equal(referral.DEFAULT_PAYOUT_PCT, 20);
  assert.equal(referral.DEFAULT_DISCOUNT_PCT, 10);
  assert.match(referral.REFERRAL_TERMS_LABEL, /Earn 20% referral commission/);
  assert.match(referral.REFERRAL_TERMS_LABEL, /manual/);

  // ensureTrackedCode must not default to a different rate than minting.
  const engine = read('src/commerce/referral-engine-real.js');
  assert.ok(!engine.includes("REFERRAL_PAYOUT_PCT', '10'"), 'no 10% payout default left in engine');

  // Every public surface states 20% and none states the old rates.
  const surfaces = {
    'src/site/ai-certification-and-xray.js': /Earn 20% referral commission/,
    'src/site/revenue-tools-hub.js': /Earn 20% BTC Commission \+ Give 10% Off/,
    'src/site/flagship-funnel-page.js': /10% Off \+ 20% Commission/,
    'src/site/github-action-install-page.js': /20% BTC partner/,
    'src/site/mcp-install-page.js': /20% BTC partner commission/,
    'src/site/partners-widget-page.js': /earn 20% affiliate commission/,
    'src/site/v2/shell.js': /20% referral commission/,
    'src/site/sovereign-extensions.js': /earn 20% referral commission, buyer gets 10% off, BTC payouts are manual/,
    'backend/modules/autonomous-client-magnet/index.js': /referrerCreditPct: 20/,
  };
  for (const [rel, re] of Object.entries(surfaces)) {
    assert.match(read(rel), re, `${rel} must state the canonical 20% rate`);
  }
  const stale = [
    /Earn 30%:/,
    /Earn 10% BTC Commission/,
    /10% Off \+ 10% Commission/,
    /10% BTC partner commission/,
    /10% Referral Bounty/,
    /10–25% of first-year revenue/,
    /pending 10% commission/,
  ];
  for (const rel of Object.keys(surfaces)) {
    const src = read(rel);
    for (const re of stale) assert.ok(!re.test(src), `${rel} still contains stale rate ${re}`);
  }
});

test('bare-route redirects: /leaderboard, /badge, /embed are exact-match 301s', async () => {
  const call = async (url, method = 'GET') => {
    let status = 0;
    const headers = {};
    let body = '';
    const res = {
      getHeader: () => null,
      setHeader: (k, v) => { headers[k.toLowerCase()] = v; },
      writeHead: (c, h) => {
        status = c;
        for (const [k, v] of Object.entries(h || {})) headers[k.toLowerCase()] = v;
      },
      end: (b) => { body = String(b || ''); },
    };
    const handled = await sov.handle({ url, method, headers: {} }, res, {});
    return { handled, status, headers, body };
  };

  const cases = [
    ['/leaderboard', '/index/ai-readiness'],
    ['/leaderboard/', '/index/ai-readiness'],
    ['/badge', '/badges'],
    ['/embed', '/badges'],
  ];
  for (const [from, to] of cases) {
    const r = await call(from);
    assert.equal(r.handled, true, `${from} must be handled`);
    assert.equal(r.status, 301, `${from} must 301`);
    assert.equal(r.headers.location, to, `${from} -> ${to}`);
  }
  const head = await call('/badge', 'HEAD');
  assert.equal(head.status, 301);
  assert.equal(head.body, '');
});

test('sitemap-tools lists the viral surfaces (canonical /affiliate, not the /referral alias)', () => {
  const xml = seo.toolsUrlset('https://zeusai.pro');
  for (const p of ['/share', '/affiliate', '/badges', '/hall-of-fame', '/index/ai-readiness', '/partners']) {
    assert.ok(xml.includes(`https://zeusai.pro${p}</loc>`), `sitemap-tools must include ${p}`);
  }
  assert.ok(!xml.includes('https://zeusai.pro/referral</loc>'), '/referral is a 302 alias and stays out of the sitemap');
  const health = seo.getSitemapHealthReport('https://zeusai.pro');
  assert.equal(health.noindexLeaks, 0);
});

test('llms-full.txt and llms.txt list share/badge/hall/referral/embed surfaces at 20%', async () => {
  const sags = require('../backend/modules/seo-aeo-geo-singularity');
  const full = sags.buildLlmsFullTxt();
  for (const needle of ['/share', '/badges', '/hall-of-fame', '/referral', '/partners', '/index/ai-readiness', '/embed/badge.js', 'earn 20% referral commission']) {
    assert.ok(full.includes(needle), `llms-full.txt must include ${needle}`);
  }

  let status = 0;
  let body = '';
  const res = {
    getHeader: () => null,
    setHeader: () => {},
    writeHead: (c) => { status = c; },
    end: (b) => { body = String(b || ''); },
  };
  const handled = await sov.handle({ url: '/llms.txt', method: 'GET', headers: {} }, res, {});
  assert.equal(handled, true);
  assert.equal(status, 200);
  for (const needle of ['/share', '/badges', '/hall-of-fame', '/referral', '/partners', 'earn 20% referral commission']) {
    assert.ok(body.includes(needle), `llms.txt must include ${needle}`);
  }
  assert.ok(!body.includes('10% Referral Bounty'));
});

test('audit report: opt-in referral mint CTA + viral cross-links', () => {
  const hub = require('../src/site/revenue-tools-hub');
  const out = hub.renderPublicAuditReportHtml('example.com', {
    score: 82,
    passedCount: 10,
    checksTotal: 12,
    detectedGaps: [{ id: 'llms_txt_present', issue: 'Missing /llms.txt', remediation: 'Publish /llms.txt' }],
    scannedAt: '2026-12-20T00:00:00.000Z',
  }, 'testNonce1');
  assert.ok(out && out.html, 'audit report must render');
  const html = out.html;
  assert.ok(html.includes('id="auditReferralForm"'), 'referral mint form present');
  assert.ok(html.includes("fetch('/api/referral/code'"), 'mints via existing /api/referral/code');
  assert.ok(html.includes('Earn 20% referral commission'));
  assert.ok(html.includes('BTC payouts are manual'));
  for (const href of ['/hall-of-fame', '/index/ai-readiness', '/badges', '/partners', '/share', '/referral']) {
    assert.ok(html.includes(`href="${href}"`), `audit report must cross-link ${href}`);
  }
  assert.ok(!html.includes('Earn 30%'), 'stale 30% share-strip rate must be gone');
});

test('homepage carries one viral CTA strip; no auto-posting is enabled', () => {
  const shell = require('../src/site/v2/shell');
  const html = shell.getHtml('/');
  assert.ok(html.includes('id="homeViralLoop"'), 'homepage viral strip present');
  for (const href of ['/tools/ai-readiness-audit', '/badges', '/hall-of-fame', '/referral']) {
    assert.ok(html.includes(`href="${href}"`), `homepage strip must link ${href}`);
  }
  assert.ok(html.includes('earn 20% commission'));

  // Hard limits: these changes must not switch on outbound automation.
  const touched = [
    'src/site/sovereign-extensions.js',
    'src/site/revenue-tools-hub.js',
    'src/site/ai-certification-and-xray.js',
    'src/site/v2/shell.js',
  ].map(read).join('\n');
  assert.ok(!/socialMediaViralizer\s*\.\s*(start|enable|arm)/.test(touched));
  assert.ok(!/viral.*cron|auto-?post.*enable/i.test(touched.replace(/nothing is auto-posted/g, '')));
});
