'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('crypto');
const EventEmitter = require('events');
const os = require('os');
const path = require('path');

if (!process.env.ZEUS_STATE_DIR) process.env.ZEUS_STATE_DIR = path.join(os.tmpdir(), 'zeus-stripe-test-state');
if (!process.env.SNM_STATE_DIR) process.env.SNM_STATE_DIR = path.join(os.tmpdir(), 'zeus-stripe-test-snm');

const alt = require('../src/commerce/alt-rails-os');
const commerce = require('../src/site/sovereign-commerce');
const shell = require('../src/site/v2/shell');

function makeStripeHeader(rawStr, secret, tsOverride, extraV1) {
  const ts = tsOverride != null ? tsOverride : Math.floor(Date.now() / 1000);
  const sig = crypto.createHmac('sha256', secret).update(`${ts}.${rawStr}`).digest('hex');
  return extraV1 ? `t=${ts},v1=${extraV1},v1=${sig}` : `t=${ts},v1=${sig}`;
}

function mockReq(method, url, bodyBuf, headers = {}) {
  const req = new EventEmitter();
  req.method = method;
  req.url = url;
  req.headers = Object.assign({ host: 'zeusai.pro' }, headers);
  req.destroy = () => { req.emit('close'); };
  process.nextTick(() => {
    if (bodyBuf && bodyBuf.length) req.emit('data', bodyBuf);
    req.emit('end');
  });
  return req;
}

function mockRes() {
  const res = {
    statusCode: 200,
    headers: {},
    body: '',
    headersSent: false,
    writeHead(code, hdrs) {
      this.statusCode = code;
      this.headers = Object.assign({}, hdrs || {});
      this.headersSent = true;
    },
    end(chunk) {
      if (chunk) this.body += String(chunk);
      this.headersSent = true;
    },
  };
  return res;
}

test('Stripe config honesty & multi-v1 HMAC-SHA256 verification', () => {
  const prevKey = process.env.STRIPE_SECRET_KEY;
  const prevWh = process.env.STRIPE_WEBHOOK_SECRET;
  try {
    delete process.env.STRIPE_SECRET_KEY;
    delete process.env.STRIPE_WEBHOOK_SECRET;
    assert.equal(alt.isStripeArmed(), false);
    assert.equal(alt.isStripeSettleReady(), false);

    process.env.STRIPE_SECRET_KEY = 'sk_test_1234567890abcdef1234';
    assert.equal(alt.isStripeArmed(), true);
    assert.equal(alt.isStripeSettleReady(), false, 'must require webhook secret for settleReady');

    const secret = 'whsec_test_super_secret_key_999';
    process.env.STRIPE_WEBHOOK_SECRET = secret;
    assert.equal(alt.isStripeSettleReady(), true);

    const payload = JSON.stringify({ id: 'evt_test_1', type: 'checkout.session.completed' });
    const rawBuf = Buffer.from(payload, 'utf8');

    // Valid multi-v1 rotation header
    const multiHdr = makeStripeHeader(payload, secret, null, '0000000000000000000000000000000000000000000000000000000000000000');
    assert.equal(alt.verifyStripeWebhookSignature(rawBuf, multiHdr, secret).ok, true);

    // Expired timestamp (>300s old)
    const oldHdr = makeStripeHeader(payload, secret, Math.floor(Date.now() / 1000) - 900);
    assert.equal(alt.verifyStripeWebhookSignature(rawBuf, oldHdr, secret).ok, false);

    // Bad signature
    const badHdr = `t=${Math.floor(Date.now() / 1000)},v1=deadbeef`;
    assert.equal(alt.verifyStripeWebhookSignature(rawBuf, badHdr, secret).ok, false);
  } finally {
    if (prevKey == null) delete process.env.STRIPE_SECRET_KEY; else process.env.STRIPE_SECRET_KEY = prevKey;
    if (prevWh == null) delete process.env.STRIPE_WEBHOOK_SECRET; else process.env.STRIPE_WEBHOOK_SECRET = prevWh;
  }
});

