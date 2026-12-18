// =====================================================================
// OWNERSHIP: Acest fișier este proprietatea exclusivă a lui Vladoi Ionut
// Email: vladoi_ionut@yahoo.com
// BTC Address: bc1q4f7e66z87mdfj56kz0dj5hvcnpmh0qh4wuv22e
// Data: 2026-07-10T14:57:37.350Z
// Orice copiere, modificare sau distribuție neautorizată este interzisă.
// =====================================================================

'use strict';

const crypto = require('crypto');

const NAME = 'zk-revenue-proof';
const VERSION = 1;
const MIN_TTL_MS = 5 * 60 * 1000;
const MAX_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const configuredTtlMs = Number(process.env.ZK_REVENUE_PROOF_TTL_MS || 24 * 60 * 60 * 1000);
const DEFAULT_TTL_MS = Number.isFinite(configuredTtlMs)
  ? Math.min(MAX_TTL_MS, Math.max(MIN_TTL_MS, configuredTtlMs))
  : 24 * 60 * 60 * 1000;

const deps = { realityMetrics: null };
const state = {
  proofsIssued: 0,
  proofsVerified: 0,
  proofsFailed: 0,
  lastProofAt: 0,
  lastError: null,
};

function configure(nextDeps = {}) {
  Object.assign(deps, nextDeps || {});
  return { ok: true, name: NAME };
}

function _safe(fn, fallback = null) {
  try { return fn(); } catch (_) { return fallback; }
}

function _secret() {
  const secret = String(process.env.ZK_REVENUE_PROOF_SECRET || '');
  return secret.length >= 32 ? secret : null;
}

function _canonical(value) {
  if (value === null || value === undefined) return 'null';
  if (Array.isArray(value)) return '[' + value.map(_canonical).join(',') + ']';
  if (typeof value === 'object') {
    const keys = Object.keys(value).sort();
    return '{' + keys.map((k) => JSON.stringify(k) + ':' + _canonical(value[k])).join(',') + '}';
  }
  return JSON.stringify(value);
}

function _sha256(input) {
  return crypto.createHash('sha256').update(String(input)).digest('hex');
}

function _hmac(input, secret) {
  return crypto.createHmac('sha256', secret).update(String(input)).digest('hex');
}

function _realityMetrics() {
  const provider = deps.realityMetrics || _safe(() => require('./reality-metrics'), null);
  if (!provider || typeof provider.snapshot !== 'function') return null;
  const snapshot = _safe(() => provider.snapshot(), null);
  const paidUsd = Number(snapshot && snapshot.revenue && snapshot.revenue.paidUsd);
  const paidOrders = Number(snapshot && snapshot.orders && snapshot.orders.paid);
  const paid30dUsd = snapshot && snapshot.revenue && snapshot.revenue.paid30dUsd == null
    ? NaN
    : Number(snapshot && snapshot.revenue && snapshot.revenue.paid30dUsd);
  const paid30dOrders = snapshot && snapshot.orders && snapshot.orders.paid30d == null
    ? NaN
    : Number(snapshot && snapshot.orders && snapshot.orders.paid30d);
  if (!snapshot || snapshot.ok !== true
      || !Number.isFinite(paidUsd) || paidUsd < 0
      || !Number.isFinite(paidOrders) || paidOrders < 0
      || !Number.isFinite(paid30dUsd) || paid30dUsd < 0
      || !Number.isFinite(paid30dOrders) || paid30dOrders < 0) return null;
  return {
    paidUsd,
    paidOrders,
    paid30dUsd,
    paid30dOrders,
    source: String(snapshot.source || 'reality-metrics').slice(0, 160),
  };
}

function _collectRevenueSnapshot() {
  const evidence = _realityMetrics();
  if (!evidence) return { available: false };
  return {
    available: true,
    generatedAt: new Date().toISOString(),
    verifiedPaidUsdAllTime: evidence.paidUsd,
    verifiedPaidOrdersAllTime: evidence.paidOrders,
    verifiedPaidUsdTrailing30d: evidence.paid30dUsd,
    verifiedPaidOrdersTrailing30d: evidence.paid30dOrders,
    evidenceSource: evidence.source,
  };
}

