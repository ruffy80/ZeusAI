'use strict';

/**
 * WP-048: A2A v1.0 Agent Card JWS Signing & Verification (EdDSA + RFC 8785 JCS)
 *
 * Pure helper under backend/lib/ (zero side effects on require, preserves the
 * canonical 926-row backend/modules/ census).
 *
 * Produces an A2A v1.0 AgentCardSignature object:
 *   {
 *     protected: base64url(JSON({ alg: 'EdDSA', typ: 'JOSE', kid })),
 *     signature: base64url(Ed25519(ASCII(protected) + '.' + base64url(UTF8(JCS(cardWithoutSignatures))))),
 *     header: { kid, jwk_url, canonicalization: 'RFC8785' }
 *   }
 */

const crypto = require('crypto');
const fs = require('fs');

const ORIGIN = 'https://zeusai.pro';
const JWK_URL = `${ORIGIN}/witness.json`;
const CANONICALIZATION = 'RFC8785';
const ALG = 'EdDSA';

function b64uEncode(input) {
  return Buffer.from(input)
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
}

function b64uDecode(input) {
  const s = String(input || '');
  if (!/^[A-Za-z0-9_-]*$/.test(s)) throw new Error('invalid_base64url');
  const pad = s.length % 4 === 0 ? '' : '='.repeat(4 - (s.length % 4));
  return Buffer.from(s.replace(/-/g, '+').replace(/_/g, '/') + pad, 'base64');
}

/**
 * Strict RFC 8785 (JSON Canonicalization Scheme) serializer.
 * - Object keys sorted by UTF-16 code units (JavaScript default `<` / `>`).
 * - Undefined object properties omitted; undefined inside arrays throws.
 * - Non-finite numbers (NaN, Infinity, -Infinity) throw.
 * - `-0` serializes as `"0"`.
 */
function canonicalizeJcs(value) {
  if (value === null) return 'null';
  const t = typeof value;
  if (t === 'boolean') return value ? 'true' : 'false';
  if (t === 'number') {
    if (!Number.isFinite(value)) {
      throw new Error('jcs_non_finite_number');
    }
    return Object.is(value, -0) ? '0' : JSON.stringify(value);
  }
  if (t === 'string') return JSON.stringify(value);
  if (t === 'bigint') throw new Error('jcs_unsupported_bigint');
  if (Array.isArray(value)) {
    const out = value.map((item) => {
      if (item === undefined || typeof item === 'function' || typeof item === 'symbol') {
        throw new Error('jcs_invalid_array_element');
      }
      return canonicalizeJcs(item);
    });
    return '[' + out.join(',') + ']';
  }
  if (t === 'object') {
    if (typeof value.toJSON === 'function') {
      return canonicalizeJcs(value.toJSON());
    }
    const keys = Object.keys(value)
      .filter((k) => {
        const v = value[k];
        return v !== undefined && typeof v !== 'function' && typeof v !== 'symbol';
      })
      .sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
    const pairs = keys.map((k) => JSON.stringify(k) + ':' + canonicalizeJcs(value[k]));
    return '{' + pairs.join(',') + '}';
  }
  throw new Error('jcs_unsupported_type');
}

function stripSignatures(card) {
  if (!card || typeof card !== 'object' || Array.isArray(card)) {
    throw new Error('invalid_agent_card');
  }
  const clone = {};
  for (const k of Object.keys(card)) {
    if (k === 'signatures') continue;
    clone[k] = card[k];
  }
  return clone;
}

function computeKeyId(spkiDerBuffer) {
  return crypto.createHash('sha256').update(spkiDerBuffer).digest('hex').slice(0, 16);
}

function signingInput(protectedB64u, card) {
  const canonical = canonicalizeJcs(stripSignatures(card));
  const payloadB64u = b64uEncode(Buffer.from(canonical, 'utf8'));
  return `${protectedB64u}.${payloadB64u}`;
}

/**
 * Sign an A2A Agent Card using an Ed25519 KeyObject or PKCS#8 PEM private key.
 * Returns an A2A v1.0 AgentCardSignature entry.
 */
function signCardJws(card, privateKeyInput, opts = {}) {
  const keyObj = typeof privateKeyInput === 'string' || Buffer.isBuffer(privateKeyInput)
    ? crypto.createPrivateKey(privateKeyInput)
    : privateKeyInput;
  if (!keyObj || keyObj.asymmetricKeyType !== 'ed25519') {
    throw new Error('ed25519_key_required');
  }
  const pubDer = crypto.createPublicKey(keyObj).export({ type: 'spki', format: 'der' });
  const kid = opts.kid || computeKeyId(pubDer);
  const jwkUrl = opts.jwkUrl || JWK_URL;

  const protectedHeader = { alg: ALG, typ: 'JOSE', kid };
  const protectedB64u = b64uEncode(Buffer.from(canonicalizeJcs(protectedHeader), 'utf8'));
  const input = signingInput(protectedB64u, card);
  const sig = crypto.sign(null, Buffer.from(input, 'ascii'), keyObj);

  return {
    protected: protectedB64u,
    signature: b64uEncode(sig),
    header: {
      kid,
      jwk_url: jwkUrl,
      canonicalization: CANONICALIZATION,
    },
  };
}

