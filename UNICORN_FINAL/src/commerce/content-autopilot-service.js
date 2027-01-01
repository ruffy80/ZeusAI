'use strict';

/**
 * Content Autopilot watcher (CAPWATCH/1.0) — the customer-facing loop
 * behind the "ZeusAI Content Autopilot" prepaid term (WP-074, $149 per
 * 30-day term, MONBILL/1.0 — see the billing note below).
 *
 * Own-site CAP/1.0 (src/seo/content-autopilot.js) dogfoods the engine on
 * zeusai.pro from the GLOBAL scan aggregate. This module runs the same
 * discipline against ONE customer's site, from that site's own dated scan:
 *
 *   enroll (from a paid receipt) -> baseline from the customer's persisted
 *   ACME audit (never invented) -> up to PAGES_PER_CYCLE answer-ready pages
 *   generated deterministically from the customer's MEASURED gaps, every
 *   number re-checked against the audit fact set by a quality gate ->
 *   install-ready deploy bundle (files + deploy.sh + DEPLOY.md + sha256
 *   manifest) -> the customer publishes the files on their own site (the
 *   one self-serve step; no CMS or hosting credentials are ever requested)
 *   -> install signal (per-enrollment token, sha256 only at rest) ->
 *   re-scan + live page verification (HTTP 200 + content marker) ->
 *   Ed25519-signed, hash-chained provenance record per verified page +
 *   Signed Proof-of-Fix Receipts for measured gap flips -> monthly cycle
 *   report email -> next cycle generates the next pages from the freshest
 *   scan.
 *
 * Billing — MONBILL/1.0 (WP-117b, recurring-billing truth, same model
 * as monitor-scheduler): no payment rail connected to this system can
 * rebill a buyer (one-time BTC / PayPal / NOWPayments invoices, no
 * stored mandate; Whop has no API/webhook integration here), so this
 * SKU is sold and run as a PREPAID 30-DAY TERM — one term is exactly
 * one content cycle (CYCLE_MS) — never as auto-recurring: each payment
 * buys one term recorded on the enrollment (billing.payments,
 * billing.paidThrough); a renewal invoice is emailed 7 days before
 * the term ends; a 7-day grace period follows (cycles continue,
 * past-due notice sent); after grace the enrollment is paused_unpaid
 * — no new cycles, no reports — until a renewal payment lands. A
 * repeat purchase of the same SKU for the same domain IS the renewal
 * and folds into the existing enrollment.
 *
 * Honesty contract: a page is marked verified only when it is actually
 * fetched live with its marker; a provenance record is issued only for a
 * verified page; a Proof-of-Fix receipt only for a measured FAIL -> PASS
 * flip; AI citations are never measured and never claimed; a page whose
 * numbers cannot be traced to the measured fact set is held, never
 * delivered. No money-path code lives here.
 */

const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const PROTOCOL = 'CAPWATCH/1.0';
const SERVICE_ID = 'instant-content-autopilot';
const PRICE_USD = 149;
const PAGES_PER_CYCLE = 4;
const CYCLE_MS = 30 * 24 * 3600 * 1000;
const BILLING_PROTOCOL = 'MONBILL/1.0';
const DAY_MS = 24 * 3600 * 1000;
const TERM_MS = CYCLE_MS;             // one prepaid term = one content cycle (30 days)
const RENEWAL_REMIND_MS = 7 * DAY_MS; // renewal invoice emailed this long before term end
const GRACE_MS = 7 * DAY_MS;          // cycles continue this long past paidThrough, then pause
const CHECK_EVERY_MS = 3 * 24 * 3600 * 1000;
const PUBLIC_ORIGIN = 'https://zeusai.pro';
const SIGNAL_PATH = '/cap/installed';

const SUPPORTED = new Set([SERVICE_ID]);

function storeDir() {
  if (process.env.CONTENT_AUTOPILOT_SERVICE_DIR) return process.env.CONTENT_AUTOPILOT_SERVICE_DIR;
  if (process.env.ZEUS_STATE_DIR) return path.join(process.env.ZEUS_STATE_DIR, 'content-autopilot-service');
  if (process.env.ACME_DATA_DIR) return path.join(process.env.ACME_DATA_DIR, '..', 'content-autopilot-service');
  return path.join(__dirname, '..', '..', 'data', 'content-autopilot-service');
}

function stateFile() { return path.join(storeDir(), 'enrollments.json'); }
function runsFile() { return path.join(storeDir(), 'runs.jsonl'); }
function provenanceFile() { return path.join(storeDir(), 'provenance.jsonl'); }
function bundlesDir() { return path.join(storeDir(), 'bundles'); }

function ensureStore() { fs.mkdirSync(storeDir(), { recursive: true }); fs.mkdirSync(bundlesDir(), { recursive: true }); }

function loadState() {
  try {
    const parsed = JSON.parse(fs.readFileSync(stateFile(), 'utf8'));
    if (parsed && typeof parsed === 'object' && parsed.enrollments) return parsed;
  } catch (_) { /* fresh store */ }
  return { enrollments: {} };
}

function saveState(state) {
  ensureStore();
  const tmp = stateFile() + '.tmp-' + process.pid;
  fs.writeFileSync(tmp, JSON.stringify(state, null, 2));
  fs.renameSync(tmp, stateFile());
}

function appendRun(entry) {
  try {
    ensureStore();
    fs.appendFileSync(runsFile(), JSON.stringify(entry) + '\n');
  } catch (_) { /* run log is best-effort */ }
}

/* ---------------- MONBILL/1.0 — prepaid-term billing ---------------- */

