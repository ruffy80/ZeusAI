'use strict';

/**
 * RAGREFRESH/1.0 — Corpus ingestion, content-addressed refresh & honest
 * groundedness eval runner for RAG Chatbot Hosted (#1483).
 *
 * Modeled on CITRUN/1.0 and BRANDRUN/1.0:
 *   - Pure on require(): zero timers or background handles spawned on import.
 *   - MONBILL/1.0 prepaid-term machine from day one (30d term, T-7 reminder
 *     invoice, 7d grace, paused_unpaid refuses refresh and email).
 *   - COST-CAP/1.0 fail-closed per-subscriber budget check via ai-cost-ledger
 *     before every refresh/eval run (live priceUSD from instant-catalog.js).
 *   - Public HTTPS/HTTP URL intake only (anti-SSRF; no secrets, no local/LAN).
 *   - Content-addressed SHA-256 chunk snapshots + dated change manifest
 *     (added / removed / changed / unchanged).
 *   - Honest groundedness eval: never scores an uningested corpus
 *     (evalStatus: 'awaiting_first_ingestion', groundedRate: null).
 */

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const money = require('./money-services');

const PROTOCOL = 'RAGREFRESH/1.0';
const BILLING_PROTOCOL = 'MONBILL/1.0';
const DAY_MS = 24 * 3600 * 1000;
const WEEK_MS = 7 * DAY_MS;
const MONTH_MS = 30 * DAY_MS;
const TERM_MS = 30 * DAY_MS;
const RENEWAL_REMIND_MS = 7 * DAY_MS;
const GRACE_MS = 7 * DAY_MS;
const CHUNK_MAX_CHARS = 1200;
const MAX_FETCH_BYTES = 256 * 1024;
const DEFAULT_EST_RUN_USD = 0.01;
const PUBLIC_ORIGIN = (process.env.PUBLIC_APP_URL || 'https://zeusai.pro').replace(/\/+$/, '');

const SUPPORTED = Object.freeze([
  'instant-rag-hosted-starter',
  'instant-rag-hosted-growth',
  'instant-rag-hosted-scale',
]);

const TIER_LIMITS = Object.freeze({
  'instant-rag-hosted-starter': { cadenceMs: MONTH_MS, maxPages: 500, maxFetchPerTick: 25 },
  'instant-rag-hosted-growth': { cadenceMs: WEEK_MS, maxPages: 2500, maxFetchPerTick: 50 },
  'instant-rag-hosted-scale': { cadenceMs: DAY_MS, maxPages: 10000, maxFetchPerTick: 100 },
});

function storeDir() {
  return process.env.RAG_REFRESH_DIR
    ? path.resolve(process.env.RAG_REFRESH_DIR)
    : path.join(__dirname, '..', '..', 'data', 'rag-refresh');
}
function stateFile() { return path.join(storeDir(), 'enrollments.json'); }
function runsFile() { return path.join(storeDir(), 'runs.jsonl'); }
function snapshotsDir() { return path.join(storeDir(), 'snapshots'); }

function ensureDir(dir) {
  try { fs.mkdirSync(dir || storeDir(), { recursive: true }); } catch (_) { /* caller fails on write */ }
}

function sha256(str) {
  return crypto.createHash('sha256').update(String(str || ''), 'utf8').digest('hex');
}

function cadenceMsFor(serviceId) {
  const t = TIER_LIMITS[serviceId];
  return t ? t.cadenceMs : MONTH_MS;
}

function tierLimitsFor(serviceId) {
  return TIER_LIMITS[serviceId] || TIER_LIMITS['instant-rag-hosted-starter'];
}

function _isPrivateHost(hostname) {
  const h = String(hostname || '').toLowerCase().replace(/^\[|\]$/g, '');
  if (!h || h === 'localhost' || h.endsWith('.localhost') || h.endsWith('.local') || h.endsWith('.internal')) return true;
  if (h === '::1' || h.startsWith('fc') || h.startsWith('fd') || h.startsWith('fe80:')) return true;
  const m = h.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (m) {
    const a = Number(m[1]);
    const b = Number(m[2]);
    if (a === 10 || a === 127 || a === 0) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
  }
  return false;
}

function normalizePublicUrl(input) {
  const raw = String(input || '').trim();
  if (!raw) return '';
  let u;
  try { u = new URL(raw); } catch (_) { return ''; }
  if (u.protocol !== 'https:' && u.protocol !== 'http:') return '';
  if (u.username || u.password) return '';
  if (_isPrivateHost(u.hostname)) return '';
  u.hash = '';
  return u.toString();
}

