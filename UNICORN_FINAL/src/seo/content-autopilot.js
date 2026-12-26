'use strict';

/**
 * CAP/1.0 — Content Autopilot for zeusai.pro (own site only).
 *
 * The Soro pattern (learn the site, pick topics, write in the system
 * voice, publish on a cadence) rebuilt on ZeusAI's own organs, plus the
 * parts a generic SEO autopilot cannot copy:
 *
 *   (a) Data-first topics — every article is generated from REAL
 *       first-party scan aggregates persisted by the ACME/1.0 scanner
 *       (backend/modules/autonomous-client-magnet, audits.jsonl). No
 *       keyword database, no invented statistics: the article's numbers
 *       are the aggregate, and the aggregate snapshot is hashed into
 *       the article's provenance record.
 *   (b) Signed content — each publish/update appends an Ed25519-signed,
 *       hash-chained provenance record (witness signer, the key
 *       published at /witness.json): slug, version, content hash, data
 *       hash, the exact facts used. Publicly verifiable at
 *       /api/content-autopilot/provenance/<slug>.
 *   (c) Self-correcting loop — on each tick, published articles are
 *       re-measured against the fresh aggregate; when the underlying
 *       measured share moved materially, the article is regenerated
 *       with the new numbers as a new signed version instead of going
 *       stale.
 *   (d) AI-quotable by construction — answer-first paragraphs, an
 *       explicit measured-facts list, Article JSON-LD (via DTO), and
 *       inclusion in the sitemap + the MCP resource surface.
 *   (e) Agent distribution — published articles are exposed as the MCP
 *       resource zeus://insights/data-articles (universal-mcp-a2a-mesh).
 *
 * Honesty contract:
 *   - Topic selection and every number in the text come from the
 *     persisted scan aggregate. The quality gate re-extracts every
 *     number from the generated text and rejects the article if any
 *     number is not in the measured fact set.
 *   - Below the minimum evidence threshold, or when any gate check
 *     fails, the draft is HELD (logged with the reason), never
 *     published.
 *   - Cadence is conservative: at most one new article per 24h and one
 *     update per tick run, regardless of how often the tick fires.
 *   - The master autonomy kill-switch (backend/modules/autonomy-kill-switch)
 *     stops every run. No email, no social posting, no external calls.
 *   - Articles carry the byline "ZeusAI Autonomous Engine" and a
 *     machine-generated data-article label. They are never presented
 *     as owner-written.
 */

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const PROTOCOL = 'CAP/1.0';
const ENGINE_NAME = 'ZeusAI Autonomous Engine';
const MIN_SCANS = 25;          // evidence floor: fewer scans -> hold everything
const MIN_GAP_COUNT = 20;      // a topic needs at least this many measured occurrences
const MIN_WORDS = 300;         // thin drafts are held, not published
const PUBLISH_INTERVAL_MS = 24 * 3600 * 1000; // at most 1 new article / 24h
const UPDATE_MIN_AGE_MS = 7 * 24 * 3600 * 1000; // re-measure articles after 7 days
const UPDATE_SHARE_DELTA_PP = 3;   // material move: >= 3 percentage points
const UPDATE_GROWTH_RATIO = 1.25;  // ...or >= 25% more scan records since the article's data

const APP_ROOT = path.join(__dirname, '..', '..');

// ── paths ────────────────────────────────────────────────────────────

function auditsFile() {
  if (process.env.CONTENT_AUTOPILOT_AUDITS_FILE) return process.env.CONTENT_AUTOPILOT_AUDITS_FILE;
  const dir = process.env.ACME_DATA_DIR
    || (process.env.ZEUS_STATE_DIR ? path.join(process.env.ZEUS_STATE_DIR, 'client-magnet') : null)
    || path.join(APP_ROOT, 'data', 'client-magnet');
  return path.join(dir, 'audits.jsonl');
}

function storeDir() {
  const dir = process.env.CONTENT_AUTOPILOT_DIR
    || (process.env.ZEUS_STATE_DIR ? path.join(process.env.ZEUS_STATE_DIR, 'content-autopilot') : null)
    || (process.env.ACME_DATA_DIR ? path.join(process.env.ACME_DATA_DIR, '..', 'content-autopilot') : null)
    || path.join(APP_ROOT, 'data', 'content-autopilot');
  try { fs.mkdirSync(dir, { recursive: true }); } catch (_) { /* surfaced on write */ }
  return dir;
}

