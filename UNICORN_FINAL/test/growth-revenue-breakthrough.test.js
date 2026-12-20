'use strict';

process.env.NODE_ENV = 'test';
process.env.DISABLE_SELF_MUTATION = '1';
process.env.UNICORN_RUNTIME_PROFILE = 'stable';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'zeus-growth-rev-'));
process.env.ZEUS_STATE_DIR = TMP;
process.env.SNM_STATE_DIR = TMP;

const ROOT = path.join(__dirname, '..');
const pngRenderer = require('../src/site/og-png-renderer');
const llmsGen = require('../src/site/llms-txt-generator-page');
const usc = require('../backend/modules/unicorn-sovereign-catalog');
const seo = require('../src/seo/sitemap-helpers');
const shell = require('../src/site/v2/shell');
const sov = require('../src/site/sovereign-extensions');

test('Pure-Node dynamic 1200x630 PNG OG renderer emits valid PNG signatures for default, audit, and duel cards', () => {
  const PNG_SIG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const def = pngRenderer.renderDefaultOgPng();
  assert.ok(Buffer.isBuffer(def) && def.length > 2000);
  assert.ok(def.subarray(0, 8).equals(PNG_SIG));

  const aud = pngRenderer.renderAuditOgPng({ host: 'openai.com', score: 86, passedCount: 10, checksTotal: 12 });
  assert.ok(Buffer.isBuffer(aud) && aud.length > 2000);
  assert.ok(aud.subarray(0, 8).equals(PNG_SIG));

  const duel = pngRenderer.renderDuelOgPng({ hostA: 'openai.com', scoreA: 86, hostB: 'anthropic.com', scoreB: 92 });
  assert.ok(Buffer.isBuffer(duel) && duel.length > 2000);
  assert.ok(duel.subarray(0, 8).equals(PNG_SIG));
});

test('$19 unicorn:ai-fix-pack SKU registered, resolved with human title on /checkout, and fulfills 5 production files', async () => {
  const sku = usc.getById('unicorn:ai-fix-pack');
  assert.ok(sku);
  assert.equal(sku.priceUsd, 19);
  const coHtml = shell.getHtml('/checkout/', { plan: 'unicorn:ai-fix-pack' });
  assert.ok(coHtml.includes('Instant AI-Readiness Drop-In Fix Pack'));
  assert.ok(coHtml.includes('$19.00'));

  const fe = require('../src/site/v2/fulfillment-engine');
  const art = await fe.fulfillService({ id: 'test-fixpack-1', plan: 'unicorn:ai-fix-pack', meta: { url: 'https://example.com' }, amount: 19 }, 'unicorn:ai-fix-pack');
  const body = String((art && art.content) || '');
  assert.ok(body.includes('/llms.txt'));
  assert.ok(body.includes('OAI-SearchBot'));
  assert.ok(body.includes('Strict-Transport-Security'));
  assert.ok(body.includes('zeus-ai-readiness.yml'));
});

test('Card rail routes Visa/Mastercard buyers via PayPal Guest Billing when Stripe is unconfigured', async (t) => {
  const clientSrc = fs.readFileSync(path.join(ROOT, 'src/site/v2/client.js'), 'utf8');
  const sovCommSrc = fs.readFileSync(path.join(ROOT, 'src/site/sovereign-commerce.js'), 'utf8');
  assert.ok(clientSrc.includes("encodeURIComponent(order.orderId) + '/card/create'"));
  assert.ok(sovCommSrc.includes('alt.createSmartCardCheckoutForSovereign(order'));
  const config = {
    STRIPE_SECRET_KEY: '', PADDLE_API_KEY: '', LEMONSQUEEZY_API_KEY: '',
    PAYPAL_CLIENT_ID: 'fixture-id', PAYPAL_CLIENT_SECRET: 'fixture-secret',
  };
  for (const [key, value] of Object.entries(config)) {
    const previous = process.env[key];
    t.after(() => { if (previous == null) delete process.env[key]; else process.env[key] = previous; });
    process.env[key] = value;
  }
  let submitted;
  t.mock.method(globalThis, 'fetch', async (url, opts) => {
    if (url.endsWith('/v1/oauth2/token')) return Response.json({ access_token: 'fixture' });
    assert.ok(url.endsWith('/v2/checkout/orders'));
    submitted = JSON.parse(opts.body);
    return Response.json({ id: 'guest-example', links: [{ rel: 'approve', href: 'https://example.test/approve' }] });
  });
  const rails = require('../src/commerce/alt-rails-os');
  const checkout = await rails.createSmartCardCheckoutForSovereign({ orderId: 'test-guest', subtotal_fiat: 19 });
  assert.equal(checkout.provider, 'paypal');
  assert.equal(submitted.payment_source.paypal.experience_context.landing_page, 'GUEST_CHECKOUT');
  assert.equal(checkout.url, 'https://example.test/approve');
  assert.ok(!sovCommSrc.includes('Paying while logged into the ZeusAI merchant PayPal account is blocked'));
});

