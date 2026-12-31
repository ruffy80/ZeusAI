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
 *
 * Billing — MONBILL/1.0 (WP-117, recurring-billing truth):
 * No payment rail connected to this system can rebill a buyer: the site
 * checkout is one-time BTC / PayPal / NOWPayments invoices (no stored
 * mandate, no subscription API in the repo), and Whop — the only rail
 * that recurs on its own platform — has no API/webhook integration here,
 * so no real renewal signal can reach this scheduler. Monitor is
 * therefore sold and run as a PREPAID TERM, never as auto-recurring:
 *   - each payment (initial or renewal) buys one 30-day term and is
 *     recorded on the enrollment (billing.payments, billing.paidThrough);
 *   - a renewal invoice (checkout link for the same SKU, carrying the
 *     enrollment ref) is emailed 7 days before the term ends;
 *   - after paidThrough, a 7-day grace period keeps the weekly runs
 *     going while a past-due notice is sent;
 *   - if the term is still unpaid after grace, monitoring PAUSES
 *     (no scans, no reports) until a renewal payment lands; every
 *     payment buys a full 30 days from the later of the current
 *     paidThrough and the payment time — renewing early stacks (no
 *     paid day is ever lost), renewing late starts the new term at
 *     payment time (grace days are never billed retroactively);
 *   - a repeat purchase of the same SKU for the same domain set IS the
 *     renewal: enroll() folds it into the existing enrollment instead
 *     of creating a duplicate.
 * Sales copy states exactly this; nothing here or in the catalog may
 * claim automatic renewal.
 *
 * BILLSEM/1.0 parameterization: the 30 days above are the
 * subscription_monthly archetype's parameters, not constants of the
 * machine. enroll() accepts termDays / remindDays / graceDays (the
 * subscription_annual archetype runs 365 / 14 / 7 on this same
 * machine) and the chosen parameters are stored per billing record.
 */

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const PROTOCOL = 'MONSCHED/1.0';
const BILLING_PROTOCOL = 'MONBILL/1.0';
const WEEK_MS = 7 * 24 * 3600 * 1000;
const DAY_MS = 24 * 3600 * 1000;
const TERM_MS = 30 * DAY_MS;          // one prepaid monthly term
const RENEWAL_REMIND_MS = 7 * DAY_MS; // renewal invoice emailed this long before term end
const GRACE_MS = 7 * DAY_MS;          // runs continue this long past paidThrough, then pause

/**
 * BILLSEM/1.0 term parameters. The term machine is archetype-driven,
 * never forked: subscription_monthly runs 30d / T-7 / 7d grace and
 * subscription_annual runs 365d / T-14 / 7d grace on THIS machine.
 * enroll() accepts termDays / remindDays / graceDays; the chosen
 * parameters are stored on the billing record so renewals extend by
 * the same term the buyer originally bought.
 */
const TERM_PARAMS = Object.freeze({
  subscription_monthly: Object.freeze({ termDays: 30, remindDays: 7, graceDays: 7 }),
  subscription_annual: Object.freeze({ termDays: 365, remindDays: 14, graceDays: 7 }),
});

function termParamsOf(opts) {
  const o = opts || {};
  const days = (v, fallback) => {
    const n = Number(v);
    return Number.isFinite(n) && n > 0 ? n * DAY_MS : fallback;
  };
  return {
    termMs: days(o.termDays, TERM_MS),
    remindMs: days(o.remindDays, RENEWAL_REMIND_MS),
    graceMs: days(o.graceDays, GRACE_MS),
  };
}

/** Parameters a billing record actually runs on (stored at purchase;
 *  legacy records predate parameterization and use the defaults). */
function billingParams(billing) {
  const b = billing || {};
  return {
    termMs: Number(b.termMs) > 0 ? Number(b.termMs) : TERM_MS,
    remindMs: Number(b.remindMs) > 0 ? Number(b.remindMs) : RENEWAL_REMIND_MS,
    graceMs: Number(b.graceMs) > 0 ? Number(b.graceMs) : GRACE_MS,
  };
}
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

/* ---------------- MONBILL/1.0 — prepaid-term billing ---------------- */

function renewalUrl(rec) {
  return 'https://zeusai.pro/checkout/?plan=' + encodeURIComponent(rec.serviceId)
    + '&renew=' + encodeURIComponent(rec.enrollmentId);
}

function priceUsdFor(serviceId) {
  try {
    const row = require('./instant-catalog').byId(serviceId);
    const n = Number(row && row.priceUSD);
    if (Number.isFinite(n) && n > 0) return n;
  } catch (_) { /* amount omitted from copy rather than invented */ }
  return null;
}

