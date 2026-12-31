'use strict';

/**
 * ZEUS-LEARN/1.0 — Data-Driven Learning, Forward Radar, Proof Timeline & Milestone Loop
 * for the ZeusAI Client Companion (WP-136 / WP-140 / WP-141 / WP-142).
 *
 * Pure on require(): zero timers, zero network I/O, zero disk writes on import,
 * ZERO source-code self-mutation (strictly honors DISABLE_SELF_MUTATION=1).
 *
 * How ZeusAI genuinely improves over time without hallucinating or rewriting code:
 *   1. Records ONLY measured outcome events (user rating up/down on a recommendation
 *      or post-fix rescan flip closed/open) into a bounded append-only JSONL log.
 *   2. Computes Bayesian-smoothed effectiveness weights clamped to [0.5, 1.5]
 *      per (gapId, serviceId) — improves ranking without ever bypassing the
 *      WP-134 evidence rule or pricing-floors.js.
 *   3. Forward radar (WP-140): fires a warning ONLY when a dated external change
 *      maps explicitly to a measured failing finding in the client's stored audit.
 *   4. Proof timeline (WP-141): chronological verifiable receipt chain pointing
 *      to /witness/proof-of-fix/verify (with optional agency white-label brand).
 *   5. Milestone check-ins (WP-136): single state-tied message for real order
 *      statuses; strictly returns null when optOut === true.
 *   6. Native RO/EN detection (WP-142) under the exact same evidence rule.
 */

const fs = require('fs');
const path = require('path');