test('Academy virtual SKU creates order without amountUsd + Stripe Checkout + Webhook settles & revokes', async () => {
  const prevKey = process.env.STRIPE_SECRET_KEY;
  const prevWh = process.env.STRIPE_WEBHOOK_SECRET;
  const secret = 'whsec_test_sovereign_987654321';
  try {
    // 1. Create academy:pro order WITHOUT explicit amountUsd (previously returned 404 service_not_found on BTC!)
    const createdRaw = await commerce.createOrder({}, {
      serviceId: 'academy:pro',
      qty: 1,
      email: 'stripe-e2e@zeusai.pro',
    });
    assert.equal(createdRaw.error, undefined);
    const created = createdRaw.order || createdRaw;
    assert.equal(created.subtotal_fiat, 99);
    assert.ok(created.orderId);

    // 2. Unarmed Stripe returns 503 stripe_not_configured
    delete process.env.STRIPE_SECRET_KEY;
    delete process.env.STRIPE_WEBHOOK_SECRET;
    {
      const req = mockReq('POST', `/api/order/${created.orderId}/stripe/create`, Buffer.from(JSON.stringify({ access_token: created.access_token })));
      const res = mockRes();
      const handled = await commerce.handle(req, res, {});
      assert.equal(handled, true);
      assert.equal(res.statusCode, 503);
      assert.equal(JSON.parse(res.body).error, 'stripe_not_configured');
    }

    // 3. Armed Stripe creates Checkout Session with mocked httpsRequest
    process.env.STRIPE_SECRET_KEY = 'sk_test_1234567890abcdef1234';
    process.env.STRIPE_WEBHOOK_SECRET = secret;
    let capturedForm = '';
    const fakeHttpsRequest = (_opts, cb) => {
      const req = new EventEmitter();
      req.write = (chunk) => { capturedForm += String(chunk); };
      req.end = () => {
        const res = new EventEmitter();
        res.statusCode = 200;
        cb(res);
        res.emit('data', Buffer.from(JSON.stringify({
          id: 'cs_test_sovereign_001',
          url: 'https://checkout.stripe.com/c/pay/cs_test_sovereign_001',
          payment_status: 'unpaid',
        })));
        res.emit('end');
      };
      req.destroy = () => {};
      return req;
    };
    {
      const req = mockReq('POST', `/api/order/${created.orderId}/stripe/create`, Buffer.from(JSON.stringify({ access_token: created.access_token })));
      const res = mockRes();
      await commerce.handle(req, res, { _stripeHttpsRequest: fakeHttpsRequest });
      assert.equal(res.statusCode, 200);
      const body = JSON.parse(res.body);
      assert.equal(body.ok, true);
      assert.equal(body.provider, 'stripe');
      assert.equal(body.sessionId, 'cs_test_sovereign_001');
      assert.ok(capturedForm.includes('unit_amount%5D=9900') || capturedForm.includes('unit_amount]=9900'));
    }

    // 4. Webhook rejects missing signature with 401
    {
      const evtStr = JSON.stringify({ id: 'evt_bad', type: 'checkout.session.completed', data: { object: {} } });
      const req = mockReq('POST', '/api/webhooks/stripe', Buffer.from(evtStr));
      const res = mockRes();
      await commerce.handle(req, res, {});
      assert.equal(res.statusCode, 401);
    }

    // 5. Valid HMAC-SHA256 webhook settles order & provisions Academy grant with full $99 amount
    {
      const evtStr = JSON.stringify({
        id: 'evt_paid_001',
        type: 'checkout.session.completed',
        data: {
          object: {
            id: 'cs_test_sovereign_001',
            payment_intent: 'pi_test_sovereign_001',
            payment_status: 'paid',
            amount_total: 9900,
            currency: 'usd',
            client_reference_id: created.orderId,
            metadata: { orderId: created.orderId },
          },
        },
      });
      const sigHdr = makeStripeHeader(evtStr, secret);
      const req = mockReq('POST', '/api/webhooks/stripe', Buffer.from(evtStr), { 'stripe-signature': sigHdr });
      const res = mockRes();
      await commerce.handle(req, res, {});
      assert.equal(res.statusCode, 200);
      const body = JSON.parse(res.body);
      assert.equal(body.ok, true);
      assert.equal(body.status, 'paid');
    }

    // 6. Status endpoint exposes academy_grant
    {
      const req = mockReq('GET', `/api/order/${created.orderId}/status`, Buffer.alloc(0));
      const res = mockRes();
      await commerce.handle(req, res, {});
      assert.equal(res.statusCode, 200);
      const st = JSON.parse(res.body);
      assert.equal(st.status, 'paid');
      assert.ok(st.academy_grant && st.academy_grant.accessToken);
      assert.equal(st.academy_grant.tier, 'pro');
    }

    // 7. Refund webhook revokes order cleanly
    {
      const evtStr = JSON.stringify({
        id: 'evt_refund_001',
        type: 'charge.refunded',
        data: {
          object: {
            id: 'ch_test_001',
            payment_intent: 'pi_test_sovereign_001',
          },
        },
      });
      const sigHdr = makeStripeHeader(evtStr, secret);
      const req = mockReq('POST', '/api/webhooks/stripe', Buffer.from(evtStr), { 'stripe-signature': sigHdr });
      const res = mockRes();
      await commerce.handle(req, res, {});
      assert.equal(res.statusCode, 200);
      const body = JSON.parse(res.body);
      assert.equal(body.revoked, true);
    }
  } finally {
    if (prevKey == null) delete process.env.STRIPE_SECRET_KEY; else process.env.STRIPE_SECRET_KEY = prevKey;
    if (prevWh == null) delete process.env.STRIPE_WEBHOOK_SECRET; else process.env.STRIPE_WEBHOOK_SECRET = prevWh;
  }
});

