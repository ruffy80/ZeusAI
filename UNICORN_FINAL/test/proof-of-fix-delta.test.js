'use strict';

/**
 * POF-Δ (proof-of-fix-delta/1.0) acceptance test — WP-089 Candidate 1.
 *
 * Proves the public, agent-verifiable Proof-of-Fix DELTA receipt with
 * synthetic ACME-shaped fixtures and the real witness signer:
 *
 *   before scan (score 92, structured_jsonld + security_hsts FAIL,
 *   witness-signed scanProof, exactly as autonomous-client-magnet
 *   builds it) + delivered bundle manifest sha256 + after re-scan
 *   (score 100, all PASS, signed scanProof)
 *     -> proof-of-fix-delta.issueDeltaReceipt binds all three facts
 *        with the explicit per-check delta and the score delta
 *     -> verifyDeltaReceipt accepts it via the JWKS path, and a pure
 *        offline verification (JWKS document + node crypto only, no
 *        ZeusAI code) accepts it too.
 *
 * Negative paths asserted: tampered payload -> verification fails;
 * tampered signature -> verification fails; caller-declared delta that
 * differs from the measured delta -> issuance refused (null, nothing
 * appended); watcher gap scope that omits a measured flip -> refused;
 * unchanged site (no measured flip) -> no receipt; missing or malformed
 * bundle manifest hash -> no receipt; legacy scan without per-check
 * data -> no receipt. Chain: a second receipt links to the first via
 * prevReceiptHash, and editing a stored record breaks verifyChain.
 */

const assert = require('assert');
const crypto = require('crypto');
const fs = require('fs');
const os = require('os');
const path = require('path');

// Hermetic stores, set before the modules under test are required.
process.env.SNM_STATE_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'pofd-snm-'));
process.env.POF_DELTA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'pofd-store-'));

const signer = require('../modules/witness/signer');
const pofd = require('../src/commerce/proof-of-fix-delta');

const DOMAIN = 'fixture-bakery.example';
const MANIFEST_SHA = crypto.createHash('sha256').update('{"files":["llms.txt","schema.json"]}', 'utf8').digest('hex');

const CHECKS_BEFORE = [
  { id: 'http_200', label: 'HTTP 200 Reachability', pass: true },
  { id: 'title_present', label: 'SEO Title Tag', pass: true },
  { id: 'meta_description', label: 'Meta Description', pass: true },
  { id: 'single_h1', label: 'Single Semantic H1', pass: true },
  { id: 'canonical_present', label: 'Canonical URL', pass: true },
  { id: 'structured_jsonld', label: 'AEO/GEO Schema.org JSON-LD', pass: false },
  { id: 'og_social_cards', label: 'OpenGraph / Social Share Cards', pass: true },
  { id: 'security_hsts', label: 'HTTPS Strict-Transport-Security (HSTS)', pass: false },
  { id: 'security_csp', label: 'Security Headers (CSP)', pass: true },
  { id: 'llms_txt_present', label: 'AI Agent Readiness (/llms.txt)', pass: true },
  { id: 'robots_txt_ai_crawlers', label: 'AI Crawler Access (/robots.txt)', pass: true },
  { id: 'sitemap_present', label: 'Sitemap', pass: true },
];

/** Build an ACME-shaped audit record with a real witness-signed
 *  scanProof, mirroring autonomous-client-magnet's construction. */
function makeAudit(host, score, checks, scannedAt) {
  const passed = checks.filter((c) => c.pass).length;
  const scanPayload = {
    type: 'free-scan-result', protocol: 'ACME/1.0', host, url: 'https://' + host + '/',
    score, checksPassed: passed, checksTotal: checks.length,
    checks: checks.map((c) => ({ id: c.id, label: c.label, pass: c.pass })),
    scannedAt,
    engineLabel: 'Engine status derived from crawler-access and structured-data signals; engines were not queried live.',
  };
  const sha = crypto.createHash('sha256').update(JSON.stringify(scanPayload)).digest('hex');
  const signed = signer.signContract(Object.assign({}, scanPayload, { sha256: sha }));
  return {
    host, url: 'https://' + host + '/', title: 'Fixture Bakery', score,
    passedCount: passed, checksTotal: checks.length, checks,
    detectedGaps: checks.filter((c) => !c.pass).map((c) => ({ id: c.id, issue: c.label, remediation: '' })),
    scannedAt,
    scanProof: Object.assign({}, scanPayload, {
      sha256: sha,
      signature: { algorithm: 'Ed25519', signature: signed.signature, pubkey: signed.pubkey, kid: signed.kid, signedAt: signed.signed_at },
    }),
  };
}

