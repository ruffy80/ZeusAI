'use strict';

process.env.NODE_ENV = 'test';
process.env.DISABLE_SELF_MUTATION = '1';
process.env.UNICORN_RUNTIME_PROFILE = 'stable';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

process.env.ZEUS_STATE_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'zeus-perfection-'));

const ROOT = path.join(__dirname, '..');
const shellSrc = fs.readFileSync(path.join(ROOT, 'src/site/v2/shell.js'), 'utf8');
const stylesSrc = fs.readFileSync(path.join(ROOT, 'src/site/v2/styles.js'), 'utf8');
const clientSrc = fs.readFileSync(path.join(ROOT, 'src/site/v2/client.js'), 'utf8');
const indexSrc = fs.readFileSync(path.join(ROOT, 'src/index.js'), 'utf8');
const academySrc = fs.readFileSync(path.join(ROOT, 'src/site/academy-page.js'), 'utf8');
const langDoorsSrc = fs.readFileSync(path.join(ROOT, 'src/site/global-lang-doors.js'), 'utf8');
const shell = require('../src/site/v2/shell');

test('yellow cached-API banner is permanently suppressed and cannot shift navbar', () => {
  assert.ok(shellSrc.includes('.lhos-fallback-banner{display:none!important}'));
  assert.ok(stylesSrc.includes('.lhos-fallback-banner{display:none !important}'));
  assert.ok(!stylesSrc.includes('html[data-zeus-api-fallback="1"] .nav{top:34px}'));
  assert.ok(!shellSrc.includes('Serving a cached API response while Unicorn reconnects'));
  assert.ok(!shellSrc.includes("setAttribute('data-zeus-api-fallback','1')"));
  assert.ok(!clientSrc.includes("setAttribute('data-zeus-api-fallback', '1')"));
});

test('/api/services uses non-blocking background refresh on warm cache', () => {
  const start = indexSrc.indexOf("if (urlPath === '/api/services/list' || urlPath === '/api/services')");
  const slice = indexSrc.slice(start, start + 900);
  assert.ok(start > 0);
  assert.ok(!slice.includes('await refreshBackendRuntimeState(true)'), '/api/services must never block with force=true');
  assert.ok(slice.includes('runtimeSyncState.lastSyncAt'));
  assert.ok(slice.includes('refreshBackendRuntimeState(false)'));
});

test('zeusResilientFetch rethrows intentional AbortController cancellations without fallback banner', () => {
  assert.ok(shellSrc.includes('if (init && init.signal && init.signal.aborted) throw err;'));
  assert.ok(clientSrc.includes('if (init && init.signal && init.signal.aborted) throw err;'));
  assert.ok(shellSrc.includes('window.__zeusServicesWarmPromise'));
  assert.ok(clientSrc.includes('window.__zeusServicesWarmPromise'));
});

test('checkout BTC quote applies -10% discount and en-US formatting; zero leaked env var names', () => {
  assert.ok(clientSrc.includes('Math.round(rawUsd * 0.90 * 100) / 100'));
  assert.ok(clientSrc.includes("rate.toLocaleString('en-US'"));
  assert.ok(!clientSrc.includes('needs STRIPE_SECRET_KEY'));
  assert.ok(!clientSrc.includes('needs PAYPAL_CLIENT_ID/SECRET'));
  assert.ok(!clientSrc.includes('needs NOWPAYMENTS_API_KEY'));
  assert.ok(!clientSrc.includes('needs RESEND/BREVO/SMTP'));
});

test('/account eliminates 404 /api/uaic/revenue/stream retry storm and gates admin owner-revenue', () => {
  assert.ok(!clientSrc.includes("resilientES('/api/uaic/revenue/stream'"));
  assert.ok(!clientSrc.includes("api('/api/uaic/receipts'"));
  assert.ok(clientSrc.includes("localStorage.getItem('zeus_admin_token')"));
  assert.ok(clientSrc.includes('left:16px;bottom:16px'));
});

test('homepage resurrects all 5 interactive widgets + Cmd+K palette + English Concierge 2.0 with valid JS', () => {
  const html = shell.getHtml('/', { nonce: 'testnonce123' });
  const scripts = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)];
  let parsedCount = 0;
  for (const [, attrs, body] of scripts) {
    if (/type="application\/ld\+json"/i.test(attrs) || !body.trim()) continue;
    assert.doesNotThrow(() => new Function(body), 'Every inline script on / must parse cleanly');
    parsedCount += 1;
  }
  assert.ok(parsedCount >= 4);
  assert.ok(html.includes('id="zeusCmdkModal"'));
  assert.ok(html.includes('id="cmdkFab"'));
  assert.ok(html.includes('OMNISCIENT-2.0'));
  assert.ok(html.includes('extractDomainForScan'));
  assert.ok(html.includes("getElementById('roiTokenSpend')"));
  assert.ok(html.includes("querySelectorAll('.currency-toggle-btn')"));
  assert.ok(html.includes("querySelectorAll('.btn-pulse')"));
  assert.ok(html.includes("getElementById('btnVerifyMerkle')"));
  assert.ok(html.includes("getElementById('auditForm')"));
  assert.ok(!html.includes('Serving a cached API response'));
});

test('MCP count updated to 27 Tools, academy has footer & privacy-masked leaderboard', () => {
  assert.ok(shellSrc.includes('MCP (27 Tools)'));
  assert.ok(langDoorsSrc.includes('MCP (27 Tools)'));
  assert.ok(academySrc.includes('<footer'));
  assert.ok(academySrc.includes('Verified Graduate #'));
});

test('mobile Concierge docks in the corner instead of floating over card text', () => {
  assert.ok(!stylesSrc.includes('.concierge{right:12px;bottom:96px}'), 'no 96px float over cards');
  assert.ok(!stylesSrc.includes('body:has(#zeus-cookie:not([hidden])) .concierge{bottom:210px}'), 'no 210px float over cards');
  assert.ok(stylesSrc.includes('.concierge{right:max(12px,env(safe-area-inset-right,0px));bottom:calc(12px + env(safe-area-inset-bottom,0px))}'), 'docked safe-area corner');
  assert.ok(stylesSrc.includes('.concierge-btn{width:48px;height:48px;font-size:20px}'), 'compact 48px touch target');
  assert.ok(stylesSrc.includes('body:has(#zeus-cookie:not([hidden])) .concierge{visibility:hidden;pointer-events:none}'), 'yields to consent bar on mobile');
});