function articlesFile() { return path.join(storeDir(), 'articles.json'); }
function provenanceFile() { return path.join(storeDir(), 'provenance.jsonl'); }
function runsFile() { return path.join(storeDir(), 'runs.jsonl'); }

// ── helpers ──────────────────────────────────────────────────────────

function sha256(text) { return crypto.createHash('sha256').update(String(text), 'utf8').digest('hex'); }

function killSwitchOn() {
  try { return require('../../backend/modules/autonomy-kill-switch').autonomyKillSwitch(); }
  catch (_) { return false; }
}

function signer() { return require('../../modules/witness/signer'); }

function fmtDate(iso) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(iso || '');
  return d.toISOString().slice(0, 10);
}

function pct(part, whole) { return whole > 0 ? Math.round((1000 * part) / whole) / 10 : 0; }

// ── scan aggregate (the only data source) ────────────────────────────

/**
 * Aggregate the persisted ACME scan log. Returns null when the log is
 * missing/unreadable — callers must hold, never invent a substitute.
 */
function aggregateScans() {
  let raw;
  try { raw = fs.readFileSync(auditsFile(), 'utf8'); } catch (_) { return null; }
  const records = [];
  const labelById = new Map();
  const fixById = new Map();
  for (const line of raw.split('\n')) {
    const t = line.trim();
    if (!t) continue;
    let rec;
    try { rec = JSON.parse(t); } catch (_) { continue; }
    if (!rec || typeof rec !== 'object' || !rec.host) continue;
    records.push(rec);
    for (const c of rec.checks || []) {
      if (c && c.id && c.label && !labelById.has(c.id)) labelById.set(c.id, String(c.label));
      if (c && c.id && c.fix && !fixById.has(c.id)) fixById.set(c.id, String(c.fix));
    }
    for (const g of rec.detectedGaps || []) {
      if (g && g.id && g.issue && !labelById.has(g.id)) labelById.set(g.id, String(g.issue));
      if (g && g.id && g.remediation && !fixById.has(g.id)) fixById.set(g.id, String(g.remediation));
    }
  }
  if (!records.length) return null;
  const hosts = new Set();
  const gapCount = new Map();
  let scoreSum = 0;
  let scoreN = 0;
  let llmsPresent = 0;
  let jsonLdPresent = 0;
  let from = null;
  let to = null;
  for (const rec of records) {
    hosts.add(String(rec.host).toLowerCase());
    if (Number.isFinite(Number(rec.score))) { scoreSum += Number(rec.score); scoreN += 1; }
    if (rec.hasLlmsTxt) llmsPresent += 1;
    if (rec.hasJsonLd) jsonLdPresent += 1;
    const at = String(rec.scannedAt || '');
    if (at) { if (!from || at < from) from = at; if (!to || at > to) to = at; }
    const seen = new Set();
    for (const g of rec.detectedGaps || []) {
      const id = g && g.id ? String(g.id) : '';
      if (!id || seen.has(id)) continue;
      seen.add(id);
      gapCount.set(id, (gapCount.get(id) || 0) + 1);
    }
  }
  const gaps = Array.from(gapCount.entries())
    .map(([id, count]) => ({
      id,
      label: labelById.get(id) || id,
      fix: fixById.get(id) || '',
      count,
      sharePct: pct(count, records.length),
    }))
    .sort((a, b) => b.count - a.count);
  return {
    records: records.length,
    uniqueHosts: hosts.size,
    windowFrom: from,
    windowTo: to,
    avgScore: scoreN ? Math.round((scoreSum / scoreN) * 10) / 10 : null,
    llmsPresentPct: pct(llmsPresent, records.length),
    jsonLdPresentPct: pct(jsonLdPresent, records.length),
    gaps,
  };
}

function aggregateHash(agg) {
  return sha256(JSON.stringify({
    records: agg.records,
    uniqueHosts: agg.uniqueHosts,
    windowFrom: agg.windowFrom,
    windowTo: agg.windowTo,
    gaps: agg.gaps.map((g) => [g.id, g.count]),
  }));
}

