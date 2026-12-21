'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const TMP_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'zeus-hypergrowth-'));
process.env.NODE_ENV = 'test';
process.env.ZEUS_STATE_DIR = TMP_DIR;
process.env.ACME_DATA_DIR = path.join(TMP_DIR, 'client-magnet');
process.env.AIWI_DATA_DIR = path.join(TMP_DIR, 'client-magnet');
process.env.CEGO_DATA_DIR = path.join(TMP_DIR, 'cognitive-growth');
process.env.CEGE_DATA_DIR = path.join(TMP_DIR, 'cognitive-evolution');

const acme = require('../backend/modules/autonomous-client-magnet');
const aiwi = require('../backend/modules/ai-readiness-world-index');
const cego = require('../backend/modules/cognitive-growth-optimizer');
const cege = require('../backend/modules/cognitive-evolution-genome');
const sal = require('../backend/modules/sovereign-autonomy-loop');
const umap = require('../backend/modules/universal-mcp-a2a-mesh');
const lsp = require('../backend/modules/live-service-preview');
const vsBattle = require('../src/site/vs-battle-page');
const ghActionPage = require('../src/site/github-action-install-page');
const worldIndexPage = require('../src/site/world-index-page');
const mcpInstallPage = require('../src/site/mcp-install-page');
const b2bEmbed = require('../src/site/enterprise-b2b-and-embed');
const sitemapHelpers = require('../src/seo/sitemap-helpers');
const aode = require('../backend/modules/autonomous-organic-distribution');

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

test('AIWI/1.0 Seismograph: zero mover on first scan, real regression detection, history cap & valid RSS 2.0 XML', () => {
  const t1 = '2026-12-09T10:00:00.000Z';
  const t2 = '2026-12-10T10:00:00.000Z';

  // First-time scan must NOT emit a synthetic mover
  const r1 = aiwi.ingestLiveAudit({
    host: 'seismo-demo.dev',
    url: 'https://seismo-demo.dev',
    title: 'Seismo Demo',
    score: 92,
    passedCount: 11,
    checksTotal: 12,
    detectedGaps: [{ id: 'security_csp', issue: 'CSP', remediation: 'Add CSP' }],
    aiBotsBlocked: [],
    scannedAt: t1,
  }, { countDemand: true });
  assert.equal(r1.ok, true);
  assert.equal(r1.mover, null, 'First-time scan must never invent a mover event');

  // Second scan with real drop (-17 pts, lost /llms.txt, blocked claudebot)
  const r2 = aiwi.ingestLiveAudit({
    host: 'seismo-demo.dev',
    url: 'https://seismo-demo.dev',
    title: 'Seismo Demo',
    score: 75,
    passedCount: 9,
    checksTotal: 12,
    detectedGaps: [
      { id: 'security_csp', issue: 'CSP', remediation: 'Add CSP' },
      { id: 'llms_txt_present', issue: 'AI Search Discovery (/llms.txt)', remediation: 'Publish /llms.txt' },
      { id: 'robots_txt_ai_crawlers', issue: 'AI Crawler Access', remediation: 'Allow claudebot' },
    ],
    aiBotsBlocked: ['claudebot'],
    scannedAt: t2,
  }, { countDemand: true });
  assert.equal(r2.ok, true);
  assert.ok(r2.mover, 'Real regression must emit a mover event');
  assert.equal(r2.mover.delta, -17);
  assert.equal(r2.mover.direction, 'regression');
  assert.equal(r2.mover.severity, 'critical');
  assert.ok(r2.mover.signals.includes('llms_txt_broken'));
  assert.ok(r2.mover.signals.includes('ai_bots_newly_blocked'));

  // Community auto-promotion triggered at demandHits >= 2
  const rec = aiwi.getDomainRecord('seismo-demo.dev');
  assert.ok(rec && rec.promoted === true);
  assert.equal(rec.history.length, 2);

  // Movers API & valid RSS 2.0 XML
  const mv = aiwi.getMovers({ direction: 'regression', limit: 10 });
  assert.equal(mv.ok, true);
  assert.ok(mv.movers.some((m) => m.host === 'seismo-demo.dev' && m.delta === -17));

  const rss = aiwi.renderMoversRssXml({ limit: 10 });
  assert.ok(rss.startsWith('<?xml version="1.0" encoding="UTF-8"?>'));
  assert.ok(rss.includes('<rss version="2.0"'));
  assert.ok(rss.includes('seismo-demo.dev'));
  assert.ok(!/stripe/i.test(rss));
});

