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
  if (value == null || value === '') return 'not measured yet';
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
    out = out.replace(/\b(?:76|79|84|86|87)(\+)?(\s+(?:(?:commercial|autonomous|live|buyable|instant|digital)\s+){0,2}(?:services|SKUs|products|modules|offers|deliverables|module store)\b)/gi,
      (m, plus, noun) => String(count) + noun);
    out = out.replace(/\b(?:76|79|84|86|87)-(service|SKU|product)\b/gi,
      (m, noun) => String(count) + '-' + noun);
    out = out.replace(/\ball\s+(?:76|79|84|86|87)\b/gi, 'all ' + count);
    out = out.replace(/\bUnicorn Store \((?:76|79|84|86|87)\)/gi, 'Unicorn Store (' + count + ')');
  }

  // Payment rails + counts consistency (audit 2026-12-21): live truth is
  // /api/payment/methods — BTC (-10%), PayPal and NOWPayments operational,
  // Stripe not configured. Copy-only; checkout logic untouched.
  out = out.replace(/Bitcoin is live\. Card and PayPal appear on checkout when they are configured\./g,
    'Bitcoin (-10%), PayPal, and NOWPayments (multi-crypto + card) are live at checkout.');
  out = out.replace(/Cards\/PayPal appear only when those rails are configured live\./g,
    'PayPal and NOWPayments (multi-crypto + card) are live at the list price; Bitcoin pays 10% less.');
  out = out.replace(/Card and PayPal pay the list price when configured\./g,
    'PayPal and NOWPayments (card/crypto) pay the list price.');
  out = out.replace(/Card and PayPal pay the list price when they are configured\./g,
    'PayPal and NOWPayments (card/crypto) pay the list price.');
  out = out.replace(/Bitcoin is the live (?:payment )?rail\. Card and PayPal (?:appear|show)(?: on checkout)? only when they are configured\./g,
    'Bitcoin (-10%), PayPal, and NOWPayments (multi-crypto + card) are live at checkout.');
  out = out.replace(/Bitcoin live · card and PayPal when configured/g,
    'Bitcoin (-10%) · PayPal · NOWPayments (card/crypto) live');
  out = out.replace(/BTC direct is primary\. PayPal and NOWPayments appear only when[^<.]+\./g,
    'Bitcoin (-10%), PayPal, and NOWPayments (multi-crypto + card) are live at checkout. There is no direct Stripe rail; card goes through NOWPayments/PayPal.');
  out = out.replace(/PayPal and NOWPayments are optional integrations that can be configured later[^<.]+\./g,
    'PayPal and NOWPayments (multi-crypto + card) are live at checkout; there is no direct Stripe rail.');
  out = out.replace(/\b21 Live Tools\b/g, '27 Live Tools');
  // Services breakdown must sum to the catalog: drop partial tier sums.
  out = out.replace(/(\d+ live products) · \d+ instant · \d+ professional · \d+ enterprise/g,
    '$1 across instant, professional, frontier, industry, dropship and enterprise tiers');

  // Homepage honesty (audit 2026-12-21): unmeasured savings/SLA/latency and
  // neuron/module counts are qualified to the measured truth. The routing
  // benchmark publishes savingsClaim: null (fixture only, no provider
  // called); the module registry publishes 926 rows (2 live, 15 prototype,
  // 572 dormant, 337 shim/alias). Copy-only.
  out = out.replace(/94\.4% Net Savings/g, 'Savings not measured (savingsClaim: null)');
  out = out.replace(/70\.0% Net Capital Saved/g, 'Illustrative simulator assumption — savings not measured');
  out = out.replace(/99\.999% SLA/g, 'SLA per SOW (uptime not measured to 99.999%)');
  out = out.replace(/zero-downtime hot-reload/g, 'hot-reload (downtime not measured)');
  out = out.replace(/728 Neurons Online/g, 'Module registry: 926 rows (2 live, 15 prototype, 572 dormant, 337 shim/alias)');
  out = out.replace(/728 Neurons Active · 8 Corridors Ready · Zero Defects/g,
    '926 registry rows: 2 live, 15 prototype, 572 dormant, 337 shim/alias — see /modules');
  out = out.replace(/all 728 active neurons/g, 'the published module registry rows');
  out = out.replace(/31 core manifest modules &amp; 900\+ Unicorn modules/g,
    '926 module-registry rows (2 live, 15 prototype, 572 dormant, 337 shim/alias)');
  out = out.replace(/31 core manifest modules & 900\+ Unicorn modules/g,
    '926 module-registry rows (2 live, 15 prototype, 572 dormant, 337 shim/alias)');
  out = out.replace(/900\+ Unicorn modules/g, '926 module-registry rows (mostly dormant/shim)');
  out = out.replace(/sub-3ms pulse/g, 'pulse (latency not measured)');
  out = out.replace(/in under 3\.5ms/g, '(latency not measured)');
  out = out.replace(/&lt; 3\.1 ms/g, 'not measured');
  out = out.replace(/< 3\.1 ms/g, 'not measured');
  out = out.replace(/100% Untampered/g, 'hash-verifiable in your browser');
  if (route === '/' && out.includes('id="arbitrageMatrix"') && !out.includes('data-honesty-note="savings"')) {
    out = out.replace('id="arbitrageMatrix"', 'id="arbitrageMatrix" data-honesty-note="savings"');
    out = out.replace(/(<section id="arbitrageMatrix"[^>]*>)/,
      '$1<p data-honesty-note="savings" style="margin:12px 0;color:var(--ink-dim)">Honesty note: model prices below are illustrative fixtures, not a live provider comparison. No provider was called and no savings are claimed — the published routing benchmark sets savingsClaim: null. See <a href="/llm-routing-benchmark">/llm-routing-benchmark</a>.</p>');
  }

  // One refund.
  out = out.replace(/\b30-day (?:outcome |money-back )?guarantee\b/gi, '14-day fix-or-refund guarantee');
  out = out.replace(/\b30-day money-back\b/gi, '14-day fix-or-refund');
  out = out.replace(/\brefund(?:s|ed)? within 30 days\b/gi, 'fix-or-refund within 14 days');
  out = out.replace(/\bNo questions asked\.?/g, 'Fix-or-refund within 14 days if it is not as described.');
  out = out.replace(/\bno questions asked\b/gi, 'fix-or-refund within 14 days');

  // One price per product (label-level; checkout prices come from the shelf).
  // Function replacers: a '$' in a replacement string is a group reference
  // and would corrupt prices ('Fix Pack $19' -> 'Fix Pack 9').
  out = out.replace(/(Fix Pack[^<$]{0,24}?)\$(?:29|49)\b/g, (m, pre) => pre + '$' + CANONICAL.fixPackUsd);
  out = out.replace(/\$49(\s+(?:Drop-In\s+)?Fix Pack)/g, (m, post) => '$' + CANONICAL.fixPackUsd + post);
  out = out.replace(/\$129(?!\d)(\s*(?:\/mo\s*)?(?:drift[- ]shield|monitor))/gi, (m, post) => '$' + CANONICAL.monitorUsdMonthly + '/mo' + post);
  out = out.replace(/(Monitor[^<$]{0,24}?)\$49(?!\d|\s*\/mo|\.\d)/g, (m, pre) => pre + '$' + CANONICAL.monitorUsdMonthly + '/mo');

  // Leaderboard alias: internal links point at the canonical index.
  out = out.replace(/href="\/leaderboard"/g, 'href="/index/ai-readiness"');
  // Marketplace merge: internal links point at the bundles section of
  // the one catalog instead of relying on the 301.
  out = out.replace(/href="https:\/\/zeusai\.pro\/marketplace(?:\/unicorn)?\/?(?:\?[^"]*)?"/g, 'href="/services#bundles"');
  out = out.replace(/href="\/marketplace(?:\/unicorn)?\/?(?:\?[^"]*)?"/g, 'href="/services#bundles"');

  // Phase 2 homepage defragmentation below the hero: one featured-services
  // section (the Six strip, derived total), not Three + Six repeating the
  // audit card and an enterprise kickoff card. Enterprise / API-cost
  // sections are demoted into collapsed disclosures: same ids, links and
  // content, no longer competing with the scan -> audit -> monitor promise.
  if (route === '/') {
    out = out.replace(/<section id="homeDoors"[\s\S]*?<\/section>/, '');
    for (const [id, label] of [
      ['arbitrageMatrix', 'For API-cost buyers: LLM routing & arbitrage'],
      ['roiSimulator', 'For enterprise buyers: ROI & token-hedge simulator'],
      ['instantAudit', 'For enterprise buyers: AI cost & architecture audit'],
    ]) {
      const re = new RegExp('<section id="' + id + '"(?![^>]*data-demoted)([\\s\\S]*?)<\\/section>');
      out = out.replace(re, (m) => '<details data-demoted="enterprise-api-cost" style="margin:32px 0 0">'
        + '<summary style="cursor:pointer;font-weight:700;padding:14px 18px">' + label + '</summary>'
        + m.replace('<section id="' + id + '"', '<section id="' + id + '" data-demoted="1"')
        + '</details>');
    }
  }

  // Lazy below-fold images; hero (fetchpriority=high) stays eager.
  out = out.replace(/<img(?![^>]*\bloading=)(?![^>]*fetchpriority="high")([^>]*)>/gi,
    '<img loading="lazy" decoding="async"$1>');

  if (!out.includes('data-rearrangement="1"')) {
    const hash = crypto.createHash('sha256').update(out).digest('hex').slice(0, 32);
    const head = '<meta name="trustpilot-one-time-domain-verification-id" content="ce1252d1-f339-42ad-a24c-aaab35dbf6f3"/>'
      + '<meta name="gridinsoft-key" content="6m3q3wtsvvp0ep7u4pjtwvfov3gdatcbxdqeplhgxa08fl1ia5xq4ye62g5n4tu4"/>'
      + '<meta name="zeusai:proof-manifest" content="' + CANONICAL.manifestPath + '" data-rearrangement="1"/>'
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
        + ' — bundle savings are quoted before payment and prices stay the shelf prices above. The old marketplace URLs redirect to this section; there is no second store or second price list.</p></section>';
      out = /<\/main>/i.test(out) ? out.replace(/<\/main>/i, bundles + '</main>') : out + bundles;
    }
    // Phase 2 detail pages: same derived catalog count + one refund label
    // on every /services/<sku>, whatever the underlying template rendered.
    // Label-only: price/checkout markup is never rewritten here.
    if (/^\/services\/[a-z0-9][a-z0-9-]*$/.test(route) && !out.includes('data-rearrangement-detail="1"')) {
      const strip = '<aside data-rearrangement-detail="1" aria-label="Catalog and refund" style="margin:24px auto;max-width:1180px;padding:14px 20px">'
        + '<p>One catalog'
        + (Number.isFinite(count) && count > 0 ? ' of ' + count + ' services' : '')
        + ' at the shelf price above. Fix-or-refund within 14 days if the deliverable is not as described; see <a href="/refund">/refund</a>. '
        + 'Prices and proof: <a href="' + CANONICAL.manifestPath + '">signed price/proof manifest</a>.</p></aside>';
      out = /<\/main>/i.test(out) ? out.replace(/<\/main>/i, strip + '</main>') : out.replace(/<\/body>/i, strip + '</body>');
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

// Safety scope: marketing/defragmentation surfaces plus (phase 2, separately
// verified) /services/<sku> detail pages for count/price-label/refund
// consistency only. Money paths stay untouched by the transform: no /buy,
// no /checkout, no /products, no academy sub-pages. The old bundle-
// composer URL 301s to /services#bundles (sovereign-extensions).
const TRANSFORM_ROUTES = [
  /^\/$/, /^\/services$/, /^\/services\/[a-z0-9][a-z0-9-]*$/, /^\/pricing$/,
  /^\/social-network$/, /^\/academy$/,
  /^\/flagship$/, /^\/enterprise$/, /^\/tools(\/.*)?$/, /^\/docs$/,
  /^\/index\/ai-readiness$/, /^\/refund$/, /^\/terms$/, /^\/trust-safety$/,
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
  const origSetHeader = typeof res.setHeader === 'function' ? res.setHeader.bind(res) : null;
  const origRemoveHeader = typeof res.removeHeader === 'function' ? res.removeHeader.bind(res) : null;
  const origGetHeaders = typeof res.getHeaders === 'function' ? res.getHeaders.bind(res) : null;
  let status = 200;
  let buffering = null; // null=undecided, true=buffer, false=passthrough
  let ended = false;
  let finalizing = false; // downstream hooks may re-frame after we hand off
  const chunks = [];
  // Headers captured from every path a handler can use: writeHead object/array,
  // setHeader (Express res.send / legacy senders), and whatever upstream hooks
  // already set internally (res.getHeaders()).
  const captured = {}; // lowercase name -> [originalName, value]
  const capture = (name, value) => {
    if (name == null || value == null) return;
    captured[String(name).toLowerCase()] = [String(name), value];
  };
  const captureAll = (hdrs) => {
    if (!hdrs) return;
    if (Array.isArray(hdrs)) {
      for (let i = 0; i + 1 < hdrs.length; i += 2) capture(hdrs[i], hdrs[i + 1]);
    } else if (typeof hdrs === 'object') {
      for (const [k, v] of Object.entries(hdrs)) capture(k, v);
    }
  };
  const snapshotInternal = () => {
    // Fill only gaps: headers captured from writeHead/setHeader are newer
    // than whatever upstream hooks set internally (e.g. a stale Link header
    // must not clobber the handler's prefetch Link).
    try {
      if (!origGetHeaders) return;
      for (const [k, v] of Object.entries(origGetHeaders() || {})) {
        if (!captured[String(k).toLowerCase()]) capture(k, v);
      }
    } catch (_) {}
  };
  const headerValue = (name) => {
    const row = captured[name];
    return row ? String(Array.isArray(row[1]) ? row[1][0] : row[1]) : '';
  };
  const decide = () => {
    snapshotInternal();
    const ct = headerValue('content-type');
    const enc = headerValue('content-encoding').toLowerCase();
    // Only plain 200 HTML is transformed; pre-compressed or non-HTML passes
    // through untouched so framing/encoding can never be corrupted.
    buffering = /text\/html/i.test(ct) && status === 200 && (!enc || enc === 'identity');
    return buffering;
  };
  if (origSetHeader) {
    res.setHeader = function (name, value) {
      capture(name, value);
      // While buffering is still possible, never let a stale Content-Length /
      // ETag reach the socket: the transformed body has a different length.
      // The exact length is set once, at end, from the final body.
      const lower = String(name || '').toLowerCase();
      if (!finalizing && buffering !== false && (lower === 'content-length' || lower === 'etag')) return res;
      return origSetHeader(name, value);
    };
  }
  if (origRemoveHeader) {
    res.removeHeader = function (name) {
      delete captured[String(name || '').toLowerCase()];
      return origRemoveHeader(name);
    };
  }
  if (origWriteHead) {
    res.writeHead = function (code, reason, hdrs) {
      // Node's implicit-header path calls res.writeHead() from inside the
      // real res.end(); once we hand off downstream that call must flush,
      // otherwise the body goes out with no status line/headers at all.
      if (finalizing) return origWriteHead(code, reason, hdrs);
      let headers = hdrs;
      if (reason && typeof reason === 'object') { headers = reason; reason = undefined; }
      status = code || status;
      captureAll(headers);
      if (buffering === null) decide();
      if (!buffering) {
        return reason !== undefined ? origWriteHead(code, reason, headers) : origWriteHead(code, headers);
      }
      // Hold the flush, but mirror headers internally (minus length/etag) so
      // downstream hooks that read res.getHeader('Content-Type') still work.
      if (origSetHeader) {
        for (const [lower, [name, value]] of Object.entries(captured)) {
          if (lower === 'content-length' || lower === 'etag' || lower === 'transfer-encoding') continue;
          try { origSetHeader(name, value); } catch (_) {}
        }
      }
      try { res.statusCode = status; } catch (_) {}
      return res;
    };
  }
  if (origWrite) {
    res.write = function (chunk, enc, cb) {
      if (finalizing) return origWrite(chunk, enc, cb);
      if (buffering === null) { status = res.statusCode || status; decide(); }
      if (!buffering) return origWrite(chunk, enc, cb);
      if (chunk) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk), typeof enc === 'string' ? enc : 'utf8'));
      if (typeof enc === 'function') enc();
      if (typeof cb === 'function') cb();
      return true;
    };
  }
  res.end = function (chunk, enc, cb) {
    if (ended) return res;
    ended = true;
    if (buffering === null) { status = res.statusCode || status; decide(); }
    if (!buffering) return origEnd(chunk, enc, cb);
    if (chunk && typeof chunk !== 'function') {
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk), typeof enc === 'string' ? enc : 'utf8'));
    }
    let body = Buffer.concat(chunks).toString('utf8');
    try { body = transformHtml(body, opts); } catch (_) { /* serve original */ }
    snapshotInternal();
    const finalHeaders = {};
    for (const [lower, [name, value]] of Object.entries(captured)) {
      if (lower === 'content-length' || lower === 'etag' || lower === 'transfer-encoding') continue;
      finalHeaders[name] = value;
    }
    if (!Object.keys(finalHeaders).some((k) => k.toLowerCase() === 'cache-control')) {
      finalHeaders['Cache-Control'] = 'public, max-age=60, stale-while-revalidate=300';
    }
    finalHeaders['X-ZeusAI-Rearrangement'] = '1';
    // Exact framing for the transformed body. Downstream attestation /
    // freshness hooks re-derive this from the chunk they finally send
    // (Buffer.byteLength), and compression removes it when it encodes.
    finalHeaders['Content-Length'] = Buffer.byteLength(body, 'utf8');
    if (origRemoveHeader) {
      try { origRemoveHeader('Content-Length'); } catch (_) {}
      try { origRemoveHeader('ETag'); } catch (_) {}
      try { origRemoveHeader('Transfer-Encoding'); } catch (_) {}
    }
    if (origSetHeader && !res.headersSent) {
      try {
        res.statusCode = status;
        for (const [k, v] of Object.entries(finalHeaders)) origSetHeader(k, v);
      } catch (_) { if (origWriteHead && !res.headersSent) origWriteHead(status, finalHeaders); }
    } else if (origWriteHead && !res.headersSent) {
      origWriteHead(status, finalHeaders);
    }
    const done = typeof chunk === 'function' ? chunk : (typeof enc === 'function' ? enc : cb);
    finalizing = true;
    return origEnd(body, 'utf8', done);
  };
  return true;
}

module.exports = {
  CANONICAL, GLOBAL_NAV, fmtScore, scoreOrNull, priceLabel,
  buildProofManifest, transformHtml, shouldTransform, installHtmlTransform, escAttr,
};

