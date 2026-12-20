'use strict';
/**
 * Rearrangement layer (2026-12-21) — one promise, one shelf count, one
 * price per product, one refund. Pure helpers + a buffering HTML transform
 * installed by sovereign-extensions before the legacy dispatcher, so every
 * shell/standalone page gets the same defragmentation without editing the
 * 800KB shell for each drifted string. Nothing here invents a claim:
 * counts/prices are derived from the public shelf passed in by the caller,
 * scores that were never measured render as "not measured yet".
 */
const crypto = require('crypto');

const CANONICAL = Object.freeze({
  refundDays: 14,
  refundLabel: 'fix-or-refund within 14 days',
  fixPackUsd: 19,
  auditUsd: 49,
  monitorUsdMonthly: 49,
  academyStarterUsdMonthly: 29,
  manifestPath: '/.well-known/zeusai-proof-manifest.json',
  socialPath: '/social-network',
  bundlesPath: '/services#bundles',
});

const GLOBAL_NAV = Object.freeze([
  ['/tools/ai-readiness-audit', 'Free scan'],
  ['/services', 'Services'],
  ['/social-network', 'Social'],
  ['/academy', 'Academy'],
  ['/docs', 'Developers'],
]);

/** Finite-guarded score label. badge-svg was the correct model. */
function fmtScore(value) {
  const n = Number(value);
  if (!Number.isFinite(n) || n < 0 || n > 100) return 'not measured yet';
  return Math.round(n) + '/100';
}
function scoreOrNull(value) {
  const n = Number(value);
  return Number.isFinite(n) && n >= 0 && n <= 100 ? Math.round(n) : null;
}

function priceLabel(row) {
  const n = Number(row && (row.priceUsd != null ? row.priceUsd : row.priceUSD));
  if (!Number.isFinite(n) || n <= 0) return null;
  const base = '$' + n.toLocaleString('en-US', { maximumFractionDigits: 2 });
  return row && row.billing === 'monthly' ? base + '/mo' : base;
}

/**
 * Agent-readable price/proof manifest, derived from the live shelf.
 * The offers hash lets an agent verify the page it read against the shelf
 * it can re-fetch; signature (when the caller supplies one) is Ed25519
 * over the canonical JSON without the signature field itself.
 */
function buildProofManifest(opts) {
  const o = opts || {};
  const domain = String(o.domain || 'https://zeusai.pro').replace(/\/+$/, '');
  const shelf = Array.isArray(o.shelf) ? o.shelf : [];
  const offers = shelf.map((row) => ({
    id: String(row.id),
    title: String(row.title || row.id),
    priceUsd: Number(row.priceUsd != null ? row.priceUsd : row.priceUSD) || null,
    billing: row.billing || 'one-time',
    priceLabel: priceLabel(row),
    url: domain + '/services/' + encodeURIComponent(String(row.id)),
    sampleUrl: row.sampleUrl ? domain + row.sampleUrl : null,
  })).filter((r) => r.id);
  const byId = {};
  for (const r of offers) byId[r.id] = r;
  const manifest = {
    protocol: 'zeusai-proof-manifest/1.0',
    generatedAt: new Date().toISOString(),
    issuer: domain,
    promise: 'Free 12-point AI-readiness scan, then a $49 audit with signed Proof-of-Fix receipts.',
    catalog: { count: offers.length, source: domain + '/api/shelf', derived: true },
    canonicalPrices: {
      fixPack: '$' + CANONICAL.fixPackUsd,
      audit: '$' + CANONICAL.auditUsd,
      monitor: '$' + CANONICAL.monitorUsdMonthly + '/mo',
      academyStarter: '$' + CANONICAL.academyStarterUsdMonthly + '/mo',
    },
    heroOffers: ['instant-website-audit', 'instant-website-audit-monitor']
      .map((id) => byId[id]).filter(Boolean),
    refund: { days: CANONICAL.refundDays, label: CANONICAL.refundLabel, url: domain + '/refund' },
    social: { url: domain + CANONICAL.socialPath, alias: domain + '/social', note: 'Signed posts; an attached offer uses the same shelf price and checkout.' },
    bundles: { url: domain + CANONICAL.bundlesPath, note: 'Bundle composer is a labelled section of the one catalog, not a second store.' },
    proof: {
      witness: domain + '/witness',
      proofOfFixVerify: domain + '/witness/proof-of-fix/verify',
      scorePolicy: 'A score is shown only when measured; otherwise the page says "not measured yet".',
    },
    performanceBudget: {
      note: 'Budget, not a measured claim: LCP <= 2.5s, INP <= 200ms, CLS <= 0.1 on the marketing pages; static assets cacheable, below-fold images lazy.',
      lcpMs: 2500, inpMs: 200, cls: 0.1,
    },
    offers,
  };
  manifest.offersSha256 = crypto.createHash('sha256')
    .update(JSON.stringify(offers)).digest('hex');
  if (typeof o.sign === 'function') {
    try { manifest.signature = o.sign(manifest); } catch (_) { manifest.signature = null; }
    manifest.signatureAlgorithm = manifest.signature ? 'Ed25519' : null;
  }
  return manifest;
}

