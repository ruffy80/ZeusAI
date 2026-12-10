'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

// Isolate disk writes during tests
const TMP_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'zeus-omnigrowth-'));
process.env.NODE_ENV = 'test';
process.env.ZEUS_STATE_DIR = TMP_DIR;
process.env.ACME_DATA_DIR = path.join(TMP_DIR, 'client-magnet');
process.env.AIWI_DATA_DIR = path.join(TMP_DIR, 'client-magnet');

const acme = require('../backend/modules/autonomous-client-magnet');
const aiwi = require('../backend/modules/ai-readiness-world-index');
const sal = require('../backend/modules/sovereign-autonomy-loop');
const umap = require('../backend/modules/universal-mcp-a2a-mesh');
const lsp = require('../backend/modules/live-service-preview');
const ussb = require('../backend/modules/unicorn-site-synaptic-bridge');
const aode = require('../backend/modules/autonomous-organic-distribution');
const sitemapHelpers = require('../src/seo/sitemap-helpers');
const worldIndexPage = require('../src/site/world-index-page');
const mcpInstallPage = require('../src/site/mcp-install-page');
const langDoors = require('../src/site/global-lang-doors');
const marketplacePage = require('../src/site/unicorn-marketplace-page');
const revenueToolsHub = require('../src/site/revenue-tools-hub');
const b2bEmbed = require('../src/site/enterprise-b2b-and-embed');

function assertValidInlineScripts(html, label, expectedNonce) {
  const re = /<script([^>]*)>([\s\S]*?)<\/script>/gi;
  let m;
  let count = 0;
  while ((m = re.exec(html)) !== null) {
    count += 1;
    const attrs = m[1] || '';
    const body = m[2] || '';
    if (expectedNonce) {
      assert.ok(attrs.includes(`nonce="${expectedNonce}"`), `${label}: script #${count} missing CSP nonce`);
    }
    if (/application\/ld\+json/i.test(attrs)) {
      assert.doesNotThrow(() => JSON.parse(body), `${label}: invalid JSON-LD in script #${count}`);
    } else if (body.trim()) {
      assert.doesNotThrow(() => new Function(body), `${label}: inline JS SyntaxError in script #${count}`);
    }
  }
  assert.ok(count >= 1, `${label}: expected at least 1 script tag`);
}

test('ACME/1.0 v2: SSRF hardening, cross-process disk sync, and dynamic 1200x630 OG SVG card', () => {
  const blocked = [
    '169.254.169.254',
    '127.0.0.1',
    'localhost',
    '0.0.0.0',
    '[::1]',
    '::1',
    '100.64.0.1',
    'fc00::1',
    'fe80::1',
    '::ffff:127.0.0.1',
    'db.internal',
    'printer.local',
  ];
  for (const h of blocked) {
    assert.equal(acme.isPrivateOrBlockedHost(h), true, `Expected ${h} to be blocked`);
  }
  assert.equal(acme.isPrivateOrBlockedHost('zeusai.pro'), false);
  assert.equal(acme.isPrivateOrBlockedHost('github.com'), false);

  // Unscanned domain OG SVG must NOT fabricate a numeric score
  const unscannedSvg = acme.renderOgAuditCardSvg('unscanned-example.org');
  assert.ok(unscannedSvg.includes('width="1200" height="630"'));
  assert.ok(unscannedSvg.includes('LIVE SCAN'));
  assert.ok(!unscannedSvg.includes('/100'));

  // Simulate another PM2 process appending directly to audits.jsonl
  const auditsFile = path.join(process.env.ACME_DATA_DIR, 'audits.jsonl');
  fs.mkdirSync(path.dirname(auditsFile), { recursive: true });
  const extRecord = {
    host: 'crossproc-demo.io',
    url: 'https://crossproc-demo.io',
    title: 'CrossProc Demo',
    score: 92,
    passedCount: 11,
    checksTotal: 12,
    detectedGaps: [{ id: 'llms_txt_present', issue: 'AI Search Discovery (/llms.txt)', remediation: 'Publish /llms.txt' }],
    aiBotsBlocked: [],
    scannedAt: new Date().toISOString(),
  };
  fs.appendFileSync(auditsFile, JSON.stringify(extRecord) + '\n', 'utf8');

  const synced = acme.getPersistedAudit('crossproc-demo.io');
  assert.ok(synced, 'cross-process audit record must be detected via mtime/size reload');
  assert.equal(synced.score, 92);

  const ogSvg = acme.renderOgAuditCardSvg('crossproc-demo.io');
  assert.ok(ogSvg.includes('92/100'));
  assert.ok(ogSvg.includes('crossproc-demo.io'));
  assert.ok(ogSvg.includes('11 of 12 live checks passed'));

  const list = acme.listPersistedAudits({ query: 'crossproc' });
  assert.ok(list.some((x) => x.host === 'crossproc-demo.io'));
});

