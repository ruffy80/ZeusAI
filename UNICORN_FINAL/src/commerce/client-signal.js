'use strict';

/**
 * CLIENT-SIGNAL/1.0 (WP-157) — the system's own post-delivery
 * discovery-notification loop.
 *
 * Owner directive 2027-01-01: when new problems are discovered for
 * a client, the client is notified with the matched services and
 * prices — and this behaviour lives IN Unicorn itself, not only in
 * Finch sessions. This module is that loop. The companion
 * (COMPANION/1.0) answers when a client asks; CLIENT-SIGNAL speaks
 * first when the system itself measures something new.
 *
 * WHAT IT CONSUMES — nothing new is scanned here. The re-scan
 * outcomes already exist: DFYWATCH/1.0 re-scans Fix Pack / DFY
 * domains inside the 45-day window, MONSCHED/1.0 re-audits monitor
 * enrollments weekly (including the audit-included 30-day window),
 * BRANDRUN/1.0 and CITRUN/1.0 run their enrolled cadences. Every
 * one of those scans lands in the ACME audit log, and
 * COMPANION-MEMORY/1.0 (WP-139) derives the per-domain history from
 * it. This module reads that memory as the source of truth: a gap
 * class that is present in the latest scan and was absent in the
 * previous one is NEW; one that was measured closed in between and
 * is open again has REAPPEARED. Either state is a signal. Anything
 * else (still open, just resolved, first scan ever) is not.
 *
 * WHAT IT SENDS — at most ONE email per client per scan cycle,
 * composed by composeSignalEmail and sent through the
 * transactional-email module (the MONSCHED / DFYWATCH sendMail
 * pattern): the finding stated as measured evidence (what changed,
 * the two scan dates), the matched service(s) from
 * EVIDENCE-CATALOG/1.0 at LIVE catalog prices (selectOffers — the
 * same evidence-only offer engine the companion uses, with its
 * margin floors and cost-cap gate), the VALUE-COMPARE/1.0 line for
 * the fix class when one is registered, and the public report
 * link. No finding -> no email. No matched service is ever priced
 * from this file.
 *
 * WHO IT EMAILS — real clients only. The contact is resolved from
 * the order/enrollment records that already exist (DFY, monitor,
 * brand and citation enrollments all carry the buyer email from
 * their receipt). A domain with scans but NO client record is
 * never emailed: the signal goes to the team queue (a ledger
 * record with state 'team_queue'), never to an invented address.
 * A client record without an email on file queues the same way.
 *
 * ANTI-SPAM LAW (hard, suite-pinned):
 *   - dedupe per (client, gap class): a class that has been
 *     signalled and has not since been measured resolved is never
 *     re-emailed; it becomes signallable again only after a scan
 *     measures it resolved and a later scan sees it reappear;
 *   - at most one signal email per client per scan cycle —
 *     re-evaluating the same latest scan is idempotent;
 *   - every email carries the existing HMAC unsubscribe URL
 *     (audit-email-delivery buildUnsubscribeUrl, the
 *     /tools/email-report/unsubscribe route); an opt-out recorded
 *     through recordOptOut, or an unsubscribe already on the audit
 *     watchlist for that client, suppresses all future signals;
 *   - clients with no active relationship are never emailed.
 *
 * LEDGER — every signal and its outcome is appended to
 * client-signal.jsonl (same commerce data-dir convention as
 * fulfil-orders / upwork-hunter): domain, gap classes with their
 * states, the two scan dates, the services offered with their
 * price at signal time, and the outcome state
 * (sent / send_failed / team_queue / suppressed_opt_out /
 * suppressed_watchlist). The team audits what the system told
 * clients from this file.
 *
 * INTEGRATION — the runner ticks (or a work session) call
 * evaluateClientSignal(domain) after a re-scan lands, or
 * runSignalTick() to sweep every enrolled client domain. The
 * module itself starts no timers and sends nothing on load.
 *
 * Fail-soft by contract, like the rest of the companion family:
 * public functions never throw; a missing store degrades to no
 * signal, never to an invented one. Deps are injectable for tests.
 */

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const PROTOCOL = 'CLIENT-SIGNAL/1.0';
const APP_ROOT = path.resolve(__dirname, '..', '..');
const PUBLIC_ORIGIN = (process.env.PUBLIC_APP_URL || 'https://zeusai.pro').replace(/\/+$/, '');