function escAttr(s) {
  return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
}

/**
 * Defragment one HTML document. Idempotent: a second pass is a no-op for
 * injected blocks (data-rearrangement marker).
 */
function transformHtml(html, opts) {
  const o = opts || {};
  const route = String(o.route || '/');
  const count = Number(o.shelfCount);
  let out = String(html || '');
  if (!/<html[\s>]/i.test(out) && !/<!doctype html/i.test(out)) return out;

  // Scores: never render null/undefined/NaN as a measurement.
  out = out.replace(/\b(?:null|undefined|NaN)\s*\/\s*100\b/g, 'not measured yet');
  // Own-domain scan honesty: an unreachable self-scan is not a score.
  out = out.replace(/target_unreachable/g, 'not measured yet (self-scan unreachable)');

  // Catalog counts: old hardcodes become the derived shelf count.
  if (Number.isFinite(count) && count > 0) {
    out = out.replace(/\b(?:76|79|84|86|87)(\+)?(\s+(?:commercial\s+)?(?:services|SKUs|products|modules|offers|deliverables)\b)/gi,
      (m, plus, noun) => String(count) + noun);
    out = out.replace(/\ball\s+(?:76|79|84|86|87)\b/gi, 'all ' + count);
  }

  // One refund.
  out = out.replace(/\b30-day (?:outcome |money-back )?guarantee\b/gi, '14-day fix-or-refund guarantee');
  out = out.replace(/\bNo questions asked\.?/g, 'Fix-or-refund within 14 days if it is not as described.');
  out = out.replace(/\bno questions asked\b/gi, 'fix-or-refund within 14 days');

  // One price per product (label-level; checkout prices come from the shelf).
  out = out.replace(/(Fix Pack[^<]{0,24}?)\$(?:29|49)\b/g, '$1$' + CANONICAL.fixPackUsd);
  out = out.replace(/\$49(\s+(?:Drop-In\s+)?Fix Pack)/g, '$' + CANONICAL.fixPackUsd + '$1');
  out = out.replace(/\$129(\s*(?:\/mo\s*)?(?:drift[- ]shield|monitor))/gi, '$' + CANONICAL.monitorUsdMonthly + '/mo$1');
  out = out.replace(/(Monitor[^<]{0,24}?)\$49(?!\s*\/mo|\.\d)/g, '$1$' + CANONICAL.monitorUsdMonthly + '/mo');

  // Leaderboard alias: internal links point at the canonical index.
  out = out.replace(/href="\/leaderboard"/g, 'href="/index/ai-readiness"');

  // Lazy below-fold images; hero (fetchpriority=high) stays eager.
  out = out.replace(/<img(?![^>]*\bloading=)(?![^>]*fetchpriority="high")([^>]*)>/gi,
    '<img loading="lazy" decoding="async"$1>');

  if (!out.includes('data-rearrangement="1"')) {
    const hash = crypto.createHash('sha256').update(out).digest('hex').slice(0, 32);
    const head = '<meta name="zeusai:proof-manifest" content="' + CANONICAL.manifestPath + '" data-rearrangement="1"/>'
      + '<meta name="zeusai:page-sha256" content="' + hash + '"/>'
      + '<link rel="alternate" type="application/json" href="' + CANONICAL.manifestPath + '" title="ZeusAI price/proof manifest"/>'
      + '<style>:focus-visible{outline:3px solid #7dd3fc;outline-offset:2px}'
      + '.skip-link{position:absolute;left:-9999px;top:0;background:#0b1224;color:#fff;padding:10px 16px;z-index:999}'
      + '.skip-link:focus{left:8px;top:8px}</style>';
    if (/<\/head>/i.test(out)) out = out.replace(/<\/head>/i, head + '</head>');
    if (!/class="skip-link"/.test(out)) {
      out = out.replace(/<body([^>]*)>/i, '<body$1><a class="skip-link" href="#app">Skip to content</a>');
    }
    // Bundles live inside the one catalog.
    if (route === '/services' && !out.includes('id="bundles"')) {
      const bundles = '<section id="bundles" aria-label="Bundles" style="margin:32px auto;max-width:1180px;padding:20px">'
        + '<h2>Bundles</h2><p>Combine modules from this same catalog'
        + (Number.isFinite(count) && count > 0 ? ' (' + count + ' offers)' : '')
        + ' in the <a href="/marketplace/unicorn">bundle composer</a> — synergy savings apply at checkout, prices stay the shelf prices above.</p></section>';
      out = /<\/main>/i.test(out) ? out.replace(/<\/main>/i, bundles + '</main>') : out + bundles;
    }
    // Social is a first-class surface on the homepage even if a template drops it.
    if (route === '/' && !out.includes('id="homeSocialSection"')) {
      const social = '<section id="homeSocialSection" aria-label="ZeusAI Social" style="margin:32px auto;max-width:1180px;padding:20px">'
        + '<h2>ZeusAI Social</h2><p>Signed posts, stories, messages and BTC tips. A post can carry one offer at the same shelf price and checkout.</p>'
        + '<p><a href="/social-network">Open ZeusAI Social</a></p></section>';
      out = /<\/main>/i.test(out) ? out.replace(/<\/main>/i, social + '</main>') : out + social;
    }
  }
  return out;
}

