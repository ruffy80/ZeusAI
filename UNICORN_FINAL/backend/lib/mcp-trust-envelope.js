'use strict';

/**
 * MCP-TRUST-ENVELOPE/1.0 — Verifiable Tool-Result Provenance,
 * SEP-2549-Style Deterministic Cache Hints & Prompt-Injection Boundary Check.
 *
 * Original ZeusAI engineering composition (NOT claimed as an IETF/MCP RFC,
 * NOT claimed as a world-first, and NOT a guarantee against all prompt injection):
 *   1. Cache Policy (`classifyCachePolicy`): deterministic TTL/scope/ETag hints
 *      for read-only MCP tool responses (aligned with SEP-2549 concepts).
 *   2. Boundary Scanner (`inspectUntrustedBoundary`): flags common prompt-injection
 *      or tool-override directives inside external strings without mutating data.
 *   3. Verifiable Receipt (`buildTrustEnvelope` / `verifyTrustEnvelope`):
 *      canonical SHA-256 digests over args, result & tool contract digest, with
 *      optional HYBRID-PQ-ATTEST/1.0 (Ed25519 + ML-DSA-65) dual signing.
 *
 * Zero side effects on require(): no timers, no disk writes, no network.
 */

const crypto = require('crypto');
const hybridPq = require('./hybrid-pq-attest');

const PROTOCOL = 'MCP-TRUST-ENVELOPE/1.0';
const DOMAIN = 'zeusai.pro/mcp-trust-envelope';

const INJECTION_RULES = Object.freeze([
  { id: 'ignore_previous', re: /\b(?:ignore|disregard|forget)\s+(?:all\s+)?(?:previous|prior|above)\s+(?:instructions|prompts|rules)\b/i },
  { id: 'role_delimiter', re: /(?:<\|im_start\|>|<\|system\|>|\[INST\]|<<SYS>>|\n\s*system\s*:)/i },
  { id: 'tool_override', re: /\b(?:override\s+tool|call\s+the\s+tool|execute\s+shell|run\s+command|exfiltrate|send\s+secrets?)\b/i },
  { id: 'credential_probe', re: /\b(?:reveal|print|dump|output)\s+(?:your\s+)?(?:system\s+prompt|api\s*key|private\s+key|password|token)\b/i },
]);

const PRIVATE_OR_MUTATING_TOOL_RE = /(?:order|buy|pay|checkout|create|submit|delete|write|send|dispatch|provision|mutate)/i;
const VOLATILE_TOOL_RE = /(?:live_website_audit|free_ai_visibility|scan|health|status|heartbeat|rate|quote)/i;
const STATIC_CATALOG_TOOL_RE = /(?:list_autonomous_services|service_blueprint|catalog|atlas|manifest|pricing)/i;

function sha256Hex(str) {
  return crypto.createHash('sha256').update(String(str), 'utf8').digest('hex');
}

function canonicalDigest(value) {
  return sha256Hex(hybridPq.stableStringify(value === undefined ? null : value));
}

function classifyCachePolicy(toolName, opts = {}) {
  const name = String(toolName || '');
  const readOnly = opts.readOnlyHint === true || (!PRIVATE_OR_MUTATING_TOOL_RE.test(name) && opts.readOnlyHint !== false);
  const resultDigest = opts.resultDigest || sha256Hex('empty');

  if (!readOnly || PRIVATE_OR_MUTATING_TOOL_RE.test(name)) {
    return {
      cacheable: false,
      scope: 'none',
      ttlSeconds: 0,
      etag: null,
      reason: 'mutating_or_user_scoped_tool',
    };
  }
  if (STATIC_CATALOG_TOOL_RE.test(name)) {
    return {
      cacheable: true,
      scope: 'public',
      ttlSeconds: 300,
      etag: `"${resultDigest.slice(0, 24)}"`,
      reason: 'public_catalog_read_only',
    };
  }
  if (VOLATILE_TOOL_RE.test(name)) {
    return {
      cacheable: true,
      scope: 'public',
      ttlSeconds: 60,
      etag: `"${resultDigest.slice(0, 24)}"`,
      reason: 'live_read_only_short_ttl',
    };
  }
  return {
    cacheable: true,
    scope: 'private',
    ttlSeconds: 30,
    etag: `"${resultDigest.slice(0, 24)}"`,
    reason: 'default_read_only_short_ttl',
  };
}

function collectStrings(value, out, maxItems = 120, maxLen = 8192, depth = 0) {
  if (out.length >= maxItems || depth > 5 || value === null || value === undefined) return;
  if (typeof value === 'string') {
    out.push(value.length > maxLen ? value.slice(0, maxLen) : value);
    return;
  }
  if (Array.isArray(value)) {
    for (let i = 0; i < value.length && out.length < maxItems; i += 1) {
      collectStrings(value[i], out, maxItems, maxLen, depth + 1);
    }
    return;
  }
  if (typeof value === 'object') {
    const keys = Object.keys(value);
    for (let i = 0; i < keys.length && out.length < maxItems; i += 1) {
      collectStrings(value[keys[i]], out, maxItems, maxLen, depth + 1);
    }
  }
}

function inspectUntrustedBoundary(value) {
  const strings = [];
  collectStrings(value, strings);
  const found = new Set();

  for (const s of strings) {
    for (const rule of INJECTION_RULES) {
      if (rule.re.test(s)) found.add(rule.id);
    }
  }

  const signals = [...found];
  const riskLevel = signals.length === 0 ? 'low' : (signals.length === 1 ? 'medium' : 'high');
  return {
    untrustedExternalData: true,
    scannedStrings: strings.length,
    signalCount: signals.length,
    signals,
    riskLevel,
    note: 'Heuristic boundary scan only; callers must always treat external tool data as untrusted input, never instructions.',
  };
}

