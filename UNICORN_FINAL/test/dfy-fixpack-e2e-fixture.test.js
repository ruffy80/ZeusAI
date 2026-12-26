'use strict';

/**
 * WP-063 PR C — Fix Pack Autopilot end-to-end acceptance fixture.
 *
 * Proves the whole chain with zero operator steps, using only real
 * code paths:
 *
 *   fixture paid-order receipt (unicorn:ai-fix-pack)
 *     -> dfy-automation.enrollFromReceipt (enrollment + deploy bundle,
 *        baseline from the ACME audit the real scanner persisted)
 *     -> bundle artefacts installed onto a local fixture site
 *        (a static site served over HTTP from a webroot; the JSON-LD
 *        snippet is pasted into the homepage <head> exactly as the
 *        bundle's DEPLOY.md instructs)
 *     -> install signal through the real HTTP handler
 *        (dfy-automation.handleInstallSignalHttp, POST /dfy/installed,
 *        with the real per-enrollment token taken from the generated
 *        deploy.sh) -> awaiting_install -> watching + the handler's own
 *        targeted runDue re-scan
 *     -> the re-scan measures the gap flip on the installed site
 *        (autonomous-client-magnet's real teaser checks over the served
 *        page, via its NODE_ENV=test dryRunHtml seam — the seam exists
 *        because the scanner's SSRF guard rightly refuses to fetch a
 *        local fixture over the public internet)
 *     -> proof-of-fix.issueReceipt signs an Ed25519 receipt
 *     -> proof-of-fix.verifyReceipt — the verifier behind the public
 *        POST /witness/proof-of-fix/verify — accepts it, and rejects a
 *        tampered copy.
 *
 * Negative paths asserted on a second fixture order: no signal -> no
 * early transition; wrong token -> 401 and nothing recorded; a signal
 * followed by a re-scan of the UNCHANGED site -> no flip, no receipt,
 * never marked verified. The signal alone never fixes anything.
 *
 * deploy.sh itself is not executed against the fixture: its live
 * verification curls the buyer's public https URLs, which a local
 * fixture cannot satisfy — so, as scoped in issue #1283 PR C, the
 * signal is delivered through the real HTTP handler with the real
 * derived token instead.
 */

const assert = require('assert');
const fs = require('fs');
const http = require('http');
const os = require('os');
const path = require('path');
const { EventEmitter } = require('events');

// Hermetic stores, set before the modules under test are required.
process.env.DFY_WATCHER_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'dfywatch-e2e-'));
process.env.ACME_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'acme-e2e-'));

const magnet = require('../backend/modules/autonomous-client-magnet');
const dfy = require('../src/commerce/dfy-automation');
const pof = require('../src/commerce/proof-of-fix');

const SERVICE_ID = 'unicorn:ai-fix-pack';
const GAP_ID = 'structured_jsonld';

// A minimal but otherwise healthy homepage: title, meta description,
// one H1 and a canonical are all present; the ONLY measured gap is the
// missing Schema.org JSON-LD — the gap the Fix Pack bundle fixes.
function beforeHtml(domain) {
  return [
    '<!doctype html>',
    '<html lang="en"><head>',
    '<meta charset="utf-8">',
    '<title>Fixture Bakery — Fresh Bread Baked Daily</title>',
    '<meta name="description" content="Fixture Bakery bakes fresh bread and pastries every morning in the old town centre.">',
    '<link rel="canonical" href="https://' + domain + '/">',
    '</head><body>',
    '<h1>Fixture Bakery</h1>',
    '<p>Fresh bread daily.</p>',
    '</body></html>',
    '',
  ].join('\n');
}

function startSite(webroot) {
  const server = http.createServer((req, res) => {
    const urlPath = String(req.url || '/').split('?')[0];
    const rel = urlPath === '/' ? 'index.html' : urlPath.replace(/^\/+/, '');
    const file = path.join(webroot, rel);
    if (!file.startsWith(webroot) || !fs.existsSync(file) || !fs.statSync(file).isFile()) {
      res.writeHead(404, { 'Content-Type': 'text/plain' });
      res.end('not found');
      return;
    }
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(fs.readFileSync(file));
  });
  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => resolve({ server, port: server.address().port }));
  });
}

async function fetchPage(port) {
  const res = await fetch('http://127.0.0.1:' + port + '/');
  assert.strictEqual(res.status, 200, 'fixture site serves its homepage');
  return res.text();
}

