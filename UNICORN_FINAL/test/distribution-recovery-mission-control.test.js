'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');

const aode = require('../backend/modules/autonomous-organic-distribution');
const acre = require('../backend/modules/abandoned-checkout-recovery');
const mc = require('../backend/modules/mission-control');

test('AODE/1.0 collects all high-value URLs, builds JSON Feed 1.1 & IndexNow dry-run', async () => {
  const key = aode.getIndexNowKey('zeusai.pro');
  assert.match(key, /^[0-9a-f]{32}$/);
  const urls = aode.collectDistributionUrls();
  assert.ok(urls.includes('https://zeusai.pro/academy'));
  assert.ok(urls.includes('https://zeusai.pro/verticals'));
  assert.ok(urls.includes('https://zeusai.pro/api/mcp'));
  assert.ok(urls.length >= 20);

  const feed = aode.buildJsonFeed();
  assert.equal(feed.version, 'https://jsonfeed.org/version/1.1');
  assert.ok(Array.isArray(feed.items) && feed.items.length >= 10);

  const dry = await aode.pushIndexNow({ dryRun: true });
  assert.equal(dry.ok, true);
  assert.equal(dry.dryRun, true);
  assert.ok(dry.urlCount >= 20);
});

test('ACRE/1.0 dispatches Stage 1 & Stage 2 recovery without duplicates and tracks recovered orders', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'acre-test-'));
  const ordersFile = path.join(tmpDir, 'orders.jsonl');
  const stateFile = path.join(tmpDir, 'recovery-sent.json');
  const now = Date.now();
  const sentEmails = [];
  const fakeMailer = {
    isConfigured: () => true,
    sendEmail: async (m) => { sentEmails.push(m); return { ok: true }; },
  };
  try {
    const rows = [
      // Pending 30 min ago -> Stage 1 eligible
      { orderId: 'ord_s1', serviceId: 'academy:pro', serviceName: 'Academy Pro', subtotal_fiat: 99, status: 'pending', created_at: new Date(now - 30 * 60 * 1000).toISOString(), buyer: { email: 'buyer1@example.com' } },
      // Pending 30 hours ago -> Stage 2 eligible
      { orderId: 'ord_s2', serviceId: 'instant-website-audit', serviceName: 'Website Audit', subtotal_fiat: 49, status: 'pending', created_at: new Date(now - 30 * 60 * 60 * 1000).toISOString(), buyer: { email: 'buyer2@example.com' } },
      // Paid order -> skipped
      { orderId: 'ord_paid', serviceId: 'academy:pro', subtotal_fiat: 99, status: 'paid', paid_via: 'paypal', paid_at: new Date(now - 60 * 1000).toISOString(), created_at: new Date(now - 120 * 1000).toISOString(), buyer: { email: 'paid@example.com' } },
    ];
    fs.writeFileSync(ordersFile, rows.map((r) => JSON.stringify(r)).join('\n') + '\n', 'utf8');

    const r1 = await acre.runRecoverySweep({ ordersFile, stateFile, nowMs: now, mailer: fakeMailer });
    assert.equal(r1.ok, true);
    assert.equal(r1.dispatchedCount, 2);
    assert.equal(sentEmails.length, 2);

    // Second sweep immediately -> ZERO duplicate emails
    const r2 = await acre.runRecoverySweep({ ordersFile, stateFile, nowMs: now + 1000, mailer: fakeMailer });
    assert.equal(r2.dispatchedCount, 0);
    assert.equal(sentEmails.length, 2);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('MC/1.0 aggregates real revenue by rail & renders Trusted-Types-safe Mission Control HTML', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mc-test-'));
  const ordersFile = path.join(tmpDir, 'orders.jsonl');
  const now = Date.now();
  try {
    const rows = [
      { orderId: 'ord_1', serviceId: 'academy:pro', subtotal_fiat: 99, status: 'paid', paid_via: 'paypal', paid_at: new Date(now - 1000).toISOString() },
      { orderId: 'ord_2', serviceId: 'academy:enterprise', subtotal_fiat: 299, status: 'paid', paid_via: 'btc', paid_at: new Date(now - 2 * 86400000).toISOString() },
      { orderId: 'ord_3', serviceId: 'starter', subtotal_fiat: 49, status: 'pending', created_at: new Date(now - 1000).toISOString() },
    ];
    fs.writeFileSync(ordersFile, rows.map((r) => JSON.stringify(r)).join('\n') + '\n', 'utf8');

    const snap = mc.getSnapshot({ ordersFile, nowMs: now });
    assert.equal(snap.ok, true);
    assert.equal(snap.revenue.paidCount, 2);
    assert.equal(snap.revenue.pendingCount, 1);
    assert.equal(snap.revenue.usdToday, 99);
    assert.equal(snap.revenue.usd7d, 398);
    assert.equal(snap.revenue.byRail.paypal, 99);
    assert.equal(snap.revenue.byRail.btc, 299);

    const html = mc.renderHtml('testnonce123');
    assert.ok(html.includes('ZeusAI Mission Control'));
    assert.ok(html.includes('trustedTypes.createPolicy'));
    assert.ok(html.includes('nonce="testnonce123"'));
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