test('AIWI/1.0 + SAL/1.0 Loop #8: 32 curated seeds, zero Stripe, dry-run scan tick & honest rankings', async () => {
  assert.equal(aiwi.SEED_DOMAINS.length, 32);
  assert.ok(!aiwi.SEED_DOMAINS.some((s) => /stripe/i.test(s.host) || /stripe/i.test(s.label)));

  const before = aiwi.getLeaderboard({ limit: 100 });
  assert.equal(before.ok, true);
  assert.ok(before.stats.totalTracked >= 32);

  // Run deterministic scan tick using dryRunHtmlMap (no external network)
  const goodHtml = '<!doctype html><html><head><title>ZeusAI Autonomous Platform</title><meta name="description" content="Sovereign autonomous AI platform delivering 84 live modules with Ed25519 proofs."><link rel="canonical" href="https://zeusai.pro"><script type="application/ld+json">{"@type":"WebSite"}</script></head><body><h1>ZeusAI</h1></body></html>';
  const weakHtml = '<html><head><title>Hi</title></head><body><div>no h1</div></body></html>';
  const tick = await aiwi.runIndexScanTick({
    batchSize: 2,
    dryRunHtmlMap: {
      'zeusai.pro': goodHtml,
      'openai.com': weakHtml,
    },
  });
  assert.equal(tick.ok, true);
  assert.equal(tick.scannedCount, 2);

  const after = aiwi.getLeaderboard({ limit: 100 });
  const zeusRow = after.entries.find((e) => e.host === 'zeusai.pro');
  const openRow = after.entries.find((e) => e.host === 'openai.com');
  assert.ok(zeusRow && zeusRow.status === 'scanned' && zeusRow.score === 100);
  assert.ok(openRow && openRow.status === 'scanned' && openRow.score < 100);
  assert.ok(zeusRow.rank < openRow.rank);

  // SAL/1.0 Loop #8 & Singularity Matrix
  const salStatus = sal.getStatus();
  assert.ok(salStatus.loops.aiwi, 'SAL/1.0 must include Loop #8 (aiwi)');
  const matrix = sal.getSingularityMatrix();
  assert.ok(matrix.agentEconomy.aiwiIndexUrl.endsWith('/index/ai-readiness'));
  assert.ok(matrix.agentEconomy.mcpInstallUrl.endsWith('/install/mcp'));
});