test('Homepage un-orphans all high-intent free tools & /flagship, fixes miswired CTAs, and keeps valid inline JS', () => {
  const html = shell.getHtml('/', { nonce: 'testnonce99' });
  assert.ok(html.includes('id="freeToolsHubHome"'));
  assert.ok(html.includes('href="/tools/llms-txt-generator"'));
  assert.ok(html.includes('href="/tools/ai-readiness-audit"'));
  assert.ok(html.includes('href="/tools/robots-txt-checker"'));
  assert.ok(html.includes('href="/tools/llm-cost-calculator"'));
  assert.ok(html.includes('href="/index/ai-readiness"'));
  assert.ok(html.includes('href="/flagship"'));
  assert.ok(html.includes('href="/install/mcp"'));
  assert.ok(html.includes('href="/install/github-action"'));
  assert.ok(!html.includes('$48,290+ capital retained across active corridors today'));
  assert.ok(html.includes('https://github.com/ruffy80/ZeusAI'));

  const scripts = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)];
  for (const [, attrs, body] of scripts) {
    if (/type="application\/ld\+json"/i.test(attrs) || !body.trim()) continue;
    assert.doesNotThrow(() => new Function(body));
  }
});

test('Free /llms.txt Generator HTML renders with CSP nonce, JSON-LD, PNG OG image, and valid JS', () => {
  const html = llmsGen.renderLlmsTxtGeneratorHtml('nonce123');
  assert.ok(html.includes('Free <code>/llms.txt</code>'));
  assert.ok(html.includes('nonce="nonce123"'));
  assert.ok(html.includes('/og/default.png'));
  assert.ok(html.includes('unicorn%3Aai-fix-pack'));
  const scripts = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)];
  for (const [, attrs, body] of scripts) {
    if (/type="application\/ld\+json"/i.test(attrs) || !body.trim()) continue;
    assert.doesNotThrow(() => new Function(body));
  }
});