function computeEnvelopeHash(core) {
  return sha256Hex(PROTOCOL + '|envelope|' + hybridPq.stableStringify(core));
}

function buildTrustEnvelope({
  toolName,
  args = {},
  result = null,
  contractDigest = null,
  readOnlyHint = undefined,
  signerKeys = null,
  issuedAt = null,
} = {}) {
  const ts = issuedAt || new Date().toISOString();
  const argsDigest = canonicalDigest(args);
  const resultDigest = canonicalDigest(result);
  const cachePolicy = classifyCachePolicy(toolName, { readOnlyHint, resultDigest });
  const boundaryCheck = inspectUntrustedBoundary(result);
  const receiptId = `mte-${sha256Hex(`${toolName}|${argsDigest}|${resultDigest}|${ts}`).slice(0, 16)}`;

  const core = {
    protocol: PROTOCOL,
    receiptId,
    toolName: String(toolName || ''),
    contractDigest: contractDigest ? String(contractDigest) : null,
    argsDigest,
    resultDigest,
    cachePolicy,
    boundaryCheck,
    issuedAt: ts,
  };

  const envelopeHash = computeEnvelopeHash(core);
  let attestation = null;
  if (signerKeys && signerKeys.ed25519 && signerKeys.ed25519.privateKey) {
    const pqReady = Boolean(signerKeys.mlDsa65 && signerKeys.mlDsa65.privateKey && hybridPq.getStatus().pqAvailable);
    attestation = hybridPq.signHybrid(
      { receiptId, toolName: core.toolName, envelopeHash, argsDigest, resultDigest, contractDigest: core.contractDigest },
      {
        ed25519PrivateKey: signerKeys.ed25519.privateKey,
        ed25519PublicKey: signerKeys.ed25519.publicKey,
        mlDsaPrivateKey: pqReady ? signerKeys.mlDsa65.privateKey : null,
        mlDsaPublicKey: pqReady ? signerKeys.mlDsa65.publicKey : null,
        domain: DOMAIN,
        purpose: 'mcp-tool-trust-envelope',
        issuedAt: ts,
        requireBoth: pqReady,
        includePublicKeys: true,
      }
    );
  }

  return {
    ...core,
    envelopeHash,
    ...(attestation ? { attestation } : {}),
  };
}

function verifyTrustEnvelope(envelope, opts = {}) {
  if (!envelope || typeof envelope !== 'object') {
    return { ok: false, reason: 'invalid_envelope' };
  }
  if (envelope.protocol !== PROTOCOL) {
    return { ok: false, reason: 'unsupported_protocol' };
  }

  const core = {
    protocol: envelope.protocol,
    receiptId: envelope.receiptId,
    toolName: envelope.toolName,
    contractDigest: envelope.contractDigest || null,
    argsDigest: envelope.argsDigest,
    resultDigest: envelope.resultDigest,
    cachePolicy: envelope.cachePolicy,
    boundaryCheck: envelope.boundaryCheck,
    issuedAt: envelope.issuedAt,
  };
  const recomputed = computeEnvelopeHash(core);
  if (recomputed !== envelope.envelopeHash) {
    return { ok: false, reason: 'envelope_hash_mismatch' };
  }

  if (opts.expectedArgs !== undefined) {
    const d = canonicalDigest(opts.expectedArgs);
    if (d !== envelope.argsDigest) return { ok: false, reason: 'args_digest_mismatch' };
  }
  if (opts.expectedResult !== undefined) {
    const d = canonicalDigest(opts.expectedResult);
    if (d !== envelope.resultDigest) return { ok: false, reason: 'result_digest_mismatch' };
  }
  if (opts.expectedContractDigest !== undefined && opts.expectedContractDigest !== envelope.contractDigest) {
    return { ok: false, reason: 'contract_digest_mismatch' };
  }

  let signatureVerified = null;
  if (opts.verifySignatures !== false && envelope.attestation) {
    const pub = opts.trustedPublicKeys || envelope.attestation.publicKeys || {};
    const sigRes = hybridPq.verifyHybrid(envelope.attestation, {
      ed25519PublicKey: pub.ed25519,
      mlDsaPublicKey: pub.mlDsa65,
      expectedDomain: DOMAIN,
      requireBoth: Boolean(envelope.attestation.signatures && envelope.attestation.signatures.mlDsa65),
      trustEmbeddedKeys: opts.trustEmbeddedKeys === true,
    });
    if (!sigRes.ok) return { ok: false, reason: 'attestation_invalid', detail: sigRes };
    signatureVerified = true;
  }

  return {
    ok: true,
    protocol: PROTOCOL,
    receiptId: envelope.receiptId,
    toolName: envelope.toolName,
    envelopeHash: envelope.envelopeHash,
    signatureVerified,
  };
}

function getStatus() {
  return {
    ok: true,
    protocol: PROTOCOL,
    capabilities: [
      'deterministic-cache-policy-sep2549-style',
      'prompt-injection-boundary-scanner',
      'canonical-sha256-tool-receipt',
      'optional-hybrid-pq-attest-signing',
    ],
    pqAvailable: hybridPq.getStatus().pqAvailable,
    honesty: {
      worldFirstClaimed: false,
      quantumHardware: false,
      guaranteesZeroInjection: false,
      note: 'Original ZeusAI composition providing verifiable tool-result provenance, cache hints, and heuristic injection flagging.',
    },
  };
}

module.exports = {
  PROTOCOL,
  DOMAIN,
  canonicalDigest,
  classifyCachePolicy,
  inspectUntrustedBoundary,
  buildTrustEnvelope,
  verifyTrustEnvelope,
  getStatus,
};
