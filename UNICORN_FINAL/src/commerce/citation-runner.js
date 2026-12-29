'use strict';

/**
 * Citation Runner — CITRUN/1.0
 *
 * Automates the recurring collection for the AI Citation & Competitor
 * Monitor SKUs (instant-citation-monitor-starter / -growth / -scale),
 * which used to need an operator running queries by hand:
 *
 *   1. fresh dated 12-check scans of the buyer domain and every tracked
 *      competitor (autonomous-client-magnet, persisted audit store);
 *   2. the weekly citation report rendered by money-services (four-engine
 *      readiness xray + competitor duel, from those dated scans);
 *   3. public search-presence measurement: each tracked query is run
 *      against public web-search result pages (Bing, DuckDuckGo Lite —
 *      no API key, no paid source) and the runner records which of the
 *      tracked domains actually appear in the returned results.
 *
 * Honesty limits, enforced in code and in the report text:
 *   - Search-result presence is NOT an AI-engine citation. Whether
 *     ChatGPT / Perplexity / Claude actually cite the domain inside an
 *     AI answer remains "not measured" — that needs a partner AI-search
 *     API (owner cost decision, roadmap 2026-12-24 §3) and is never
 *     fabricated here.
 *   - If both public sources are unreachable/blocked, the run records
 *     presence as source_unavailable and reports it as not measured.
 *   - A failed scan is recorded with its reason; no report is emailed
 *     from a failed scan of the buyer's own domain.
 */

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const https = require('https');

const PROTOCOL = 'CITRUN/1.0';
const WEEK_MS = 7 * 24 * 3600 * 1000;
const money = require('./money-services');
const SUPPORTED = money.CITATION_TIERS;

function storeDir() {
  const dir = process.env.CITATION_RUNNER_DIR
    || (process.env.ZEUS_STATE_DIR ? path.join(process.env.ZEUS_STATE_DIR, 'citation-runner') : null)
    || (process.env.ACME_DATA_DIR ? path.join(process.env.ACME_DATA_DIR, '..', 'citation-runner') : null)
    || path.join(__dirname, '..', '..', 'data', 'citation-runner');
  try { fs.mkdirSync(dir, { recursive: true }); } catch (_) { /* surfaced on write */ }
  return dir;
}

function stateFile() { return path.join(storeDir(), 'enrollments.json'); }
function runsFile() { return path.join(storeDir(), 'runs.jsonl'); }

function normalizeDomain(raw) {
  const s = String(raw || '').trim().toLowerCase()
    .replace(/^https?:\/\//, '').split('/')[0].split('?')[0].split('#')[0];
  return /^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$/.test(s) ? s : '';
}

function enrollmentId(serviceId, orderId, domain) {
  return 'cit_' + crypto.createHash('sha256')
    .update(String(serviceId) + '|' + String(orderId) + '|' + String(domain))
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

function enroll(input) {
  const opts = input || {};
  const serviceId = String(opts.serviceId || '');
  const tier = SUPPORTED[serviceId];
  if (!tier) return null;
  const orderId = String(opts.orderId || opts.receiptId || '');
  if (!orderId) return null;
  const domain = normalizeDomain(opts.domain);
  if (!domain) return null;
  const id = enrollmentId(serviceId, orderId, domain);
  const state = loadState();
  const existing = state.enrollments.find((e) => e.enrollmentId === id);
  if (existing) {
    if (opts.email && !existing.email) existing.email = String(opts.email);
    if (Array.isArray(opts.queries) && opts.queries.length && !existing.queries.length) {
      existing.queries = opts.queries.slice(0, tier.queries);
    }
    if (Array.isArray(opts.competitors) && opts.competitors.length && !existing.competitors.length) {
      existing.competitors = opts.competitors.map(normalizeDomain).filter(Boolean).slice(0, tier.competitors);
    }
    saveState(state);
    return existing;
  }
  const now = new Date().toISOString();
  const record = {
    enrollmentId: id,
    serviceId,
    orderId,
    email: opts.email ? String(opts.email) : null,
    domain,
    queries: (Array.isArray(opts.queries) ? opts.queries : []).map((q) => String(q).slice(0, 160)).filter(Boolean).slice(0, tier.queries),
    competitors: (Array.isArray(opts.competitors) ? opts.competitors : []).map(normalizeDomain).filter(Boolean).slice(0, tier.competitors),
    cadenceMs: WEEK_MS,
    status: 'enrolled',
    enrolledAt: now,
    lastRunAt: null,
    nextRunAt: now,
    runs: 0,
  };
  state.enrollments.push(record);
  saveState(state);
  return record;
}

function splitList(raw) {
  if (Array.isArray(raw)) return raw;
  return String(raw || '').split(/[,\n;]+/).map((s) => s.trim()).filter(Boolean);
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
      domain: pick(['domain', 'url', 'website', 'site']),
      queries: splitList(pick(['trackedQueries', 'queries', 'topics'])),
      competitors: splitList(pick(['competitors', 'competitorDomains'])),
    });
  } catch (_) { return null; }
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

