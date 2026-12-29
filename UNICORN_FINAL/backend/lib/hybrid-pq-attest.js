'use strict';

/**
 * HYBRID-PQ-ATTEST/1.0 — Downgrade-Resistant Dual-Signature Attestation & Key-Rotation Continuity
 *
 * Original engineering composition tailored to ZeusAI (NOT claimed as a world-first
 * or standardized IETF RFC; built strictly on NIST FIPS 186-5 Ed25519,
 * NIST FIPS 204 ML-DSA-65 via @noble/post-quantum/ml-dsa.js, and SHA-256).
 *
 * Guarantees provided when ML-DSA-65 is installed and requireBoth=true (default):
 *   1. Transcript binding: Ed25519 and ML-DSA-65 sign the exact same
 *      domain-separated SHA-256 transcript digest (prevents cross-context replay).
 *   2. Key-pair binding: hybridKid commits to BOTH public keys together
 *      (prevents swapping one algorithm's key independently).
 *   3. Strict AND-verification: stripping or tampering either signature ALWAYS
 *      fails verification. Policy comes from the verifier (opts.requireBoth),
 *      never from the untrusted envelope.
 *   4. Dual-signed key-rotation bridge: proves issuer continuity when migrating
 *      from keypair K1 to keypair K2 (old keypair dual-signs new hybridKid AND
 *      new keypair dual-countersigns the exact same rotation transcript).
 *   5. Zero side effects on require(): no timers, no disk writes, no network,
 *      no private keys stored.
 */

const crypto = require('crypto');
const cryptoAgility = require('../modules/innovations-50y/crypto-agility');

const PROTOCOL = 'HYBRID-PQ-ATTEST/1.0';
const DEFAULT_DOMAIN = 'zeusai.pro/attestation';

function sha256Hex(input) {
  return crypto.createHash('sha256').update(input).digest('hex');
}

function stableStringify(value) {
  if (value === null) return 'null';
  const t = typeof value;
  if (t === 'boolean' || t === 'string') return JSON.stringify(value);
  if (t === 'number') {
    if (!Number.isFinite(value)) throw new TypeError('Non-finite numbers are not canonicalizable');
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return '[' + value.map((item) => (item === undefined ? 'null' : stableStringify(item))).join(',') + ']';
  }
  if (t === 'object') {
    const keys = Object.keys(value).filter((k) => value[k] !== undefined).sort();
    return '{' + keys.map((k) => JSON.stringify(k) + ':' + stableStringify(value[k])).join(',') + '}';
  }
  throw new TypeError('Unsupported value type for canonical JSON: ' + t);
}

function normalizePem(pem) {
  return String(pem || '').replace(/\r\n/g, '\n').trim();
}

function publicKeyDigest(ed25519PublicKey, mlDsaPublicKey) {
  const edNorm = ed25519PublicKey ? normalizePem(ed25519PublicKey) : '';
  const pqNorm = mlDsaPublicKey ? String(mlDsaPublicKey).trim() : '';
  return {
    ed25519Sha256: edNorm ? sha256Hex('ed25519|' + edNorm) : null,
    mlDsa65Sha256: pqNorm ? sha256Hex('ml-dsa-65|' + pqNorm) : null,
  };
}

function computeHybridKeyFingerprint({ ed25519PublicKey, mlDsaPublicKey } = {}) {
  const d = publicKeyDigest(ed25519PublicKey, mlDsaPublicKey);
  if (!d.ed25519Sha256 && !d.mlDsa65Sha256) {
    throw new Error('At least one public key is required to compute hybridKid');
  }
  return sha256Hex(
    `${PROTOCOL}|hybrid-key|${d.ed25519Sha256 || 'none'}|${d.mlDsa65Sha256 || 'none'}`
  );
}

function deriveEd25519PublicPem(privateKeyPem) {
  const keyObj = (typeof privateKeyPem === 'object' && privateKeyPem.asymmetricKeyType)
    ? privateKeyPem
    : crypto.createPrivateKey(privateKeyPem);
  return crypto.createPublicKey(keyObj).export({ type: 'spki', format: 'pem' });
}