function _buildProof(input = {}) {
  const snapshot = _collectRevenueSnapshot();
  if (!snapshot.available) return { ok: false, error: 'verified_revenue_source_unavailable' };
  const secret = _secret();
  if (!secret) return { ok: false, error: 'zk_revenue_proof_secret_missing_or_too_short' };
  const providedThresholds = [input.minimumMonthlyRevenueUsd, input.minimumTrailing30dRevenueUsd]
    .filter((value) => value !== undefined)
    .map(Number);
  const requestedMinimum = providedThresholds.length ? providedThresholds[0] : 0;
  if (providedThresholds.some((value) => !Number.isFinite(value) || value < 0)
      || providedThresholds.some((value) => Math.abs(value - requestedMinimum) > 0.000001)) {
    return { ok: false, error: 'minimum_verified_revenue_usd_invalid' };
  }
  const requestedTtlMs = input.ttlMs === undefined ? DEFAULT_TTL_MS : Number(input.ttlMs);
  if (!Number.isFinite(requestedTtlMs)) return { ok: false, error: 'ttl_ms_invalid' };
  const minRevenue = requestedMinimum;
  const disclosure = String(input.disclosure || 'minimum-only').slice(0, 120);
  const ttlMs = Math.min(MAX_TTL_MS, Math.max(MIN_TTL_MS, requestedTtlMs));
  const generatedAt = Date.now();
  const expiresAt = generatedAt + ttlMs;
  const claims = {
    verifiedPaidUsdAllTime: snapshot.verifiedPaidUsdAllTime,
    verifiedPaidOrdersAllTime: snapshot.verifiedPaidOrdersAllTime,
    verifiedPaidUsdTrailing30d: snapshot.verifiedPaidUsdTrailing30d,
    verifiedPaidOrdersTrailing30d: snapshot.verifiedPaidOrdersTrailing30d,
    satisfiesMinimumRevenue: snapshot.verifiedPaidUsdTrailing30d >= minRevenue,
    minimumMonthlyRevenueUsd: minRevenue,
    revenuePeriod: 'trailing 30 days',
    measurementWindowDays: 30,
    currency: 'USD',
    disclosure,
  };
  const witness = {
    version: VERSION,
    type: 'signed-revenue-attestation',
    generatedAt,
    expiresAt,
    claims,
    evidenceSource: snapshot.evidenceSource,
  };
  const commitment = _sha256(_canonical(witness));
  const proofId = _sha256(commitment + ':' + String(generatedAt)).slice(0, 24);
  const signature = _hmac(commitment + ':' + proofId + ':' + String(expiresAt), secret);

  state.proofsIssued += 1;
  state.lastProofAt = generatedAt;
  return {
    ok: true,
    proof: {
      id: proofId,
      version: VERSION,
      kind: 'zk-revenue-proof-v1',
      generatedAt: new Date(generatedAt).toISOString(),
      expiresAt: new Date(expiresAt).toISOString(),
      commitment,
      signature,
      claims,
      evidenceSource: snapshot.evidenceSource,
      verifier: '/api/zk-revenue-proof/process',
      note: 'HMAC-signed aggregate attestation; verification requires the configured server secret. This is not a zero-knowledge proof.',
    },
  };
}