function run() {
  const before = makeAudit(DOMAIN, 92, CHECKS_BEFORE, '2026-12-27T10:00:00.000Z');
  const afterChecks = CHECKS_BEFORE.map((c) => Object.assign({}, c, { pass: true }));
  const after = makeAudit(DOMAIN, 100, afterChecks, '2026-12-27T12:00:00.000Z');

  /* --- happy path: issue + verify ---------------------------------- */
  const rec = pofd.issueDeltaReceipt({
    domain: DOMAIN, orderId: 'order_fixture_1', serviceId: 'instant-dfy-fix-starter',
    enrollmentId: 'dfy_fixture_1', source: 'DFYWATCH/1.0',
    beforeAudit: before, afterAudit: after, bundleManifestSha256: MANIFEST_SHA,
  });
  assert(rec, 'receipt must be issued on measured flips');
  const p = rec.payload;
  assert.strictEqual(p.format, 'proof-of-fix-delta/1.0');
  assert.strictEqual(p.protocol, 'POFD/1.0');
  assert.deepStrictEqual(p.flips, ['security_hsts', 'structured_jsonld']);
  assert.strictEqual(p.deltas.length, 2);
  assert(p.deltas.every((d) => d.before === 'fail' && d.after === 'pass'));
  assert.strictEqual(p.scoreDelta, 8);
  assert.strictEqual(p.beforeScan.score, 92);
  assert.strictEqual(p.afterScan.score, 100);
  assert.strictEqual(p.beforeScan.scanSha256, before.scanProof.sha256);
  assert.strictEqual(p.afterScan.scanSha256, after.scanProof.sha256);
  assert.strictEqual(p.bundle.manifestSha256, MANIFEST_SHA);
  assert.strictEqual(p.prevReceiptHash, null);
  assert.strictEqual(p.chainIndex, 0);
  assert(p.verifyUrl.endsWith('/api/proof-of-fix/' + p.receiptId));

  const v1 = pofd.verifyDeltaReceipt(rec, { jwks: pofd.jwks() });
  assert(v1.ok, 'JWKS verification must pass: ' + JSON.stringify(v1));
  const v2 = pofd.verifyDeltaReceipt(rec, { jwks: pofd.jwks(), beforeAudit: before, afterAudit: after });
  assert(v2.ok, 'JWKS + scan-anchor verification must pass: ' + JSON.stringify(v2));
  const v3 = pofd.verifyDeltaReceipt(rec);
  assert(v3.ok, 'pinned server-side verification must pass');

  /* --- pure offline third-party verification (JWKS + crypto only) -- */
  const jwksDoc = pofd.jwks();
  assert.strictEqual(jwksDoc.keys.length >= 1, true);
  const jwk = jwksDoc.keys.find((k) => k.kid === rec.kid);
  assert(jwk, 'JWKS must carry the receipt kid');
  assert.strictEqual(jwk.kty, 'OKP');
  assert.strictEqual(jwk.crv, 'Ed25519');
  assert.strictEqual(jwk.kid, signer.keyId(signer.publicKeyBase64()));
  const raw = Buffer.from(jwk.x, 'base64url');
  assert.strictEqual(raw.length, 32);
  const der = Buffer.concat([Buffer.from('302a300506032b6570032100', 'hex'), raw]);
  const pub = crypto.createPublicKey({ key: der, type: 'spki', format: 'der' });
  const offlineOk = crypto.verify(null, Buffer.from(signer.canonical(rec.payload)), pub, Buffer.from(rec.signature, 'base64'));
  assert.strictEqual(offlineOk, true, 'offline JWKS verification must pass');

  /* --- tampering fails ---------------------------------------------- */
  const tamperedPayload = JSON.parse(JSON.stringify(rec));
  tamperedPayload.payload.afterScan.score = 99;
  const vt = pofd.verifyDeltaReceipt(tamperedPayload, { jwks: pofd.jwks() });
  assert.strictEqual(vt.ok, false, 'tampered payload must fail verification');

  const tamperedSig = JSON.parse(JSON.stringify(rec));
  tamperedSig.signature = (tamperedSig.signature[0] === 'A' ? 'B' : 'A') + tamperedSig.signature.slice(1);
  const vs = pofd.verifyDeltaReceipt(tamperedSig, { jwks: pofd.jwks() });
  assert.strictEqual(vs.ok, false, 'tampered signature must fail verification');
  assert.strictEqual(vs.reason, 'bad_signature');

  const foreignJwks = { keys: [{ kty: 'OKP', crv: 'Ed25519', kid: rec.kid, x: Buffer.alloc(32, 7).toString('base64url'), use: 'sig', alg: 'EdDSA' }] };
  const vf = pofd.verifyDeltaReceipt(rec, { jwks: foreignJwks });
  assert.strictEqual(vf.ok, false, 'a JWKS naming a different key under our kid must fail');

  /* --- declared delta != measured delta -> issuance refused --------- */
  const countBefore = pofd._readReceipts().length;
  const declared = pofd.issueDeltaReceipt({
    domain: DOMAIN, orderId: 'order_fixture_2', serviceId: 'instant-dfy-fix-starter',
    beforeAudit: before, afterAudit: after, bundleManifestSha256: MANIFEST_SHA,
    declaredDeltas: [
      { check: 'structured_jsonld', before: 'fail', after: 'pass' },
      { check: 'security_hsts', before: 'fail', after: 'pass' },
      { check: 'security_csp', before: 'fail', after: 'pass' }, // never failed: fabricated
    ],
  });
  assert.strictEqual(declared, null, 'declared delta != measured delta must be refused');
  const scoped = pofd.issueDeltaReceipt({
    domain: DOMAIN, orderId: 'order_fixture_2', serviceId: 'instant-dfy-fix-starter',
    beforeAudit: before, afterAudit: after, bundleManifestSha256: MANIFEST_SHA,
    gapIds: ['structured_jsonld'], // omits the measured security_hsts flip
  });
  assert.strictEqual(scoped, null, 'gap scope omitting a measured flip must be refused');
  assert.strictEqual(pofd._readReceipts().length, countBefore, 'refusals must not append records');

  /* --- no measured flip / missing anchors -> no receipt ------------- */
  const unchanged = makeAudit(DOMAIN, 92, CHECKS_BEFORE, '2026-12-27T13:00:00.000Z');
  assert.strictEqual(pofd.issueDeltaReceipt({
    domain: DOMAIN, beforeAudit: before, afterAudit: unchanged, bundleManifestSha256: MANIFEST_SHA,
  }), null, 'unchanged site must earn no receipt');
  assert.strictEqual(pofd.issueDeltaReceipt({
    domain: DOMAIN, beforeAudit: before, afterAudit: after,
  }), null, 'missing bundle manifest hash must be refused');
  assert.strictEqual(pofd.issueDeltaReceipt({
    domain: DOMAIN, beforeAudit: before, afterAudit: after, bundleManifestSha256: 'not-a-hash',
  }), null, 'malformed bundle manifest hash must be refused');
  const legacy = { host: DOMAIN, score: 50, scannedAt: '2026-12-27T09:00:00.000Z', detectedGaps: [{ id: 'structured_jsonld' }] };
  assert.strictEqual(pofd.issueDeltaReceipt({
    domain: DOMAIN, beforeAudit: legacy, afterAudit: after, bundleManifestSha256: MANIFEST_SHA,
  }), null, 'a scan without per-check data cannot anchor a delta');

  /* --- chain: second receipt links to the first ---------------------- */
  const before2 = makeAudit('fixture-cafe.example', 58, CHECKS_BEFORE, '2026-12-27T10:30:00.000Z');
  const after2 = makeAudit('fixture-cafe.example', 100, afterChecks, '2026-12-27T12:30:00.000Z');
  const rec2 = pofd.issueDeltaReceipt({
    domain: 'fixture-cafe.example', orderId: 'order_fixture_3', serviceId: 'instant-content-autopilot',
    enrollmentId: 'cap_fixture_1', source: 'CAPWATCH/1.0',
    beforeAudit: before2, afterAudit: after2, bundleManifestSha256: MANIFEST_SHA,
  });
  assert(rec2, 'second receipt must be issued');
  assert.strictEqual(rec2.payload.chainIndex, 1);
  assert.strictEqual(rec2.payload.prevReceiptHash, rec.payload.receiptHash);
  const chain = pofd.verifyChain();
  assert(chain.ok && chain.records === 2, 'chain must verify: ' + JSON.stringify(chain));

  const stored = pofd._readReceipts();
  const edited = JSON.parse(JSON.stringify(stored));
  edited[0].payload.flips = ['structured_jsonld'];
  const broken = pofd.verifyChain(edited);
  assert.strictEqual(broken.ok, false, 'editing a stored record must break the chain');

  /* --- public read surfaces ------------------------------------------ */
  const found = pofd.publicDeltaReceipt(rec.payload.receiptId);
  assert(found && found.ok, 'publicDeltaReceipt must find the receipt');
  assert.strictEqual(found.verification.signature, 'valid');
  assert.strictEqual(found.verification.chain.ok, true);
  assert.strictEqual(pofd.publicDeltaReceipt('pofd_doesnotexist'), null, 'unknown id must be an honest miss');
  const list = pofd.listForDomain(DOMAIN);
  assert.strictEqual(list.count, 1);
  assert.strictEqual(list.receipts[0].receiptId, rec.payload.receiptId);
  assert.strictEqual(pofd.listForDomain('never-fixed.example').count, 0);
  const page = pofd.renderVerifyPage(found);
  assert(page.includes(DOMAIN) && page.includes('structured_jsonld'), 'human page must render the delta');

  console.log('proof-of-fix-delta.test.js: ALL PASS (issue/verify/tamper/declared-mismatch/no-flip/chain/public surfaces)');
}

try {
  run();
} catch (err) {
  console.error('proof-of-fix-delta.test.js: FAIL —', err && err.message ? err.message : err);
  process.exit(1);
}
