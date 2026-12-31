'use strict';

/**
 * COMPANION MEMORY — COMPANION-MEMORY/1.0 (WP-139)
 *
 * The Companion's permanent per-domain memory: every scan, fix,
 * verdict and measured result ever recorded for a domain, assembled
 * as one living timeline the companion opens every session from —
 * so a returning client is met with "score +24 since your Fix Pack;
 * the llms.txt gap reappeared", never with a cold start.
 *
 * DERIVED, NOT DUPLICATED — this module writes NOTHING. The stores
 * that already exist are the permanent record, each append-only or
 * state-bearing in exactly one place:
 *
 *   - ACME/1.0 audits        data/client-magnet/audits.jsonl
 *     (append-only; one row per scan per host — the full scan
 *     history. ACME's own accessors surface only the latest row per
 *     host, so history is read here from the log itself, through
 *     the WP-105 incremental cached reader — after the first read
 *     the cost is O(bytes appended), never O(file) per request.)
 *   - DFYWATCH/1.0 enrollments   (Fix Pack / DFY: enrolledAt,
 *     baseline, verifiedGaps, current status)
 *   - FULFIL/1.0 acceptance      data/dfy-watcher/acceptance.jsonl
 *     (one verdict per evaluation: before/after scores, closed and
 *     residual gaps, signed delta receipt id)
 *   - MONSCHED/1.0 enrollments   (monitor: enrolledAt, runs,
 *     last/next run)
 *
 * A second event log was considered and rejected: it would duplicate
 * the source of truth, drift from it, and need its own writers on
 * every producer. Everything WP-139 requires is derivable from the
 * rows above at read time; derivation is pure and testable.
 *
 * HONESTY RULES (same as COMPANION/1.0): memory contains only what
 * the stores recorded. A domain with no rows has NO history and the
 * module says so (hasHistory: false) — nothing is reconstructed,
 * interpolated or back-dated. Events carry only the timestamps the
 * stores themselves wrote. Acceptance verdicts are exposed at the
 * same public trust level as the companion's before/after view
 * (verdict + scores + receipt id; no order id, no email).
 *
 * Fail-soft by contract: public functions never throw; a missing or
 * unreadable store degrades to an empty section. Deps are injectable
 * for tests, exactly like COMPANION / DFYWATCH / FULFIL.
 */

const path = require('path');

const PROTOCOL = 'COMPANION-MEMORY/1.0';
const APP_ROOT = path.resolve(__dirname, '..', '..');

/** Same data-dir resolution as ACME/1.0 (read-only: never mkdir). */
function auditsFilePath() {
  const dir = process.env.ACME_DATA_DIR
    || (process.env.ZEUS_STATE_DIR ? path.join(process.env.ZEUS_STATE_DIR, 'client-magnet') : null)
    || path.join(APP_ROOT, 'data', 'client-magnet');
  return path.join(dir, 'audits.jsonl');
}

function safeCall(fn) { try { return fn(); } catch (_) { return null; } }
function safeList(fn) { const v = safeCall(fn); return Array.isArray(v) ? v : []; }
function ts(v) { const s = v ? String(v) : ''; return s || null; }
function num(v) { return v != null && Number.isFinite(Number(v)) ? Number(v) : null; }
function sameHost(a, b) { return String(a || '').trim().toLowerCase() === String(b || '').trim().toLowerCase(); }

/**
 * Every persisted ACME audit row for one host, in file order.
 * Reads audits.jsonl through JSONL-STORE/1.0's incremental cache:
 * the first call parses the log once, later calls consume only the
 * appended delta. Missing file == no history.
 */
function readAuditHistory(domain) {
  const host = String(domain || '').trim().toLowerCase();
  if (!host) return [];
  let rows = [];
  try {
    const store = require('../../backend/lib/jsonl-store');
    rows = store.readParsedCached(auditsFilePath(), 'companion-memory-audits', (line) => {
      if (!line) return undefined;
      try {
        const r = JSON.parse(line);
        return r && r.host ? r : undefined;
      } catch (_) { return undefined; }
    });
  } catch (_) { return []; }
  return (Array.isArray(rows) ? rows : []).filter((r) => sameHost(r.host, host));
}

function defaultDeps() {
  const d = { getAuditHistory: (domain) => readAuditHistory(domain) };
  try {
    const dfy = require('./dfy-automation');
    d.listDfyEnrollments = () => dfy.listEnrollments();
  } catch (_) { d.listDfyEnrollments = () => []; }
  try {
    const mon = require('./monitor-scheduler');
    d.listMonitorEnrollments = () => mon.listEnrollments();
  } catch (_) { d.listMonitorEnrollments = () => []; }
  try {
    const fulfil = require('./fulfil-acceptance');
    d.listAcceptance = () => fulfil.listAcceptance();
  } catch (_) { d.listAcceptance = () => []; }
  return d;
}

