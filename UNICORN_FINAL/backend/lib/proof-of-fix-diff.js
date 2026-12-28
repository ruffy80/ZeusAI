'use strict';

/**
 * PFS-DIFF/1.0 — Cryptographic Remediation Diff Bundle (pure helper under
 * UNICORN_FINAL/backend/lib/; zero timers, zero I/O, zero side effects).
 *
 * Computes deterministic SHA-256 commitments over normalized before/after HTTP
 * check snapshots, derives a flip bitmask (fixed / regressed / unchanged /
 * unverified), and refuses to issue a Verified Ed25519 signature unless at
 * least one check genuinely flipped from fail -> pass with zero regressions.
 *
 * Honesty note: original composition of canonical hashing + Ed25519 signatures
 * over measured HTTP remediation checks; not claimed as a world-first patent
 * or standard without independent prior-art clearance.
 */
const crypto = require('crypto');

const PROTOCOL = 'PFS-DIFF/1.0';

function stableStringify(value) {
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) return '[' + value.map(stableStringify).join(',') + ']';
  const keys = Object.keys(value).sort();
  return '{' + keys.map((k) => JSON.stringify(k) + ':' + stableStringify(value[k])).join(',') + '}';
}

function sha256Hex(str) {
  return crypto.createHash('sha256').update(String(str), 'utf8').digest('hex');
}

function normalizeArtifact(raw) {
  return String(raw === undefined || raw === null ? '' : raw)
    .replace(/\r\n/g, '\n')
    .replace(/[ \t]+/g, ' ')
    .trim();
}

function hashSnapshotChecks(snapshot) {
  const checks = Array.isArray(snapshot && snapshot.checks) ? snapshot.checks : [];
  const out = {};
  for (const c of checks) {
    if (!c || typeof c.id !== 'string' || !c.id.trim()) continue;
    const id = c.id.trim();
    const pass = Boolean(c.pass);
    const artifactHash = c.artifact !== undefined
      ? sha256Hex(normalizeArtifact(c.artifact))
      : (typeof c.artifactHash === 'string' ? c.artifactHash : null);
    out[id] = { id, pass, artifactHash };
  }
  return out;
}

function buildRemediationDiff({ domain, before, after, generatedAt } = {}) {
  const cleanDomain = String(domain || '').trim().toLowerCase();
  if (!cleanDomain) throw new Error('domain is required');
  const bMap = hashSnapshotChecks(before);
  const aMap = hashSnapshotChecks(after);
  const ids = Array.from(new Set([...Object.keys(bMap), ...Object.keys(aMap)])).sort();

  const fixed = [];
  const regressed = [];
  const unchanged = [];
  const unverified = [];
  let bitmask = 0n;

  for (let i = 0; i < ids.length; i += 1) {
    const id = ids[i];
    const b = bMap[id];
    const a = aMap[id];
    if (!b || !a) {
      unverified.push(id);
      continue;
    }
    if (!b.pass && a.pass) {
      fixed.push(id);
      bitmask |= (1n << BigInt(i));
    } else if (b.pass && !a.pass) {
      regressed.push(id);
    } else {
      unchanged.push(id);
    }
  }

  const beforeHash = sha256Hex(stableStringify(bMap));
  const afterHash = sha256Hex(stableStringify(aMap));
  const beforePass = Object.values(bMap).filter((x) => x.pass).length;
  const afterPass = Object.values(aMap).filter((x) => x.pass).length;
  const eligible = fixed.length > 0 && regressed.length === 0 && unverified.length === 0;

  const payload = {
    protocol: PROTOCOL,
    domain: cleanDomain,
    generatedAt: generatedAt || new Date().toISOString(),
    checkIds: ids,
    beforeHash,
    afterHash,
    beforePass,
    afterPass,
    passDelta: afterPass - beforePass,
    flipBitmaskHex: '0x' + bitmask.toString(16),
    fixed,
    regressed,
    unchanged,
    unverified,
    status: eligible ? 'verified_fix' : 'unverified',
    honestyNote: 'Verifies deterministic HTTP check flips only; does not guarantee search-engine citations or rankings.',
  };
  return {
    payload,
    payloadSha256: sha256Hex(stableStringify(payload)),
    eligibleForSignature: eligible,
  };
}

function signRemediationDiff(diffBundle, privateKeyPem, keyId = 'zeusai-pfs-diff') {
  if (!diffBundle || !diffBundle.payload || !diffBundle.eligibleForSignature) {
    throw new Error('Cannot sign unverified remediation diff (requires >=1 fixed, 0 regressed, 0 unverified)');
  }
  const canonical = stableStringify(diffBundle.payload);
  const sig = crypto.sign(null, Buffer.from(canonical, 'utf8'), privateKeyPem).toString('base64url');
  return {
    protocol: PROTOCOL,
    keyId: String(keyId),
    alg: 'Ed25519',
    payload: diffBundle.payload,
    payloadSha256: sha256Hex(canonical),
    signature: sig,
  };
}

function verifyRemediationDiff(signedBundle, publicKeyPem) {
  if (!signedBundle || signedBundle.alg !== 'Ed25519' || !signedBundle.payload || !signedBundle.signature) {
    return { ok: false, reason: 'invalid_envelope' };
  }
  if (signedBundle.payload.status !== 'verified_fix') {
    return { ok: false, reason: 'not_verified_fix' };
  }
  const canonical = stableStringify(signedBundle.payload);
  const actualHash = sha256Hex(canonical);
  if (signedBundle.payloadSha256 !== actualHash) {
    return { ok: false, reason: 'payload_hash_mismatch' };
  }
  try {
    const valid = crypto.verify(
      null,
      Buffer.from(canonical, 'utf8'),
      publicKeyPem,
      Buffer.from(signedBundle.signature, 'base64url')
    );
    return valid ? { ok: true, payloadSha256: actualHash } : { ok: false, reason: 'signature_invalid' };
  } catch (err) {
    return { ok: false, reason: 'verify_error', error: String((err && err.message) || err) };
  }
}

module.exports = {
  PROTOCOL,
  stableStringify,
  buildRemediationDiff,
  signRemediationDiff,
  verifyRemediationDiff,
};