/** Billing object for a freshly paid term starting at startMs.
 *  Term parameters default to the monthly archetype and are stored
 *  on the record (BILLSEM/1.0 parameterization). */
function newBilling(orderId, startMs, termOpts) {
  const params = termParamsOf(termOpts);
  const paidThrough = new Date(startMs + params.termMs).toISOString();
  return {
    protocol: BILLING_PROTOCOL,
    model: 'prepaid_term',
    status: 'current', // current | grace | paused_unpaid | cancelled
    termStartedAt: new Date(startMs).toISOString(),
    termMs: params.termMs,
    remindMs: params.remindMs,
    graceMs: params.graceMs,
    paidThrough,
    remindedFor: null,
    graceNotifiedFor: null,
    pausedNotifiedFor: null,
    payments: [{ orderId: String(orderId), at: new Date(startMs).toISOString(), paidThrough }],
  };
}

/**
 * Backfill billing for enrollments created before MONBILL/1.0: the
 * original payment bought one term from the enrollment date. Never
 * fabricates a payment beyond that single recorded order.
 */
function ensureBilling(rec) {
  if (rec.billing && rec.billing.paidThrough) return rec.billing;
  const startMs = Date.parse(rec.enrolledAt || '') || Date.now();
  rec.billing = newBilling(rec.orderId, startMs);
  if (rec.status === 'cancelled') rec.billing.status = 'cancelled';
  return rec.billing;
}

/** Pure phase lookup: what should this enrollment's billing phase be at nowMs? */
function billingStatusAt(rec, nowMs) {
  if (!rec || rec.status === 'cancelled') return 'cancelled';
  const billing = rec.billing && rec.billing.paidThrough ? rec.billing : ensureBilling(rec);
  const paidThroughMs = Date.parse(billing.paidThrough);
  const params = billingParams(billing);
  if (nowMs <= paidThroughMs) {
    return (paidThroughMs - nowMs <= params.remindMs) ? 'due_soon' : 'current';
  }
  if (nowMs <= paidThroughMs + params.graceMs) return 'grace';
  return 'paused_unpaid';
}

/**
 * Apply a renewal payment to an enrollment inside an already-loaded
 * state (no save). Idempotent per orderId. Extends from the later of
 * the current paidThrough and the payment time, so paying inside grace
 * loses no days and paying after a pause restarts the term at payment
 * time. Returns the payment record, or null when already recorded.
 */
function applyRenewal(rec, payment) {
  const billing = ensureBilling(rec);
  const orderId = String((payment && payment.orderId) || '');
  if (!orderId) return null;
  if (billing.payments.some((p) => p.orderId === orderId)) return null;
  const atMs = Number(payment.atMs || Date.now());
  const base = Math.max(Date.parse(billing.paidThrough) || 0, atMs);
  const paidThrough = new Date(base + billingParams(billing).termMs).toISOString();
  const record = { orderId, at: new Date(atMs).toISOString(), paidThrough };
  billing.payments.push(record);
  billing.paidThrough = paidThrough;
  billing.status = 'current';
  billing.remindedFor = null;
  billing.graceNotifiedFor = null;
  billing.pausedNotifiedFor = null;
  return record;
}

/**
 * Record a renewal payment by enrollmentId (used when a paid renewal
 * order is fulfilled out of band). Returns the updated enrollment, or
 * null when the enrollment does not exist, is cancelled, or the payment
 * was already recorded.
 */
function recordRenewalPayment(enrollmentIdValue, payment) {
  const state = loadState();
  const rec = state.enrollments.find((e) => e.enrollmentId === enrollmentIdValue);
  if (!rec || rec.status === 'cancelled') return null;
  const applied = applyRenewal(rec, payment || {});
  if (!applied) return null;
  saveState(state);
  appendRun({
    kind: 'billing', event: 'renewal_payment', enrollmentId: rec.enrollmentId,
    serviceId: rec.serviceId, orderId: applied.orderId, paidThrough: applied.paidThrough,
    at: applied.at,
  });
  return rec;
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
  const nowMs = Number(opts.nowMs || Date.now());
  const state = loadState();
  const existing = state.enrollments.find((e) => e.enrollmentId === id);
  if (existing) {
    ensureBilling(existing);
    if (opts.email && !existing.email) existing.email = String(opts.email);
    saveState(state);
    return existing;
  }
  // MONBILL/1.0: a repeat purchase of the same SKU for the same domain
  // set is a renewal payment on the live enrollment, never a duplicate.
  const renewalOf = state.enrollments.find((e) => e.serviceId === serviceId
    && e.status !== 'cancelled'
    && e.domains.join(',') === subject);
  if (renewalOf) {
    if (opts.email && !renewalOf.email) renewalOf.email = String(opts.email);
    const applied = applyRenewal(renewalOf, { orderId, atMs: nowMs });
    saveState(state);
    if (applied) {
      appendRun({
        kind: 'billing', event: 'renewal_payment', enrollmentId: renewalOf.enrollmentId,
        serviceId, orderId, paidThrough: applied.paidThrough, at: applied.at,
      });
    }
    return renewalOf;
  }
  const now = new Date(nowMs).toISOString();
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
    billing: newBilling(orderId, nowMs, opts),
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
  if (rec.billing) rec.billing.status = 'cancelled';
  saveState(state);
  return true;
}

