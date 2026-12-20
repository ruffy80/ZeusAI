'use strict';

/**
 * Auto-viral PR-A: AI-Readiness Certificate (Ed25519, 90-day expiry,
 * public verify), Score Drop feed (persisted history only), Agency
 * Leaderboard Widget (white-label, persisted scores only).
 * Honesty gates: no scan -> unsigned template; no history -> empty
 * feed; unscanned client -> "not measured". No auto-posting.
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

const scan = {
  host: 'example.com', status: 'scanned', score: 83,
  passedCount: 10, checksTotal: 12, scannedAt: '2026-12-20T00:00:00.000Z',
};

test('certificate: signed only from a real scan; verify ok; tamper fails', () => {
  const cert = av.issueCertificate(scan);
  assert.ok(cert && cert.issued);
  assert.equal(cert.protocol, 'ZAIC/1.0');
  assert.equal(cert.algorithm, 'Ed25519');
  assert.equal(cert.score, 83);
  assert.equal(cert.tier, 'GOLD');
  assert.equal(cert.expiresAt, '2027-03-20T00:00:00.000Z'); // scan + 90 days
  const ok = av.verifyCertificate(cert, { now: '2026-12-21T00:00:00.000Z' });
  assert.equal(ok.ok, true);
  assert.equal(ok.domain, 'example.com');
  // wrapped form also verifies
  assert.equal(av.verifyCertificate({ certificate: cert }, { now: '2026-12-21T00:00:00.000Z' }).ok, true);
  const tampered = JSON.parse(JSON.stringify(cert));
  tampered.payload.score = 100;
  const bad = av.verifyCertificate(tampered, { now: '2026-12-21T00:00:00.000Z' });
  assert.equal(bad.ok, false);
  assert.equal(bad.reason, 'bad_signature');
  assert.equal(av.verifyCertificate(null).reason, 'missing_certificate');
  assert.equal(av.verifyCertificate({ payload: { type: 'x' } }).reason, 'wrong_type');
});

test('certificate: expiry after 90 days reports expired + rescan, signature still valid', () => {
  const cert = av.issueCertificate(scan);
  const res = av.verifyCertificate(cert, { now: '2027-03-21T00:00:00.000Z' });
  assert.equal(res.ok, false);
  assert.equal(res.reason, 'expired');
  assert.equal(res.signatureValid, true);
  assert.match(res.rescanUrl, /ai-readiness-audit/);
});

test('certificate: no scan -> no signature, unsigned not-yet-issued template', () => {
  assert.equal(av.issueCertificate(null), null);
  assert.equal(av.issueCertificate({}), null);
  assert.equal(av.issueCertificate({ host: 'example.com', status: 'queued', score: null }), null);
  assert.equal(av.issueCertificate({ host: 'example.com', score: 'high' }), null);
  const t = av.certificateTemplate('example.com');
  assert.equal(t.issued, false);
  assert.equal(t.score, null);
  assert.equal(t.signature, null);
  assert.match(t.message, /not yet issued/);
  assert.match(av.certificateTemplateLines('example.com').join('\n'), /not yet issued/);
  assert.match(av.certificateEmbedSnippet('example.com'), /\/cert\/example\.com/);
  const docs = av.certificateVerifyDocs();
  assert.equal(docs.method, 'POST');
  assert.match(docs.verifyUrl, /\/witness\/certificate\/verify$/);
});

test('ZAIC payload delegates: real scan signed, missing scan unsigned', () => {
  const zaic = require('../src/site/ai-certification-and-xray');
  const cert = zaic.buildSignedCertificatePayload('example.com', scan);
  assert.equal(cert.ok, true);
  assert.equal(cert.protocol, 'ZAIC/1.0');
  assert.equal(cert.algorithm, 'Ed25519');
  assert.equal(cert.sha256.length, 64);
  assert.ok(cert.expiresAt);
  const none = zaic.buildSignedCertificatePayload('never-scanned.example', null);
  assert.equal(none.issued, false);
  assert.equal(none.score, null);
  assert.equal(none.signature, null);
  const html = zaic.renderCertificateHtml('never-scanned.example', null, 'n1');
  assert.match(html, /not yet issued/);
  assert.ok(!html.includes('0/100'), 'no fabricated 0 score');
  const issuedHtml = zaic.renderCertificateHtml('example.com', scan, 'n1');
  assert.match(issuedHtml, /83\/100/);
  assert.match(issuedHtml, /Expires:/);
  assert.match(issuedHtml, /witness\/certificate\/verify/);
});

test('score drops: only consecutive dated history points at/above threshold', () => {
  const entries = [
    { host: 'a.com', status: 'scanned', history: [
      { at: '2026-12-01T00:00:00Z', score: 90 },
      { at: '2026-12-08T00:00:00Z', score: 78 },
      { at: '2026-12-15T00:00:00Z', score: 80 },
    ] },
    { host: 'b.com', status: 'scanned', history: [
      { at: '2026-12-01T00:00:00Z', score: 70 },
      { at: '2026-12-08T00:00:00Z', score: 66 },
    ] },
    { host: 'c.com', status: 'queued', history: [
      { at: '2026-12-01T00:00:00Z', score: 90 },
      { at: '2026-12-08T00:00:00Z', score: 10 },
    ] },
    { host: 'd.com', status: 'scanned', history: [{ score: 5 }] },
  ];
  const drops = av.scoreDrops(entries);
  assert.equal(drops.length, 1);
  assert.equal(drops[0].host, 'a.com');
  assert.equal(drops[0].delta, -12);
  assert.equal(drops[0].verified, true);
  const feed = av.scoreDropFeed([]);
  assert.equal(feed.empty, true);
  assert.equal(feed.count, 0);
  assert.match(av.renderScoreDropsHtml([]), /No verified score drops yet/);
  const rss = av.renderScoreDropsRss(entries);
  assert.match(rss, /a\.com AI-readiness score dropped 12 pts/);
  assert.ok(!rss.includes('c.com'), 'queued domains never enter the feed');
});

test('agency leaderboard: real scores sorted, unscanned not measured, empty honest', () => {
  const entries = [
    { host: 'low.com', status: 'scanned', score: 55, scannedAt: '2026-12-19T00:00:00Z' },
    { host: 'high.com', status: 'scanned', score: 92, scannedAt: '2026-12-19T00:00:00Z' },
  ];
  const board = av.agencyLeaderboard(entries, {
    agency: 'Acme <SEO>', color: '#ff0000',
    domains: ['low.com', 'high.com', 'unscanned.com'],
  });
  assert.equal(board.agency, 'Acme <SEO>');
  assert.equal(board.entries[0].host, 'high.com');
  assert.equal(board.entries[0].rank, 1);
  assert.equal(board.entries[2].host, 'unscanned.com');
  assert.equal(board.entries[2].score, null);
  assert.equal(board.entries[2].status, 'not measured');
  const html = av.renderAgencyLeaderboardHtml(entries, { agency: 'Acme <SEO>', domains: ['high.com'] });
  assert.ok(html.includes('Acme &lt;SEO&gt;'), 'agency name escaped');
  assert.match(html, /92\/100/);
  const empty = av.agencyLeaderboard([], { domains: ['x.com'] });
  assert.equal(empty.empty, true);
  assert.match(av.renderAgencyLeaderboardHtml([], {}), /No measured client scores yet/);
  assert.match(av.leaderboardEmbedSnippet({ agency: 'Acme', domains: ['high.com'] }),
    /embed\/agency-leaderboard\?agency=Acme&domains=high\.com/);
});

test('routes: verify docs, score-drops json/rss, leaderboard embed, discovery', async () => {
  const call = async (url, method = 'GET', bodyObj = null) => {
    let status = 0;
    const headers = {};
    let body = '';
    const req = { url, method, headers: {} };
    if (bodyObj) req.body = bodyObj;
    const res = {
      statusCode: 0,
      setHeader: (k, v) => { headers[k.toLowerCase()] = v; },
      writeHead: (c, h) => {
        status = c; res.statusCode = c;
        for (const [k, v] of Object.entries(h || {})) headers[k.toLowerCase()] = v;
      },
      end: (b) => { body = String(b || ''); },
    };
    const handled = await av.handle(req, res);
    return { handled, status, headers, body };
  };
  const docs = await call('/witness/certificate/verify');
  assert.equal(docs.handled, true);
  assert.equal(JSON.parse(docs.body).protocol, 'ZAIC/1.0');
  const cert = av.issueCertificate(Object.assign({}, scan, { scannedAt: new Date().toISOString() }));
  const verified = await call('/witness/certificate/verify', 'POST', cert);
  assert.equal(JSON.parse(verified.body).ok, true);
  const feed = await call('/score-drops.json');
  assert.equal(JSON.parse(feed.body).protocol, 'SDF/1.0');
  const rss = await call('/score-drops.xml');
  assert.match(rss.headers['content-type'], /rss/);
  const board = await call('/embed/agency-leaderboard?agency=Acme&domains=unscanned.example');
  assert.match(board.body, /Acme/);
  assert.match(board.body, /not measured/);
  const disc = await call('/.well-known/auto-viral.json');
  assert.ok(JSON.parse(disc.body).surfaces.aiReadinessCertificate);
  assert.equal((await call('/unrelated')).handled, false);
});

test('wiring: sovereign delegate, llms, sitemap, badges, audit report, witness routes', () => {
  const sov = read('src/site/sovereign-extensions.js');
  assert.match(sov, /require\('\.\.\/commerce\/auto-viral'\)\.handle/);
  for (const needle of ['/witness/certificate/verify', '/score-drops', '/agency-leaderboard', '/.well-known/auto-viral.json']) {
    assert.ok(sov.includes(needle), 'llms/sovereign must mention ' + needle);
  }
  const seo = require('../src/seo/sitemap-helpers');
  const xml = seo.toolsUrlset('https://zeusai.pro');
  for (const p of ['/certificate', '/score-drops', '/agency-leaderboard']) {
    assert.ok(xml.includes('https://zeusai.pro' + p + '</loc>'), 'sitemap-tools must include ' + p);
  }
  const badges = require('../src/site/backlink-magnet-hub').renderBadgeStudioHtml('n1');
  assert.match(badges, /AI-Readiness Certificate \(ZAIC\/1\.0/);
  assert.match(badges, /Agency Leaderboard Widget/);
  assert.match(badges, /Score Drop Feed/);
  const hub = require('../src/site/revenue-tools-hub');
  const out = hub.renderPublicAuditReportHtml('example.com', {
    score: 82, passedCount: 10, checksTotal: 12, detectedGaps: [],
    scannedAt: '2026-12-20T00:00:00.000Z',
  }, 'testNonce1');
  for (const href of ['/cert/example.com', '/score-drops', '/agency-leaderboard']) {
    assert.ok(out.html.includes('href="' + href + '"'), 'audit report must link ' + href);
  }
  for (const rel of ['modules/witness/routes.js', 'backend/modules/witness/routes.js']) {
    assert.match(read(rel), /witness\/certificate\/verify/, rel + ' must route cert verify');
  }
  const touched = read('src/commerce/auto-viral.js');
  assert.ok(!/auto-?post.*enable|socialMediaViralizer\s*\.\s*(start|enable|arm)/i.test(touched));
});
