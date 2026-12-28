'use strict';

const assert = require('assert');
const crypto = require('crypto');
const pfs = require('../backend/lib/proof-of-fix-diff');

const { publicKey, privateKey } = crypto.generateKeyPairSync('ed25519');
const privPem = privateKey.export({ type: 'pkcs8', format: 'pem' });
const pubPem = publicKey.export({ type: 'spki', format: 'pem' });

// 1. Valid remediation: fail -> pass on 2 checks, 0 regressions, 0 unverified
const diff = pfs.buildRemediationDiff({
  domain: 'Example.com',
  generatedAt: '2026-12-28T00:00:00.000Z',
  before: {
    checks: [
      { id: 'llms_txt_present', pass: false, artifact: '' },
      { id: 'robots_txt_present', pass: true, artifact: 'User-agent: *\nAllow: /' },
      { id: 'structured_jsonld', pass: false, artifact: '{}' },
    ],
  },
  after: {
    checks: [
      { id: 'llms_txt_present', pass: true, artifact: '# Example\n' },
      { id: 'robots_txt_present', pass: true, artifact: 'User-agent: *  \r\nAllow: /' },
      { id: 'structured_jsonld', pass: true, artifact: '{"@type":"Organization"}' },
    ],
  },
});
assert.strictEqual(diff.eligibleForSignature, true);
assert.strictEqual(diff.payload.status, 'verified_fix');
assert.deepStrictEqual(diff.payload.fixed, ['llms_txt_present', 'structured_jsonld']);
assert.strictEqual(diff.payload.passDelta, 2);
assert.strictEqual(diff.payload.flipBitmaskHex, '0x5'); // bits 0 and 2 (llms, jsonld)

// 2. Sign & verify roundtrip
const signed = pfs.signRemediationDiff(diff, privPem, 'test-key-1');
const v = pfs.verifyRemediationDiff(signed, pubPem);
assert.strictEqual(v.ok, true);

// 3. Tamper rejected
const tampered = JSON.parse(JSON.stringify(signed));
tampered.payload.passDelta = 99;
assert.strictEqual(pfs.verifyRemediationDiff(tampered, pubPem).ok, false);

// 4. Regression refuses signing
const regressed = pfs.buildRemediationDiff({
  domain: 'example.com',
  before: { checks: [{ id: 'a', pass: false }, { id: 'b', pass: true }] },
  after: { checks: [{ id: 'a', pass: true }, { id: 'b', pass: false }] },
});
assert.strictEqual(regressed.eligibleForSignature, false);
assert.strictEqual(regressed.payload.status, 'unverified');
assert.throws(() => pfs.signRemediationDiff(regressed, privPem), /unverified/);

// 5. Missing check in after refuses signing
const missing = pfs.buildRemediationDiff({
  domain: 'example.com',
  before: { checks: [{ id: 'a', pass: false }, { id: 'b', pass: true }] },
  after: { checks: [{ id: 'a', pass: true }] },
});
assert.strictEqual(missing.eligibleForSignature, false);
assert.deepStrictEqual(missing.payload.unverified, ['b']);

console.log('proof-of-fix-diff OK: 5/5 checks passed (PFS-DIFF/1.0)');