function parseQuestions(raw, max) {
  const limit = Number(max) || 25;
  if (Array.isArray(raw)) {
    return raw.map((x) => String(x || '').trim()).filter(Boolean).slice(0, limit);
  }
  return String(raw || '')
    .split(/[\r\n,;]+/)
    .map((x) => x.trim())
    .filter(Boolean)
    .slice(0, limit);
}

function loadState() {
  try {
    const parsed = JSON.parse(fs.readFileSync(stateFile(), 'utf8'));
    if (parsed && typeof parsed === 'object' && Array.isArray(parsed.enrollments)) return parsed;
  } catch (_) { /* fresh state */ }
  return { protocol: PROTOCOL, enrollments: [] };
}

function saveState(state) {
  ensureDir();
  const tmp = stateFile() + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(state, null, 2) + '\n', 'utf8');
  fs.renameSync(tmp, stateFile());
}

function appendRun(row) {
  ensureDir();
  fs.appendFileSync(runsFile(), JSON.stringify(row) + '\n', 'utf8');
}

function snapshotFileFor(enrollmentIdValue) {
  const safe = String(enrollmentIdValue || '').replace(/[^a-zA-Z0-9_-]/g, '');
  return path.join(snapshotsDir(), safe + '.json');
}

function loadSnapshot(enrollmentIdValue) {
  try {
    const parsed = JSON.parse(fs.readFileSync(snapshotFileFor(enrollmentIdValue), 'utf8'));
    if (parsed && typeof parsed === 'object' && Array.isArray(parsed.chunks)) return parsed;
  } catch (_) { /* none yet */ }
  return null;
}

function saveSnapshot(enrollmentIdValue, snap) {
  ensureDir(snapshotsDir());
  const file = snapshotFileFor(enrollmentIdValue);
  const tmp = file + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(snap, null, 2) + '\n', 'utf8');
  fs.renameSync(tmp, file);
}

function enrollmentId(serviceId, orderId, corpusSource) {
  return 'rag_' + sha256(String(serviceId || '') + '|' + String(orderId || '') + '|' + String(corpusSource || '')).slice(0, 16);
}

/* ---------------- MONBILL/1.0 prepaid-term machine ---------------- */

function renewalUrl(rec) {
  return PUBLIC_ORIGIN + '/checkout/?plan=' + encodeURIComponent(rec.serviceId)
    + '&renew=' + encodeURIComponent(rec.enrollmentId);
}

function newBilling(orderId, nowMs) {
  const start = Number(nowMs) || Date.now();
  return {
    protocol: BILLING_PROTOCOL,
    status: 'active',
    paidThrough: new Date(start + TERM_MS).toISOString(),
    graceEndsAt: null,
    lastInvoiceAt: null,
    lastInvoiceFor: null,
    lastGraceNoticeAt: null,
    lastPausedAt: null,
    payments: [{
      orderId: String(orderId || ''),
      paidAt: new Date(start).toISOString(),
      periodStart: new Date(start).toISOString(),
      periodEnd: new Date(start + TERM_MS).toISOString(),
    }],
  };
}

function ensureBilling(rec, nowMs) {
  if (rec.billing && rec.billing.paidThrough) return rec.billing;
  const start = Date.parse(rec.enrolledAt || '') || (Number(nowMs) || Date.now());
  rec.billing = newBilling(rec.orderId, start);
  return rec.billing;
}

function billingStatusAt(rec, nowMs) {
  if (!rec || rec.status === 'cancelled') return 'cancelled';
  const b = rec.billing;
  if (!b || !b.paidThrough) return 'active';
  const now = Number(nowMs) || Date.now();
  const paidEnd = Date.parse(b.paidThrough);
  if (!Number.isFinite(paidEnd) || now <= paidEnd) return 'active';
  if (now <= paidEnd + GRACE_MS) return 'grace';
  return 'paused_unpaid';
}

