'use strict';

/**
 * Autonomous Monitor Scheduler — MONSCHED/1.0
 *
 * Owns the weekly re-audit runs for the recurring monitor SKUs that used
 * to be founding-assisted:
 *   - instant-website-audit-monitor ($49/mo, 1 site, weekly)
 *   - instant-agency-audit-5 / -20 / -50 (white-label, weekly per client domain)
 *
 * A run does, with zero human steps:
 *   1. fresh dated 12-check scan of each enrolled domain
 *      (backend/modules/autonomous-client-magnet, persisted audit store);
 *   2. drift report rendered by src/commerce/money-services
 *      (current vs previous dated audit: score movement, gaps opened/closed,
 *      alert rules);
 *   3. a signed Proof-of-Fix receipt (src/commerce/proof-of-fix) for every
 *      gap that flipped FAIL -> PASS between the two dated scans — issued
 *      only from measured before/after evidence, never otherwise;
 *   4. the report queued/sent to the buyer via transactional email
 *      (Resend quota-guarded) with the backend mailer as fallback.
 *
 * Enrollments are persisted (JSON state file, atomic replace) in the
 * shared state dir so they survive immutable releases:
 *   MONITOR_SCHEDULER_DIR || ZEUS_STATE_DIR/monitor-scheduler ||
 *   ACME_DATA_DIR/../monitor-scheduler || <repo>/data/monitor-scheduler
 *
 * The scheduler never invents a scan: if the fresh scan fails, the run is
 * recorded as failed with the reason and no report is emailed.
 */

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const PROTOCOL = 'MONSCHED/1.0';
const WEEK_MS = 7 * 24 * 3600 * 1000;
const SUPPORTED = {
  'instant-website-audit-monitor': { cadenceMs: WEEK_MS, maxDomains: 1 },
  'instant-agency-audit-5': { cadenceMs: WEEK_MS, maxDomains: 5 },
  'instant-agency-audit-20': { cadenceMs: WEEK_MS, maxDomains: 20 },
  'instant-agency-audit-50': { cadenceMs: WEEK_MS, maxDomains: 50 },
};

function storeDir() {
  const dir = process.env.MONITOR_SCHEDULER_DIR
    || (process.env.ZEUS_STATE_DIR ? path.join(process.env.ZEUS_STATE_DIR, 'monitor-scheduler') : null)
    || (process.env.ACME_DATA_DIR ? path.join(process.env.ACME_DATA_DIR, '..', 'monitor-scheduler') : null)
    || path.join(__dirname, '..', '..', 'data', 'monitor-scheduler');
  try { fs.mkdirSync(dir, { recursive: true }); } catch (_) { /* surfaced on write */ }
  return dir;
}

function stateFile() { return path.join(storeDir(), 'enrollments.json'); }
function runsFile() { return path.join(storeDir(), 'runs.jsonl'); }

function enrollmentId(serviceId, orderId, subject) {
  return 'mon_' + crypto.createHash('sha256')
    .update(String(serviceId) + '|' + String(orderId) + '|' + String(subject || ''))
    .digest('hex').slice(0, 16);
}

