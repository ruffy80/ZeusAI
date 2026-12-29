// =====================================================================
// OWNERSHIP: Acest fișier este proprietatea exclusivă a lui Vladoi Ionut
// Email: vladoi_ionut@yahoo.com
// BTC Address: bc1q4f7e66z87mdfj56kz0dj5hvcnpmh0qh4wuv22e
// Data: 2026-05-06T14:29:22.958Z
// Orice copiere, modificare sau distribuție neautorizată este interzisă.
// =====================================================================

'use strict';

// AI Self-Governance Protocol (SGP) Module
// Upgraded: keeps honest 'pending' / 'unavailable' when LLM auditor is offline,
// AND runs deterministic local security/secret/PII checks (localChecks).
const qsl = require('../QuantumSecurityLayer');

const SECRET_RE = /(?:sk-[A-Za-z0-9]{20,}|ghp_[A-Za-z0-9]{20,}|AKIA[0-9A-Z]{16}|-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----)/;

function runLocalPolicyChecks(context) {
  const serialized = typeof context === 'string' ? context : JSON.stringify(context || {});
  const findings = [];
  if (SECRET_RE.test(serialized)) {
    findings.push({ severity: 'critical', kind: 'secret_leak_pattern', detail: 'Potential credential/private key material found in context' });
  }
  const reqCheck = qsl.inspectRequest({
    path: (context && typeof context === 'object' && context.path) ? context.path : '/',
    body: context && typeof context === 'object' ? context : undefined,
  });
  for (const sig of reqCheck.signals) {
    findings.push({ severity: sig.weight >= 80 ? 'high' : 'medium', kind: sig.kind, detail: sig.detail });
  }
  return {
    ok: findings.length === 0,
    riskScore: reqCheck.riskScore,
    findings,
  };
}

module.exports = {
  id: 'ai-self-governance-protocol',
  name: 'AI Self-Governance Protocol',
  description: 'Autonomous governance protocol combining deterministic local security checks with optional AI compliance audit.',
  version: '2.0.0',
  status: 'operational',
  init(engine) {
    if (!engine || typeof engine.registerHook !== 'function') {
      return { registered: false, reason: 'engine.registerHook unavailable' };
    }
    engine.registerHook('audit', this.audit.bind(this));
    engine.registerHook('ethicsConsensus', this.ethicsConsensus.bind(this));
    return { registered: true };
  },
  runLocalPolicyChecks,
  async audit(context, opts = {}) {
    const localChecks = runLocalPolicyChecks(context);
    let result = 'pending';
    let details = 'Audit pending — AI provider unavailable';
    if (!localChecks.ok) {
      result = 'fail';
      details = `Local policy checks flagged ${localChecks.findings.length} finding(s) before LLM review.`;
    } else if (opts.skipRemote !== true) {
      try {
        const { askOpenAI } = require('./aiOpenAi');
        details = await askOpenAI([
          { role: 'system', content: 'You are an AI compliance auditor. Analyze the following context for ethical, legal, and operational risks.' },
          { role: 'user', content: JSON.stringify(context) },
        ]);
        result = details.toLowerCase().includes('violation') ? 'fail' : 'pass';
      } catch (_) {
        // Keep pending — never fabricate a pass when the auditor is offline.
      }
    }
    const entry = { context, result, details, localChecks, timestamp: opts.timestamp || Date.now() };
    const shouldPersist = opts.persist !== undefined ? Boolean(opts.persist) : process.env.NODE_ENV !== 'test';
    if (shouldPersist) {
      try {
        const db = require('./aiFutureDb');
        db.log('audit', entry);
      } catch (_) {}
    }
    return entry;
  },
  async ethicsConsensus(context, opts = {}) {
    let consensus = 'unavailable';
    let participants = 0;
    if (opts.skipRemote !== true) {
      try {
        const { askOpenAI } = require('./aiOpenAi');
        const answer = await askOpenAI([
          { role: 'system', content: 'You are an AI consensus engine. Given the context, decide if consensus is reached and how many participants agree.' },
          { role: 'user', content: JSON.stringify(context) },
        ]);
        consensus = answer.toLowerCase().includes('approved') ? 'approved' : 'rejected';
        const m = String(answer).match(/(\d+)\s*participants?/i);
        if (m) participants = Number(m[1]) || 0;
      } catch (_) {
        // Honest: zero participants when consensus engine is offline.
      }
    }
    const entry = { context, consensus, participants, timestamp: opts.timestamp || Date.now() };
    const shouldPersist = opts.persist !== undefined ? Boolean(opts.persist) : process.env.NODE_ENV !== 'test';
    if (shouldPersist) {
      try {
        const db = require('./aiFutureDb');
        db.log('consensus', entry);
      } catch (_) {}
    }
    return entry;
  },
};