function buildTranscript({ domain, purpose, issuedAt, expiresAt, nonce, hybridKid, prevTranscriptHash, seq, payloadHash }) {
  return {
    protocol: PROTOCOL,
    domain: String(domain || DEFAULT_DOMAIN),
    purpose: String(purpose || 'attestation'),
    issuedAt: String(issuedAt),
    expiresAt: expiresAt ? String(expiresAt) : null,
    nonce: String(nonce),
    hybridKid: String(hybridKid),
    prevTranscriptHash: prevTranscriptHash ? String(prevTranscriptHash) : null,
    seq: Number.isInteger(seq) ? seq : 0,
    payloadHash: String(payloadHash),
  };
}

function computeTranscriptHash(transcript) {
  return sha256Hex(PROTOCOL + '|transcript|' + stableStringify(transcript));
}

function generateHybridKeyPair() {
  const ed = cryptoAgility.generateKeyPair(cryptoAgility.ALG.ED25519);
  let pq = null;
  let pqAvailable = false;
  if (cryptoAgility.isAvailable(cryptoAgility.ALG.ML_DSA_65)) {
    pq = cryptoAgility.generateKeyPair(cryptoAgility.ALG.ML_DSA_65);
    pqAvailable = true;
  }
  const hybridKid = computeHybridKeyFingerprint({
    ed25519PublicKey: ed.publicKey,
    mlDsaPublicKey: pq ? pq.publicKey : null,
  });
  return {
    protocol: PROTOCOL,
    hybridKid,
    pqAvailable,
    ed25519: { publicKey: ed.publicKey, privateKey: ed.privateKey },
    mlDsa65: pq ? { publicKey: pq.publicKey, privateKey: pq.privateKey } : null,
    createdAt: ed.createdAt,
  };
}

function signHybrid(payload, opts = {}) {
  const requireBoth = opts.requireBoth !== false;
  const edPriv = opts.ed25519PrivateKey;
  const pqPriv = opts.mlDsaPrivateKey || null;
  const pqAvailable = cryptoAgility.isAvailable(cryptoAgility.ALG.ML_DSA_65);

  if (!edPriv) {
    throw new Error('ed25519PrivateKey is required');
  }
  if (requireBoth && (!pqPriv || !pqAvailable)) {
    const err = new Error(
      !pqAvailable
        ? 'ml-dsa-65 is unavailable in this runtime; refusing silent downgrade when requireBoth=true'
        : 'mlDsaPrivateKey is required when requireBoth=true'
    );
    err.code = !pqAvailable ? 'PQ_UNAVAILABLE' : 'PQ_KEY_REQUIRED';
    throw err;
  }

  const edPub = opts.ed25519PublicKey ? normalizePem(opts.ed25519PublicKey) : normalizePem(deriveEd25519PublicPem(edPriv));
  const pqPub = opts.mlDsaPublicKey ? String(opts.mlDsaPublicKey).trim() : null;

  if (requireBoth && !pqPub) {
    const err = new Error('mlDsaPublicKey is required when requireBoth=true to bind hybridKid');
    err.code = 'PQ_PUBLIC_KEY_REQUIRED';
    throw err;
  }

  const hybridKid = computeHybridKeyFingerprint({
    ed25519PublicKey: edPub,
    mlDsaPublicKey: pqPub,
  });
  const payloadCanonical = stableStringify(payload);
  const payloadHash = sha256Hex(PROTOCOL + '|payload|' + payloadCanonical);
  const issuedAt = opts.issuedAt || new Date().toISOString();
  const expiresAt = opts.expiresAt || null;
  const nonce = opts.nonce || crypto.randomBytes(16).toString('hex');
  const prevTranscriptHash = opts.prevTranscriptHash || null;
  const seq = Number.isInteger(opts.seq) ? opts.seq : 0;

  const transcript = buildTranscript({
    domain: opts.domain || DEFAULT_DOMAIN,
    purpose: opts.purpose || 'attestation',
    issuedAt,
    expiresAt,
    nonce,
    hybridKid,
    prevTranscriptHash,
    seq,
    payloadHash,
  });
  const transcriptHash = computeTranscriptHash(transcript);

  const signatures = {
    ed25519: cryptoAgility.sign(transcriptHash, {
      alg: cryptoAgility.ALG.ED25519,
      privateKey: edPriv,
    }),
  };

  if (pqPriv && pqAvailable) {
    signatures.mlDsa65 = cryptoAgility.sign(transcriptHash, {
      alg: cryptoAgility.ALG.ML_DSA_65,
      privateKey: pqPriv,
    });
  }

  return {
    protocol: PROTOCOL,
    mode: signatures.mlDsa65 ? 'hybrid-ed25519+ml-dsa-65' : 'classical-ed25519-only',
    payload,
    payloadHash,
    transcript,
    transcriptHash,
    hybridKid,
    signatures,
    publicKeys: opts.includePublicKeys ? {
      ed25519: edPub,
      ...(pqPub ? { mlDsa65: pqPub } : {}),
    } : undefined,
  };
}