test('ACME/1.0 v3: Before/After Fix-Pack Diff Preview (zero fabrication, excludes http_200, SSRF blocked)', async () => {
  // SSRF blocked
  const priv = await acme.generateFixPackPreview('169.254.169.254');
  assert.equal(priv.ok, false);
  const local = await acme.generateFixPackPreview('127.0.0.1');
  assert.equal(local.ok, false);

  // Unscanned domain returns scanned=false with null scores (zero fabrication)
  const unscanned = await acme.generateFixPackPreview('never-scanned-brand.io');
  assert.equal(unscanned.ok, true);
  assert.equal(unscanned.scanned, false);
  assert.equal(unscanned.currentScore, null);
  assert.equal(unscanned.files.length, 0);

  // Real audit with 1 non-fixable http_200 gap + 2 fixable gaps (llms_txt + jsonld)
  const preview = acme.buildFixPackPreviewFromAudit({
    host: 'diff-check.io',
    url: 'https://diff-check.io',
    title: 'Diff Check',
    score: 75,
    passedCount: 9,
    checksTotal: 12,
    detectedGaps: [
      { id: 'http_200', issue: 'HTTP 200', remediation: 'Fix origin' },
      { id: 'llms_txt_present', issue: 'Missing /llms.txt', remediation: 'Add /llms.txt' },
      { id: 'structured_jsonld', issue: 'Missing JSON-LD', remediation: 'Add JSON-LD' },
    ],
    aiBotsBlocked: [],
    scannedAt: new Date().toISOString(),
  });
  assert.equal(preview.ok, true);
  assert.equal(preview.currentScore, 75);
  assert.equal(preview.projectedPassed, 11, 'http_200 must NOT be counted in file-pack uplift');
  assert.equal(preview.projectedScore, 92);
  assert.equal(preview.scoreDelta, 17);
  assert.equal(preview.nonFileGaps.length, 1);
  assert.equal(preview.files.length, 2);
  assert.ok(preview.files.some((f) => f.filename === '/llms.txt'));
  assert.ok(preview.files.some((f) => f.filename === 'schema-jsonld.html'));
  assert.ok(!/stripe/i.test(JSON.stringify(preview)));
});

test('/vs/:pair Battle Pages & 1200x630 Split-Screen OG Duel Cards: SSRF-safe, zero fabrication, valid JS', () => {
  // Rejects private IPs, identical hosts, malformed inputs
  assert.equal(vsBattle.parseVsPair('127.0.0.1-vs-openai.com').ok, false);
  assert.equal(vsBattle.parseVsPair('169.254.169.254-vs-zeusai.pro').ok, false);
  assert.equal(vsBattle.parseVsPair('openai.com-vs-openai.com').ok, false);
  assert.equal(vsBattle.parseVsPair('%E0%A4%A-vs-openai.com').ok, false);

  // Accepts valid public pair even if a label contains '-vs-'
  const okPair = vsBattle.parseVsPair('my-vs-app.io-vs-openai.com');
  assert.equal(okPair.ok, true);
  assert.equal(okPair.hostA, 'my-vs-app.io');
  assert.equal(okPair.hostB, 'openai.com');

  // Unscanned OG duel card must show LIVE SCAN and ZERO '/100'
  const unscannedDuelSvg = acme.renderOgDuelCardSvg('unscanned-a.org', 'unscanned-b.org');
  assert.ok(unscannedDuelSvg.includes('width="1200" height="630"'));
  assert.ok(unscannedDuelSvg.includes('LIVE SCAN'));
  assert.ok(!unscannedDuelSvg.includes('/100'));

  // Battle HTML page renders cleanly with CSP nonces, Trusted Types, zero Stripe, valid JS
  const nonce = 'vsNonce77';
  const page = vsBattle.renderVsBattleHtml('seismo-demo.dev-vs-openai.com', nonce);
  assert.equal(page.ok, true);
  assert.equal(page.statusCode, 200);
  assert.ok(page.html.includes('business-profile-verification'));
  assert.ok(page.html.includes('trustedTypes.createPolicy'));
  assert.ok(page.html.includes('/og/duel/seismo-demo.dev-vs-openai.com.png'));
  assert.ok(!/stripe/i.test(page.html));
  assertValidInlineScripts(page.html, '/vs/:pair', nonce);
});

