'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');

function tmpDir(prefix) {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

// ── Step 4: Email sendEmail alias + ACRE recovery fix ────────────────────────
test('Step 4: transactional-email exports sendEmail alias matching sendRaw', () => {
  const tx = require('../src/commerce/transactional-email');
  assert.equal(typeof tx.sendRaw, 'function');
  assert.equal(tx.sendEmail, tx.sendRaw);
});

test('Step 4: ACRE sends Stage 1 HTML+text recovery via sendRaw and skips synthetic/smoke emails', async () => {
  const dir = tmpDir('acre-test-');
  const ordersFile = path.join(dir, 'orders.jsonl');
  const stateFile = path.join(dir, 'recovery-sent.json');
  const passesFile = path.join(dir, 'recovery-passes.json');
  const nowMs = Date.now();
  const oneHourAgo = new Date(nowMs - 60 * 60 * 1000).toISOString();

  const orders = [
    {
      orderId: 'ord_real_buyer_1',
      serviceId: 'unicorn:llms-express',
      serviceName: 'LLMs Express Pack',
      subtotal_fiat: 9,
      status: 'pending',
      created_at: oneHourAgo,
      buyer: { email: 'founder@acmecorp.io' },
    },
    {
      orderId: 'ord_smoke_bot_2',
      serviceId: 'unicorn:llms-express',
      serviceName: 'LLMs Express Pack',
      subtotal_fiat: 9,
      status: 'pending',
      created_at: oneHourAgo,
      buyer: { email: 'smoke-test@example.com' },
    },
  ];
  fs.writeFileSync(ordersFile, orders.map((o) => JSON.stringify(o)).join('\n') + '\n');

  const sentCalls = [];
  const fakeMailer = {
    isConfigured: () => true,
    sendRaw: async (payload) => {
      sentCalls.push(payload);
      return { ok: true, provider: 'resend', messageId: 're_test_123' };
    },
  };

  const acre = require('../backend/modules/abandoned-checkout-recovery');
  const res = await acre.runRecoverySweep({
    nowMs,
    ordersFile,
    stateFile,
    passesFile,
    mailer: fakeMailer,
    dryRun: false,
  });

  assert.equal(res.ok, true);
  assert.equal(res.emailConfigured, true);
  assert.equal(res.dispatchedCount, 1);
  assert.equal(sentCalls.length, 1);
  assert.equal(sentCalls[0].to, 'founder@acmecorp.io');
  assert.ok(sentCalls[0].html && sentCalls[0].html.includes('Resume Checkout in 1 Click'));
  assert.ok(sentCalls[0].text.includes('ord_real_buyer_1'));
});

// ── Step 4: Paddle & LemonSqueezy HMAC verification + Smart Card Router ──────
test('Step 4: Paddle & LemonSqueezy webhook HMAC-SHA256 verification and smart card priority', () => {
  const alt = require('../src/commerce/alt-rails-os');

  // Paddle signature: ts=<unix>;h1=<hmac_sha256(ts + ":" + rawBody)>
  const paddleSecret = 'pdl_ntfset_test_secret_123456';
  const rawPaddle = Buffer.from(JSON.stringify({ event_id: 'evt_p_1', event_type: 'transaction.completed' }), 'utf8');
  const ts = Math.floor(Date.now() / 1000);
  const h1 = crypto.createHmac('sha256', paddleSecret).update(Buffer.concat([Buffer.from(ts + ':'), rawPaddle])).digest('hex');
  assert.equal(alt.verifyPaddleWebhookSignature(rawPaddle, `ts=${ts};h1=${h1}`, paddleSecret).ok, true);
  assert.equal(alt.verifyPaddleWebhookSignature(rawPaddle, `ts=${ts};h1=${'0'.repeat(64)}`, paddleSecret).ok, false);
  assert.equal(alt.verifyPaddleWebhookSignature(rawPaddle, `ts=${ts - 9999};h1=${h1}`, paddleSecret).ok, false);

  // LemonSqueezy signature: hex HMAC-SHA256 over raw body
  const lsSecret = 'ls_whsec_test_secret_987654';
  const rawLs = Buffer.from(JSON.stringify({ meta: { event_name: 'order_created' } }), 'utf8');
  const lsSig = crypto.createHmac('sha256', lsSecret).update(rawLs).digest('hex');
  assert.equal(alt.verifyLemonSqueezyWebhookSignature(rawLs, lsSig, lsSecret).ok, true);
  assert.equal(alt.verifyLemonSqueezyWebhookSignature(rawLs, 'f'.repeat(64), lsSecret).ok, false);

  // Smart card router priority order when Paddle + LemonSqueezy + Stripe armed
  const prev = {
    PADDLE_API_KEY: process.env.PADDLE_API_KEY,
    PADDLE_WEBHOOK_SECRET: process.env.PADDLE_WEBHOOK_SECRET,
    LEMONSQUEEZY_API_KEY: process.env.LEMONSQUEEZY_API_KEY,
    LEMONSQUEEZY_STORE_ID: process.env.LEMONSQUEEZY_STORE_ID,
    LEMONSQUEEZY_VARIANT_ID: process.env.LEMONSQUEEZY_VARIANT_ID,
    LEMONSQUEEZY_WEBHOOK_SECRET: process.env.LEMONSQUEEZY_WEBHOOK_SECRET,
    STRIPE_SECRET_KEY: process.env.STRIPE_SECRET_KEY,
    STRIPE_WEBHOOK_SECRET: process.env.STRIPE_WEBHOOK_SECRET,
  };
  try {
    process.env.PADDLE_API_KEY = 'pdl_live_apikey_1234567890abcdef';
    process.env.PADDLE_WEBHOOK_SECRET = 'pdl_ntfset_1234567890';
    process.env.LEMONSQUEEZY_API_KEY = 'eyJ_lemon_live_key_1234567890';
    process.env.LEMONSQUEEZY_STORE_ID = '12345';
    process.env.LEMONSQUEEZY_VARIANT_ID = '67890';
    process.env.LEMONSQUEEZY_WEBHOOK_SECRET = 'ls_secret_1234567890';
    process.env.STRIPE_SECRET_KEY = 'sk_live_1234567890abcdef1234';
    process.env.STRIPE_WEBHOOK_SECRET = 'whsec_1234567890abcdef';

    const order = alt.selectBestCardRail();
    assert.equal(order[0], 'paddle');
    assert.equal(order[1], 'lemonsqueezy');
    assert.equal(order[2], 'stripe');

    const irs = require('../src/commerce/integration-status').snapshot();
    assert.equal(irs.rails.paddle.merchantOfRecord, true);
    assert.equal(irs.rails.lemonsqueezy.merchantOfRecord, true);
  } finally {
    for (const [k, v] of Object.entries(prev)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  }
});

// ── Step 5: Surgical Audit-First Autonomous Outreach (SAOE/1.0) ──────────────
test('Step 5: SAOE DNS guardian, prospect discovery, signed click redirect, 1-click unsubscribe, bandit & circuit breaker', async () => {
  const dir = tmpDir('saoe-test-');
  const stateFile = path.join(dir, 'saoe-state.json');
  const suppressionFile = path.join(dir, 'saoe-suppression.json');
  const leadsFile = path.join(dir, 'leads.jsonl');
  fs.writeFileSync(leadsFile, JSON.stringify({
    email: 'cto@buildfast.io',
    company: 'BuildFast',
    domain: 'buildfast.io',
    vertical: 'saas',
    source: 'site_form',
  }) + '\n');

  const saoe = require('../backend/modules/surgical-audit-outreach');

  // 1. Live DNS check with mocked TXT records
  const dnsCheck = await saoe.checkDeliverabilityDns({
    force: true,
    domain: 'zeusai.pro',
    resolveTxt: async (name) => {
      if (name === 'send.zeusai.pro') return [['v=spf1 include:_spf.forge.rmta.net ~all']];
      if (name === 'resend._domainkey.zeusai.pro') return [['p=MIGfMA0GCSqGSIb3DQEBAQUAA4GNADCBiQKBgQCxupWV']];
      if (name === '_dmarc.zeusai.pro') return [['v=DMARC1; p=none;']];
      return [];
    },
  });
  assert.equal(dnsCheck.allVerified, true);
  assert.equal(dnsCheck.spf.ok, true);
  assert.equal(dnsCheck.dkim.ok, true);
  assert.equal(dnsCheck.dmarc.ok, true);

  // 2. Tick discovers AIWI defect prospects + sends opt-in inbound lead email with RFC 8058 headers
  const sent = [];
  const fakeAiwi = {
    getLeaderboard: () => ({
      entries: [
        { host: 'slowshop.io', status: 'scanned', score: 42, hasLlmsTxt: false, aiBotsBlocked: ['GPTBot'], hasJsonLd: false, category: 'commerce' },
        { host: 'perfectsite.io', status: 'scanned', score: 96, hasLlmsTxt: true, aiBotsBlocked: [], hasJsonLd: true, category: 'ai' },
      ],
    }),
  };
  const fakeMailer = {
    isConfigured: () => true,
    sendRaw: async (m) => {
      sent.push(m);
      return { ok: true, provider: 'resend', messageId: 're_msg_1' };
    },
  };

  const tickRes = await saoe.tick({
    dryRun: false,
    stateFile,
    suppressionFile,
    leadsFile,
    aiwi: fakeAiwi,
    mailer: fakeMailer,
    random: () => 0.5,
    resolveTxt: async (n) => (n.includes('send.') ? [['v=spf1 ~all']] : (n.includes('domainkey') ? [['p=ABCDEFGHIJKLMNOPQRSTUVWXYZ1234']] : [['v=DMARC1; p=none;']])),
  });
  assert.equal(tickRes.ok, true);
  assert.equal(tickRes.queuedProspects, 2); // buildfast.io (opt-in) + slowshop.io (defect)
  assert.equal(tickRes.dispatchedCount, 1); // ONLY opt-in buildfast.io sent (Resend AUP safe!)
  assert.equal(sent[0].to, 'cto@buildfast.io');
  assert.ok(sent[0].headers['List-Unsubscribe']);
  assert.equal(sent[0].headers['List-Unsubscribe-Post'], 'List-Unsubscribe=One-Click');

  // 3. Signed click redirect verification & tracking
  const tok = saoe.signClickToken({ host: 'buildfast.io', variant: 'B', target: 'cert' });
  const clk = saoe.recordSignedClick(tok, { stateFile });
  assert.equal(clk.ok, true);
  assert.ok(clk.destination.includes('/cert/buildfast.io'));
  assert.equal(saoe.recordSignedClick('tampered.token', { stateFile }).ok, false);

  // 4. 1-click unsubscribe + suppression
  const unsubTok = saoe.computeUnsubToken('cto@buildfast.io');
  assert.equal(saoe.handleUnsubscribe('cto@buildfast.io', 'bad_token', { stateFile, suppressionFile }).ok, false);
  const unsubOk = saoe.handleUnsubscribe('cto@buildfast.io', unsubTok, { stateFile, suppressionFile });
  assert.equal(unsubOk.ok, true);
  assert.equal(saoe.isSuppressed('cto@buildfast.io', 'buildfast.io', { suppressionFile }), true);

  // 5. Resend webhook bounce/complaint circuit breaker
  saoe.handleResendWebhook({ type: 'email.opened', data: { email_id: 're_msg_1', to: ['cto@buildfast.io'] } }, { stateFile, suppressionFile });
  saoe.handleResendWebhook({ type: 'email.bounced', data: { email_id: 're_msg_1', to: ['bad@bounced.io'] } }, { stateFile, suppressionFile });
  assert.equal(saoe.isSuppressed('bad@bounced.io', 'bounced.io', { suppressionFile }), true);
  const status = saoe.getStatus({ stateFile });
  assert.equal(status.totals.opened, 1);
  assert.equal(status.totals.bounced, 1);
  assert.equal(status.totals.clicked, 1);
});

// ── Step 6: Autonomous 5-KPI Command Ledger + Weekly Owner Digest ────────────
test('Step 6: KPIOS bot filtering, 5-KPI rollup, week-over-week delta & deduplicated weekly digest', async () => {
  const dir = tmpDir('kpi-test-');
  const kpiFile = path.join(dir, 'daily-kpi.json');
  const digestFile = path.join(dir, 'digest-state.json');
  const kpiOs = require('../backend/modules/autonomous-kpi-os');
  kpiOs._resetCacheForTests();

  // Monday 10:00 UTC
  const mondayMs = Date.UTC(2026, 11, 14, 10, 0, 0);
  const chromeUa = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36';
  const botUa = 'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)';

  assert.equal(kpiOs.isLikelyBot(botUa), true);
  assert.equal(kpiOs.isLikelyBot(chromeUa), false);

  // Record 2 visits from same human IP (counts as 1 unique human), 1 bot visit, 1 audit, 1 lead, 1 checkout, 1 paid order
  kpiOs.recordVisit({ ip: '1.2.3.4', ua: chromeUa, path: '/', utmSource: 'producthunt', nowMs: mondayMs }, { kpiFile });
  kpiOs.recordVisit({ ip: '1.2.3.4', ua: chromeUa, path: '/cert/openai.com', nowMs: mondayMs }, { kpiFile });
  kpiOs.recordVisit({ ip: '9.9.9.9', ua: botUa, path: '/', nowMs: mondayMs }, { kpiFile });
  kpiOs.recordLead({ ua: chromeUa, source: 'opt_in_audit_report', email: 'buyer@company.com', nowMs: mondayMs }, { kpiFile });
  kpiOs.recordLead({ ua: chromeUa, source: 'smoke', email: 'fake@example.com', nowMs: mondayMs }, { kpiFile }); // ignored!
  kpiOs.recordCheckout({ ua: chromeUa, sku: 'unicorn:llms-express', rail: 'card', source: 'producthunt', nowMs: mondayMs }, { kpiFile });
  kpiOs.recordPaidOrder({ sku: 'unicorn:llms-express', rail: 'paddle', amountUsd: 9, source: 'producthunt', email: 'buyer@company.com', nowMs: mondayMs }, { kpiFile });

  const snap = kpiOs.getWeeklySnapshot({ nowMs: mondayMs, kpiFile });
  assert.equal(snap.ok, true);
  assert.equal(snap.last7d.kpis.humanUniqueVisitors, 1);
  assert.equal(snap.last7d.botRequestsFiltered, 1);
  assert.equal(snap.last7d.kpis.freeAuditsRun, 1);
  assert.equal(snap.last7d.kpis.leadsCaptured, 1);
  assert.equal(snap.last7d.kpis.checkoutOpens, 1);
  assert.equal(snap.last7d.kpis.paidOrders, 1);
  assert.equal(snap.last7d.kpis.settledRevenueUsd, 9);
  assert.equal(snap.last7d.topSources[0].name, 'producthunt');
  assert.equal(snap.last7d.topSkus[0].name, 'unicorn:llms-express');

  // Weekly executive digest sends ONCE per ISO week (deduplicated on second call)
  const sentEmails = [];
  const sentTg = [];
  const fakeMailer = {
    sendRaw: async (m) => { sentEmails.push(m); return { ok: true, provider: 'resend' }; },
  };
  const first = await kpiOs.maybeSendWeeklyDigest({
    nowMs: mondayMs,
    kpiFile,
    digestFile,
    to: 'owner@zeusai.pro',
    mailer: fakeMailer,
    telegramFn: async (txt) => { sentTg.push(txt); return { ok: true }; },
  });
  assert.equal(first.ok, true);
  assert.equal(sentEmails.length, 1);
  assert.equal(sentTg.length, 1);
  assert.ok(sentEmails[0].subject.includes('$9.00'));

  const second = await kpiOs.maybeSendWeeklyDigest({
    nowMs: mondayMs + 3600000,
    kpiFile,
    digestFile,
    to: 'owner@zeusai.pro',
    mailer: fakeMailer,
    telegramFn: async (txt) => { sentTg.push(txt); return { ok: true }; },
  });
  assert.equal(second.skipped, true);
  assert.equal(second.reason, 'already_sent_this_week');
  assert.equal(sentEmails.length, 1);
});
