// =====================================================================
// OWNERSHIP: Acest fișier este proprietatea exclusivă a lui Vladoi Ionut
// Email: vladoi_ionut@yahoo.com
// BTC Address: bc1q4f7e66z87mdfj56kz0dj5hvcnpmh0qh4wuv22e
// Data: 2026-05-05T20:11:21.008Z
// Orice copiere, modificare sau distribuție neautorizată este interzisă.
// =====================================================================

'use strict';

/**
 * Quantum-Resilient Privacy Layer (Upgraded from base64 stub to real AES-256-GCM + PII redaction)
 *
 * Security notes (honest):
 *   - Uses authenticated AES-256-GCM (NIST SP 800-38D) with random 96-bit IV and
 *     128-bit authentication tag. Any tampering or wrong key fails decryption.
 *   - Accepts a 32-byte Buffer / 64-hex key, or derives a 32-byte key from a
 *     passphrase via scrypt with a random 16-byte per-envelope salt.
 *   - Refuses to encrypt without an explicit key (or process.env.QUANTUM_PRIVACY_KEY).
 *     No hardcoded keys and no base64 "fake encryption" fallback.
 *   - Rejects legacy unencrypted `'quantum_encrypted_'` base64 blobs on decrypt.
 *   - Symmetric AES-256 retains ~128-bit security margin against Grover's algorithm;
 *     asymmetric post-quantum signing lives in backend/lib/hybrid-pq-attest.js (ML-DSA-65).
 */

const crypto = require('crypto');

const ENVELOPE_VERSION = 2;
const ALG = 'aes-256-gcm';
const IV_BYTES = 12;
const TAG_BYTES = 16;
const SALT_BYTES = 16;
const KEY_BYTES = 32;

const SENSITIVE_KEY_RE = /^(?:email|e[-_]?mail|phone|tel|mobile|ssn|cnp|tax[-_]?id|iban|bic|swift|card|card[-_]?number|cvv|cvc|password|passwd|pwd|secret|token|api[-_]?key|private[-_]?key|ip|ip[-_]?address|address|street|home[-_]?address|full[-_]?name|first[-_]?name|last[-_]?name)$/i;
const INLINE_EMAIL_RE = /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi;
const INLINE_IPV4_RE = /\b(?:\d{1,3}\.){3}\d{1,3}\b/g;

function b64u(buf) {
  return Buffer.from(buf).toString('base64')
    .replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');
}

function b64uDecode(str) {
  const s = String(str || '').replace(/-/g, '+').replace(/_/g, '/');
  const pad = s.length % 4 ? '='.repeat(4 - (s.length % 4)) : '';
  return Buffer.from(s + pad, 'base64');
}

function resolveSecretInput(keyOrOpts) {
  if (Buffer.isBuffer(keyOrOpts) || typeof keyOrOpts === 'string') return { secret: keyOrOpts, aad: null };
  if (keyOrOpts && typeof keyOrOpts === 'object') {
    const secret = keyOrOpts.key !== undefined ? keyOrOpts.key : process.env.QUANTUM_PRIVACY_KEY;
    const aad = keyOrOpts.aad !== undefined ? keyOrOpts.aad : null;
    return { secret, aad };
  }
  return { secret: process.env.QUANTUM_PRIVACY_KEY, aad: null };
}

function deriveKey(secret, existingSalt) {
  if (!secret) {
    const err = new Error('Encryption key required (pass key or set QUANTUM_PRIVACY_KEY)');
    err.code = 'PRIVACY_KEY_REQUIRED';
    throw err;
  }
  if (Buffer.isBuffer(secret)) {
    if (secret.length !== KEY_BYTES) {
      const err = new Error(`Raw key Buffer must be exactly ${KEY_BYTES} bytes`);
      err.code = 'PRIVACY_KEY_INVALID';
      throw err;
    }
    return { key: secret, kdf: 'raw', salt: null };
  }
  const str = String(secret);
  if (/^[0-9a-f]{64}$/i.test(str) && !existingSalt) {
    return { key: Buffer.from(str, 'hex'), kdf: 'raw', salt: null };
  }
  const salt = existingSalt ? Buffer.from(existingSalt) : crypto.randomBytes(SALT_BYTES);
  const key = crypto.scryptSync(str, salt, KEY_BYTES);
  return { key, kdf: 'scrypt', salt };
}

function encrypt(data, keyOrOpts) {
  const { secret, aad } = resolveSecretInput(keyOrOpts);
  const { key, kdf, salt } = deriveKey(secret, null);
  const iv = crypto.randomBytes(IV_BYTES);
  const cipher = crypto.createCipheriv(ALG, key, iv, { authTagLength: TAG_BYTES });
  if (aad !== null && aad !== undefined) {
    cipher.setAAD(Buffer.from(typeof aad === 'string' ? aad : JSON.stringify(aad), 'utf8'));
  }
  const plaintext = Buffer.from(JSON.stringify(data), 'utf8');
  const ct = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  const tag = cipher.getAuthTag();
  const envelope = {
    v: ENVELOPE_VERSION,
    alg: ALG,
    kdf,
    iv: b64u(iv),
    tag: b64u(tag),
    ct: b64u(ct),
  };
  if (salt) envelope.salt = b64u(salt);
  return envelope;
}