function resolveDeps(injected) {
  const d = Object.assign({}, injected || {});
  const need = ['getAuditHistory', 'listDfyEnrollments', 'listMonitorEnrollments', 'listAcceptance'];
  if (need.some((k) => typeof d[k] !== 'function')) {
    const def = defaultDeps();
    for (const k of need) if (typeof d[k] !== 'function') d[k] = def[k];
  }
  return d;
}

/**
 * Open measured gap ids of one audit record — the same rule the
 * companion uses (failing canonical checks merged with detectedGaps).
 */
function gapIdsOfAudit(audit) {
  const ids = new Set();
  if (!audit) return [];
  if (Array.isArray(audit.checks)) {
    for (const c of audit.checks) {
      if (c && c.id && !c.pass) ids.add(String(c.id));
    }
  }
  if (Array.isArray(audit.detectedGaps)) {
    for (const g of audit.detectedGaps) {
      if (g && g.id) ids.add(String(g.id));
    }
  }
  return Array.from(ids).sort();
}

/** Dated scans for the host: deduped by scannedAt (last row wins), chronological. */
function scanSeries(domain, audits) {
  const byAt = new Map();
  for (const a of Array.isArray(audits) ? audits : []) {
    if (!a || !sameHost(a.host, domain)) continue;
    const at = ts(a.scannedAt);
    if (!at) continue; // an undated row cannot enter a dated history
    byAt.set(at, {
      scannedAt: at,
      score: num(a.score != null ? a.score : a.liveScore),
      passedCount: a.passedCount != null ? a.passedCount : null,
      checksTotal: a.checksTotal != null ? a.checksTotal : 12,
      gapIds: gapIdsOfAudit(a),
    });
  }
  return Array.from(byAt.values()).sort((x, y) => x.scannedAt.localeCompare(y.scannedAt));
}

function gapChangesBetween(prev, latest, earlier) {
  const prevSet = new Set(prev.gapIds);
  const latestSet = new Set(latest.gapIds);
  const earlierSet = new Set();
  for (const s of earlier) for (const g of s.gapIds) earlierSet.add(g);
  const appeared = [];
  const reappeared = [];
  const resolved = [];
  const persistent = [];
  for (const g of latest.gapIds) {
    if (prevSet.has(g)) persistent.push(g);
    else if (earlierSet.has(g)) reappeared.push(g);
    else appeared.push(g);
  }
  for (const g of prev.gapIds) {
    if (!latestSet.has(g)) resolved.push(g);
  }
  return { appeared, reappeared, resolved, persistent };
}

function emptyMemory(domain) {
  return {
    protocol: PROTOCOL,
    domain,
    hasHistory: false,
    firstSeenAt: null,
    lastActivityAt: null,
    scanCount: 0,
    scans: [],
    score: { first: null, previous: null, latest: null, deltaSinceFirst: null, deltaSincePrevious: null },
    gapChanges: null,
    fixes: [],
    enrollments: [],
    timeline: [],
  };
}

const KIND_RANK = { scan: 0, enrollment: 1, monitor_enrollment: 1, verdict: 2 };

/**
 * Derive the full memory for a domain from raw store rows.
 * stores: { audits, dfyEnrollments, acceptance, monitorEnrollments }
 * Pure: no I/O, no clock reads — every timestamp comes from a row.
 */
