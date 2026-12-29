// =====================================================================
// OWNERSHIP: Acest fișier este proprietatea exclusivă a lui Vladoi Ionut
// Email: vladoi_ionut@yahoo.com
// BTC Address: bc1q4f7e66z87mdfj56kz0dj5hvcnpmh0qh4wuv22e
// Data: 2026-05-05T20:11:21.009Z
// Orice copiere, modificare sau distribuție neautorizată este interzisă.
// =====================================================================

'use strict';

// Self-Evolving Law Engine — Versioned organizational/platform governance rule registry
// with immutable SHA-256 rule history and deterministic compliance evaluation.
// NOTE: Models internal platform policies only — NOT sovereign/statutory legal authority.
const crypto = require('crypto');

const rules = new Map();

function ruleHash(obj) {
  return crypto.createHash('sha256').update(JSON.stringify(obj, Object.keys(obj).sort()), 'utf8').digest('hex');
}

function proposeLaw(law) {
  if (!law || (typeof law !== 'string' && typeof law !== 'object')) {
    throw new Error('Rule definition is required');
  }
  const def = typeof law === 'string'
    ? { title: law, requiredFields: [], forbiddenPatterns: [], scope: 'platform' }
    : {
      title: String(law.title || law.name || 'Untitled rule'),
      scope: String(law.scope || 'platform'),
      requiredFields: Array.isArray(law.requiredFields) ? law.requiredFields.map(String) : [],
      forbiddenPatterns: Array.isArray(law.forbiddenPatterns) ? law.forbiddenPatterns.map(String) : [],
    };
  const lawId = (typeof law === 'object' && law.id) ? String(law.id) : `rule-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;
  const proposedAt = new Date().toISOString();
  const hash = ruleHash({ lawId, version: 1, title: def.title, scope: def.scope, prevHash: null, proposedAt });
  const record = {
    lawId,
    law,
    title: def.title,
    scope: def.scope,
    requiredFields: def.requiredFields,
    forbiddenPatterns: def.forbiddenPatterns,
    version: 1,
    status: 'proposed',
    proposedAt,
    updatedAt: proposedAt,
    history: [{ version: 1, hash, prevHash: null, at: proposedAt, note: 'initial-proposal' }],
  };
  rules.set(lawId, record);
  return { ...record, history: [...record.history] };
}

function evolveLaw(lawId, patch = {}) {
  const existing = rules.get(String(lawId));
  if (!existing) {
    return { lawId, evolvedAt: new Date().toISOString(), status: 'not_found' };
  }
  const evolvedAt = new Date().toISOString();
  const prev = existing.history[existing.history.length - 1];
  const nextVersion = existing.version + 1;
  if (patch.title) existing.title = String(patch.title);
  if (patch.scope) existing.scope = String(patch.scope);
  if (Array.isArray(patch.requiredFields)) existing.requiredFields = patch.requiredFields.map(String);
  if (Array.isArray(patch.forbiddenPatterns)) existing.forbiddenPatterns = patch.forbiddenPatterns.map(String);
  existing.version = nextVersion;
  existing.status = 'evolved';
  existing.updatedAt = evolvedAt;
  const hash = ruleHash({ lawId: existing.lawId, version: nextVersion, title: existing.title, scope: existing.scope, prevHash: prev.hash, evolvedAt });
  existing.history.push({ version: nextVersion, hash, prevHash: prev.hash, at: evolvedAt, note: String(patch.note || 'rule-update') });
  return { ...existing, evolvedAt, history: [...existing.history] };
}

function evaluateCompliance(context = {}) {
  const violations = [];
  const text = JSON.stringify(context);
  for (const r of rules.values()) {
    for (const field of r.requiredFields) {
      if (context[field] === undefined || context[field] === null || context[field] === '') {
        violations.push({ lawId: r.lawId, title: r.title, reason: `missing_required_field:${field}` });
      }
    }
    for (const pat of r.forbiddenPatterns) {
      if (text.toLowerCase().includes(pat.toLowerCase())) {
        violations.push({ lawId: r.lawId, title: r.title, reason: `forbidden_pattern:${pat}` });
      }
    }
  }
  return { ok: violations.length === 0, evaluatedRules: rules.size, violations };
}

function getLaw(lawId) {
  return rules.get(String(lawId)) || null;
}

function listLaws() {
  return Array.from(rules.values()).map((r) => ({ ...r, history: [...r.history] }));
}

module.exports = {
  id: 'selfEvolvingLawEngine',
  title: 'Self-Evolving Law Engine',
  description: 'Registru versionat de politici/reguli interne cu istoric SHA-256 și verificare deterministă de conformitate.',
  getStatus: () => ({
    ok: true,
    status: 'operational',
    selfEvolving: false,
    aiLaw: false,
    global: false,
    ruleCount: rules.size,
    honesty: { internalPolicyRegistryOnly: true, statutoryAuthority: false },
  }),
  proposeLaw,
  evolveLaw,
  evaluateCompliance,
  getLaw,
  listLaws,
};