function applyRenewalPayment(rec, payment) {
  const opts = payment || {};
  const now = Number(opts.nowMs) || Date.now();
  const b = ensureBilling(rec, now);
  const pid = String(opts.orderId || '');
  if (pid && b.payments.some((p) => p.orderId === pid)) return { applied: false, reason: 'duplicate_payment' };
  const paidEnd = Date.parse(b.paidThrough);
  const periodStart = Number.isFinite(paidEnd) && paidEnd > now ? paidEnd : now;
  const periodEnd = periodStart + TERM_MS;
  b.paidThrough = new Date(periodEnd).toISOString();
  b.status = 'active';
  b.graceEndsAt = null;
  b.lastInvoiceAt = null;
  b.lastInvoiceFor = null;
  b.lastGraceNoticeAt = null;
  b.lastPausedAt = null;
  b.payments.push({
    orderId: pid,
    paidAt: new Date(now).toISOString(),
    periodStart: new Date(periodStart).toISOString(),
    periodEnd: new Date(periodEnd).toISOString(),
  });
  return { applied: true, periodStart: new Date(periodStart).toISOString(), periodEnd: b.paidThrough };
}

function recordRenewalPayment(enrollmentIdValue, payment) {
  const state = loadState();
  const rec = state.enrollments.find((e) => e.enrollmentId === enrollmentIdValue);
  if (!rec || rec.status === 'cancelled') return null;
  const res = applyRenewalPayment(rec, payment);
  saveState(state);
  appendRun({
    protocol: PROTOCOL, kind: 'billing', event: 'renewal_payment',
    enrollmentId: rec.enrollmentId, serviceId: rec.serviceId,
    applied: res.applied, reason: res.reason || null,
    paidThrough: rec.billing.paidThrough,
    at: new Date((payment && payment.nowMs) || Date.now()).toISOString(),
  });
  return rec;
}

function billingEmailText(event, rec) {
  const b = rec.billing;
  const link = renewalUrl(rec);
  const paidDate = String(b.paidThrough || '').slice(0, 10);
  if (event === 'renewal_invoice') {
    return [
      'Your prepaid 30-day term for ' + rec.serviceId + ' (' + rec.corpusSource + ') ends on ' + paidDate + '.',
      'No auto-charge: pay manually to renew for another 30 days:',
      link,
      'A 7-day grace period follows term end; corpus refresh pauses if unpaid.',
    ].join('\n\n');
  }
  if (event === 'grace_started') {
    const graceEnd = new Date(Date.parse(b.paidThrough) + GRACE_MS).toISOString().slice(0, 10);
    return [
      'Your prepaid 30-day term for ' + rec.serviceId + ' ended on ' + paidDate + '. You are in the 7-day grace period through ' + graceEnd + '.',
      'Renew manually here to keep refreshes active:',
      link,
    ].join('\n\n');
  }
  return [
    'Your ' + rec.serviceId + ' enrollment (' + rec.corpusSource + ') is now paused_unpaid after the 7-day grace period.',
    'No further corpus refreshes or eval reports will run until renewed:',
    link,
  ].join('\n\n');
}

async function runBillingCycle(options) {
  const opts = options || {};
  const nowMs = Number(opts.nowMs) || Date.now();
  const deps = opts.deps || {};
  const state = loadState();
  const events = [];
  let changed = false;

  for (const rec of state.enrollments) {
    if (rec.status !== 'enrolled') continue;
    const b = ensureBilling(rec, nowMs);
    const paidEnd = Date.parse(b.paidThrough);
    if (!Number.isFinite(paidEnd)) continue;
    const phase = billingStatusAt(rec, nowMs);
    let event = null;
    if (phase === 'active' && (paidEnd - nowMs) <= RENEWAL_REMIND_MS && b.lastInvoiceFor !== b.paidThrough) {
      b.lastInvoiceAt = new Date(nowMs).toISOString();
      b.lastInvoiceFor = b.paidThrough;
      event = 'renewal_invoice';
    } else if (phase === 'grace' && b.status !== 'grace') {
      b.status = 'grace';
      b.graceEndsAt = new Date(paidEnd + GRACE_MS).toISOString();
      b.lastGraceNoticeAt = new Date(nowMs).toISOString();
      event = 'grace_started';
    } else if (phase === 'paused_unpaid' && b.status !== 'paused_unpaid') {
      b.status = 'paused_unpaid';
      b.lastPausedAt = new Date(nowMs).toISOString();
      event = 'paused_unpaid';
    }
    if (event) {
      changed = true;
      let mailStatus = 'skipped_no_email';
      if (rec.email && typeof deps.sendMail === 'function') {
        try {
          const mail = await deps.sendMail({
            to: rec.email,
            subject: 'ZeusAI RAG Hosted billing — ' + event.replace(/_/g, ' '),
            text: billingEmailText(event, rec),
          });
          mailStatus = mail && mail.ok ? 'sent' : (mail && mail.queued ? 'queued' : 'attempted');
        } catch (_) {
          mailStatus = 'error';
        }
      }
      const ev = {
        protocol: PROTOCOL, kind: 'billing', event,
        enrollmentId: rec.enrollmentId, serviceId: rec.serviceId,
        paidThrough: b.paidThrough, mail: mailStatus, at: new Date(nowMs).toISOString(),
      };
      events.push(ev);
      appendRun(ev);
    }
  }
  if (changed) saveState(state);
  return events;
}

