'use strict';

process.env.NODE_ENV = 'test';
process.env.DISABLE_SELF_MUTATION = '1';
process.env.ZEUS_STATE_DIR = require('os').tmpdir();
process.env.SNM_STATE_DIR = require('os').tmpdir();
process.env.COMMERCIAL_DB_PATH = require('path').join(require('os').tmpdir(), `zeus-acad-perf-${Date.now()}.sqlite`);
process.env.WITNESS_DB = require('path').join(require('os').tmpdir(), `zeus-acad-wit-${Date.now()}.sqlite`);

const test = require('node:test');
const assert = require('node:assert/strict');

test('Witness routes accept acad_*, thesis_*, exec_* IDs and render rich non-empty UI with nav', () => {
  const academy = require('../backend/modules/academy');
  const witnessRoutes = require('../modules/witness/routes');
  const witnessRender = require('../modules/witness/render');
  const witnessContracts = require('../modules/witness/contracts');

  const issued = academy.issueCertificate({
    user_email: 'tester@zeusai.pro',
    campus: 'crypto-trading-fundamentals',
    lesson: 'ctf-01: Order Books, Liquidity Depth & Slippage Math',
    content: 'test cert body',
  });
  assert.ok(issued && issued.id && issued.id.startsWith('acad_'));

  let status = 0;
  let body = '';
  const fakeRes = {
    writeHead(s) { status = s; },
    end(b) { body = String(b || ''); },
  };
  const handled = witnessRoutes.handleSite({ method: 'GET' }, fakeRes, `/witness/${issued.id}`);
  assert.equal(handled, true);
  assert.equal(status, 200);
  assert.ok(body.includes('Academy Certificate'));
  assert.ok(body.includes('<header class="top">'));
  assert.ok(!body.includes('undefined — Witness'));
  assert.ok(!body.includes('Clicks: . Impressions: .'));

  const certRec = witnessContracts.getWitness(issued.id);
  const listHtml = witnessRender.renderHTML([certRec]);
  assert.ok(listHtml.includes('Ed25519 Public Witness Ledger'));
  assert.ok(listHtml.includes(`/witness/${issued.id}`));
  assert.ok(!listHtml.includes('Clicks: . Impressions: .'));
});

test('Academy paywall blocks paid lessons for free tier & serves campus-specific content', () => {
  const academy = require('../backend/modules/academy');
  assert.equal(academy.isAuthorizedForCampus(null, 'crypto-trading-fundamentals'), false);
  assert.equal(academy.isAuthorizedForCampus({ status: 'active', tier: 'free', amount_usd: 0 }, 'crypto-trading-fundamentals'), false);
  assert.equal(academy.isAuthorizedForCampus({ status: 'active', tier: 'starter', amount_usd: 29 }, 'crypto-trading-fundamentals'), true);
  assert.equal(academy.isAuthorizedForCampus({ status: 'active', tier: 'starter', amount_usd: 29 }, 'defi-onchain-analysis'), false);
  assert.equal(academy.isAuthorizedForCampus({ status: 'active', tier: 'pro', amount_usd: 99 }, 'defi-onchain-analysis'), true);
  assert.equal(academy.isAuthorizedForCampus({ status: 'active', tier: 'enterprise', amount_usd: 299 }, 'defi-onchain-analysis'), true);

  const defiLesson = academy.getFullSignedLesson('defi-onchain-analysis', 'doa-01', { authorized: false });
  assert.equal(defiLesson.ok, true);
  assert.ok(defiLesson.markdown.includes('impermanentLossPct'));
  assert.ok(defiLesson.markdown.includes('mempool.space'));

  const aiLesson = academy.getFullSignedLesson('ai-automation-business', 'aab-01', { authorized: false });
  assert.equal(aiLesson.ok, true);
  assert.ok(aiLesson.markdown.includes('selectModelTier'));

  const lockedLesson = academy.getFullSignedLesson('defi-onchain-analysis', 'doa-02', { authorized: false });
  assert.equal(lockedLesson.ok, false);
  assert.equal(lockedLesson.status, 403);
});

test('/academy page compiles clean JS with Markdown renderer & zero raw /witness.json trap', () => {
  const { renderAcademyPageHtml } = require('../src/site/academy-page');
  const html = renderAcademyPageHtml('testNonce123');
  assert.ok(html.includes('function renderMarkdownHtml'));
  assert.ok(!html.includes('>Yes, at /witness.json<'));
  const scripts = [...html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)]
    .filter((m) => !/application\/ld\+json/i.test(m[0]))
    .map((m) => m[1]);
  assert.ok(scripts.length >= 1);
  for (const s of scripts) {
    assert.doesNotThrow(() => new Function(s), 'academy inline JS must parse cleanly');
  }
});

test('/embed/ai-checker.js has zero innerHTML (TrustedHTML CSP safe) and compiles cleanly', () => {
  const partners = require('../src/site/partners-widget-page');
  const js = partners.buildEmbedAiCheckerJs();
  assert.ok(!js.includes('.innerHTML'), 'embed widget must never use .innerHTML under Trusted Types CSP');
  assert.doesNotThrow(() => new Function(js), 'embed widget JS must parse cleanly');
});

