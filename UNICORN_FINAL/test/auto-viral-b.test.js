'use strict';

/**
 * Auto-viral PR-B: Citation Theft Alert (measured vs not-measured
 * honesty), Scan My Competitor credit (idempotent entitlement),
 * agent-to-agent referral (_meta.referral in MCP, 20%/10%, ledger
 * idempotent). No spam, no auto-posting, no fabricated citations.
 */

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');

process.env.NODE_ENV = 'test';
process.env.DISABLE_SELF_MUTATION = '1';
if (!process.env.SNM_STATE_DIR) {
  process.env.SNM_STATE_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'av-state-'));
}

const ROOT = path.join(__dirname, '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const av = require('../src/commerce/auto-viral');

const own = { host: 'mine.com', score: 61, scannedAt: '2026-12-19T00:00:00Z', detectedGaps: [{ issue: 'Missing /llms.txt' }] };
const rival = { host: 'rival.com', score: 88, scannedAt: '2026-12-19T00:00:00Z', detectedGaps: [] };

test('citation alert: without measured evidence, citations are not measured', () => {
  const alert = av.citationTheftAlert({ domain: 'mine.com', competitor: 'rival.com', own, rival });
  assert.equal(alert.measured, false);
  assert.equal(alert.citationStatus, 'not measured');
  assert.equal(alert.readinessGap, 27);
  assert.match(alert.headline, /Citation risk alert/);
  assert.match(alert.honesty, /NOT measured/);
  assert.ok(!/was cited/.test(alert.headline), 'never claims a citation without evidence');
  assert.match(alert.shareUrl, /\/citation-alert\/mine\.com-vs-rival\.com$/);
  for (const k of ['x', 'linkedin', 'whatsapp', 'telegram', 'email']) {
    assert.ok(alert.shareLinks[k].startsWith('https://') || alert.shareLinks[k].startsWith('mailto:'));
  }
  const lines = av.citationAlertLines(alert).join('\n');
  assert.match(lines, /Citation status: \*\*not measured\*\*/);
  assert.match(lines, /nothing is auto-posted/);
  const html = av.renderCitationAlertHtml(alert);
  assert.match(html, /not measured/);
  // unscanned sides stay unmeasured, gap unknown
  const bare = av.citationTheftAlert({ domain: 'mine.com', competitor: 'rival.com' });
  assert.equal(bare.own.score, null);
  assert.equal(bare.readinessGap, null);
  assert.equal(av.citationTheftAlert({ domain: 'bad', competitor: 'rival.com' }), null);
});

test('citation alert: measured evidence is claimed with engine/query/date', () => {
  const alert = av.citationTheftAlert({
    domain: 'mine.com', competitor: 'rival.com', own, rival,
    citations: [
      { engine: 'Perplexity', query: 'best widget', citedDomain: 'rival.com', at: '2026-12-20', evidenceUrl: 'https://example.org/proof' },
      { engine: 'ChatGPT', query: 'best widget', citedDomain: 'other.com', at: '2026-12-20' },
      { engine: '', query: 'x', citedDomain: 'rival.com', at: '2026-12-20' },
    ],
  });
  assert.equal(alert.measured, true);
  assert.equal(alert.citations.length, 1, 'only complete evidence for this competitor counts');
  assert.match(alert.headline, /Citation Theft Alert: rival\.com was cited instead of mine\.com/);
  assert.match(av.citationAlertLines(alert).join('\n'), /Measured citation: Perplexity/);
});

test('competitor credit: idempotent per order, redeem once, founding-assisted label', () => {
  const ledger = [];
  const first = av.createCompetitorCredit(ledger, {
    orderId: 'ord_1', serviceId: 'instant-website-audit', domain: 'mine.com',
  });
  assert.equal(first.ok, true);
  assert.match(first.entitlement.status, /founding-assisted: pending order verification/);
  const again = av.createCompetitorCredit(ledger, {
    orderId: 'ord_1', serviceId: 'instant-website-audit', domain: 'mine.com',
  });
  assert.equal(again.duplicate, true);
  assert.equal(ledger.length, 1, 'replay never mints a second credit');
  const redeemed = av.redeemCompetitorCredit(ledger, first.entitlement.entitlementId, 'rival.com');
  assert.equal(redeemed.ok, true);
  assert.match(redeemed.entitlement.duelUrl, /\/vs\/mine\.com-vs-rival\.com$/);
  assert.equal(av.redeemCompetitorCredit(ledger, first.entitlement.entitlementId, 'rival.com').duplicate, true);
  assert.equal(av.redeemCompetitorCredit(ledger, first.entitlement.entitlementId, 'other.com').reason, 'already_redeemed');
  assert.equal(av.createCompetitorCredit([], { domain: 'mine.com' }).ok, false);
  const lines = av.competitorCreditLines({
    orderId: 'ord_2', serviceId: 'instant-citation-monitor-starter',
    domain: 'mine.com', competitor: 'rival.com',
  }).join('\n');
  assert.match(lines, /Scan My Competitor \(free credit included\)/);
  assert.match(lines, /never messages the competitor/);
});

test('agent referral: stable code, honest terms, ledger redemption idempotent', () => {
  assert.equal(av.AGENT_REFERRAL_TERMS.commissionPct, 20);
  assert.equal(av.AGENT_REFERRAL_TERMS.buyerDiscountPct, 10);
  assert.equal(av.agentReferralCode('agent-42'), av.agentReferralCode('agent-42'));
  assert.notEqual(av.agentReferralCode('agent-42'), av.agentReferralCode('agent-43'));
  assert.equal(av.agentReferralCode(''), 'AGENT-MCP');
  const meta = av.agentReferralMeta({ agentId: 'agent-42' });
  assert.match(meta.link, /\?ref=AGENT-/);
  assert.match(meta.terms, /Earn 20% referral commission \(buyer gets 10% off; BTC payouts are manual\)/);

  const referral = require('../src/commerce/referral-engine-real');
  if (typeof referral._resetForTests === 'function') referral._resetForTests();
  const r1 = av.recordAgentReferralCommission(referral, {
    agentId: 'agent-42', orderId: 'ord_agent_1', amountUsd: 100, referredEmail: 'buyer@example.com',
  });
  assert.equal(r1.ok, true);
  assert.equal(r1.payoutUsd, 20);
  const r2 = av.recordAgentReferralCommission(referral, {
    agentId: 'agent-42', orderId: 'ord_agent_1', amountUsd: 100, referredEmail: 'buyer@example.com',
  });
  assert.equal(r2.ok, true);
  assert.equal(r2.duplicate, true, 'same order never pays commission twice');
});

test('MCP: initialize + tools/call carry _meta.referral; stale 10%/10% gone', async () => {
  const mesh = require('../backend/modules/universal-mcp-a2a-mesh');
  const init = await mesh.handleJsonRpc({ jsonrpc: '2.0', id: 1, method: 'initialize', params: {} });
  const initMeta = init.body.result._meta.referral;
  assert.equal(initMeta.commissionPct, 20);
  assert.equal(initMeta.buyerDiscountPct, 10);
  const call = await mesh.handleJsonRpc({
    jsonrpc: '2.0', id: 2, method: 'tools/call',
    params: { name: 'zeus_list_autonomous_services', arguments: { query: 'audit', agentId: 'agent-42' } },
  });
  const meta = call.body.result._meta.referral;
  assert.equal(meta.code, av.agentReferralCode('agent-42'));
  assert.match(meta.terms, /20%/);
  const src = read('backend/modules/universal-mcp-a2a-mesh/index.js');
  assert.ok(!src.includes('10%/10%'), 'no stale referral rate in MCP mesh');
  const openapi = mesh.getUnifiedOpenApi31();
  for (const p of ['/witness/certificate/verify', '/score-drops.json',
    '/embed/agency-leaderboard.json', '/citation-alert/{domain}-vs-{competitor}',
    '/api/scan-my-competitor', '/.well-known/auto-viral.json']) {
    assert.ok(openapi.paths[p], 'OpenAPI must document ' + p);
  }
  const card = mesh.getAgentCard();
  assert.match(card.endpoints.certificateVerify, /witness\/certificate\/verify$/);
  assert.ok(card.endpoints.autoViralDiscovery);
});

test('deliverables: citation alert + competitor credit + agency leaderboard lines', () => {
  const money = require('../src/commerce/money-services');
  const citation = money.citationReport('instant-citation-monitor-starter',
    ['domain: mine.com', 'competitors: rival.com', 'trackedQueries: best widget'],
    { id: 'ord_cit_1' },
    { audits: { 'mine.com': own, 'rival.com': rival } });
  assert.match(citation, /Citation Theft Alert \(shareable artifact\)/);
  assert.match(citation, /Citation status: \*\*not measured\*\*/);
  assert.match(citation, /Scan My Competitor \(free credit included\)/);
  assert.match(citation, /\/vs\/mine\.com-vs-rival\.com/);
  const agency = money.agencyBundle('instant-agency-audit-5',
    ['agencyName: Acme SEO', 'brandColor: #ff0000', 'clientDomains: mine.com, unscanned.com'],
    { id: 'ord_ag_1' },
    { audits: { 'mine.com': own } });
  assert.match(agency, /Agency Leaderboard Widget \(white-label embed\)/);
  assert.match(agency, /embed\/agency-leaderboard\?agency=Acme\+SEO/);
  assert.match(agency, /unscanned\.com: not measured/);
  assert.match(agency, /Scan My Competitor/);
});

test('routes + discovery + llms-full/autonomous-services wiring', async () => {
  const call = async (url, method = 'GET', bodyObj = null) => {
    let status = 0;
    let body = '';
    const req = { url, method, headers: {} };
    if (bodyObj) req.body = bodyObj;
    const res = {
      statusCode: 0,
      setHeader: () => {},
      writeHead: (c) => { status = c; res.statusCode = c; },
      end: (b) => { body = String(b || ''); },
    };
    const handled = await av.handle(req, res);
    return { handled, status, body };
  };
  const alert = await call('/citation-alert/mine.com-vs-rival.com?format=json');
  assert.equal(alert.handled, true);
  const parsed = JSON.parse(alert.body);
  assert.equal(parsed.citationStatus, 'not measured');
  assert.equal(parsed.measured, false);
  const page = await call('/scan-my-competitor');
  assert.match(page.body, /free with a paid audit/);
  const intake = await call('/api/scan-my-competitor', 'POST',
    { orderId: 'ord_route_1', domain: 'mine.com', competitor: 'rival.com' });
  const intakeJson = JSON.parse(intake.body);
  assert.equal(intakeJson.ok, true);
  assert.match(intakeJson.entitlement.status, /founding-assisted/);
  const replay = await call('/api/scan-my-competitor', 'POST',
    { orderId: 'ord_route_1', domain: 'mine.com', competitor: 'rival.com' });
  assert.equal(JSON.parse(replay.body).duplicate, true);
  const disc = JSON.parse((await call('/.well-known/auto-viral.json')).body);
  assert.ok(disc.surfaces.citationTheftAlert);
  assert.ok(disc.surfaces.scanMyCompetitor);
  assert.equal(disc.surfaces.agentReferral.commissionPct, 20);

  const sags = require('../backend/modules/seo-aeo-geo-singularity');
  const full = sags.buildLlmsFullTxt();
  for (const needle of ['/citation-alert/', '/scan-my-competitor', '_meta.referral',
    '/witness/certificate/verify', '/score-drops', '/agency-leaderboard']) {
    assert.ok(full.includes(needle), 'llms-full.txt must include ' + needle);
  }
  const sov = read('src/site/sovereign-extensions.js');
  for (const needle of ['/citation-alert/', '/scan-my-competitor', '_meta.referral']) {
    assert.ok(sov.includes(needle), 'llms.txt must include ' + needle);
  }
  const seo = require('../src/seo/sitemap-helpers');
  assert.ok(seo.toolsUrlset('https://zeusai.pro')
    .includes('https://zeusai.pro/scan-my-competitor</loc>'));
  const touched = read('src/commerce/auto-viral.js');
  assert.ok(!/auto-?post.*enable|socialMediaViralizer\s*\.\s*(start|enable|arm)/i.test(touched));
});