/* ---------------- Enrollment ---------------- */

function enroll(input) {
  const opts = input || {};
  const serviceId = String(opts.serviceId || '').trim();
  if (!SUPPORTED.includes(serviceId)) return null;
  const orderId = String(opts.orderId || '').trim();
  if (!orderId) return null;
  const corpusSource = normalizePublicUrl(opts.corpusSource || opts.docsUrl);
  if (!corpusSource) return null;
  const nowMs = Number(opts.nowMs) || Date.now();
  const state = loadState();
  const id = enrollmentId(serviceId, orderId, corpusSource);

  const existing = state.enrollments.find((e) => e.enrollmentId === id);
  if (existing) return existing;

  // Renewal folding: matching live enrollment with same serviceId + corpusSource.
  const renewalOf = state.enrollments.find((e) =>
    e.status === 'enrolled' && e.serviceId === serviceId && e.corpusSource === corpusSource && e.orderId !== orderId
  );
  if (renewalOf) {
    const res = applyRenewalPayment(renewalOf, { orderId, nowMs });
    saveState(state);
    appendRun({
      protocol: PROTOCOL, kind: 'billing', event: 'renewal_payment',
      enrollmentId: renewalOf.enrollmentId, serviceId, orderId,
      applied: res.applied, paidThrough: renewalOf.billing.paidThrough,
      at: new Date(nowMs).toISOString(),
    });
    return renewalOf;
  }

  const record = {
    enrollmentId: id,
    serviceId,
    orderId,
    corpusSource,
    evalQuestions: parseQuestions(opts.evalQuestions, 25),
    email: String(opts.email || '').trim().toLowerCase(),
    status: 'enrolled',
    cadenceMs: cadenceMsFor(serviceId),
    billing: newBilling(orderId, nowMs),
    enrolledAt: new Date(nowMs).toISOString(),
    lastRunAt: null,
    nextRunAt: new Date(nowMs).toISOString(),
    runs: 0,
    lastSnapshotHash: null,
    lastEvalStatus: 'awaiting_first_ingestion',
    lastGroundedRate: null,
  };
  state.enrollments.push(record);
  saveState(state);
  return record;
}

function _extractFieldFromReceipt(receipt, key) {
  if (!receipt || typeof receipt !== 'object') return '';
  if (receipt[key]) return receipt[key];
  if (receipt.inputs && receipt.inputs[key]) return receipt.inputs[key];
  if (receipt.meta && receipt.meta[key]) return receipt.meta[key];
  return '';
}

function enrollFromReceipt(receipt, serviceId) {
  const sid = String(serviceId || (receipt && receipt.serviceId) || '').trim();
  if (!SUPPORTED.includes(sid)) return null;
  const orderId = String((receipt && (receipt.orderId || receipt.id)) || '').trim();
  const corpusSource = _extractFieldFromReceipt(receipt, 'corpusSource') || _extractFieldFromReceipt(receipt, 'docsUrl');
  const email = _extractFieldFromReceipt(receipt, 'email');
  const evalQuestions = _extractFieldFromReceipt(receipt, 'evalQuestions');
  return enroll({ serviceId: sid, orderId, corpusSource, email, evalQuestions });
}

function cancel(enrollmentIdValue) {
  const state = loadState();
  const rec = state.enrollments.find((e) => e.enrollmentId === enrollmentIdValue);
  if (!rec) return null;
  rec.status = 'cancelled';
  saveState(state);
  return rec;
}

function listEnrollments() { return loadState().enrollments; }

/* ---------------- Ingestion, chunking, diff & honest eval ---------------- */

function stripHtmlToText(html) {
  return String(html || '')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/\s+/g, ' ')
    .trim();
}