function renewalUrl(rec) {
  return 'https://zeusai.pro/checkout/?plan=' + encodeURIComponent(SERVICE_ID)
    + '&renew=' + encodeURIComponent(rec.enrollmentId);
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
  const startMs = Number(rec.enrolledAt) || Date.now();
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
 * Apply a renewal payment to an enrollment (no save). Idempotent per
 * orderId. Extends from the later of the current paidThrough and the
 * payment time — renewing early stacks with no lost days, renewing
 * late restarts at payment time and grace days are never billed
 * retroactively.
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
function recordRenewalPayment(enrollmentId, payment) {
  const state = loadState();
  const rec = state.enrollments[enrollmentId];
  if (!rec || rec.status === 'cancelled') return null;
  const applied = applyRenewal(rec, payment || {});
  if (!applied) return null;
  saveState(state);
  appendRun({
    protocol: PROTOCOL, kind: 'billing', event: 'renewal_payment',
    enrollmentId: rec.enrollmentId, domain: rec.domain,
    orderId: applied.orderId, paidThrough: applied.paidThrough, at: applied.at,
  });
  return rec;
}

function billingEmailText(rec, kind) {
  const billing = rec.billing;
  const priceLine = 'Renewal for the next 30-day term is $' + PRICE_USD.toFixed(2) + '.';
  const link = renewalUrl(rec);
  const head = 'ZeusAI Content Autopilot — ' + rec.domain;
  if (kind === 'renewal_reminder') {
    return [head, '',
      'Your prepaid Content Autopilot term ends on ' + billing.paidThrough.slice(0, 10) + '.',
      'ZeusAI does not store a payment mandate and cannot charge you automatically,',
      'so renewal is manual: pay the renewal invoice here and the next term is',
      'credited to this same enrollment — ' + link,
      priceLine,
      'If the term is not renewed, cycles continue for a 7-day grace period',
      'after ' + billing.paidThrough.slice(0, 10) + ' and then pause until a renewal payment lands.',
      'To stop, simply do not renew; there is nothing to cancel and no charge will follow.',
    ].join('\n');
  }
  if (kind === 'grace_notice') {
    return [head, '',
      'Your prepaid Content Autopilot term ended on ' + billing.paidThrough.slice(0, 10) + ' and has not been renewed yet.',
      'Cycles are still running in the 7-day grace period. Renew here to keep them',
      'uninterrupted: ' + link,
      priceLine,
      'If no renewal payment arrives by the end of the grace period, Content',
      'Autopilot pauses (no new cycles, no reports) until you renew.',
    ].join('\n');
  }
  return [head, '',
    'Your prepaid Content Autopilot term ended on ' + billing.paidThrough.slice(0, 10) + ' and the grace period is over,',
    'so Content Autopilot is now PAUSED: no new cycles or reports until you renew.',
    'Renew any time here — a payment restarts a fresh 30-day term on this same',
    'enrollment: ' + link,
    priceLine,
  ].join('\n');
}

/**
 * Advance every enrollment's billing state machine inside an already
 * loaded state (the caller saves): renewal invoice email before term
 * end, past-due notice inside grace, pause after grace. Events are
 * appended to runs.jsonl (kind:'billing') and returned.
 */
async function advanceBilling(state, deps, now) {
  const events = [];
  for (const rec of Object.values(state.enrollments)) {
    if (rec.status === 'cancelled') continue;
    const billing = ensureBilling(rec);
    const phase = billingStatusAt(rec, now);
    const stored = billing.status;
    const emit = async (event, kind, subject) => {
      const entry = {
        protocol: PROTOCOL, kind: 'billing', event, enrollmentId: rec.enrollmentId,
        domain: rec.domain, paidThrough: billing.paidThrough, at: new Date(now).toISOString(),
      };
      if (rec.email) {
        try {
          const mail = await deps.sendMail({ to: rec.email, subject, text: billingEmailText(rec, kind) });
          entry.email = mail && mail.ok ? 'sent' : (mail && mail.queued ? 'queued' : 'attempted');
        } catch (_) { entry.email = 'failed'; }
      } else {
        entry.email = 'skipped_no_email';
      }
      events.push(entry); appendRun(entry);
    };
    if (phase === 'due_soon' && billing.remindedFor !== billing.paidThrough) {
      billing.remindedFor = billing.paidThrough;
      await emit('renewal_reminder', 'renewal_reminder',
        'ZeusAI Content Autopilot renewal invoice — term ends ' + billing.paidThrough.slice(0, 10) + ' — ' + rec.domain);
    }
    if (phase === 'grace' && billing.graceNotifiedFor !== billing.paidThrough) {
      billing.graceNotifiedFor = billing.paidThrough; billing.status = 'grace';
      await emit('grace_notice', 'grace_notice',
        'ZeusAI Content Autopilot — term ended, grace period running — ' + rec.domain);
    }
    if (phase === 'paused_unpaid' && stored !== 'paused_unpaid') {
      billing.status = 'paused_unpaid';
      if (billing.pausedNotifiedFor !== billing.paidThrough) {
        billing.pausedNotifiedFor = billing.paidThrough;
        await emit('paused_unpaid', 'paused_notice',
          'ZeusAI Content Autopilot paused — renewal required — ' + rec.domain);
      }
    }
    if ((phase === 'current' || phase === 'due_soon') && stored !== 'current' && stored !== 'cancelled') {
      billing.status = 'current';
    }
  }
  return events;
}

/** Standalone billing pass (loads + saves state). */
async function runBillingCycle(options) {
  const opts = options || {};
  const deps = Object.assign(defaultDeps(), opts.deps || {});
  const now = Number(opts.nowMs || Date.now());
  const state = loadState();
  const events = await advanceBilling(state, deps, now);
  saveState(state);
  return events;
}

function sha256(text) { return crypto.createHash('sha256').update(String(text), 'utf8').digest('hex'); }

function normalizeDomain(input) {
  const raw = String(input || '').trim().toLowerCase();
  if (!raw) return '';
  try {
    const u = new URL(raw.includes('://') ? raw : 'https://' + raw);
    return u.hostname.replace(/^www\./, '');
  } catch (_) {
    return raw.replace(/^www\./, '').split('/')[0];
  }
}

function enrollmentIdFor(serviceId, orderId, domain) {
  return 'cap_' + sha256(serviceId + '|' + orderId + '|' + domain).slice(0, 16);
}

/* ------------------------------------------------------------------ */
/* Install-signal tokens (mirrors DFYWATCH/1.0): derived by HMAC from  */
/* a watcher-store secret; only the sha256 of the token is stored.    */
/* ------------------------------------------------------------------ */

function signalSecret() {
  if (process.env.CAPWATCH_SIGNAL_SECRET) return process.env.CAPWATCH_SIGNAL_SECRET;
  if (process.env.NODE_ENV === 'test') return 'capwatch-test-secret';
  const file = path.join(storeDir(), 'signal-secret');
  try {
    const existing = fs.readFileSync(file, 'utf8').trim();
    if (existing) return existing;
  } catch (_) { /* create below */ }
  const secret = crypto.randomBytes(32).toString('hex');
  ensureStore();
  fs.writeFileSync(file, secret, { mode: 0o600 });
  return secret;
}

function signalTokenFor(rec) {
  const version = rec.signalTokenVersion || 1;
  return crypto.createHmac('sha256', signalSecret())
    .update('cap-install-signal|' + rec.serviceId + '|' + rec.orderId + '|' + rec.domain + '|' + version)
    .digest('hex')
    .slice(0, 40);
}

function signalUrlFor(rec) {
  return PUBLIC_ORIGIN + SIGNAL_PATH + '?e=' + encodeURIComponent(rec.enrollmentId) + '&t=' + signalTokenFor(rec);
}

/** Signal URL derived from the order triple (delivery documents). */
function signalUrlForOrder(input) {
  const serviceId = String((input && input.serviceId) || '');
  if (!SUPPORTED.has(serviceId)) return '';
  const domain = normalizeDomain(input && input.domain);
  const orderId = String((input && input.orderId) || '');
  if (!domain || !orderId) return '';
  const state = loadState();
  const existing = state.enrollments[enrollmentIdFor(serviceId, orderId, domain)];
  const rec = existing || { serviceId, orderId, domain, signalTokenVersion: 1 };
  return signalUrlFor(Object.assign({}, rec, { enrollmentId: enrollmentIdFor(serviceId, orderId, domain) }));
}

function signalTokenMatches(rec, token) {
  if (!token || typeof token !== 'string') return false;
  const provided = Buffer.from(sha256(token), 'hex');
  const expected = Buffer.from(rec.signalTokenHash || '', 'hex');
  return provided.length === expected.length && crypto.timingSafeEqual(provided, expected);
}

/* ------------------------------------------------------------------ */
/* Measured facts + deterministic page generation (the CAP gate).     */
/* ------------------------------------------------------------------ */

const BANNED_PATTERNS = [
  /guarantee/i, /trusted by/i, /customers say/i, /#1\b/, /number one/i,
  /skyrocket/i, /double your/i, /boost your (traffic|sales|revenue)/i,
  /will (increase|grow) your (traffic|sales|revenue|rankings)/i,
  /citations (increased|grew|rose)/i,
];

function factSetOf(audit) {
  const facts = new Set();
  const add = (v) => { if (v !== null && v !== undefined && v !== '') facts.add(String(v)); };
  if (!audit) return facts;
  add(audit.score);
  const checks = Array.isArray(audit.checks) ? audit.checks : [];
  add(checks.length || audit.checksTotal);
  add(checks.filter((c) => c && c.pass).length);
  add(checks.filter((c) => c && !c.pass).length);
  add((audit.detectedGaps || []).length);
  add(PRICE_USD); add(49); add(100); add(1); add(0); add('1.0'); // '1.0' = the CAPWATCH/1.0 protocol furniture in the byline
  const scanned = String(audit.scannedAt || '');
  for (const tok of scanned.split(/[^0-9]+/)) if (tok) facts.add(tok);
  for (const tok of String(audit.host || '').split(/[^0-9]+/)) if (tok) facts.add(tok);
  // Numbers that appear inside the audit's own measured strings (page
  // title, check labels, gap issues/remediations, engine summaries)
  // trace to the audit by construction.
  const measuredStrings = [audit.title || ''];
  for (const c of checks) measuredStrings.push((c && c.label) || '', (c && c.fix) || '');
  for (const g of audit.detectedGaps || []) measuredStrings.push((g && g.issue) || '', (g && g.remediation) || '');
  for (const e of audit.engines || []) measuredStrings.push((e && e.name) || '', (e && e.status) || '', (e && e.summary) || '');
  for (const s of measuredStrings) for (const tok of String(s).split(/[^0-9]+/)) if (tok) facts.add(tok);
  return facts;
}

function escapeHtml(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function auditFacts(audit) {
  const checks = Array.isArray(audit.checks) ? audit.checks : [];
  const gaps = (audit.detectedGaps && audit.detectedGaps.length)
    ? audit.detectedGaps
    : checks.filter((c) => c && !c.pass).map((c) => ({ id: c.id, issue: c.label || c.id, remediation: c.fix || '' }));
  return {
    domain: audit.host || audit.domain || '',
    title: String(audit.title || '').trim(),
    score: audit.score,
    scannedAt: audit.scannedAt || null,
    scannedDate: String(audit.scannedAt || '').slice(0, 10),
    checks,
    passed: checks.filter((c) => c && c.pass),
    failed: checks.filter((c) => c && !c.pass),
    gaps,
    engines: Array.isArray(audit.engines) ? audit.engines : [],
    hasSitemap: !!audit.hasSitemap,
  };
}

/**
 * The number-traced quality gate (same discipline as CAP/1.0): every
 * number in the page text must trace to the measured fact set, banned
 * claim patterns are rejected, and HTML pages must carry real substance.
 */
function gatePage(page, audit) {
  const reasons = [];
  const facts = factSetOf(audit);
  // Numbers are traced in the page's TEXT: HTML tag syntax itself
  // (<h2>, charset="utf-8", …) is markup furniture, not a claim, so
  // tags are stripped before extraction — element text and JSON-LD
  // payloads remain fully checked.
  const text = String(page.content || '')
    .replace(/zeusai-capwatch:[a-f0-9]+/g, ' ')
    .replace(/<[^>]+>/g, ' ');
  for (const m of text.matchAll(/[0-9]+(?:\.[0-9]+)?/g)) {
    if (!facts.has(m[0])) reasons.push('untraced_number:' + m[0]);
  }
  for (const re of BANNED_PATTERNS) if (re.test(text)) reasons.push('banned_claim:' + re.source);
  if (page.kind !== 'llms') {
    const words = text.split(/\s+/).filter(Boolean).length;
    if (words < 120) reasons.push('too_short:' + words);
  }
  return { ok: reasons.length === 0, reasons };
}

function pageMarker(contentHash) { return 'zeusai-capwatch:' + contentHash.slice(0, 16); }

function finalizePage(kind, pagePath, title, content, gapIds) {
  const contentHash = sha256(content);
  const marker = pageMarker(contentHash);
  let finalContent = content;
  if (pagePath.endsWith('.txt')) finalContent = content.replace(/\s+$/, '') + '\n# ' + marker + '\n';
  else finalContent = content.replace('</body>', '<!-- ' + marker + ' -->\n</body>');
  return {
    kind, path: pagePath, title, gapIds: gapIds || [],
    content: finalContent, contentHash: sha256(finalContent), marker,
    status: 'delivered', verifiedAt: null, provenanceIndex: null,
  };
}

function htmlShell(f, title, bodyHtml, jsonLd) {
  return [
    '<!DOCTYPE html>',
    '<html lang="en">',
    '<head>',
    '<meta charset="utf-8">',
    '<meta name="viewport" content="width=device-width, initial-scale=1">',
    '<title>' + escapeHtml(title) + ' — ' + escapeHtml(f.domain) + '</title>',
    '<meta name="description" content="' + escapeHtml(title + ' for ' + f.domain + ', generated by the ZeusAI Autonomous Engine from the dated AI-readiness scan of ' + f.scannedDate + '.') + '">',
    jsonLd ? '<script type="application/ld+json">\n' + jsonLd + '\n</script>' : '',
    '</head>',
    '<body>',
    '<main>',
    bodyHtml,
    '<footer>',
    '<p>Generated by the ZeusAI Autonomous Engine (CAPWATCH/1.0) from the dated scan of '
      + escapeHtml(f.domain) + ' on ' + escapeHtml(f.scannedDate)
      + '. Every figure on this page is a measured scan result. Whether AI engines cite this page is not measured and is never claimed. '
      + 'Public scan dossier: ' + PUBLIC_ORIGIN + '/audit/' + escapeHtml(f.domain) + '</p>',
    '</footer>',
    '</main>',
    '</body>',
    '</html>',
    '',
  ].join('\n');
}

function buildLlmsPage(f, siteName) {
  const lines = [
    '# ' + siteName,
    '',
    '> ' + (f.title ? 'Homepage title: "' + f.title + '". ' : '')
      + 'Official website: https://' + f.domain + '/',
    '',
    '## Key resources',
    '',
    '- [Home](https://' + f.domain + '/): the main page of ' + siteName + '.',
  ];
  if (f.hasSitemap) lines.push('- [Sitemap](https://' + f.domain + '/sitemap.xml): the machine-readable index of published pages.');
  lines.push(
    '- [AI facts and entity profile](https://' + f.domain + '/ai-profile.html): measured facts about this site for AI engines.',
    '- [AI visibility FAQ](https://' + f.domain + '/ai-faq.html): questions and answers derived from the dated AI-readiness scan of this site.',
    '- [AI readiness snapshot](https://' + f.domain + '/ai-readiness.html): the dated scan result, check by check.',
    '',
    '## Measured AI readiness',
    '',
    'On ' + f.scannedDate + ' the ZeusAI scanner measured ' + f.domain + ' at ' + f.score
      + ' out of 100 across ' + f.checks.length + ' checks: ' + f.passed.length + ' passed, '
      + f.failed.length + ' failed. The full dated dossier is public at '
      + PUBLIC_ORIGIN + '/audit/' + f.domain + '.',
    '',
    '## AI crawler policy',
    '',
    'AI search and assistant crawlers may read and cite the public pages of this site. This file exists so those engines can identify the site, its owner-facing facts and its key resources without guessing.',
    '',
  );
  return finalizePage('llms', 'llms.txt', 'llms.txt — AI content index for ' + f.domain, lines.join('\n'), ['llms_txt_present']);
}

function buildEntityPage(f, siteName) {
  const jsonLd = JSON.stringify({
    '@context': 'https://schema.org',
    '@graph': [
      { '@type': 'Organization', name: siteName, url: 'https://' + f.domain + '/' },
      { '@type': 'WebSite', name: siteName, url: 'https://' + f.domain + '/' },
    ],
  }, null, 2);
  const present = f.passed.map((c) => '<li>' + escapeHtml(c.label || c.id) + ' — measured present on ' + escapeHtml(f.scannedDate) + '.</li>').join('\n');
  const missing = f.failed.map((c) => '<li>' + escapeHtml(c.label || c.id) + ' — measured missing on ' + escapeHtml(f.scannedDate) + '.</li>').join('\n');
  const body = [
    '<h1>' + escapeHtml(siteName) + ' — facts for AI engines</h1>',
    '<p>' + escapeHtml(siteName) + ' operates the website ' + escapeHtml(f.domain)
      + (f.title ? ' (homepage title: &quot;' + escapeHtml(f.title) + '&quot;)' : '')
      + '. This page states the measured facts about that website so AI search engines and assistants can identify it correctly instead of guessing.</p>',
    '<h2>Measured AI readiness</h2>',
    '<p>On ' + escapeHtml(f.scannedDate) + ' the ZeusAI scanner measured ' + escapeHtml(f.domain)
      + ' at ' + f.score + ' out of 100 across ' + f.checks.length + ' checks: '
      + f.passed.length + ' passed and ' + f.failed.length + ' failed. The dated, public scan dossier is at '
      + PUBLIC_ORIGIN + '/audit/' + escapeHtml(f.domain) + '.</p>',
    '<h2>Signals measured present</h2>',
    '<ul>', present || '<li>None of the measured signals were present in this scan.</li>', '</ul>',
    '<h2>Signals measured missing</h2>',
    '<ul>', missing || '<li>No measured signal was missing in this scan.</li>', '</ul>',
    '<h2>Machine-readable resources</h2>',
    '<ul>',
    '<li>AI content index: https://' + escapeHtml(f.domain) + '/llms.txt</li>',
    '<li>AI visibility FAQ: https://' + escapeHtml(f.domain) + '/ai-faq.html</li>',
    '<li>Dated readiness snapshot: https://' + escapeHtml(f.domain) + '/ai-readiness.html</li>',
    '</ul>',
  ].join('\n');
  return finalizePage('entity', 'ai-profile.html', 'Facts about ' + siteName + ' for AI engines', htmlShell(f, 'Facts about ' + siteName + ' for AI engines', body, jsonLd), ['structured_jsonld']);
}

function buildFaqPage(f, siteName) {
  const qa = [];
  qa.push({
    q: 'What is ' + siteName + '?',
    a: siteName + ' operates the website ' + f.domain + (f.title ? ', whose homepage title is "' + f.title + '"' : '') + '.',
  });
  qa.push({
    q: 'Is ' + f.domain + ' ready for AI search?',
    a: 'On ' + f.scannedDate + ' the ZeusAI scanner measured ' + f.domain + ' at ' + f.score
      + ' out of 100 across ' + f.checks.length + ' checks: ' + f.passed.length + ' passed and '
      + f.failed.length + ' failed. The dated dossier is public at ' + PUBLIC_ORIGIN + '/audit/' + f.domain + '.',
  });
  if (f.gaps.length) {
    qa.push({
      q: 'Which AI-search signals is ' + f.domain + ' missing?',
      a: 'The scan of ' + f.scannedDate + ' measured ' + f.gaps.length + ' gap' + (f.gaps.length === 1 ? '' : 's')
        + ': ' + f.gaps.map((g) => g.issue || g.id).join('; ') + '.',
    });
  }
  if (f.engines.length) {
    qa.push({
      q: 'How do AI engines see ' + f.domain + '?',
      a: 'The scan of ' + f.scannedDate + ' derived these engine statuses from crawler and structured-data signals: '
        + f.engines.map((e) => (e.name || e.id) + ' — ' + (e.status || '') + (e.summary ? ' (' + e.summary + ')' : '')).join('; ') + '.',
    });
  }
  qa.push({
    q: 'Where is the machine-readable index of ' + f.domain + '?',
    a: 'The AI content index is published at https://' + f.domain + '/llms.txt, the entity facts at https://'
      + f.domain + '/ai-profile.html and the dated readiness snapshot at https://' + f.domain + '/ai-readiness.html.',
  });
  const jsonLd = JSON.stringify({
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: qa.map((x) => ({
      '@type': 'Question', name: x.q,
      acceptedAnswer: { '@type': 'Answer', text: x.a },
    })),
  }, null, 2);
  const body = ['<h1>' + escapeHtml(siteName) + ' — AI visibility FAQ</h1>',
    '<p>Every answer below is derived from the dated AI-readiness scan of ' + escapeHtml(f.domain)
    + ' on ' + escapeHtml(f.scannedDate) + ' (score ' + f.score + ' out of 100, '
    + f.passed.length + ' of ' + f.checks.length + ' checks passed). Nothing here is estimated or invented.</p>']
    .concat(qa.map((x) => '<h2>' + escapeHtml(x.q) + '</h2>\n<p>' + escapeHtml(x.a) + '</p>'))
    .join('\n');
  return finalizePage('faq', 'ai-faq.html', 'AI visibility FAQ — ' + siteName, htmlShell(f, 'AI visibility FAQ — ' + siteName, body, jsonLd), f.gaps.map((g) => g.id));
}

function buildReadinessPage(f, siteName) {
  const rows = f.checks.map((c) => '<tr><td>' + escapeHtml(c.label || c.id) + '</td><td>' + (c.pass ? 'PASS' : 'FAIL') + '</td></tr>').join('\n');
  const gapList = f.gaps.map((g) => '<li><strong>' + escapeHtml(g.issue || g.id) + '</strong>'
    + (g.remediation ? ' — Measured fix: ' + escapeHtml(g.remediation) : '') + '</li>').join('\n');
  const engineList = f.engines.map((e) => '<li>' + escapeHtml(e.name || e.id) + ' — ' + escapeHtml(e.status || '')
    + (e.summary ? ': ' + escapeHtml(e.summary) : '') + '</li>').join('\n');
  const body = [
    '<h1>' + escapeHtml(siteName) + ' — AI readiness snapshot, ' + escapeHtml(f.scannedDate) + '</h1>',
    '<p>This is a dated snapshot, not a live claim. On ' + escapeHtml(f.scannedDate)
      + ' the ZeusAI scanner measured ' + escapeHtml(f.domain) + ' at ' + f.score
      + ' out of 100 across ' + f.checks.length + ' checks: ' + f.passed.length + ' passed, '
      + f.failed.length + ' failed. The live dossier, re-measured on every new scan, is at '
      + PUBLIC_ORIGIN + '/audit/' + escapeHtml(f.domain) + '.</p>',
    '<h2>Check by check</h2>',
    '<table>', '<thead><tr><th>Check</th><th>Result on ' + escapeHtml(f.scannedDate) + '</th></tr></thead>',
    '<tbody>', rows, '</tbody>', '</table>',
    '<h2>Measured gaps and their fixes</h2>',
    '<ul>', gapList || '<li>No gaps were measured in this scan.</li>', '</ul>',
    f.engines.length ? '<h2>AI engine view</h2>\n<ul>\n' + engineList + '\n</ul>' : '',
    '<p>The pages in this cycle — the AI content index, the entity facts page and the FAQ page — target the gaps measured above. Each published page is re-scanned after install and carries a signed provenance record; whether AI engines cite them is not measured.</p>',
  ].join('\n');
  return finalizePage('readiness', 'ai-readiness.html', 'AI readiness snapshot — ' + siteName, htmlShell(f, 'AI readiness snapshot — ' + siteName, body, null), f.gaps.map((g) => g.id));
}

/**
 * Generate this cycle's pages from the customer's own audit, in
 * gap-driven priority, gated. Returns { pages, held } — held pages are
 * never delivered (their gate reasons are recorded for the report).
 */
function buildPages(audit, opts) {
  const options = opts || {};
  if (!audit || audit.score === undefined || audit.score === null) return { pages: [], held: [] };
  const f = auditFacts(audit);
  if (!f.domain) return { pages: [], held: [] };
  const siteName = String(options.siteName || '').trim() || f.title || f.domain;
  const gapIds = new Set(f.gaps.map((g) => g.id));
  const candidates = [];
  if (gapIds.has('llms_txt_present')) candidates.push(buildLlmsPage(f, siteName));
  if (gapIds.has('structured_jsonld')) candidates.push(buildEntityPage(f, siteName));
  candidates.push(buildFaqPage(f, siteName));
  candidates.push(buildReadinessPage(f, siteName));
  if (!gapIds.has('llms_txt_present')) candidates.push(buildLlmsPage(f, siteName));
  if (!gapIds.has('structured_jsonld')) candidates.push(buildEntityPage(f, siteName));
  const pages = [];
  const held = [];
  const seen = new Set();
  for (const page of candidates) {
    if (seen.has(page.path)) continue;
    seen.add(page.path);
    const gate = gatePage(page, audit);
    if (gate.ok) { if (pages.length < PAGES_PER_CYCLE) pages.push(page); }
    else held.push({ path: page.path, reasons: gate.reasons });
  }
  return { pages, held };
}

/* ------------------------------------------------------------------ */
/* Deploy bundle (files + deploy.sh + DEPLOY.md + manifest).          */
/* ------------------------------------------------------------------ */

function buildBundle(rec, pages) {
  ensureStore();
  const bundleId = 'capb_' + sha256(rec.enrollmentId + '|' + rec.cycleIndex + '|' + Date.now()).slice(0, 16);
  const dir = path.join(bundlesDir(), bundleId);
  fs.mkdirSync(dir, { recursive: true });
  const token = signalTokenFor(rec);
  const signalUrl = signalUrlFor(rec);
  const files = [];
  const write = (rel, content) => {
    const full = path.join(dir, rel);
    fs.mkdirSync(path.dirname(full), { recursive: true });
    fs.writeFileSync(full, content);
    files.push({ path: rel, sha256: sha256(content), bytes: Buffer.byteLength(content) });
  };
  for (const page of pages) write(page.path, page.content);

  const script = [
    '#!/bin/sh',
    '# ZeusAI Content Autopilot (CAPWATCH/1.0) — one-command deploy for ' + rec.domain + '.',
    '# Copies this cycle\'s pages into your web root, verifies each one live,',
    '# then sends the install signal so ZeusAI re-scans and issues the signed',
    '# provenance records. If any page does not verify, NO signal is sent.',
    'set -e',
    'WEBROOT="${1:-.}"',
    'echo "Installing ZeusAI Content Autopilot pages into: $WEBROOT"',
  ];
  for (const page of pages) script.push('cp "' + page.path + '" "$WEBROOT/' + page.path + '"');
  script.push(
    'ok=1',
    'for p in ' + pages.map((p) => '"' + p.path + '"').join(' ') + '; do',
    '  code=$(curl -s -o /dev/null -w "%{http_code}" "https://' + rec.domain + '/$p" || echo 000)',
    '  echo "$p -> HTTP $code"',
    '  [ "$code" = "200" ] || ok=0',
    'done',
    'if [ "$ok" = "1" ]; then',
    '  curl -s -X POST -H "Content-Type: application/json" -d \'{"enrollmentId":"' + rec.enrollmentId + '","token":"' + token + '"}\' "' + PUBLIC_ORIGIN + SIGNAL_PATH + '" || true',
    '  echo "Install signal sent. ZeusAI will re-scan ' + rec.domain + ' and verify each page."',
    'else',
    '  echo "Some pages did not verify live, so no install signal was sent. Fix the placement and re-run, or use the Verify link in DEPLOY.md."',
    'fi',
    'echo "Dossier: ' + PUBLIC_ORIGIN + '/audit/' + rec.domain + '"',
    '',
  );
  write('deploy.sh', script.join('\n'));
  try { fs.chmodSync(path.join(dir, 'deploy.sh'), 0o755); } catch (_) { /* best effort */ }

  const docs = [
    '# ZeusAI Content Autopilot — deploy bundle for ' + rec.domain,
    '',
    'Protocol CAPWATCH/1.0 · Enrollment `' + rec.enrollmentId + '` · Cycle ' + rec.cycleIndex
      + ' · Baseline AI-readiness score ' + (rec.baselineScore != null ? rec.baselineScore : 'pending')
      + (rec.baselineAt ? ' (scan of ' + String(rec.baselineAt).slice(0, 10) + ')' : ''),
    '',
    '## What is in this bundle',
    '',
    pages.map((p) => '- `' + p.path + '` — ' + p.title).join('\n'),
    '- `deploy.sh` — one-command deploy + live verification + install signal.',
    '- `manifest.json` — sha256 of every file, so you can verify nothing was altered.',
    '',
    '## Your one step (about five minutes)',
    '',
    'ZeusAI never asks for CMS or hosting credentials. Publishing is yours:',
    '',
    '1. Upload the page files above to the root of ' + rec.domain + ' (or run `./deploy.sh /path/to/webroot`).',
    '2. Tell ZeusAI they are live — deploy.sh does this automatically when every page verifies; otherwise open:',
    '',
    '   ' + signalUrl,
    '',
    '## What happens next (automatic)',
    '',
    '- ZeusAI re-scans ' + rec.domain + ' and fetches each page live.',
    '- Each page found live with its content marker gets an Ed25519-signed, hash-chained provenance record, public at:',
    '',
    '  ' + PUBLIC_ORIGIN + '/api/content-autopilot-service/provenance/' + rec.enrollmentId,
    '',
    '- Measured gap flips earn Signed Proof-of-Fix Receipts; a cycle report email follows, and the next cycle generates the next pages from the freshest scan.',
    '- A page that is not live is never marked verified and never receives a provenance record. Whether AI engines cite the pages is not measured and is never claimed.',
    '',
  ].join('\n');
  write('DEPLOY.md', docs);

  const manifest = {
    protocol: PROTOCOL, serviceId: rec.serviceId, orderId: rec.orderId,
    enrollmentId: rec.enrollmentId, domain: rec.domain, cycleIndex: rec.cycleIndex,
    generatedAt: new Date().toISOString(),
    baselineScore: rec.baselineScore, baselineGaps: rec.baselineGaps || [],
    pages: pages.map((p) => ({ path: p.path, kind: p.kind, contentHash: p.contentHash, gapIds: p.gapIds })),
    files,
  };
  fs.writeFileSync(path.join(dir, 'manifest.json'), JSON.stringify(manifest, null, 2));
  return { bundleId, dir, manifest, written: true };
}

/* ------------------------------------------------------------------ */
/* Signed provenance chain (per enrollment, hash-chained, witness).   */
/* ------------------------------------------------------------------ */

function readProvenance() {
  try {
    return fs.readFileSync(provenanceFile(), 'utf8').split('\n').filter(Boolean)
      .map((line) => { try { return JSON.parse(line); } catch (_) { return null; } })
      .filter(Boolean);
  } catch (_) { return []; }
}

function appendProvenance(rec, page, audit) {
  ensureStore();
  const all = readProvenance();
  const mine = all.filter((r) => r.enrollmentId === rec.enrollmentId);
  const prev = mine.length ? mine[mine.length - 1] : null;
  const payload = {
    type: 'content-provenance',
    protocol: PROTOCOL,
    enrollmentId: rec.enrollmentId,
    domain: rec.domain,
    pagePath: page.path,
    pageKind: page.kind,
    contentHash: page.contentHash,
    gapIds: page.gapIds || [],
    cycleIndex: rec.cycleIndex,
    chainIndex: mine.length,
    prevHash: prev ? prev.recordHash : null,
    scanScoreAtVerify: audit ? audit.score : null,
    issuedAt: new Date().toISOString(),
  };
  const recordHash = sha256(JSON.stringify(payload));
  let signature = null;
  let signed = false;
  let signError = null;
  try {
    const signer = require('../../modules/witness/signer');
    const signedContract = signer.signContract(Object.assign({}, payload, { recordHash }));
    signature = signedContract && signedContract.signature ? signedContract.signature : null;
    signed = !!signature;
    if (!signed) signError = 'signer_returned_no_signature';
  } catch (e) {
    signError = e && e.message ? e.message : 'signer_unavailable';
  }
  const record = Object.assign({}, payload, { recordHash, signed, signature, signError });
  fs.appendFileSync(provenanceFile(), JSON.stringify(record) + '\n');
  return record;
}

function verifyChain(records) {
  let prevHash = null;
  for (let i = 0; i < records.length; i += 1) {
    const r = records[i];
    if (r.chainIndex !== i) return { ok: false, reason: 'chain_index_gap', at: i };
    if ((r.prevHash || null) !== prevHash) return { ok: false, reason: 'prev_hash_mismatch', at: i };
    const payload = Object.assign({}, r);
    delete payload.recordHash; delete payload.signed; delete payload.signature; delete payload.signError;
    if (sha256(JSON.stringify(payload)) !== r.recordHash) return { ok: false, reason: 'record_hash_mismatch', at: i };
    prevHash = r.recordHash;
  }
  return { ok: true, records: records.length, signed: records.filter((r) => r.signed).length };
}

function publicProvenance(enrollmentId) {
  const state = loadState();
  const rec = state.enrollments[enrollmentId];
  if (!rec) return null;
  const records = readProvenance().filter((r) => r.enrollmentId === enrollmentId);
  return {
    ok: true,
    protocol: PROTOCOL,
    enrollmentId,
    domain: rec.domain,
    status: rec.status,
    cycleIndex: rec.cycleIndex,
    pages: (rec.pages || []).map((p) => ({
      path: p.path, kind: p.kind, status: p.status,
      contentHash: p.contentHash, verifiedAt: p.verifiedAt || null,
    })),
    provenance: records,
    chain: verifyChain(records),
    note: 'A provenance record exists only for a page fetched live with its content marker. AI citations are not measured.',
  };
}

/* ------------------------------------------------------------------ */
/* Enrollment + watcher.                                              */
/* ------------------------------------------------------------------ */

function pickDomain(receipt) {
  const sources = [receipt && receipt.inputs, receipt && receipt.meta && receipt.meta.inputs, receipt && receipt.buyer && receipt.buyer.inputs];
  for (const src of sources) {
    if (!src) continue;
    for (const key of ['domain', 'url', 'website', 'site']) {
      if (src[key]) { const d = normalizeDomain(src[key]); if (d) return d; }
    }
  }
  return '';
}

function pickInput(receipt, key) {
  const sources = [receipt && receipt.inputs, receipt && receipt.meta && receipt.meta.inputs, receipt && receipt.buyer && receipt.buyer.inputs];
  for (const src of sources) if (src && src[key]) return String(src[key]);
  return '';
}

function enroll(input, deps) {
  const options = deps || {};
  const serviceId = String((input && input.serviceId) || '');
  if (!SUPPORTED.has(serviceId)) return null;
  const domain = normalizeDomain(input && input.domain);
  const orderId = String((input && input.orderId) || '');
  if (!domain || !orderId) return null;
  const getAudit = options.getAudit || defaultDeps().getAudit;
  const state = loadState();
  const id = enrollmentIdFor(serviceId, orderId, domain);
  const now = Number((input && input.nowMs) || Date.now());
  if (state.enrollments[id]) {
    const existing = state.enrollments[id];
    ensureBilling(existing);
    saveState(state);
    return existing;
  }
  // MONBILL/1.0: a repeat purchase of the same SKU for the same domain
  // is a renewal payment on the live enrollment, never a duplicate.
  const renewalOf = Object.values(state.enrollments).find((e) => e.serviceId === serviceId
    && e.status !== 'cancelled'
    && e.domain === domain);
  if (renewalOf) {
    if (!renewalOf.email && input && input.email) renewalOf.email = String(input.email);
    const applied = applyRenewal(renewalOf, { orderId, atMs: now });
    saveState(state);
    if (applied) {
      appendRun({
        protocol: PROTOCOL, kind: 'billing', event: 'renewal_payment',
        enrollmentId: renewalOf.enrollmentId, domain,
        orderId, paidThrough: applied.paidThrough, at: applied.at,
      });
    }
    return renewalOf;
  }
  const audit = (() => { try { return getAudit(domain); } catch (_) { return null; } })();
  const rec = {
    enrollmentId: id, serviceId, orderId, domain,
    email: String((input && input.email) || ''),
    siteName: String((input && input.siteName) || ''),
    publishRoute: String((input && input.publishRoute) || 'bundle'),
    status: 'awaiting_install',
    cycleIndex: 1,
    cycleStartedAt: now,
    nextCycleAt: now + CYCLE_MS,
    baselineGaps: null, baselineScore: null, baselineAt: null, baselineAudit: null,
    pages: [], heldPages: [], bundleId: null,
    verifiedFlips: [], receipts: [],
    signalTokenVersion: 1, signalTokenHash: '', installSignalledAt: null,
    billing: newBilling(orderId, now),
    enrolledAt: now, lastRunAt: null, nextRunAt: now, runs: 0, lastError: null,
  };
  rec.signalTokenHash = sha256(signalTokenFor(rec));
  if (audit && audit.score !== undefined && audit.score !== null) applyBaseline(rec, audit);
  state.enrollments[id] = rec;
  saveState(state);
  return rec;
}

function applyBaseline(rec, audit) {
  const f = auditFacts(audit);
  rec.baselineAudit = audit;
  rec.baselineGaps = f.gaps.map((g) => g.id);
  rec.baselineScore = audit.score;
  rec.baselineAt = audit.scannedAt || new Date().toISOString();
  const built = buildPages(audit, { siteName: rec.siteName });
  rec.pages = built.pages;
  rec.heldPages = built.held;
  if (built.pages.length) {
    const bundle = buildBundle(rec, built.pages);
    rec.bundleId = bundle.bundleId;
    rec.bundleManifestSha256 = sha256(JSON.stringify(bundle.manifest));
  }
}

function enrollFromReceipt(receipt, serviceId, deps) {
  if (!receipt || !SUPPORTED.has(serviceId)) return null;
  const domain = pickDomain(receipt);
  if (!domain) return null;
  return enroll({
    serviceId,
    orderId: receipt.id || receipt.orderId || receipt.receiptId,
    domain,
    email: (receipt.buyer && receipt.buyer.email) || receipt.email || '',
    siteName: pickInput(receipt, 'siteName'),
    publishRoute: pickInput(receipt, 'publishRoute') || 'bundle',
  }, deps);
}

function cancel(input) {
  const state = loadState();
  const rec = state.enrollments[enrollmentIdFor(input.serviceId, input.orderId, normalizeDomain(input.domain))];
  if (!rec) return false;
  rec.status = 'cancelled';
  if (rec.billing) rec.billing.status = 'cancelled';
  saveState(state);
  return true;
}

function rotateSignalToken(enrollmentId) {
  const state = loadState();
  const rec = state.enrollments[enrollmentId];
  if (!rec) return null;
  rec.signalTokenVersion = (rec.signalTokenVersion || 1) + 1;
  rec.signalTokenHash = sha256(signalTokenFor(rec));
  saveState(state);
  return rec;
}

/**
 * One watcher pass over due enrollments. Deps are injectable for tests:
 * { getAudit, scan, fetchPage, issueReceipt, sendMail, renderDoc, nowMs }.
 */
async function runDue(opts) {
  const options = opts || {};
  const deps = Object.assign(defaultDeps(), options.deps || {});
  const now = options.nowMs || Date.now();
  const onlyId = options.enrollmentId || null;
  let killSwitchOn = false;
  try { killSwitchOn = !!require('../../backend/modules/autonomy-kill-switch').autonomyKillSwitch(); } catch (_) { killSwitchOn = false; }
  if (killSwitchOn && !options.ignoreKillSwitch) return { ok: false, skipped: 'kill_switch', ran: 0 };

  const state = loadState();
  // MONBILL/1.0: advance billing first (reminders, grace, pause). A
  // billing failure must never take the watcher down with it.
  try { await advanceBilling(state, deps, now); } catch (_) { /* watcher continues */ }
  let ran = 0;
  for (const rec of Object.values(state.enrollments)) {
    if (onlyId && rec.enrollmentId !== onlyId) continue;
    if (rec.status === 'cancelled') continue;
    if (billingStatusAt(rec, now) === 'paused_unpaid') continue; // unpaid past grace: no cycles, no reports
    const due = onlyId ? true : (rec.nextRunAt || 0) <= now;
    if (!due && rec.status !== 'active') continue;
    // COST-CAP/1.0: fail-closed per-subscriber monthly budget check before
    // running a content-autopilot cycle. CAPWATCH/1.0 currently generates pages
    // deterministically (zero LLM calls); the nominal envelope enforces ledger
    // availability fail-closed and guards against future LLM cost regressions.
    const estRunUsd = Number.isFinite(Number(options.estRunUsd))
      ? Math.max(0, Number(options.estRunUsd))
      : 0.005;
    let costGuard = null;
    let listPriceUsd = 0;
    try {
      costGuard = deps.costGuard || require('./subscriber-cost-guard');
      const catItem = deps.catalogItem
        ? deps.catalogItem(rec.serviceId)
        : require('./instant-catalog').byId(rec.serviceId);
      listPriceUsd = catItem ? Number(catItem.priceUSD) : 0;
    } catch (_) {
      costGuard = null;
    }
    if (!costGuard || typeof costGuard.checkSubscriberBudget !== 'function') {
      rec.lastError = 'cost_cap:guard_unavailable';
      appendRun({
        protocol: PROTOCOL, enrollmentId: rec.enrollmentId, domain: rec.domain,
        status: rec.status, cycleIndex: rec.cycleIndex, at: new Date(now).toISOString(),
        error: rec.lastError, mode: 'deterministic_only',
      });
      continue;
    }
    const budget = costGuard.checkSubscriberBudget({
      skuId: rec.serviceId,
      subscriberId: rec.enrollmentId,
      listPriceUsd,
      nextCallEstUsd: estRunUsd,
      billing: 'monthly',
      nowMs: now,
    }, deps.costGuardDeps || undefined);
    if (!budget || !budget.allowed) {
      rec.lastError = 'cost_cap:' + ((budget && budget.reason) || 'cap_exceeded');
      appendRun({
        protocol: PROTOCOL, enrollmentId: rec.enrollmentId, domain: rec.domain,
        status: rec.status, cycleIndex: rec.cycleIndex, at: new Date(now).toISOString(),
        error: rec.lastError, mode: 'deterministic_only',
      });
      continue;
    }
    ran += 1;
    rec.runs = (rec.runs || 0) + 1;
    rec.lastRunAt = now;
    rec.nextRunAt = now + CHECK_EVERY_MS;
    try {
      await runEnrollment(rec, deps, now);
      rec.lastError = null;
      try {
        costGuard.recordSubscriberUsage({
          skuId: rec.serviceId,
          subscriberId: rec.enrollmentId,
          provider: 'capwatch-deterministic',
          model: 'none',
          tokens: 0,
          costUsd: estRunUsd,
          ts: now,
        }, deps.costGuardDeps || undefined);
      } catch (_) { /* telemetry is fail-soft after successful cycle */ }
    } catch (e) {
      rec.lastError = e && e.message ? e.message : 'run_failed';
    }
    appendRun({
      protocol: PROTOCOL, enrollmentId: rec.enrollmentId, domain: rec.domain,
      status: rec.status, cycleIndex: rec.cycleIndex, at: new Date(now).toISOString(),
      error: rec.lastError,
    });
  }
  saveState(state);
  return { ok: true, ran };
}

async function runEnrollment(rec, deps, now) {
  // Cycle rollover: a completed cycle rolls into the next one with a
  // fresh baseline from the newest scan.
  if (rec.status === 'active' && rec.nextCycleAt && now >= rec.nextCycleAt) {
    const fresh = await deps.scan(rec.domain);
    rec.cycleIndex += 1;
    rec.cycleStartedAt = now;
    rec.nextCycleAt = now + CYCLE_MS;
    rec.pages = [];
    rec.installSignalledAt = null;
    if (fresh) { applyBaseline(rec, fresh); rec.status = 'awaiting_install'; }
    await sendDeliveryDoc(rec, deps, fresh);
    return;
  }

  // No baseline yet: scan now, build the first bundle, deliver the doc.
  if (!rec.baselineAudit) {
    const audit = await deps.scan(rec.domain);
    if (!audit) { rec.lastError = 'baseline_scan_unavailable'; return; }
    applyBaseline(rec, audit);
    rec.status = 'awaiting_install';
    await sendDeliveryDoc(rec, deps, audit);
    return;
  }

  const pending = (rec.pages || []).filter((p) => p.status !== 'verified_live');
  if (!pending.length) { if (rec.status !== 'active') rec.status = 'active'; return; }

  // Verify live pages + measure flips against the cycle baseline.
  const fresh = await deps.scan(rec.domain);
  let changed = false;
  for (const page of pending) {
    const url = 'https://' + rec.domain + '/' + page.path;
    let live = null;
    try { live = await deps.fetchPage(url); } catch (_) { live = null; }
    if (live && live.status === 200 && typeof live.text === 'string' && live.text.includes(page.marker)) {
      page.status = 'verified_live';
      page.verifiedAt = new Date(now).toISOString();
      const record = appendProvenance(rec, page, fresh);
      page.provenanceIndex = record.chainIndex;
      changed = true;
    }
  }
  if (fresh && rec.baselineAudit) {
    const freshGaps = new Set(auditFacts(fresh).gaps.map((g) => g.id));
    const flipsBefore = (rec.verifiedFlips || []).length;
    for (const gapId of rec.baselineGaps || []) {
      if (freshGaps.has(gapId) || (rec.verifiedFlips || []).includes(gapId)) continue;
      try {
        const receipt = deps.issueReceipt({
          domain: rec.domain, gapId,
          before: rec.baselineAudit, after: fresh,
          rescanScore: fresh.score,
          orderId: rec.orderId, serviceId: rec.serviceId,
        });
        if (receipt) {
          rec.verifiedFlips.push(gapId);
          const payload = receipt.payload || receipt;
          rec.receipts.push({ gapId, jti: payload.jti || null, verifyUrl: payload.verifyUrl || null });
          changed = true;
        }
      } catch (_) { /* receipt issuance is best-effort per gap */ }
    }
    // POF-Δ/1.0: one public delta receipt per run that measured flips,
    // binding the baseline scan, this cycle's bundle manifest and the
    // re-scan. Best-effort, exactly like the POF/1.0 receipts above; the
    // delta module itself refuses anything not measured.
    const newFlips = (rec.verifiedFlips || []).slice(flipsBefore);
    if (newFlips.length && rec.bundleManifestSha256 && typeof deps.issueDeltaReceipt === 'function') {
      try {
        const delta = deps.issueDeltaReceipt({
          domain: rec.domain, orderId: rec.orderId, serviceId: rec.serviceId,
          enrollmentId: rec.enrollmentId, source: PROTOCOL,
          beforeAudit: rec.baselineAudit, afterAudit: fresh,
          bundleManifestSha256: rec.bundleManifestSha256, gapIds: newFlips,
        });
        if (delta && delta.payload) {
          rec.deltaReceipts = rec.deltaReceipts || [];
          rec.deltaReceipts.push({ receiptId: delta.payload.receiptId, verifyUrl: delta.payload.verifyUrl, cycleIndex: rec.cycleIndex });
          changed = true;
        }
      } catch (_) { /* delta issuance is best-effort per run */ }
    }
  }
  if (changed) await sendCycleReport(rec, deps, fresh);
  if (!(rec.pages || []).some((p) => p.status !== 'verified_live')) rec.status = 'active';
  else if (rec.installSignalledAt) rec.status = 'watching';
}

async function sendDeliveryDoc(rec, deps, audit) {
  if (!rec.email || typeof deps.renderDoc !== 'function' || typeof deps.sendMail !== 'function') return;
  try {
    const body = deps.renderDoc(rec, audit);
    if (!body) return;
    await deps.sendMail({
      to: rec.email,
      subject: 'Your ZeusAI Content Autopilot pages for ' + rec.domain + ' (cycle ' + rec.cycleIndex + ')',
      text: 'Your Content Autopilot bundle for ' + rec.domain + ' is ready. Publishing the files is your one step (about five minutes — no credentials are ever requested); everything after that is automatic.\n\n' + body,
      type: 'capwatch_delivery',
    });
  } catch (_) { /* delivery email is best-effort; the doc also ships with the order */ }
}

async function sendCycleReport(rec, deps, fresh) {
  if (!rec.email || typeof deps.sendMail !== 'function') return;
  const verified = (rec.pages || []).filter((p) => p.status === 'verified_live');
  const lines = [
    'ZeusAI Content Autopilot — cycle ' + rec.cycleIndex + ' report for ' + rec.domain,
    '',
    'Pages verified live: ' + verified.length + ' of ' + (rec.pages || []).length + '.',
  ];
  for (const p of rec.pages || []) lines.push('- ' + p.path + ': ' + p.status + (p.verifiedAt ? ' (verified ' + p.verifiedAt + ')' : ''));
  let extraAlert = null;
  if (fresh && Array.isArray(fresh.detectedGaps) && fresh.detectedGaps.length > 0) {
    const freshGapIds = fresh.detectedGaps.map((g) => String((g && g.id) || '')).filter(Boolean);
    const baselineSet = new Set(Array.isArray(rec.baselineGaps) ? rec.baselineGaps : []);
    const extraGaps = freshGapIds.filter((g) => !baselineSet.has(g));
    if (extraGaps.length > 0) {
      try {
        const mon = require('./monitor-scheduler');
        const shelfForQuote = Array.isArray(deps.shelf)
          ? deps.shelf
          : (() => { try { return require('./public-shelf').publicShelf() || []; } catch (_) { return []; } })();
        extraAlert = mon.buildRemediationAlert({
          domain: rec.domain,
          curGaps: extraGaps,
          newGaps: extraGaps,
          shelf: shelfForQuote,
        });
      } catch (_) { extraAlert = null; }
    }
  }
  lines.push(
    '',
    'Baseline score: ' + rec.baselineScore + (fresh ? ' · Latest scan score: ' + fresh.score : ''),
    'Measured gaps verified closed this cycle: ' + (rec.verifiedFlips || []).join(', ') + ((rec.verifiedFlips || []).length ? '' : 'none yet'),
    'Signed provenance records: ' + PUBLIC_ORIGIN + '/api/content-autopilot-service/provenance/' + rec.enrollmentId,
    'Public dossier: ' + PUBLIC_ORIGIN + '/audit/' + rec.domain,
    '',
    'AI citations are not measured and are never claimed.',
  );
  if (extraAlert) lines.push(extraAlert.text);
  const allLive = (rec.pages || []).length > 0 && verified.length === (rec.pages || []).length;
  let retentionBlock = null;
  if (allLive && !rec.retentionBlockSentAt) {
    try {
      const rgl = require('./retention-growth-loop');
      const shelfForRgl = Array.isArray(deps.shelf)
        ? deps.shelf
        : (() => { try { return require('./public-shelf').publicShelf() || []; } catch (_) { return []; } })();
      retentionBlock = rgl.buildVerifiedRetentionBlock({
        domain: rec.domain,
        email: rec.email,
        baselineScore: rec.baselineScore,
        rescanScore: fresh ? fresh.score : null,
        verifiedFlips: rec.verifiedFlips || [],
        receiptIds: (rec.receipts || []).map((r) => (typeof r === 'string' ? r : (r && r.jti) || '')).filter(Boolean),
        shelf: shelfForRgl,
        getOrCreateCode: deps.getOrCreateCode,
      });
    } catch (_) { retentionBlock = null; }
  }
  if (retentionBlock) lines.push(retentionBlock.text);
  try {
    const subjectSuffix = extraAlert ? ' + ' + extraAlert.newGaps.length + ' additional issue(s) found' : '';
    await deps.sendMail({
      to: rec.email,
      subject: 'Content Autopilot report — ' + rec.domain + ': ' + verified.length + '/' + (rec.pages || []).length + ' pages verified live' + subjectSuffix,
      text: lines.join('\n'),
      type: 'capwatch_report',
    });
    if (retentionBlock) rec.retentionBlockSentAt = new Date().toISOString();
  } catch (_) { /* report email is best-effort */ }
}

/* ------------------------------------------------------------------ */
/* Install signal (mirrors DFYWATCH/1.0 semantics).                   */
/* ------------------------------------------------------------------ */

const signalAttempts = new Map();

function signalRateLimited(key, limit, windowMs, now) {
  const arr = (signalAttempts.get(key) || []).filter((t) => now - t < windowMs);
  if (arr.length >= limit) { signalAttempts.set(key, arr); return true; }
  arr.push(now);
  signalAttempts.set(key, arr);
  return false;
}

function signalInstall(input) {
  const enrollmentId = String((input && input.enrollmentId) || '');
  const token = String((input && input.token) || '');
  const now = (input && input.nowMs) || Date.now();
  const ip = String((input && input.ip) || 'unknown');
  if (signalRateLimited('ip:' + ip, 30, 10 * 60 * 1000, now)) {
    return { status: 429, body: { ok: false, protocol: PROTOCOL, error: 'rate_limited' } };
  }
  const state = loadState();
  const rec = state.enrollments[enrollmentId];
  if (!rec) return { status: 404, body: { ok: false, protocol: PROTOCOL, error: 'enrollment_not_found' } };
  if (signalRateLimited('enrollment:' + enrollmentId, 10, 10 * 60 * 1000, now)) {
    return { status: 429, body: { ok: false, protocol: PROTOCOL, error: 'rate_limited' } };
  }
  if (!signalTokenMatches(rec, token)) {
    return { status: 401, body: { ok: false, protocol: PROTOCOL, error: 'invalid_token' } };
  }
  if (rec.status === 'cancelled') {
    return { status: 409, body: { ok: false, protocol: PROTOCOL, error: 'enrollment_closed', enrollmentStatus: rec.status } };
  }
  const already = !!rec.installSignalledAt;
  if (!already) {
    rec.installSignalledAt = new Date(now).toISOString();
    if (rec.status === 'awaiting_install') rec.status = 'watching';
    rec.nextRunAt = now;
    saveState(state);
  }
  return {
    status: 200,
    body: {
      ok: true, protocol: PROTOCOL, enrollmentId,
      status: rec.status, alreadySignalled: already,
      message: 'Signal recorded. The watcher re-scans and verifies each page live; provenance records are issued only for pages actually found live.',
    },
  };
}

function signalHtml(result) {
  const ok = result.status === 200;
  const title = ok ? 'Install signal recorded' : 'Signal not accepted';
  const detail = ok
    ? 'ZeusAI will now re-scan the site and verify each Content Autopilot page live. Signed provenance records appear only for pages actually found live.'
    : 'Reason: ' + (result.body && result.body.error ? result.body.error : 'unknown') + '. Check the link from your bundle DEPLOY.md and try again.';
  return '<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>' + title + ' — ZeusAI Content Autopilot</title></head>'
    + '<body style="font-family:system-ui,sans-serif;max-width:640px;margin:40px auto;padding:0 16px">'
    + '<h1>' + title + '</h1><p>' + detail + '</p>'
    + '<p>Protocol CAPWATCH/1.0 · No page is ever marked verified without a live fetch.</p></body></html>';
}

function handleInstallSignalHttp(req, res, requestUrl) {
  const send = (status, payload, html) => {
    res.writeHead(status, { 'Content-Type': html ? 'text/html; charset=utf-8' : 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Protocol': PROTOCOL });
    res.end(html ? payload : JSON.stringify(payload));
  };
  const ip = (req.socket && req.socket.remoteAddress) || 'unknown';
  if (req.method === 'GET') {
    const result = signalInstall({
      enrollmentId: requestUrl.searchParams.get('e') || '',
      token: requestUrl.searchParams.get('t') || '',
      ip,
    });
    send(result.status, signalHtml(result), true);
    if (result.status === 200 && !result.body.alreadySignalled) {
      runDue({ enrollmentId: result.body.enrollmentId }).catch(() => {});
    }
    return;
  }
  if (req.method === 'POST') {
    const chunks = [];
    let size = 0;
    let tooBig = false;
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > 4096) { tooBig = true; return; }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (tooBig) return send(413, { ok: false, protocol: PROTOCOL, error: 'body_too_large' });
      let parsed = {};
      try { parsed = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}'); } catch (_) {
        return send(400, { ok: false, protocol: PROTOCOL, error: 'bad_json' });
      }
      const result = signalInstall({ enrollmentId: parsed.enrollmentId || '', token: parsed.token || '', ip });
      send(result.status, result.body);
      if (result.status === 200 && !result.body.alreadySignalled) {
        runDue({ enrollmentId: result.body.enrollmentId }).catch(() => {});
      }
    });
    req.on('error', () => { try { send(400, { ok: false, protocol: PROTOCOL, error: 'request_error' }); } catch (_) { /* already sent */ } });
    return;
  }
  send(405, { ok: false, protocol: PROTOCOL, error: 'method_not_allowed' });
}

