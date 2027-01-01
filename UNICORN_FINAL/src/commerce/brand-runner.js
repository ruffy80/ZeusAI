'use strict';

/**
 * Brand Runner — BRANDRUN/1.0
 *
 * Owns the recurring presence checks for the Brand Impersonation &
 * Phishing Monitor SKUs (instant-brand-monitor-starter / -growth /
 * -scale), which used to be founding-assisted: the variant generator
 * and the lawful presence check existed (src/commerce/brand-
 * impersonation.js) and the first report rendered the check set, but
 * no scheduler ever re-ran the checks on the promised cadence.
 *
 * A run does, with zero human steps:
 *   1. generate the tier-capped typosquat variant set for every
 *      enrolled brand domain (brand-impersonation.variantsFor);
 *   2. check every variant with lawful public signals only — DNS
 *      resolution and an HTTP HEAD status (brand-impersonation
 *      .checkPresence; response bodies of suspected phishing sites
 *      are never fetched or stored);
 *   3. diff the resolving set against the previous dated run: a
 *      variant that resolves now and did not resolve at the previous
 *      run is a NEW presence alert;
 *   4. render the dated report via money-services (brandMonitorReport,
 *      presence map injected) and email it to the buyer; the subject
 *      flags the count of new resolving variants when there are any.
 *
 * The first run of an enrollment establishes the baseline: every
 * resolving variant is listed in the report's Presence alerts table,
 * and nothing is labelled "new" until a later run diffs against it.
 * A failed check is recorded with its reason; no presence is ever
 * invented — an unreachable resolver records the variant unchecked,
 * never absent.
 *
 * Billing — MONBILL/1.0 (recurring-billing truth, same model as
 * monitor-scheduler / citation-runner): no payment rail connected to
 * this system can rebill a buyer (one-time BTC / PayPal /
 * NOWPayments invoices, no stored mandate; Whop has no API/webhook
 * integration here), so these SKUs are sold and run as a PREPAID
 * 30-DAY TERM, never auto-recurring: each payment buys one term
 * recorded on the enrollment (billing.payments, billing
 * .paidThrough); a renewal invoice is emailed 7 days before the term
 * ends; a 7-day grace period follows (checks continue, past-due
 * notice sent); after grace the enrollment is paused_unpaid — no
 * checks, no reports — until a renewal payment lands. A repeat
 * purchase of the same SKU for the same brand-domain set IS the
 * renewal and folds into the existing enrollment.
 */

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const https = require('https');
const http = require('http');

const PROTOCOL = 'BRANDRUN/1.0';
const BILLING_PROTOCOL = 'MONBILL/1.0';
const WEEK_MS = 7 * 24 * 3600 * 1000;
const DAY_MS = 24 * 3600 * 1000;
const TERM_MS = 30 * DAY_MS;          // one prepaid term
const RENEWAL_REMIND_MS = 7 * DAY_MS; // renewal invoice emailed this long before term end
const GRACE_MS = 7 * DAY_MS;          // checks continue this long past paidThrough, then pause
const CHECK_CONCURRENCY = 8;

const money = require('./money-services');
const brand = require('./brand-impersonation');
const SUPPORTED = money.BRAND_MONITOR_TIERS;

function cadenceMsFor(serviceId) {
  const tier = SUPPORTED[serviceId];
  return tier && tier.cadence === 'daily' ? DAY_MS : WEEK_MS;
}

function storeDir() {
  const dir = process.env.BRAND_RUNNER_DIR
    || (process.env.ZEUS_STATE_DIR ? path.join(process.env.ZEUS_STATE_DIR, 'brand-runner') : null)
    || (process.env.ACME_DATA_DIR ? path.join(process.env.ACME_DATA_DIR, '..', 'brand-runner') : null)
    || path.join(__dirname, '..', '..', 'data', 'brand-runner');
  try { fs.mkdirSync(dir, { recursive: true }); } catch (_) { /* surfaced on write */ }
  return dir;
}

function stateFile() { return path.join(storeDir(), 'enrollments.json'); }
function runsFile() { return path.join(storeDir(), 'runs.jsonl'); }

