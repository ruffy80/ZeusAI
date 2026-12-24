'use strict';

/**
 * Unit tests for backend/modules/qrDigitalIdentity.js
 *
 * Verifies:
 *  - generateIdentity -> sign -> verify roundtrip succeeds (string & Buffer)
 *  - tampered payload, tampered signature, and mismatched publicKey fail verification
 *  - malformed keys/signatures/payloads fail closed without throwing
 *  - privateKey is never leaked via generateIdentity() or getAllIdentities()
 *  - revokeIdentity() blocks subsequent signing and verification of the revoked key
 *  - honest 'CRYSTALS-Dilithium (simulated)' + simulated:true labelling is preserved
 */

const assert = require('assert');
const qrIdentity = require('../backend/modules/qrDigitalIdentity');

let passed = 0;
function check(name, fn) {
  fn();
  passed += 1;
  console.log(`✓ ${name}`);
}

const ALICE = 'test-user-alice-' + Date.now();
const BOB = 'test-user-bob-' + Date.now();

let aliceId;
let bobId;
let aliceSig;

check('generateIdentity returns publicKey with honest simulated labelling and no privateKey', () => {
  aliceId = qrIdentity.generateIdentity(ALICE, { role: 'verifier' });
  bobId = qrIdentity.generateIdentity(BOB, { role: 'peer' });

  assert.strictEqual(aliceId.userId, ALICE);
  assert.strictEqual(typeof aliceId.publicKey, 'string');
  assert.ok(/^[0-9a-f]+$/i.test(aliceId.publicKey), 'publicKey must be hex-encoded');
  assert.strictEqual('privateKey' in aliceId, false, 'generateIdentity must never expose privateKey');
  assert.strictEqual(aliceId.algorithm, 'CRYSTALS-Dilithium (simulated)');
  assert.strictEqual(aliceId.simulated, true);
  assert.notStrictEqual(aliceId.publicKey, bobId.publicKey, 'distinct identities must have distinct keys');
});

check('sign -> verify roundtrip returns valid: true with honest simulated metadata', () => {
  const payload = 'zeusai-identity-proof:order-42';
  aliceSig = qrIdentity.sign(ALICE, payload);

  assert.strictEqual(typeof aliceSig.signature, 'string');
  assert.ok(/^[0-9a-f]+$/i.test(aliceSig.signature), 'signature must be hex-encoded');
  assert.strictEqual(aliceSig.algorithm, 'CRYSTALS-Dilithium (simulated)');
  assert.strictEqual(aliceSig.simulated, true);
  assert.ok(
    typeof aliceSig.underlyingPrimitive === 'string' && /ed25519/i.test(aliceSig.underlyingPrimitive) && /not post-quantum/i.test(aliceSig.underlyingPrimitive),
    'underlyingPrimitive must honestly state Ed25519 classical simulation'
  );
  assert.ok(aliceSig.timestamp);

  const res = qrIdentity.verify(aliceId.publicKey, payload, aliceSig.signature);
  assert.strictEqual(res.valid, true);
  assert.strictEqual(res.message, 'Signature valid');
  assert.strictEqual(res.algorithm, 'CRYSTALS-Dilithium (simulated)');
  assert.strictEqual(res.simulated, true);
});

check('sign -> verify roundtrip supports Buffer payloads', () => {
  const buf = Buffer.from([0x7a, 0x65, 0x75, 0x73, 0x00, 0xff, 0x61, 0x69]);
  const signed = qrIdentity.sign(ALICE, buf);
  const res = qrIdentity.verify(aliceId.publicKey, buf, signed.signature);
  assert.strictEqual(res.valid, true);
});

check('verify rejects tampered payload', () => {
  const res = qrIdentity.verify(aliceId.publicKey, 'zeusai-identity-proof:order-43', aliceSig.signature);
  assert.strictEqual(res.valid, false);
  assert.strictEqual(res.message, 'Invalid signature');
  assert.strictEqual(res.simulated, true);
});

check('verify rejects tampered signature', () => {
  const flipped = (aliceSig.signature[0] === '0' ? '1' : '0') + aliceSig.signature.slice(1);
  const res = qrIdentity.verify(aliceId.publicKey, 'zeusai-identity-proof:order-42', flipped);
  assert.strictEqual(res.valid, false);
  assert.strictEqual(res.message, 'Invalid signature');
});

check('verify rejects signature checked against a different identity publicKey', () => {
  const res = qrIdentity.verify(bobId.publicKey, 'zeusai-identity-proof:order-42', aliceSig.signature);
  assert.strictEqual(res.valid, false);
  assert.strictEqual(res.message, 'Invalid signature');
});

check('verify fails closed on malformed publicKey, signature, or message without throwing', () => {
  assert.strictEqual(qrIdentity.verify('not-hex!!', 'msg', aliceSig.signature).valid, false);
  assert.strictEqual(qrIdentity.verify('deadbeef', 'msg', aliceSig.signature).valid, false);
  assert.strictEqual(qrIdentity.verify(aliceId.publicKey, 'msg', 'zz').valid, false);
  assert.strictEqual(qrIdentity.verify(aliceId.publicKey, 'msg', '').valid, false);
  assert.strictEqual(qrIdentity.verify(null, 'msg', aliceSig.signature).valid, false);
  assert.strictEqual(qrIdentity.verify(aliceId.publicKey, null, aliceSig.signature).valid, false);
});

check('sign throws for unknown userId and non-string/non-Buffer messages', () => {
  assert.throws(() => qrIdentity.sign('unknown-user-xyz', 'hello'), /Identity not found/);
  assert.throws(() => qrIdentity.sign(ALICE, { bad: true }), TypeError);
});

check('getAllIdentities lists public metadata without leaking privateKey', () => {
  const all = qrIdentity.getAllIdentities();
  const aliceEntry = all.find((x) => x.userId === ALICE);
  assert.ok(aliceEntry, 'alice must appear in getAllIdentities()');
  assert.strictEqual(aliceEntry.publicKey, aliceId.publicKey);
  assert.strictEqual('privateKey' in aliceEntry, false, 'getAllIdentities must never leak privateKey');
});

check('revokeIdentity removes user, blocks sign(), and causes verify() to reject revoked key', () => {
  assert.strictEqual(qrIdentity.revokeIdentity(ALICE), true);
  assert.strictEqual(qrIdentity.revokeIdentity(ALICE), false);
  assert.throws(() => qrIdentity.sign(ALICE, 'after-revoke'), /Identity not found/);

  const res = qrIdentity.verify(aliceId.publicKey, 'zeusai-identity-proof:order-42', aliceSig.signature);
  assert.strictEqual(res.valid, false);
  assert.strictEqual(res.message, 'Identity revoked');

  // Cleanup Bob as well
  assert.strictEqual(qrIdentity.revokeIdentity(BOB), true);
});

console.log(`✅ qr-digital-identity: ${passed} tests passed`);
