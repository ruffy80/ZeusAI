'use strict';

process.env.NODE_ENV = 'test';
process.env.DISABLE_SELF_MUTATION = '1';

const assert = require('assert');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const cryptoAgility = require('../backend/modules/innovations-50y/crypto-agility');
const hybridPq = require('../backend/lib/hybrid-pq-attest');
const qsl = require('../backend/modules/QuantumSecurityLayer');
const privacy = require('../backend/modules/sovereign_innovations/quantumResilientPrivacyLayer');
const identityMesh = require('../backend/modules/ai_future_innovations/quantumIdentityMesh');
const qrBaas = require('../backend/modules/quantumResistantBaaS');

let passed = 0;
async function check(name, fn) {
  try {
    await fn();
    console.log('✓', name);
    passed += 1;
  } catch (e) {
    console.error('✗', name);
    console.error((e && e.stack) || e);
    process.exit(1);
  }
}

async function main() {
  const pqAvailable = cryptoAgility.isAvailable(cryptoAgility.ALG.ML_DSA_65);
  if (process.env.CI === 'true') {
    assert.strictEqual(pqAvailable, true, 'CI must have @noble/post-quantum/ml-dsa.js installed to verify real PQ paths');
  }

  await check('crypto-agility uses correct (msg, sk) and (sig, msg, pk) ml_dsa65 argument order', () => {
    const src = fs.readFileSync(path.join(ROOT, 'backend/modules/innovations-50y/crypto-agility.js'), 'utf8');
    assert.ok(src.includes('pq.ml_dsa65.sign(toU8(payload), toU8(sk))'));
    assert.ok(src.includes('pq.ml_dsa65.verify(toU8(sig), toU8(payload), toU8(pk))'));
    assert.ok(!src.includes('pq.ml_dsa65.sign(sk, payload)'));
    assert.ok(!src.includes('pq.ml_dsa65.verify(pk, payload, sig)'));
    assert.ok(src.includes("@noble/post-quantum/ml-dsa.js"));
  });

  await check('crypto-agility ed25519 + hmac-sha512 roundtrip & tamper rejection', () => {
    const ed = cryptoAgility.generateKeyPair('ed25519');
    const sig = cryptoAgility.sign('zeus-test', { alg: 'ed25519', privateKey: ed.privateKey });
    assert.strictEqual(cryptoAgility.verify('zeus-test', sig, { publicKey: ed.publicKey }), true);
    assert.strictEqual(cryptoAgility.verify('zeus-tamper', sig, { publicKey: ed.publicKey }), false);

    const hm = cryptoAgility.generateKeyPair('hmac-sha512');
    const hsig = cryptoAgility.sign('zeus-hmac', { alg: 'hmac-sha512', secret: hm.secret });
    assert.strictEqual(cryptoAgility.verify('zeus-hmac', hsig, { secret: hm.secret }), true);
    assert.strictEqual(cryptoAgility.verify('zeus-hmac-x', hsig, { secret: hm.secret }), false);
  });

  if (pqAvailable) {
    await check('crypto-agility REAL ML-DSA-65 keygen/sign/verify roundtrip & tamper rejection', () => {
      const pqKeys = cryptoAgility.generateKeyPair('ml-dsa-65');
      const otherKeys = cryptoAgility.generateKeyPair('ml-dsa-65');
      const sig = cryptoAgility.sign('real-fips-204-message', { alg: 'ml-dsa-65', privateKey: pqKeys.privateKey });
      assert.strictEqual(sig.alg, 'ml-dsa-65');
      assert.strictEqual(cryptoAgility.verify('real-fips-204-message', sig, { publicKey: pqKeys.publicKey }), true);
      assert.strictEqual(cryptoAgility.verify('tampered-message', sig, { publicKey: pqKeys.publicKey }), false);
      assert.strictEqual(cryptoAgility.verify('real-fips-204-message', sig, { publicKey: otherKeys.publicKey }), false);
    });
  }

  await check('HYBRID-PQ-ATTEST stableStringify determinism & non-finite rejection', () => {
    const a = hybridPq.stableStringify({ z: 1, a: [2, { b: true, c: null }] });
    const b = hybridPq.stableStringify({ a: [2, { c: null, b: true }], z: 1 });
    assert.strictEqual(a, b);
    assert.throws(() => hybridPq.stableStringify({ bad: NaN }), TypeError);
    assert.throws(() => hybridPq.stableStringify({ bad: Infinity }), TypeError);
  });

  await check('HYBRID-PQ-ATTEST honesty metadata & classical-only explicit policy', () => {
    const st = hybridPq.getStatus();
    assert.strictEqual(st.protocol, 'HYBRID-PQ-ATTEST/1.0');
    assert.strictEqual(st.honesty.quantumHardware, false);
    assert.strictEqual(st.honesty.worldFirstClaimed, false);

    const k1 = cryptoAgility.generateKeyPair('ed25519');
    const env = hybridPq.signHybrid(
      { orderId: 'ORD-1', amountUsd: 299 },
      {
        ed25519PrivateKey: k1.privateKey,
        ed25519PublicKey: k1.publicKey,
        domain: 'zeusai.pro/receipts',
        expiresAt: '2099-01-01T00:00:00.000Z',
        requireBoth: false,
        includePublicKeys: true,
      }
    );
    assert.strictEqual(env.mode, 'classical-ed25519-only');

    // Default verifier refuses classical-only envelopes (strict downgrade resistance).
    const strictReject = hybridPq.verifyHybrid(env, { ed25519PublicKey: k1.publicKey });
    assert.strictEqual(strictReject.ok, false);

    // Embedded keys are NOT trusted unless explicitly enabled.
    const noTrust = hybridPq.verifyHybrid(env, { requireBoth: false });
    assert.strictEqual(noTrust.ok, false);
    assert.strictEqual(noTrust.reason, 'classical_public_key_missing');

    // Explicit classical-only verification succeeds with trusted key.
    const ok = hybridPq.verifyHybrid(env, {
      ed25519PublicKey: k1.publicKey,
      expectedDomain: 'zeusai.pro/receipts',
      requireBoth: false,
    });
    assert.strictEqual(ok.ok, true);
    assert.strictEqual(ok.hybridVerified, false);

    // Wrong domain, expiry, and tampered payload fail.
    assert.strictEqual(
      hybridPq.verifyHybrid(env, { ed25519PublicKey: k1.publicKey, expectedDomain: 'evil.example', requireBoth: false }).reason,
      'domain_mismatch'
    );
    assert.strictEqual(
      hybridPq.verifyHybrid(env, { ed25519PublicKey: k1.publicKey, now: '2100-01-01T00:00:00.000Z', requireBoth: false }).reason,
      'expired'
    );
    const tampered = JSON.parse(JSON.stringify(env));
    tampered.payload.amountUsd = 1;
    assert.strictEqual(
      hybridPq.verifyHybrid(tampered, { ed25519PublicKey: k1.publicKey, requireBoth: false }).reason,
      'payload_hash_mismatch'
    );
  });

  if (pqAvailable) {
    await check('HYBRID-PQ-ATTEST REAL dual Ed25519+ML-DSA-65 AND-verification, downgrade rejection & rotation proof', () => {
      const k1 = hybridPq.generateHybridKeyPair();
      const k2 = hybridPq.generateHybridKeyPair();
      assert.strictEqual(k1.pqAvailable, true);
      assert.notStrictEqual(k1.hybridKid, k2.hybridKid);

      const env = hybridPq.signHybrid(
        { artifact: 'proof-of-fix', score: 98 },
        {
          ed25519PrivateKey: k1.ed25519.privateKey,
          ed25519PublicKey: k1.ed25519.publicKey,
          mlDsaPrivateKey: k1.mlDsa65.privateKey,
          mlDsaPublicKey: k1.mlDsa65.publicKey,
          domain: 'zeusai.pro/proof',
          requireBoth: true,
        }
      );
      assert.strictEqual(env.mode, 'hybrid-ed25519+ml-dsa-65');

      const verified = hybridPq.verifyHybrid(env, {
        ed25519PublicKey: k1.ed25519.publicKey,
        mlDsaPublicKey: k1.mlDsa65.publicKey,
        expectedDomain: 'zeusai.pro/proof',
      });
      assert.strictEqual(verified.ok, true);
      assert.strictEqual(verified.hybridVerified, true);

      // Downgrade attack: strip PQ sig and inject untrusted requireBoth:false in envelope.
      const stripped = JSON.parse(JSON.stringify(env));
      delete stripped.signatures.mlDsa65;
      stripped.requireBoth = false;
      const stripRes = hybridPq.verifyHybrid(stripped, {
        ed25519PublicKey: k1.ed25519.publicKey,
        mlDsaPublicKey: k1.mlDsa65.publicKey,
      });
      assert.strictEqual(stripRes.ok, false);
      assert.strictEqual(stripRes.reason, 'pq_signature_missing');

      // Swap ML-DSA signature from another message.
      const otherEnv = hybridPq.signHybrid(
        { artifact: 'other', score: 1 },
        {
          ed25519PrivateKey: k1.ed25519.privateKey,
          ed25519PublicKey: k1.ed25519.publicKey,
          mlDsaPrivateKey: k1.mlDsa65.privateKey,
          mlDsaPublicKey: k1.mlDsa65.publicKey,
          requireBoth: true,
        }
      );
      const pqTampered = JSON.parse(JSON.stringify(env));
      pqTampered.signatures.mlDsa65 = otherEnv.signatures.mlDsa65;
      const pqTamperRes = hybridPq.verifyHybrid(pqTampered, {
        ed25519PublicKey: k1.ed25519.publicKey,
        mlDsaPublicKey: k1.mlDsa65.publicKey,
      });
      assert.strictEqual(pqTamperRes.ok, false);
      assert.strictEqual(pqTamperRes.reason, 'pq_verification_failed');

      // Key-rotation continuity bridge K1 -> K2.
      const rot = hybridPq.createKeyRotationProof({ oldKeys: k1, newKeys: k2, reason: 'annual-rotation' });
      const rotOk = hybridPq.verifyKeyRotationProof(rot, {
        oldPublicKeys: { ed25519: k1.ed25519.publicKey, mlDsa65: k1.mlDsa65.publicKey },
        newPublicKeys: { ed25519: k2.ed25519.publicKey, mlDsa65: k2.mlDsa65.publicKey },
      });
      assert.strictEqual(rotOk.ok, true);
      assert.strictEqual(rotOk.hybridVerified, true);
      assert.strictEqual(rotOk.fromHybridKid, k1.hybridKid);
      assert.strictEqual(rotOk.toHybridKid, k2.hybridKid);

      const rotWrongOld = hybridPq.verifyKeyRotationProof(rot, {
        oldPublicKeys: { ed25519: k2.ed25519.publicKey, mlDsa65: k2.mlDsa65.publicKey },
        newPublicKeys: { ed25519: k2.ed25519.publicKey, mlDsa65: k2.mlDsa65.publicKey },
      });
      assert.strictEqual(rotWrongOld.ok, false);
    });
  }

  await check('QuantumSecurityLayer scores headers, inspects requests, and checks TLS X25519MLKEM768', () => {
    const st = qsl.getStatus();
    assert.strictEqual(st.ok, true);
    assert.strictEqual(st.honesty.quantumHardware, false);

    const strong = qsl.scoreSecurityHeaders({
      'Strict-Transport-Security': 'max-age=63072000; includeSubDomains',
      'Content-Security-Policy': "default-src 'self'; frame-ancestors 'none'",
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'strict-origin-when-cross-origin',
      'Permissions-Policy': 'camera=()',
      'Cross-Origin-Opener-Policy': 'same-origin',
      'Cross-Origin-Resource-Policy': 'same-origin',
    });
    assert.strictEqual(strong.grade, 'A+');
    assert.strictEqual(strong.score, 100);

    const weak = qsl.scoreSecurityHeaders({ 'X-Powered-By': 'Express', Server: 'nginx/1.24.0' });
    assert.strictEqual(weak.grade, 'F');
    assert.ok(weak.findings.some((f) => f.header === 'x-powered-by'));

    assert.strictEqual(qsl.inspectRequest({ path: '/.env' }).blocked, true);
    assert.strictEqual(qsl.inspectRequest({ path: '/wp-login.php' }).blocked, true);
    assert.strictEqual(qsl.inspectRequest({ path: '/assets/../../etc/passwd' }).blocked, true);
    assert.strictEqual(qsl.inspectRequest({ path: '/api/x', body: JSON.parse('{"__proto__":{"admin":true}}') }).blocked, true);
    assert.strictEqual(qsl.inspectRequest({ path: '/services' }).blocked, false);

    const pqcEdge = qsl.assessTlsReadiness({ tlsVersion: 'TLSv1.3', kexGroup: 'X25519MLKEM768', hstsHeader: 'max-age=31536000' });
    assert.strictEqual(pqcEdge.status, 'hybrid-pqc-edge-ready');
    const classical = qsl.assessTlsReadiness({ tlsVersion: 'TLSv1.3', kexGroup: 'X25519' });
    assert.strictEqual(classical.status, 'classical-tls13-only');
  });

  await check('quantumResilientPrivacyLayer uses real AES-256-GCM, rejects legacy base64, and redacts PII', () => {
    const st = privacy.getStatus();
    assert.strictEqual(st.alg, 'aes-256-gcm');
    assert.strictEqual(st.honesty.quantumHardware, false);
    assert.strictEqual(st.honesty.legacyBase64Rejected, true);

    assert.throws(() => privacy.encrypt({ hello: 'world' }), /Encryption key required/);

    const key = crypto.randomBytes(32);
    const e1 = privacy.encrypt({ secret: 'top-secret', n: 42 }, { key, aad: 'tenant-1' });
    const e2 = privacy.encrypt({ secret: 'top-secret', n: 42 }, { key, aad: 'tenant-1' });
    assert.strictEqual(e1.alg, 'aes-256-gcm');
    assert.notStrictEqual(e1.iv, e2.iv, 'IV must be random per encryption');
    assert.deepStrictEqual(privacy.decrypt(e1, { key, aad: 'tenant-1' }), { secret: 'top-secret', n: 42 });

    // Wrong key, wrong AAD, tampered tag, tampered ciphertext must fail.
    assert.strictEqual(privacy.decrypt(e1, { key: crypto.randomBytes(32), aad: 'tenant-1' }), null);
    assert.strictEqual(privacy.decrypt(e1, { key, aad: 'tenant-2' }), null);
    const badTag = { ...e1, tag: e1.tag.slice(0, -2) + (e1.tag.endsWith('AA') ? 'BB' : 'AA') };
    assert.strictEqual(privacy.decrypt(badTag, { key, aad: 'tenant-1' }), null);
    assert.throws(() => privacy.decryptStrict(badTag, { key, aad: 'tenant-1' }));

    // Passphrase scrypt roundtrip.
    const pe = privacy.encrypt({ k: 'v' }, 'strong-passphrase-for-test');
    assert.strictEqual(pe.kdf, 'scrypt');
    assert.deepStrictEqual(privacy.decrypt(pe, 'strong-passphrase-for-test'), { k: 'v' });
    assert.strictEqual(privacy.decrypt(pe, 'wrong-passphrase'), null);

    // Reject legacy fake base64 string!
    const fakeLegacy = 'quantum_encrypted_' + Buffer.from(JSON.stringify({ leaked: true })).toString('base64');
    assert.strictEqual(privacy.decrypt(fakeLegacy, { key }), null);

    // Real PII redaction + pseudonymization (and no /g regex lastIndex bug).
    const input = { email: 'alice@example.com', note: 'Contact bob@example.com from 10.0.0.1', safe: 'ok' };
    const r1 = privacy.anonymize(input, { mode: 'redact' });
    const r2 = privacy.anonymize(input, { mode: 'redact' });
    assert.strictEqual(input.email, 'alice@example.com', 'must not mutate input');
    assert.strictEqual(r1.email, '[REDACTED]');
    assert.ok(!r1.note.includes('bob@example.com') && !r1.note.includes('10.0.0.1'));
    assert.strictEqual(r1.note, r2.note, 'repeated calls must match identically');
    const p1 = privacy.anonymize(input, { mode: 'pseudonymize', salt: 'fixed-salt' });
    assert.ok(p1.email.startsWith('pseudo_'));
    assert.strictEqual(p1.safe, 'ok');
  });

  await check('quantumIdentityMesh issues real signed DID without leaking private keys', async () => {
    const rec = await identityMesh.issueIdentity({ id: 'user-7', role: 'admin' }, { persist: false });
    assert.ok(rec.identity.startsWith('did:zeusai:'));
    assert.strictEqual(rec.keys, undefined, 'private keys must not leak by default');
    assert.strictEqual(rec.quantumSafe, pqAvailable);
    const ver = identityMesh.verifyIdentity(rec);
    assert.strictEqual(ver.ok, true);
    assert.strictEqual(ver.quantumSafe, pqAvailable);

    const bad = JSON.parse(JSON.stringify(rec));
    bad.attestation.payload.role = 'superadmin';
    assert.strictEqual(identityMesh.verifyIdentity(bad).ok, false);
  });

  await check('quantumResistantBaaS verifies hash chain integrity and optional hybrid tx signatures', () => {
    const s0 = qrBaas.getStatus();
    assert.strictEqual(s0.ok, true);
    assert.strictEqual(s0.module, 'quantumResistantBaaS');
    assert.strictEqual(s0.honesty.quantumHardware, false);

    // Unsigned demo chain
    const demo = qrBaas.createChain({ name: 'test-demo', nodes: 3, consensus: 'PoA' });
    assert.strictEqual(demo.pqc, false);
    const c = qrBaas.deployContract(demo.id, { name: 'Escrow', deployer: 'dev', bytecode: '0x1234' });
    assert.strictEqual(c.gasUsed, 21000 + Buffer.byteLength('0x1234', 'utf8') * 68);
    assert.strictEqual(qrBaas.verifyChain(demo.id).ok, true);

    // Signed chain
    const keys = hybridPq.generateHybridKeyPair();
    const signed = qrBaas.createChain({ name: 'test-signed', nodes: 3, consensus: 'PBFT', signerKeys: keys });
    assert.strictEqual(signed.pqc, pqAvailable);
    const tx = qrBaas.addTransaction(signed.id, { from: 'a', to: 'b', amount: 10 });
    assert.strictEqual(tx.pqc, pqAvailable);
    assert.strictEqual(qrBaas.verifyChain(signed.id).ok, true);
  });

  await check('backend/index.js mounts stateless security routes and test:chain includes this test', () => {
    const backendSrc = fs.readFileSync(path.join(ROOT, 'backend/index.js'), 'utf8');
    assert.ok(backendSrc.includes("app.post('/api/security/headers-audit'"));
    assert.ok(backendSrc.includes("app.get('/api/security/hybrid-pq/status'"));
    assert.ok(backendSrc.includes("app.post('/api/security/verify-hybrid-pq'"));
    const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
    assert.ok(String(pkg.scripts['test:chain']).includes('hybrid-pq-and-security-upgrades.test.js'));
  });

  console.log(`✅ hybrid-pq-and-security-upgrades: ${passed} tests passed (pqAvailable=${pqAvailable})`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