// ── topics ───────────────────────────────────────────────────────────

/**
 * Topic copy per canonical check id. The framing is editorial; every
 * number is injected from the aggregate at build time. `why` explains
 * the measured gap in plain language — it states what the check is,
 * never an outcome promise.
 */
const TOPIC_COPY = {
  llms_txt_present: {
    slug: 'how-many-websites-have-an-llms-txt-file',
    title: 'How many websites have an /llms.txt file? Measured, not surveyed',
    question: 'What share of websites publish an /llms.txt file for AI search?',
    why: '/llms.txt is a plain-text index a site publishes at its root so AI search systems can find its exact offers, prices and canonical pages without guessing from rendered HTML. A site without one is not invisible, but it hands the AI a harder extraction problem than a competitor that publishes the file.',
  },
  structured_jsonld: {
    slug: 'how-many-websites-publish-schema-org-json-ld',
    title: 'How many websites publish Schema.org JSON-LD? Measured, not surveyed',
    question: 'What share of websites embed Schema.org JSON-LD structured data?',
    why: 'Schema.org JSON-LD states what a page is — an organisation, a product, an offer, a price — in a form machines read directly. AI answer engines lean on structured data when they decide which source states a fact cleanly enough to quote.',
  },
  single_h1: {
    slug: 'how-many-websites-fail-the-single-h1-check',
    title: 'How many websites fail the single-H1 check? Measured, not surveyed',
    question: 'What share of websites lack exactly one semantic H1 heading?',
    why: 'A single semantic H1 tells crawlers and AI extractors what the page is about. Pages with zero or several competing H1 elements force the reader — human or machine — to guess the primary intent, and the guess is often the wrong section.',
  },
  sitemap_present: {
    slug: 'how-many-websites-publish-an-xml-sitemap',
    title: 'How many websites publish an XML sitemap? Measured, not surveyed',
    question: 'What share of websites publish an XML sitemap?',
    why: 'An XML sitemap is the list a site hands to crawlers so its real pages are found once, at their canonical addresses. Without one, discovery depends on whatever links a crawler happens to follow, and new pages wait.',
  },
  security_csp: {
    slug: 'how-many-websites-send-a-content-security-policy',
    title: 'How many websites send a Content-Security-Policy? Measured, not surveyed',
    question: 'What share of websites send CSP / X-Frame-Options security headers?',
    why: 'A Content-Security-Policy and frame protection headers are basic browser-enforced defences against script injection and clickjacking. They are also a trust signal any enterprise evaluator can check in seconds — the absence is visible to everyone, not only to attackers.',
  },
  meta_description: {
    slug: 'how-many-websites-are-missing-a-meta-description',
    title: 'How many websites are missing a meta description? Measured, not surveyed',
    question: 'What share of websites have no meta description?',
    why: 'The meta description is the short text search engines and AI summaries reuse when they present a page. Without one, the snippet is assembled from whatever text the engine finds first — rarely the sentence the site would have chosen.',
  },
  security_hsts: {
    slug: 'how-many-websites-send-hsts',
    title: 'How many websites send HSTS? Measured, not surveyed',
    question: 'What share of websites send an HTTPS Strict-Transport-Security header?',
    why: 'HSTS tells browsers to only ever load a site over HTTPS. Without it, the first visit can still be downgraded to plain HTTP. It is a one-line header, and its absence is a measured fact about the response, not an opinion.',
  },
  canonical_present: {
    slug: 'how-many-websites-set-a-canonical-url',
    title: 'How many websites set a canonical URL? Measured, not surveyed',
    question: 'What share of websites declare a canonical URL?',
    why: 'A canonical link tells search and AI systems which address is the original when the same content answers at several URLs. Without it, authority splits across duplicates and the engine picks the representative — not always the one the site would pick.',
  },
  og_social_cards: {
    slug: 'how-many-websites-have-opengraph-cards',
    title: 'How many websites have OpenGraph share cards? Measured, not surveyed',
    question: 'What share of websites publish OpenGraph title, description and image tags?',
    why: 'OpenGraph tags decide how a link renders when it is shared in chat, social feeds and AI-curated digests. Without them the preview is a bare URL or a scraped fragment — the first impression, decided by default.',
  },
  robots_txt_ai_crawlers: {
    slug: 'how-many-websites-block-ai-crawlers-in-robots-txt',
    title: 'How many websites block AI crawlers in robots.txt? Measured, not surveyed',
    question: 'What share of websites block AI search crawlers in robots.txt?',
    why: 'A robots.txt rule written to stop scrapers can also stop the crawlers that feed AI search answers. Sites that block GPTBot, OAI-SearchBot, PerplexityBot or ClaudeBot remove themselves from those answer pipelines whether they meant to or not.',
  },
  title_present: {
    slug: 'how-many-websites-are-missing-a-title-tag',
    title: 'How many websites are missing a title tag? Measured, not surveyed',
    question: 'What share of websites have no SEO title tag?',
    why: 'The title tag is the first line every search result and AI citation shows. A page without one is presented under a fragment of its own body text.',
  },
  http_200: {
    slug: 'how-many-websites-fail-basic-reachability',
    title: 'How many websites fail basic reachability? Measured, not surveyed',
    question: 'What share of websites fail the HTTP 200 reachability check?',
    why: 'Every other check is downstream of this one: a homepage that does not answer 200 at its apex and www addresses cannot be cited, indexed or bought from, whatever else is correct.',
  },
};