function verifyHybrid(envelope, opts = {}) {
  const requireBoth = opts.requireBoth !== false;
  const nowMs = opts.now !== undefined ? new Date(opts.now).getTime() : Date.now();
  const checks = {
    protocol: false,
    payloadHash: false,
    transcriptHash: false,
    domain: false,
    notExpired: false,
    hybridKid: false,
    ed25519: false,
    mlDsa65: false,
  };

  if (!envelope || typeof envelope !== 'object') {
    return { ok: false, reason: 'invalid_envelope', checks, mode: 'none' };
  }
  if (envelope.protocol !== PROTOCOL) {
    return { ok: false, reason: 'unsupported_protocol', checks, mode: 'none' };
  }
  checks.protocol = true;

  let expectedPayloadHash;
  let expectedTranscriptHash;
  try {
    expectedPayloadHash = sha256Hex(PROTOCOL + '|payload|' + stableStringify(envelope.payload));
    if (expectedPayloadHash !== envelope.payloadHash) {
      return { ok: false, reason: 'payload_hash_mismatch', checks, mode: envelope.mode || 'unknown' };
    }
    checks.payloadHash = true;

    const t = envelope.transcript;
    if (!t || typeof t !== 'object') {
      return { ok: false, reason: 'missing_transcript', checks, mode: envelope.mode || 'unknown' };
    }
    if (t.payloadHash !== expectedPayloadHash || t.protocol !== PROTOCOL) {
      return { ok: false, reason: 'transcript_payload_mismatch', checks, mode: envelope.mode || 'unknown' };
    }
    const rebuilt = buildTranscript(t);
    expectedTranscriptHash = computeTranscriptHash(rebuilt);
    if (expectedTranscriptHash !== envelope.transcriptHash) {
      return { ok: false, reason: 'transcript_hash_mismatch', checks, mode: envelope.mode || 'unknown' };
    }
    checks.transcriptHash = true;
  } catch (e) {
    return { ok: false, reason: 'canonicalization_error', error: e.message, checks, mode: 'unknown' };
  }

  if (opts.expectedDomain && envelope.transcript.domain !== opts.expectedDomain) {
    return { ok: false, reason: 'domain_mismatch', checks, mode: envelope.mode || 'unknown' };
  }
  checks.domain = true;

  if (envelope.transcript.expiresAt) {
    const expMs = new Date(envelope.transcript.expiresAt).getTime();
    if (!Number.isFinite(expMs) || expMs <= nowMs) {
      return { ok: false, reason: 'expired', checks, mode: envelope.mode || 'unknown' };
    }
  }
  checks.notExpired = true;

  if (opts.expectedPrevTranscriptHash !== undefined &&
      (envelope.transcript.prevTranscriptHash || null) !== (opts.expectedPrevTranscriptHash || null)) {
    return { ok: false, reason: 'chain_link_mismatch', checks, mode: envelope.mode || 'unknown' };
  }

  // Trusted keys come from the verifier by default; never silently trust embedded keys.
  const useEmbedded = opts.trustEmbeddedKeys === true;
  const edPub = opts.ed25519PublicKey || (useEmbedded && envelope.publicKeys && envelope.publicKeys.ed25519) || null;
  const pqPub = opts.mlDsaPublicKey || (useEmbedded && envelope.publicKeys && envelope.publicKeys.mlDsa65) || null;

  if (!edPub) {
    return { ok: false, reason: 'classical_public_key_missing', checks, mode: envelope.mode || 'unknown' };
  }
  if (requireBoth && !pqPub) {
    return { ok: false, reason: 'pq_public_key_missing', checks, mode: envelope.mode || 'unknown' };
  }

  const expectedHybridKid = computeHybridKeyFingerprint({
    ed25519PublicKey: edPub,
    mlDsaPublicKey: pqPub,
  });
  if (expectedHybridKid !== envelope.hybridKid || envelope.transcript.hybridKid !== expectedHybridKid) {
    return { ok: false, reason: 'hybrid_kid_mismatch', checks, mode: envelope.mode || 'unknown' };
  }
  if (opts.expectedHybridKid && opts.expectedHybridKid !== expectedHybridKid) {
    return { ok: false, reason: 'unexpected_issuer_kid', checks, mode: envelope.mode || 'unknown' };
  }
  checks.hybridKid = true;

  const sigs = envelope.signatures && typeof envelope.signatures === 'object' ? envelope.signatures : {};
  if (!sigs.ed25519 || !sigs.ed25519.sig) {
    return { ok: false, reason: 'classical_signature_missing', checks, mode: envelope.mode || 'unknown' };
  }
  checks.ed25519 = cryptoAgility.verify(expectedTranscriptHash, sigs.ed25519, {
    alg: cryptoAgility.ALG.ED25519,
    publicKey: edPub,
  });
  if (!checks.ed25519) {
    return { ok: false, reason: 'classical_verification_failed', checks, mode: envelope.mode || 'unknown' };
  }

  const hasPqSig = Boolean(sigs.mlDsa65 && sigs.mlDsa65.sig);
  if (requireBoth && !hasPqSig) {
    return { ok: false, reason: 'pq_signature_missing', checks, mode: envelope.mode || 'unknown' };
  }
  if (hasPqSig) {
    if (!cryptoAgility.isAvailable(cryptoAgility.ALG.ML_DSA_65)) {
      return { ok: false, reason: 'pq_unavailable', checks, mode: envelope.mode || 'unknown' };
    }
    if (!pqPub) {
      return { ok: false, reason: 'pq_public_key_missing', checks, mode: envelope.mode || 'unknown' };
    }
    checks.mlDsa65 = cryptoAgility.verify(expectedTranscriptHash, sigs.mlDsa65, {
      alg: cryptoAgility.ALG.ML_DSA_65,
      publicKey: pqPub,
    });
    if (!checks.mlDsa65) {
      return { ok: false, reason: 'pq_verification_failed', checks, mode: envelope.mode || 'unknown' };
    }
  }

  const mode = checks.ed25519 && checks.mlDsa65 ? 'hybrid-ed25519+ml-dsa-65' : 'classical-ed25519-only';
  return {
    ok: true,
    protocol: PROTOCOL,
    mode,
    hybridVerified: checks.ed25519 && checks.mlDsa65,
    hybridKid: expectedHybridKid,
    transcriptHash: expectedTranscriptHash,
    payloadHash: expectedPayloadHash,
    checks,
  };
}