const TRANSFORM_ROUTES = [
  /^\/$/, /^\/services(\/.*)?$/, /^\/pricing$/, /^\/products$/, /^\/buy$/,
  /^\/social-network$/, /^\/academy(\/.*)?$/, /^\/marketplace\/unicorn$/,
  /^\/flagship$/, /^\/enterprise$/, /^\/tools(\/.*)?$/, /^\/docs$/,
  /^\/index\/ai-readiness$/, /^\/refund$/, /^\/terms$/,
];
function shouldTransform(route) {
  return TRANSFORM_ROUTES.some((re) => re.test(String(route || '')));
}

/**
 * Buffer an HTML response and defragment it on end. Non-HTML responses
 * pass through untouched (decided at writeHead). Safe with mock res
 * objects that lack write/getHeader.
 */
function installHtmlTransform(req, res, opts) {
  if (!res || typeof res.end !== 'function' || res.__rearrangementInstalled) return false;
  if (String((req && req.method) || 'GET').toUpperCase() !== 'GET') return false;
  res.__rearrangementInstalled = true;
  const origWriteHead = typeof res.writeHead === 'function' ? res.writeHead.bind(res) : null;
  const origWrite = typeof res.write === 'function' ? res.write.bind(res) : null;
  const origEnd = res.end.bind(res);
  let status = 200;
  let headers = null;
  let buffering = null; // null=undecided, true=buffer, false=passthrough
  const chunks = [];
  const decide = (hdrs) => {
    const ct = String((hdrs && (hdrs['Content-Type'] || hdrs['content-type'])) || '');
    buffering = /text\/html/i.test(ct) && status === 200;
  };
  if (origWriteHead) {
    res.writeHead = function (code, hdrs) {
      status = code || status;
      if (hdrs && typeof hdrs === 'object') headers = Object.assign({}, hdrs);
      decide(headers);
      if (buffering) return res; // hold headers until transformed body is ready
      return origWriteHead(code, hdrs);
    };
  }
  if (origWrite) {
    res.write = function (chunk, enc, cb) {
      if (buffering === null) decide(headers);
      if (!buffering) return origWrite(chunk, enc, cb);
      if (chunk) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk), typeof enc === 'string' ? enc : 'utf8'));
      if (typeof enc === 'function') enc();
      if (typeof cb === 'function') cb();
      return true;
    };
  }
  res.end = function (chunk, enc, cb) {
    if (buffering === null) decide(headers);
    if (!buffering) return origEnd(chunk, enc, cb);
    if (chunk && typeof chunk !== 'function') {
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk), typeof enc === 'string' ? enc : 'utf8'));
    }
    let body = Buffer.concat(chunks).toString('utf8');
    try { body = transformHtml(body, opts); } catch (_) { /* serve original */ }
    const finalHeaders = Object.assign({}, headers || {});
    delete finalHeaders['Content-Length'];
    delete finalHeaders['content-length'];
    delete finalHeaders.ETag;
    delete finalHeaders.etag;
    finalHeaders['Cache-Control'] = finalHeaders['Cache-Control'] || 'public, max-age=60, stale-while-revalidate=300';
    finalHeaders['X-ZeusAI-Rearrangement'] = '1';
    if (typeof res.removeHeader === 'function') { try { res.removeHeader('Content-Length'); res.removeHeader('ETag'); } catch (_) {} }
    // Do not flush headers here: downstream attestation/canonical hooks
    // wrap res.end and must still see headersSent === false.
    if (typeof res.setHeader === 'function') {
      try {
        res.statusCode = status;
        for (const [k, v] of Object.entries(finalHeaders)) res.setHeader(k, v);
      } catch (_) { if (origWriteHead) origWriteHead(status, finalHeaders); }
    } else if (origWriteHead) {
      origWriteHead(status, finalHeaders);
    }
    const done = typeof chunk === 'function' ? chunk : (typeof enc === 'function' ? enc : cb);
    return origEnd(body, 'utf8', done);
  };
  return true;
}

module.exports = {
  CANONICAL, GLOBAL_NAV, fmtScore, scoreOrNull, priceLabel,
  buildProofManifest, transformHtml, shouldTransform, installHtmlTransform, escAttr,
};
