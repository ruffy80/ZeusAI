'use strict';

/**
 * DOC-BRIEF/1.0 — Turns fresh primary signals from WORLD-INTEL/1.0 (fed by
 * DOC-RADAR/1.0) into evidence-backed, dated content briefs for global
 * organic/developer distribution.
 *
 * Strictly honest: rejects stale (>90d) or non-HTTPS signals; never invents
 * facts; every brief carries the exact primary sourceUrl + publishedAt date.
 */

const PROTOCOL = 'DOC-BRIEF/1.0';
const PUBLIC_ORIGIN = (process.env.PUBLIC_APP_URL || 'https://zeusai.pro')
  .replace(/^['"]|['"]$/g, '')
  .replace(/\/+$/, '');

function _ctaForSignal(sig) {
  const sids = Array.isArray(sig.serviceIds) ? sig.serviceIds : [];
  if (sids.includes('instant-ai-skill-safety-kit')) return `${PUBLIC_ORIGIN}/ai-skill-safety`;
  if (sids.includes('instant-eaa-wcag-fix-kit')) return `${PUBLIC_ORIGIN}/accessibility-audit`;
  if (sids.includes('instant-security-headers-pqc-kit')) return `${PUBLIC_ORIGIN}/security-audit`;
  return `${PUBLIC_ORIGIN}/services`;
}

function buildStandardAlertBriefs(opts = {}) {
  const nowMs = Number.isFinite(opts.nowMs) ? opts.nowMs : Date.now();
  const maxBriefs = Math.max(1, Math.min(20, Number(opts.maxBriefs) || 10));
  let signals;
  if (Array.isArray(opts.signals)) {
    signals = opts.signals;
  } else {
    try {
      const wib = require('./world-intel-bus');
      signals = wib.readSignals({ dir: opts.worldIntelDir, nowMs });
    } catch (_) {
      signals = [];
    }
  }

  const briefs = [];
  const seenUrls = new Set();
  for (const sig of signals) {
    if (!sig || sig.stale === true) continue;
    const url = String(sig.sourceUrl || '').trim();
    if (!url.startsWith('https://') || seenUrls.has(url)) continue;
    if (!sig.title || !sig.publishedAt) continue;
    seenUrls.add(url);
    briefs.push({
      id: `brief_${String(sig.id || briefs.length).slice(0, 16)}`,
      protocol: PROTOCOL,
      category: sig.category || 'standards_update',
      publishedAt: sig.publishedAt,
      sourceUrl: url,
      headline: `Update check: ${String(sig.title).slice(0, 120)}`,
      angle: `Summarize what changed in ${String(sig.title).slice(0, 80)} strictly from the primary source, explain how to verify compliance/readiness, and link the reproducible free check.`,
      matchedServiceIds: Array.isArray(sig.serviceIds) ? sig.serviceIds.slice(0, 3) : [],
      freeScanUrl: _ctaForSignal(sig),
      verificationRule: 'Cite sourceUrl verbatim; do not claim performance or rankings not measured by ZeusAI.',
    });
    if (briefs.length >= maxBriefs) break;
  }

  return {
    ok: true,
    protocol: PROTOCOL,
    generatedAt: new Date(nowMs).toISOString(),
    briefCount: briefs.length,
    briefs,
  };
}

module.exports = {
  PROTOCOL,
  buildStandardAlertBriefs,
};