/**
 * Dual-signed key rotation continuity bridge:
 * old keypair signs migration to new hybridKid, and new keypair countersigns
 * the exact same rotation statement. Both must verify under requireBoth.
 */
function createKeyRotationProof({ oldKeys, newKeys, reason = 'scheduled-rotation', issuedAt, requireBoth = true }) {
  if (!oldKeys || !newKeys) throw new Error('oldKeys and newKeys are required');
  const statement = {
    type: 'hybrid-key-rotation',
    fromHybridKid: oldKeys.hybridKid,
    toHybridKid: newKeys.hybridKid,
    reason: String(reason),
  };
  const ts = issuedAt || new Date().toISOString();
  const nonce = crypto.randomBytes(16).toString('hex');
  const oldApproval = signHybrid(statement, {
    ed25519PrivateKey: oldKeys.ed25519.privateKey,
    ed25519PublicKey: oldKeys.ed25519.publicKey,
    mlDsaPrivateKey: oldKeys.mlDsa65 ? oldKeys.mlDsa65.privateKey : null,
    mlDsaPublicKey: oldKeys.mlDsa65 ? oldKeys.mlDsa65.publicKey : null,
    purpose: 'key-rotation-old',
    issuedAt: ts,
    nonce,
    requireBoth,
  });
  const newAcceptance = signHybrid(statement, {
    ed25519PrivateKey: newKeys.ed25519.privateKey,
    ed25519PublicKey: newKeys.ed25519.publicKey,
    mlDsaPrivateKey: newKeys.mlDsa65 ? newKeys.mlDsa65.privateKey : null,
    mlDsaPublicKey: newKeys.mlDsa65 ? newKeys.mlDsa65.publicKey : null,
    purpose: 'key-rotation-new',
    issuedAt: ts,
    nonce,
    prevTranscriptHash: oldApproval.transcriptHash,
    requireBoth,
  });
  return {
    protocol: PROTOCOL,
    statement,
    issuedAt: ts,
    oldApproval,
    newAcceptance,
  };
}

