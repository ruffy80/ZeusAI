'use strict';

/**
 * WORLD-INTEL/1.0 — Verified Global Intelligence Bus.
 *
 * Ensures that self-funding (ETL/1.0), self-development / self-innovation
 * (EVOLVE-PIPE/1.0), and forward-radar learning (ZEUS-LEARN/1.0 WP-140)
 * consult dated, source-attributed global analyses alongside internal
 * measured outcomes — NEVER unsourced guesses or invented market numbers.
 *
 * Pure on require(): zero timers, zero network fetches, zero disk writes
 * on import, zero source-code mutation.
 *
 * Strict evidence contract per signal:
 *   - title       : non-empty string
 *   - sourceUrl   : valid https:// URL (blocks http:, javascript:, localhost, private IPs)
 *   - publishedAt : valid ISO date string (signals older than 90 days are marked stale=true)
 *   - category    : one of ALLOWED_CATEGORIES
 *   - confidence  : 'primary' (official docs/APIs/papers) | 'secondary'
 */

const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const PROTOCOL = 'WORLD-INTEL/1.0';
const MAX_SIGNALS = 2000;
const MAX_SIGNAL_AGE_DAYS = 90;
const MAX_SIGNAL_AGE_MS = MAX_SIGNAL_AGE_DAYS * 24 * 60 * 60 * 1000;

const ALLOWED_CATEGORIES = new Set([
  'competitor_pricing',
  'market_demand',
  'standards_update',
  'ai_model_release',
  'security_advisory',
  'distribution_channel',
]);

function _dataDir(override) {
  if (override) return override;
  if (process.env.WORLD_INTEL_DIR) return process.env.WORLD_INTEL_DIR;
  return path.join(process.env.UNICORN_COMMERCE_DIR || path.resolve(__dirname, '..', '..', 'data'), 'world-intel');
}

function _signalsFile(override) {
  return path.join(_dataDir(override), 'signals.jsonl');
}