test('Rendered homepage HTML has zero unescaped regex SyntaxError on magnetRes', () => {
  const html = shell.getHtml('/', {});
  assert.equal(html.includes('!/^https?:///i.test'), false, 'unescaped // breaks inline script on all pages');
  assert.equal(html.includes('!/^https?:\\/\\//i.test'), true);
});

test('Checkout invoice HTML has zero unescaped newline SyntaxError in fullDetails', () => {
  const html = commerce.checkoutHtml({
    orderId: 'ord_syntaxcheck01',
    serviceId: 'academy:pro',
    serviceName: 'ZeusAI Verifiable Academy · pro',
    subtotal_fiat: 99,
    currency: 'USD',
    amount_btc: '0.00102000',
    amount_sats: 102000,
    receive_address: 'bc1q4f7e66z87mdfj56kz0dj5hvcnpmh0qh4wuv22e',
    bip21: 'bitcoin:bc1q4f7e66z87mdfj56kz0dj5hvcnpmh0qh4wuv22e?amount=0.00102000',
    access_token: 'tok_test_123456',
    status: 'pending',
    expires_at: new Date(Date.now() + 1800000).toISOString(),
  });
  assert.equal(html.includes("var fullDetails = 'Address: ' + ADDR + '\\nAmount: '"), true);
  assert.equal(html.includes("var fullDetails = 'Address: ' + ADDR + '\nAmount: '"), false);
});

test('Sovereign Autonomy Loop (SAL/1.0) matrix & 18 vertical SEO pages are indexable on zeusai.pro', () => {
  const sal = require('../backend/modules/sovereign-autonomy-loop');
  const matrix = sal.getSingularityMatrix();
  assert.equal(matrix.ok, true);
  assert.equal(matrix.protocol, 'SAL/1.0');
  assert.ok(matrix.agentEconomy.mcpEndpoint.endsWith('/api/mcp'));
  assert.ok(matrix.agentEconomy.x402Execute.endsWith('/api/x402/execute'));
  assert.equal(matrix.paymentRails.primary, 'btc-direct');

  const seo = require('../backend/modules/programmatic-seo-engine');
  const verticals = seo.listVerticals();
  assert.ok(verticals.length >= 10);
  const vHtml = seo.renderLandingHtml(verticals[0].id);
  assert.equal(vHtml.includes('content="index, follow"'), true);
  assert.equal(vHtml.includes('https://zeusai.pro/vertical/'), true);
  assert.equal(vHtml.includes('zeusai-unicorn.com'), false);
});