function extractSitemapUrls(xml, maxUrls) {
  const out = [];
  const re = /<loc>\s*([^<\s]+)\s*<\/loc>/gi;
  let m;
  const limit = Number(maxUrls) || 50;
  while ((m = re.exec(String(xml || ''))) !== null && out.length < limit) {
    const clean = normalizePublicUrl(m[1]);
    if (clean && !out.includes(clean)) out.push(clean);
  }
  return out;
}

function chunkText(url, text) {
  const clean = String(text || '').replace(/\s+/g, ' ').trim();
  if (!clean) return [];
  const chunks = [];
  for (let i = 0; i < clean.length; i += CHUNK_MAX_CHARS) {
    const body = clean.slice(i, i + CHUNK_MAX_CHARS).trim();
    if (!body) continue;
    const index = Math.floor(i / CHUNK_MAX_CHARS);
    chunks.push({
      id: sha256(url + '#' + index),
      url,
      index,
      hash: sha256(body),
      chars: body.length,
      text: body,
    });
  }
  return chunks;
}

function diffSnapshots(prevSnap, nextChunks) {
  const prevByKey = new Map();
  if (prevSnap && Array.isArray(prevSnap.chunks)) {
    for (const c of prevSnap.chunks) prevByKey.set(c.id || (c.url + '#' + c.index), c.hash);
  }
  const nextByKey = new Map();
  let added = 0;
  let changed = 0;
  let unchanged = 0;
  for (const c of nextChunks) {
    const k = c.id || (c.url + '#' + c.index);
    nextByKey.set(k, c.hash);
    if (!prevByKey.has(k)) added += 1;
    else if (prevByKey.get(k) !== c.hash) changed += 1;
    else unchanged += 1;
  }
  let removed = 0;
  for (const k of prevByKey.keys()) {
    if (!nextByKey.has(k)) removed += 1;
  }
  return { added, changed, removed, unchanged, totalChunks: nextChunks.length };
}

const STOPWORDS = new Set(['the', 'and', 'for', 'are', 'with', 'that', 'this', 'from', 'what', 'how', 'does', 'your', 'about', 'into', 'can', 'will', 'you']);

function _tokens(str) {
  return String(str || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !STOPWORDS.has(w));
}

/**
 * Honest groundedness eval: never scores an uningested corpus.
 * When chunks exist, matches each question against real ingested chunks by
 * lexical token overlap and cites exact chunk SHA-256 prefixes + source URLs.
 */
function evaluateQuestions(questions, chunks) {
  const qs = Array.isArray(questions) ? questions.filter(Boolean) : [];
  if (!Array.isArray(chunks) || chunks.length === 0) {
    return { status: 'awaiting_first_ingestion', groundedRate: null, evalRows: [] };
  }
  if (!qs.length) {
    return { status: 'no_eval_questions', groundedRate: null, evalRows: [] };
  }
  const evalRows = qs.map((question) => {
    const qTokens = Array.from(new Set(_tokens(question)));
    if (!qTokens.length) return { question, grounded: false, citations: [] };
    const scored = chunks
      .map((c) => {
        const cSet = new Set(_tokens(c.text));
        const hits = qTokens.filter((t) => cSet.has(t)).length;
        return { chunk: c, score: hits / qTokens.length, hits };
      })
      .filter((s) => s.hits > 0 && s.score >= 0.5)
      .sort((a, b) => b.score - a.score)
      .slice(0, 2);
    if (!scored.length) return { question, grounded: false, citations: [] };
    return {
      question,
      grounded: true,
      citations: scored.map((s) => s.chunk.url + '#sha256:' + s.chunk.hash.slice(0, 12)),
    };
  });
  const groundedCount = evalRows.filter((r) => r.grounded).length;
  return {
    status: 'evaluated',
    groundedRate: Math.round((groundedCount / evalRows.length) * 1000) / 10,
    evalRows,
  };
}

function defaultDeps() {
  return {
    fetchText: async (url) => {
      const fetchPublic = require('./audit-scan').fetchPublic;
      const res = await fetchPublic(url, { maxBytes: MAX_FETCH_BYTES, deadlineMs: 10000 });
      if (!res || !res.ok) return { ok: false, reason: 'fetch_failed', httpStatus: res ? res.status : null };
      return { ok: true, status: res.status, text: String(res.body || '') };
    },
    renderReport: (serviceId, lines, receipt, opts) => money.write(serviceId, lines, receipt, opts),
    sendMail: async ({ to, subject, text }) => {
      try {
        const tx = require('./transactional-email');
        if (tx && typeof tx.sendRaw === 'function') {
          return tx.sendRaw({ to, subject, text, type: 'rag_refresh_report', userId: String(to), orderId: 'rag-refresh' });
        }
      } catch (_) { /* fall through */ }
      const mailer = require('../../backend/email');
      return mailer.sendMail({ to, subject, text, type: 'rag_refresh_report', userId: String(to), orderId: 'rag-refresh' });
    },
  };
}

