'use strict';

/**
 * FULFIL/1.0 — autonomous delivery acceptance gate for the DFY Fix SKUs
 * (WP-125, stage 1).
 *
 * What it replaces: the founding-assisted verification review promised
 * on the DFY SKUs (instant-dfy-fix-starter / -growth / -scale). The
 * measured facts already existed — DFYWATCH/1.0 re-scans the buyer's
 * domain and issues signed Proof-of-Fix receipts for measured flips —
 * but no automated gate rendered the delivery verdict; a human reviewed
 * the result before the delivery counted as accepted. This module is
 * that gate:
 *
 *   evaluateAcceptance() — a pure verdict over measured data only:
 *     PASS    every gap the delivered package claimed to fix measures
 *             closed on a fresh dated re-scan;
 *     PARTIAL some claimed gaps closed; the residuals are listed on
 *             the verdict record and in the buyer email — never hidden;
 *     FAIL    the re-scan could not be measured (unreachable / scan
 *             error), the package claimed no gaps, or no claimed gap
 *             measures closed (no improvement on what was sold).
 *
 *   runAcceptance() — orchestration with injectable deps (same shape
 *   as DFYWATCH): fresh re-scan -> verdict -> on PASS/PARTIAL the
 *   verdict is sealed with a signed POF-Δ receipt and the buyer is
 *   emailed the verdict with residuals disclosed; on FAIL the order is
 *   appended to the team escalation queue (escalations.jsonl in the
 *   DFY watcher store) and logged — never delivered as success and
 *   never routed to the owner.
 *
 *   recordAcceptance() — the same verdict rendered from audits the
 *   caller already measured (DFYWATCH terminal transitions: verified,
 *   expired). The gate never trusts a caller's claim of success: it
 *   re-derives the verdict from the before/after audits itself, and a
 *   FAIL there escalates exactly like a FAIL from runAcceptance().
 *
 * The gate never invents a scan: a failed scan is a FAIL verdict with
 * its reason recorded, and no receipt is issued from it. The
 * founding-assisted labels on the SKUs are NOT changed by this module:
 * labels retire only after the gate has proven itself on real orders.
 */

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const PROTOCOL = 'FULFIL/1.0';
const PUBLIC_ORIGIN = 'https://zeusai.pro';
const VERIFY_URL = PUBLIC_ORIGIN + '/witness/proof-of-fix/verify';

/** Same store as DFYWATCH/1.0, so verdicts and escalations sit next to
 *  the enrollments they judge (DFY_WATCHER_DIR wins, like the watcher). */
function storeDir() {
  const dir = process.env.DFY_WATCHER_DIR
    || (process.env.ZEUS_STATE_DIR ? path.join(process.env.ZEUS_STATE_DIR, 'dfy-watcher') : null)
    || (process.env.ACME_DATA_DIR ? path.join(process.env.ACME_DATA_DIR, '..', 'dfy-watcher') : null)
    || path.join(__dirname, '..', '..', 'data', 'dfy-watcher');
  try { fs.mkdirSync(dir, { recursive: true }); } catch (_) { /* surfaced on write */ }
  return dir;
}

function acceptanceFile() { return path.join(storeDir(), 'acceptance.jsonl'); }
function escalationsFile() { return path.join(storeDir(), 'escalations.jsonl'); }

function sha256(text) { return crypto.createHash('sha256').update(String(text), 'utf8').digest('hex'); }

function acceptanceId(serviceId, orderId, domain, atIso) {
  return 'acc_' + sha256(String(serviceId || '') + '|' + String(orderId || '') + '|' + String(domain || '') + '|' + String(atIso || '')).slice(0, 16);
}

function uniqStrings(list) {
  const out = [];
  for (const v of Array.isArray(list) ? list : []) {
    const s = String(v || '');
    if (s && !out.includes(s)) out.push(s);
  }
  return out;
}

/** Gap ids of an audit — identical semantics to DFYWATCH's gapsOf(). */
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

function scoreOf(audit) {
  if (!audit) return null;
  const n = Number(audit.score != null ? audit.score : audit.liveScore);
  return Number.isFinite(n) ? n : null;
}

/**
 * Pure acceptance verdict. Inputs are measured data only:
 *   claimedGaps  the gaps the delivered package claimed to fix
 *                (the bundle manifest's baselineGaps);
 *   beforeAudit  the baseline audit the package was built from;
 *   afterAudit   the fresh re-scan audit (or null);
 *   scanOk       whether the re-scan itself measured successfully;
 *   scanError    the scan failure reason, when scanOk is false.
 */