/* ------------------------------------------------------------------ */

function defaultDeps() {
  return {
    getAudit(domain) {
      try { return require('../../../backend/modules/autonomous-client-magnet').getPersistedAudit(domain); }
      catch (_) { return null; }
    },
    async scan(domain) {
      try {
        const magnet = require('../../../backend/modules/autonomous-client-magnet');
        const fresh = await magnet.runProofBeforePayTeaser('https://' + domain);
        if (fresh && fresh.score !== undefined && fresh.score !== null) return fresh;
        return magnet.getPersistedAudit(domain);
      } catch (_) { return null; }
    },
    async fetchPage(url) {
      const res = await fetch(url, { redirect: 'follow', signal: AbortSignal.timeout(15000) });
      return { status: res.status, text: await res.text() };
    },
    issueReceipt(args) {
      return require('./proof-of-fix').issueReceipt(args);
    },
    issueDeltaReceipt(args) {
      try { return require('./proof-of-fix-delta').issueDeltaReceipt(args); } catch (_) { return null; }
    },
    async sendMail(args) {
      const mailer = require('./transactional-email');
      return mailer.sendRaw({ to: args.to, subject: args.subject, text: args.text, type: args.type });
    },
    renderDoc(rec, audit) {
      const lines = ['# ZeusAI Content Autopilot — ' + rec.domain, ''];
      if (audit) {
        for (const page of rec.pages || []) {
          lines.push('## ' + page.path + ' — ' + page.title, '', '```', page.content, '```', '');
        }
      }
      lines.push('Install signal: ' + signalUrlFor(rec));
      return lines.join('\n');
    },
  };
}