function normalizeDomain(raw) {
  const s = String(raw || '').trim().toLowerCase()
    .replace(/^https?:\/\//, '').replace(/^www\./, '').split('/')[0].split('?')[0].split('#')[0];
  return /^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$/.test(s) ? s : '';
}

function enrollmentId(serviceId, orderId, domains) {
  return 'brm_' + crypto.createHash('sha256')
    .update(String(serviceId) + '|' + String(orderId) + '|' + domains.slice().sort().join(','))
    .digest('hex').slice(0, 16);
}

function loadState() {
  try {
    const parsed = JSON.parse(fs.readFileSync(stateFile(), 'utf8'));
    if (parsed && Array.isArray(parsed.enrollments)) return parsed;
  } catch (_) { /* missing/corrupt -> empty */ }
  return { protocol: PROTOCOL, enrollments: [] };
}

function saveState(state) {
  const file = stateFile();
  const tmp = file + '.tmp.' + process.pid + '.' + Date.now();
  fs.writeFileSync(tmp, JSON.stringify(state, null, 2), 'utf8');
  fs.renameSync(tmp, file);
}

function appendRun(record) {
  try { fs.appendFileSync(runsFile(), JSON.stringify(record) + '\n', 'utf8'); } catch (_) { /* best effort */ }
}

/* ---------------- MONBILL/1.0 — prepaid-term billing ---------------- */

function renewalUrl(rec) {
  return 'https://zeusai.pro/checkout/?plan=' + encodeURIComponent(rec.serviceId)
    + '&renew=' + encodeURIComponent(rec.enrollmentId);
}

function priceUsdFor(serviceId) {
  const tier = SUPPORTED[serviceId];
  const n = Number(tier && tier.priceUSD);
  return Number.isFinite(n) && n > 0 ? n : null;
}

/** Billing object for a freshly paid term starting at startMs. */
function newBilling(orderId, startMs) {
  const paidThrough = new Date(startMs + TERM_MS).toISOString();
  return {
    protocol: BILLING_PROTOCOL,
    model: 'prepaid_term',
    status: 'current', // current | grace | paused_unpaid | cancelled
    termStartedAt: new Date(startMs).toISOString(),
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
  if (nowMs <= paidThroughMs) {
    return (paidThroughMs - nowMs <= RENEWAL_REMIND_MS) ? 'due_soon' : 'current';
  }
  if (nowMs <= paidThroughMs + GRACE_MS) return 'grace';
  return 'paused_unpaid';
}

/**
 * Apply a renewal payment to an enrollment inside an already-loaded
 * state (no save). Idempotent per orderId. Extends from the later of
 * the current paidThrough and the payment time — renewing early stacks
 * with no lost days, renewing late restarts at payment time and grace
 * days are never billed retroactively.
 */
function applyRenewal(rec, payment) {
  const billing = ensureBilling(rec);
  const orderId = String((payment && payment.orderId) || '');
  if (!orderId) return null;
  if (billing.payments.some((p) => p.orderId === orderId)) return null;
  const atMs = Number(payment.atMs || Date.now());
  const base = Math.max(Date.parse(billing.paidThrough) || 0, atMs);
  const paidThrough = new Date(base + TERM_MS).toISOString();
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

function billingEmailText(rec, kind) {
  const billing = rec.billing;
  const price = priceUsdFor(rec.serviceId);
  const priceLine = price ? ('Renewal for the next 30-day term is $' + price.toFixed(2) + '.') : '';
  const link = renewalUrl(rec);
  const head = 'ZeusAI Brand Monitor — ' + (rec.brandName || rec.domains.join(', '));
  if (kind === 'renewal_reminder') {
    return [head, '',
      'Your prepaid brand-monitor term ends on ' + billing.paidThrough.slice(0, 10) + '.',
      'ZeusAI does not store a payment mandate and cannot charge you automatically,',
      'so renewal is manual: pay the renewal invoice here and the next term is',
      'credited to this same enrollment — ' + link,
      priceLine,
      'If the term is not renewed, checks continue for a 7-day grace period',
      'after ' + billing.paidThrough.slice(0, 10) + ' and then pause until a renewal payment lands.',
      'To stop, simply do not renew; there is nothing to cancel and no charge will follow.',
    ].join('\n');
  }
  if (kind === 'grace_notice') {
    return [head, '',
      'Your prepaid brand-monitor term ended on ' + billing.paidThrough.slice(0, 10) + ' and has not been renewed yet.',
      'Checks are still running in their 7-day grace period. Renew here to keep them',
      'uninterrupted: ' + link,
      priceLine,
      'If no renewal payment arrives by the end of the grace period, monitoring',
      'pauses (no checks, no reports) until you renew.',
    ].join('\n');
  }
  return [head, '',
    'Your prepaid brand-monitor term ended on ' + billing.paidThrough.slice(0, 10) + ' and the grace period is over,',
    'so monitoring is now PAUSED: no further checks or reports until you renew.',
    'Renew any time here — a payment restarts a fresh 30-day term on this same',
    'enrollment: ' + link,
    priceLine,
  ].join('\n');
}

/**
 * Advance every enrollment's billing state machine to nowMs: renewal
 * invoice email before term end, past-due notice inside grace, pause
 * after grace. Events are appended to runs.jsonl (kind:'billing') and
 * returned. Deps are injectable for tests; mail goes through the same
 * sendMail dep as brand reports.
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
        'ZeusAI Brand Monitor renewal invoice — term ends ' + billing.paidThrough.slice(0, 10) + ' — ' + rec.domains.join(', '));
    }
    if (phase === 'grace' && billing.graceNotifiedFor !== billing.paidThrough) {
      billing.graceNotifiedFor = billing.paidThrough; billing.status = 'grace'; changed = true;
      await emit('grace_notice', 'grace_notice',
        'ZeusAI Brand Monitor — term ended, grace period running — ' + rec.domains.join(', '));
    }
    if (phase === 'paused_unpaid' && stored !== 'paused_unpaid') {
      billing.status = 'paused_unpaid'; changed = true;
      if (billing.pausedNotifiedFor !== billing.paidThrough) {
        billing.pausedNotifiedFor = billing.paidThrough;
        await emit('paused_unpaid', 'paused_notice',
          'ZeusAI Brand Monitor paused — renewal required — ' + rec.domains.join(', '));
      }
    }
    if ((phase === 'current' || phase === 'due_soon') && stored !== 'current' && stored !== 'cancelled') {
      billing.status = 'current'; changed = true;
    }
  }
  if (changed) saveState(state);
  return events;
}

/* ---------------- enrollment ---------------- */

function splitList(raw) {
  if (Array.isArray(raw)) return raw;
  return String(raw || '').split(/[,\n;]+/).map((s) => s.trim()).filter(Boolean);
}

function enroll(input) {
  const opts = input || {};
  const serviceId = String(opts.serviceId || '');
  const tier = SUPPORTED[serviceId];
  if (!tier) return null;
  const orderId = String(opts.orderId || opts.receiptId || '');
  if (!orderId) return null;
  const domains = (Array.isArray(opts.domains) ? opts.domains : splitList(opts.domains))
    .map(normalizeDomain).filter(Boolean)
    .filter((d, i, a) => a.indexOf(d) === i)
    .slice(0, tier.brandDomains);
  if (!domains.length) return null;
  const id = enrollmentId(serviceId, orderId, domains);
  const nowMs = Number(opts.nowMs || Date.now());
  const state = loadState();
  const existing = state.enrollments.find((e) => e.enrollmentId === id);
  if (existing) {
    ensureBilling(existing);
    if (opts.email && !existing.email) existing.email = String(opts.email);
    if (opts.brandName && !existing.brandName) existing.brandName = String(opts.brandName).slice(0, 80);
    saveState(state);
    return existing;
  }
  // MONBILL/1.0: a repeat purchase of the same SKU for the same
  // brand-domain set is a renewal payment on the live enrollment,
  // never a duplicate.
  const key = domains.slice().sort().join(',');
  const renewalOf = state.enrollments.find((e) => e.serviceId === serviceId
    && e.status !== 'cancelled'
    && e.domains.slice().sort().join(',') === key);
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
    brandName: opts.brandName ? String(opts.brandName).slice(0, 80) : null,
    domains,
    keywords: (Array.isArray(opts.keywords) ? opts.keywords : splitList(opts.keywords))
      .map((k) => String(k).toLowerCase().replace(/[^a-z0-9-]/g, '')).filter(Boolean).slice(0, 10),
    cadenceMs: cadenceMsFor(serviceId),
    status: 'enrolled',
    billing: newBilling(orderId, nowMs),
    enrolledAt: now,
    lastRunAt: null,
    nextRunAt: now,
    runs: 0,
    present: null, // baseline resolving set {variant: {httpStatus, checkedAt}} after the first run
  };
  state.enrollments.push(record);
  saveState(state);
  return record;
}

function enrollFromReceipt(receipt, serviceId) {
  try {
    if (!receipt || !SUPPORTED[String(serviceId || '')]) return null;
    const bags = [receipt.inputs, receipt.meta && receipt.meta.inputs, receipt.buyer && receipt.buyer.inputs]
      .filter((b) => b && typeof b === 'object');
    const pick = (keys) => {
      for (const bag of bags) for (const k of keys) if (bag[k]) return bag[k];
      return '';
    };
    return enroll({
      serviceId,
      orderId: receipt.id || receipt.orderId,
      email: receipt.customerEmail || receipt.email || (receipt.meta && receipt.meta.email) || null,
      brandName: pick(['brandName', 'brand']),
      domains: splitList(pick(['brandDomains', 'domains', 'brandDomain', 'domain', 'url'])),
      keywords: splitList(pick(['keywords'])),
    });
  } catch (_) { return null; }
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

function listEnrollments() { return loadState().enrollments; }

/* ---------------- presence checks ---------------- */

/**
 * HTTP HEAD status for a suspected variant host. Status only — the
 * response body is never read or stored. Resolves {status:null} on
 * any error so presence rests on the DNS signal alone.
 */
function httpHead(url, timeoutMs) {
  return new Promise((resolve) => {
    let done = false;
    const finish = (status) => { if (!done) { done = true; resolve({ status }); } };
    try {
      const lib = String(url).startsWith('http://') ? http : https;
      const req = lib.request(url, { method: 'HEAD', timeout: Number(timeoutMs || 6000) }, (res) => {
        res.resume();
        finish(Number(res.statusCode) || null);
      });
      req.on('timeout', () => { req.destroy(); finish(null); });
      req.on('error', () => finish(null));
      req.end();
    } catch (_) { finish(null); }
  });
}

async function mapPool(items, limit, fn) {
  const out = new Array(items.length);
  let next = 0;
  const workers = [];
  const n = Math.max(1, Math.min(limit, items.length));
  for (let w = 0; w < n; w += 1) {
    workers.push((async () => {
      while (next < items.length) {
        const i = next; next += 1;
        out[i] = await fn(items[i], i);
      }
    })());
  }
  await Promise.all(workers);
  return out;
}

function defaultDeps() {
  return {
    checkPresence: (domain) => brand.checkPresence(domain, { head: httpHead }),
    renderReport: (serviceId, lines, receipt, opts) => money.write(serviceId, lines, receipt, opts),
    sendMail: async ({ to, subject, text }) => {
      try {
        const tx = require('./transactional-email');
        if (tx && typeof tx.sendRaw === 'function') {
          return tx.sendRaw({ to, subject, text, type: 'brand_report', userId: String(to), orderId: 'brand-runner' });
        }
      } catch (_) { /* fall through */ }
      const mailer = require('../../backend/email');
      return mailer.sendMail({ to, subject, text, type: 'brand_report', userId: String(to), orderId: 'brand-runner' });
    },
  };
}

function resolveDeps(injected) {
  const d = Object.assign({}, injected || {});
  const need = ['checkPresence', 'renderReport', 'sendMail'];
  if (need.some((k) => !d[k])) {
    const def = defaultDeps();
    for (const k of Object.keys(def)) if (!d[k]) d[k] = def[k];
  }
  return d;
}

function linesFor(rec) {
  return [
    rec.brandName ? 'brandName: ' + rec.brandName : '',
    'brandDomains: ' + rec.domains.join(', '),
    rec.keywords && rec.keywords.length ? 'keywords: ' + rec.keywords.join(', ') : '',
  ].filter(Boolean);
}

/**
 * Run every due brand enrollment: regenerate the tier-capped variant
 * set, check every variant (DNS + HEAD status), diff the resolving
 * set against the previous run, render + email the dated report.
 */
async function runDue(options) {
  const opts = options || {};
  const deps = resolveDeps(opts.deps);
  const nowMs = Number(opts.nowMs || Date.now());
  // MONBILL/1.0: advance billing first (reminders, grace, pause). A
  // billing failure must never take the check runs down with it.
  try { await runBillingCycle({ nowMs, deps }); } catch (err) {
    console.warn('[brand-runner] billing cycle failed:', err && err.message);
  }
  const state = loadState();
  const results = [];
  for (const rec of state.enrollments) {
    if (rec.status !== 'enrolled') continue;
    if (billingStatusAt(rec, nowMs) === 'paused_unpaid') continue; // unpaid past grace: no checks, no reports
    const due = opts.force === true || !rec.nextRunAt || Date.parse(rec.nextRunAt) <= nowMs;
    if (!due) continue;
    const tier = SUPPORTED[rec.serviceId];
    const run = {
      enrollmentId: rec.enrollmentId, serviceId: rec.serviceId, orderId: rec.orderId,
      domains: rec.domains, ranAt: new Date(nowMs).toISOString(), ok: false,
    };
    try {
      const perDomainCap = Math.max(1, Math.floor(tier.variants / Math.max(1, rec.domains.length)));
      const variants = [];
      for (const domain of rec.domains) {
        for (const v of brand.variantsFor(domain, {
          max: perDomainCap,
          keywords: rec.keywords && rec.keywords.length ? rec.keywords : undefined,
        })) variants.push(v);
      }
      run.variantsChecked = variants.length;
      const checked = await mapPool(variants, CHECK_CONCURRENCY, async (v) => {
        try { return { variant: v, hit: await deps.checkPresence(v.domain) }; }
        catch (err) { return { variant: v, hit: null, error: String(err && err.message || err).slice(0, 120) }; }
      });
      const presence = {};
      const presentNow = {};
      for (const c of checked) {
        if (!c.hit) continue; // check failed: recorded in the run, never reported as absent
        presence[c.variant.domain] = c.hit;
        if (c.hit.present) {
          presentNow[c.variant.domain] = { httpStatus: c.hit.httpStatus, checkedAt: c.hit.checkedAt };
        }
      }
      run.checkFailures = checked.filter((c) => !c.hit).length;
      const baseline = rec.present && typeof rec.present === 'object' ? rec.present : null;
      const newAlerts = baseline
        ? Object.keys(presentNow).filter((d) => !baseline[d])
        : [];
      run.presentCount = Object.keys(presentNow).length;
      run.newAlerts = newAlerts;
      let report = deps.renderReport(rec.serviceId, linesFor(rec), { id: rec.orderId, orderId: rec.orderId }, { presence });
      if (typeof report !== 'string' || !report) throw new Error('report_render_failed');
      if (baseline && newAlerts.length) {
        report += '\n## New presence alerts since the previous dated run\n\n'
          + newAlerts.map((d) => '- ' + d + ' — resolves now (HTTP status '
            + (presentNow[d].httpStatus == null ? 'not checked' : presentNow[d].httpStatus)
            + ', checked ' + presentNow[d].checkedAt + '); it did not resolve at the previous run.').join('\n')
          + '\n';
      }
      run.reportChars = report.length;
      if (rec.email) {
        const mail = await deps.sendMail({
          to: rec.email,
          subject: 'ZeusAI brand monitor — ' + (rec.brandName || rec.domains.join(', ')) + ' — ' + run.ranAt.slice(0, 10)
            + (newAlerts.length ? ' — ' + newAlerts.length + ' new resolving variant(s)' : ''),
          text: report,
        });
        run.email = mail && mail.ok ? 'sent' : (mail && mail.queued ? 'queued' : 'attempted');
      } else {
        run.email = 'skipped_no_email';
      }
      rec.present = presentNow;
      run.ok = true;
    } catch (err) {
      run.error = String(err && err.message || err).slice(0, 200);
    }
    results.push(run); appendRun(run);
    rec.lastRunAt = new Date(nowMs).toISOString();
    rec.nextRunAt = new Date(nowMs + (rec.cadenceMs || cadenceMsFor(rec.serviceId))).toISOString();
    rec.runs = (rec.runs || 0) + 1;
  }
  saveState(state);
  return results;
}

let timer = null;
function start(intervalMs) {
  if (timer) return timer;
  const tick = () => { runDue({}).catch((e) => console.warn('[brand-runner]', e && e.message)); };
  timer = setInterval(tick, Number(intervalMs || 6 * 3600 * 1000));
  if (timer.unref) timer.unref();
  return timer;
}

module.exports = {
  PROTOCOL, BILLING_PROTOCOL, SUPPORTED, WEEK_MS, DAY_MS,
  TERM_MS, RENEWAL_REMIND_MS, GRACE_MS,
  enroll, enrollFromReceipt, cancel, listEnrollments, runDue, start,
  recordRenewalPayment, runBillingCycle, billingStatusAt, ensureBilling, renewalUrl,
  normalizeDomain, cadenceMsFor, httpHead, _loadState: loadState,
};