function evaluateAcceptance(input) {
  const opts = input || {};
  const claimed = uniqStrings(opts.claimedGaps);
  const base = {
    protocol: PROTOCOL,
    claimedGaps: claimed,
    closedGaps: [],
    residualGaps: claimed.slice(),
    beforeScore: scoreOf(opts.beforeAudit),
    afterScore: scoreOf(opts.afterAudit),
  };
  if (opts.scanOk !== true || !opts.afterAudit) {
    return Object.assign(base, {
      verdict: 'FAIL',
      reason: 'scan_unreachable',
      scanError: String(opts.scanError || 'scan_failed').slice(0, 160),
    });
  }
  if (!claimed.length) {
    return Object.assign(base, { verdict: 'FAIL', reason: 'no_claimed_gaps', residualGaps: [] });
  }
  const afterGaps = gapsOf(opts.afterAudit);
  const closed = claimed.filter((g) => !afterGaps.includes(g));
  const residual = claimed.filter((g) => afterGaps.includes(g));
  base.closedGaps = closed;
  base.residualGaps = residual;
  if (!closed.length) {
    return Object.assign(base, { verdict: 'FAIL', reason: 'no_claimed_gap_closed' });
  }
  if (!residual.length) {
    return Object.assign(base, { verdict: 'PASS', reason: 'all_claimed_gaps_closed' });
  }
  return Object.assign(base, { verdict: 'PARTIAL', reason: 'residual_gaps_open' });
}

function appendJsonl(file, record) {
  try { fs.appendFileSync(file, JSON.stringify(record) + '\n', 'utf8'); return true; } catch (_) { return false; }
}

function readJsonl(file) {
  try {
    return fs.readFileSync(file, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l));
  } catch (_) { return []; }
}

function listAcceptance() { return readJsonl(acceptanceFile()); }
function listEscalations() { return readJsonl(escalationsFile()); }

function defaultDeps() {
  const magnet = require('../../backend/modules/autonomous-client-magnet');
  return {
    getAudit: (domain) => magnet.getPersistedAudit(domain),
    scan: async (domain) => magnet.runProofBeforePayTeaser('https://' + domain),
    issueDeltaReceipt: (input) => { try { return require('./proof-of-fix-delta').issueDeltaReceipt(input); } catch (_) { return null; } },
    sendMail: async ({ to, subject, text }) => {
      try {
        const tx = require('./transactional-email');
        if (tx && typeof tx.sendRaw === 'function') {
          return tx.sendRaw({ to, subject, text, type: 'fulfil_acceptance', userId: String(to), orderId: 'fulfil-acceptance' });
        }
      } catch (_) { /* fall through */ }
      const mailer = require('../../backend/email');
      return mailer.sendMail({ to, subject, text, type: 'fulfil_acceptance', userId: String(to), orderId: 'fulfil-acceptance' });
    },
    // VIRAL-LOOP/1.0 (WP-155): mint-or-reuse the buyer's ARP/1.0
    // referral code for the verdict email. Fail-soft: returns null on
    // any failure and the verdict email sends without the block.
    referralFor: (email) => {
      try {
        const eng = require('./referral-engine-real');
        if (!eng || typeof eng.getOrCreateCode !== 'function') return null;
        const rec = eng.getOrCreateCode(email);
        if (!rec || !rec.code) return null;
        const code = String(rec.code);
        return { code, link: PUBLIC_ORIGIN + '/?ref=' + encodeURIComponent(code) };
      } catch (_) { return null; }
    },
  };
}

function resolveDeps(injected) {
  const d = Object.assign({}, injected || {});
  const def = (!d.scan || !d.getAudit || !d.sendMail) ? defaultDeps() : {};
  for (const k of Object.keys(def)) if (!d[k]) d[k] = def[k];
  return d;
}

function escalate(record, reason) {
  const entry = {
    type: 'fulfil_escalation',
    queue: 'team',
    routedTo: 'team-escalation',
    ownerRouted: false,
    reason: reason || record.reason || 'acceptance_fail',
    acceptanceId: record.acceptanceId,
    serviceId: record.serviceId,
    orderId: record.orderId,
    domain: record.domain,
    enrollmentId: record.enrollmentId || null,
    verdict: record.verdict,
    claimedGaps: record.claimedGaps,
    residualGaps: record.residualGaps,
    escalatedAt: record.evaluatedAt,
  };
  appendJsonl(escalationsFile(), entry);
  console.warn('[fulfil-acceptance] FAIL escalated to team queue: order ' + entry.orderId
    + ' (' + entry.domain + ') — ' + entry.reason);
  return entry;
}