/* ---------------- public search presence ---------------- */

const ENGINE_HOSTS = new Set([
  'www.bing.com', 'bing.com', 'duckduckgo.com', 'lite.duckduckgo.com',
  'www.microsoft.com', 'microsoft.com', 'cc.bingj.com', 'r.bing.com',
]);

function hostOf(url) {
  try { return new URL(url).hostname.toLowerCase().replace(/^www\./, ''); } catch (_) { return ''; }
}

/** Extract ordered external result hosts from a search results page. */
function parseResultHosts(html) {
  const hosts = [];
  const re = /href="(https?:\/\/[^"#]+)"/gi;
  let m;
  while ((m = re.exec(String(html || ''))) !== null) {
    let url = m[1];
    // DuckDuckGo Lite wraps results in a uddg= redirect parameter.
    const uddg = /[?&]uddg=([^&]+)/.exec(url);
    if (uddg) { try { url = decodeURIComponent(uddg[1]); } catch (_) { /* keep raw */ } }
    const host = hostOf(url);
    if (!host || ENGINE_HOSTS.has(host)) continue;
    if (!hosts.includes(host)) hosts.push(host);
    if (hosts.length >= 40) break;
  }
  return hosts;
}

function fetchText(url, timeoutMs) {
  return new Promise((resolve) => {
    const req = https.get(url, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; ZeusAI-CitationRunner/1.0; +https://zeusai.pro)',
        Accept: 'text/html',
      },
      timeout: Number(timeoutMs || 12000),
    }, (res) => {
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
        res.resume();
        resolve({ ok: false, reason: 'redirect_' + res.statusCode });
        return;
      }
      if (res.statusCode !== 200) { res.resume(); resolve({ ok: false, reason: 'http_' + res.statusCode }); return; }
      const chunks = [];
      let size = 0;
      res.on('data', (c) => { size += c.length; if (size <= 512 * 1024) chunks.push(c); });
      res.on('end', () => resolve({ ok: true, text: Buffer.concat(chunks).toString('utf8') }));
    });
    req.on('timeout', () => { req.destroy(); resolve({ ok: false, reason: 'timeout' }); });
    req.on('error', (err) => resolve({ ok: false, reason: String(err && err.code || 'fetch_error') }));
  });
}

const SEARCH_SOURCES = [
  { id: 'bing', url: (q) => 'https://www.bing.com/search?q=' + encodeURIComponent(q) + '&count=20' },
  { id: 'duckduckgo-lite', url: (q) => 'https://lite.duckduckgo.com/lite/?q=' + encodeURIComponent(q) },
];

/**
 * Measure public search-result presence for one query: which tracked
 * domains appear in the results of the first reachable public source.
 * Returns {status:'measured', source, results:{domain:{present,rank}}}
 * or {status:'source_unavailable', attempts:[...]} — never invented.
 */
async function measurePresence(query, domains, deps) {
  const attempts = [];
  for (const source of SEARCH_SOURCES) {
    const fetched = deps && deps.fetchText
      ? await deps.fetchText(source.url(query))
      : await fetchText(source.url(query));
    if (!fetched || fetched.ok !== true) { attempts.push(source.id + ':' + ((fetched && fetched.reason) || 'failed')); continue; }
    const hosts = parseResultHosts(fetched.text);
    if (!hosts.length) { attempts.push(source.id + ':no_results_parsed'); continue; }
    const results = {};
    for (const d of domains) {
      const bare = d.replace(/^www\./, '');
      const idx = hosts.findIndex((h) => h === bare || h.endsWith('.' + bare));
      results[d] = idx >= 0 ? { present: true, rank: idx + 1 } : { present: false, rank: null };
    }
    return { status: 'measured', source: source.id, results };
  }
  return { status: 'source_unavailable', attempts };
}

function presenceSection(rec, presenceRows, measuredAt) {
  const out = [
    '',
    '## Public search presence (measured by CITRUN/1.0, ' + measuredAt.slice(0, 10) + ')',
    '',
    'Measured from public web-search result pages (Bing / DuckDuckGo Lite, no paid API): whether each tracked domain appears in the returned results for a tracked query. This is search-result presence, **not** an AI-answer citation — AI citations remain not measured (see the honesty note above).',
    '',
  ];
  if (!rec.queries.length) {
    out.push('No tracked queries were on the order, so no presence measurement ran this week.');
    return out.join('\n');
  }
  for (const row of presenceRows) {
    if (row.presence.status !== 'measured') {
      out.push('- "' + row.query + '" — presence **not measured** this run (public sources unavailable: ' + (row.presence.attempts || []).join(', ') + '). Nothing is estimated.');
      continue;
    }
    const parts = Object.keys(row.presence.results).map((d) => {
      const r = row.presence.results[d];
      return d + (r.present ? ' present (#' + r.rank + ')' : ' absent');
    });
    out.push('- "' + row.query + '" via ' + row.presence.source + ': ' + parts.join(' · '));
  }
  return out.join('\n');
}