test('UMAP/1.0: MCP tools #22-#24 live + Server Card v1.5.0 + OpenAPI 3.1 growth endpoints', async () => {
  assert.equal(umap.getServerCard().version, '1.5.0');
  const listRes = await umap.handleJsonRpc({ jsonrpc: '2.0', id: 1, method: 'tools/list' });
  const tools = listRes.body.result.tools;
  assert.ok(tools.length >= 24, `Expected >= 24 MCP tools, got ${tools.length}`);
  const names = new Set(tools.map((t) => t.name));
  assert.ok(names.has('zeus_world_ai_readiness_leaderboard'));
  assert.ok(names.has('zeus_competitor_ai_duel'));
  assert.ok(names.has('zeus_live_service_preview'));

  // Execute #22
  const r22 = await umap.handleJsonRpc({
    jsonrpc: '2.0', id: 22, method: 'tools/call',
    params: { name: 'zeus_world_ai_readiness_leaderboard', arguments: { category: 'ai', limit: 10 } },
  });
  assert.equal(r22.body.result.isError, false);
  assert.equal(r22.body.result.structuredContent.ok, true);

  // Execute #23 (Competitor Duel with dryRunHtml)
  const r23 = await umap.handleJsonRpc({
    jsonrpc: '2.0', id: 23, method: 'tools/call',
    params: {
      name: 'zeus_competitor_ai_duel',
      arguments: {
        url: 'https://zeusai.pro',
        competitorUrl: 'https://example.org',
        dryRunHtml: '<html><head><title>ZeusAI Sovereign Platform</title><meta name="description" content="Autonomous AI platform with Ed25519 receipts and 84 modules."><link rel="canonical" href="https://zeusai.pro"><script type="application/ld+json">{}</script></head><body><h1>ZeusAI</h1></body></html>',
        competitorDryRunHtml: '<html><head><title>Ex</title></head><body><p>basic</p></body></html>',
      },
    },
  });
  assert.equal(r23.body.result.isError, false);
  assert.equal(r23.body.result.structuredContent.verdict, 'primary_ahead');

  // Execute #24 (Live Service Preview)
  const r24 = await umap.handleJsonRpc({
    jsonrpc: '2.0', id: 24, method: 'tools/call',
    params: { name: 'zeus_live_service_preview', arguments: { serviceId: 'unicorn:ai-cfo-agent', domain: 'zeusai.pro' } },
  });
  assert.equal(r24.body.result.isError, false);
  assert.equal(r24.body.result.structuredContent.ok, true);
  assert.ok(r24.body.result.structuredContent.synergyBundle);

  // OpenAPI 3.1 includes all 3 new endpoints
  const spec = umap.getUnifiedOpenApi31();
  assert.ok(spec.paths['/api/og/audit-card.svg']);
  assert.ok(spec.paths['/api/aiwi/index']);
  assert.ok(spec.paths['/api/demo/live-preview']);
});

test('LSP/1.0: Instant Live Service Preview succeeds across ALL 84 unified SKUs with zero Stripe mentions', async () => {
  const unified = ussb.getUnifiedCatalog();
  const items = unified.items || [];
  assert.ok(items.length >= 84, `Expected >= 84 unified SKUs, got ${items.length}`);

  for (const it of items) {
    const pv = await lsp.generateLivePreview({ serviceId: it.id, domain: 'zeusai.pro', goal: 'Scale autonomous revenue' });
    assert.equal(pv.ok, true, `Live preview failed for SKU ${it.id}`);
    assert.ok(pv.previewFingerprint && pv.previewFingerprint.length >= 16);
    assert.ok(pv.service.activatedModules.length >= 1, `Missing activatedModules for ${it.id}`);
    assert.ok(pv.checkoutRails.bitcoinDirect.url.includes('rail=btc'));
    assert.ok(pv.checkoutRails.paypal.url.includes('rail=paypal'));
    assert.ok(pv.checkoutRails.nowpayments.url.includes('rail=nowpayments'));
    assert.ok(pv.synergyBundle && pv.synergyBundle.bundleBtcUsd > 0, `Missing synergyBundle for ${it.id}`);
    assert.ok(!/stripe/i.test(JSON.stringify(pv.checkoutRails)), `Stripe leaked into checkoutRails for ${it.id}`);
  }

  // Verify real USC modules preserved (not overwritten by generic ASPE fallback)
  const cfoPv = await lsp.generateLivePreview({ serviceId: 'unicorn:ai-cfo-agent' });
  assert.ok(cfoPv.service.activatedModules.some((m) => m.includes('treasury') || m.includes('cfo') || m.includes('mission-control')));
});