function verdictEmail(record) {
  const done = record.verdict === 'PASS';
  return {
    subject: done
      ? 'ZeusAI DFY — delivery accepted: all fixes verified for ' + record.domain
      : 'ZeusAI DFY — delivery accepted with open items for ' + record.domain,
    text: 'Automatic delivery acceptance by ' + PROTOCOL + ' from the dated re-scan of ' + record.domain
      + ' (' + String(record.evaluatedAt || '').slice(0, 10)
      + ', score ' + (record.afterScore == null ? 'not recorded' : record.afterScore + '/100')
      + ', before ' + (record.beforeScore == null ? 'not recorded' : record.beforeScore + '/100') + ').'
      + '\n\nVerdict: ' + record.verdict
      + '\nVerified closed: ' + (record.closedGaps.join(', ') || 'none')
      + '\nStill open: ' + (record.residualGaps.length
        ? record.residualGaps.join(', ') + ' — these were NOT marked fixed; the fix-or-refund promise applies to them.'
        : 'none — every gap the package claimed to fix measures closed.')
      + (record.deltaReceiptId
        ? '\nSigned Proof-of-Fix receipt: ' + record.deltaReceiptId + '\nVerify any receipt at ' + VERIFY_URL
        : '')
      + '\nLive report: ' + PUBLIC_ORIGIN + '/audit/' + record.domain
      + (record.referralCode
        ? '\n\nShare ZeusAI and earn 20% referral commission (buyer gets 10% off; BTC payouts are manual).'
          + '\nYour referral code: ' + record.referralCode
          + '\nYour referral link: ' + (record.referralLink || (PUBLIC_ORIGIN + '/?ref=' + encodeURIComponent(String(record.referralCode))))
        : ''),
  };
}

/**
 * Seal a rendered verdict: persist the record, then either attach the
 * signed POF-Δ receipt + notify the buyer (PASS/PARTIAL) or escalate
 * to the team queue (FAIL). Shared by run/record paths.
 */
async function settle(record, ctx, deps) {
  const out = Object.assign({}, record);
  if (record.verdict === 'FAIL') {
    out.escalated = true;
    out.escalation = escalate(out, record.reason);
    out.clientNotified = false;
    appendJsonl(acceptanceFile(), out);
    return out;
  }
  out.deltaReceiptId = ctx.deltaReceiptId || null;
  if (!out.deltaReceiptId && ctx.bundleManifestSha256 && typeof deps.issueDeltaReceipt === 'function') {
    try {
      const delta = deps.issueDeltaReceipt({
        domain: record.domain, orderId: record.orderId, serviceId: record.serviceId,
        enrollmentId: record.enrollmentId || null, source: PROTOCOL,
        beforeAudit: ctx.beforeAudit || null,
        afterAudit: ctx.afterAudit || null,
        bundleManifestSha256: ctx.bundleManifestSha256,
        gapIds: record.closedGaps,
      });
      if (delta && delta.payload) out.deltaReceiptId = delta.payload.receiptId;
    } catch (_) { /* delta issuance is best-effort; the verdict record stands */ }
  }
  out.clientNotified = false;
  if (ctx.email && ctx.notifyClient !== false && typeof deps.sendMail === 'function') {
    // VIRAL-LOOP/1.0: attach the buyer's referral code when the
    // (injectable) referral dep can mint one. Fail-soft — a minting
    // failure never blocks or alters the verdict email itself.
    if (typeof deps.referralFor === 'function') {
      try {
        const ref = deps.referralFor(ctx.email);
        if (ref && ref.code) {
          out.referralCode = String(ref.code);
          out.referralLink = ref.link ? String(ref.link) : null;
        }
      } catch (_) { /* referral is additive only */ }
    }
    const mail = verdictEmail(out);
    try {
      const sent = await deps.sendMail({ to: ctx.email, subject: mail.subject, text: mail.text });
      out.clientNotified = !!(sent && (sent.ok || sent.queued));
      out.email = out.clientNotified ? 'sent' : 'attempted';
    } catch (_) { out.email = 'attempted'; }
  }
  appendJsonl(acceptanceFile(), out);
  return out;
}

