// =====================================================================
// OWNERSHIP: Acest fișier este proprietatea exclusivă a lui Vladoi Ionut
// Email: vladoi_ionut@yahoo.com
// BTC Address: bc1q4f7e66z87mdfj56kz0dj5hvcnpmh0qh4wuv22e
// Data: 2026-05-05T20:11:21.009Z
// Orice copiere, modificare sau distribuție neautorizată este interzisă.
// =====================================================================

'use strict';

// Temporal Data Sovereignty — Real time-bound & purpose-bound data access policy engine.
const policies = new Map();

function normalizePolicy(policy) {
  if (typeof policy === 'string') {
    return {
      policy,
      validFrom: null,
      expiresAt: null,
      allowedPurposes: null,
      allowedRegions: null,
    };
  }
  const p = policy && typeof policy === 'object' ? policy : {};
  return {
    policy: String(p.policy || p.mode || 'default'),
    validFrom: p.validFrom ? String(p.validFrom) : null,
    expiresAt: p.expiresAt ? String(p.expiresAt) : null,
    allowedPurposes: Array.isArray(p.allowedPurposes) ? p.allowedPurposes.map(String) : null,
    allowedRegions: Array.isArray(p.allowedRegions) ? p.allowedRegions.map(String) : null,
  };
}

function setPolicy(user, dataId, policy) {
  if (!dataId) throw new Error('dataId is required');
  const norm = normalizePolicy(policy);
  const entry = {
    user: user !== undefined ? user : null,
    dataId: String(dataId),
    policy: norm.policy,
    validFrom: norm.validFrom,
    expiresAt: norm.expiresAt,
    allowedPurposes: norm.allowedPurposes,
    allowedRegions: norm.allowedRegions,
    revoked: false,
    revokedAt: null,
    setAt: new Date().toISOString(),
  };
  policies.set(entry.dataId, entry);
  return { ...entry };
}

function getPolicy(dataId) {
  const key = String(dataId || '');
  const stored = policies.get(key);
  if (!stored) {
    return {
      dataId: key,
      policy: 'default',
      found: false,
      revoked: false,
      checkedAt: new Date().toISOString(),
    };
  }
  return {
    ...stored,
    found: true,
    checkedAt: new Date().toISOString(),
  };
}

function revokePolicy(dataId, actor) {
  const key = String(dataId || '');
  const stored = policies.get(key);
  if (!stored) return { ok: false, dataId: key, reason: 'policy_not_found' };
  if (actor && stored.user && String(actor) !== String(stored.user)) {
    return { ok: false, dataId: key, reason: 'unauthorized_actor' };
  }
  stored.revoked = true;
  stored.revokedAt = new Date().toISOString();
  return { ok: true, dataId: key, revokedAt: stored.revokedAt };
}

function checkAccess(dataId, ctx = {}) {
  const rec = getPolicy(dataId);
  const nowMs = ctx.now !== undefined ? new Date(ctx.now).getTime() : Date.now();
  if (rec.revoked) return { allowed: false, reason: 'policy_revoked', policy: rec.policy };
  if (rec.policy === 'private' && (!ctx.actor || (rec.user && String(ctx.actor) !== String(rec.user)))) {
    return { allowed: false, reason: 'private_owner_only', policy: rec.policy };
  }
  if (rec.validFrom && nowMs < new Date(rec.validFrom).getTime()) {
    return { allowed: false, reason: 'not_yet_valid', policy: rec.policy };
  }
  if (rec.expiresAt && nowMs >= new Date(rec.expiresAt).getTime()) {
    return { allowed: false, reason: 'policy_expired', policy: rec.policy };
  }
  if (Array.isArray(rec.allowedPurposes) && ctx.purpose && !rec.allowedPurposes.includes(String(ctx.purpose))) {
    return { allowed: false, reason: 'purpose_not_allowed', policy: rec.policy };
  }
  if (Array.isArray(rec.allowedRegions) && ctx.region && !rec.allowedRegions.includes(String(ctx.region))) {
    return { allowed: false, reason: 'region_not_allowed', policy: rec.policy };
  }
  return { allowed: true, reason: rec.found ? 'policy_satisfied' : 'default_allow', policy: rec.policy };
}

module.exports = {
  id: 'temporalDataSovereignty',
  title: 'Temporal Data Sovereignty',
  description: 'Motor real de politici de acces cu ferestre temporale (validFrom/expiresAt), scopuri, regiuni și revocare.',
  getStatus: () => ({
    ok: true,
    status: 'operational',
    timeControl: true,
    userControl: true,
    policyCount: policies.size,
    honesty: { inMemoryStore: true },
  }),
  setPolicy,
  getPolicy,
  revokePolicy,
  checkAccess,
};