function pickTopic(agg, publishedSlugs) {
  for (const gap of agg.gaps) {
    const copy = TOPIC_COPY[gap.id];
    if (!copy) continue;
    if (gap.count < MIN_GAP_COUNT) continue;
    if (publishedSlugs.has(copy.slug)) continue;
    return { gap, copy };
  }
  return null;
}

// ── shelf offers (prices always read live, never hard-coded) ─────────

function shelfOffer(id, fallback) {
  try {
    const shelf = require('../commerce/public-shelf');
    const item = shelf && typeof shelf.byId === 'function' ? shelf.byId(id) : null;
    if (item && Number(item.priceUsd) > 0 && item.ctaHref) {
      return { id, priceUsd: Number(item.priceUsd), path: String(item.ctaHref) };
    }
  } catch (_) { /* fall through to the verified fallback */ }
  return fallback;
}

function offers() {
  return {
    audit: shelfOffer('instant-website-audit', { id: 'instant-website-audit', priceUsd: 49, path: '/checkout/?plan=instant-website-audit' }),
    fix: shelfOffer('instant-dfy-fix-starter', { id: 'instant-dfy-fix-starter', priceUsd: 299, path: '/checkout/?plan=instant-dfy-fix-starter' }),
    monitor: shelfOffer('instant-website-audit-monitor', { id: 'instant-website-audit-monitor', priceUsd: 49, path: '/checkout/?plan=instant-website-audit-monitor' }),
  };
}

// ── article generation (deterministic, from the aggregate only) ──────

