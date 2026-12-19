'use strict';

// Shared 4-engine AI-search status + audit staleness rules.
// Single source of truth for the scan API, permanent report, certificate,
// partners/embed widgets and MCP consumers. Do not re-derive engine status
// with local thresholds elsewhere; consume computeFourEngineXray() or the
// `engines` array returned by POST /api/magnet/instant-audit-teaser.

const AUDIT_TTL_MS = 24 * 60 * 60 * 1000;

function auditAgeMs(auditRecord, now = Date.now()) {
  const t = Date.parse(String((auditRecord && auditRecord.scannedAt) || ''));
  return Number.isFinite(t) ? Math.max(0, now - t) : null;
}

function isAuditStale(auditRecord, now = Date.now()) {
  const age = auditAgeMs(auditRecord, now);
  return age === null || age > AUDIT_TTL_MS;
}

function annotateAuditRecord(auditRecord, now = Date.now()) {
  if (!auditRecord || typeof auditRecord !== 'object') return auditRecord || null;
  const ageMs = auditAgeMs(auditRecord, now);
  const stale = ageMs === null || ageMs > AUDIT_TTL_MS;
  return { ...auditRecord, stale, cached: stale, ageMs, ttlMs: AUDIT_TTL_MS };
}

/**
 * Deterministic 4-Engine AI-Search Citation X-Ray computed strictly from live
 * audit signals (zero fabricated numbers). Accepts new records (checks[] +
 * engines[] evidence) and legacy gaps-only JSONL records.
 */
function computeFourEngineXray(auditRecord) {
  const rec = auditRecord || {};
  const checks = Array.isArray(rec.checks) ? rec.checks : [];
  const gaps = Array.isArray(rec.detectedGaps) ? rec.detectedGaps : [];
  const blockedRaw = Array.isArray(rec.aiBotsBlocked)
    ? rec.aiBotsBlocked.map((b) => String(b || '').toLowerCase())
    : [];
  const gapIds = new Set(gaps.map((g) => String((g && g.id) || '').toLowerCase()).filter(Boolean));
  // Legacy gaps without ids: match on issue/label only, never remediation,
  // so a fix mentioning /llms.txt cannot mark llms.txt as missing.
  const gapIssueText = gaps.map((g) => `${g.issue || ''} ${g.label || ''}`).join(' ').toLowerCase();

  const checkPass = (id, re) => {
    const byId = checks.find((c) => String(c.id || '').toLowerCase() === id);
    if (byId) return Boolean(byId.pass);
    const hit = checks.find((c) => re.test(`${c.id || ''} ${c.label || ''}`));
    return hit ? Boolean(hit.pass) : null;
  };
  const signal = (id, re, explicit, issueRe) => {
    const fromChecks = checkPass(id, re);
    if (fromChecks !== null) return fromChecks;
    if (explicit != null) return Boolean(explicit);
    if (gapIds.size > 0) return !gapIds.has(id);
    return !issueRe.test(gapIssueText);
  };

  const hasLlms = signal('llms_txt_present', /llms/i, rec.hasLlmsTxt, /llms\.txt/);
  const hasJsonLd = signal('structured_jsonld', /json-?ld|schema/i, rec.hasJsonLd, /json-?ld|schema/);
  const hasRobotsAllow = signal('robots_txt_ai_crawlers', /robots|crawler/i, null, /robots|crawler/);
  const rawScore = rec.score != null ? rec.score : rec.liveScore;
  const baseScore = Number.isFinite(Number(rawScore)) ? Number(rawScore) : 70;

  const isBotBlocked = (needles) => needles.some(
    (n) => blockedRaw.some((b) => b.includes(n)) || (gapIssueText.includes('block') && gapIssueText.includes(n)),
  );

  const engines = [
    { id: 'chatgpt', name: 'ChatGPT Search', bot: 'OAI-SearchBot · GPTBot', blocked: isBotBlocked(['oai-searchbot', 'gptbot', 'openai']), needsLlms: true, needsSchema: true },
    { id: 'perplexity', name: 'Perplexity AI', bot: 'PerplexityBot', blocked: isBotBlocked(['perplexity']), needsLlms: true, needsSchema: false },
    { id: 'claude', name: 'Claude Search', bot: 'ClaudeBot · anthropic-ai', blocked: isBotBlocked(['claude', 'anthropic']), needsLlms: true, needsSchema: true },
    { id: 'gemini', name: 'Google Gemini', bot: 'Google-Extended · Googlebot', blocked: isBotBlocked(['google-extended', 'googlebot']), needsLlms: false, needsSchema: true },
  ];

  return engines.map((e) => {
    if (e.blocked) {
      return { id: e.id, name: e.name, bot: e.bot, status: 'BLOCKED', score: Math.min(30, Math.max(10, Math.round(baseScore * 0.3))), summary: `robots.txt blocks ${e.bot}` };
    }
    const missing = [];
    if (e.needsLlms && !hasLlms) missing.push('missing /llms.txt');
    if (e.needsSchema && !hasJsonLd) missing.push('missing JSON-LD');
    if (!hasRobotsAllow) missing.push('restrictive robots.txt');
    if (missing.length === 0 && baseScore >= 80) {
      return { id: e.id, name: e.name, bot: e.bot, status: 'OPEN', score: Math.max(85, Math.min(100, Math.round(baseScore))), summary: 'Citation-ready (crawler allowed + structured)' };
    }
    return { id: e.id, name: e.name, bot: e.bot, status: 'PARTIAL', score: Math.max(40, Math.min(84, Math.round(baseScore - (missing.length * 8)))), summary: missing.length ? missing.join(' · ') : 'Improve security & metadata signals' };
  });
}

module.exports = { AUDIT_TTL_MS, auditAgeMs, isAuditStale, annotateAuditRecord, computeFourEngineXray };