/**
 * Render the verdict from audits already measured by the caller
 * (DFYWATCH terminal transitions). No scan is performed here; the
 * verdict is re-derived from the audits, never taken on trust.
 * Buyer notification stays with the caller on this path
 * (notifyClient: false) — DFYWATCH already emails measured flips and
 * the honest expiry notice; the gate adds the verdict record and, on
 * FAIL, the team escalation.
 */
async function recordAcceptance(input, options) {
  const opts = input || {};
  const deps = resolveDeps((options || {}).deps);
  const evaluatedAt = new Date().toISOString();
  const evaluation = evaluateAcceptance({
    claimedGaps: opts.claimedGaps,
    beforeAudit: opts.beforeAudit || null,
    afterAudit: opts.afterAudit || null,
    scanOk: opts.scanOk === true,
    scanError: opts.scanError || null,
  });
  const record = Object.assign({}, evaluation, {
    acceptanceId: acceptanceId(opts.serviceId, opts.orderId, opts.domain, evaluatedAt),
    serviceId: String(opts.serviceId || ''),
    orderId: String(opts.orderId || ''),
    domain: String(opts.domain || ''),
    enrollmentId: opts.enrollmentId || null,
    evaluatedAt,
    source: (options || {}).source || 'DFYWATCH/1.0',
  });
  return settle(record, {
    email: opts.email || null,
    notifyClient: false,
    beforeAudit: opts.beforeAudit || null,
    afterAudit: opts.afterAudit || null,
    bundleManifestSha256: opts.bundleManifestSha256 || null,
    deltaReceiptId: opts.deltaReceiptId || null,
  }, deps);
}

/**
 * Full gate run for one DFY order: fresh re-scan, verdict, settle.
 * input: { serviceId, orderId, domain, email, enrollmentId,
 *          claimedGaps, beforeAudit, bundleManifestSha256 }
 * Deps injectable for tests (same shape as DFYWATCH's deps).
 */
async function runAcceptance(input, options) {
  const opts = input || {};
  const deps = resolveDeps((options || {}).deps);
  const domain = String(opts.domain || '');
  let scan = null;
  let scanError = null;
  try {
    scan = await deps.scan(domain);
  } catch (err) {
    scanError = String(err && err.message || err).slice(0, 160);
  }
  const scanOk = !!(scan && scan.ok === true);
  if (!scanOk && !scanError) {
    scanError = (scan && (scan.error || scan.reason)) || 'scan_failed';
  }
  const afterAudit = scanOk ? (deps.getAudit(domain) || scan) : null;
  const evaluatedAt = new Date().toISOString();
  const evaluation = evaluateAcceptance({
    claimedGaps: opts.claimedGaps,
    beforeAudit: opts.beforeAudit || null,
    afterAudit,
    scanOk,
    scanError,
  });
  const record = Object.assign({}, evaluation, {
    acceptanceId: acceptanceId(opts.serviceId, opts.orderId, domain, evaluatedAt),
    serviceId: String(opts.serviceId || ''),
    orderId: String(opts.orderId || ''),
    domain,
    enrollmentId: opts.enrollmentId || null,
    evaluatedAt,
    source: (options || {}).source || PROTOCOL,
  });
  return settle(record, {
    email: opts.email || null,
    notifyClient: (options || {}).notifyClient,
    beforeAudit: opts.beforeAudit || null,
    afterAudit,
    bundleManifestSha256: opts.bundleManifestSha256 || null,
    deltaReceiptId: null,
  }, deps);
}

/** Gate run for a DFYWATCH enrollment record (its baseline is the claim). */
async function runAcceptanceForEnrollment(rec, options) {
  if (!rec) return null;
  return runAcceptance({
    serviceId: rec.serviceId,
    orderId: rec.orderId,
    domain: rec.domain,
    email: rec.email || null,
    enrollmentId: rec.enrollmentId || null,
    claimedGaps: Array.isArray(rec.baselineGaps) ? rec.baselineGaps : [],
    beforeAudit: rec.baselineAudit || { score: rec.baselineScore, scannedAt: rec.baselineAt },
    bundleManifestSha256: rec.bundleManifestSha256 || null,
  }, options);
}

module.exports = {
  PROTOCOL, VERIFY_URL,
  evaluateAcceptance, recordAcceptance, runAcceptance, runAcceptanceForEnrollment,
  gapsOf, listAcceptance, listEscalations,
  _acceptanceFile: acceptanceFile, _escalationsFile: escalationsFile,
};