const DATA_DIR = process.env.UNICORN_COMMERCE_DIR
  || process.env.COMMERCE_DATA_DIR
  || path.join(APP_ROOT, 'data', 'commerce');
const LEDGER_FILE = path.join(DATA_DIR, 'client-signal.jsonl');

/* ------------------------------------------------------------------ */
/* Small helpers (house pattern)                                       */
/* ------------------------------------------------------------------ */

function safeCall(fn) { try { return fn(); } catch (_) { return null; } }
function safeList(fn) { const v = safeCall(fn); return Array.isArray(v) ? v : []; }
function ts(v) { const s = v ? String(v) : ''; return s || null; }
function dateLabel(v) { const s = ts(v); return s ? s.slice(0, 10) : 'unknown date'; }
function sameHost(a, b) { return String(a || '').trim().toLowerCase() === String(b || '').trim().toLowerCase(); }

function normalizeDomain(raw) {
  const s = String(raw || '').trim().toLowerCase()
    .replace(/^https?:\/\//, '').split('/')[0].split('?')[0].split('#')[0];
  return /^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$/.test(s) ? s : '';
}

function reportUrlFor(domain) { return PUBLIC_ORIGIN + '/audit/' + domain; }

/** Stable per-client id carried by the unsubscribe URL (prefix cs_). */
function signalIdFor(domain, email) {
  const h = crypto.createHash('sha256')
    .update(String(domain || '').toLowerCase() + '|' + String(email || '').toLowerCase())
    .digest('hex').slice(0, 16);
  return 'cs_' + h;
}

/* ------------------------------------------------------------------ */
/* Ledger (append-only JSONL, DA-QUEUE pattern)                        */
/* ------------------------------------------------------------------ */

function defaultAppendLedger(record) {
  try { fs.mkdirSync(DATA_DIR, { recursive: true }); } catch (_) { /* surfaced on write */ }
  fs.appendFileSync(LEDGER_FILE, JSON.stringify(record) + '\n', 'utf8');
  return record;
}

function defaultReadLedger() {
  try {
    if (!fs.existsSync(LEDGER_FILE)) return [];
    const out = [];
    for (const line of fs.readFileSync(LEDGER_FILE, 'utf8').split('\n')) {
      const t = line.trim(); if (!t) continue;
      try { const r = JSON.parse(t); if (r && typeof r === 'object') out.push(r); } catch (_) { /* skip corrupt line */ }
    }
    return out;
  } catch (_) { return []; }
}

/* ------------------------------------------------------------------ */
/* Dependencies (injectable, fail-soft defaults)                       */
/* ------------------------------------------------------------------ */

function defaultDeps() {
  const d = {};
  try {
    const mem = require('./companion-memory');
    d.getAuditHistory = (domain) => mem.readAuditHistory(domain);
    d.buildMemory = (domain, stores) => mem.buildMemory(domain, stores);
  } catch (_) {
    d.getAuditHistory = () => [];
    d.buildMemory = () => null;
  }
  try { const dfy = require('./dfy-automation'); d.listDfyEnrollments = () => dfy.listEnrollments(); }
  catch (_) { d.listDfyEnrollments = () => []; }
  try { const mon = require('./monitor-scheduler'); d.listMonitorEnrollments = () => mon.listEnrollments(); }
  catch (_) { d.listMonitorEnrollments = () => []; }
  try { const brand = require('./brand-runner'); d.listBrandEnrollments = () => brand.listEnrollments(); }
  catch (_) { d.listBrandEnrollments = () => []; }
  try { const cit = require('./citation-runner'); d.listCitationEnrollments = () => cit.listEnrollments(); }
  catch (_) { d.listCitationEnrollments = () => []; }
  try { const fulfil = require('./fulfil-acceptance'); d.listAcceptance = () => fulfil.listAcceptance(); }
  catch (_) { d.listAcceptance = () => []; }
  try {
    const catalog = require('./evidence-catalog');
    d.selectOffers = (input) => catalog.selectOffers(input);
  } catch (_) { d.selectOffers = () => []; }
  try {
    const vc = require('./value-compare');
    d.buildComparison = (input) => vc.buildValueComparison(input);
  } catch (_) { d.buildComparison = () => null; }
  try {
    const companion = require('./client-companion');
    d.findingsFromAudit = (audit) => companion.findingsFromAudit(audit);
  } catch (_) { d.findingsFromAudit = () => []; }
  try {
    const catalog = require('./unified-catalog');
    d.catalogById = (id) => catalog.byId(id);
  } catch (_) { d.catalogById = () => null; }
  d.sendMail = async ({ to, subject, text }) => {
    try {
      const tx = require('./transactional-email');
      if (tx && typeof tx.sendRaw === 'function') {
        return tx.sendRaw({ to, subject, text, type: 'client_signal', userId: String(to), orderId: 'client-signal' });
      }
    } catch (_) { /* fall through to backend mailer */ }
    const mailer = require('../../backend/email');
    return mailer.sendMail({ to, subject, text, type: 'client_signal', userId: String(to), orderId: 'client-signal' });
  };
  try {
    const aed = require('../site/audit-email-delivery');
    d.buildUnsubscribeUrl = (id, email) => aed.buildUnsubscribeUrl(id, email);
    d.verifyUnsubscribeToken = (id, email, token) => aed.verifyUnsubscribeToken(id, email, token);
  } catch (_) {
    d.buildUnsubscribeUrl = () => '';
    d.verifyUnsubscribeToken = () => false;
  }
  d.isWatchlistOptedOut = (email, domain) => defaultWatchlistOptedOut(email, domain);
  d.appendLedger = defaultAppendLedger;
  d.readLedger = defaultReadLedger;
  d.now = () => new Date().toISOString();
  return d;
}

/**
 * The audit watchlist (audit-email-delivery) is the existing
 * opt-out system of record for ZeusAI mail: a client who
 * unsubscribed there is never signal-emailed either. Reads the
 * same state file that module writes; any doubt -> false (the
 * signal ledger's own opt_out events are the second lock).
 */
function defaultWatchlistOptedOut(email, domain) {
  try {
    const dir = process.env.ZEUS_STATE_DIR
      || (fs.existsSync('/opt/zeusai/state') ? '/opt/zeusai/state' : path.join(APP_ROOT, 'data', 'growth'));
    const file = path.join(dir, 'audit-watchlist.json');
    if (!fs.existsSync(file)) return false;
    const parsed = JSON.parse(fs.readFileSync(file, 'utf8'));
    const subs = parsed && Array.isArray(parsed.subscribers) ? parsed.subscribers : [];
    const e = String(email || '').toLowerCase();
    return subs.some((s) => s && s.unsubscribed === true
      && String(s.email || '').toLowerCase() === e
      && sameHost(s.host, domain));
  } catch (_) { return false; }
}

const DEP_KEYS = [
  'getAuditHistory', 'buildMemory', 'listDfyEnrollments', 'listMonitorEnrollments',
  'listBrandEnrollments', 'listCitationEnrollments', 'listAcceptance',
  'selectOffers', 'buildComparison', 'findingsFromAudit', 'catalogById',
  'sendMail', 'buildUnsubscribeUrl', 'verifyUnsubscribeToken', 'isWatchlistOptedOut',
  'appendLedger', 'readLedger', 'now',
];

function resolveDeps(injected) {
  const d = Object.assign({}, injected || {});
  if (DEP_KEYS.some((k) => typeof d[k] !== 'function')) {
    const def = defaultDeps();
    for (const k of DEP_KEYS) if (typeof d[k] !== 'function') d[k] = def[k];
  }
  return d;
}

/* ------------------------------------------------------------------ */
/* Client resolution — relationship + contact from existing records    */
/* ------------------------------------------------------------------ */

/**
 * Every enrollment record that ties a domain to a buyer, across the
 * four enrollment stores. DFY records key on .domain; the runner
 * families key on .domains[]. Returns [{kind, serviceId, orderId,
 * status, email}] — email may be null per record.
 */
function enrollmentRecordsFor(domain, deps) {
  const out = [];
  for (const rec of safeList(() => deps.listDfyEnrollments())) {
    if (!rec || !sameHost(rec.domain, domain)) continue;
    out.push({ kind: 'fix', serviceId: rec.serviceId || null, orderId: rec.orderId || null, status: rec.status || null, email: rec.email ? String(rec.email) : null });
  }
  const families = [
    ['monitor', deps.listMonitorEnrollments],
    ['brand', deps.listBrandEnrollments],
    ['citation', deps.listCitationEnrollments],
  ];
  for (const [kind, listFn] of families) {
    for (const rec of safeList(() => listFn())) {
      if (!rec || !Array.isArray(rec.domains) || !rec.domains.some((x) => sameHost(x, domain))) continue;
      out.push({ kind, serviceId: rec.serviceId || null, orderId: rec.orderId || null, status: rec.status || null, email: rec.email ? String(rec.email) : null });
    }
  }
  return out;
}

/**
 * The client for a domain: a relationship exists iff at least one
 * enrollment record matches; the contact is the first buyer email
 * any of those records carries. No record -> no client (the caller
 * queues the signal for the team). No email anywhere -> a client
 * exists but cannot be contacted (also queued, different reason).
 */
function resolveClient(domain, deps) {
  const records = enrollmentRecordsFor(domain, deps);
  if (!records.length) return { client: false, contact: false, email: null, records: [] };
  const withEmail = records.find((r) => r.email && /.+@.+\..+/.test(r.email));
  if (!withEmail) return { client: true, contact: false, email: null, records };
  return { client: true, contact: true, email: withEmail.email, records };
}

/** selectOffers-shaped purchase view of the resolved relationship. */
function purchasesOf(records) {
  const out = [];
  for (const r of records || []) {
    if (r.kind === 'fix') out.push({ kind: 'fix', serviceId: r.serviceId, status: r.status });
    else out.push({ kind: 'monitor', serviceId: r.serviceId, status: r.status });
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* Signal detection — memory gap history is the source of truth        */
/* ------------------------------------------------------------------ */

/**
 * Candidate gap classes for the latest scan transition: NEW
 * (appeared) + REAPPEARED, straight from COMPANION-MEMORY's
 * gapChanges. Returns [{gapId, state}] — empty when there is no
 * previous scan to compare against.
 */
function pendingGapClasses(memory) {
  const gc = memory && memory.gapChanges;
  if (!gc) return [];
  const out = [];
  for (const g of gc.appeared || []) out.push({ gapId: String(g), state: 'new' });
  for (const g of gc.reappeared || []) out.push({ gapId: String(g), state: 'reappeared' });
  return out;
}

/**
 * Classes already signalled and not since measured resolved: a
 * 'sent' ledger record opens the class at its scan date; any later
 * scan in the series that does NOT list the class closes it. A
 * class still open is never re-emailed (the dedupe law).
 */
function openSignalledClasses(domain, ledgerEvents, scans) {
  const open = new Set();
  const series = Array.isArray(scans) ? scans : [];
  for (const ev of Array.isArray(ledgerEvents) ? ledgerEvents : []) {
    if (!ev || ev.kind !== 'signal' || ev.state !== 'sent' || !sameHost(ev.domain, domain)) continue;
    for (const gc of Array.isArray(ev.gapClasses) ? ev.gapClasses : []) {
      const gapId = String((gc && gc.gapId) || '');
      if (!gapId) continue;
      const resolvedSince = series.some((s) => String(s.scannedAt || '') > String(ev.latestScanAt || '')
        && !(Array.isArray(s.gapIds) && s.gapIds.includes(gapId)));
      if (!resolvedSince) open.add(gapId);
    }
  }
  return open;
}

function hasOptOut(domain, email, ledgerEvents) {
  return (Array.isArray(ledgerEvents) ? ledgerEvents : []).some((ev) => ev
    && ev.kind === 'opt_out' && sameHost(ev.domain, domain)
    && String(ev.email || '').toLowerCase() === String(email || '').toLowerCase());
}

function alreadyProcessedCycle(domain, latestScanAt, ledgerEvents) {
  return (Array.isArray(ledgerEvents) ? ledgerEvents : []).some((ev) => ev
    && ev.kind === 'signal' && sameHost(ev.domain, domain)
    && String(ev.latestScanAt || '') === String(latestScanAt || ''));
}

/* ------------------------------------------------------------------ */
/* Email composition (pure)                                            */
/* ------------------------------------------------------------------ */

function money(v) {
  const n = Number(v);
  return Number.isFinite(n) ? '$' + (Number.isInteger(n) ? String(n) : n.toFixed(2)) : null;
}

/**
 * Compose the ONE signal email for a (client, scan). Pure: every
 * price in the output comes from the offers it is handed (which
 * selectOffers resolved live from the catalog); the comparison
 * lines come from VALUE-COMPARE's registered benchmarks. The copy
 * claims are registered in PROMISE/1.0 against this module.
 *
 * input: { domain, prevScanAt, latestScanAt, findings:
 *   [{gapId, issue, state}], offers, comparison, reportUrl,
 *   unsubscribeUrl }
 */
function composeSignalEmail(input) {
  const o = input || {};
  const domain = String(o.domain || '');
  const prev = dateLabel(o.prevScanAt);
  const latest = dateLabel(o.latestScanAt);
  const findings = Array.isArray(o.findings) ? o.findings : [];
  const offers = Array.isArray(o.offers) ? o.offers : [];

  const lines = [];
  lines.push('ZeusAI — Autonomous AI Visibility Engine');
  lines.push('');
  lines.push('Your site ' + domain + ' was re-scanned on ' + latest
    + ' as part of your ZeusAI service. Compared with the previous scan on '
    + prev + ', the re-scan measured a change:');
  lines.push('');
  lines.push('WHAT CHANGED (measured, not estimated)');
  for (const f of findings) {
    const issue = String(f.issue || f.gapId || '');
    if (f.state === 'reappeared') {
      lines.push('- ' + issue + ' — this gap was measured closed on an earlier scan and has reappeared on ' + latest + '.');
    } else {
      lines.push('- ' + issue + ' — measured open on ' + latest + '; it was not present on the ' + prev + ' scan.');
    }
  }

  if (offers.length) {
    lines.push('');
    lines.push('WHAT FIXES IT (matched to the findings above, live prices)');
    for (const offer of offers) {
      const price = money(offer.priceUSD);
      const covers = Array.isArray(offer.coversGapIds) && offer.coversGapIds.length
        ? ' — covers the measured gap(s): ' + offer.coversGapIds.join(', ') + '.' : '';
      lines.push('- ' + String(offer.title || offer.serviceId) + (price ? ' — ' + price : '')
        + covers + ' ' + String(offer.checkoutUrl || offer.url || ''));
      if (offer.honestyNote) lines.push('  ' + String(offer.honestyNote));
    }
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
  lines.push('Full dated report: ' + String(o.reportUrl || reportUrlFor(domain)));
  lines.push('');
  lines.push('You are receiving this because you are a ZeusAI client for ' + domain
    + ' and your service includes scheduled re-scans. One email per re-scan, only when a measured change is found — never a generic offer.');
  if (o.unsubscribeUrl) {
    lines.push('Stop these notices: ' + String(o.unsubscribeUrl));
  }
  lines.push('');
  lines.push('— ZeusAI · Measured findings only · No promised rankings');

  return {
    subject: 'New measured finding on ' + domain + ' — ZeusAI re-scan ' + latest,
    text: lines.join('\n'),
  };
}

/* ------------------------------------------------------------------ */
/* Evaluation — the loop's entry point                                 */
/* ------------------------------------------------------------------ */

function ledgerSignalRecord(base, state, reason) {
  return Object.assign({}, base, { kind: 'signal', state, reason: reason || null });
}

/**
 * Evaluate one client domain after a re-scan: detect new /
 * reappeared gap classes in the memory, resolve the client,
 * enforce the anti-spam law, send at most one email, and record
 * the outcome in the ledger. Never throws.
 *
 * Returns a summary: { domain, signalled, state, reason,
 * gapClasses, offers, email } — state mirrors the ledger state
 * when a record was written.
 */
async function evaluateClientSignal(domainRaw, injectedDeps) {
  const deps = resolveDeps(injectedDeps);
  const domain = normalizeDomain(domainRaw);
  if (!domain) return { domain: String(domainRaw || ''), signalled: false, state: 'invalid_domain', reason: 'domain did not normalize' };
  try {
    const audits = safeList(() => deps.getAuditHistory(domain));
    const memory = safeCall(() => deps.buildMemory(domain, {
      getAuditHistory: deps.getAuditHistory,
      listDfyEnrollments: deps.listDfyEnrollments,
      listMonitorEnrollments: deps.listMonitorEnrollments,
      listAcceptance: deps.listAcceptance,
    })) || safeCall(() => deps.buildMemory(domain));
    if (!memory || !Array.isArray(memory.scans) || memory.scans.length < 2 || !memory.gapChanges) {
      return { domain, signalled: false, state: 'insufficient_history', reason: 'fewer than two dated scans on record' };
    }
    const latestScan = memory.scans[memory.scans.length - 1];
    const prevScan = memory.scans[memory.scans.length - 2];
    const candidates = pendingGapClasses(memory);
    if (!candidates.length) {
      return { domain, signalled: false, state: 'no_new_findings', reason: 'latest transition has no new or reappeared gap class' };
    }

    const ledger = safeList(() => deps.readLedger());
    if (alreadyProcessedCycle(domain, latestScan.scannedAt, ledger)) {
      return { domain, signalled: false, state: 'already_signalled_this_cycle', reason: 'this scan cycle already produced its one signal outcome' };
    }

    const resolved = resolveClient(domain, deps);
    const base = {
      protocol: PROTOCOL,
      domain,
      email: resolved.email || null,
      signalId: resolved.email ? signalIdFor(domain, resolved.email) : null,
      prevScanAt: prevScan.scannedAt || null,
      latestScanAt: latestScan.scannedAt || null,
      gapClasses: candidates.map((c) => ({ gapId: c.gapId, state: c.state })),
      offers: [],
      at: ts(deps.now()) || new Date().toISOString(),
    };

    if (!resolved.client) {
      safeCall(() => deps.appendLedger(ledgerSignalRecord(base, 'team_queue', 'no_client_record')));
      return { domain, signalled: false, state: 'team_queue', reason: 'no_client_record', gapClasses: base.gapClasses };
    }
    if (!resolved.contact) {
      safeCall(() => deps.appendLedger(ledgerSignalRecord(base, 'team_queue', 'no_contact_on_record')));
      return { domain, signalled: false, state: 'team_queue', reason: 'no_contact_on_record', gapClasses: base.gapClasses };
    }
    if (hasOptOut(domain, resolved.email, ledger)) {
      safeCall(() => deps.appendLedger(ledgerSignalRecord(base, 'suppressed_opt_out', 'client_opted_out')));
      return { domain, signalled: false, state: 'suppressed_opt_out', reason: 'client_opted_out', gapClasses: base.gapClasses };
    }
    if (safeCall(() => deps.isWatchlistOptedOut(resolved.email, domain)) === true) {
      safeCall(() => deps.appendLedger(ledgerSignalRecord(base, 'suppressed_watchlist', 'watchlist_unsubscribed')));
      return { domain, signalled: false, state: 'suppressed_watchlist', reason: 'watchlist_unsubscribed', gapClasses: base.gapClasses };
    }

    const open = openSignalledClasses(domain, ledger, memory.scans);
    const fresh = candidates.filter((c) => !open.has(c.gapId));
    if (!fresh.length) {
      return { domain, signalled: false, state: 'already_signalled_open', reason: 'every candidate class is already signalled and still open', gapClasses: base.gapClasses };
    }
    base.gapClasses = fresh.map((c) => ({ gapId: c.gapId, state: c.state }));

    // Findings with issue text, from the latest audit row itself.
    const latestRow = audits.filter((a) => a && ts(a.scannedAt) === ts(latestScan.scannedAt)).pop()
      || audits[audits.length - 1] || null;
    const allFindings = latestRow ? safeList(() => deps.findingsFromAudit(latestRow)) : [];
    const byId = new Map(allFindings.map((f) => [String((f && (f.gapId || f.id)) || ''), f]));
    const findings = fresh.map((c) => {
      const f = byId.get(c.gapId);
      return { gapId: c.gapId, issue: f ? String(f.issue || c.gapId) : c.gapId, state: c.state };
    });

    const purchases = purchasesOf(resolved.records);
    const offers = safeList(() => deps.selectOffers({
      domain,
      audit: latestRow,
      findings,
      purchases,
      memory,
      ownedFixActive: purchases.some((p) => p.kind === 'fix' && ['awaiting_install', 'watching'].includes(p.status)),
      ownedMonitor: purchases.some((p) => p.kind === 'monitor' && p.status === 'enrolled'),
      catalogById: deps.catalogById,
    }));
    base.offers = offers.map((o) => ({ serviceId: o.serviceId, priceUSD: o.priceUSD != null ? o.priceUSD : null }));

    const comparison = safeCall(() => deps.buildComparison({
      domain, findings, offers, audit: latestRow, catalogById: deps.catalogById,
    }));

    const unsubscribeUrl = safeCall(() => deps.buildUnsubscribeUrl(base.signalId, resolved.email)) || '';
    const mail = composeSignalEmail({
      domain,
      prevScanAt: prevScan.scannedAt,
      latestScanAt: latestScan.scannedAt,
      findings,
      offers,
      comparison,
      reportUrl: reportUrlFor(domain),
      unsubscribeUrl,
    });

    let sendResult = null;
    try {
      sendResult = await deps.sendMail({ to: resolved.email, subject: mail.subject, text: mail.text });
    } catch (e) {
      sendResult = { ok: false, reason: String((e && e.message) || 'send_threw') };
    }
    if (sendResult && sendResult.ok) {
      safeCall(() => deps.appendLedger(ledgerSignalRecord(base, 'sent', null)));
      return { domain, signalled: true, state: 'sent', email: resolved.email, gapClasses: base.gapClasses, offers: base.offers };
    }
    const failReason = sendResult ? String(sendResult.reason || sendResult.error || 'send_failed') : 'send_failed';
    safeCall(() => deps.appendLedger(ledgerSignalRecord(base, 'send_failed', failReason)));
    return { domain, signalled: false, state: 'send_failed', reason: failReason, email: resolved.email, gapClasses: base.gapClasses, offers: base.offers };
  } catch (e) {
    return { domain, signalled: false, state: 'error', reason: String((e && e.message) || e) };
  }
}

/**
 * Sweep every enrolled client domain once. This is the tick the
 * runner schedules / work sessions call; the module starts no
 * timers of its own. Never throws.
 */
async function runSignalTick(injectedDeps) {
  const deps = resolveDeps(injectedDeps);
  const domains = new Set();
  for (const rec of safeList(() => deps.listDfyEnrollments())) {
    const d = normalizeDomain(rec && rec.domain); if (d) domains.add(d);
  }
  for (const listFn of [deps.listMonitorEnrollments, deps.listBrandEnrollments, deps.listCitationEnrollments]) {
    for (const rec of safeList(() => listFn())) {
      for (const raw of Array.isArray(rec && rec.domains) ? rec.domains : []) {
        const d = normalizeDomain(raw); if (d) domains.add(d);
      }
    }
  }
  const out = [];
  for (const domain of Array.from(domains).sort()) {
    out.push(await evaluateClientSignal(domain, deps));
  }
  return out;
}

/**
 * Record a client opt-out from a signal email's unsubscribe link.
 * The route (/tools/email-report/unsubscribe) verifies audit
 * watchlist ids first and falls back to this for cs_ ids: the
 * client is resolved from the signal ledger (which recorded the
 * signalId + email at send time) and the HMAC token is verified
 * with the existing audit-email-delivery verifier. On success an
 * opt_out event is appended and future signals are suppressed.
 */
function recordOptOut(id, token, injectedDeps) {
  const deps = resolveDeps(injectedDeps);
  const cleanId = String(id || '').trim();
  if (!cleanId.startsWith('cs_')) return { ok: false, error: 'not_a_signal_id' };
  const ledger = safeList(() => deps.readLedger());
  const sent = ledger.filter((ev) => ev && ev.kind === 'signal' && ev.state === 'sent' && ev.signalId === cleanId)
    .sort((a, b) => String(a.at || '').localeCompare(String(b.at || '')));
  const rec = sent[sent.length - 1];
  if (!rec || !rec.email) return { ok: false, error: 'not_found' };
  if (safeCall(() => deps.verifyUnsubscribeToken(cleanId, rec.email, token)) !== true) {
    return { ok: false, error: 'invalid_token' };
  }
  if (!hasOptOut(rec.domain, rec.email, ledger)) {
    safeCall(() => deps.appendLedger({
      protocol: PROTOCOL,
      kind: 'opt_out',
      domain: rec.domain,
      email: rec.email,
      signalId: cleanId,
      at: ts(deps.now()) || new Date().toISOString(),
    }));
  }
  return { ok: true, host: rec.domain, domain: rec.domain, email: rec.email };
}

module.exports = {
  PROTOCOL,
  DATA_DIR,
  LEDGER_FILE,
  normalizeDomain,
  reportUrlFor,
  signalIdFor,
  enrollmentRecordsFor,
  resolveClient,
  purchasesOf,
  pendingGapClasses,
  openSignalledClasses,
  hasOptOut,
  composeSignalEmail,
  evaluateClientSignal,
  runSignalTick,
  recordOptOut,
  defaultReadLedger,
  defaultAppendLedger,
};