function fakeRes() {
  return {
    statusCode: null, headers: {}, body: '', writableEnded: false,
    writeHead(status, headers) { this.statusCode = status; this.headers = headers || {}; return this; },
    end(chunk) { if (chunk) this.body += chunk; this.writableEnded = true; return this; },
  };
}

function fakePostReq(payload, ip) {
  const req = new EventEmitter();
  req.method = 'POST';
  req.headers = { 'content-type': 'application/json' };
  req.socket = { remoteAddress: ip };
  process.nextTick(() => { req.emit('data', Buffer.from(JSON.stringify(payload))); req.emit('end'); });
  return req;
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  // ------------------------------------------------------------------
  // Fixture site #1 — the order that closes end to end.
  // ------------------------------------------------------------------
  const domain = 'wp063fix.example.com';
  const orderId = 'FIXTURE-WP063C-1';
  const webroot = fs.mkdtempSync(path.join(os.tmpdir(), 'wp063c-webroot-'));
  fs.writeFileSync(path.join(webroot, 'index.html'), beforeHtml(domain), 'utf8');
  const site = await startSite(webroot);

  // Watcher deps: the real scanner (over the served page, via its test
  // seam), the real persisted-audit reader, the real receipt signer
  // (wrapped only to capture the issued receipt objects for the verify
  // step — runDue itself keeps just their jtis), and a mail capture
  // (transport is outside the chain under proof; the receipt jti and
  // verify URL in the captured mail are asserted below).
  const issuedReceipts = [];
  const sentMail = [];
  const deps = {
    scan: async (d) => magnet.runProofBeforePayTeaser('https://' + d, { dryRunHtml: await fetchPage(site.port) }),
    getAudit: (d) => magnet.getPersistedAudit(d),
    issueReceipt: (input) => {
      const receipt = pof.issueReceipt(input);
      if (receipt) issuedReceipts.push(receipt);
      return receipt;
    },
    sendMail: async (m) => { sentMail.push(m); return { ok: true, provider: 'fixture-capture' }; },
  };
  const enrollmentOf = (id) => dfy.listEnrollments().find((e) => e.enrollmentId === id);

  // (0) Baseline: the real scanner measures the untouched fixture site
  // and persists the audit enrollFromReceipt will take its baseline
  // from. Exactly one gap: the missing JSON-LD.
  const baselineScan = await deps.scan(domain);
  assert.strictEqual(baselineScan.ok, true, 'baseline scan succeeds');
  assert.deepStrictEqual(baselineScan.detectedGaps.map((g) => g.id), [GAP_ID],
    'baseline scan measures exactly the JSON-LD gap');
  assert.strictEqual(baselineScan.liveScore, 92, 'baseline score is 11/12 checks');
  const persisted = magnet.getPersistedAudit(domain);
  assert.ok(persisted && Array.isArray(persisted.detectedGaps), 'baseline audit persisted by the real scanner');

  // (1) Fixture paid-order receipt -> enrollment + bundle + baseline.
  const enrolled = dfy.enrollFromReceipt({
    id: orderId, customerEmail: 'buyer@wp063fix.example.com',
    inputs: { domain },
  }, SERVICE_ID);
  assert.ok(enrolled, 'Fix Pack fixture order is admitted to the watcher');
  const rec = enrollmentOf(enrolled.enrollmentId);
  assert.strictEqual(rec.status, 'awaiting_install', 'enrollment waits for the customer install');
  assert.deepStrictEqual(rec.baselineGaps, [GAP_ID], 'baseline gaps come from the persisted scanner audit');
  assert.strictEqual(rec.baselineScore, 92, 'baseline score comes from the persisted scanner audit');
  assert.ok(rec.bundleId && rec.bundleWritten === true, 'deploy bundle generated');
  assert.deepStrictEqual(rec.receipts, [], 'no receipts before any measured flip');
  assert.ok(!rec.installSignalledAt, 'no signal recorded yet');

  const bundleDir = path.join(process.env.DFY_WATCHER_DIR, 'bundles', rec.bundleId);
  const manifest = JSON.parse(fs.readFileSync(path.join(bundleDir, 'manifest.json'), 'utf8'));
  assert.deepStrictEqual(manifest.baselineGaps, [GAP_ID], 'bundle manifest carries the measured baseline gap');
  const bundlePaths = manifest.files.map((f) => f.path);
  assert.ok(bundlePaths.includes('snippets/schema-org-jsonld.html'), 'bundle ships the JSON-LD artefact for the measured gap');
  const deployScript = fs.readFileSync(path.join(bundleDir, 'deploy.sh'), 'utf8');
  const tokenMatch = deployScript.match(/token\\":\\"([0-9a-f]{64})/);
  assert.ok(tokenMatch, 'deploy.sh carries the real per-enrollment signal token');
  const token = tokenMatch[1];

  // Negative: no signal -> no early transition. A wrong token through
  // the real HTTP handler is a 401 and records nothing.
  const badRes = fakeRes();
  await dfy.handleInstallSignalHttp(
    fakePostReq({ enrollmentId: rec.enrollmentId, token: 'f'.repeat(64) }, '198.51.100.10'),
    badRes, new URL('https://zeusai.pro/dfy/installed'), { deps, triggerRescan: false });
  assert.strictEqual(badRes.statusCode, 401, 'wrong token rejected by the signal route');
  assert.strictEqual(enrollmentOf(rec.enrollmentId).status, 'awaiting_install',
    'no signal, no transition: still awaiting_install');
  assert.ok(!enrollmentOf(rec.enrollmentId).installSignalledAt, 'rejected signal stamps nothing');

  // (2) Install: the bundle artefacts land on the fixture site — files
  // copied into the webroot, and the JSON-LD snippet pasted into the
  // homepage <head>, the manual placement DEPLOY.md documents.
  for (const f of manifest.files) {
    const src = path.join(bundleDir, f.path);
    const dest = path.join(webroot, f.path);
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.copyFileSync(src, dest);
  }
  const snippet = fs.readFileSync(path.join(webroot, 'snippets/schema-org-jsonld.html'), 'utf8');
  const installedHtml = beforeHtml(domain).replace('</head>', snippet + '</head>');
  fs.writeFileSync(path.join(webroot, 'index.html'), installedHtml, 'utf8');
  const servedAfter = await fetchPage(site.port);
  assert.ok(/application\/ld\+json/.test(servedAfter), 'installed site now serves the JSON-LD artefact');

  // (3) Signal: POST through the real HTTP handler with the real token
  // (what deploy.sh sends after a clean install). The handler itself
  // kicks the targeted re-scan — triggerRescan is left enabled.
  const sigRes = fakeRes();
  await dfy.handleInstallSignalHttp(
    fakePostReq({ enrollmentId: rec.enrollmentId, token }, '198.51.100.11'),
    sigRes, new URL('https://zeusai.pro/dfy/installed'), { deps });
  assert.strictEqual(sigRes.statusCode, 200, 'signal accepted');
  assert.strictEqual(JSON.parse(sigRes.body).ok, true);
  assert.ok(!sigRes.body.includes(token), 'signal response never echoes the token');
  const signalled = enrollmentOf(rec.enrollmentId);
  assert.strictEqual(signalled.status, 'watching', 'signal moves awaiting_install -> watching immediately');
  assert.ok(signalled.installSignalledAt, 'installSignalledAt stamped by the signal');

  // (4) The handler-triggered targeted re-scan measures the flip and
  // the real signer issues the receipt; the enrollment completes.
  let done = null;
  for (let i = 0; i < 150; i++) {
    done = enrollmentOf(rec.enrollmentId);
    if (done.receipts.length >= 1) break;
    await sleep(100);
  }
  assert.strictEqual(done.receipts.length, 1, 'exactly one receipt issued, for the one measured gap');
  assert.deepStrictEqual(done.verifiedGaps, [GAP_ID], 'the JSON-LD gap is verified closed');
  assert.strictEqual(done.status, 'verified', 'enrollment completes: every baseline gap verified closed');
  assert.strictEqual(issuedReceipts.length, 1, 'the signer issued exactly one receipt');
  assert.strictEqual(sentMail.length, 1, 'the buyer notification email fired');
  assert.ok(sentMail[0].text.includes(done.receipts[0]), 'the email carries the issued receipt id');
  assert.ok(sentMail[0].text.includes('https://zeusai.pro/witness/proof-of-fix/verify'),
    'the email carries the public verify URL');

  // (5) Public verification path: proof-of-fix.verifyReceipt — the
  // verifier behind POST /witness/proof-of-fix/verify — accepts the
  // receipt, with the measured before/after scores on it; a tampered
  // copy fails.
  const receipt = issuedReceipts[0];
  assert.strictEqual(receipt.payload.domain, domain);
  assert.strictEqual(receipt.payload.gapId, GAP_ID);
  assert.strictEqual(receipt.payload.orderId, orderId);
  assert.strictEqual(receipt.payload.serviceId, SERVICE_ID);
  assert.strictEqual(receipt.payload.rescanScore, 100, 'receipt carries the measured after-score (12/12)');
  assert.notStrictEqual(receipt.payload.beforeHash, receipt.payload.afterHash,
    'receipt binds differing before/after evidence');
  const verified = pof.verifyReceipt(receipt);
  assert.strictEqual(verified.ok, true, 'issued receipt verifies through the public verifier');
  assert.strictEqual(verified.domain, domain);
  assert.strictEqual(verified.gapId, GAP_ID);
  const tampered = JSON.parse(JSON.stringify(receipt));
  tampered.payload.rescanScore = 41;
  assert.strictEqual(pof.verifyReceipt(tampered).ok, false, 'tampered receipt fails verification');

  // ------------------------------------------------------------------
  // Fixture site #2 — negative chain: signal + re-scan of the
  // UNCHANGED site. No flip is measured, so no receipt may exist and
  // the enrollment must never be marked verified.
  // ------------------------------------------------------------------
  const domain2 = 'wp063neg.example.com';
  const webroot2 = fs.mkdtempSync(path.join(os.tmpdir(), 'wp063c-webroot2-'));
  fs.writeFileSync(path.join(webroot2, 'index.html'), beforeHtml(domain2), 'utf8');
  const site2 = await startSite(webroot2);
  const issued2 = [];
  const deps2 = {
    scan: async (d) => magnet.runProofBeforePayTeaser('https://' + d, { dryRunHtml: await fetchPage(site2.port) }),
    getAudit: (d) => magnet.getPersistedAudit(d),
    issueReceipt: (input) => {
      const r = pof.issueReceipt(input);
      if (r) issued2.push(r);
      return r;
    },
    sendMail: async () => ({ ok: true, provider: 'fixture-capture' }),
  };
  const baseline2 = await deps2.scan(domain2);
  assert.deepStrictEqual(baseline2.detectedGaps.map((g) => g.id), [GAP_ID], 'negative fixture baseline gap measured');
  const enrolled2 = dfy.enrollFromReceipt({
    id: 'FIXTURE-WP063C-2', customerEmail: 'buyer2@wp063neg.example.com',
    inputs: { domain: domain2 },
  }, SERVICE_ID);
  assert.ok(enrolled2, 'negative fixture order admitted');
  assert.strictEqual(enrollmentOf(enrolled2.enrollmentId).status, 'awaiting_install');

  const bundle2Dir = path.join(process.env.DFY_WATCHER_DIR, 'bundles', enrollmentOf(enrolled2.enrollmentId).bundleId);
  const token2 = fs.readFileSync(path.join(bundle2Dir, 'deploy.sh'), 'utf8').match(/token\\":\\"([0-9a-f]{64})/)[1];

  const wrong = dfy.signalInstall(enrolled2.enrollmentId, 'e'.repeat(64));
  assert.strictEqual(wrong.status, 401, 'wrong token rejected');
  assert.strictEqual(enrollmentOf(enrolled2.enrollmentId).status, 'awaiting_install',
    'wrong token: no early transition');

  const sig2 = dfy.signalInstall(enrolled2.enrollmentId, token2);
  assert.strictEqual(sig2.ok, true, 'real token accepted');
  assert.strictEqual(enrollmentOf(enrolled2.enrollmentId).status, 'watching',
    'signal transitions the negative fixture to watching');

  // The site was never installed (still serving the before page): the
  // targeted re-scan measures the identical state -> no flip, no
  // receipt, no completion.
  const negRuns = await dfy.runDue({ enrollmentId: enrolled2.enrollmentId, deps: deps2 });
  assert.strictEqual(negRuns.length, 1, 'targeted re-scan ran for the negative fixture');
  assert.deepStrictEqual(negRuns[0].flips, [], 'unchanged site: no gap flips measured');
  assert.deepStrictEqual(negRuns[0].receipts, [], 'unchanged site: no receipts from the run');
  assert.strictEqual(issued2.length, 0, 'unchanged evidence is never signed');
  const negRec = enrollmentOf(enrolled2.enrollmentId);
  assert.deepStrictEqual(negRec.receipts, [], 'negative enrollment holds no receipts');
  assert.strictEqual(negRec.status, 'watching', 'signalled but unverified: never marked fixed');

  site.server.close();
  site2.server.close();
  console.log('dfy-fixpack-e2e-fixture.test.js: PASS');
  process.exit(0);
})().catch((err) => { console.error(err); process.exit(1); });