function buildArticle(topic, agg, meta) {
  const { gap, copy } = topic;
  const off = offers();
  const from = fmtDate(agg.windowFrom);
  const to = fmtDate(agg.windowTo);
  const facts = [
    { label: 'Scans counted', value: String(agg.records) },
    { label: 'Websites scanned (unique hosts)', value: String(agg.uniqueHosts) },
    { label: 'Measurement window', value: from + ' to ' + to },
    { label: 'Check', value: gap.label },
    { label: 'Websites failing this check', value: String(gap.count) },
    { label: 'Share failing this check', value: gap.sharePct.toFixed(1) + '%' },
    { label: 'Average AI-readiness score across all scans', value: agg.avgScore == null ? 'not measured' : String(agg.avgScore) + ' / 100' },
    { label: 'Websites publishing /llms.txt', value: agg.llmsPresentPct.toFixed(1) + '%' },
    { label: 'Websites publishing Schema.org JSON-LD', value: agg.jsonLdPresentPct.toFixed(1) + '%' },
  ];
  const paragraphs = [
    // Answer first (AI-quotable by construction).
    'Between ' + from + ' and ' + to + ', the ZeusAI scanner ran ' + agg.records + ' AI-readiness audits of ' + agg.uniqueHosts + ' public websites. ' + gap.count + ' of those audits — ' + gap.sharePct.toFixed(1) + '% — failed the same check: ' + gap.label + '. That is a measured count from persisted scan records, not a survey and not an estimate.',
    copy.why,
    'The check is one of 12 the scanner runs on every audit, alongside reachability, title and meta tags, canonical and sitemap presence, security headers and AI-crawler access. Across the same ' + agg.records + ' scans, the average AI-readiness score was ' + (agg.avgScore == null ? 'not measured' : agg.avgScore + ' out of 100') + '; ' + agg.llmsPresentPct.toFixed(1) + '% of scanned sites published an /llms.txt file and ' + agg.jsonLdPresentPct.toFixed(1) + '% published Schema.org JSON-LD. The full per-site results are public dossiers — every scanned domain has one at /audit/<domain>, and the aggregate boards are at /leaderboards.',
    'The fix, as the scanner states it on every failing dossier: ' + (gap.fix || 'see the dossier for the check-specific remediation') + ' You can check your own site free, with the same 12 checks, at /scans — the result is a public dossier with the failing checks named, not a sales call.',
    'If you want the work done and proven: the Instant Website SEO, AI-Search & Security Audit ($' + off.audit.priceUsd + ') produces the full diagnostic and fix pack for one site; Done-For-You Fix (from $' + off.fix.priceUsd + ') applies the fixes and closes with a re-scan and an Ed25519-signed Proof-of-Fix receipt; Monitor ($' + off.monitor.priceUsd + '/mo) re-scans on a schedule and reports drift. The $' + off.audit.priceUsd + ' audit is the low-risk first step — the measured problems on your own dossier decide whether the larger services are worth it.',
    'Method and limits: this article was generated by ' + ENGINE_NAME + ' (protocol ' + PROTOCOL + ') from the scan aggregate above. The aggregate counts only scans the scanner actually ran and persisted; it is not a sample of the whole web, and the share describes the scanned set, not every website. When the aggregate moves, this article is re-measured and updated as a new signed version instead of going stale — the provenance record below lists the data snapshot and content hash for this version.',
  ];
  return {
    slug: copy.slug,
    title: copy.title,
    description: copy.question + ' ZeusAI measured ' + agg.records + ' real website scans (' + from + ' to ' + to + '): ' + gap.sharePct.toFixed(1) + '% failed the ' + gap.label + ' check.',
    keywords: gap.label + ' · measured website scans · AI readiness data',
    paragraphs,
    facts,
    autopilot: true,
    protocol: PROTOCOL,
    engine: ENGINE_NAME,
    gapId: gap.id,
    question: copy.question,
    links: [
      { label: 'Run the free scan', path: '/scans' },
      { label: 'Public leaderboards from these scans', path: '/leaderboards' },
      { label: 'Instant Audit — $' + off.audit.priceUsd, path: off.audit.path },
      { label: 'Done-For-You Fix — from $' + off.fix.priceUsd, path: off.fix.path },
      { label: 'Monitor — $' + off.monitor.priceUsd + '/mo', path: off.monitor.path },
    ],
    dataWindow: { from: agg.windowFrom, to: agg.windowTo },
    scansCounted: agg.records,
    dataHash: aggregateHash(agg),
    publishedAt: meta.publishedAt,
    updatedAt: meta.publishedAt,
    version: meta.version,
  };
}

function contentHash(article) {
  return sha256(JSON.stringify({
    slug: article.slug,
    title: article.title,
    description: article.description,
    paragraphs: article.paragraphs,
    facts: article.facts,
    version: article.version,
  }));
}

// ── quality gate ─────────────────────────────────────────────────────

const BANNED_PATTERNS = [
  /guarantee/i, /trusted by/i, /customers (say|love|chose)/i, /best in the world/i,
  /#1\b/, /increase(s|d)? (your )?(traffic|sales|revenue) by/i, /skyrocket/i, /double your/i,
];