test('SEO indexing fixes: robots.txt allows OG PNGs & MCP, doorway pages emit noindex, Search Console submits all sitemaps, chatbot filters dropship pet items', async () => {
  const robots = seo.robotsTxt('https://zeusai.pro');
  assert.ok(robots.includes('Allow: /og/'));
  assert.ok(robots.includes('Allow: /api/og/'));
  assert.ok(robots.includes('Allow: /api/mcp'));
  assert.ok(robots.includes('Disallow: /api/'));

  const doorway = shell.getHtml('/ai-readiness-score');
  assert.ok(doorway.includes('noindex, follow'));

  const bridgeSrc = fs.readFileSync(path.join(ROOT, 'backend/modules/search-console-bridge.js'), 'utf8');
  assert.ok(bridgeSrc.includes('submitAllSitemapsForSite'));
  assert.ok(bridgeSrc.includes('/sitemap-tools.xml'));
  assert.ok(bridgeSrc.includes('/seo/sitemap-services.xml'));

  // Sovereign-extensions serves /og/default.png and /cli
  let status = 0;
  let ctype = '';
  let body = null;
  const res = {
    writeHead: (c, h) => { status = c; ctype = h['Content-Type'] || ''; },
    end: (b) => { body = b; },
    setHeader: () => {},
  };
  assert.equal(await sov.handle({ url: '/og/default.png', method: 'GET', headers: {} }, res, {}), true);
  assert.equal(status, 200);
  assert.equal(ctype, 'image/png');
  assert.ok(Buffer.isBuffer(body) && body.length > 2000);

  assert.equal(await sov.handle({ url: '/cli', method: 'GET', headers: {} }, res, {}), true);
  assert.equal(status, 200);
  assert.ok(String(body).includes('zeusai-audit'));

  // POST /tools/llms-txt-generate & /api/tools/llms-txt-generate must dispatch cleanly via readBody()
  const { Readable } = require('node:stream');
  for (const route of ['/tools/llms-txt-generate', '/api/tools/llms-txt-generate']) {
    const req = Readable.from([Buffer.from(JSON.stringify({ url: 'http://127.0.0.1/private' }))]);
    req.url = route;
    req.method = 'POST';
    req.headers = { 'content-type': 'application/json' };
    let postStatus = 0;
    let postBody = '';
    const postRes = {
      writeHead: (c) => { postStatus = c; },
      end: (b) => { postBody = String(b || ''); },
      setHeader: () => {},
    };
    assert.equal(await sov.handle(req, postRes, {}), true);
    assert.equal(postStatus, 400);
    assert.ok(JSON.parse(postBody).ok === false);
  }

  // server.json MCP Registry description must stay <= 100 chars (registry schema hard cap)
  const serverJson = JSON.parse(fs.readFileSync(path.join(ROOT, '..', 'server.json'), 'utf8'));
  assert.ok(serverJson.description.length <= 100, `server.json description exceeds 100 chars (${serverJson.description.length})`);

  // Chatbot excludes pet water fountain dropship SKU on AI/LLM queries
  const bot = require('../backend/modules/omniscient-chatbot');
  const aiMatches = bot.searchServices('reduce LLM API costs with AI router and Bitcoin', 5);
  assert.ok(aiMatches.every((m) => !String(m.id).startsWith('zacc-curated')), 'Dropship pet/gadget SKUs must not hijack AI queries');
});