function _verifyProof(input = {}) {
  const proof = input.proof || input;
  if (!proof || typeof proof !== 'object') return { ok: false, verified: false, error: 'missing_proof' };
  const secret = _secret();
  if (!secret) return { ok: false, verified: false, error: 'zk_revenue_proof_secret_missing_or_too_short' };
  if (Number(proof.version) !== VERSION || proof.kind !== `zk-revenue-proof-v${VERSION}`) {
    state.proofsFailed += 1;
    return { ok: false, verified: false, error: 'unsupported_proof_version' };
  }
  const generatedAt = Date.parse(proof.generatedAt || '');
  const expiresAt = Date.parse(proof.expiresAt || '');
  if (!Number.isFinite(generatedAt) || !Number.isFinite(expiresAt)) {
    state.proofsFailed += 1;
    return { ok: false, verified: false, error: 'invalid_timestamps' };
  }
  const now = Date.now();
  const lifetimeMs = expiresAt - generatedAt;
  if (now > expiresAt || generatedAt > now + 5 * 60 * 1000
      || lifetimeMs < MIN_TTL_MS || lifetimeMs > MAX_TTL_MS) {
    state.proofsFailed += 1;
    return { ok: false, verified: false, error: 'proof_expired_or_invalid' };
  }

  const claims = proof.claims || {};
  const paidUsd = Number(claims.verifiedPaidUsdAllTime);
  const paidOrders = Number(claims.verifiedPaidOrdersAllTime);
  const paid30dUsd = Number(claims.verifiedPaidUsdTrailing30d);
  const paid30dOrders = Number(claims.verifiedPaidOrdersTrailing30d);
  const providedThresholds = [input.minimumMonthlyRevenueUsd, input.minimumTrailing30dRevenueUsd]
    .filter((value) => value !== undefined)
    .map(Number);
  const min = providedThresholds.length
    ? providedThresholds[0]
    : Number(claims.minimumMonthlyRevenueUsd || 0);
  if (!Number.isFinite(min) || min < 0
      || providedThresholds.some((value) => !Number.isFinite(value) || value < 0)
      || providedThresholds.some((value) => Math.abs(value - min) > 0.000001)
      || !Number.isFinite(paidUsd) || paidUsd < 0
      || !Number.isFinite(paidOrders) || paidOrders < 0
      || !Number.isFinite(paid30dUsd) || paid30dUsd < 0
      || !Number.isFinite(paid30dOrders) || paid30dOrders < 0
      || claims.revenuePeriod !== 'trailing 30 days'
      || Number(claims.measurementWindowDays) !== 30
      || claims.currency !== 'USD') {
    state.proofsFailed += 1;
    return { ok: false, verified: false, error: 'invalid_revenue_claims_or_threshold' };
  }

  const witness = {
    version: Number(proof.version || VERSION),
    type: 'signed-revenue-attestation',
    generatedAt,
    expiresAt,
    claims,
    evidenceSource: String(proof.evidenceSource || ''),
  };
  const recomputedCommitment = _sha256(_canonical(witness));
  if (recomputedCommitment !== String(proof.commitment || '')) {
    state.proofsFailed += 1;
    return { ok: false, verified: false, error: 'commitment_mismatch' };
  }

  const expectedSig = _hmac(recomputedCommitment + ':' + String(proof.id || '') + ':' + String(expiresAt), secret);
  const providedSig = String(proof.signature || '');
  const verifiedSig = providedSig.length === expectedSig.length
    && crypto.timingSafeEqual(Buffer.from(providedSig), Buffer.from(expectedSig));
  if (!verifiedSig) {
    state.proofsFailed += 1;
    return { ok: false, verified: false, error: 'signature_invalid' };
  }

  state.proofsVerified += 1;
  return {
    ok: true,
    verified: true,
    satisfiesMinimumRevenue: paid30dUsd >= min,
    verifiedPaidUsdAllTime: paidUsd,
    verifiedPaidUsdTrailing30d: paid30dUsd,
    minimumMonthlyRevenueUsd: min,
    revenuePeriod: 'trailing 30 days',
    expiresAt: new Date(expiresAt).toISOString(),
  };
}

function getStatus() {
  const snapshot = _collectRevenueSnapshot();
  return {
    ok: true,
    name: NAME,
    version: VERSION,
    proofReady: Boolean(snapshot.available && _secret()),
    evidenceAvailable: Boolean(snapshot.available),
    verifiedPaidUsdAllTime: snapshot.available ? snapshot.verifiedPaidUsdAllTime : null,
    verifiedPaidOrdersAllTime: snapshot.available ? snapshot.verifiedPaidOrdersAllTime : null,
    verifiedPaidUsdTrailing30d: snapshot.available ? snapshot.verifiedPaidUsdTrailing30d : null,
    verifiedPaidOrdersTrailing30d: snapshot.available ? snapshot.verifiedPaidOrdersTrailing30d : null,
    measurementWindowDays: snapshot.available ? 30 : null,
    evidenceSource: snapshot.available ? snapshot.evidenceSource : null,
    proofSemantics: 'HMAC-signed aggregate attestation; not zero-knowledge',
    proofsIssued: state.proofsIssued,
    proofsVerified: state.proofsVerified,
    proofsFailed: state.proofsFailed,
    lastProofAt: state.lastProofAt ? new Date(state.lastProofAt).toISOString() : null,
    lastError: state.lastError,
  };
}

async function runAction(input = {}) {
  const action = String(input.action || 'status').toLowerCase();
  try {
    if (action === 'generate' || action === 'issue-proof') return _buildProof(input);
    if (action === 'verify' || action === 'verify-proof') return _verifyProof(input);
    return getStatus();
  } catch (e) {
    state.lastError = e && e.message ? e.message : String(e);
    return { ok: false, error: state.lastError };
  }
}

module.exports = { name: NAME, configure, getStatus, process: runAction, runAction };