function defaultDeps() {
  const magnet = require('../../backend/modules/autonomous-client-magnet');
  return {
    getAudit: (domain) => magnet.getPersistedAudit(domain),
    scan: async (domain) => magnet.runProofBeforePayTeaser('https://' + domain),
    fetchText: (url) => fetchText(url),
    renderReport: (serviceId, lines, receipt, opts) => money.write(serviceId, lines, receipt, opts),
    sendMail: async ({ to, subject, text }) => {
      try {
        const tx = require('./transactional-email');
        if (tx && typeof tx.sendRaw === 'function') {
          return tx.sendRaw({ to, subject, text, type: 'citation_report', userId: String(to), orderId: 'citation-runner' });
        }
      } catch (_) { /* fall through */ }
      const mailer = require('../../backend/email');
      return mailer.sendMail({ to, subject, text, type: 'citation_report', userId: String(to), orderId: 'citation-runner' });
    },
  };
}

function resolveDeps(injected) {
  const d = Object.assign({}, injected || {});
  const need = ['getAudit', 'scan', 'renderReport', 'sendMail'];
  if (need.some((k) => !d[k])) {
    const def = defaultDeps();
    for (const k of Object.keys(def)) if (!d[k]) d[k] = def[k];
  }
  return d;
}

function linesFor(rec) {
  return [
    'domain: ' + rec.domain,
    rec.queries.length ? 'trackedQueries: ' + rec.queries.join(', ') : '',
    rec.competitors.length ? 'competitors: ' + rec.competitors.join(', ') : '',
  ].filter(Boolean);
}

/**
 * Run every due citation enrollment: fresh scans for the domain and its
 * competitors, the money-services weekly report from those dated scans,
 * public search-presence measurement per tracked query, email delivery.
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
    const run = {
      enrollmentId: rec.enrollmentId, serviceId: rec.serviceId, orderId: rec.orderId,
      domain: rec.domain, ranAt: new Date(nowMs).toISOString(), ok: false,
    };
    try {
      const scan = await deps.scan(rec.domain);
      if (!scan || scan.ok !== true) {
        run.error = 'scan_failed:' + ((scan && (scan.error || scan.reason)) || 'unknown');
        results.push(run); appendRun(run);
        continue;
      }
      const audits = {};
      audits[rec.domain] = deps.getAudit(rec.domain) || scan;
      run.competitorScans = {};
      for (const comp of rec.competitors) {
        const cs = await deps.scan(comp);
        if (cs && cs.ok === true) {
          audits[comp] = deps.getAudit(comp) || cs;
          run.competitorScans[comp] = 'scanned';
        } else {
          run.competitorScans[comp] = 'scan_failed:' + ((cs && (cs.error || cs.reason)) || 'unknown');
        }
      }
      const presenceRows = [];
      const tracked = [rec.domain].concat(rec.competitors);
      for (const q of rec.queries) {
        presenceRows.push({ query: q, presence: await measurePresence(q, tracked, deps) });
      }
      run.presence = presenceRows.map((r) => ({
        query: r.query, status: r.presence.status, source: r.presence.source || null,
      }));
      let report = deps.renderReport(rec.serviceId, linesFor(rec), { id: rec.orderId, orderId: rec.orderId }, { audits });
      report += '\n' + presenceSection(rec, presenceRows, run.ranAt);
      run.reportChars = report.length;
      if (rec.email) {
        const mail = await deps.sendMail({
          to: rec.email,
          subject: 'ZeusAI citation monitor — ' + rec.domain + ' — ' + run.ranAt.slice(0, 10),
          text: report,
        });
        run.email = mail && mail.ok ? 'sent' : (mail && mail.queued ? 'queued' : 'attempted');
      } else {
        run.email = 'skipped_no_email';
      }
      run.ok = true;
    } catch (err) {
      run.error = String(err && err.message || err).slice(0, 200);
    }
    results.push(run); appendRun(run);
    rec.lastRunAt = new Date(nowMs).toISOString();
    rec.nextRunAt = new Date(nowMs + (rec.cadenceMs || WEEK_MS)).toISOString();
    rec.runs = (rec.runs || 0) + 1;
  }
  saveState(state);
  return results;
}

let timer = null;
function start(intervalMs) {
  if (timer) return timer;
  const tick = () => { runDue({}).catch((e) => console.warn('[citation-runner]', e && e.message)); };
  timer = setInterval(tick, Number(intervalMs || 6 * 3600 * 1000));
  if (timer.unref) timer.unref();
  return timer;
}

const sampler = require('../../backend/lib/repeated-citation-sampler');

function summarizePresenceSamples(samples, opts) {
  return sampler.summarizeSamples(samples, opts);
}

function comparePresenceDistributions(beforeSamples, afterSamples, opts) {
  return sampler.compareDistributions(beforeSamples, afterSamples, opts);
}

module.exports = {
  PROTOCOL, SUPPORTED, WEEK_MS,
  enroll, enrollFromReceipt, cancel, listEnrollments, runDue, start,
  measurePresence, parseResultHosts, presenceSection, normalizeDomain,
  summarizePresenceSamples, comparePresenceDistributions, _loadState: loadState,
};