test('ARSP/1.0 Autonomous Research Syndicator renders press study, JSON API, and enforces unarmed/dryRun Dev.to guard', async () => {
  const arsp = require('../backend/modules/autonomous-research-syndicator');
  const study = arsp.buildLiveResearchStudy();
  assert.equal(study.ok, true);
  assert.equal(study.protocol, 'ARSP/1.0');
  assert.ok(study.canonicalUrl.endsWith('/press/ai-readiness-study'));
  assert.ok(study.coverImage.endsWith('/og/default.png'));
  assert.ok(study.markdown.includes('curl -sL'));
  assert.ok(study.markdown.includes('/tools/llms-txt-generator'));

  const prevKey = process.env.DEV_API_KEY;
  delete process.env.DEV_API_KEY;
  const unarmed = await arsp.syndicateToDevto({});
  assert.equal(unarmed.ok, false);
  assert.equal(unarmed.reason, 'missing_dev_api_key');

  process.env.DEV_API_KEY = 'dev_test_token_12345678';
  const dry = await arsp.syndicateToDevto({ force: true, dryRun: true });
  assert.equal(dry.ok, true);
  assert.equal(dry.dryRun, true);
  if (prevKey !== undefined) process.env.DEV_API_KEY = prevKey;
  else delete process.env.DEV_API_KEY;

  const prevBh = process.env.BLUESKY_HANDLE;
  const prevBp = process.env.BLUESKY_APP_PASSWORD;
  delete process.env.BLUESKY_HANDLE;
  delete process.env.BLUESKY_APP_PASSWORD;
  const bskyUnarmed = await arsp.syndicateToBluesky({});
  assert.equal(bskyUnarmed.ok, false);
  assert.equal(bskyUnarmed.reason, 'missing_bluesky_credentials');
  process.env.BLUESKY_HANDLE = 'zeusai80.bsky.social';
  process.env.BLUESKY_APP_PASSWORD = 'xxxx-xxxx-xxxx-xxxx';
  const bskyDry = await arsp.syndicateToBluesky({ force: true, dryRun: true });
  assert.equal(bskyDry.ok, true);
  assert.equal(bskyDry.dryRun, true);
  assert.equal(bskyDry.platform, 'bluesky');
  if (prevBh !== undefined) process.env.BLUESKY_HANDLE = prevBh;
  else delete process.env.BLUESKY_HANDLE;
  if (prevBp !== undefined) process.env.BLUESKY_APP_PASSWORD = prevBp;
  else delete process.env.BLUESKY_APP_PASSWORD;

  const prevMt = process.env.MASTODON_TOKEN;
  const prevMi = process.env.MASTODON_INSTANCE;
  delete process.env.MASTODON_TOKEN;
  const mastoUnarmed = await arsp.syndicateToMastodon({});
  assert.equal(mastoUnarmed.ok, false);
  assert.equal(mastoUnarmed.reason, 'missing_mastodon_token');
  assert.equal(arsp.getStatus().mastodonArmed, false);
  process.env.MASTODON_TOKEN = 'masto_test_token_12345';
  process.env.MASTODON_INSTANCE = 'https://mastodon.social';
  assert.equal(arsp.getStatus().mastodonArmed, true);
  const mastoDry = await arsp.syndicateToMastodon({ force: true, dryRun: true });
  assert.equal(mastoDry.ok, true);
  assert.equal(mastoDry.dryRun, true);
  assert.equal(mastoDry.platform, 'mastodon');
  assert.equal(mastoDry.instance, 'https://mastodon.social');
  if (prevMt !== undefined) process.env.MASTODON_TOKEN = prevMt;
  else delete process.env.MASTODON_TOKEN;
  if (prevMi !== undefined) process.env.MASTODON_INSTANCE = prevMi;
  else delete process.env.MASTODON_INSTANCE;

  const html = arsp.renderPressStudyHtml('n42');
  assert.ok(html.includes('TechArticle'));
  assert.ok(html.includes('nonce="n42"'));
  assert.ok(html.includes('/og/default.png'));

  let st = 0;
  let outBody = '';
  const res = {
    writeHead: (c) => { st = c; },
    end: (b) => { outBody = String(b || ''); },
    setHeader: () => {},
  };
  assert.equal(await sov.handle({ url: '/press/ai-readiness-study', method: 'GET', headers: {} }, res, {}), true);
  assert.equal(st, 200);
  assert.ok(outBody.includes('ARSP/1.0'));

  // Viral dynamic GitHub README SVG score badge (/badge/:host.svg)
  const badge = require('../src/site/badge-svg-renderer');
  const svg95 = badge.renderScoreBadgeSvg('zeusai.pro', { scanned: true, score: 100, hasLlmsTxt: true });
  assert.ok(svg95.startsWith('<svg '));
  assert.ok(svg95.includes('100/100'));
  assert.ok(svg95.includes('/llms.txt'));
  let bSt = 0;
  let bType = '';
  let bOut = '';
  const bRes = {
    writeHead: (c, h) => { bSt = c; bType = h['Content-Type'] || ''; },
    end: (b) => { bOut = String(b || ''); },
    setHeader: () => {},
  };
  assert.equal(await sov.handle({ url: '/badge/zeusai.pro.svg', method: 'GET', headers: {} }, bRes, {}), true);
  assert.equal(bSt, 200);
  assert.ok(bType.includes('image/svg+xml'));
  assert.ok(bOut.includes('ZeusAI AI-Readiness'));

  // Consent-first personalized audit-to-email delivery engine
  const auditEmail = require('../src/site/audit-email-delivery');
  const badEmail = await auditEmail.sendOptInAuditReport({ email: 'not-an-email', host: 'openai.com', consent: true });
  assert.equal(badEmail.ok, false);
  const noConsent = await auditEmail.sendOptInAuditReport({ email: 'founder@example.com', host: 'openai.com', consent: false });
  assert.equal(noConsent.ok, false);
  assert.equal(noConsent.error, 'consent_required');
  const dryMail = await auditEmail.sendOptInAuditReport({ email: 'founder@example.com', host: 'openai.com', consent: true, dryRun: true });
  assert.equal(dryMail.ok, true);
  assert.equal(dryMail.dryRun, true);
  assert.ok(dryMail.subject.includes('openai.com'));
});