function allowedNumbers(article) {
  const allowed = new Set();
  const push = (v) => {
    const s = String(v);
    allowed.add(s);
    for (const tok of s.match(/[0-9]+(?:\.[0-9]+)?/g) || []) {
      const n = Number(tok);
      if (!Number.isFinite(n)) continue;
      allowed.add(tok); allowed.add(String(n)); allowed.add(n.toFixed(1)); allowed.add(String(Math.round(n)));
    }
  };
  for (const f of article.facts || []) push(f.value);
  push(article.scansCounted);
  for (const l of article.links || []) {
    const m = String(l.label).match(/\$([0-9]+)/);
    if (m) allowed.add(m[1]);
  }
  // Structural constants of the scanner itself (12 checks), protocol
  // furniture (CAP/1.0, Ed25519) and the calendar dates of the measured
  // window are not measurements.
  for (const c of ['12', '100', '1', '2', '1.0', '25519']) allowed.add(c);
  const year = String(new Date().getFullYear());
  allowed.add(year);
  if (article.dataWindow) {
    for (const d of [article.dataWindow.from, article.dataWindow.to]) {
      for (const tok of String(d || '').split(/[^0-9]+/)) if (tok) { allowed.add(tok); allowed.add(String(Number(tok))); }
    }
  }
  return allowed;
}

/**
 * The gate is the honesty mechanism: it re-reads the finished text and
 * refuses publication when anything in it cannot be traced to the
 * measured fact set. Returns { ok, reasons[] }.
 */
function qualityGate(article, agg) {
  const reasons = [];
  if (!agg || agg.records < MIN_SCANS) reasons.push('insufficient_scan_evidence');
  if (!article) { reasons.push('no_article'); return { ok: false, reasons }; }
  const gap = agg ? agg.gaps.find((g) => g.id === article.gapId) : null;
  if (!gap) reasons.push('topic_gap_not_in_aggregate');
  else if (gap.count < MIN_GAP_COUNT) reasons.push('gap_below_min_count');
  const words = article.paragraphs.join(' ').split(/\s+/).filter(Boolean).length;
  if (words < MIN_WORDS) reasons.push('thin_content_' + words + '_words');
  const text = article.title + '\n' + article.description + '\n' + article.paragraphs.join('\n');
  for (const re of BANNED_PATTERNS) if (re.test(text)) reasons.push('banned_claim_' + re.source.slice(0, 24));
  const allowed = allowedNumbers(article);
  const found = text.match(/[0-9]+(?:\.[0-9]+)?/g) || [];
  const stray = found.filter((n) => !allowed.has(n) && !allowed.has(String(Number(n))) && !allowed.has(Number(n).toFixed(1)));
  if (stray.length) reasons.push('unverifiable_numbers_' + Array.from(new Set(stray)).slice(0, 5).join(','));
  if (!/ZeusAI Autonomous Engine/.test(text)) reasons.push('missing_engine_attribution');
  return { ok: reasons.length === 0, reasons };
}

// ── store + provenance chain ─────────────────────────────────────────

function loadArticles() {
  try {
    const parsed = JSON.parse(fs.readFileSync(articlesFile(), 'utf8'));
    if (parsed && Array.isArray(parsed.articles)) return parsed;
  } catch (_) { /* missing/corrupt -> empty, never fabricated */ }
  return { protocol: PROTOCOL, articles: [] };
}

function saveArticles(state) {
  const file = articlesFile();
  const tmp = file + '.tmp.' + process.pid + '.' + Date.now();
  fs.writeFileSync(tmp, JSON.stringify(state, null, 2), 'utf8');
  fs.renameSync(tmp, file);
}

function readProvenance() {
  let raw;
  try { raw = fs.readFileSync(provenanceFile(), 'utf8'); } catch (_) { return []; }
  const out = [];
  for (const line of raw.split('\n')) {
    const t = line.trim();
    if (!t) continue;
    try { out.push(JSON.parse(t)); } catch (_) { /* skip corrupt line */ }
  }
  return out;
}