test('CEGO/2.0 Self-Evolving Growth Bandit + SAL/1.0 Loop #9 + CEGE/1.0 Ed25519 Sealed Lesson', () => {
  // Zero fabrication: starts at 0 real events
  const snap0 = cego.getEvolutionSnapshot();
  assert.equal(snap0.ok, true);
  assert.equal(snap0.inventsTraffic, false);
  assert.equal(snap0.totalRealEvents, 0);

  // Checkpoint with 0 traffic does NOT pollute CEGE/1.0
  const cp0 = cego.runEvolutionCheckpoint({ minSamplesForPromotion: 3, cegeEngine: cege });
  assert.equal(cp0.checkpoint.lessonsRecorded, 0);
  assert.equal(cp0.checkpoint.status, 'observing_real_traffic');

  // Feed real telemetry across all 3 arms of flagship_hero_angle (arm 2 clearly wins)
  for (let i = 0; i < 4; i += 1) {
    cego.recordTelemetry({ experimentId: 'flagship_hero_angle', variantId: 'proof_first_60s', event: 'impression' });
    cego.recordTelemetry({ experimentId: 'flagship_hero_angle', variantId: 'ai_citation_urgency', event: 'impression' });
    cego.recordTelemetry({ experimentId: 'flagship_hero_angle', variantId: 'ai_citation_urgency', event: 'checkout_click' });
    cego.recordTelemetry({ experimentId: 'flagship_hero_angle', variantId: 'ai_citation_urgency', event: 'paid', amountUsd: 44.10 });
    cego.recordTelemetry({ experimentId: 'flagship_hero_angle', variantId: 'sovereign_btc_roi', event: 'impression' });
  }

  const cp1 = cego.runEvolutionCheckpoint({ minSamplesForPromotion: 3, cegeEngine: cege });
  assert.equal(cp1.ok, true);
  assert.equal(cp1.checkpoint.lessonsRecorded, 1);
  assert.equal(cp1.checkpoint.promotions[0].winnerId, 'ai_citation_urgency');
  assert.equal(cege.verifyLedgerChain().ok, true, 'CEGE/1.0 Ed25519 hash-chain must stay valid after CEGO lesson seal');

  // SAL/1.0 Loop #9 wired + Singularity Matrix exposes growth & seismograph endpoints
  assert.ok(sal.getStatus().loops.cego, 'SAL/1.0 must include Loop #9 (cego)');
  const mx = sal.getSingularityMatrix();
  assert.ok(mx.agentEconomy.growthEvolutionApi.endsWith('/api/growth/evolution'));
  assert.ok(mx.agentEconomy.fixPreviewApi.endsWith('/api/magnet/fix-preview'));
  assert.ok(mx.agentEconomy.aiReadinessRss.endsWith('/feed/ai-readiness.xml'));
  assert.ok(mx.agentEconomy.githubActionInstallUrl.endsWith('/install/github-action'));

  // Cross-process sync & rate-limiter contract verification
  const statePath = path.join(process.env.CEGO_DATA_DIR, 'bandit-state.json');
  assert.ok(fs.existsSync(statePath));
  const limiter = require('../src/lib/rate-limiter').createLimiter({ max: 2, windowMs: 60000 });
  assert.equal(typeof limiter, 'function');
  assert.equal(limiter('1.2.3.4').ok, true);
  assert.equal(limiter('1.2.3.4').ok, true);
  assert.equal(limiter('1.2.3.4').ok, false);
});