test('Homepage, Trust, Cert, Ledger, Legal & /audit redirect fixes are live in renderers', () => {
  const shell = require('../src/site/v2/shell');
  const home = shell.getHtml('/', { nonce: 'nHome' });
  assert.ok(!home.includes('phBar.innerHTML'), 'PH25 banner must not assign innerHTML');
  assert.ok(!home.includes('hxOut.innerHTML'), 'Hero X-Ray must not assign innerHTML');
  assert.ok(!home.includes('bar.innerHTML = \'<div style="font-weight:800;margin-bottom:4px'), 'SSCR bar must not assign innerHTML');
  assert.ok(!home.includes('href="/witness.json">Signed delivery'), 'Product trust badges must link to /witness UI, not raw JSON');
  assert.ok(home.includes('href="/witness">/witness</a>'));

  const trust = shell.getHtml('/trust', { nonce: 'nTrust' });
  assert.ok(trust.includes('<button type="button" class="btn btn-ghost btc-addr"'));

  const certMod = require('../src/site/ai-certification-and-xray');
  const certHtml = certMod.renderCertificateHtml('openai.com', { host: 'openai.com', score: 83, passedCount: 10, checksTotal: 12, checks: [] }, 'nCert');
  assert.ok(!certHtml.includes('🛡️ View Ed25519 Signed Certificate →'), 'Cert page must not link back to itself');

  const scoreRender = require('../modules/score/render');
  const ledgerHtml = scoreRender.ledgerPage([], 2);
  assert.ok(ledgerHtml.includes('<header class="top">'));
  assert.ok(ledgerHtml.includes('Public Verifiable Delivery Ledger'));

  const b2b = require('../src/site/enterprise-b2b-and-embed');
  const dpa = b2b.renderLegalPageHtml('dpa');
  assert.ok(dpa.includes('<header class="top">'));
});

test('/install/mcp, /install/github-action, /vs, /seo, /press, /report & /api-explorer zero-raw-JSON perfection', () => {
  const mcpPage = require('../src/site/mcp-install-page').renderMcpInstallHtml('nMcp');
  assert.ok(!mcpPage.includes('registry.modelcontextprotocol.io/v0/servers'), 'must not link to raw external JSON API');
  assert.ok(mcpPage.includes('data-run-mcp-tool='), 'every MCP tool card must be interactively runnable');
  assert.ok(mcpPage.includes('Services &amp; Bundles'));
  assert.ok(mcpPage.includes('btn.dataset.origLabel'));
  const mcpScripts = [...mcpPage.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)]
    .filter((m) => !/application\/ld\+json/i.test(m[0]))
    .map((m) => m[1]);
  for (const s of mcpScripts) assert.doesNotThrow(() => new Function(s));

  const ghPage = require('../src/site/github-action-install-page').renderGithubActionInstallHtml('nGh');
  assert.ok(ghPage.includes('Services &amp; Bundles'));
  assert.ok(ghPage.includes('badgeLiveStatus'));
  assert.ok(ghPage.includes('btn.dataset.origLabel'));
  const ghScripts = [...ghPage.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)]
    .filter((m) => !/application\/ld\+json/i.test(m[0]))
    .map((m) => m[1]);
  for (const s of ghScripts) assert.doesNotThrow(() => new Function(s));

  const arsp = require('../backend/modules/autonomous-research-syndicator');
  const pressHtml = arsp.renderPressStudyHtml('nPress');
  assert.ok(!pressHtml.includes('href="/api/research/latest-study"'), 'press nav must not dump raw JSON tab');

  const seoHtml = require('../src/site/v2/seo-surface').pageSeo();
  assert.ok(!seoHtml.includes('href="/llms-full.txt" data-allow-raw="1"'));
  assert.ok(!seoHtml.includes('href="/api/seo/status" data-allow-raw="1"'));

  const comm = require('../backend/modules/commercial-layer');
  const rep = comm.latestReport();
  assert.ok(rep && rep.ok && rep.signature && !rep.payload.signError, 'weekly report must sign cleanly with Ed25519 and zero signError leak');

  const shell = require('../src/site/v2/shell');
  const expHtml = shell.getHtml('/api-explorer', { nonce: 'nExp' });
  assert.ok(expHtml.includes('id="apiExplorePath" value="/api/health"'));

  const certHtml = require('../src/site/ai-certification-and-xray').renderCertificateHtml('openai.com', { host: 'openai.com', score: 83, passedCount: 10, checksTotal: 12, checks: [] }, 'nCert2');
  assert.ok(!certHtml.includes('href="/cert/openai.com"'), 'cert page must contain zero self-links');
});


test('Academy page shows AI-readiness certification track, Whop CTA and honest FAQ', () => {
  const { renderAcademyPageHtml } = require('../src/site/academy-page');
  const html = renderAcademyPageHtml('testNonceAcademyCert');
  assert.ok(html.includes('AI-Readiness Certification'));
  assert.ok(html.includes('Proof-of-Fix'));
  assert.ok(html.includes('whop.com/curious-minds-hub-15e8'));
  assert.ok(html.includes('Academy FAQ'));
  assert.ok(html.includes('No income is promised'));
  assert.ok(!html.includes('guaranteed income'));
});