let timer = null;
function start(intervalMs) {
  if (timer) return timer;
  const every = intervalMs || 6 * 3600 * 1000;
  timer = setInterval(() => { runDue({}).catch(() => {}); }, every);
  if (timer.unref) timer.unref();
  return timer;
}

function status() {
  const state = loadState();
  const counts = {};
  for (const rec of Object.values(state.enrollments)) counts[rec.status] = (counts[rec.status] || 0) + 1;
  return {
    ok: true,
    protocol: PROTOCOL,
    serviceId: SERVICE_ID,
    priceUsd: PRICE_USD,
    billing: 'monthly',
    pagesPerCycle: PAGES_PER_CYCLE,
    enrollments: counts,
    provenanceRecords: readProvenance().length,
    inventsStatistics: false,
    measuresCitations: false,
  };
}

module.exports = {
  PROTOCOL, BILLING_PROTOCOL, SERVICE_ID, PRICE_USD, PAGES_PER_CYCLE, CYCLE_MS, CHECK_EVERY_MS,
  TERM_MS, RENEWAL_REMIND_MS, GRACE_MS,
  SUPPORTED, SIGNAL_PATH,
  normalizeDomain, enrollmentIdFor,
  buildPages, gatePage, auditFacts,
  enroll, enrollFromReceipt, cancel, rotateSignalToken,
  recordRenewalPayment, runBillingCycle, billingStatusAt, ensureBilling, renewalUrl,
  runDue, signalInstall, handleInstallSignalHttp,
  signalUrlFor, signalUrlForOrder,
  publicProvenance, verifyChain, readProvenance,
  status, start,
  _storeDir: storeDir,
};
