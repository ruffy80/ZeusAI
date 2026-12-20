'use strict';
/** Security hardening PR-B: signer pinning negative tests. */
process.env.NODE_ENV = 'test';
const fs = require('fs');
const os = require('os');
const path = require('path');
process.env.SNM_STATE_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'zeus-snm-b-'));

const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('crypto');

for (const rel of ['../modules/witness/signer', '../backend/modules/witness/signer']) {
  test('verifyContract pins to server key (' + rel + ')', () => {
    const signer = require(rel);
    const signed = signer.signContract({ type: 't', exp: Math.floor(Date.now() / 1000) + 600 });
    assert.equal(signer.verifyContract(signed), true);
    assert.ok(signed.kid);
    const pair = crypto.generateKeyPairSync('ed25519');
    const payload = { type: 't', admin: true };
    const foreign = {
      payload,
      signature: crypto.sign(null, Buffer.from(signer.canonical(payload)), pair.privateKey).toString('base64'),
      pubkey: pair.publicKey.export({ type: 'spki', format: 'der' }).toString('base64'),
    };
    assert.equal(signer.verifyContract(foreign), false);
    assert.equal(signer.verifyContract({ ...signed, payload: { type: 't', exp: 9999999999 } }), false);
    const expired = signer.signContract({ type: 't', exp: Math.floor(Date.now() / 1000) - 10 });
    assert.equal(signer.verifyContract(expired), false);
  });
}

test('proof-of-fix receipt carries exp/jti and verifies; foreign key rejected', () => {
  const pof = require('../src/commerce/proof-of-fix');
  const receipt = pof.issueReceipt({ domain: 'example.com', gapId: 'llms-txt', before: { pass: false }, after: { pass: true } });
  assert.ok(receipt && receipt.payload.exp > Math.floor(Date.now() / 1000));
  assert.ok(receipt.payload.jti);
  assert.equal(pof.verifyReceipt(receipt).ok, true);
  const pair = crypto.generateKeyPairSync('ed25519');
  const signer = require('../modules/witness/signer');
  const forged = {
    payload: receipt.payload,
    signature: crypto.sign(null, Buffer.from(signer.canonical(receipt.payload)), pair.privateKey).toString('base64'),
    pubkey: pair.publicKey.export({ type: 'spki', format: 'der' }).toString('base64'),
  };
  assert.equal(pof.verifyReceipt(forged).ok, false);
});