const PROTOCOL = 'ZEUS-LEARN/1.0';
const ASSISTANT_NAME = 'ZeusAI';
const PUBLIC_ORIGIN = (process.env.PUBLIC_APP_URL || 'https://zeusai.pro')
  .replace(/^['"]|['"]$/g, '')
  .replace(/\/+$/, '');
const VERIFY_URL = PUBLIC_ORIGIN + '/witness/proof-of-fix/verify';
const MAX_OUTCOMES = 5000;
const WEIGHT_MIN = 0.5;
const WEIGHT_MAX = 1.5;

function _storeDir(overrideDir) {
  if (overrideDir) return overrideDir;
  if (process.env.ZEUSAI_LEARNING_DIR) return process.env.ZEUSAI_LEARNING_DIR;
  return path.join(__dirname, '..', '..', 'data', 'zeusai-learning');
}

function _outcomesFile(overrideDir) {
  return path.join(_storeDir(overrideDir), 'outcomes.jsonl');
}

function _cleanKey(v) {
  return String(v || '').trim().toLowerCase().replace(/[^a-z0-9:._-]/g, '').slice(0, 80);
}

/**
 * Record one measured outcome (feedback or rescan flip). Zero PII stored.
 */
function recordOutcome(event, opts = {}) {
  const e = event && typeof event === 'object' ? event : {};
  const kind = String(e.kind || '').trim();
  const validKinds = new Set(['recommendation_feedback', 'gap_rescan_outcome']);
  if (!validKinds.has(kind)) return { ok: false, error: 'invalid_outcome_kind' };

  const serviceId = _cleanKey(e.serviceId);
  const gapId = _cleanKey(e.gapId);
  if (!serviceId && !gapId) return { ok: false, error: 'missing_subject' };

  let signal = 0;
  if (kind === 'recommendation_feedback') {
    signal = Number(e.rating) === 1 ? 1 : (Number(e.rating) === -1 ? -1 : 0);
    if (signal === 0) return { ok: false, error: 'neutral_feedback_ignored' };
  } else {
    const res = String(e.result || '').trim();
    if (res === 'flipped_closed') signal = 1;
    else if (res === 'stayed_open' || res === 'reappeared') signal = -1;
    else return { ok: false, error: 'invalid_rescan_result' };
  }

  const row = {
    protocol: PROTOCOL,
    ts: Number.isFinite(e.ts) ? new Date(e.ts).toISOString() : new Date().toISOString(),
    kind,
    gapId: gapId || null,
    serviceId: serviceId || null,
    signal,
  };

  if (opts.persist === false) return { ok: true, row, persisted: false };
  try {
    const dir = _storeDir(opts.dir);
    fs.mkdirSync(dir, { recursive: true });
    const file = _outcomesFile(opts.dir);
    fs.appendFileSync(file, JSON.stringify(row) + '\n', 'utf8');
    // Keep file bounded when it grows past MAX_OUTCOMES * 1.2
    const stat = fs.statSync(file);
    if (stat.size > MAX_OUTCOMES * 220) {
      const lines = fs.readFileSync(file, 'utf8').split('\n').filter(Boolean);
      if (lines.length > MAX_OUTCOMES) {
        const tmp = file + '.tmp';
        fs.writeFileSync(tmp, lines.slice(-MAX_OUTCOMES).join('\n') + '\n', 'utf8');
        fs.renameSync(tmp, file);
      }
    }
    return { ok: true, row, persisted: true };
  } catch (err) {
    return { ok: false, error: String((err && err.message) || err) };
  }
}

function readOutcomes(opts = {}) {
  try {
    const file = _outcomesFile(opts.dir);
    if (!fs.existsSync(file)) return [];
    const lines = fs.readFileSync(file, 'utf8').split('\n').filter(Boolean);
    const out = [];
    const start = Math.max(0, lines.length - MAX_OUTCOMES);
    for (let i = start; i < lines.length; i += 1) {
      try {
        const parsed = JSON.parse(lines[i]);
        if (parsed && typeof parsed === 'object') out.push(parsed);
      } catch (_) { /* skip corrupt line */ }
    }
    return out;
  } catch (_) {
    return [];
  }
}

/**
 * Compute Bayesian-smoothed effectiveness weights clamped to [0.5, 1.5].
 * Prior: alpha = 2, beta = 2 (center = 1.0 when 0 observations exist).
 */
function computeWeights(outcomes) {
  const rows = Array.isArray(outcomes) ? outcomes : [];
  const buckets = {};
  for (const r of rows) {
    if (!r || (r.signal !== 1 && r.signal !== -1)) continue;
    const key = (r.gapId || '*') + '::' + (r.serviceId || '*');
    if (!buckets[key]) buckets[key] = { wins: 0, losses: 0, total: 0 };
    buckets[key].total += 1;
    if (r.signal === 1) buckets[key].wins += 1;
    else buckets[key].losses += 1;
  }
  const weights = {};
  const alpha = 2;
  const beta = 2;
  for (const [key, b] of Object.entries(buckets)) {
    const posterior = (alpha + b.wins) / (alpha + beta + b.total); // (0, 1), neutral = 0.5
    const rawWeight = posterior * 2; // neutral = 1.0
    const clamped = Math.max(WEIGHT_MIN, Math.min(WEIGHT_MAX, Math.round(rawWeight * 1000) / 1000));
    weights[key] = { weight: clamped, wins: b.wins, losses: b.losses, total: b.total };
  }
  return weights;
}

/**
 * WP-140: Per-client forward radar. Fires a warning ONLY when a dated external
 * change maps explicitly to a measured failing finding in this client's audit.
 */
function buildForwardRadarWarnings(findings, externalChanges) {
  const openIds = new Set(
    (Array.isArray(findings) ? findings : [])
      .map((f) => String((f && (f.gapId || f.id)) || '').trim())
      .filter(Boolean),
  );
  if (openIds.size === 0 || !Array.isArray(externalChanges) || externalChanges.length === 0) return [];

  const warnings = [];
  for (const ch of externalChanges) {
    if (!ch || typeof ch !== 'object' || !ch.date || !ch.title) continue;
    const affected = (Array.isArray(ch.affectedGapIds) ? ch.affectedGapIds : [])
      .map((id) => String(id || '').trim())
      .filter((id) => openIds.has(id));
    if (affected.length === 0) continue; // zero generic blast warnings
    warnings.push({
      id: String(ch.id || ch.date + ':' + affected[0]),
      date: String(ch.date).slice(0, 10),
      title: String(ch.title).slice(0, 160),
      source: ch.source ? String(ch.source).slice(0, 120) : null,
      matchedGapIds: affected,
      matchedServiceId: ch.matchedServiceId ? String(ch.matchedServiceId) : null,
      summary: `External change (${String(ch.date).slice(0, 10)}): ${String(ch.title)} matches open measured gap(s): ${affected.join(', ')}.`,
    });
  }
  return warnings.slice(0, 5);
}

/**
 * WP-141: Per-client chronological verifiable proof timeline (white-label ready).
 */
function buildProofTimeline(domain, acceptanceRecords, agencyBrand) {
  const list = (Array.isArray(acceptanceRecords) ? acceptanceRecords : [])
    .filter((r) => r && (!domain || r.domain === domain) && r.evaluatedAt)
    .slice()
    .sort((a, b) => String(a.evaluatedAt).localeCompare(String(b.evaluatedAt)));

  const brandName = (agencyBrand && agencyBrand.name) ? String(agencyBrand.name).slice(0, 80) : ASSISTANT_NAME;
  const brandColor = (agencyBrand && /^#[0-9a-f]{3,8}$/i.test(String(agencyBrand.color || '')))
    ? String(agencyBrand.color)
    : '#00ffa3';

  return {
    domain: String(domain || ''),
    brand: { name: brandName, color: brandColor, whiteLabel: Boolean(agencyBrand && agencyBrand.name) },
    verifyUrl: VERIFY_URL,
    events: list.map((r) => ({
      acceptanceId: r.acceptanceId || null,
      evaluatedAt: String(r.evaluatedAt),
      verdict: String(r.verdict || 'UNKNOWN'),
      beforeScore: r.beforeScore != null ? Number(r.beforeScore) : null,
      afterScore: r.afterScore != null ? Number(r.afterScore) : null,
      closedGaps: Array.isArray(r.closedGaps) ? r.closedGaps.slice() : [],
      residualGaps: Array.isArray(r.residualGaps) ? r.residualGaps.slice() : [],
      deltaReceiptId: r.deltaReceiptId || null,
      verifyUrl: VERIFY_URL,
    })),
  };
}

/**
 * WP-136: Canonical companion access URL embedded in FULFIL/1.0 receipts.
 */
function companionAccessUrl(domain, orderId) {
  const d = String(domain || '').trim().toLowerCase();
  if (!d) return PUBLIC_ORIGIN + '/audit/';
  const params = new URLSearchParams({ domain: d });
  if (orderId) params.set('order', String(orderId).trim());
  return `${PUBLIC_ORIGIN}/#concierge?${params.toString()}`;
}

/**
 * WP-136: Real-milestone-only check-in generator. Strictly honors optOut.
 */
function buildMilestoneCheckin(purchase, opts = {}) {
  if (!purchase || typeof purchase !== 'object' || opts.optOut === true) return null;
  const d = String(purchase.domain || opts.domain || '').trim();
  const status = String(purchase.status || '');
  const url = companionAccessUrl(d, purchase.orderId || null);

  if (status === 'awaiting_install') {
    return {
      milestone: 'awaiting_install',
      subject: `${ASSISTANT_NAME}: install bundle ready for ${d || 'your site'}`,
      body: `Your fix bundle is ready. Once deployed, signal the install so verification re-scans automatically. Open ${ASSISTANT_NAME}: ${url}`,
      companionUrl: url,
    };
  }
  if (status === 'watching') {
    return {
      milestone: 'watching',
      subject: `${ASSISTANT_NAME}: verifying fixes on ${d || 'your site'}`,
      body: `Automatic re-scans are checking each purchased gap and will email the signed Proof-of-Fix verdict. Track live in ${ASSISTANT_NAME}: ${url}`,
      companionUrl: url,
    };
  }
  if (status === 'verified') {
    return {
      milestone: 'verified',
      subject: `${ASSISTANT_NAME}: verified fix complete on ${d || 'your site'}`,
      body: `Every purchased gap measured closed on re-scan. Verify your signed receipt at ${VERIFY_URL} or review your timeline in ${ASSISTANT_NAME}: ${url}`,
      companionUrl: url,
    };
  }
  if (status === 'expired_unverified') {
    return {
      milestone: 'expired_unverified',
      subject: `${ASSISTANT_NAME}: verification window ended for ${d || 'your site'}`,
      body: `Not all purchased gaps measured closed inside the window. Nothing was marked fixed that did not measure fixed; reply to your delivery email for the fix-or-refund team queue. Details: ${url}`,
      companionUrl: url,
    };
  }
  return null;
}

/**
 * WP-142: Deterministic lightweight RO/EN language detector for ZeusAI replies.
 */
function detectReplyLanguage(text, fallback = 'en') {
  const s = String(text || '').toLowerCase();
  if (!s.trim()) return fallback === 'ro' ? 'ro' : 'en';
  if (/[ăâîșțşţ]/i.test(s)) return 'ro';
  const roWords = /\b(cum|ce|vreau|site-?ul|meu|pentru|pret|preț|ajuta|ajută|verifica|verifică|repara|repară|problema|probleme|buna|bună|salut|unde|cand|când|daca|dacă|nu|este|sunt)\b/i;
  return roWords.test(s) ? 'ro' : (fallback === 'ro' ? 'ro' : 'en');
}

module.exports = {
  PROTOCOL,
  ASSISTANT_NAME,
  VERIFY_URL,
  WEIGHT_MIN,
  WEIGHT_MAX,
  recordOutcome,
  readOutcomes,
  computeWeights,
  buildForwardRadarWarnings,
  buildProofTimeline,
  companionAccessUrl,
  buildMilestoneCheckin,
  detectReplyLanguage,
};