function resolveDeps(injected) {
  const d = Object.assign({}, injected || {});
  const need = ['fetchText', 'renderReport', 'sendMail'];
  if (need.some((k) => !d[k])) {
    const def = defaultDeps();
    for (const k of Object.keys(def)) if (!d[k]) d[k] = def[k];
  }
  return d;
}

function manifestSection(manifest, evalResult, ranAt) {
  const out = [
    '',
    '## Dated corpus change manifest (' + PROTOCOL + ', ' + ranAt.slice(0, 10) + ')',
    '',
    '- Snapshot hash: ' + (manifest.snapshotHash || 'none'),
    '- Pages fetched: ' + manifest.pagesFetched + ' · total chunks: ' + manifest.totalChunks,
    '- Added: ' + manifest.added + ' · changed: ' + manifest.changed + ' · removed: ' + manifest.removed + ' · unchanged: ' + manifest.unchanged,
    '- Eval status: ' + evalResult.status + (evalResult.groundedRate != null ? ' · grounded rate: ' + evalResult.groundedRate + '%' : ' (no score emitted before real corpus ingestion)'),
  ];
  return out.join('\n');
}

async function runDue(options) {
  const opts = options || {};
  const deps = resolveDeps(opts.deps);
  const nowMs = Number(opts.nowMs) || Date.now();
  try { await runBillingCycle({ nowMs, deps }); } catch (err) {
    console.warn('[rag-refresh] billing cycle failed:', err && err.message);
  }
  const state = loadState();
  const results = [];

  for (const rec of state.enrollments) {
    if (rec.status !== 'enrolled') continue;
    if (billingStatusAt(rec, nowMs) === 'paused_unpaid') continue; // unpaid past grace: never refresh
    const due = opts.force === true || !rec.nextRunAt || Date.parse(rec.nextRunAt) <= nowMs;
    if (!due) continue;

    const run = {
      protocol: PROTOCOL,
      enrollmentId: rec.enrollmentId,
      serviceId: rec.serviceId,
      orderId: rec.orderId,
      corpusSource: rec.corpusSource,
      ranAt: new Date(nowMs).toISOString(),
      ok: false,
    };

    // COST-CAP/1.0 fail-closed budget check before any ingestion/eval work.
    const estRunUsd = Number.isFinite(Number(opts.estRunUsd))
      ? Math.max(0, Number(opts.estRunUsd))
      : DEFAULT_EST_RUN_USD;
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
      run.error = 'cost_cap:guard_unavailable';
      run.mode = 'deterministic_only';
      results.push(run); appendRun(run);
      continue;
    }
    const budget = costGuard.checkSubscriberBudget({
      skuId: rec.serviceId,
      subscriberId: rec.enrollmentId,
      listPriceUsd,
      nextCallEstUsd: estRunUsd,
      billing: 'monthly',
      nowMs,
    }, deps.costGuardDeps || undefined);
    if (!budget || !budget.allowed) {
      run.error = 'cost_cap:' + ((budget && budget.reason) || 'cap_exceeded');
      run.mode = 'deterministic_only';
      run.budget = budget;
      results.push(run); appendRun(run);
      continue;
    }

    try {
      const limits = tierLimitsFor(rec.serviceId);
      const sourceFetch = await deps.fetchText(rec.corpusSource);
      if (!sourceFetch || sourceFetch.ok !== true) {
        run.error = 'corpus_fetch_failed:' + ((sourceFetch && sourceFetch.reason) || 'unknown');
        results.push(run); appendRun(run);
        continue;
      }

      const rawBody = String(sourceFetch.text || '');
      const isSitemap = /<urlset|<sitemapindex/i.test(rawBody) || /\.xml(\?|$)/i.test(rec.corpusSource);
      const chunks = [];
      let pagesFetched = 0;

      if (isSitemap) {
        const urls = extractSitemapUrls(rawBody, Math.min(limits.maxPages, limits.maxFetchPerTick));
        for (const u of urls) {
          const p = await deps.fetchText(u);
          if (!p || p.ok !== true) continue;
          pagesFetched += 1;
          chunks.push(...chunkText(u, stripHtmlToText(p.text)));
        }
      } else {
        pagesFetched = 1;
        chunks.push(...chunkText(rec.corpusSource, stripHtmlToText(rawBody)));
      }

      const prevSnap = loadSnapshot(rec.enrollmentId);
      const diff = diffSnapshots(prevSnap, chunks);
      const snapshotHash = chunks.length ? sha256(chunks.map((c) => c.id + ':' + c.hash).join('|')) : null;
      const manifest = {
        snapshotHash,
        pagesFetched,
        ...diff,
        capturedAt: run.ranAt,
      };

      const evalResult = typeof deps.evaluate === 'function'
        ? deps.evaluate(rec.evalQuestions, chunks)
        : evaluateQuestions(rec.evalQuestions, chunks);

      if (chunks.length > 0) {
        saveSnapshot(rec.enrollmentId, {
          protocol: PROTOCOL,
          enrollmentId: rec.enrollmentId,
          corpusSource: rec.corpusSource,
          snapshotHash,
          capturedAt: run.ranAt,
          chunks,
        });
      }

      const lines = [
        'corpusSource: ' + rec.corpusSource,
        rec.evalQuestions.length ? 'evalQuestions: ' + rec.evalQuestions.join(', ') : '',
      ].filter(Boolean);

      let report = deps.renderReport(rec.serviceId, lines, { id: rec.orderId, orderId: rec.orderId }, { evalRows: evalResult.evalRows });
      report += '\n' + manifestSection(manifest, evalResult, run.ranAt);
      run.manifest = manifest;
      run.evalStatus = evalResult.status;
      run.groundedRate = evalResult.groundedRate;
      run.reportChars = report.length;

      if (rec.email) {
        const mail = await deps.sendMail({
          to: rec.email,
          subject: 'ZeusAI RAG Hosted refresh — ' + run.ranAt.slice(0, 10),
          text: report,
        });
        run.email = mail && mail.ok ? 'sent' : (mail && mail.queued ? 'queued' : 'attempted');
      } else {
        run.email = 'skipped_no_email';
      }

      try {
        costGuard.recordSubscriberUsage({
          skuId: rec.serviceId,
          subscriberId: rec.enrollmentId,
          provider: 'ragrefresh-deterministic',
          model: 'none',
          tokens: 0,
          costUsd: estRunUsd,
          ts: nowMs,
        }, deps.costGuardDeps || undefined);
        run.costRecorded = true;
      } catch (_) {
        run.costRecorded = false;
      }

      rec.lastSnapshotHash = snapshotHash;
      rec.lastEvalStatus = evalResult.status;
      rec.lastGroundedRate = evalResult.groundedRate;
      run.ok = true;
    } catch (err) {
      run.error = String((err && err.message) || err).slice(0, 200);
    }

    results.push(run);
    appendRun(run);
    rec.lastRunAt = run.ranAt;
    rec.nextRunAt = new Date(nowMs + (rec.cadenceMs || cadenceMsFor(rec.serviceId))).toISOString();
    rec.runs = (rec.runs || 0) + 1;
  }

  saveState(state);
  return results;
}

let timer = null;
function start(intervalMs) {
  if (timer) return timer;
  const tick = () => { runDue({}).catch((e) => console.warn('[rag-refresh]', e && e.message)); };
  timer = setInterval(tick, Number(intervalMs || 6 * 3600 * 1000));
  if (timer.unref) timer.unref();
  return timer;
}

module.exports = {
  PROTOCOL,
  BILLING_PROTOCOL,
  SUPPORTED,
  TIER_LIMITS,
  DAY_MS,
  WEEK_MS,
  MONTH_MS,
  TERM_MS,
  RENEWAL_REMIND_MS,
  GRACE_MS,
  normalizePublicUrl,
  stripHtmlToText,
  extractSitemapUrls,
  chunkText,
  diffSnapshots,
  evaluateQuestions,
  cadenceMsFor,
  enroll,
  enrollFromReceipt,
  cancel,
  listEnrollments,
  loadSnapshot,
  runDue,
  start,
  recordRenewalPayment,
  runBillingCycle,
  billingStatusAt,
  ensureBilling,
  renewalUrl,
  _loadState: loadState,
};