function isSafeHttpsUrl(raw) {
  try {
    const u = new URL(String(raw || '').trim());
    if (u.protocol !== 'https:') return false;
    const h = u.hostname.toLowerCase();
    if (!h || h === 'localhost' || h.endsWith('.local') || h.endsWith('.internal')) return false;
    if (/^(127\.|10\.|192\.168\.|169\.254\.|0\.|\[?::1\]?|\[?fc|\[?fd|\[?fe80)/i.test(h)) return false;
    const m = /^172\.(\d+)\./.exec(h);
    if (m && Number(m[1]) >= 16 && Number(m[1]) <= 31) return false;
    return h.includes('.');
  } catch (_) {
    return false;
  }
}

function _fingerprint(sourceUrl, title) {
  return crypto
    .createHash('sha256')
    .update(`${String(sourceUrl || '').trim().toLowerCase()}|${String(title || '').trim().toLowerCase()}`)
    .digest('hex')
    .slice(0, 16);
}

function validateSignal(input, nowMs = Date.now()) {
  const s = input && typeof input === 'object' ? input : {};
  const title = String(s.title || '').trim().slice(0, 180);
  if (title.length < 4) return { ok: false, error: 'invalid_title' };

  const sourceUrl = String(s.sourceUrl || '').trim().slice(0, 500);
  if (!isSafeHttpsUrl(sourceUrl)) return { ok: false, error: 'invalid_https_source_url' };

  const rawDate = String(s.publishedAt || '').trim();
  const parsedDate = Date.parse(rawDate);
  if (!rawDate || !Number.isFinite(parsedDate)) return { ok: false, error: 'invalid_published_at' };

  const category = String(s.category || '').trim();
  if (!ALLOWED_CATEGORIES.has(category)) return { ok: false, error: 'invalid_category' };

  const confidence = s.confidence === 'primary' ? 'primary' : 'secondary';
  const stale = (nowMs - parsedDate) > MAX_SIGNAL_AGE_MS;

  const affectedGapIds = Array.isArray(s.affectedGapIds)
    ? s.affectedGapIds.map((x) => String(x || '').trim()).filter(Boolean).slice(0, 12)
    : [];
  const serviceIds = Array.isArray(s.serviceIds)
    ? s.serviceIds.map((x) => String(x || '').trim()).filter(Boolean).slice(0, 12)
    : [];
  const targetPaths = Array.isArray(s.targetPaths)
    ? s.targetPaths.map((x) => String(x || '').trim()).filter(Boolean).slice(0, 8)
    : [];

  return {
    ok: true,
    signal: {
      protocol: PROTOCOL,
      id: _fingerprint(sourceUrl, title),
      title,
      summary: String(s.summary || '').trim().slice(0, 400),
      sourceUrl,
      publishedAt: new Date(parsedDate).toISOString().slice(0, 10),
      category,
      confidence,
      stale,
      affectedGapIds,
      serviceIds,
      targetPaths,
      matchedServiceId: s.matchedServiceId ? String(s.matchedServiceId).slice(0, 80) : null,
      recordedAt: new Date(nowMs).toISOString(),
    },
  };
}

function readSignals(opts = {}) {
  const nowMs = Number.isFinite(opts.nowMs) ? opts.nowMs : Date.now();
  const seen = new Set();
  const out = [];

  try {
    const file = _signalsFile(opts.dir);
    if (fs.existsSync(file)) {
      const lines = fs.readFileSync(file, 'utf8').split('\n').filter(Boolean);
      const start = Math.max(0, lines.length - MAX_SIGNALS);
      for (let i = start; i < lines.length; i += 1) {
        try {
          const parsed = JSON.parse(lines[i]);
          if (parsed && parsed.id && !seen.has(parsed.id)) {
            const pMs = Date.parse(String(parsed.publishedAt || ''));
            parsed.stale = Number.isFinite(pMs) ? (nowMs - pMs) > MAX_SIGNAL_AGE_MS : true;
            seen.add(parsed.id);
            out.push(parsed);
          }
        } catch (_) { /* skip corrupt line */ }
      }
    }
  } catch (_) { /* fail-soft */ }

  return out;
}

function recordSignal(input, opts = {}) {
  const nowMs = Number.isFinite(opts.nowMs) ? opts.nowMs : Date.now();
  const check = validateSignal(input, nowMs);
  if (!check.ok) return check;
  const sig = check.signal;

  if (opts.persist === false) return { ok: true, signal: sig, persisted: false, deduplicated: false };
  try {
    const existing = readSignals({ dir: opts.dir, nowMs });
    if (existing.some((r) => r.id === sig.id)) {
      return { ok: true, signal: sig, persisted: false, deduplicated: true };
    }
    const dir = _dataDir(opts.dir);
    fs.mkdirSync(dir, { recursive: true });
    const file = _signalsFile(opts.dir);
    fs.appendFileSync(file, JSON.stringify(sig) + '\n', 'utf8');
    const st = fs.statSync(file);
    if (st.size > MAX_SIGNALS * 450) {
      const lines = fs.readFileSync(file, 'utf8').split('\n').filter(Boolean);
      if (lines.length > MAX_SIGNALS) {
        const tmp = file + '.tmp';
        fs.writeFileSync(tmp, lines.slice(-MAX_SIGNALS).join('\n') + '\n', 'utf8');
        fs.renameSync(tmp, file);
      }
    }
    return { ok: true, signal: sig, persisted: true, deduplicated: false };
  } catch (err) {
    return { ok: false, error: String((err && err.message) || err) };
  }
}

/**
 * Pull real sourced signals from existing repo modules (fail-soft, zero duplicate scrapers).
 */
function collectFromRepoSources(opts = {}) {
  const nowMs = Number.isFinite(opts.nowMs) ? opts.nowMs : Date.now();
  const out = [];
  const seen = new Set();

  function add(candidate) {
    const v = validateSignal(candidate, nowMs);
    if (v.ok && !seen.has(v.signal.id)) {
      seen.add(v.signal.id);
      out.push(v.signal);
    }
  }

  for (const s of readSignals({ dir: opts.dir, nowMs })) {
    if (!seen.has(s.id)) {
      seen.add(s.id);
      out.push(s);
    }
  }

  // Optional injected or live research-pipeline SQLite memory (HF model releases).
  try {
    const rows = Array.isArray(opts.researchRows)
      ? opts.researchRows
      : (() => {
        const mem = require('../modules/pipeline-memory');
        if (mem && typeof mem.recent === 'function') return mem.recent(20) || [];
        return [];
      })();
    for (const r of rows) {
      if (!r || !r.source_url || !r.title) continue;
      add({
        title: r.title,
        summary: r.description || '',
        sourceUrl: r.source_url,
        publishedAt: r.created_at || '',
        category: 'ai_model_release',
        confidence: 'primary',
        targetPaths: ['UNICORN_FINAL/backend/modules/earn-then-lease.js'],
      });
    }
  } catch (_) { /* better-sqlite3 optional */ }

  // Optional market-scanner-engine opportunities (only those carrying real sourceUrl + publishedAt).
  try {
    const opps = Array.isArray(opts.marketOpportunities)
      ? opts.marketOpportunities
      : (() => {
        const scanner = require('../modules/market-scanner-engine');
        const st = scanner && typeof scanner.getStatus === 'function' ? scanner.getStatus() : null;
        return (st && Array.isArray(st.opportunities)) ? st.opportunities : [];
      })();
    for (const o of opps) {
      if (!o || !o.sourceUrl || !o.publishedAt) continue;
      add({
        title: o.title || o.name || o.market || 'Market opportunity',
        summary: o.summary || '',
        sourceUrl: o.sourceUrl,
        publishedAt: o.publishedAt,
        category: o.category || 'market_demand',
        confidence: o.confidence === 'primary' ? 'primary' : 'secondary',
        serviceIds: Array.isArray(o.serviceIds) ? o.serviceIds : [],
      });
    }
  } catch (_) { /* fail-soft */ }

  return out;
}

/**
 * Adapter -> EVOLVE-PIPE/1.0 source #5 (fresh non-stale signals only).
 */
function toEvolutionSignals(signals) {
  const list = Array.isArray(signals) ? signals : collectFromRepoSources();
  return list
    .filter((s) => s && !s.stale && s.sourceUrl)
    .slice(0, 20)
    .map((s) => ({
      category: 'world_intel',
      source: 'WORLD-INTEL/1.0',
      title: `[${s.category}] ${s.title}`.slice(0, 140),
      detail: `${s.summary || s.title} (${s.publishedAt}, ${s.confidence}, source: ${s.sourceUrl})`.slice(0, 320),
      targetPaths: (Array.isArray(s.targetPaths) && s.targetPaths.length)
        ? s.targetPaths
        : ['docs/agents/WORLD_INTEL_NOTES.md'],
      evidenceCount: s.confidence === 'primary' ? 2 : 1,
      severityBoost: s.category === 'security_advisory' ? 14 : (s.category === 'standards_update' ? 8 : 4),
      hint: `Review primary/external source ${s.sourceUrl} (${s.publishedAt}) and ship a tested PR only if measured impact applies.`,
      seenAt: s.publishedAt,
      sourceUrl: s.sourceUrl,
    }));
}

/**
 * Adapter -> ZEUS-LEARN/1.0 WP-140 forward radar warnings (fresh + gap-mapped only).
 */
function toForwardRadarChanges(signals) {
  const list = Array.isArray(signals) ? signals : collectFromRepoSources();
  return list
    .filter((s) => s && !s.stale && Array.isArray(s.affectedGapIds) && s.affectedGapIds.length > 0)
    .map((s) => ({
      id: s.id,
      date: s.publishedAt,
      title: s.title,
      source: s.sourceUrl,
      affectedGapIds: s.affectedGapIds,
      matchedServiceId: s.matchedServiceId || (Array.isArray(s.serviceIds) ? s.serviceIds[0] : null) || null,
    }));
}

/**
 * Adapter -> ETL/1.0 (earn-then-lease.js) dual-gate self-funding decision:
 * requires BOTH real confirmed cash AND fresh sourced global evidence.
 */
function evaluateSelfFundingFit(input = {}) {
  const confirmedBudgetUsd = Number(input.confirmedBudgetUsd) || 0;
  const serviceId = input.serviceId ? String(input.serviceId).trim() : '';
  const category = input.category ? String(input.category).trim() : '';
  const allSignals = Array.isArray(input.signals) ? input.signals : collectFromRepoSources();

  const matching = allSignals.filter((s) => {
    if (!s || !s.sourceUrl) return false;
    if (serviceId && Array.isArray(s.serviceIds) && s.serviceIds.includes(serviceId)) return true;
    if (category && s.category === category) return true;
    if (!serviceId && !category) return true;
    return false;
  });
  const fresh = matching.filter((s) => !s.stale);

  if (confirmedBudgetUsd <= 0) {
    return {
      protocol: PROTOCOL,
      approved: false,
      recommendation: 'defer_no_cash',
      marketBacked: fresh.length > 0,
      staleOnly: matching.length > 0 && fresh.length === 0,
      freshSources: fresh.length,
      supportingSources: fresh.slice(0, 5).map((s) => ({ title: s.title, sourceUrl: s.sourceUrl, publishedAt: s.publishedAt, confidence: s.confidence })),
    };
  }
  if (fresh.length === 0) {
    return {
      protocol: PROTOCOL,
      approved: false,
      recommendation: matching.length > 0 ? 'refresh_stale_evidence' : 'hold_no_world_evidence',
      marketBacked: false,
      staleOnly: matching.length > 0,
      freshSources: 0,
      supportingSources: [],
    };
  }
  return {
    protocol: PROTOCOL,
    approved: true,
    recommendation: 'fund_within_cap',
    marketBacked: true,
    staleOnly: false,
    freshSources: fresh.length,
    confirmedBudgetUsd: Math.round(confirmedBudgetUsd * 100) / 100,
    supportingSources: fresh.slice(0, 5).map((s) => ({ title: s.title, sourceUrl: s.sourceUrl, publishedAt: s.publishedAt, confidence: s.confidence })),
  };
}

function summarize(opts = {}) {
  const signals = collectFromRepoSources(opts);
  const byCategory = {};
  let freshCount = 0;
  let staleCount = 0;
  for (const s of signals) {
    byCategory[s.category] = (byCategory[s.category] || 0) + 1;
    if (s.stale) staleCount += 1;
    else freshCount += 1;
  }
  return {
    ok: true,
    protocol: PROTOCOL,
    empty: signals.length === 0,
    totalSignals: signals.length,
    freshCount,
    staleCount,
    maxAgeDays: MAX_SIGNAL_AGE_DAYS,
    byCategory,
    recent: signals.slice(-10).reverse(),
  };
}

module.exports = {
  PROTOCOL,
  MAX_SIGNAL_AGE_DAYS,
  ALLOWED_CATEGORIES,
  isSafeHttpsUrl,
  validateSignal,
  readSignals,
  recordSignal,
  collectFromRepoSources,
  toEvolutionSignals,
  toForwardRadarChanges,
  evaluateSelfFundingFit,
  summarize,
};