/**
 * Verify an A2A v1.0 AgentCardSignature entry against an array of trusted
 * base64-encoded Ed25519 SPKI DER public keys.
 */
function verifyCardJws(card, signatureEntry, trustedPubkeysB64) {
  if (!card || typeof card !== 'object' || Array.isArray(card)) {
    return { ok: false, reason: 'invalid_agent_card' };
  }
  if (!signatureEntry || typeof signatureEntry !== 'object') {
    return { ok: false, reason: 'missing_signature' };
  }
  if (!signatureEntry.protected || !signatureEntry.signature) {
    return { ok: false, reason: 'missing_jws_fields' };
  }
  let header;
  try {
    header = JSON.parse(b64uDecode(signatureEntry.protected).toString('utf8'));
  } catch (_) {
    return { ok: false, reason: 'invalid_protected_header' };
  }
  if (!header || header.alg !== ALG) {
    return { ok: false, reason: 'unsupported_alg' };
  }
  let input;
  let sigBuf;
  try {
    input = signingInput(signatureEntry.protected, card);
    sigBuf = b64uDecode(signatureEntry.signature);
  } catch (_) {
    return { ok: false, reason: 'invalid_signing_input' };
  }
  if (sigBuf.length !== 64) {
    return { ok: false, reason: 'bad_signature_length' };
  }

  const candidates = Array.isArray(trustedPubkeysB64) ? trustedPubkeysB64.filter(Boolean) : [];
  if (candidates.length === 0) {
    return { ok: false, reason: 'no_trusted_keys' };
  }

  for (const pubB64 of candidates) {
    try {
      const der = Buffer.from(String(pubB64), 'base64');
      const derivedKid = computeKeyId(der);
      if (header.kid && header.kid !== derivedKid) continue;
      const pubKey = crypto.createPublicKey({ key: der, type: 'spki', format: 'der' });
      if (pubKey.asymmetricKeyType !== 'ed25519') continue;
      if (crypto.verify(null, Buffer.from(input, 'ascii'), pubKey, sigBuf)) {
        return {
          ok: true,
          alg: ALG,
          kid: derivedKid,
          canonicalization: CANONICALIZATION,
        };
      }
    } catch (_) {
      // Try next trusted key.
    }
  }
  return { ok: false, reason: 'bad_signature' };
}

/**
 * Attach a real JWS signature ONLY if the pinned witness Ed25519 keypair
 * already exists on disk. Never creates keys or writes files on read paths.
 */
function signAgentCardIfKeyExists(card) {
  try {
    const signer = require('../../modules/witness/signer');
    if (!fs.existsSync(signer.PRIVATE_PATH) || !fs.existsSync(signer.PUBLIC_PATH)) {
      return null;
    }
    const pem = fs.readFileSync(signer.PRIVATE_PATH, 'utf8');
    const pubB64 = fs.readFileSync(signer.PUBLIC_PATH).toString('base64');
    const kid = signer.keyId(pubB64);
    return signCardJws(card, pem, { kid, jwkUrl: JWK_URL });
  } catch (_) {
    return null;
  }
}

function withCardSignature(card) {
  const sig = signAgentCardIfKeyExists(card);
  if (!sig) return card;
  return { ...card, signatures: [sig] };
}

function verifyDocs() {
  return {
    ok: true,
    protocol: 'WP-048 / A2A-v1.0-JWS',
    algorithm: ALG,
    canonicalization: CANONICALIZATION,
    verifyUrl: `${ORIGIN}/witness/agent-card/verify`,
    publicKeyUrl: JWK_URL,
    cardUrl: `${ORIGIN}/.well-known/agent-card.json`,
    method: 'POST',
    request: {
      card: 'A2A Agent Card JSON (with or without signatures[])',
      signature: 'Optional AgentCardSignature entry; defaults to card.signatures[0]',
    },
    responses: {
      valid: { ok: true, alg: ALG, kid: '<16-hex>', canonicalization: CANONICALIZATION },
      invalid: { ok: false, reason: 'invalid_agent_card | missing_signature | unsupported_alg | bad_signature | no_trusted_keys' },
    },
  };
}

module.exports = {
  ALG,
  CANONICALIZATION,
  JWK_URL,
  b64uEncode,
  b64uDecode,
  canonicalizeJcs,
  stripSignatures,
  computeKeyId,
  signCardJws,
  verifyCardJws,
  signAgentCardIfKeyExists,
  withCardSignature,
  verifyDocs,
};