function billingEmailText(rec, kind) {
  const billing = rec.billing;
  const price = priceUsdFor(rec.serviceId);
  const priceLine = price ? ('Renewal for the next 30-day term is $' + price.toFixed(2) + '.') : '';
  const link = renewalUrl(rec);
  const head = 'ZeusAI Monitor — ' + rec.domains.join(', ');
  if (kind === 'renewal_reminder') {
    return [head, '',
      'Your prepaid monitor term ends on ' + billing.paidThrough.slice(0, 10) + '.',
      'ZeusAI does not store a payment mandate and cannot charge you automatically,',
      'so renewal is manual: pay the renewal invoice here and the next term is',
      'credited to this same enrollment — ' + link,
      priceLine,
      'If the term is not renewed, monitoring continues for a 7-day grace period',
      'after ' + billing.paidThrough.slice(0, 10) + ' and then pauses until a renewal payment lands.',
      'To stop, simply do not renew; there is nothing to cancel and no charge will follow.',
    ].join('\n');
  }
  if (kind === 'grace_notice') {
    return [head, '',
      'Your prepaid monitor term ended on ' + billing.paidThrough.slice(0, 10) + ' and has not been renewed yet.',
      'Monitoring is still running in its 7-day grace period. Renew here to keep it',
      'uninterrupted: ' + link,
      priceLine,
      'If no renewal payment arrives by the end of the grace period, monitoring',
      'pauses (no scans, no reports) until you renew.',
    ].join('\n');
  }
  return [head, '',
    'Your prepaid monitor term ended on ' + billing.paidThrough.slice(0, 10) + ' and the grace period is over,',
    'so monitoring is now PAUSED: no further scans or reports until you renew.',
    'Renew any time here — a payment restarts a fresh 30-day term on this same',
    'enrollment: ' + link,
    priceLine,
  ].join('\n');
}

/**
 * Advance every enrollment's billing state machine to nowMs: send the
 * renewal invoice email before term end, the past-due notice inside
 * grace, and pause monitoring when an unpaid term leaves grace.
 * Events are appended to runs.jsonl (kind:'billing') and returned.
 * Deps are injectable for tests; mail goes through the same sendMail
 * dep as monitor reports.
 */