function verifyKeyRotationProof(proof, { oldPublicKeys, newPublicKeys, requireBoth = true } = {}) {
  if (!proof || !proof.oldApproval || !proof.newAcceptance || !proof.statement) {
    return { ok: false, reason: 'invalid_rotation_proof' };
  }
  const oldRes = verifyHybrid(proof.oldApproval, {
    ed25519PublicKey: oldPublicKeys && oldPublicKeys.ed25519,
    mlDsaPublicKey: oldPublicKeys && oldPublicKeys.mlDsa65,
    requireBoth,
  });
  if (!oldRes.ok) return { ok: false, reason: 'old_approval_invalid', detail: oldRes };

  const newRes = verifyHybrid(proof.newAcceptance, {
    ed25519PublicKey: newPublicKeys && newPublicKeys.ed25519,
    mlDsaPublicKey: newPublicKeys && newPublicKeys.mlDsa65,
    expectedPrevTranscriptHash: proof.oldApproval.transcriptHash,
    requireBoth,
  });
  if (!newRes.ok) return { ok: false, reason: 'new_acceptance_invalid', detail: newRes };

  if (proof.statement.fromHybridKid !== oldRes.hybridKid || proof.statement.toHybridKid !== newRes.hybridKid) {
    return { ok: false, reason: 'rotation_kid_mismatch' };
  }
  if (stableStringify(proof.oldApproval.payload) !== stableStringify(proof.newAcceptance.payload)) {
    return { ok: false, reason: 'rotation_statement_mismatch' };
  }
  return {
    ok: true,
    protocol: PROTOCOL,
    fromHybridKid: oldRes.hybridKid,
    toHybridKid: newRes.hybridKid,
    hybridVerified: oldRes.hybridVerified && newRes.hybridVerified,
  };
}

function getStatus() {
  const pqAvailable = cryptoAgility.isAvailable(cryptoAgility.ALG.ML_DSA_65);
  return {
    protocol: PROTOCOL,
    status: pqAvailable ? 'operational' : 'degraded_no_pq_package',
    algorithms: {
      classical: 'Ed25519 (NIST FIPS 186-5)',
      postQuantum: 'ML-DSA-65 (NIST FIPS 204)',
      hash: 'SHA-256',
    },
    pqAvailable,
    downgradeResistance: 'strict-and-verification',
    keyRotationContinuity: true,
    honesty: {
      quantumHardware: false,
      worldFirstClaimed: false,
      note: 'Original ZeusAI composition of Ed25519 + ML-DSA-65 with transcript binding and downgrade-resistant AND verification.',
    },
  };
}

module.exports = {
  PROTOCOL,
  DEFAULT_DOMAIN,
  stableStringify,
  computeHybridKeyFingerprint,
  generateHybridKeyPair,
  signHybrid,
  verifyHybrid,
  createKeyRotationProof,
  verifyKeyRotationProof,
  getStatus,
};