test('HTML Pages (/index/ai-readiness, /install/mcp, 8x /lang/:code, /marketplace/unicorn, /audit/*): CSP nonces, Trusted Types, zero Stripe, valid JS', () => {
  const nonce = 'testNonce42';

  const pages = [
    { name: '/index/ai-readiness', html: worldIndexPage.renderWorldIndexHtml(nonce) },
    { name: '/install/mcp', html: mcpInstallPage.renderMcpInstallHtml(nonce) },
    { name: '/marketplace/unicorn', html: marketplacePage.renderMarketplaceHtml(nonce) },
    ...langDoors.getSupportedLangDoorCodes().map((c) => ({
      name: `/lang/${c}`,
      html: langDoors.renderLangDoorHtml(c, nonce),
    })),
  ];

  for (const p of pages) {
    assert.ok(p.html && p.html.length > 1000, `${p.name}: empty HTML`);
    assert.ok(p.html.includes('trustedTypes.createPolicy'), `${p.name}: missing Trusted Types policy`);
    assert.ok(!/stripe/i.test(p.html), `${p.name}: must NOT mention Stripe`);
    if (p.name !== '/marketplace/unicorn') {
      assert.ok(p.html.includes('business-profile-verification'), `${p.name}: missing ChatGPT Business verification meta`);
    } else {
      assert.ok(!p.html.includes('id="pvCloseBtn" class="fbtn"'), '/marketplace/unicorn: pvCloseBtn must not share .fbtn filter selector');
      assert.ok(p.html.includes(".filters .fbtn[data-filter]"), '/marketplace/unicorn: filter selector must scope to .filters .fbtn[data-filter]');
    }
    assertValidInlineScripts(p.html, p.name, nonce);
  }

  // Check RTL for Arabic and native lang attributes
  const arHtml = langDoors.renderLangDoorHtml('ar', nonce);
  assert.ok(arHtml.includes('<html lang="ar" dir="rtl">'));
  const roHtml = langDoors.renderLangDoorHtml('ro', nonce);
  assert.ok(roHtml.includes('<html lang="ro" dir="ltr">'));

  // /audit/:domain wires dynamic 1200x630 OG card image
  const auditPage = revenueToolsHub.renderPublicAuditReportHtml('zeusai.pro', acme.getPersistedAudit('zeusai.pro'), nonce);
  assert.ok(auditPage && auditPage.html.includes('/api/og/audit-card.svg?domain=zeusai.pro'));
  assert.ok(auditPage.html.includes('twitter:image'));

  // Embed widget preserves /api/magnet/instant-audit-teaser & mentions 12-point scan
  const widgetJs = b2bEmbed.buildEmbedWidgetJs();
  assert.ok(widgetJs.includes('/api/magnet/instant-audit-teaser'));
  assert.ok(widgetJs.includes('12-point'));
  assert.equal(b2bEmbed.getSdkAndEmbedManifest('zeus_test').mcpServer.toolsCount, 24);
});

test('Discovery & Sitemap Invariants: MARKETING_PAGES untouched (7), TOOL_HUB_PAGES & AODE expanded', () => {
  assert.equal(sitemapHelpers.MARKETING_PAGES.length, 7);
  const hubPaths = new Set(sitemapHelpers.TOOL_HUB_PAGES.map((p) => p.path));
  assert.ok(hubPaths.has('/flagship'));
  assert.ok(hubPaths.has('/index/ai-readiness'));
  assert.ok(hubPaths.has('/install/mcp'));
  for (const c of ['es', 'de', 'fr', 'pt', 'ro', 'it', 'ja', 'ar']) {
    assert.ok(hubPaths.has(`/lang/${c}`), `TOOL_HUB_PAGES missing /lang/${c}`);
  }

  const distUrls = aode.collectDistributionUrls();
  assert.ok(distUrls.some((u) => u.endsWith('/index/ai-readiness')));
  assert.ok(distUrls.some((u) => u.endsWith('/install/mcp')));
  assert.ok(distUrls.some((u) => u.endsWith('/lang/ro')));
  const smithery = aode.buildSmitheryManifest();
  assert.ok(!/stripe/i.test(JSON.stringify(smithery)));
  assert.ok(smithery.installGuideUrl.endsWith('/install/mcp'));
  assert.ok(smithery.worldIndexUrl.endsWith('/index/ai-readiness'));
});