function decryptStrict(envelope, keyOrOpts) {
  if (!envelope || typeof envelope !== 'object' || envelope.v !== ENVELOPE_VERSION || envelope.alg !== ALG) {
    const err = new Error('Invalid or unsupported encryption envelope (legacy base64 blobs are rejected)');
    err.code = 'INVALID_ENVELOPE';
    throw err;
  }
  const { secret, aad } = resolveSecretInput(keyOrOpts);
  const saltBuf = envelope.kdf === 'scrypt' ? b64uDecode(envelope.salt) : null;
  if (envelope.kdf === 'scrypt' && (!saltBuf || saltBuf.length !== SALT_BYTES)) {
    const err = new Error('Invalid scrypt salt');
    err.code = 'INVALID_ENVELOPE';
    throw err;
  }
  const { key } = deriveKey(secret, saltBuf);
  const iv = b64uDecode(envelope.iv);
  const tag = b64uDecode(envelope.tag);
  const ct = b64uDecode(envelope.ct);
  if (iv.length !== IV_BYTES || tag.length !== TAG_BYTES) {
    const err = new Error('Invalid IV or authentication tag length');
    err.code = 'INVALID_ENVELOPE';
    throw err;
  }
  const decipher = crypto.createDecipheriv(ALG, key, iv, { authTagLength: TAG_BYTES });
  decipher.setAuthTag(tag);
  if (aad !== null && aad !== undefined) {
    decipher.setAAD(Buffer.from(typeof aad === 'string' ? aad : JSON.stringify(aad), 'utf8'));
  }
  const pt = Buffer.concat([decipher.update(ct), decipher.final()]);
  return JSON.parse(pt.toString('utf8'));
}

function decrypt(envelope, keyOrOpts) {
  try {
    return decryptStrict(envelope, keyOrOpts);
  } catch (_) {
    return null;
  }
}

function pseudonymizeValue(val, salt) {
  const hash = crypto.createHmac('sha256', salt).update(String(val), 'utf8').digest('hex').slice(0, 16);
  return `pseudo_${hash}`;
}

function anonymize(data, opts = {}) {
  const salt = String(opts.salt || process.env.QUANTUM_PRIVACY_ANON_SALT || crypto.randomBytes(16).toString('hex'));
  const mode = opts.mode === 'redact' ? 'redact' : 'pseudonymize';
  let fieldsProcessed = 0;

  function walk(node, depth) {
    if (depth > 12 || node === null || node === undefined) return node;
    if (typeof node === 'string') {
      const nextEmail = node.replace(INLINE_EMAIL_RE, (m) => {
        fieldsProcessed += 1;
        return mode === 'redact' ? '[REDACTED_EMAIL]' : pseudonymizeValue(m.toLowerCase(), salt);
      });
      const nextIp = nextEmail.replace(INLINE_IPV4_RE, (m) => {
        fieldsProcessed += 1;
        return mode === 'redact' ? '[REDACTED_IP]' : pseudonymizeValue(m, salt);
      });
      return nextIp;
    }
    if (Array.isArray(node)) {
      return node.map((item) => walk(item, depth + 1));
    }
    if (typeof node === 'object') {
      const out = {};
      for (const [k, v] of Object.entries(node)) {
        if (SENSITIVE_KEY_RE.test(k)) {
          fieldsProcessed += 1;
          out[k] = v === null || v === undefined
            ? v
            : (mode === 'redact' ? '[REDACTED]' : pseudonymizeValue(String(v), salt));
        } else {
          out[k] = walk(v, depth + 1);
        }
      }
      return out;
    }
    return node;
  }

  const sanitized = walk(data, 0);
  if (sanitized && typeof sanitized === 'object' && !Array.isArray(sanitized)) {
    return {
      ...sanitized,
      __privacy: {
        anonymized: true,
        mode,
        fieldsProcessed,
        method: mode === 'redact' ? 'field-and-inline-redaction' : 'hmac-sha256-salted-pseudonymization',
      },
    };
  }
  return sanitized;
}

module.exports = {
  id: 'quantumResilientPrivacyLayer',
  title: 'Quantum-Resilient Privacy Layer',
  description: 'Criptare autentificată AES-256-GCM (IV aleatoriu + tag de integritate, fără fallback base64) și pseudonimizare/redactare PII reală.',
  getStatus: () => ({
    ok: true,
    id: 'quantumResilientPrivacyLayer',
    status: 'operational',
    alg: ALG,
    envelopeVersion: ENVELOPE_VERSION,
    quantumSafe: false,
    pqcSymmetricMargin: 'aes-256-grover-128bit-equivalent',
    keyConfigured: Boolean(process.env.QUANTUM_PRIVACY_KEY),
    autoEncrypt: true,
    autoAnonymize: true,
    honesty: {
      quantumHardware: false,
      legacyBase64Rejected: true,
      note: 'Authenticated AES-256-GCM symmetric encryption. For post-quantum asymmetric signatures use hybrid-pq-attest.js (ML-DSA-65).',
    },
  }),
  encrypt,
  decrypt,
  decryptStrict,
  anonymize,
};