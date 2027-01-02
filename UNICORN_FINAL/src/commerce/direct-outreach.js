'use strict';

/**
 * DIRECT-OUTREACH/1.0 (WP-174) — the direct scan-and-offer lane.
 *
 * Owner decision 2027-01-02: a continuous direct channel in parallel
 * with Upwork, with zero platform fees — discover businesses
 * independently on the open web, scan them, and send
 * hyper-personalized offers directly. This module is the lane's
 * gatekeeper and composer; it reuses the existing machinery end to
 * end and invents nothing:
 *   - DA-QUEUE/1.0 (WP-163) service work queue, consumed from the
 *     WP-162 ranked plan, decides WHICH services the lane hunts for
 *     in a cycle (the atlas 'SO' channel — scan-led evidence-only
 *     outreach, mllChannel 'outreach_email');
 *   - the recorded site audit (companion-memory audit history) is
 *     the scan of record — no audit row, no outreach;
 *   - EVIDENCE-CATALOG selectOffers is the one offer engine (the
 *     same offers the companion and the agent-fit self-check use);
 *   - SUBFIT/1.0 assessSubscriptionFit adds the fitting subscription
 *     as prevention, only when it returns an offerable fit;
 *   - VALUE-COMPARE/1.0 supplies the human-vs-ZeusAI figures;
 *   - AOW/1.0 permanent exclusions + the WP-111 guard set apply on
 *     every prospect, exactly as in DA-QUEUE;
 *   - outcomes fold back as MLL/1.0 events keyed by serviceId
 *     (WP-161/WP-162 read them per service x channel).
 *
 * HARD RULES (contract-tested in test/direct-outreach.test.js):
 *   - Discovery is PUBLIC sources only (business directories, public
 *     listings, atlas segment definitions). NEVER Upwork-sourced:
 *     every domain with a submitted (active) Upwork proposal in the
 *     hunter ledger is excluded — approaching those businesses
 *     off-platform would be circumvention of a relationship that
 *     started on the platform.
 *   - No scan or no measured gap -> no email. No invented findings.
 *   - The email carries the DIAGNOSIS only (score + gap classes +
 *     measured issue lines from the audit record). Remediation
 *     content stays sealed until payment (PAYDISC discipline): the
 *     composer renders finding.issue and NEVER finding.remediation.
 *   - Exclusion join on every prospect: (a) documented permanent
 *     exclusions (AOW/1.0 + the lane's documented additions),
 *     (b) active-Upwork domains, (c) the lane's own append-only
 *     ledger (any prior send to the same domain+email, any recorded
 *     opt-out or bounce), (d) China-based prospects (PIPL — no cold
 *     outreach), (e) the audit-watchlist opt-outs.
 *   - Sending is capped per run (default 10, configurable) and
 *     spaced. The ledger is written BEFORE the send ('reserved')
 *     and AFTER it ('sent' / 'send_failed'): a crash can strand a
 *     reservation but can never double-send. A reservation older
 *     than the stale threshold is surfaced for review and is NEVER
 *     auto-resent.
 *   - Transport is injected (sendMail dep). The scheduled lane sends
 *     via Gmail under the owner's standing decision + standing email
 *     permission, driving the same reserve -> send -> mark
 *     primitives exported here; the in-system default mirrors
 *     CLIENT-SIGNAL (transactional-email sendRaw).
 *
 * Zero side effects on require(): no timers, no writes, no network.
 */

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const PROTOCOL = 'DIRECT-OUTREACH/1.0';
const WORK_PLAN_ITEM = 'WP-174';
const PUBLIC_ORIGIN = (process.env.PUBLIC_APP_URL || 'https://zeusai.pro')
  .replace(/^['"]|['"]$/g, '')
  .replace(/\/+$/, '');
const SENDER_IDENTITY = 'ZeusAI — Autonomous AI Visibility Engine';
const DIRECT_OUTREACH_FRAMING_LINE = 'ZeusAI is an autonomous system: it scanned your website, measured the findings below, and chose to write to you directly.';
const OPT_OUT_LINE = 'If you do not want to hear from ZeusAI again, reply to this email with "unsubscribe" — your address and domain are added to a permanent exclusion list and you will not be contacted again.';
const CHANNEL = 'outreach_email';
const ATLAS_CHANNEL_CODE = 'SO';
const MLL_CAMPAIGN_ID = 'wp174_direct_outreach';

const DEFAULT_MAX_SENDS_PER_RUN = 10;
const DEFAULT_SEGMENT_SIZE = 3;
const DEFAULT_SEND_SPACING_MS = 1500;
const STALE_RESERVATION_MS = 6 * 3600 * 1000;
const EMAIL_SOURCES = Object.freeze(['site', 'directory']);

/* Documented exclusions NOT yet in the AOW/1.0 permanent lists
 * (growth records through 2027-01-02: final DSN failures, hard
 * bounces and opt-outs from the documented outreach waves). Merged
 * with the AOW lists on every check — never a replacement. */
const DIRECT_EXCLUDED_DOMAINS = Object.freeze([
  'onemoreeurope.nl',
  'straightnorth.com',
  'rebornskinstore.com',
]);
const DIRECT_EXCLUDED_EMAILS = Object.freeze([
  'info@onemoreeurope.nl',
  'info@straightnorth.com',
  'support@rebornskinstore.com',
]);

const DATA_DIR = process.env.UNICORN_COMMERCE_DIR
  || process.env.COMMERCE_DATA_DIR
  || path.join(__dirname, '..', '..', 'data', 'commerce');
const LEDGER_FILE = path.join(DATA_DIR, 'direct-outreach-ledger.jsonl');
const SEEDS_FILE = path.join(DATA_DIR, 'direct-outreach-seeds.jsonl');

const OUTCOMES = Object.freeze(['replied', 'bounced', 'opt_out', 'converted']);

/* ------------------------------------------------------------------ */
/* Small pure helpers                                                  */
/* ------------------------------------------------------------------ */

function normalizeDomain(raw) {
  let d = String(raw || '').trim().toLowerCase();
  d = d.replace(/^https?:\/\//, '').replace(/^www\./, '');
  d = d.split('/')[0].split('?')[0].split('#')[0].split(':')[0];
  return d || null;
}

function normalizeEmail(raw) {
  const e = String(raw || '').trim().toLowerCase();
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e) ? e : null;
}

function prospectIdFor(domain, email) {
  return 'do_' + crypto.createHash('sha256').update(`${domain}:${email}`).digest('hex').slice(0, 16);
}

function reportUrlFor(domain) {
  return domain ? `${PUBLIC_ORIGIN}/audit/${domain}` : null;
}

function money(v) {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? '$' + (Number.isInteger(n) ? String(n) : n.toFixed(2)) : null;
}

function dateLabel(iso) {
  return iso ? String(iso).slice(0, 10) : 'latest';
}

function safeList(fn) {
  try { const v = fn(); return Array.isArray(v) ? v : []; } catch (_) { return []; }
}

/* ------------------------------------------------------------------ */
/* Ledger (append-only JSONL, client-signal pattern)                   */
/* ------------------------------------------------------------------ */

function defaultReadLedger(filePath) {
  const fp = filePath || LEDGER_FILE;
  if (!fs.existsSync(fp)) return [];
  const rows = [];
  for (const line of fs.readFileSync(fp, 'utf8').split('\n')) {
    const t = line.trim();
    if (!t) continue;
    try { const r = JSON.parse(t); if (r && typeof r === 'object') rows.push(r); } catch (_) { /* skip corrupt line */ }
  }
  return rows;
}

function defaultAppendLedger(record, filePath) {
  const fp = filePath || LEDGER_FILE;
  fs.mkdirSync(path.dirname(fp), { recursive: true });
  fs.appendFileSync(fp, JSON.stringify(record) + '\n', 'utf8');
  return record;
}

function defaultReadSeeds(filePath) {
  const fp = filePath || SEEDS_FILE;
  if (!fs.existsSync(fp)) return [];
  const rows = [];
  for (const line of fs.readFileSync(fp, 'utf8').split('\n')) {
    const t = line.trim();
    if (!t) continue;
    try { const r = JSON.parse(t); if (r && typeof r === 'object') rows.push(r); } catch (_) { /* skip corrupt line */ }
  }
  return rows;
}

/** Fold the lane ledger into per-(domain,email) send state. */
function foldLedger(rows) {
  const byKey = new Map();
  const outcomes = [];
  for (const r of Array.isArray(rows) ? rows : []) {
    if (!r || typeof r !== 'object') continue;
    if (r.kind === 'outcome') { outcomes.push(r); continue; }
    if (!r.domain || !r.email) continue;
    const key = `${r.domain}:${r.email}`;
    const prev = byKey.get(key) || { domain: r.domain, email: r.email, reservedAt: null, sentAt: null, failedAt: null, primaryServiceId: null };
    if (r.state === 'reserved' && (!prev.reservedAt || String(r.at) > prev.reservedAt)) prev.reservedAt = r.at;
    if (r.state === 'sent') { prev.sentAt = r.at; prev.primaryServiceId = r.primaryServiceId || prev.primaryServiceId; }
    if (r.state === 'send_failed') prev.failedAt = r.at;
    byKey.set(key, prev);
  }
  return { byKey, outcomes };
}

/* ------------------------------------------------------------------ */
/* Dependencies (injectable, fail-soft defaults — client-signal shape) */
/* ------------------------------------------------------------------ */

function defaultDeps() {
  const d = {};
  try {
    const mem = require('./companion-memory');
    d.getLatestAudit = (domain) => {
      const rows = mem.readAuditHistory(domain);
      if (!rows.length) return null;
      return rows.slice().sort((a, b) => String(a.scannedAt || '').localeCompare(String(b.scannedAt || ''))).pop() || null;
    };
  } catch (_) { d.getLatestAudit = () => null; }
  try {
    const companion = require('./client-companion');
    d.findingsFromAudit = (audit) => companion.findingsFromAudit(audit);
  } catch (_) { d.findingsFromAudit = () => []; }
  try {
    const catalog = require('./evidence-catalog');
    d.selectOffers = (input) => catalog.selectOffers(input);
  } catch (_) { d.selectOffers = () => []; }
  try {
    const vc = require('./value-compare');
    d.buildComparison = (input) => vc.buildValueComparison(input);
  } catch (_) { d.buildComparison = () => null; }
  try {
    const subfit = require('./subscription-fit');
    d.assessSubscriptionFit = (input) => subfit.assessSubscriptionFit(input);
  } catch (_) { d.assessSubscriptionFit = () => null; }
  try {
    const catalog = require('./unified-catalog');
    d.catalogById = (id) => catalog.byId(id);
  } catch (_) { d.catalogById = () => null; }
  try {
    const hunter = require('./upwork-hunter');
    d.getUpworkActiveDomains = () => hunter.listDecisions({ state: 'submitted' })
      .map((r) => normalizeDomain(r && r.domain))
      .filter(Boolean);
  } catch (_) { d.getUpworkActiveDomains = () => []; }
  try {
    const aow = require('../../backend/lib/adaptive-outreach-weights');
    d.isPermanentlyExcluded = (input) => aow.isPermanentlyExcluded(input, {
      emails: DIRECT_EXCLUDED_EMAILS,
      domains: DIRECT_EXCLUDED_DOMAINS,
    });
    d.checkDispatchWindow = (input) => aow.checkDispatchWindow(input);
  } catch (_) {
    d.isPermanentlyExcluded = () => ({ excluded: false, reason: null });
    d.checkDispatchWindow = () => ({ open: true, reason: 'business_hours_open' });
  }
  try {
    const atlas = require('./service-client-atlas');
    d.noColdOutreachCountries = () => atlas.NO_COLD_OUTREACH_COUNTRIES || ['CN'];
    d.getServiceWorkQueue = () => {
      const da = require('../../backend/lib/distribution-autopilot');
      const plan = da.buildDistributionPlan({});
      return (plan.serviceWorkQueue || []).filter((e) => e && e.channel === CHANNEL);
    };
  } catch (_) {
    d.noColdOutreachCountries = () => ['CN'];
    d.getServiceWorkQueue = () => [];
  }
  try {
    const ks = require('../../backend/modules/autonomy-kill-switch');
    d.killSwitchActive = (env) => ks.autonomyKillSwitch(env || process.env);
  } catch (_) { d.killSwitchActive = () => false; }
  // The audit watchlist (audit-email-delivery) is the existing
  // opt-out system of record for ZeusAI mail — the same state file
  // CLIENT-SIGNAL reads. Any doubt -> false (the lane ledger's own
  // opt_out outcome records are the second lock).
  d.isWatchlistOptedOut = (email) => {
    try {
      const dir = process.env.ZEUS_STATE_DIR
        || (fs.existsSync('/opt/zeusai/state') ? '/opt/zeusai/state' : path.join(__dirname, '..', '..', 'data', 'growth'));
      const file = path.join(dir, 'audit-watchlist.json');
      if (!fs.existsSync(file)) return false;
      const parsed = JSON.parse(fs.readFileSync(file, 'utf8'));
      const subs = parsed && Array.isArray(parsed.subscribers) ? parsed.subscribers : [];
      const e = String(email || '').toLowerCase();
      return subs.some((s) => s && s.unsubscribed === true && String(s.email || '').toLowerCase() === e);
    } catch (_) { return false; }
  };
  try {
    const aed = require('../site/audit-email-delivery');
    d.buildUnsubscribeUrl = (id, email) => aed.buildUnsubscribeUrl(id, email);
  } catch (_) { d.buildUnsubscribeUrl = () => ''; }
  d.sendMail = async ({ to, subject, text }) => {
    try {
      const tx = require('./transactional-email');
      if (tx && typeof tx.sendRaw === 'function') {
        return tx.sendRaw({ to, subject, text, type: 'direct_outreach', userId: String(to), orderId: 'direct-outreach' });
      }
    } catch (_) { /* fall through to backend mailer */ }
    const mailer = require('../../backend/email');
    return mailer.sendMail({ to, subject, text, type: 'direct_outreach', userId: String(to), orderId: 'direct-outreach' });
  };
  d.recordMllEvent = (event) => {
    try {
      const mll = require('../../backend/lib/marketing-learning-ledger');
      return mll.recordEvent(event, { deduplicate: true });
    } catch (_) { return { recorded: false }; }
  };
  d.readLedger = () => defaultReadLedger();
  d.appendLedger = (record) => defaultAppendLedger(record);
  d.readSeeds = () => defaultReadSeeds();
  d.now = () => new Date().toISOString();
  d.sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  return d;
}

const DEP_KEYS = [
  'getLatestAudit', 'findingsFromAudit', 'selectOffers', 'buildComparison',
  'assessSubscriptionFit', 'catalogById', 'getUpworkActiveDomains',
  'isPermanentlyExcluded', 'checkDispatchWindow', 'noColdOutreachCountries',
  'getServiceWorkQueue', 'killSwitchActive', 'isWatchlistOptedOut',
  'buildUnsubscribeUrl', 'sendMail', 'recordMllEvent',
  'readLedger', 'appendLedger', 'readSeeds', 'now', 'sleep',
];

function resolveDeps(injected) {
  const d = Object.assign({}, injected || {});
  const need = DEP_KEYS.filter((k) => typeof d[k] !== 'function');
  if (need.length) {
    const def = defaultDeps();
    for (const k of need) d[k] = def[k];
  }
  return d;
}

/* ------------------------------------------------------------------ */
/* Segment selection (DA-QUEUE work source, WP-163)                    */
/* ------------------------------------------------------------------ */

/**
 * The cycle's active segment: segmentSize services taken from the
 * DA-QUEUE outreach_email work queue, rotated deterministically by
 * cycle index so successive runs cover the whole queue instead of
 * re-hunting the same top services forever.
 */
function segmentForCycle(queue, opts) {
  const o = opts || {};
  const entries = (Array.isArray(queue) ? queue : []).filter((e) => e && e.serviceId);
  if (!entries.length) return { entries: [], serviceIds: [], cycleIndex: 0 };
  const size = Math.max(1, Math.floor(Number(o.segmentSize) || DEFAULT_SEGMENT_SIZE));
  const cycleIndex = Math.max(0, Math.floor(Number(o.cycleIndex) || 0));
  const start = cycleIndex % entries.length;
  const picked = [];
  for (let i = 0; i < Math.min(size, entries.length); i += 1) {
    picked.push(entries[(start + i) % entries.length]);
  }
  return { entries: picked, serviceIds: picked.map((e) => e.serviceId), cycleIndex };
}

function cycleIndexFor(iso) {
  const ms = Date.parse(iso || '');
  if (!Number.isFinite(ms)) return 0;
  return Math.floor(ms / (6 * 3600 * 1000)); // one cycle per 6h cadence slot
}

/* ------------------------------------------------------------------ */
/* Email composition (diagnosis only — remediation stays sealed)       */
/* ------------------------------------------------------------------ */

function composeDirectOfferEmail(input) {
  const o = input || {};
  const domain = String(o.domain || '');
  const audit = o.audit || {};
  const findings = Array.isArray(o.findings) ? o.findings : [];
  const offers = Array.isArray(o.offers) ? o.offers : [];
  const fit = o.subscriptionFit || null;
  const score = audit.score != null ? Number(audit.score) : null;
  const total = audit.checksTotal != null ? Number(audit.checksTotal) : null;
  const passed = audit.passedCount != null ? Number(audit.passedCount) : null;

  const lines = [];
  lines.push(SENDER_IDENTITY);
  lines.push('');
  lines.push(DIRECT_OUTREACH_FRAMING_LINE);
  lines.push('It found this email in the public contact details your business publishes'
    + ' — no purchased list, no scraping of private data. If the findings below are not'
    + ' useful, the opt-out at the end is permanent.');
  lines.push('');
  lines.push('WHAT WAS MEASURED ON ' + domain.toUpperCase());
  lines.push('Live scan on ' + dateLabel(audit.scannedAt)
    + (score != null ? `: score ${score}/100` : '')
    + (passed != null && total != null ? ` — ${passed} of ${total} checks passed.` : '.'));
  lines.push('The measured gaps (diagnosis only — the fixes themselves are delivered after purchase):');
  for (const f of findings) {
    // PAYDISC: issue = the measured diagnosis. f.remediation is the
    // sealed cure and is NEVER rendered here.
    lines.push('- ' + String(f.issue || f.gapId || f.id || ''));
  }
  lines.push('');
  lines.push('Full dated report: ' + String(o.reportUrl || reportUrlFor(domain)));

  if (offers.length) {
    lines.push('');
    lines.push('WHAT FIXES IT (matched to the measured gaps above, live prices)');
    for (const offer of offers) {
      const price = money(offer.priceUSD != null ? offer.priceUSD : offer.priceUsd);
      const covers = Array.isArray(offer.coversGapIds) && offer.coversGapIds.length
        ? ' — covers the measured gap(s): ' + offer.coversGapIds.join(', ') + '.' : '';
      lines.push('- ' + String(offer.title || offer.serviceId) + (price ? ' — ' + price : '')
        + covers + ' ' + String(offer.checkoutUrl || ''));
      if (offer.honestyNote) lines.push('  ' + String(offer.honestyNote));
    }
    const hasFixPack = offers.some((x) => x.serviceId === 'instant-ai-fix-pack');
    const auditOffer = offers.find((x) => x.serviceId === 'instant-website-audit');
    if (hasFixPack && auditOffer) {
      const fp = offers.find((x) => x.serviceId === 'instant-ai-fix-pack');
      lines.push('The Fix Pack (' + (money(fp.priceUSD) || 'see above') + ') is credited in full toward the audit ('
        + (money(auditOffer.priceUSD) || 'see above') + ') if you continue — you never pay for the same step twice.');
    }
  }

  if (fit) {
    lines.push('');
    lines.push('PREVENTION (so these problems do not come back)');
    lines.push('- ' + String(fit.title || fit.serviceId) + ' — ' + (money(fit.priceUSD) || '')
      + '/month on a prepaid 30-day term. ' + String(fit.reason || 'Measured fit on your own scan (SUBFIT/1.0).'));
  }

  const rows = o.comparison && Array.isArray(o.comparison.rows) ? o.comparison.rows : [];
  const fixRows = rows.filter((r) => r && r.kind === 'fix' && r.human && r.zeus);
  if (fixRows.length) {
    lines.push('');
    lines.push('FOR REFERENCE (human route vs ZeusAI, sources dated in your report)');
    const seen = new Set();
    for (const r of fixRows) {
      const key = String(r.fixClass || r.gapId || '');
      if (seen.has(key)) continue;
      seen.add(key);
      const low = money(r.human.priceLowUsd);
      const high = money(r.human.priceHighUsd);
      const zp = money(r.zeus.priceUsd);
      if (!low || !high || !zp) continue;
      lines.push('- ' + String(r.human.label || r.fixClass) + ': a human specialist typically charges '
        + low + '–' + high + ' (' + String(r.human.elapsedLabel || 'days to weeks') + '); the ZeusAI service above is ' + zp + '.');
    }
  }

  lines.push('');
  lines.push(OPT_OUT_LINE);
  if (o.unsubscribeUrl) lines.push('Unsubscribe directly: ' + String(o.unsubscribeUrl));
  lines.push('');
  lines.push('— ZeusAI · Measured findings only · No promised rankings');

  return {
    subject: 'Your site ' + domain + (score != null ? ' scored ' + score + '/100' : '')
      + ' — ' + findings.length + ' measured gap' + (findings.length === 1 ? '' : 's') + ' ZeusAI can close',
    text: lines.join('\n'),
  };
}

/* ------------------------------------------------------------------ */
/* Per-prospect gate + composition (no send)                           */
/* ------------------------------------------------------------------ */

/**
 * Evaluate one discovery candidate against every gate. Returns
 * { domain, email, eligible, reason, ... } — when eligible, also
 * { audit, findings, offers, subscriptionFit, mail: {subject,text},
 * primaryServiceId }. Pure read: writes nothing, sends nothing.
 */
function evaluateProspect(candidate, injectedDeps, ctx) {
  const deps = resolveDeps(injectedDeps);
  const c = candidate && typeof candidate === 'object' ? candidate : {};
  const domain = normalizeDomain(c.domain);
  const email = normalizeEmail(c.email);
  const base = { domain: domain || String(c.domain || ''), email: email || String(c.email || '') };
  const block = (reason, extra) => Object.assign({}, base, { eligible: false, reason }, extra || {});

  if (!domain || !email) return block('invalid_candidate');
  if (!EMAIL_SOURCES.includes(String(c.emailSource || '')) || !String(c.sourceUrl || '').trim()) {
    return block('email_not_publicly_sourced');
  }

  const country = String(c.country || '').trim().toUpperCase();
  const bannedCountries = safeList(() => deps.noColdOutreachCountries()).map((x) => String(x).toUpperCase());
  if ((country && bannedCountries.includes(country)) || domain.endsWith('.cn')) {
    return block('cn_pipl_no_cold_outreach');
  }

  const excl = deps.isPermanentlyExcluded({ email, domain, name: c.businessName || c.name || null });
  if (excl && excl.excluded) return block(excl.reason || 'permanent_exclusion');
  if (deps.isWatchlistOptedOut(email, domain)) return block('watchlist_opt_out');

  const context = ctx || {};
  const ledgerState = context.ledgerState || foldLedger(safeList(() => deps.readLedger()));
  const key = `${domain}:${email}`;
  const prior = ledgerState.byKey.get(key);
  const nowMs = Date.parse(context.now || deps.now());
  if (prior && prior.sentAt) return block('already_sent');
  if (prior && prior.failedAt && (!prior.reservedAt || String(prior.failedAt) >= String(prior.reservedAt))) {
    // A failed send may or may not have reached the provider — the
    // prospect is surfaced for review, never auto-resent.
    return block('send_failed_review');
  }
  if (prior && prior.reservedAt && !prior.sentAt) {
    const age = nowMs - Date.parse(prior.reservedAt);
    if (Number.isFinite(age) && age < STALE_RESERVATION_MS) return block('reservation_active');
    return block('reservation_stale_review', { staleReservation: true });
  }
  const outcomeBlock = (ledgerState.outcomes || []).find((r) => r
    && (r.domain === domain || r.email === email)
    && (r.outcome === 'opt_out' || r.outcome === 'bounced'));
  if (outcomeBlock) return block('lane_outcome_excluded:' + outcomeBlock.outcome);

  const upworkDomains = context.upworkDomains || new Set(safeList(() => deps.getUpworkActiveDomains()));
  if (upworkDomains.has(domain)) return block('upwork_active_relationship');

  const audit = deps.getLatestAudit(domain);
  if (!audit) return block('no_scan');
  const findings = safeList(() => deps.findingsFromAudit(audit));
  if (!findings.length) return block('no_measured_gap');

  const offers = safeList(() => deps.selectOffers({ audit, domain, findings }));
  if (!offers.length) return block('no_catalog_match');

  let fit = null;
  try {
    const assessment = deps.assessSubscriptionFit({
      domain, audit, findings, memory: null, purchases: [], catalogById: deps.catalogById,
    });
    const offerable = ((assessment && assessment.fits) || []).find((f) => f && f.status === 'offerable');
    if (offerable && !offers.some((x) => x.serviceId === offerable.serviceId)) {
      fit = {
        serviceId: offerable.serviceId,
        title: offerable.title,
        priceUSD: offerable.priceUSD,
        reason: Array.isArray(offerable.reasons) && offerable.reasons.length ? offerable.reasons[0] : undefined,
      };
    }
  } catch (_) { fit = null; }

  let comparison = null;
  try { comparison = deps.buildComparison({ domain, findings, offers, catalogById: deps.catalogById }); } catch (_) { comparison = null; }

  const prospectId = prospectIdFor(domain, email);
  const mail = composeDirectOfferEmail({
    domain,
    audit,
    findings,
    offers,
    subscriptionFit: fit,
    comparison,
    reportUrl: reportUrlFor(domain),
    unsubscribeUrl: safeList(() => [deps.buildUnsubscribeUrl(prospectId, email)])[0] || '',
  });

  return Object.assign({}, base, {
    eligible: true,
    reason: null,
    prospectId,
    audit,
    findings,
    offers,
    subscriptionFit: fit,
    primaryServiceId: offers[0].serviceId || null,
    mail,
  });
}

/* ------------------------------------------------------------------ */
/* Reserve -> send -> mark primitives (crash-safe ordering)            */
/* ------------------------------------------------------------------ */

function reserveProspect(evaluated, injectedDeps) {
  const deps = resolveDeps(injectedDeps);
  if (!evaluated || !evaluated.eligible) return { reserved: false, reason: 'not_eligible' };
  const record = {
    protocol: PROTOCOL,
    kind: 'send',
    state: 'reserved',
    at: deps.now(),
    prospectId: evaluated.prospectId,
    domain: evaluated.domain,
    email: evaluated.email,
    primaryServiceId: evaluated.primaryServiceId || null,
    gapIds: (evaluated.findings || []).map((f) => String(f.gapId || f.id || '')).filter(Boolean),
    offerServiceIds: (evaluated.offers || []).map((x) => x.serviceId).filter(Boolean),
  };
  deps.appendLedger(record);
  return { reserved: true, record };
}

function markSent(evaluated, injectedDeps, extra) {
  const deps = resolveDeps(injectedDeps);
  const record = {
    protocol: PROTOCOL,
    kind: 'send',
    state: 'sent',
    at: deps.now(),
    prospectId: evaluated.prospectId,
    domain: evaluated.domain,
    email: evaluated.email,
    primaryServiceId: evaluated.primaryServiceId || null,
    transport: (extra && extra.transport) || 'injected_sender',
  };
  deps.appendLedger(record);
  if (evaluated.primaryServiceId) {
    deps.recordMllEvent({
      at: record.at,
      channel: CHANNEL,
      type: 'outreach_send',
      campaignId: MLL_CAMPAIGN_ID,
      serviceId: evaluated.primaryServiceId,
      sourceRef: `wp174:${evaluated.prospectId}`,
      dedupKey: `wp174:${evaluated.prospectId}`,
      basis: 'observed_event',
    });
  }
  return record;
}

function markSendFailed(evaluated, injectedDeps, error) {
  const deps = resolveDeps(injectedDeps);
  const record = {
    protocol: PROTOCOL,
    kind: 'send',
    state: 'send_failed',
    at: deps.now(),
    prospectId: evaluated.prospectId,
    domain: evaluated.domain,
    email: evaluated.email,
    primaryServiceId: evaluated.primaryServiceId || null,
    error: error ? String(error.message || error).slice(0, 200) : 'send_failed',
  };
  deps.appendLedger(record);
  return record;
}

/* ------------------------------------------------------------------ */
/* Outcome fold (WP-161 path: replies / bounces / opt-outs)            */
/* ------------------------------------------------------------------ */

const OUTCOME_MLL_TYPES = Object.freeze({
  replied: 'outreach_reply',
  bounced: 'outreach_bounce',
  opt_out: 'outreach_optout',
  converted: 'outreach_converted',
});

function recordOutcome(input, injectedDeps) {
  const deps = resolveDeps(injectedDeps);
  const o = input || {};
  const outcome = String(o.outcome || '');
  if (!OUTCOMES.includes(outcome)) return { recorded: false, reason: 'unknown_outcome' };
  const domain = normalizeDomain(o.domain);
  const email = normalizeEmail(o.email);
  if (!domain && !email) return { recorded: false, reason: 'missing_identity' };

  const state = foldLedger(safeList(() => deps.readLedger()));
  let sentRow = null;
  for (const row of state.byKey.values()) {
    if ((domain && row.domain === domain) || (email && row.email === email)) { sentRow = row; break; }
  }
  const already = state.outcomes.some((r) => r.outcome === outcome
    && ((domain && r.domain === domain) || (email && r.email === email)));
  if (already) return { recorded: false, reason: 'duplicate_outcome' };

  const record = {
    protocol: PROTOCOL,
    kind: 'outcome',
    outcome,
    at: deps.now(),
    domain: domain || (sentRow && sentRow.domain) || null,
    email: email || (sentRow && sentRow.email) || null,
    primaryServiceId: (sentRow && sentRow.primaryServiceId) || null,
    note: o.note ? String(o.note).slice(0, 200) : null,
  };
  deps.appendLedger(record);
  if (record.primaryServiceId) {
    deps.recordMllEvent({
      at: record.at,
      channel: CHANNEL,
      type: OUTCOME_MLL_TYPES[outcome],
      campaignId: MLL_CAMPAIGN_ID,
      serviceId: record.primaryServiceId,
      sourceRef: `wp174:outcome:${record.domain || record.email}:${outcome}`,
      dedupKey: `wp174:outcome:${record.domain || record.email}:${outcome}`,
      basis: 'observed_event',
    });
  }
  return { recorded: true, record };
}

/* ------------------------------------------------------------------ */
/* The cycle                                                           */
/* ------------------------------------------------------------------ */

/**
 * Run one lane cycle over discovery candidates (opts.candidates, or
 * the seeds file by default). Dry-run by default in spirit: with
 * opts.dryRun the cycle composes and reports but writes NOTHING and
 * sends NOTHING. Live runs reserve -> send -> mark per prospect,
 * capped and spaced, and never send outside the AOW dispatch window
 * for the prospect's country (default RO when unknown).
 */
async function runDirectOutreachCycle(opts, injectedDeps) {
  const o = opts || {};
  const deps = resolveDeps(injectedDeps || o.deps);
  const nowIso = deps.now();
  const summary = {
    protocol: PROTOCOL,
    workPlanItem: WORK_PLAN_ITEM,
    at: nowIso,
    dryRun: Boolean(o.dryRun),
    skipped: false,
    reason: null,
    segment: null,
    considered: 0,
    composed: [],
    sent: [],
    blocked: [],
    deferred: [],
    staleReservations: [],
  };

  if (deps.killSwitchActive(o.env)) {
    summary.skipped = true;
    summary.reason = 'autonomy_kill_switch';
    return summary;
  }

  const maxSends = Math.max(0, Math.floor(Number(
    o.maxSends != null ? o.maxSends
      : (process.env.DIRECT_OUTREACH_MAX_SENDS != null ? process.env.DIRECT_OUTREACH_MAX_SENDS : DEFAULT_MAX_SENDS_PER_RUN)
  )));
  const spacingMs = Math.max(0, Math.floor(Number(o.sendSpacingMs != null ? o.sendSpacingMs : DEFAULT_SEND_SPACING_MS)));

  const queue = safeList(() => deps.getServiceWorkQueue());
  const segment = segmentForCycle(queue, {
    segmentSize: o.segmentSize,
    cycleIndex: o.cycleIndex != null ? o.cycleIndex : cycleIndexFor(nowIso),
  });
  summary.segment = {
    atlasChannelCode: ATLAS_CHANNEL_CODE,
    channel: CHANNEL,
    serviceIds: segment.serviceIds,
    atlasPlanVersions: segment.entries.map((e) => e.atlasPlanVersion || null),
    cycleIndex: segment.cycleIndex,
    queueSize: queue.length,
  };

  const candidates = Array.isArray(o.candidates) ? o.candidates : safeList(() => deps.readSeeds());
  const ctx = {
    now: nowIso,
    ledgerState: foldLedger(safeList(() => deps.readLedger())),
    upworkDomains: new Set(safeList(() => deps.getUpworkActiveDomains())),
  };

  let sends = 0;
  for (const candidate of candidates) {
    summary.considered += 1;
    const ev = evaluateProspect(candidate, deps, ctx);
    if (!ev.eligible) {
      const row = { domain: ev.domain, email: ev.email, reason: ev.reason };
      if (ev.staleReservation) summary.staleReservations.push(row);
      summary.blocked.push(row);
      continue;
    }
    const segmentService = (candidate && candidate.segmentServiceId) || ev.primaryServiceId;
    if (segment.serviceIds.length && !segment.serviceIds.includes(segmentService)) {
      summary.deferred.push({ domain: ev.domain, email: ev.email, reason: 'outside_active_segment', serviceId: segmentService });
      continue;
    }
    if (!o.dryRun) {
      const win = deps.checkDispatchWindow({ now: nowIso, country: (candidate && candidate.country) || 'RO' });
      if (!win.open) {
        summary.deferred.push({ domain: ev.domain, email: ev.email, reason: win.reason });
        continue;
      }
      if (sends >= maxSends) {
        summary.deferred.push({ domain: ev.domain, email: ev.email, reason: 'run_cap_reached' });
        continue;
      }
      const res = reserveProspect(ev, deps);
      if (!res.reserved) {
        summary.blocked.push({ domain: ev.domain, email: ev.email, reason: res.reason });
        continue;
      }
      // Refresh the folded state so a duplicate candidate later in
      // the same run sees the reservation and cannot double-send.
      ctx.ledgerState = foldLedger(safeList(() => deps.readLedger()));
      try {
        if (sends > 0 && spacingMs > 0) await deps.sleep(spacingMs);
        await deps.sendMail({ to: ev.email, subject: ev.mail.subject, text: ev.mail.text });
        markSent(ev, deps, { transport: o.transport || 'injected_sender' });
        sends += 1;
        summary.sent.push({ domain: ev.domain, email: ev.email, prospectId: ev.prospectId, primaryServiceId: ev.primaryServiceId });
      } catch (err) {
        markSendFailed(ev, deps, err);
        summary.blocked.push({ domain: ev.domain, email: ev.email, reason: 'send_failed' });
      }
      continue;
    }
    if (summary.composed.length >= maxSends) {
      summary.deferred.push({ domain: ev.domain, email: ev.email, reason: 'run_cap_reached' });
      continue;
    }
    summary.composed.push({
      domain: ev.domain,
      email: ev.email,
      prospectId: ev.prospectId,
      primaryServiceId: ev.primaryServiceId,
      score: ev.audit && ev.audit.score != null ? ev.audit.score : null,
      gapIds: (ev.findings || []).map((f) => String(f.gapId || f.id || '')).filter(Boolean),
      offerServiceIds: (ev.offers || []).map((x) => x.serviceId).filter(Boolean),
      subscriptionServiceId: ev.subscriptionFit ? ev.subscriptionFit.serviceId : null,
      subject: ev.mail.subject,
      text: ev.mail.text,
    });
  }

  summary.sendsThisRun = sends;
  summary.maxSendsPerRun = maxSends;
  return summary;
}

module.exports = {
  PROTOCOL,
  WORK_PLAN_ITEM,
  PUBLIC_ORIGIN,
  SENDER_IDENTITY,
  DIRECT_OUTREACH_FRAMING_LINE,
  OPT_OUT_LINE,
  CHANNEL,
  ATLAS_CHANNEL_CODE,
  MLL_CAMPAIGN_ID,
  DEFAULT_MAX_SENDS_PER_RUN,
  DEFAULT_SEGMENT_SIZE,
  DEFAULT_SEND_SPACING_MS,
  STALE_RESERVATION_MS,
  EMAIL_SOURCES,
  DIRECT_EXCLUDED_DOMAINS,
  DIRECT_EXCLUDED_EMAILS,
  LEDGER_FILE,
  SEEDS_FILE,
  OUTCOMES,
  normalizeDomain,
  normalizeEmail,
  prospectIdFor,
  reportUrlFor,
  defaultReadLedger,
  defaultAppendLedger,
  defaultReadSeeds,
  foldLedger,
  segmentForCycle,
  cycleIndexFor,
  composeDirectOfferEmail,
  evaluateProspect,
  reserveProspect,
  markSent,
  markSendFailed,
  recordOutcome,
  runDirectOutreachCycle,
};