function deriveMemory(domain, stores) {
  const host = String(domain || '').trim().toLowerCase();
  if (!host) return emptyMemory(domain);
  const s = stores || {};
  const mem = emptyMemory(host);
  const timeline = [];

  const scans = scanSeries(host, s.audits);
  mem.scans = scans;
  mem.scanCount = scans.length;
  for (const sc of scans) {
    timeline.push({ at: sc.scannedAt, kind: 'scan', score: sc.score, gapIds: sc.gapIds.slice() });
  }
  if (scans.length) {
    const first = scans[0];
    const latest = scans[scans.length - 1];
    const previous = scans.length > 1 ? scans[scans.length - 2] : null;
    mem.score.first = first.score;
    mem.score.latest = latest.score;
    mem.score.previous = previous ? previous.score : null;
    mem.score.deltaSinceFirst = scans.length > 1 && first.score != null && latest.score != null
      ? latest.score - first.score : null;
    mem.score.deltaSincePrevious = previous && previous.score != null && latest.score != null
      ? latest.score - previous.score : null;
    if (previous) mem.gapChanges = gapChangesBetween(previous, latest, scans.slice(0, -2));
  }

  const fixes = [];
  for (const r of Array.isArray(s.acceptance) ? s.acceptance : []) {
    if (!r || !sameHost(r.domain, host)) continue;
    const before = num(r.beforeScore);
    const after = num(r.afterScore);
    const fix = {
      serviceId: r.serviceId || null,
      verdict: r.verdict || null,
      reason: r.reason || null,
      closedGaps: Array.isArray(r.closedGaps) ? r.closedGaps.slice() : [],
      residualGaps: Array.isArray(r.residualGaps) ? r.residualGaps.slice() : [],
      beforeScore: before,
      afterScore: after,
      scoreDelta: before != null && after != null ? after - before : null,
      evaluatedAt: ts(r.evaluatedAt),
      deltaReceiptId: r.deltaReceiptId || null,
    };
    fixes.push(fix);
    if (fix.evaluatedAt) {
      timeline.push({
        at: fix.evaluatedAt, kind: 'verdict', serviceId: fix.serviceId, verdict: fix.verdict,
        closedGaps: fix.closedGaps.slice(), residualGaps: fix.residualGaps.slice(),
        beforeScore: before, afterScore: after,
      });
    }
  }
  fixes.sort((a, b) => String(a.evaluatedAt || '').localeCompare(String(b.evaluatedAt || '')));
  mem.fixes = fixes;

  const enrollments = [];
  for (const rec of Array.isArray(s.dfyEnrollments) ? s.dfyEnrollments : []) {
    if (!rec || !sameHost(rec.domain, host)) continue;
    const e = {
      kind: 'fix',
      serviceId: rec.serviceId || null,
      status: rec.status || null,
      enrolledAt: ts(rec.enrolledAt),
      baselineScore: num(rec.baselineScore),
      verifiedGaps: Array.isArray(rec.verifiedGaps) ? rec.verifiedGaps.slice() : [],
    };
    enrollments.push(e);
    if (e.enrolledAt) {
      timeline.push({ at: e.enrolledAt, kind: 'enrollment', serviceId: e.serviceId, status: e.status });
    }
  }
  for (const rec of Array.isArray(s.monitorEnrollments) ? s.monitorEnrollments : []) {
    if (!rec || !Array.isArray(rec.domains) || !rec.domains.some((d) => sameHost(d, host))) continue;
    const e = {
      kind: 'monitor',
      serviceId: rec.serviceId || null,
      status: rec.status || null,
      enrolledAt: ts(rec.enrolledAt),
      runs: rec.runs || 0,
      lastRunAt: ts(rec.lastRunAt),
      nextRunAt: ts(rec.nextRunAt),
    };
    enrollments.push(e);
    if (e.enrolledAt) {
      timeline.push({ at: e.enrolledAt, kind: 'monitor_enrollment', serviceId: e.serviceId, status: e.status });
    }
  }
  enrollments.sort((a, b) => String(a.enrolledAt || '').localeCompare(String(b.enrolledAt || '')));
  mem.enrollments = enrollments;

  timeline.sort((a, b) => a.at.localeCompare(b.at) || ((KIND_RANK[a.kind] || 9) - (KIND_RANK[b.kind] || 9)));
  mem.timeline = timeline;
  if (timeline.length) {
    mem.hasHistory = true;
    mem.firstSeenAt = timeline[0].at;
    mem.lastActivityAt = timeline[timeline.length - 1].at;
  }
  return mem;
}

/** Assemble the memory for a domain from the (injectable) stores. Never throws. */
function buildMemory(domain, injectedDeps) {
  try {
    const host = String(domain || '').trim().toLowerCase();
    if (!host) return emptyMemory(domain);
    const deps = resolveDeps(injectedDeps);
    return deriveMemory(host, {
      audits: safeList(() => deps.getAuditHistory(host)),
      dfyEnrollments: safeList(() => deps.listDfyEnrollments()),
      acceptance: safeList(() => deps.listAcceptance()),
      monitorEnrollments: safeList(() => deps.listMonitorEnrollments()),
    });
  } catch (_) {
    return emptyMemory(domain);
  }
}

module.exports = {
  PROTOCOL,
  auditsFilePath,
  readAuditHistory,
  gapIdsOfAudit,
  scanSeries,
  gapChangesBetween,
  deriveMemory,
  buildMemory,
  emptyMemory,
};