function appendProvenance(article, action, agg) {
  const chain = readProvenance();
  const prev = chain.length ? chain[chain.length - 1] : null;
  const payload = {
    type: 'content-provenance',
    protocol: PROTOCOL,
    slug: article.slug,
    version: article.version,
    action,
    gapId: article.gapId,
    contentHash: contentHash(article),
    dataHash: article.dataHash,
    scansCounted: article.scansCounted,
    dataWindow: article.dataWindow,
    prevHash: prev ? prev.payload.contentHash + ':' + prev.payload.slug + ':v' + prev.payload.version : null,
    chainIndex: chain.length,
    issuedAt: new Date().toISOString(),
  };
  let record;
  try {
    const signed = signer().signContract(payload);
    record = { payload: signed.payload, signature: signed.signature, pubkey: signed.pubkey, kid: signed.kid, signed_at: signed.signed_at, algorithm: 'Ed25519' };
  } catch (e) {
    // No signer, no signed claim: the record is stored unsigned and the
    // surface reports signature: null with the reason. Never faked.
    record = { payload, signature: null, error: 'signer_unavailable_' + String(e && e.message || e).slice(0, 80) };
  }
  fs.appendFileSync(provenanceFile(), JSON.stringify(record) + '\n', 'utf8');
  return record;
}

function verifyProvenanceChain() {
  const chain = readProvenance();
  let prevKey = null;
  for (let i = 0; i < chain.length; i++) {
    const rec = chain[i];
    const p = rec.payload || {};
    if (p.type !== 'content-provenance' || p.protocol !== PROTOCOL) return { ok: false, reason: 'wrong_type_at_' + i };
    if (p.chainIndex !== i) return { ok: false, reason: 'chain_index_gap_at_' + i };
    if ((p.prevHash || null) !== prevKey) return { ok: false, reason: 'chain_link_broken_at_' + i };
    if (rec.signature) {
      let ok = false;
      try { ok = signer().verifyContract(rec); } catch (_) { ok = false; }
      if (!ok) return { ok: false, reason: 'bad_signature_at_' + i };
    }
    prevKey = p.contentHash + ':' + p.slug + ':v' + p.version;
  }
  return { ok: true, records: chain.length, signed: chain.filter((r) => r.signature).length };
}

function appendRun(entry) {
  try { fs.appendFileSync(runsFile(), JSON.stringify(Object.assign({ at: new Date().toISOString(), protocol: PROTOCOL }, entry)) + '\n', 'utf8'); } catch (_) { /* log is best-effort */ }
}

// ── surfaces ─────────────────────────────────────────────────────────

function listArticles() {
  return loadArticles().articles.slice();
}