async function runBillingCycle(options) {
  const opts = options || {};
  const deps = resolveDeps(opts.deps);
  const nowMs = Number(opts.nowMs || Date.now());
  const state = loadState();
  const events = [];
  let changed = false;
  for (const rec of state.enrollments) {
    if (rec.status === 'cancelled') continue;
    const hadBilling = !!(rec.billing && rec.billing.paidThrough);
    const billing = ensureBilling(rec);
    if (!hadBilling) changed = true; // legacy backfill must persist even with no phase event
    const phase = billingStatusAt(rec, nowMs);
    const stored = billing.status;
    const emit = async (event, kind, subject) => {
      const entry = {
        kind: 'billing', event, enrollmentId: rec.enrollmentId, serviceId: rec.serviceId,
        domains: rec.domains, paidThrough: billing.paidThrough, at: new Date(nowMs).toISOString(),
      };
      if (rec.email) {
        const mail = await deps.sendMail({ to: rec.email, subject, text: billingEmailText(rec, kind) });
        entry.email = mail && mail.ok ? 'sent' : (mail && mail.queued ? 'queued' : 'attempted');
      } else {
        entry.email = 'skipped_no_email';
      }
      events.push(entry); appendRun(entry);
    };
    if (phase === 'due_soon' && billing.remindedFor !== billing.paidThrough) {
      billing.remindedFor = billing.paidThrough; changed = true;
      await emit('renewal_reminder', 'renewal_reminder',
        'ZeusAI Monitor renewal invoice — term ends ' + billing.paidThrough.slice(0, 10) + ' — ' + rec.domains.join(', '));
    }
    if (phase === 'grace' && billing.graceNotifiedFor !== billing.paidThrough) {
      billing.graceNotifiedFor = billing.paidThrough; billing.status = 'grace'; changed = true;
      await emit('grace_notice', 'grace_notice',
        'ZeusAI Monitor — term ended, grace period running — ' + rec.domains.join(', '));
    }
    if (phase === 'paused_unpaid' && stored !== 'paused_unpaid') {
      billing.status = 'paused_unpaid'; changed = true;
      if (billing.pausedNotifiedFor !== billing.paidThrough) {
        billing.pausedNotifiedFor = billing.paidThrough;
        await emit('paused_unpaid', 'paused_notice',
          'ZeusAI Monitor paused — renewal required — ' + rec.domains.join(', '));
      }
    }
    if ((phase === 'current' || phase === 'due_soon') && stored !== 'current' && stored !== 'cancelled') {
      billing.status = 'current'; changed = true;
    }
  }
  if (changed) saveState(state);
  return events;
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

function resolveLiveSku(tier, curGaps, shelf) {
  const rows = Array.isArray(shelf) ? shelf : [];
  const find = (id) => rows.find((r) => r && r.id === id && r.buyable !== false && Number.isFinite(Number(r.priceUsd)));

  // Security-headers-only: prefer the dedicated $99 kit if present on the shelf.
  if (Array.isArray(curGaps) && curGaps.length === 1 && curGaps[0] === 'security_headers') {
    const kit = find('instant-security-headers-pqc-kit');
    if (kit) return kit;
  }

  const candidateMap = {
    'unicorn:llms-express': ['unicorn:llms-express', 'instant-website-audit', 'instant-dfy-fix-starter'],
    'fix-pack': ['unicorn:ai-fix-pack', 'fix-pack', 'instant-website-audit', 'instant-dfy-fix-starter'],
    'instant-website-audit': ['instant-website-audit', 'instant-dfy-fix-starter'],
    'dfy-starter': ['instant-dfy-fix-starter', 'dfy-starter', 'instant-website-audit'],
  };
  const candidates = candidateMap[tier] || [];
  for (const id of candidates) {
    const hit = find(id);
    if (hit) return hit;
  }
  return null;
}

function buildRemediationAlert({ domain, curGaps, newGaps, shelf }) {
  const openGaps = Array.isArray(curGaps) ? curGaps.filter(Boolean) : [];
  const opened = Array.isArray(newGaps) ? newGaps.filter(Boolean) : [];
  if (openGaps.length === 0) return null;

  let plan;
  try {
    plan = require('../../backend/lib/remediation-planner').planRemediation({
      domain,
      failingCheckIds: openGaps,
      shelf,
    });
  } catch (_) {
    return null;
  }
  if (!plan || !plan.recommendation || plan.recommendation.tier === 'none') return null;

  const liveShelf = Array.isArray(shelf)
    ? shelf
    : (() => { try { return require('./public-shelf').publicShelf() || []; } catch (_) { return []; } })();

  const matched = plan.recommendation.tier === 'free_manual'
    ? null
    : resolveLiveSku(plan.recommendation.tier, openGaps, liveShelf);

  const listPriceUsd = matched ? Number(matched.priceUsd) : 0;
  const btcPriceUsd = matched && Number.isFinite(Number(matched.priceBtcPayUsd))
    ? Number(matched.priceBtcPayUsd)
    : Math.round(listPriceUsd * 0.9 * 100) / 100;
  const checkoutUrl = matched
    ? (String(matched.ctaHref || '').startsWith('http')
      ? String(matched.ctaHref)
      : 'https://zeusai.pro' + (matched.ctaHref || ('/checkout/?plan=' + encodeURIComponent(matched.id))))
    : null;

  const lines = [];
  lines.push('');
  lines.push('---');
  if (opened.length > 0) {
    lines.push('ALERT: ' + opened.length + ' NEW issue(s) detected on ' + domain + ': ' + opened.join(', '));
  } else {
    lines.push('Open issues detected on ' + domain + ': ' + openGaps.join(', '));
  }
  lines.push('');
  lines.push('Recommended minimal remediation plan (REM-DAG/1.0):');
  for (const step of plan.steps) {
    const tag = opened.includes(step.id) ? '[NEW] ' : '';
    lines.push('  ' + step.order + '. ' + tag + step.id + ' — ' + step.summary);
  }
  lines.push('');
  if (matched && checkoutUrl) {
    lines.push('Cheapest sufficient automated solution on zeusai.pro:');
    lines.push('  Service: ' + matched.title + ' (' + matched.id + ')');
    lines.push('  Price: $' + listPriceUsd.toFixed(2) + ' list (Bitcoin -10%: $' + btcPriceUsd.toFixed(2) + ') · Digital delivery: $0');
    lines.push('  Order & generate fix pack: ' + checkoutUrl);
    lines.push('  How install works (zero passwords): download your pack + AUTOINSTALL/1.0 adapters (Cloudflare Worker, WordPress plugin, Shopify Liquid, GitHub Actions PR, or deploy.sh), install once, and ZeusAI automatically re-scans and issues an Ed25519 Proof-of-Fix receipt when FAIL -> PASS.');
  } else {
    lines.push('Recommended action: manual owner verification only ($0 — no paid pack needed).');
  }
  lines.push('Live audit report: https://zeusai.pro/audit/' + domain);
  lines.push('Honest note: technical readiness fixes do not guarantee AI citations or search rankings.');

  return {
    sku: matched ? matched.id : null,
    title: matched ? matched.title : null,
    tier: plan.recommendation.tier,
    listPriceUsd,
    btcPriceUsd,
    checkoutUrl,
    stepCount: plan.stepCount,
    newGaps: opened,
    openGaps,
    text: lines.join('\n'),
  };
}

/**
 * Run every due enrollment (or all when force). Deps are injectable for
 * tests. Returns per-domain run records; each is also appended to runs.jsonl.
 */
async function runDue(options) {
  const opts = options || {};
  const deps = resolveDeps(opts.deps);
  const nowMs = Number(opts.nowMs || Date.now());
  // MONBILL/1.0: advance billing first (reminders, grace, pause). A
  // billing failure must never take the scan runs down with it.
  try { await runBillingCycle({ nowMs, deps }); } catch (err) {
    console.warn('[monitor-scheduler] billing cycle failed:', err && err.message);
  }
  const state = loadState();
  const results = [];
  for (const rec of state.enrollments) {
    if (rec.status !== 'enrolled') continue;
    if (billingStatusAt(rec, nowMs) === 'paused_unpaid') continue; // unpaid past grace: no scans, no reports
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
        const newGaps = curGaps.filter((g) => !prevGaps.includes(g));
        run.flips = flips;
        run.newGaps = newGaps;
        run.openGaps = curGaps;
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
        // Attach honest, live-priced remediation plan when open or newly detected gaps exist.
        const shelfForQuote = Array.isArray(deps.shelf)
          ? deps.shelf
          : (() => { try { return require('./public-shelf').publicShelf() || []; } catch (_) { return []; } })();
        const rem = buildRemediationAlert({ domain, curGaps, newGaps, shelf: shelfForQuote });
        if (rem) {
          run.remediation = {
            sku: rem.sku,
            tier: rem.tier,
            listPriceUsd: rem.listPriceUsd,
            btcPriceUsd: rem.btcPriceUsd,
            checkoutUrl: rem.checkoutUrl,
            stepCount: rem.stepCount,
          };
          report += '\n' + rem.text;
        } else {
          run.remediation = null;
        }
        run.reportChars = report ? report.length : 0;
        if (rec.email) {
          const subject = newGaps.length > 0
            ? 'ZeusAI alert: ' + newGaps.length + ' new issue(s) found — ' + domain + ' — ' + run.ranAt.slice(0, 10)
            : 'ZeusAI monitor report — ' + domain + ' — ' + run.ranAt.slice(0, 10);
          const mail = await deps.sendMail({
            to: rec.email,
            subject,
            text: report,
          });
          run.email = mail && mail.ok ? 'sent' : (mail && mail.queued ? 'queued' : 'attempted');
          run.emailDetail = mail ? String(mail.reason || mail.provider || mail.id || '').slice(0, 80) : '';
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
  PROTOCOL, BILLING_PROTOCOL, SUPPORTED, WEEK_MS,
  TERM_MS, RENEWAL_REMIND_MS, GRACE_MS, TERM_PARAMS,
  enroll, enrollFromReceipt, cancel, listEnrollments, runDue, start,
  recordRenewalPayment, runBillingCycle, billingStatusAt, ensureBilling, renewalUrl,
  buildRemediationAlert, resolveLiveSku,
  normalizeDomain, enrollmentId, storeDir, _loadState: loadState,
};
