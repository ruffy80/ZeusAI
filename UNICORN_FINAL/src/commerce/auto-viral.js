'use strict';

/**
 * Auto-viralization surfaces (opt-in only — no auto-posting, no spam,
 * no fabricated scores/citations):
 *
 *  1. AI-Readiness Certificate (ZAIC/1.0) — Ed25519-signed with the
 *     witness signer (same key as Proof-of-Fix POF/1.0, published at
 *     /witness.json), issued ONLY from a real persisted scan record,
 *     90-day expiry from the scan date, public verify route
 *     GET/POST /witness/certificate/verify. No scan -> unsigned
 *     "not yet issued" template, never a signature over nothing.
 *  2. Score Drop public feed — measured drops only, derived from the
 *     persisted scan history (AIWI entries[].history). A drop needs
 *     two dated, numeric history points at/above the threshold.
 *     Empty state when none qualify. Page + RSS + JSON; nothing is
 *     auto-posted anywhere.
 *  3. Agency Leaderboard Widget — white-label embeddable leaderboard
 *     of agency client scores from persisted scans only, with agency
 *     branding params. Unscanned domains are listed as "not measured",
 *     never given an invented score.
 */

const crypto = require('crypto');

const ORIGIN = String(process.env.PUBLIC_APP_URL || 'https://zeusai.pro')
  .replace(/^['"]|['"]$/g, '')
  .replace(/\/+$/, '');

const CERT_PROTOCOL = 'ZAIC/1.0';
const CERT_VERIFY_URL = ORIGIN + '/witness/certificate/verify';
const CERT_TTL_DAYS = 90;
const SCORE_DROP_THRESHOLD = 8;

function esc(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

function normalizeDomain(raw) {
  const s = String(raw || '').trim().toLowerCase()
    .replace(/^https?:\/\//, '').replace(/^www\./, '')
    .split(/[/?#\s]/)[0].replace(/[^a-z0-9.-]/g, '');
  return /^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9-]+)+$/.test(s) ? s : '';
}

function signer() {
  return require('../../modules/witness/signer');
}

/* ---------------- 1. AI-Readiness Certificate ---------------- */

function tierFor(score) {
  return score >= 90 ? 'PLATINUM' : (score >= 75 ? 'GOLD' : (score >= 60 ? 'VERIFIED' : 'ACTION_REQUIRED'));
}

/**
 * Issue a signed certificate from a real scan record. Returns null
 * when there is no measured evidence (no record, no numeric score, or
 * neither a scan timestamp nor check counts) — callers then render
 * the unsigned template. `scan` is a persisted audit/index record:
 * { host|domain, score, passedCount, checksTotal, scannedAt }.
 */
function issueCertificate(scan, opts) {
  const o = opts || {};
  if (!scan || typeof scan !== 'object') return null;
  const domain = normalizeDomain(o.domain || scan.host || scan.domain);
  const scoreRaw = scan.score != null ? scan.score : scan.liveScore;
  const score = Number(scoreRaw);
  if (!domain || !Number.isFinite(score) || score < 0 || score > 100) return null;
  const scannedAt = scan.scannedAt && !Number.isNaN(Date.parse(scan.scannedAt))
    ? new Date(scan.scannedAt).toISOString() : null;
  const passedCount = Number.isFinite(Number(scan.passedCount)) ? Number(scan.passedCount) : null;
  const checksTotal = Number.isFinite(Number(scan.checksTotal)) ? Number(scan.checksTotal) : null;
  if (!scannedAt && passedCount == null && checksTotal == null) return null;
  if (scan.status && scan.status !== 'scanned') return null;
  const issuedAt = scannedAt || (o.now ? new Date(o.now).toISOString() : new Date().toISOString());
  const expiresAt = new Date(Date.parse(issuedAt) + CERT_TTL_DAYS * 24 * 60 * 60 * 1000).toISOString();
  const payload = {
    type: 'ai-readiness-certificate',
    protocol: CERT_PROTOCOL,
    domain,
    score: Math.round(score),
    passedCount,
    checksTotal,
    tier: tierFor(Math.round(score)),
    scannedAt,
    issuedAt,
    expiresAt,
    certificateUrl: ORIGIN + '/cert/' + encodeURIComponent(domain),
    auditUrl: ORIGIN + '/audit/' + encodeURIComponent(domain),
    badgeSvgUrl: ORIGIN + '/badge/' + encodeURIComponent(domain) + '.svg',
    verifyUrl: CERT_VERIFY_URL,
  };
  const signed = signer().signContract(payload);
  const sha256 = crypto.createHash('sha256')
    .update(signer().canonical(payload)).digest('hex');
  return {
    ok: true,
    issued: true,
    protocol: CERT_PROTOCOL,
    host: domain,
    domain,
    score: payload.score,
    passedCount,
    checksTotal,
    tier: payload.tier,
    scannedAt,
    issuedAt,
    expiresAt,
    expired: Date.parse(expiresAt) <= (o.now ? Date.parse(o.now) : Date.now()),
    certificateUrl: payload.certificateUrl,
    auditUrl: payload.auditUrl,
    badgeSvgUrl: payload.badgeSvgUrl,
    jsonProofUrl: ORIGIN + '/cert/' + encodeURIComponent(domain) + '.json',
    verifyUrl: CERT_VERIFY_URL,
    sha256,
    algorithm: 'Ed25519',
    payload: signed.payload,
    signature: signed.signature,
    pubkey: signed.pubkey,
    signed_at: signed.signed_at,
  };
}

/** Unsigned template: explicitly not a certificate, no score claimed. */
function certificateTemplate(domain) {
  const host = normalizeDomain(domain) || String(domain || '').trim().toLowerCase();
  return {
    ok: false,
    issued: false,
    protocol: CERT_PROTOCOL,
    host,
    domain: host,
    score: null,
    tier: 'NOT_ISSUED',
    status: 'not yet issued',
    reason: 'no_persisted_scan',
    message: 'AI-Readiness Certificate not yet issued for ' + (host || 'this domain')
      + ': no persisted scan exists yet, so no score is claimed and nothing is signed. '
      + 'Run the free scan first; the certificate is then issued from that dated scan, '
      + 'signed Ed25519, valid ' + CERT_TTL_DAYS + ' days, verifiable at ' + CERT_VERIFY_URL + '.',
    certificateUrl: host ? ORIGIN + '/cert/' + encodeURIComponent(host) : ORIGIN + '/certificate',
    auditUrl: host ? ORIGIN + '/audit/' + encodeURIComponent(host) : ORIGIN + '/tools/ai-readiness-audit',
    rescanUrl: ORIGIN + '/tools/ai-readiness-audit',
    verifyUrl: CERT_VERIFY_URL,
    algorithm: null,
    signature: null,
  };
}

function certificateTemplateLines(domain) {
  const t = certificateTemplate(domain);
  return [
    'AI-Readiness Certificate (' + CERT_PROTOCOL + '): ' + t.message,
    'Embed after issuance: ' + certificateEmbedSnippet(t.domain || domain),
  ];
}

function certificateEmbedSnippet(domain) {
  const host = normalizeDomain(domain) || 'your-domain.com';
  return '<a href="' + ORIGIN + '/cert/' + encodeURIComponent(host)
    + '" target="_blank" rel="noopener"><img src="' + ORIGIN + '/badge/'
    + encodeURIComponent(host) + '.svg" alt="ZeusAI Verified AI-Readiness Certificate for '
    + host + '" height="24"/></a>';
}

function certificateMarkdownBadge(domain, score) {
  const host = normalizeDomain(domain) || 'your-domain.com';
  const label = Number.isFinite(Number(score)) && score != null
    ? 'ZeusAI AI-Readiness ' + Math.round(Number(score)) + '/100' : 'ZeusAI AI-Readiness';
  return '[![' + label + '](' + ORIGIN + '/badge/' + encodeURIComponent(host)
    + '.svg)](' + ORIGIN + '/cert/' + encodeURIComponent(host) + ')';
}

/** Verify a certificate: signature, required fields and 90-day expiry. */
function verifyCertificate(cert, opts) {
  const o = opts || {};
  if (cert && typeof cert === 'object' && cert.certificate && !cert.payload) cert = cert.certificate;
  if (!cert || typeof cert !== 'object') return { ok: false, reason: 'missing_certificate' };
  const p = cert.payload || {};
  if (p.type !== 'ai-readiness-certificate' || p.protocol !== CERT_PROTOCOL) {
    return { ok: false, reason: 'wrong_type' };
  }
  if (!p.domain || !Number.isFinite(Number(p.score)) || !p.issuedAt || !p.expiresAt) {
    return { ok: false, reason: 'missing_fields' };
  }
  const signatureValid = signer().verifyContract(cert);
  if (!signatureValid) return { ok: false, reason: 'bad_signature', signatureValid: false };
  const now = o.now ? Date.parse(o.now) : Date.now();
  if (Date.parse(p.expiresAt) <= now) {
    return {
      ok: false, reason: 'expired', signatureValid: true,
      domain: p.domain, score: p.score, issuedAt: p.issuedAt, expiresAt: p.expiresAt,
      rescanUrl: ORIGIN + '/tools/ai-readiness-audit',
      message: 'Signature is valid but the certificate expired ' + CERT_TTL_DAYS
        + ' days after its scan. Re-scan to renew it.',
    };
  }
  return {
    ok: true, signatureValid: true, domain: p.domain, score: p.score,
    tier: p.tier, scannedAt: p.scannedAt, issuedAt: p.issuedAt, expiresAt: p.expiresAt,
  };
}

function certificateVerifyDocs() {
  return {
    ok: true,
    protocol: CERT_PROTOCOL,
    service: 'AI-Readiness Certificate',
    verifyUrl: CERT_VERIFY_URL,
    method: 'POST',
    contentType: 'application/json',
    description: 'Verify an Ed25519 AI-Readiness Certificate (ZAIC/1.0) issued only from a real persisted scan (domain, score, scan date). Certificates expire '
      + CERT_TTL_DAYS + ' days after the scan; expiry is reported with signatureValid:true and a rescan CTA. '
      + 'Domains with no persisted scan get an unsigned "not yet issued" template — never a signed score.',
    request: {
      certificate: '{ payload: { type: "ai-readiness-certificate", protocol: "ZAIC/1.0", domain, score, tier, scannedAt, issuedAt, expiresAt, verifyUrl }, signature, pubkey, signed_at, algorithm: "Ed25519" }',
      note: 'POST the certificate object directly (as returned by GET /cert/<domain>.json), or wrapped as { "certificate": { ... } }.',
    },
    responses: {
      valid: { ok: true, signatureValid: true, domain: '<domain>', score: '<number>', tier: '<tier>', issuedAt: '<ISO>', expiresAt: '<ISO>' },
      invalid: { ok: false, reason: 'missing_certificate | wrong_type | missing_fields | bad_signature | expired | invalid_certificate' },
    },
    publicKey: ORIGIN + '/witness.json',
    certificatePage: ORIGIN + '/cert/<domain>',
    embed: certificateEmbedSnippet('your-domain.com'),
  };
}

/* ---------------- 2. Score Drop public feed ---------------- */

/**
 * Measured score drops from persisted scan history only. `entries`
 * are index records { host, status, history: [{at, score}] }.
 * A drop is two consecutive dated numeric points falling by at least
 * `threshold`. First scans and undated points never produce entries.
 */
function scoreDrops(entries, opts) {
  const o = opts || {};
  const threshold = Number.isFinite(Number(o.threshold)) ? Number(o.threshold) : SCORE_DROP_THRESHOLD;
  const limit = Math.max(1, Math.min(200, Number(o.limit) || 50));
  const out = [];
  const seen = new Set();
  for (const entry of Array.isArray(entries) ? entries : []) {
    if (!entry || typeof entry !== 'object') continue;
    const host = normalizeDomain(entry.host || entry.domain);
    if (!host) continue;
    if (entry.status && entry.status !== 'scanned') continue;
    const history = (Array.isArray(entry.history) ? entry.history : [])
      .filter((pt) => pt && pt.at && !Number.isNaN(Date.parse(pt.at))
        && Number.isFinite(Number(pt.score)))
      .map((pt) => ({ at: new Date(pt.at).toISOString(), score: Number(pt.score) }))
      .sort((a, b) => a.at.localeCompare(b.at));
    for (let i = 1; i < history.length; i += 1) {
      const from = history[i - 1];
      const to = history[i];
      const delta = to.score - from.score;
      if (delta > -threshold) continue;
      const id = 'drop_' + crypto.createHash('sha256')
        .update(host + '|' + from.at + '|' + to.at + '|' + from.score + '|' + to.score)
        .digest('hex').slice(0, 14);
      if (seen.has(id)) continue;
      seen.add(id);
      out.push({
        id,
        host,
        fromScore: from.score,
        toScore: to.score,
        delta,
        fromScannedAt: from.at,
        toScannedAt: to.at,
        verified: true,
        source: 'persisted scan history (consecutive dated scans)',
        headline: host + ' AI-readiness score dropped ' + Math.abs(delta)
          + ' pts (' + from.score + ' -> ' + to.score + ') between dated scans',
        reportUrl: ORIGIN + '/audit/' + encodeURIComponent(host),
        certificateUrl: ORIGIN + '/cert/' + encodeURIComponent(host),
      });
    }
  }
  out.sort((a, b) => b.toScannedAt.localeCompare(a.toScannedAt));
  return out.slice(0, limit);
}

function scoreDropFeed(entries, opts) {
  const drops = scoreDrops(entries, opts);
  return {
    ok: true,
    protocol: 'SDF/1.0',
    title: 'ZeusAI Score Drop Feed — measured AI-readiness regressions',
    generatedAt: new Date().toISOString(),
    threshold: Number.isFinite(Number(opts && opts.threshold))
      ? Number(opts.threshold) : SCORE_DROP_THRESHOLD,
    count: drops.length,
    drops,
    empty: drops.length === 0,
    honesty: 'Only measured drops between consecutive dated persisted scans are listed; '
      + 'first-time scans produce no entry and no drop is ever fabricated. '
      + 'Nothing here is auto-posted to social networks.',
    pageUrl: ORIGIN + '/score-drops',
    rssUrl: ORIGIN + '/score-drops.xml',
    jsonUrl: ORIGIN + '/score-drops.json',
  };
}

function renderScoreDropsRss(entries, opts) {
  const feed = scoreDropFeed(entries, opts);
  const items = feed.drops.map((d) => '    <item>\n'
    + '      <title>' + esc(d.headline) + '</title>\n'
    + '      <link>' + esc(d.reportUrl) + '</link>\n'
    + '      <guid isPermaLink="false">' + esc(d.id) + '</guid>\n'
    + '      <pubDate>' + new Date(d.toScannedAt).toUTCString() + '</pubDate>\n'
    + '      <description>' + esc('Measured drop from ' + d.fromScore + '/100 (scan '
      + d.fromScannedAt + ') to ' + d.toScore + '/100 (scan ' + d.toScannedAt
      + '). Full report: ' + d.reportUrl) + '</description>\n'
    + '    </item>').join('\n');
  return '<?xml version="1.0" encoding="UTF-8"?>\n'
    + '<rss version="2.0"><channel>\n'
    + '  <title>' + esc(feed.title) + '</title>\n'
    + '  <link>' + ORIGIN + '/score-drops</link>\n'
    + '  <description>' + esc(feed.honesty) + '</description>\n'
    + (items ? items + '\n' : '')
    + '</channel></rss>\n';
}

function pageShell(title, bodyHtml) {
  return '<!doctype html><html lang="en"><head><meta charset="utf-8">'
    + '<meta name="viewport" content="width=device-width,initial-scale=1">'
    + '<title>' + esc(title) + ' | ZeusAI</title>'
    + '<style>body{margin:0;background:#050812;color:#eaf0ff;font:15px/1.6 -apple-system,Segoe UI,Roboto,sans-serif}'
    + 'main{max-width:880px;margin:0 auto;padding:28px 18px}a{color:#38bdf8}'
    + '.card{background:#0c1224;border:1px solid #1d2a44;border-radius:14px;padding:16px;margin:12px 0}'
    + 'pre{background:#040711;border:1px solid #1d2a44;border-radius:10px;padding:12px;overflow:auto;white-space:pre-wrap;word-break:break-all}'
    + 'table{border-collapse:collapse;width:100%}td,th{padding:8px;border-bottom:1px solid #1d2a44;text-align:left}</style>'
    + '</head><body><main>' + bodyHtml + '</main></body></html>';
}

function renderScoreDropsHtml(entries, opts) {
  const feed = scoreDropFeed(entries, opts);
  const rows = feed.drops.map((d) => '<div class="card"><strong>' + esc(d.host) + '</strong> '
    + esc(String(d.fromScore)) + '/100 &rarr; ' + esc(String(d.toScore)) + '/100 ('
    + esc(String(d.delta)) + ' pts)<br><span>Scans: ' + esc(d.fromScannedAt) + ' &rarr; '
    + esc(d.toScannedAt) + '</span><br><a href="' + esc(d.reportUrl) + '">Full audit report</a>'
    + ' · <a href="' + esc(d.certificateUrl) + '">Certificate</a></div>').join('\n');
  const empty = '<div class="card"><strong>No verified score drops yet.</strong> '
    + 'This feed only lists measured drops of at least ' + feed.threshold
    + ' points between consecutive dated persisted scans. When a tracked domain '
    + 'regresses on a real rescan, it appears here — nothing is fabricated and '
    + 'nothing is auto-posted.</div>';
  return pageShell('Score Drop Feed',
    '<h1>Score Drop Feed</h1><p>' + esc(feed.honesty) + '</p>'
    + '<p><a href="/score-drops.xml">RSS</a> · <a href="/score-drops.json">JSON</a>'
    + ' · <a href="/index/ai-readiness">World AI-Readiness Index</a>'
    + ' · <a href="/tools/ai-readiness-audit">Free scan</a></p>'
    + (feed.drops.length ? rows : empty));
}

/* ---------------- 3. Agency Leaderboard Widget ---------------- */

function safeColor(raw, fallback) {
  const s = String(raw || '').trim();
  return /^#[0-9a-f]{3,8}$/i.test(s) ? s : (fallback || '#38bdf8');
}

/**
 * White-label leaderboard from persisted scans only. When `domains`
 * is given, exactly those client domains are shown (unscanned ones as
 * "not measured"); otherwise the top persisted scans are shown.
 */
function agencyLeaderboard(entries, opts) {
  const o = opts || {};
  const agency = String(o.agency || 'Your Agency').replace(/\s+/g, ' ').trim().slice(0, 80) || 'Your Agency';
  const color = safeColor(o.color);
  const limit = Math.max(1, Math.min(50, Number(o.limit) || 20));
  const byHost = new Map();
  for (const entry of Array.isArray(entries) ? entries : []) {
    if (!entry || typeof entry !== 'object') continue;
    const host = normalizeDomain(entry.host || entry.domain);
    if (!host || byHost.has(host)) continue;
    const score = Number(entry.score != null ? entry.score : entry.liveScore);
    const scanned = (!entry.status || entry.status === 'scanned') && Number.isFinite(score);
    byHost.set(host, {
      host,
      score: scanned ? Math.round(score) : null,
      status: scanned ? 'scanned' : 'not measured',
      scannedAt: entry.scannedAt || null,
      reportUrl: ORIGIN + '/audit/' + encodeURIComponent(host),
      certificateUrl: ORIGIN + '/cert/' + encodeURIComponent(host),
    });
  }
  let rows;
  const wanted = (Array.isArray(o.domains) ? o.domains : [])
    .map(normalizeDomain).filter(Boolean);
  if (wanted.length) {
    rows = wanted.map((host) => byHost.get(host) || {
      host, score: null, status: 'not measured', scannedAt: null,
      reportUrl: ORIGIN + '/audit/' + encodeURIComponent(host),
      certificateUrl: ORIGIN + '/cert/' + encodeURIComponent(host),
    });
  } else {
    rows = Array.from(byHost.values()).filter((r) => r.score != null);
  }
  rows.sort((a, b) => {
    if (a.score == null && b.score == null) return a.host.localeCompare(b.host);
    if (a.score == null) return 1;
    if (b.score == null) return -1;
    return b.score - a.score || a.host.localeCompare(b.host);
  });
  rows = rows.slice(0, limit).map((r, i) => Object.assign({ rank: r.score == null ? null : i + 1 }, r));
  const measured = rows.filter((r) => r.score != null).length;
  return {
    ok: true,
    protocol: 'ALW/1.0',
    agency,
    color,
    generatedAt: new Date().toISOString(),
    count: rows.length,
    measuredCount: measured,
    empty: measured === 0,
    entries: rows,
    honesty: 'Scores come only from persisted dated scans. Domains without a scan '
      + 'show "not measured" — no score is invented for the leaderboard.',
    widgetUrl: ORIGIN + '/embed/agency-leaderboard',
  };
}

function leaderboardEmbedSnippet(opts) {
  const o = opts || {};
  const params = new URLSearchParams();
  if (o.agency) params.set('agency', String(o.agency).slice(0, 80));
  if (o.color) params.set('color', safeColor(o.color));
  if (Array.isArray(o.domains) && o.domains.length) {
    params.set('domains', o.domains.map(normalizeDomain).filter(Boolean).join(','));
  }
  const qs = params.toString();
  return '<iframe src="' + ORIGIN + '/embed/agency-leaderboard' + (qs ? '?' + qs : '')
    + '" title="AI-Readiness Leaderboard" width="100%" height="420" '
    + 'style="border:0;border-radius:14px" loading="lazy"></iframe>';
}

function renderAgencyLeaderboardHtml(entries, opts) {
  const board = agencyLeaderboard(entries, opts);
  const rows = board.entries.map((r) => '<tr><td>' + (r.rank == null ? '—' : r.rank)
    + '</td><td><a href="' + esc(r.reportUrl) + '" target="_blank" rel="noopener">'
    + esc(r.host) + '</a></td><td>' + (r.score == null ? 'not measured' : r.score + '/100')
    + '</td><td>' + esc(r.scannedAt || '') + '</td></tr>').join('\n');
  const empty = '<p><strong>No measured client scores yet.</strong> '
    + 'Run the free scan for a client domain and it appears here with its real, '
    + 'dated score — the leaderboard never invents one.</p>';
  return '<!doctype html><html lang="en"><head><meta charset="utf-8">'
    + '<meta name="viewport" content="width=device-width,initial-scale=1">'
    + '<title>' + esc(board.agency) + ' — AI-Readiness Leaderboard</title>'
    + '<style>body{margin:0;background:#050812;color:#eaf0ff;font:14px/1.55 -apple-system,Segoe UI,Roboto,sans-serif}'
    + 'main{padding:18px}h1{font-size:19px;margin:0 0 4px;border-top:4px solid ' + board.color + ';padding-top:10px}'
    + 'a{color:' + board.color + '}table{border-collapse:collapse;width:100%}'
    + 'td,th{padding:7px 8px;border-bottom:1px solid #1d2a44;text-align:left}</style></head><body><main>'
    + '<h1>' + esc(board.agency) + ' — AI-Readiness Leaderboard</h1>'
    + '<p>' + esc(board.honesty) + '</p>'
    + (board.entries.length
      ? '<table><thead><tr><th>#</th><th>Domain</th><th>Score</th><th>Scanned</th></tr></thead><tbody>'
        + rows + '</tbody></table>' : empty)
    + '<p>Powered by <a href="' + ORIGIN + '/badges" target="_blank" rel="noopener">ZeusAI</a>'
    + ' · <a href="' + ORIGIN + '/tools/ai-readiness-audit" target="_blank" rel="noopener">Free scan</a></p>'
    + '</main></body></html>';
}

function renderAgencyLeaderboardPage() {
  const snippet = leaderboardEmbedSnippet({ agency: 'Your Agency', domains: ['client-one.com', 'client-two.com'] });
  return pageShell('Agency Leaderboard Widget',
    '<h1>Agency Leaderboard Widget (white-label)</h1>'
    + '<p>Embed your client AI-readiness leaderboard on your agency site, under your '
    + 'own name and brand color. Scores are real persisted scans only; unscanned '
    + 'clients show "not measured".</p>'
    + '<h2>Embed snippet</h2><pre>' + esc(snippet) + '</pre>'
    + '<p>Parameters: <code>agency</code> (display name), <code>color</code> (hex brand '
    + 'color), <code>domains</code> (comma-separated client domains). Machine-readable: '
    + '<a href="/embed/agency-leaderboard.json">/embed/agency-leaderboard.json</a>. '
    + 'White-label audit + monitor plans: <a href="/services">/services</a>. '
    + 'Badge studio: <a href="/badges">/badges</a>.</p>'
    + '<h2>Live preview</h2>' + leaderboardEmbedSnippet({}));
}

/* ---------------- persisted data + discovery + routing ---------------- */

function persistedEntries() {
  try {
    const aiwi = require('../../backend/modules/ai-readiness-world-index');
    const lb = aiwi.getLeaderboard({ category: 'all', limit: 1000, scannedOnly: true });
    return (lb && Array.isArray(lb.entries)) ? lb.entries : [];
  } catch (_) {
    return [];
  }
}

function persistedScanFor(domain) {
  const host = normalizeDomain(domain);
  if (!host) return null;
  try {
    const magnet = require('../../backend/modules/autonomous-client-magnet');
    if (magnet && typeof magnet.getPersistedAudit === 'function') {
      const rec = magnet.getPersistedAudit(host);
      if (rec) return rec;
    }
  } catch (_) { /* fall through to index */ }
  return persistedEntries().find((e) => e && normalizeDomain(e.host) === host) || null;
}

function discovery() {
  return {
    ok: true,
    protocol: 'AVL/1.0',
    name: 'ZeusAI auto-viralization surfaces (opt-in only)',
    honesty: 'Every artifact is derived from persisted dated scans. No fabricated '
      + 'scores or citations, no auto-posting, no unsolicited messaging.',
    surfaces: {
      aiReadinessCertificate: {
        protocol: CERT_PROTOCOL,
        page: ORIGIN + '/cert/<domain>',
        json: ORIGIN + '/cert/<domain>.json',
        verify: CERT_VERIFY_URL,
        verifyMethod: 'POST (GET for documentation)',
        ttlDays: CERT_TTL_DAYS,
        embed: certificateEmbedSnippet('your-domain.com'),
      },
      scoreDropFeed: {
        page: ORIGIN + '/score-drops',
        rss: ORIGIN + '/score-drops.xml',
        json: ORIGIN + '/score-drops.json',
        thresholdPoints: SCORE_DROP_THRESHOLD,
      },
      agencyLeaderboardWidget: {
        page: ORIGIN + '/agency-leaderboard',
        embed: ORIGIN + '/embed/agency-leaderboard?agency=<name>&color=<hex>&domains=<a.com,b.com>',
        json: ORIGIN + '/embed/agency-leaderboard.json',
        snippet: leaderboardEmbedSnippet({ agency: 'Your Agency' }),
      },
    },
  };
}

function send(res, status, type, body, headOnly) {
  res.writeHead(status, {
    'Content-Type': type,
    'Cache-Control': 'public, max-age=300',
    'Access-Control-Allow-Origin': '*',
  });
  res.end(headOnly ? '' : body);
  return true;
}

function readJsonBody(req) {
  if (req && req.body && typeof req.body === 'object') return Promise.resolve(req.body);
  if (!req || typeof req.on !== 'function') return Promise.resolve({});
  return new Promise((resolve) => {
    let raw = '';
    req.on('data', (chunk) => { raw += chunk; if (raw.length > 65536) req.destroy(); });
    req.on('end', () => {
      try { resolve(JSON.parse(raw || '{}')); } catch (_) { resolve(null); }
    });
    req.on('error', () => resolve(null));
  });
}

async function handle(req, res) {
  const urlPath = String((req && req.url) || '/').split('?')[0];
  const method = String((req && req.method) || 'GET').toUpperCase();
  const headOnly = method === 'HEAD';
  let query;
  try { query = new URL('http://localhost' + (req.url || '/')).searchParams; }
  catch (_) { query = new URLSearchParams(); }

  if (urlPath === '/.well-known/auto-viral.json' && (method === 'GET' || headOnly)) {
    return send(res, 200, 'application/json; charset=utf-8', JSON.stringify(discovery(), null, 2), headOnly);
  }

  if (urlPath === '/witness/certificate/verify' && (method === 'GET' || headOnly)) {
    return send(res, 200, 'application/json; charset=utf-8',
      JSON.stringify(certificateVerifyDocs(), null, 2), headOnly);
  }
  if (urlPath === '/witness/certificate/verify' && method === 'POST') {
    const body = await readJsonBody(req);
    if (body == null) {
      return send(res, 400, 'application/json; charset=utf-8',
        JSON.stringify({ ok: false, reason: 'invalid_certificate' }));
    }
    return send(res, 200, 'application/json; charset=utf-8',
      JSON.stringify(verifyCertificate(body.certificate || body)));
  }

  if ((urlPath === '/certificate' || urlPath === '/certificate/') && (method === 'GET' || headOnly)) {
    const docs = certificateVerifyDocs();
    return send(res, 200, 'text/html; charset=utf-8', pageShell('AI-Readiness Certificate',
      '<h1>AI-Readiness Certificate (' + CERT_PROTOCOL + ')</h1><p>' + esc(docs.description) + '</p>'
      + '<p>Your certificate lives at <code>/cert/your-domain.com</code> after a real scan. '
      + 'Verify any certificate: <code>POST ' + CERT_VERIFY_URL + '</code> '
      + '(<a href="/witness/certificate/verify">documentation</a>).</p>'
      + '<h2>Embed snippet</h2><pre>' + esc(docs.embed) + '</pre>'
      + '<p><a href="/tools/ai-readiness-audit">Run the free scan</a> · '
      + '<a href="/badges">Badge &amp; Embed Studio</a> · '
      + '<a href="/score-drops">Score Drop Feed</a></p>'), headOnly);
  }
  const certAlias = urlPath.match(/^\/certificate\/([^/]+)$/);
  if (certAlias && (method === 'GET' || headOnly)) {
    const host = normalizeDomain(decodeURIComponent(certAlias[1]));
    res.writeHead(301, {
      Location: host ? '/cert/' + encodeURIComponent(host) : '/certificate',
      'Cache-Control': 'public, max-age=86400',
    });
    res.end(headOnly ? '' : 'Redirecting to certificate');
    return true;
  }

  if ((urlPath === '/score-drops' || urlPath === '/score-drops/') && (method === 'GET' || headOnly)) {
    return send(res, 200, 'text/html; charset=utf-8',
      renderScoreDropsHtml(persistedEntries()), headOnly);
  }
  if (urlPath === '/score-drops.xml' && (method === 'GET' || headOnly)) {
    return send(res, 200, 'application/rss+xml; charset=utf-8',
      renderScoreDropsRss(persistedEntries()), headOnly);
  }
  if ((urlPath === '/score-drops.json' || urlPath === '/api/score-drops')
    && (method === 'GET' || headOnly)) {
    return send(res, 200, 'application/json; charset=utf-8',
      JSON.stringify(scoreDropFeed(persistedEntries()), null, 2), headOnly);
  }

  const boardOpts = {
    agency: query.get('agency') || undefined,
    color: query.get('color') || undefined,
    domains: String(query.get('domains') || '').split(',').map((s) => s.trim()).filter(Boolean),
    limit: query.get('limit') || undefined,
  };
  if ((urlPath === '/agency-leaderboard' || urlPath === '/agency-leaderboard/')
    && (method === 'GET' || headOnly)) {
    return send(res, 200, 'text/html; charset=utf-8', renderAgencyLeaderboardPage(), headOnly);
  }
  if ((urlPath === '/embed/agency-leaderboard' || urlPath === '/embed/agency-leaderboard/')
    && (method === 'GET' || headOnly)) {
    return send(res, 200, 'text/html; charset=utf-8',
      renderAgencyLeaderboardHtml(persistedEntries(), boardOpts), headOnly);
  }
  if (urlPath === '/embed/agency-leaderboard.json' && (method === 'GET' || headOnly)) {
    return send(res, 200, 'application/json; charset=utf-8',
      JSON.stringify(agencyLeaderboard(persistedEntries(), boardOpts), null, 2), headOnly);
  }
  if (urlPath === '/embed/agency-leaderboard.js' && (method === 'GET' || headOnly)) {
    const js = '(function(){var s=document.currentScript;'
      + 'var f=document.createElement("iframe");'
      + 'f.src="' + ORIGIN + '/embed/agency-leaderboard"'
      + '+(s&&s.dataset&&s.dataset.agency?"?agency="+encodeURIComponent(s.dataset.agency):"")'
      + '+(s&&s.dataset&&s.dataset.domains?(s.dataset.agency?"&":"?")+"domains="+encodeURIComponent(s.dataset.domains):"");'
      + 'f.title="AI-Readiness Leaderboard";f.width="100%";f.height="420";'
      + 'f.style.border="0";f.style.borderRadius="14px";f.loading="lazy";'
      + 'if(s&&s.parentNode)s.parentNode.insertBefore(f,s.nextSibling);})();\n';
    return send(res, 200, 'text/javascript; charset=utf-8', js, headOnly);
  }

  return false;
}

module.exports = {
  ORIGIN,
  CERT_PROTOCOL,
  CERT_VERIFY_URL,
  CERT_TTL_DAYS,
  SCORE_DROP_THRESHOLD,
  normalizeDomain,
  issueCertificate,
  certificateTemplate,
  certificateTemplateLines,
  certificateEmbedSnippet,
  certificateMarkdownBadge,
  verifyCertificate,
  certificateVerifyDocs,
  scoreDrops,
  scoreDropFeed,
  renderScoreDropsRss,
  renderScoreDropsHtml,
  agencyLeaderboard,
  leaderboardEmbedSnippet,
  renderAgencyLeaderboardHtml,
  renderAgencyLeaderboardPage,
  persistedEntries,
  persistedScanFor,
  discovery,
  handle,
};