test('MCP Tools #25-#27, Embeddable Trust Seal/Ticker, GitHub Action Gate & Sitemap/AODE Invariants', async () => {
  assert.equal(umap.getServerCard().version, '1.2.2'); // canonical SERVER_VERSION = package.json version
  const listRes = await umap.handleJsonRpc({ jsonrpc: '2.0', id: 1, method: 'tools/list' });
  const tools = listRes.body.result.tools;
  assert.ok(tools.length >= 27, `Expected >= 27 MCP tools, got ${tools.length}`);
  const names = new Set(tools.map((t) => t.name));
  assert.ok(names.has('zeus_world_index_movers'));
  assert.ok(names.has('zeus_fix_pack_diff_preview'));
  assert.ok(names.has('zeus_growth_bandit_telemetry'));

  // Execute all 3 new tools
  const r25 = await umap.handleJsonRpc({ jsonrpc: '2.0', id: 25, method: 'tools/call', params: { name: 'zeus_world_index_movers', arguments: { limit: 10 } } });
  assert.equal(r25.body.result.isError, false);
  assert.equal(r25.body.result.structuredContent.ok, true);

  const r26 = await umap.handleJsonRpc({ jsonrpc: '2.0', id: 26, method: 'tools/call', params: { name: 'zeus_fix_pack_diff_preview', arguments: { domain: 'seismo-demo.dev' } } });
  assert.equal(r26.body.result.isError, false);
  assert.equal(r26.body.result.structuredContent.ok, true);

  const r27 = await umap.handleJsonRpc({ jsonrpc: '2.0', id: 27, method: 'tools/call', params: { name: 'zeus_growth_bandit_telemetry', arguments: {} } });
  assert.equal(r27.body.result.isError, false);
  assert.equal(r27.body.result.structuredContent.protocol, 'CEGO/2.0');

  // LSP preview bundle includes CEGO/2.0 growthExperiment hook
  const pv = await lsp.generateLivePreview({ serviceId: 'unicorn:ai-cfo-agent' });
  assert.ok(pv.synergyBundle && pv.synergyBundle.growthExperiment && pv.synergyBundle.growthExperiment.experimentId === 'preview_bundle_hook');

  // Trust Seal & World Ticker JS parse cleanly under new Function() with zero Stripe
  const sealJs = b2bEmbed.buildTrustSealJs();
  const tickerJs = b2bEmbed.buildWorldTickerJs();
  assert.doesNotThrow(() => new Function(sealJs), 'buildTrustSealJs() must be valid ES5');
  assert.doesNotThrow(() => new Function(tickerJs), 'buildWorldTickerJs() must be valid ES5');
  assert.ok(!/stripe/i.test(sealJs) && !/stripe/i.test(tickerJs));

  // GitHub Action page + YAML + World Index + MCP Install HTML validation
  const nonce = 'hgNonce99';
  const ghHtml = ghActionPage.renderGithubActionInstallHtml(nonce);
  const ghYaml = ghActionPage.buildGithubActionWorkflowYaml({ domain: 'https://demo.org', minScore: 85, refCode: 'zeus_abc' });
  assert.ok(ghYaml.includes("TARGET_URL: 'https://demo.org'"));
  assert.ok(ghYaml.includes("MIN_SCORE: '85'"));
  assert.ok(ghYaml.includes('/api/magnet/instant-audit-teaser'));
  assert.ok(!/stripe/i.test(ghYaml));

  for (const [label, html] of [
    ['/install/github-action', ghHtml],
    ['/index/ai-readiness', worldIndexPage.renderWorldIndexHtml(nonce)],
    ['/install/mcp', mcpInstallPage.renderMcpInstallHtml(nonce)],
  ]) {
    assert.ok(html.includes('business-profile-verification'), `${label} missing verification meta`);
    assert.ok(html.includes('trustedTypes.createPolicy'), `${label} missing Trusted Types`);
    assert.ok(!/stripe/i.test(html), `${label} must NOT mention Stripe`);
    assertValidInlineScripts(html, label, nonce);
  }

  // Sitemap & AODE invariants
  assert.equal(sitemapHelpers.MARKETING_PAGES.length, 7);
  const hubPaths = new Set(sitemapHelpers.TOOL_HUB_PAGES.map((p) => p.path));
  assert.ok(hubPaths.has('/install/github-action'));
  assert.ok(hubPaths.has('/vs/zeusai.pro-vs-openai.com'));
  const dist = aode.collectDistributionUrls();
  assert.ok(dist.some((u) => u.endsWith('/feed/ai-readiness.xml')));
  assert.ok(dist.some((u) => u.endsWith('/install/github-action')));
  assert.ok(dist.some((u) => u.includes('/vs/openai.com-vs-anthropic.com')));
});
