'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

function tmpDir(prefix) {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

test('ASME/2.0 Outbox Guard: replayOutbox caps attempts, deduplicates, expires stale rows & halts immediately on 429', async () => {
  const dir = tmpDir('outbox-guard-');
  const outboxFile = path.join(dir, 'email.jsonl');
  const emailMod = require('../backend/email');
  const nowMs = Date.now();
  const staleIso = new Date(nowMs - 48 * 3600 * 1000).toISOString();
  const freshIso = new Date(nowMs - 60 * 1000).toISOString();

  const rows = [
    { at: staleIso, to: 'owner@example.com', subject: 'Old Stale Notice', text: 'old', retries: 0 },
    { at: freshIso, to: 'a@acme.io', subject: 'Dup Notice', text: '1', retries: 0 },
    { at: freshIso, to: 'a@acme.io', subject: 'Dup Notice', text: '2', retries: 0 },
    { at: freshIso, to: 'b@acme.io', subject: 'Trigger 429', text: '3', retries: 0 },
    { at: freshIso, to: 'c@acme.io', subject: 'Should Not Run After 429', text: '4', retries: 0 },
  ];
  fs.writeFileSync(outboxFile, rows.map((r) => JSON.stringify(r)).join('\n') + '\n', 'utf8');

  const attempted = [];
  const res = await emailMod.replayOutbox({
    limit: 10,
    outboxFile,
    nowMs,
    sendFn: async (msg) => {
      attempted.push(msg.to);
      assert.equal(msg.skipOutboxOnFail, true, 'replayOutbox must pass skipOutboxOnFail=true to prevent snowball');
      if (msg.to === 'a@acme.io') return { ok: true, messageId: 'ok_1' };
      return { ok: false, rateLimited: true, error: 'http 429 Too many requests' };
    },
  });

  assert.equal(res.ok, true);
  assert.equal(res.replayed, 1);
  assert.equal(res.attempts, 2, 'Must stop immediately on 429 without firing c@acme.io');
  assert.equal(res.expired, 1);
  assert.equal(res.deduped, 1);
  assert.equal(res.abortedOnRateLimit, true);
  assert.deepEqual(attempted, ['a@acme.io', 'b@acme.io']);
  assert.equal(res.remaining, 2);
});

test('ASME/2.0 SAOE Need-to-Service Matcher, 3-Stage Opt-In Lifecycle & Public Corporate Contact Filter', async () => {
  const saoe = require('../backend/modules/surgical-audit-outreach');

  // 1. Precision service matching across verticals & scores
  const mAiGap = saoe.matchServiceOffer({ host: 'acme.io', category: 'saas', score: 35, defects: ['missing /llms.txt', 'blocking gptbot'] });
  assert.equal(mAiGap.sku, 'unicorn:ai-fix-pack');

  const mSec = saoe.matchServiceOffer({ host: 'vaultx.io', category: 'crypto', score: 65, defects: ['missing HSTS'] });
  assert.equal(mSec.sku, 'unicorn:security-hardening');

  const mDev = saoe.matchServiceOffer({ host: 'devcloud.dev', category: 'devtools', score: 78, defects: ['needs optimization'] });
  assert.equal(mDev.sku, 'instant-hosted-agent-starter');

  const mPlat = saoe.matchServiceOffer({ host: 'mintlify.com', category: 'devtools', score: 100, defects: [] });
  assert.equal(mPlat.sku, 'obme:platinum-trust-seal');
  assert.equal(mPlat.isPlatinum, true);

  // 2. Platinum Variant D + Stage 2 Rival Duel + Stage 3 Multi-Rail Offer
  const platMail = saoe.buildSurgicalEmail({
    prospect: { host: 'mintlify.com', category: 'devtools', score: 100, defects: [] },
    email: 'hello@mintlify.com',
    variant: 'A',
    stage: 1,
  });
  assert.equal(platMail.variant, 'D');
  assert.ok(platMail.subject.includes('Verified Platinum'));

  const stage2Mail = saoe.buildSurgicalEmail({
    prospect: { host: 'acme.io', category: 'saas', score: 42, defects: ['missing /llms.txt'] },
    email: 'founder@acme.io',
    variant: 'A',
    stage: 2,
  });
  assert.ok(stage2Mail.subject.includes('vs semrush.com'));
  assert.ok(stage2Mail.text.includes('/vs/acme.io-vs-semrush.com'));

  const stage3Mail = saoe.buildSurgicalEmail({
    prospect: { host: 'acme.io', category: 'saas', score: 42, defects: ['missing /llms.txt'] },
    email: 'founder@acme.io',
    variant: 'A',
    stage: 3,
  });
  assert.ok(stage3Mail.text.includes('Bitcoin (-10%'));

  // 3. Public corporate contact discovery ignores personal emails & extracts role mail from security.txt
  const found = await saoe.discoverPublicBusinessContact('acmecorp.example', {
    force: true,
    fetchFn: async (url) => {
      if (url.includes('/.well-known/security.txt')) {
        return { ok: true, text: async () => 'Contact: mailto:john.doe@acmecorp.example\nContact: mailto:security@acmecorp.example\n' };
      }
      return { ok: false, text: async () => '' };
    },
  });
  assert.equal(found.ok, true);
  assert.equal(found.email, 'security@acmecorp.example');
  assert.equal(found.source, 'security_txt');

  // 4. 3-Stage Opt-In Lifecycle progression over Day 0 -> Day 3 -> Day 7
  const dir = tmpDir('saoe-lc-');
  const stateFile = path.join(dir, 'saoe-state.json');
  const suppFile = path.join(dir, 'saoe-supp.json');
  const leadsFile = path.join(dir, 'inbound.jsonl');
  fs.writeFileSync(leadsFile, JSON.stringify({ email: 'cto@betaapp.io', domain: 'betaapp.io', vertical: 'ai', score: 50 }) + '\n');

  const sent = [];
  const fakeMailer = {
    isConfigured: () => true,
    sendRaw: async (p) => { sent.push(p); return { ok: true, provider: 'resend', messageId: 're_' + sent.length }; },
  };
  const fakeDns = async (n) => (n.startsWith('_dmarc') ? [['v=DMARC1; p=none;']] : (n.includes('domainkey') ? [['p=MIGfMA0GCSqGSIb3DQEBAQUAA4GNADCBiQ']] : [['v=spf1 include:_spf.resend.com ~all']]));
  const fakeAiwi = { getLeaderboard: () => ({ entries: [] }) };
  const t0 = Date.UTC(2026, 11, 16, 10, 0, 0);

  const r1 = await saoe.tick({ nowMs: t0, stateFile, suppressionFile: suppFile, leadsFile, mailer: fakeMailer, resolveTxt: fakeDns, aiwi: fakeAiwi, dryRun: false });
  assert.equal(r1.dispatchedCount, 1);
  assert.equal(r1.dispatched[0].stage, 1);

  // Day 1 -> wait
  const rWait = await saoe.tick({ nowMs: t0 + 24 * 3600 * 1000, stateFile, suppressionFile: suppFile, leadsFile, mailer: fakeMailer, resolveTxt: fakeDns, aiwi: fakeAiwi, dryRun: false });
  assert.equal(rWait.dispatchedCount, 0);

  // Day 4 -> Stage 2 Rival Duel
  const r2 = await saoe.tick({ nowMs: t0 + 4 * 24 * 3600 * 1000, stateFile, suppressionFile: suppFile, leadsFile, mailer: fakeMailer, resolveTxt: fakeDns, aiwi: fakeAiwi, dryRun: false });
  assert.equal(r2.dispatchedCount, 1);
  assert.equal(r2.dispatched[0].stage, 2);

  // Day 12 -> Stage 3 Final Offer
  const r3 = await saoe.tick({ nowMs: t0 + 12 * 24 * 3600 * 1000, stateFile, suppressionFile: suppFile, leadsFile, mailer: fakeMailer, resolveTxt: fakeDns, aiwi: fakeAiwi, dryRun: false });
  assert.equal(r3.dispatchedCount, 1);
  assert.equal(r3.dispatched[0].stage, 3);

  // Day 25 -> Lifecycle complete (no spam!)
  const r4 = await saoe.tick({ nowMs: t0 + 25 * 24 * 3600 * 1000, stateFile, suppressionFile: suppFile, leadsFile, mailer: fakeMailer, resolveTxt: fakeDns, aiwi: fakeAiwi, dryRun: false });
  assert.equal(r4.dispatchedCount, 0);
});

test('ASME/2.0 Social RSS/JSON Syndication Feed (/social/autoviral-feed.{xml,json}), /api/asme/status & /research opt-in form', async () => {
  const sov = require('../src/site/sovereign-extensions');
  const call = async (url, headers = {}) => {
    let status = 0;
    const outHeaders = {};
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

  // Rotating 6h RSS 2.0 Social Syndication Feed with ETag/304
  const rss1 = await call('/social/autoviral-feed.xml');
  assert.equal(rss1.handled, true);
  assert.equal(rss1.status, 200);
  assert.ok(rss1.body.includes('<rss version="2.0"'));
  assert.ok(rss1.body.includes('autoviral-feed.xml'));
  assert.ok(rss1.body.includes('<enclosure '));
  const rss2 = await call('/social/autoviral-feed.xml', { 'if-none-match': rss1.headers.etag });
  assert.equal(rss2.status, 304);

  // Rotating JSON Feed 1.1
  const jf1 = await call('/social/autoviral-feed.json');
  assert.equal(jf1.handled, true);
  assert.equal(jf1.status, 200);
  const parsed = JSON.parse(jf1.body);
  assert.equal(parsed.version, 'https://jsonfeed.org/version/1.1');
  assert.ok(Array.isArray(parsed.items) && parsed.items.length >= 6);
  assert.ok(parsed.items[0]._social && parsed.items[0]._social.x_caption);

  // Unified ASME/2.0 status endpoint
  const st = await call('/social/status.json');
  assert.equal(st.handled, true);
  assert.equal(st.status, 200);
  const stJson = JSON.parse(st.body);
  assert.equal(stJson.ok, true);
  assert.equal(stJson.protocol, 'ASME/2.0');
  assert.ok(stJson.social.rotatingRssUrl.includes('/social/autoviral-feed.xml'));
  assert.ok(stJson.outreach.webhookEndpoint.includes('/api/webhooks/resend'));

  // Research page contains the opt-in lead capture form feeding SAOE/2.0
  const study = await call('/research/state-of-ai-search', { 'x-csp-nonce': 'nAsme1' });
  assert.equal(study.status, 200);
  assert.ok(study.body.includes('id="obmeLeadForm"'));
  assert.ok(study.body.includes('/api/lead'));
});

test('SAOE/2.1: tick() enriches public corporate contacts, discovers Platinum brands (Variant D) & picks up audit-watchlist opt-ins', async () => {
  const saoe = require('../backend/modules/surgical-audit-outreach');
  const dir = tmpDir('saoe-enrich-');
  const stateFile = path.join(dir, 'saoe-state.json');
  const suppFile = path.join(dir, 'saoe-supp.json');
  const watchlistFile = path.join(dir, 'audit-watchlist.json');
  fs.writeFileSync(watchlistFile, JSON.stringify({
    subscriptions: [{ email: 'ops@watchedsite.io', host: 'watchedsite.io', lastScore: 44 }],
  }));

  const fakeAiwi = {
    getLeaderboard: () => ({
      entries: [
        { host: 'gapcorp.io', status: 'scanned', category: 'saas', score: 35, hasLlmsTxt: false, aiBotsBlocked: ['gptbot'], hasJsonLd: false },
        { host: 'platinumhq.dev', status: 'scanned', category: 'devtools', score: 100, hasLlmsTxt: true, aiBotsBlocked: [], hasJsonLd: true },
      ],
    }),
  };
  const fakeFetch = async (url) => {
    if (url.includes('gapcorp.io/.well-known/security.txt')) {
      return { ok: true, text: async () => 'Contact: mailto:security@gapcorp.io\n' };
    }
    if (url.includes('platinumhq.dev/humans.txt')) {
      return { ok: true, text: async () => 'Team: hello@platinumhq.dev\n' };
    }
    return { ok: false, text: async () => '' };
  };
  const fakeDns = async (n) => (n.startsWith('_dmarc') ? [['v=DMARC1; p=none;']] : (n.includes('domainkey') ? [['p=MIGfMA0GCSqGSIb3DQEBAQUAA4GNADCBiQ']] : [['v=spf1 include:_spf.resend.com ~all']]));
  const sent = [];
  const fakeMailer = {
    isConfigured: () => true,
    sendRaw: async (p) => { sent.push(p); return { ok: true, provider: 'resend', messageId: 're_wl_1' }; },
  };

  const res = await saoe.tick({
    stateFile,
    suppressionFile: suppFile,
    watchlistFile,
    aiwi: fakeAiwi,
    fetchFn: fakeFetch,
    resolveTxt: fakeDns,
    mailer: fakeMailer,
    dryRun: false,
  });

  // Watchlist opt-in auto-sends immediately; non-opt-in public corporate contacts are enriched & queued safely without violating Resend AUP
  assert.equal(res.dispatchedCount, 1);
  assert.equal(sent[0].to, 'ops@watchedsite.io');

  const st = saoe.getStatus({ stateFile });
  assert.equal(st.enrichedPublicContactsCount, 2);
  assert.equal(st.platinumQueuedCount, 1);
  assert.ok(st.queuedProspects.some((q) => q.host === 'platinumhq.dev' && q.recommendedVariant === 'D' && q.hasEmail === true));
  assert.ok(st.queuedProspects.some((q) => q.host === 'gapcorp.io' && q.hasEmail === true && q.matchedSku === 'unicorn:ai-fix-pack'));
});

test('RVS/1.0 Hardening: untruncated X URLs, Platinum quota reservation, watchlist subscribers, /cert comma 301 & Revenue Sentinel', async () => {
  // 1. AVSE X captions never cut URL mid-query
  const avse = require('../backend/modules/autonomous-viral-strategy-os');
  const dir = tmpDir('rvs-hardening-');
  const feed = avse.buildRotatingSocialJsonFeed({ stateFile: path.join(dir, 'avse.json'), count: 6 });
  for (const item of feed.items) {
    const xCap = item._social.x_caption;
    assert.ok(xCap.length <= 280, `x_caption exceeded 280 chars: ${xCap.length}`);
    const lastLine = xCap.split('\n').pop();
    assert.ok(lastLine.startsWith('https://zeusai.pro/from/x?'), `expected full X URL, got: ${lastLine}`);
    assert.ok(lastLine.includes('utm_campaign=avse_'), `URL utm_campaign truncated: ${lastLine}`);
    assert.ok(!lastLine.endsWith('_uti') && !lastLine.endsWith('_d'), `URL appears truncated: ${lastLine}`);
  }

  // 2. SAOE reserves Platinum slots even when 35 defect prospects exist, and reads `subscribers` key
  const saoe = require('../backend/modules/surgical-audit-outreach');
  const watchlistFile = path.join(dir, 'audit-watchlist.json');
  fs.writeFileSync(watchlistFile, JSON.stringify({
    version: 1,
    subscribers: [{ email: 'cto@realwatch.io', host: 'realwatch.io', lastScore: 50 }],
  }));
  const entries = [];
  for (let i = 0; i < 35; i += 1) {
    entries.push({ host: `defect${i}.io`, status: 'scanned', category: 'saas', score: 30, hasLlmsTxt: false, aiBotsBlocked: ['gptbot'], hasJsonLd: false });
  }
  entries.push({ host: 'plat1.dev', status: 'scanned', category: 'devtools', score: 100, hasLlmsTxt: true, aiBotsBlocked: [], hasJsonLd: true });
  entries.push({ host: 'plat2.dev', status: 'scanned', category: 'devtools', score: 96, hasLlmsTxt: true, aiBotsBlocked: [], hasJsonLd: true });
  const list = saoe.discoverDefectProspects({ limit: 12, aiwi: { getLeaderboard: () => ({ entries }) }, watchlistFile });
  assert.ok(list.some((p) => p.email === 'cto@realwatch.io' && p.optIn === true));
  assert.ok(list.filter((p) => p.isPlatinum).length >= 2);

  // 3. Comma-glued /cert/zendesk.com,https://... redirects cleanly 301 -> /cert/zendesk.com
  const ext = require('../src/site/sovereign-extensions');
  let statusCode = 0;
  let headers = {};
  const handled = await ext.handle(
    { url: '/cert/zendesk.com,https://zeusai.pro/badge/zendesk.com.svg', method: 'GET', headers: { host: 'zeusai.pro' } },
    { writeHead(c, h) { statusCode = c; headers = h || {}; }, setHeader() {}, end() {} },
    {}
  );
  assert.equal(handled, true);
  assert.equal(statusCode, 301);
  assert.equal(headers.Location, '/cert/zendesk.com');

  // 4. deepseek-loop gates Ollama behind ENABLE_OLLAMA opt-in
  const loopSrc = fs.readFileSync(path.join(__dirname, '..', 'scripts', 'deepseek-loop.js'), 'utf8');
  assert.ok(loopSrc.includes('if (OLLAMA_ENABLED)'));

  // 5. Revenue Sentinel guards outbox storm (>256 KB), probes endpoints & persists status JSON
  const sentinel = require('../scripts/revenue-sentinel');
  const outboxFile = path.join(dir, 'email.jsonl');
  const statusFile = path.join(dir, 'sentinel-status.json');
  fs.writeFileSync(outboxFile, 'x'.repeat(300 * 1024));
  const res = await sentinel.runSentinel({
    statusFile,
    outboxFile,
    backupDir: path.join(dir, 'backups'),
    pressureFile: path.join(dir, 'no-pressure.json'),
    dbFile: path.join(dir, 'no.db'),
    noSideEffects: true,
    dryRun: true,
    indexNowKey: 'testkey',
    probeFn: async () => ({ ok: true, status: 200, ms: 5 }),
    saoe: { tick: async () => ({ ok: true, queuedProspects: 10, enrichedPublicContactsCount: 2, platinumQueuedCount: 2, dispatchedCount: 0 }) },
  });
  assert.equal(res.ok, true);
  assert.equal(res.outboxBytes, 0);
  assert.ok(res.remediations.some((r) => r.startsWith('outbox_truncated_from_')));
  assert.ok(fs.existsSync(statusFile));
});

test('AMF/1.0: ChatGPT Product Feeds (JSONL/CSV), Google Merchant XML, Brand Agent Blueprint & 18-property Entity Graph sameAs', async () => {
  const ext = require('../src/site/sovereign-extensions');
  const amf = require('../src/commerce/ai-merchant-feeds');
  const call = async (url, headers = {}) => {
    let status = 200;
    let respHeaders = {};
    let body = '';
    const res = {
      writeHead(s, h) {
        status = s;
        for (const [k, v] of Object.entries(h || {})) respHeaders[String(k).toLowerCase()] = v;
      },
      setHeader(k, v) { respHeaders[String(k).toLowerCase()] = v; },
      end(chunk) { if (chunk) body += String(chunk); },
    };
    const handled = await ext.handle({ url, method: 'GET', headers: Object.assign({ host: 'zeusai.pro' }, headers) }, res, {});
    return { handled, status, headers: respHeaders, body };
  };

  assert.ok(amf.ENTITY_SAME_AS.length >= 18);
  assert.ok(amf.ENTITY_SAME_AS.includes('https://zeusaiunicorn.blogspot.com/'));
  assert.ok(amf.ENTITY_SAME_AS.includes('https://www.saashub.com/zeusai-unicorn'));

  // ChatGPT JSONL Feed + ETag/304
  const jsonl = await call('/feeds/chatgpt-products.jsonl');
  assert.equal(jsonl.handled, true);
  assert.equal(jsonl.status, 200);
  const rows = jsonl.body.trim().split('\n').map((l) => JSON.parse(l));
  assert.ok(rows.length >= 10, `expected >=10 products in JSONL feed, got ${rows.length}`);
  assert.equal(rows[0].enable_search, true);
  assert.equal(rows[0].is_eligible_search, true);
  assert.ok(Array.isArray(rows[0].target_countries) && rows[0].target_countries.includes('US'));
  assert.equal(rows[0].availability, 'in_stock');
  assert.ok(!rows[0].link.includes('/checkout/'), 'feed link must be product page, not checkout'); assert.ok(rows[0].link.startsWith('https://zeusai.pro/'));
  const jsonl304 = await call('/feeds/chatgpt-products.jsonl', { 'if-none-match': jsonl.headers.etag });
  assert.equal(jsonl304.status, 304);

  // Gzipped JSONL (.jsonl.gz) for ChatGPT Business Hub URL ingestion (48 worldwide countries)
  const gzBuf = amf.buildChatGptProductsJsonlGz();
  assert.ok(Buffer.isBuffer(gzBuf) && gzBuf.length > 50);
  const unzipped = require('zlib').gunzipSync(gzBuf).toString('utf8');
  assert.ok(unzipped.includes('"target_countries":['), 'expected target_countries array');
  assert.ok(amf.TARGET_COUNTRIES.length >= 48, `expected >=48 worldwide countries, got ${amf.TARGET_COUNTRIES.length}`);
  for (const cc of ['US', 'BR', 'GB', 'RO', 'DE', 'JP', 'AU', 'IN', 'AE', 'ZA']) {
    assert.ok(amf.TARGET_COUNTRIES.includes(cc), `missing global country ${cc}`);
  }

  // ChatGPT 1-Click Upload CSV
  const csv = await call('/feeds/chatgpt-products.csv');
  assert.equal(csv.status, 200);
  assert.ok(csv.body.startsWith('id,mpn,title,description,link,image_link,availability,'));
  assert.ok(csv.body.includes('target_countries'));
  assert.ok(csv.body.trim().split('\n').length >= 11);

  // Google Merchant Shopping XML 2.0
  const gxml = await call('/feeds/google-merchant.xml');
  assert.equal(gxml.status, 200);
  assert.ok(gxml.body.includes('xmlns:g="http://base.google.com/ns/1.0"'));
  assert.ok(gxml.body.includes('<g:availability>in_stock</g:availability>'));
  assert.ok(gxml.body.includes('<g:brand>ZeusAI Unicorn</g:brand>'));

  // ChatGPT Business Brand Agent Blueprint
  const bp = await call('/.well-known/chatgpt-business-agent.json');
  assert.equal(bp.status, 200);
  const bpJson = JSON.parse(bp.body);
  assert.equal(bpJson.ok, true);
  assert.ok(bpJson.productCount >= 10);
  assert.ok(bpJson.verificationMetaTag.includes('493GEy6S9jOZHkTSGs_BdiVZD4I2mRoJYKfe7lHH97o'));

  // /structured-data.json now populates full Entity Graph sameAs (was empty [])
  const sd = await call('/structured-data.json');
  assert.equal(sd.status, 200);
  const sdJson = JSON.parse(sd.body);
  assert.ok(Array.isArray(sdJson[0].sameAs) && sdJson[0].sameAs.length >= 18);

  // Google Merchant XML includes worldwide <g:shipping> blocks across all 6 continents
  for (const cc of ['US', 'CA', 'BR', 'GB', 'RO', 'DE', 'FR', 'JP', 'AU', 'IN', 'AE', 'ZA']) {
    assert.ok(gxml.body.includes(`<g:country>${cc}</g:country>`), `missing <g:shipping> country ${cc}`);
  }
  // Single USD shipping (no BGN/local currency), single USD price matching landing page, product-page link, per-product image
  assert.ok(!gxml.body.includes('BGN'), 'BGN shipping must not appear'); assert.ok(!/0\.00 (?!USD)/.test(gxml.body), 'all shipping must be single USD'); assert.ok(!gxml.body.includes('/marketplace/unicorn'), 'no generic marketplace links'); assert.ok(gxml.body.includes('/product-offer/unicorn-llms-express')); const offer = await call('/product-offer/unicorn-llms-express'); assert.equal(offer.status, 200); assert.ok(offer.body.includes('9.00 USD')); assert.ok(offer.body.includes('application/ld+json'));
  assert.ok(gxml.body.includes('<g:country>BG</g:country>'));
  assert.ok(!gxml.body.includes('<g:sale_price>'), 'BTC-only discount must not be g:sale_price');
  assert.ok(gxml.body.includes('<g:link>https://zeusai.pro/services/gaming-os</g:link>'));
  assert.ok(gxml.body.includes('<g:price>2999.00 USD</g:price>'));
  assert.ok(gxml.body.includes('/og/service/gaming-os.png'));
  const og = await call('/og/service/gaming-os.png');
  assert.equal(og.status, 200);
  assert.ok(String(og.headers['content-type']).includes('image/png'));
});

test('GSC & Merchant Center Autonomy Guard: honest digital returnPolicy, /witness canonical, global noindex/canonical hooks & RVS/1.1 seoGuard', async () => {
  // 1. Digital returnPolicy honors FreeReturn + FullRefund without fabricating physical ReturnByMail
  const merchantOffer = require('../src/seo/merchant-offer');
  const rp = merchantOffer.returnPolicy('https://zeusai.pro');
  assert.equal(rp.returnFees, 'https://schema.org/FreeReturn');
  assert.equal(rp.refundType, 'https://schema.org/FullRefund');
  assert.equal(rp.returnMethod, undefined);

  // 2. /witness & /witness/:id emit explicit canonical + robots tags
  const dir = tmpDir('rvs11-seo-');
  const prevSnm = process.env.SNM_STATE_DIR;
  process.env.SNM_STATE_DIR = dir;
  delete require.cache[require.resolve('../modules/witness/signer')];
  delete require.cache[require.resolve('../modules/witness/render')];
  try {
    const witnessRender = require('../modules/witness/render');
    const listHtml = witnessRender.renderHTML([]);
    assert.ok(listHtml.includes('<link rel="canonical" href="https://zeusai.pro/witness">'));
    const missingHtml = witnessRender.renderOne(null);
    assert.ok(missingHtml.includes('noindex, follow'));
  } finally {
    if (prevSnm == null) delete process.env.SNM_STATE_DIR;
    else process.env.SNM_STATE_DIR = prevSnm;
  }

  // 3. Global X-Robots-Tag + canonical safety net + HTTP/2 Content-Length sync in site & backend
  const siteSrc = fs.readFileSync(path.join(__dirname, '..', 'src', 'index.js'), 'utf8');
  assert.ok(siteSrc.includes("res.setHeader('X-Robots-Tag', 'noindex, nofollow')"));
  assert.ok(siteSrc.includes('!res.headersSent && method !== \'HEAD\''));
  assert.ok(siteSrc.includes('const nextChunk = injectLegacyNoCacheMeta(chunk);'));
  const backendSrc = fs.readFileSync(path.join(__dirname, '..', 'backend', 'index.js'), 'utf8');
  assert.ok(backendSrc.includes("res.set('X-Robots-Tag', 'noindex, nofollow')"));

  // 4. RVS/1.1 Revenue Sentinel detects SEO canonical health cleanly
  const sentinel = require('../scripts/revenue-sentinel');
  const r = await sentinel.runSentinel({
    statusFile: path.join(dir, 'status.json'),
    outboxFile: path.join(dir, 'none.jsonl'),
    pressureFile: path.join(dir, 'none.json'),
    dbFile: path.join(dir, 'none.db'),
    noSideEffects: true,
    dryRun: true,
    indexNowKey: 'k',
    probeFn: async (u) => ({
      ok: true,
      status: 200,
      ms: 3,
      headers: { link: '<https://zeusai.pro/>; rel="canonical"' },
      body: u.includes('google-merchant.xml')
        ? '<g:country>US</g:country><g:country>RO</g:country>'
        : '<html><head><link rel="canonical" href="https://zeusai.pro/"></head></html>',
    }),
    saoe: { tick: async () => ({ ok: true, queuedProspects: 10, enrichedPublicContactsCount: 4, platinumQueuedCount: 6, dispatchedCount: 0 }) },
  });
  assert.equal(r.protocol, 'RVS/1.1');
  assert.equal(r.seoGuard.ok, true);
  assert.deepEqual(r.seoGuard.missingCanonical, []);
  assert.equal(r.seoGuard.merchantShippingOk, true);
});
