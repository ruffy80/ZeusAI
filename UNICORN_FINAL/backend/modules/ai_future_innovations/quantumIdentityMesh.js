// =====================================================================
// OWNERSHIP: Acest fișier este proprietatea exclusivă a lui Vladoi Ionut
// Email: vladoi_ionut@yahoo.com
// BTC Address: bc1q4f7e66z87mdfj56kz0dj5hvcnpmh0qh4wuv22e
// Data: 2026-05-06T14:29:22.958Z
// Orice copiere, modificare sau distribuție neautorizată este interzisă.
// =====================================================================

'use strict';

/**
 * Quantum-Resilient Identity Mesh Module (upgraded from stub)
 *
 * Issues DID identity documents signed with real Ed25519 + ML-DSA-65
 * (via backend/lib/hybrid-pq-attest.js) when @noble/post-quantum is available.
 * Never hardcodes quantumSafe: true — quantumSafe reflects whether an actual
 * ML-DSA-65 signature is attached and verifiable.
 */

const crypto = require('crypto');
const hybridPqAttest = require('../../lib/hybrid-pq-attest');
const cryptoAgility = require('../innovations-50y/crypto-agility');

const IDENTITY_DOMAIN = 'zeusai.pro/identity-mesh';

module.exports = {
  id: 'quantum-identity-mesh',
  name: 'Quantum-Resilient Identity Mesh',
  description: 'Hybrid Ed25519 + ML-DSA-65 signed DID identity documents (honest PQ availability reporting).',
  version: '2.0.0',
  get status() {
    return cryptoAgility.isAvailable(cryptoAgility.ALG.ML_DSA_65) ? 'operational' : 'classical_only';
  },
  getStatus() {
    const pqAvailable = cryptoAgility.isAvailable(cryptoAgility.ALG.ML_DSA_65);
    return {
      ok: true,
      id: this.id,
      name: this.name,
      version: this.version,
      status: pqAvailable ? 'operational' : 'classical_only',
      pqAvailable,
      quantumSafe: pqAvailable,
      protocol: hybridPqAttest.PROTOCOL,
      honesty: {
        quantumHardware: false,
        note: pqAvailable
          ? 'Issues real Ed25519 + ML-DSA-65 signed DID documents.'
          : 'ML-DSA-65 package unavailable; falls back honestly to Ed25519 only (quantumSafe: false).',
      },
    };
  },
  init(engine) {
    if (engine && typeof engine.registerHook === 'function') {
      engine.registerHook('identity', (user, opts) => this.issueIdentity(user, opts));
    }
  },
  async issueIdentity(user, opts = {}) {
    const pqAvailable = cryptoAgility.isAvailable(cryptoAgility.ALG.ML_DSA_65);
    const requireBoth = opts.requireBoth !== undefined ? Boolean(opts.requireBoth) : pqAvailable;
    const keys = opts.keys || hybridPqAttest.generateHybridKeyPair();
    const subject = typeof user === 'string'
      ? user
      : (user && (user.id || user.email || user.username)) || 'anonymous';
    const identity = `did:zeusai:${keys.hybridKid.slice(0, 32)}`;
    const issuedAt = opts.issuedAt || new Date().toISOString();
    const subjectHash = crypto.createHash('sha256').update(String(subject), 'utf8').digest('hex');

    const payload = {
      did: identity,
      subjectHash,
      hybridKid: keys.hybridKid,
      issuedAt,
      role: (user && typeof user === 'object' && user.role) ? String(user.role) : 'member',
    };

    const attestation = hybridPqAttest.signHybrid(payload, {
      ed25519PrivateKey: keys.ed25519.privateKey,
      ed25519PublicKey: keys.ed25519.publicKey,
      mlDsaPrivateKey: keys.mlDsa65 ? keys.mlDsa65.privateKey : null,
      mlDsaPublicKey: keys.mlDsa65 ? keys.mlDsa65.publicKey : null,
      domain: IDENTITY_DOMAIN,
      purpose: 'did-issuance',
      issuedAt,
      requireBoth,
      includePublicKeys: true,
    });

    const quantumSafe = Boolean(attestation.signatures && attestation.signatures.mlDsa65);
    const shouldPersist = opts.persist !== undefined
      ? Boolean(opts.persist)
      : process.env.NODE_ENV !== 'test';

    let blockchain = null;
    if (shouldPersist) {
      try {
        const { sendTransaction } = require('./blockchainAdapter');
        blockchain = await sendTransaction({ identity, hybridKid: keys.hybridKid, subjectHash });
      } catch (_) {}
    }

    const record = {
      identity,
      hybridKid: keys.hybridKid,
      subjectHash,
      quantumSafe,
      mode: attestation.mode,
      publicKeys: attestation.publicKeys,
      attestation,
      blockchain,
      issuedAt,
    };

    if (shouldPersist) {
      try {
        const db = require('./aiFutureDb');
        db.log('identity', { identity, hybridKid: keys.hybridKid, subjectHash, quantumSafe, mode: attestation.mode });
      } catch (_) {}
    }

    if (opts.includePrivateKeys === true) {
      return { ...record, keys };
    }
    return record;
  },
  verifyIdentity(record, opts = {}) {
    if (!record || !record.attestation) {
      return { ok: false, reason: 'missing_attestation', quantumSafe: false };
    }
    const pqAvailable = cryptoAgility.isAvailable(cryptoAgility.ALG.ML_DSA_65);
    const requireBoth = opts.requireBoth !== undefined ? Boolean(opts.requireBoth) : pqAvailable;
    const pub = opts.publicKeys || record.publicKeys || {};
    const res = hybridPqAttest.verifyHybrid(record.attestation, {
      ed25519PublicKey: pub.ed25519,
      mlDsaPublicKey: pub.mlDsa65,
      expectedDomain: IDENTITY_DOMAIN,
      expectedHybridKid: record.hybridKid,
      requireBoth,
      trustEmbeddedKeys: opts.trustEmbeddedKeys === true,
    });
    return { ...res, quantumSafe: Boolean(res.ok && res.hybridVerified) };
  },
};