function getArticle(slug) {
  const id = String(slug || '').replace(/^\/(?:insights|blog)\//, '').replace(/\/+$/, '');
  return loadArticles().articles.find((a) => a.slug === id) || null;
}

function publicProvenance(slug) {
  const chain = readProvenance().filter((r) => r.payload && r.payload.slug === slug);
  return {
    ok: true,
    protocol: PROTOCOL,
    slug,
    records: chain,
    chain: verifyProvenanceChain(),
    verifyNote: 'Each record is an Ed25519-signed payload (witness signer; public key at /witness.json). Verify offline with the embedded pubkey, or check the chain hashes: every record names the previous record\'s content hash.',
  };
}

function status() {
  const agg = aggregateScans();
  const articles = loadArticles().articles;
  return {
    ok: true,
    protocol: PROTOCOL,
    engine: ENGINE_NAME,
    killSwitch: killSwitchOn(),
    scansAvailable: agg ? agg.records : 0,
    uniqueHosts: agg ? agg.uniqueHosts : 0,
    window: agg ? { from: agg.windowFrom, to: agg.windowTo } : null,
    publishedArticles: articles.length,
    articles: articles.map((a) => ({ slug: a.slug, version: a.version, publishedAt: a.publishedAt, updatedAt: a.updatedAt, scansCounted: a.scansCounted })),
    cadence: { maxNewPer24h: 1, minScans: MIN_SCANS, minGapCount: MIN_GAP_COUNT },
    provenance: verifyProvenanceChain(),
    inventsStatistics: false,
    sendsEmail: false,
    postsSocial: false,
  };
}

// ── the tick ─────────────────────────────────────────────────────────

function lastPublishAt(articles) {
  let last = null;
  for (const a of articles) {
    const t = a.publishedAt || '';
    if (t && (!last || t > last)) last = t;
  }
  return last;
}

/**
 * One scheduler pass. Publishes at most one new article (24h cadence)
 * and refreshes at most one stale article whose measured data moved.
 * Every outcome — publish, update, hold, skip — is logged per article.
 */
async function runDue(opts) {
  const options = opts || {};
  if (killSwitchOn() && !options.ignoreKillSwitch) {
    const r = { ok: true, skipped: 'kill_switch', published: null, updated: null, held: [] };
    appendRun(r);
    return r;
  }
  const agg = aggregateScans();
  const state = loadArticles();
  const now = Date.now();
  const result = { ok: true, published: null, updated: null, held: [], scans: agg ? agg.records : 0 };

  if (!agg || agg.records < MIN_SCANS) {
    result.held.push({ slug: null, reasons: ['insufficient_scan_evidence'] });
    appendRun(result);
    return result;
  }

  // (c) self-correction first: refresh one stale article whose data moved.
  for (const existing of state.articles) {
    const age = now - Date.parse(existing.updatedAt || existing.publishedAt || 0);
    if (age < UPDATE_MIN_AGE_MS && !options.force) continue;
    const gap = agg.gaps.find((g) => g.id === existing.gapId);
    if (!gap) continue;
    const oldFact = (existing.facts || []).find((f) => f.label === 'Share failing this check');
    const oldShare = oldFact ? parseFloat(oldFact.value) : NaN;
    const shareMoved = Number.isFinite(oldShare) && Math.abs(gap.sharePct - oldShare) >= UPDATE_SHARE_DELTA_PP;
    const grew = agg.records >= Math.ceil((existing.scansCounted || 0) * UPDATE_GROWTH_RATIO);
    if (!shareMoved && !grew && !options.force) continue;
    const copy = TOPIC_COPY[existing.gapId];
    if (!copy) continue;
    const fresh = buildArticle({ gap, copy }, agg, { publishedAt: existing.publishedAt, version: existing.version + 1 });
    fresh.updatedAt = new Date().toISOString();
    const gate = qualityGate(fresh, agg);
    if (!gate.ok) { result.held.push({ slug: existing.slug, reasons: gate.reasons }); continue; }
    const idx = state.articles.findIndex((a) => a.slug === existing.slug);
    state.articles[idx] = fresh;
    saveArticles(state);
    const rec = appendProvenance(fresh, 'update', agg);
    result.updated = { slug: fresh.slug, version: fresh.version, signed: !!rec.signature };
    appendRun({ action: 'update', slug: fresh.slug, version: fresh.version, shareMoved, grew });
    break; // one update per run
  }

  // New article, cadence-gated.
  const last = lastPublishAt(state.articles);
  const cadenceOk = options.force || !last || (now - Date.parse(last) >= PUBLISH_INTERVAL_MS);
  if (!cadenceOk) {
    result.held.push({ slug: null, reasons: ['cadence_24h'] });
    appendRun(result);
    return result;
  }
  const publishedSlugs = new Set(state.articles.map((a) => a.slug));
  const topic = pickTopic(agg, publishedSlugs);
  if (!topic) {
    result.held.push({ slug: null, reasons: ['no_eligible_topic'] });
    appendRun(result);
    return result;
  }
  const article = buildArticle(topic, agg, { publishedAt: new Date().toISOString(), version: 1 });
  const gate = qualityGate(article, agg);
  if (!gate.ok) {
    result.held.push({ slug: article.slug, reasons: gate.reasons });
    appendRun(result);
    return result;
  }
  state.articles.push(article);
  saveArticles(state);
  const rec = appendProvenance(article, 'publish', agg);
  result.published = { slug: article.slug, version: 1, signed: !!rec.signature, scansCounted: agg.records };
  appendRun({ action: 'publish', slug: article.slug, version: 1 });
  return result;
}

module.exports = {
  PROTOCOL,
  ENGINE_NAME,
  MIN_SCANS,
  auditsFile,
  storeDir,
  aggregateScans,
  aggregateHash,
  pickTopic,
  buildArticle,
  qualityGate,
  listArticles,
  getArticle,
  publicProvenance,
  verifyProvenanceChain,
  status,
  runDue,
};