function normalizeDomain(raw) {
  const s = String(raw || '').trim().toLowerCase()
    .replace(/^https?:\/\//, '').split('/')[0].split('?')[0].split('#')[0];
  return /^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$/.test(s) ? s : '';
}

function loadState() {
  try {
    const parsed = JSON.parse(fs.readFileSync(stateFile(), 'utf8'));
    if (parsed && Array.isArray(parsed.enrollments)) return parsed;
  } catch (_) { /* missing/corrupt -> empty state, never fabricated */ }
  return { protocol: PROTOCOL, enrollments: [] };
}

function saveState(state) {
  const file = stateFile();
  const tmp = file + '.tmp.' + process.pid + '.' + Date.now();
  fs.writeFileSync(tmp, JSON.stringify(state, null, 2), 'utf8');
  fs.renameSync(tmp, file);
}

function appendRun(record) {
  try { fs.appendFileSync(runsFile(), JSON.stringify(record) + '\n', 'utf8'); } catch (_) { /* best effort log */ }
}

/**
 * Enroll (idempotent) a paid monitor order. Returns the enrollment record
 * or null when the SKU is not scheduler-owned or no valid domain exists.
 */
function enroll(input) {
  const opts = input || {};
  const serviceId = String(opts.serviceId || '');
  const spec = SUPPORTED[serviceId];
  if (!spec) return null;
  const orderId = String(opts.orderId || opts.receiptId || '');
  if (!orderId) return null;
  const domains = (Array.isArray(opts.domains) ? opts.domains : [opts.domain])
    .map(normalizeDomain).filter(Boolean).slice(0, spec.maxDomains);
  if (!domains.length) return null;
  const subject = domains.join(',');
  const id = enrollmentId(serviceId, orderId, subject);
  const state = loadState();
  const existing = state.enrollments.find((e) => e.enrollmentId === id);
  if (existing) {
    if (opts.email && !existing.email) existing.email = String(opts.email);
    saveState(state);
    return existing;
  }
  const now = new Date().toISOString();
  const record = {
    enrollmentId: id,
    serviceId,
    orderId,
    email: opts.email ? String(opts.email) : null,
    domains,
    agencyName: opts.agencyName ? String(opts.agencyName).slice(0, 80) : null,
    logoUrl: opts.logoUrl ? String(opts.logoUrl).slice(0, 300) : null,
    brandColor: opts.brandColor ? String(opts.brandColor).slice(0, 32) : null,
    cadenceMs: spec.cadenceMs,
    status: 'enrolled',
    runMode: 'autonomous weekly re-scan (monitor-scheduler MONSCHED/1.0); each run is dated and labelled, cached results are never presented as fresh',
    enrolledAt: now,
    lastRunAt: null,
    nextRunAt: now, // baseline run is due immediately
    runs: 0,
  };
  state.enrollments.push(record);
  saveState(state);
  return record;
}

function cancel(enrollmentIdValue) {
  const state = loadState();
  const rec = state.enrollments.find((e) => e.enrollmentId === enrollmentIdValue);
  if (!rec) return false;
  rec.status = 'cancelled';
  saveState(state);
  return true;
}

function listEnrollments() { return loadState().enrollments; }

/** Extract scheduler inputs from a fulfillment receipt (best effort). */
function enrollFromReceipt(receipt, serviceId) {
  try {
    if (!receipt || !SUPPORTED[String(serviceId || '')]) return null;
    const bags = [receipt.inputs, receipt.meta && receipt.meta.inputs, receipt.buyer && receipt.buyer.inputs]
      .filter((b) => b && typeof b === 'object');
    const pick = (keys) => {
      for (const bag of bags) for (const k of keys) if (bag[k]) return bag[k];
      return '';
    };
    const domainsRaw = pick(['clientDomains', 'domains', 'domain', 'url', 'website', 'site']);
    const domains = Array.isArray(domainsRaw)
      ? domainsRaw
      : String(domainsRaw || '').split(/[,\s]+/).filter(Boolean);
    return enroll({
      serviceId,
      orderId: receipt.id || receipt.orderId,
      email: receipt.customerEmail || receipt.email || (receipt.meta && receipt.meta.email) || null,
      domains,
      agencyName: pick(['agencyName']) || null,
      logoUrl: pick(['logoUrl']) || null,
      brandColor: pick(['brandColor']) || null,
    });
  } catch (_) { return null; }
}

function gapsOf(audit) {
  if (!audit) return [];
  if (Array.isArray(audit.detectedGaps) && audit.detectedGaps.length) {
    return audit.detectedGaps.map((g) => String((g && g.id) || '')).filter(Boolean);
  }
  if (Array.isArray(audit.checks)) {
    return audit.checks.filter((c) => c && !c.pass).map((c) => String(c.id || '')).filter(Boolean);
  }
  return [];
}

function defaultDeps() {
  const magnet = require('../../backend/modules/autonomous-client-magnet');
  return {
    getAudit: (domain) => magnet.getPersistedAudit(domain),
    scan: async (domain) => magnet.runProofBeforePayTeaser('https://' + domain),
    renderReport: (serviceId, lines, receipt, opts) => require('./money-services').write(serviceId, lines, receipt, opts),
    issueReceipt: (input) => require('./proof-of-fix').issueReceipt(input),
    sendMail: async ({ to, subject, text }) => {
      try {
        const tx = require('./transactional-email');
        if (tx && typeof tx.sendRaw === 'function') {
          return tx.sendRaw({ to, subject, text, type: 'monitor_report', userId: String(to), orderId: 'monitor-scheduler' });
        }
      } catch (_) { /* fall through to backend mailer */ }
      const mailer = require('../../backend/email');
      return mailer.sendMail({ to, subject, text, type: 'monitor_report', userId: String(to), orderId: 'monitor-scheduler' });
    },
  };
}

function linesFor(rec, domain) {
  if (rec.serviceId === 'instant-website-audit-monitor') return ['domain: ' + domain];
  return [
    'agencyName: ' + (rec.agencyName || 'Your Agency'),
    'clientDomains: ' + rec.domains.join(','),
    rec.logoUrl ? 'logoUrl: ' + rec.logoUrl : '',
    rec.brandColor ? 'brandColor: ' + rec.brandColor : '',
  ].filter(Boolean);
}

function resolveDeps(injected) {
  const d = Object.assign({}, injected || {});
  if (!d.getAudit || !d.scan || !d.renderReport || !d.issueReceipt || !d.sendMail) {
    const def = defaultDeps();
    for (const k of Object.keys(def)) if (!d[k]) d[k] = def[k];
  }
  return d;
}

/**
 * Run every due enrollment (or all when force). Deps are injectable for
 * tests. Returns per-domain run records; each is also appended to runs.jsonl.
 */
async function runDue(options) {
  const opts = options || {};
  const deps = resolveDeps(opts.deps);
  const nowMs = Number(opts.nowMs || Date.now());
  const state = loadState();
  const results = [];
  for (const rec of state.enrollments) {
    if (rec.status !== 'enrolled') continue;
    const due = opts.force === true || !rec.nextRunAt || Date.parse(rec.nextRunAt) <= nowMs;
    if (!due) continue;
    for (const domain of rec.domains) {
      const run = {
        enrollmentId: rec.enrollmentId, serviceId: rec.serviceId, orderId: rec.orderId,
        domain, ranAt: new Date(nowMs).toISOString(), ok: false,
      };
      try {
        const previous = deps.getAudit(domain);
        const scan = await deps.scan(domain);
        if (!scan || scan.ok !== true) {
          run.error = 'scan_failed:' + ((scan && (scan.error || scan.reason)) || 'unknown');
          results.push(run); appendRun(run);
          continue;
        }
        const current = deps.getAudit(domain) || scan;
        run.prevScore = previous && Number.isFinite(Number(previous.score)) ? Number(previous.score) : null;
        run.score = Number.isFinite(Number(current.score != null ? current.score : current.liveScore))
          ? Number(current.score != null ? current.score : current.liveScore) : null;
        const receiptLike = { id: rec.orderId, orderId: rec.orderId };
        const audits = {}; audits[domain] = current;
        const previousAudits = {}; if (previous) previousAudits[domain] = previous;
        let report = deps.renderReport(rec.serviceId, linesFor(rec, domain), receiptLike, { audits, previousAudits });
        // Proof-of-Fix: gaps present in the previous dated audit, absent now.
        const prevGaps = gapsOf(previous);
        const curGaps = gapsOf(current);
        const flips = prevGaps.filter((g) => !curGaps.includes(g));
        run.flips = flips;
        run.receipts = [];
        for (const gapId of flips) {
          const issued = deps.issueReceipt({
            domain, gapId,
            before: previous, after: current,
            rescanScore: run.score,
            orderId: rec.orderId, serviceId: rec.serviceId,
          });
          if (issued && issued.payload) {
            run.receipts.push(issued.payload.jti);
            report += '\n\nSigned Proof-of-Fix issued: ' + issued.payload.jti
              + ' (' + gapId + ') — verify at https://zeusai.pro/witness/proof-of-fix/verify';
          }
        }
        run.reportChars = report ? report.length : 0;
        if (rec.email) {
          const mail = await deps.sendMail({
            to: rec.email,
            subject: 'ZeusAI monitor report — ' + domain + ' — ' + run.ranAt.slice(0, 10),
            text: report,
          });
          run.email = mail && mail.ok ? 'sent' : (mail && mail.queued ? 'queued' : 'attempted');
          run.emailDetail = mail ? String(mail.reason || mail.provider || mail.id || '') .slice(0, 80) : '';
        } else {
          run.email = 'skipped_no_email';
        }
        run.ok = true;
      } catch (err) {
        run.error = String(err && err.message || err).slice(0, 200);
      }
      results.push(run); appendRun(run);
    }
    rec.lastRunAt = new Date(nowMs).toISOString();
    rec.nextRunAt = new Date(nowMs + (rec.cadenceMs || WEEK_MS)).toISOString();
    rec.runs = (rec.runs || 0) + 1;
  }
  saveState(state);
  return results;
}

let timer = null;
/** Start the in-process tick (used by the cron script with --once instead). */
function start(intervalMs) {
  if (timer) return timer;
  const tick = () => { runDue({}).catch((e) => console.warn('[monitor-scheduler]', e && e.message)); };
  timer = setInterval(tick, Number(intervalMs || 6 * 3600 * 1000));
  if (timer.unref) timer.unref();
  return timer;
}

module.exports = {
  PROTOCOL, SUPPORTED, WEEK_MS,
  enroll, enrollFromReceipt, cancel, listEnrollments, runDue, start,
  normalizeDomain, enrollmentId, storeDir, _loadState: loadState,
};
