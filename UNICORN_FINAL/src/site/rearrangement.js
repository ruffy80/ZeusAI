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

/**
 * Homepage power atlas (2026-12-21): the first screen keeps one funnel
 * (free scan -> $49 audit); immediately under it, the full platform behind
 * that funnel is visible and comparable. Every number is either derived
 * from the shelf count passed in, a published canonical price, or the
 * honest registry census (926 rows, mostly dormant/shim — never "926 live
 * modules"). Prototypes are labelled prototype; no savings, revenue,
 * client or autonomy claim is invented here.
 */
function priceLadderHtml() {
  const rung = (href, label) => '<a href="' + href + '"><b>' + label + '</b></a>';
  return '<p class="zpa-ladder" aria-label="Price ladder">'
    + rung('/tools/ai-readiness-audit', 'Free scan') + '<i>→</i>'
    + rung('/checkout/?plan=unicorn%3Allms-express', '$9 Express') + '<i>→</i>'
    + rung('/checkout/?plan=unicorn%3Aai-fix-pack', '$19 Fix Pack') + '<i>→</i>'
    + rung('/services/instant-website-audit', '$49 Audit') + '<i>→</i>'
    + rung('/services/instant-website-audit-monitor', '$49/mo Monitor') + '<i>→</i>'
    + rung('/services/instant-citation-monitor-starter', '$99/mo Citation Monitor') + '<i>→</i>'
    + rung('/academy', '$99/mo Academy Pro') + '<i>→</i>'
    + rung('/services#bundles', '$149–$699/mo Agency') + '<i>→</i>'
    + rung('/services/instant-brand-monitor-starter', '$349/mo Brand Monitor') + '<i>→</i>'
    + rung('/services/hospitality-os', 'Industry OS from $2,499') + '<i>→</i>'
    + rung('/enterprise-pilot', '$2,500 Enterprise pilot')
    + '<span>· Bitcoin −10% · PayPal / card / NOWPayments · fix-or-refund within 14 days</span></p>';
}

// WP-072: honest, dated comparison against verified measurement-only trackers
// (prices checked 2026-12-26 in docs/agents/WORK_PLAN.md §3G). Zero invented
// numbers and explicit "citations: not measured" disclosure until WP-067 opens.
function monitorComparisonHtml() {
  return '<section id="monitorCompareWp072" data-wp="WP-072" aria-label="Monitor comparison" style="margin:24px auto;max-width:1180px;padding:18px 20px;border:1px solid rgba(92,255,192,.28);border-radius:16px;background:rgba(7,13,29,.92);color:#e2ecff">'
    + '<p style="margin:0;font-size:11px;font-weight:800;letter-spacing:.08em;text-transform:uppercase;color:#5cffc0">WP-072 · Honest comparison · competitor prices checked 2026-12-26</p>'
    + '<h2 style="margin:6px 0 10px;font-size:22px;color:#fff">The $49/mo monitor that pairs drift checks with the fix path</h2>'
    + '<div style="overflow-x:auto"><table style="width:100%;border-collapse:collapse;font-size:13.5px;text-align:left">'
    + '<thead><tr style="border-bottom:1px solid rgba(148,163,184,.35);color:#fff">'
    + '<th style="padding:8px">Product</th><th style="padding:8px">Entry price</th><th style="padding:8px">Primary scope</th><th style="padding:8px">Fix files &amp; signed Proof-of-Fix</th></tr></thead><tbody>'
    + '<tr style="border-bottom:1px solid rgba(92,255,192,.25);background:rgba(0,255,163,.06)"><td style="padding:8px"><b>ZeusAI Monthly Monitor</b></td><td style="padding:8px"><b>$49/mo</b> per domain (−10% BTC)</td><td style="padding:8px">Readiness drift + security headers (<i>citations: not measured yet</i>)</td><td style="padding:8px">Included fix path ($19 Fix Pack / $299 DFY) + Ed25519 receipt</td></tr>'
    + '<tr style="border-bottom:1px solid rgba(148,163,184,.2)"><td style="padding:8px">SE Visible Basic</td><td style="padding:8px">$89/mo</td><td style="padding:8px">Measurement-only tracker</td><td style="padding:8px">Not included</td></tr>'
    + '<tr style="border-bottom:1px solid rgba(148,163,184,.2)"><td style="padding:8px">Peec Starter</td><td style="padding:8px">$95/mo</td><td style="padding:8px">Measurement-only tracker</td><td style="padding:8px">Not included</td></tr>'
    + '<tr style="border-bottom:1px solid rgba(148,163,184,.2)"><td style="padding:8px">Semrush AI Toolkit</td><td style="padding:8px">$99/mo per domain (25 prompts)</td><td style="padding:8px">Measurement-only add-on</td><td style="padding:8px">Not included</td></tr>'
    + '<tr><td style="padding:8px">Similarweb AEO</td><td style="padding:8px">$99–$129/mo</td><td style="padding:8px">Measurement-only tracker</td><td style="padding:8px">Not included</td></tr>'
    + '</tbody></table></div>'
    + '<p style="margin:10px 0 0;font-size:12.5px;color:#b9c9ee">Honesty note: third-party prices are public snapshots checked 2026-12-26 and may change. ZeusAI measures technical readiness and header/schema flips; it does <b>not</b> guarantee search-engine citations or rankings. '
    + '<a href="/services/instant-website-audit-monitor" style="color:#5cffc0">Start Monthly Monitor ($49/mo) →</a> · '
    + '<a href="/services/instant-website-audit" style="color:#fff">Or begin with the $49 Audit</a></p></section>';
}

// WP-095: free scans are commoditised; differentiate paid steps on deployable
// fix files + re-scan + Ed25519 Signed Proof-of-Fix (plus agency/retainer tiers).
function freeFunnelDiffStripHtml() {
  return '<aside id="freeFunnelDiffWp095" data-wp="WP-095" aria-label="Why pay after a free scan" style="margin:18px auto 0;max-width:1180px;padding:14px 18px;border:1px solid rgba(255,224,138,.32);border-radius:14px;background:rgba(15,23,42,.92);color:#e2ecff;font-size:13.5px;line-height:1.55">'
    + '<strong style="color:#ffe08a">The scan is free everywhere. You pay for the fix and signed proof.</strong> '
    + 'Every paid rung delivers concrete artefacts — <a href="/checkout/?plan=unicorn%3Allms-express" style="color:#fff">$9 Express</a>, '
    + '<a href="/checkout/?plan=unicorn%3Aai-fix-pack" style="color:#fff">$19 Fix Pack</a>, '
    + '<a href="/services/instant-website-audit" style="color:#fff">$49 Full Audit</a>, or '
    + '<a href="/services#bundles" style="color:#fff">$299 DFY Starter</a> — followed by a re-scan and an Ed25519-verifiable Proof-of-Fix receipt (does not guarantee AI citations). '
    + 'For agencies and multi-domain teams: <a href="/services#bundles" style="color:#5cffc0">White-label retainers $149–$699/mo</a> or '
    + '<a href="/enterprise-pilot" style="color:#5cffc0">$2,500 Enterprise pilot</a>.</aside>';
}

function top3FlagshipInnovationsHtml() {
  const item = (rank, badge, title, lead, bullets, priceLine, primaryHref, primaryLabel, secondaryHref, secondaryLabel, accent) =>
    '<article class="zpa-top3-card" style="border-color:' + accent + '">'
    + '<div class="zpa-top3-head"><span class="zpa-top3-rank">' + rank + '</span><span class="zpa-top3-badge">' + badge + '</span></div>'
    + '<h3>' + title + '</h3>'
    + '<p class="zpa-top3-lead">' + lead + '</p>'
    + '<ul class="zpa-top3-list">' + bullets.map((b) => '<li>' + b + '</li>').join('') + '</ul>'
    + '<p class="zpa-top3-price">' + priceLine + '</p>'
    + '<div class="zpa-top3-actions">'
    + '<a class="zpa-top3-btn" href="' + primaryHref + '">' + primaryLabel + '</a>'
    + '<a class="zpa-top3-link" href="' + secondaryHref + '">' + secondaryLabel + '</a>'
    + '</div></article>';

  return '<div id="homeTop3Innovations" aria-label="Top 3 flagship innovations">'
    + '<div class="zpa-top3-intro">'
    + '<p class="zpa-top3-eyebrow">Top 3 Flagship Innovations · Proof before pay</p>'
    + '<h3>Three capabilities built to verify, not just claim</h3>'
    + '<p>Most tools stop at a dashboard. ZeusAI pairs free live diagnostics, install-ready files (no passwords required), '
    + 'SHA-256 deliverable manifests you can inspect before checkout, and standardized cryptographic receipts '
    + '(<code>Ed25519</code> + <code>ML-DSA-65</code>). Zero quantum hardware or AGI claimed.</p>'
    + '</div>'
    + '<div class="zpa-top3-grid">'
    + item(
      '01',
      'Verified Fix Guarantee',
      'AI-Readiness + Security, Proven Signed',
      'Free 12-point scan, install-ready fix files with zero passwords shared, independent re-scan, and an Ed25519-signed Proof-of-Fix receipt (POF/1.0).',
      [
        'Before/after FAIL → PASS receipt verifiable in any browser',
        'Deployable headers, robots, schema &amp; /llms.txt packs (file delivery $0)',
        'Fix-or-refund within 14 days; does not guarantee search citations',
      ],
      'Free scan · $49 Audit (BTC $44.10) · $299 DFY (BTC $269.10) · $49/mo Monitor',
      '/tools/ai-readiness-audit',
      'Run free 12-point scan →',
      '/services/instant-website-audit',
      'See $49 Audit',
      'rgba(92,255,192,.48)'
    )
    + item(
      '02',
      'Agent Flight Recorder &amp; Firewall',
      'Govern AI Agents With Signed Receipts',
      'Safety invariants, anti-oscillation loop breaker, prompt-injection boundary flags, SHA-256 provenance, and dual Ed25519 + ML-DSA-65 signing.',
      [
        'DGG-PROOF/1.0 ledger (zero npm deps; optional SQLite persistence)',
        'MCP-TRUST-ENVELOPE/1.0 provenance &amp; boundary flags on 28 MCP tools',
        'HYBRID-PQ-ATTEST/1.0 dual-signature anti-downgrade AND-verification',
      ],
      'Kits $99 / $249 / $299 · All 3 Bundle $499 (BTC $449.10 · Save $148)',
      '/checkout/?plan=instant-security-pqc-governance-bundle',
      'Get all 3 kits ($499) →',
      '/security-audit',
      'Inspect SHA-256 manifests',
      'rgba(125,211,252,.48)'
    )
    + item(
      '03',
      'Public Verifiable Badge',
      'Audit Headers, TLS PQC &amp; Files Free',
      'Stateless live verifier for HTTP security headers, TLS 1.3 X25519MLKEM768 readiness, and HYBRID-PQ-ATTEST/1.0 envelopes — zero keys stored.',
      [
        'Live header check (HSTS, CSP, COOP/CORP, Referrer-Policy)',
        'Inspect exact byte size, runtime &amp; SHA-256 manifest before paying',
        'Dated sample audit &amp; public Ed25519 witness verification',
      ],
      '$0 free public tool · No account required · 28 MCP tools',
      '/security-audit',
      'Open free verifier ($0) →',
      '/samples/website-audit',
      'View dated sample',
      'rgba(255,224,138,.48)'
    )
    + '</div>'
    + '<div id="homeGlobalScanners" aria-label="Three free global scanners and automated CLI kits" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(220px,100%),1fr));gap:10px;margin-top:14px">'
    + '<a href="/ai-skill-safety" style="display:block;padding:10px 12px;border-radius:12px;border:1px solid rgba(92,255,192,.35);background:rgba(5,11,24,.9);text-decoration:none;color:#ebf1ff;font-size:12.5px;line-height:1.45"><b style="color:#5cffc0;display:block">AI Skill &amp; MCP Safety ($0 → $99 kit)</b>Check SKILL.md &amp; MCP JSON for injection, pipe-to-shell &amp; secrets.</a>'
    + '<a href="/scam-shield" style="display:block;padding:10px 12px;border-radius:12px;border:1px solid rgba(125,211,252,.35);background:rgba(5,11,24,.9);text-decoration:none;color:#ebf1ff;font-size:12.5px;line-height:1.45"><b style="color:#7dd3fc;display:block">Scam &amp; Clone Shield ($0 → $79 kit)</b>Offline check for Punycode, mixed-script spoofs &amp; lookalike links.</a>'
    + '<a href="/accessibility-audit" style="display:block;padding:10px 12px;border-radius:12px;border:1px solid rgba(255,224,138,.35);background:rgba(5,11,24,.9);text-decoration:none;color:#ebf1ff;font-size:12.5px;line-height:1.45"><b style="color:#ffe08a;display:block">EAA / WCAG 2.2 AA Audit ($0 → $79 kit)</b>Source-code HTML/CSS &amp; contrast fixes — zero fake overlays.</a>'
    + '</div>'
    + '<p class="zpa-top3-foot">'
    + '<b>Proof before pay:</b> inspect dated samples, SHA-256 file manifests, and signed receipts before checkout. '
    + 'Bitcoin (−10%) · PayPal · NOWPayments (card/crypto) live · File delivery $0 · fix-or-refund within 14 days.'
    + '</p>'
    + '</div>';
}

function powerAtlasHtml(count) {
  const services = Number.isFinite(count) && count > 0 ? String(count) : '77';
  const card = (href, tag, title, body, price) =>
    '<a class="zpa-card" href="' + href + '"><span class="zpa-tag">' + tag + '</span>'
    + '<strong>' + title + '</strong><span class="zpa-body">' + body + '</span>'
    + '<span class="zpa-price">' + price + '</span></a>';
  return '<section id="homePowerAtlas" aria-label="The full ZeusAI platform" style="margin:36px auto 0;max-width:1180px;padding:0 20px;box-sizing:border-box">'
    + '<style>'
    + '.zpa-stats{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px;margin:16px 0 0;max-width:640px}'
    + '.zpa-stat{border:1px solid rgba(0,255,163,.35);background:rgba(7,13,29,.94);border-radius:14px;padding:10px 12px;min-width:0}'
    + '.zpa-stat b{display:block;font-size:22px;line-height:1.1;color:#fff}'
    + '.zpa-stat span{display:block;font-size:12px;line-height:1.4;color:#d7e6ff;margin-top:3px}'
    + '#homeTop3Innovations{margin:20px 0 22px;padding:18px;border-radius:18px;border:1px solid rgba(92,255,192,.35);background:linear-gradient(145deg,rgba(7,16,34,.97),rgba(12,24,48,.95))}'
    + '.zpa-top3-eyebrow{margin:0;font-size:11px;font-weight:800;letter-spacing:.09em;text-transform:uppercase;color:#ffe08a}'
    + '.zpa-top3-intro h3{margin:6px 0 0;font-size:clamp(20px,2.8vw,28px);line-height:1.18;color:#fff}'
    + '.zpa-top3-intro p{margin:8px 0 0;max-width:920px;font-size:13.5px;line-height:1.58;color:#dbeafe}'
    + '.zpa-top3-intro code{color:#5cffc0;font-size:12.5px}'
    + '.zpa-top3-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px;margin-top:16px}'
    + '.zpa-top3-card{display:flex;flex-direction:column;gap:8px;min-width:0;padding:16px;border-radius:16px;border:1px solid rgba(92,255,192,.42);background:rgba(5,11,24,.94)}'
    + '.zpa-top3-head{display:flex;align-items:center;gap:8px;flex-wrap:wrap}'
    + '.zpa-top3-rank{display:inline-flex;align-items:center;justify-content:center;min-width:28px;height:24px;padding:0 7px;border-radius:999px;background:#5cffc0;color:#05101c;font-size:11.5px;font-weight:900}'
    + '.zpa-top3-badge{font-size:10.5px;font-weight:800;letter-spacing:.06em;text-transform:uppercase;color:#7dd3fc}'
    + '.zpa-top3-card h3{margin:0;font-size:17px;line-height:1.25;color:#fff}'
    + '.zpa-top3-lead{margin:0;font-size:13.5px;line-height:1.52;color:#e2ecff}'
    + '.zpa-top3-list{margin:0;padding-left:18px;font-size:12.5px;line-height:1.5;color:#cbd5e1;display:flex;flex-direction:column;gap:4px}'
    + '.zpa-top3-price{margin:auto 0 0;padding-top:8px;border-top:1px solid rgba(148,163,184,.2);font-size:12.5px;font-weight:800;line-height:1.45;color:#ffe08a}'
    + '.zpa-top3-actions{display:flex;flex-wrap:wrap;align-items:center;gap:8px;margin-top:6px}'
    + '.zpa-top3-btn{display:inline-flex;align-items:center;justify-content:center;padding:8px 12px;border-radius:10px;background:#5cffc0;color:#05101c;font-size:12.5px;font-weight:800;text-decoration:none;white-space:nowrap}'
    + '.zpa-top3-link{font-size:12.5px;font-weight:700;color:#7dd3fc;text-decoration:underline;text-underline-offset:3px;white-space:nowrap}'
    + '.zpa-top3-foot{margin:14px 0 0;padding-top:12px;border-top:1px solid rgba(148,163,184,.2);font-size:12.5px;line-height:1.5;color:#cbd5e1}'
    + '.zpa-top3-foot b{color:#5cffc0}'
    + '.zpa-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px;margin-top:18px}'
    + '.zpa-card{display:flex;flex-direction:column;gap:6px;min-width:0;padding:16px;border-radius:16px;text-decoration:none;'
    + 'border:1px solid rgba(125,211,252,.28);background:linear-gradient(160deg,rgba(0,255,163,.08),rgba(56,189,248,.06) 55%,rgba(138,92,255,.10))}'
    + '.zpa-card strong{color:#fff;font-size:16px;line-height:1.3}'
    + '.zpa-tag{font-size:10.5px;font-weight:800;letter-spacing:.07em;text-transform:uppercase;color:#5cffc0}'
    + '.zpa-body{font-size:13.5px;line-height:1.55;color:#e2ecff}'
    + '.zpa-price{margin-top:auto;font-size:13px;font-weight:800;color:#ffe08a}'
    + '.zpa-ladder{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-top:18px;font-size:13px;color:#dbeafe}'
    + '.zpa-ladder b{color:#fff}.zpa-ladder i{font-style:normal;color:#5cffc0;font-weight:800}.zpa-ladder a{color:#fff;text-decoration:underline;text-underline-offset:3px}'
    + '.zpa-proof{display:flex;flex-wrap:wrap;gap:8px;margin-top:16px}.zpa-proof a{color:#07101f;background:#5cffc0;font-weight:800;font-size:12.5px;padding:8px 12px;border-radius:999px;text-decoration:none}'
    + '@media(max-width:768px){#homeTop3Innovations{padding:14px}.zpa-top3-grid{grid-template-columns:minmax(0,1fr);gap:10px}.zpa-top3-card{padding:14px}.zpa-top3-btn,.zpa-top3-link{white-space:normal}.zpa-stats{grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}.zpa-stat{padding:8px 10px}.zpa-grid{grid-template-columns:minmax(0,1fr);gap:10px}.zpa-card{padding:14px}.zpa-ladder{gap:6px;font-size:12.5px}'
    + '.zpa-stat b{font-size:20px}}'
    + '</style>'
    + '<p style="margin:0;font-size:11px;font-weight:800;letter-spacing:.09em;text-transform:uppercase;color:#5cffc0">The Unicorn behind the scan</p>'
    + '<h2 style="margin:8px 0 0;font-size:clamp(26px,4vw,42px);line-height:1.12;color:#fff">One audit in front. <span style="color:#5cffc0">A full AI commerce platform</span> behind it.</h2>'
    + '<p style="margin:12px 0 0;max-width:820px;font-size:15px;line-height:1.65;color:#e2ecff">'
    + services + ' buyable services, 28 MCP tools for AI agents, signed Proof-of-Fix receipts, '
    + 'white-label for agencies, an Academy with verifiable certificates, ZeusAI Social, and a public module registry. '
    + 'Proof first: dated sample, signed receipts, public benchmark and registry — inspect before you pay.</p>'
    + '<p class="zpa-proof"><a href="/samples/website-audit">Dated sample</a>'
    + '<a href="/.well-known/zeusai-proof-manifest.json">Signed proof example</a>'
    + '<a href="/refund">Signed refund promise</a><a href="/witness">Verify a signature</a>'
    + '<a href="/llm-routing-benchmark">Public benchmark</a><a href="/modules">Module registry</a><a href="/pricing">Full pricing</a></p>'
    + top3FlagshipInnovationsHtml()
    + '<div class="zpa-grid">'
    + card('/services/instant-website-audit', 'Live · Hero', 'Audit → Fix → Prove it signed',
        'Free 12-point scan, full SEO / AI-search &amp; security report, ready-to-deploy fix files, Ed25519 Proof-of-Fix receipt.', '$49 one-time · sample first')
    + card('/services/instant-website-audit-monitor', 'Live · Recurring', 'Monthly Monitor',
        'Baseline, drift detection and alerts when AI engines or security headers change on your domain.', '$49/mo per domain')
    + card('/pricing', 'Live · Premium', 'Premium Monitors & Industry OS',
        'AI Citation & Competitor Monitor from $99/mo, RAG Chatbot Hosted from $149/mo, Brand Impersonation & Phishing Monitor from $349/mo, and Industry OS suites for 18 verticals.', 'from $99/mo · OS from $2,499')
    + card('/services#bundles', 'Live · Agencies', 'Agency White-Label',
        'Audits and monitoring under your brand, for 5, 20 or 50 client sites, with signed proof you can resell.', '$149–$699/mo')
    + card('/services#bundles', 'Live · Done for you', 'Done-For-You Fix',
        'We apply the fix pack for you and rescan until the gap closes — or the receipt says it has not yet.', '$299–$999 per site')
    + card('/academy', 'Live · Education', 'Academy &amp; Certification',
        'Six campuses, signed lessons and Ed25519 certificates anyone can verify. No income promises.', 'Free · $29/$99/mo · cert $149')
    + card('/social-network', 'Live · Innovation', 'ZeusAI Social',
        'Signed purchasable posts, intent feed, attention receipts and a portable reputation passport. Zero ads.', 'Same shelf price &amp; checkout')
    + card('/llm-routing-benchmark', 'Prototype · Honest', 'Swarm &amp; LLM Routing',
        'Multi-model cascade with a public, reproducible fixture benchmark you can inspect before buying.', 'See the benchmark')
    + card('/modules', 'Registry · Comparable', 'Module Registry &amp; Buyable Map',
        '926 registry rows — 2 live, 127 prototype, 460 dormant, 337 shim/alias — each row comparable, priced only where complete.', 'Inspect the registry')
    + card('/enterprise-pilot', 'Pilot · Enterprise', 'Enterprise Pilot',
        'A narrow paid pilot through an approved channel: 20 domains, 90 days, measured proof before any portfolio contract.', '$2,500 kickoff, credited')
    + '</div>'
    + priceLadderHtml()
    + '</section>';
}

function heroPowerStatsHtml(count) {
  const services = Number.isFinite(count) && count > 0 ? String(count) : '77';
  const stat = (value, label) => '<div class="zpa-stat"><b>' + value + '</b><span>' + label + '</span></div>';
  return '<div id="heroPowerStats" aria-label="Platform at a glance">'
    + '<style>.zpa-stats{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px;margin:16px 0 0;max-width:640px}'
    + '.zpa-stat{border:1px solid rgba(0,255,163,.35);background:rgba(7,13,29,.94);border-radius:14px;padding:10px 12px;min-width:0;box-sizing:border-box}'
    + '.zpa-stat b{display:block;font-size:22px;line-height:1.1;color:#fff}'
    + '.zpa-stat span{display:block;font-size:12px;line-height:1.4;color:#d7e6ff;margin-top:3px}'
    + '@media(max-width:768px){.zpa-stats{grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}.zpa-stat{padding:8px 10px}.zpa-stat b{font-size:18px}}</style>'
    + '<div class="zpa-stats">'
    + stat(services, 'buyable services on the live shelf')
    + stat('28', 'MCP tools AI agents can call')
    + stat('926', 'registry rows, honestly labelled')
    + stat('Ed25519', 'signed proof, publicly verifiable')
    + '</div></div>';
}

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
    out = out.replace(/\b(?:76|79|82|84|86|87)(\+)?(\s+(?:(?:commercial|autonomous|live|buyable|instant|digital)\s+){0,2}(?:services|SKUs|products|modules|offers|deliverables|module store)\b)/gi,
      (m, plus, noun) => String(count) + noun);
    out = out.replace(/\b(?:76|79|82|84|86|87)-(service|SKU|product)\b/gi,
      (m, noun) => String(count) + '-' + noun);
    out = out.replace(/\ball\s+(?:76|79|82|84|86|87)\b/gi, 'all ' + count);
    out = out.replace(/\bUnicorn Store \((?:76|79|82|84|86|87)\)/gi, 'Unicorn Store (' + count + ')');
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
  out = out.replace(/\b21 Live Tools\b/g, '28 Live Tools');
  // Services breakdown must sum to the catalog: drop partial tier sums.
  out = out.replace(/(\d+ live products) · \d+ instant · \d+ professional · \d+ enterprise/g,
    '$1 across instant, professional, frontier, industry, dropship and enterprise tiers');

  // Homepage honesty (audit 2026-12-21): unmeasured savings/SLA/latency and
  // neuron/module counts are qualified to the measured truth. The routing
  // benchmark publishes savingsClaim: null (fixture only, no provider
  // called); the module registry publishes 926 rows (2 live, 127 prototype,
  // 460 dormant, 337 shim/alias). Copy-only.
  out = out.replace(/94\.4% Net Savings/g, 'Savings not measured (savingsClaim: null)');
  out = out.replace(/70\.0% Net Capital Saved/g, 'Illustrative simulator assumption — savings not measured');
  out = out.replace(/99\.999% SLA/g, 'SLA per SOW (uptime not measured to 99.999%)');
  out = out.replace(/zero-downtime hot-reload/g, 'hot-reload (downtime not measured)');
  out = out.replace(/728 Neurons Online/g, 'Module registry: 926 rows (2 live, 127 prototype, 460 dormant, 337 shim/alias)');
  out = out.replace(/728 Neurons Active · 8 Corridors Ready · Zero Defects/g,
    '926 registry rows: 2 live, 127 prototype, 460 dormant, 337 shim/alias — see /modules');
  out = out.replace(/all 728 active neurons/g, 'the published module registry rows');
  out = out.replace(/31 core manifest modules &amp; 900\+ Unicorn modules/g,
    '926 module-registry rows (2 live, 127 prototype, 460 dormant, 337 shim/alias)');
  out = out.replace(/31 core manifest modules & 900\+ Unicorn modules/g,
    '926 module-registry rows (2 live, 127 prototype, 460 dormant, 337 shim/alias)');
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

  // Legacy footer/tool + monitor slugs point at canonical routes (the
  // bare /tools/ai-readiness and sample-slug monitor URLs 404'd live).
  out = out.replace(/href="\/tools\/ai-readiness(\?[^"]*)?"/g, 'href="/tools/ai-readiness-audit$1"');
  out = out.replace(/href="\/services\/(?:website-audit-monitor|monthly-monitor|website-monitor)(\?[^"]*)?"/g,
    'href="/services/instant-website-audit-monitor$1"');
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


  // Homepage power: compact platform stats inside the hero (first screen,
  // under the one funnel promise) + the full ecosystem atlas as the second
  // screen, before the free-tools hub. Idempotent via the section ids.
  if (route === '/' && !out.includes('id="homePowerAtlas"')) {
    if (!out.includes('id="heroPowerStats"')) {
      out = out.replace(/(<p class="lead" id="dtHeroLead">[\s\S]*?<\/p>)/,
        (m) => m + heroPowerStatsHtml(count));
    }
    const atlas = powerAtlasHtml(count);
    if (out.includes('<section id="freeToolsHubHome"')) {
      out = out.replace('<section id="freeToolsHubHome"', atlas + '<section id="freeToolsHubHome"');
    } else if (/<\/main>/i.test(out)) {
      out = out.replace(/<\/main>/i, atlas + '</main>');
    }
  }

  if (route === '/pricing' && !out.includes('id="pricingLadder"')) {
    const ladder = '<section id="pricingLadder" aria-label="Price ladder" style="margin:92px auto 12px;max-width:1180px;padding:12px 20px">'
      + '<style>.zpa-ladder{display:flex;flex-wrap:wrap;gap:8px;align-items:center;font-size:13px;color:#e2ecff}.zpa-ladder a{color:#fff;text-decoration:underline;text-underline-offset:3px}.zpa-ladder i{font-style:normal;color:#5cffc0;font-weight:800}</style>'
      + priceLadderHtml() + '</section>';
    out = /<main[^>]*>/i.test(out) ? out.replace(/<main[^>]*>/i, (m) => m + ladder) : out.replace(/<body([^>]*)>/i, '<body$1>' + ladder);
  }

  // WP-072: honest dated Monitor comparison on /pricing and the Monitor SKU page.
  if ((route === '/pricing' || route === '/services/instant-website-audit-monitor') && !out.includes('id="monitorCompareWp072"')) {
    const cmp = monitorComparisonHtml();
    out = /<\/main>/i.test(out) ? out.replace(/<\/main>/i, cmp + '</main>') : out.replace(/<\/body>/i, cmp + '</body>');
  }

  // WP-095: differentiate free scan -> paid Fix + Signed Proof.
  if ((route === '/tools/ai-readiness-audit' || route === '/services/instant-website-audit') && !out.includes('id="freeFunnelDiffWp095"')) {
    const diffStrip = freeFunnelDiffStripHtml();
    out = /<\/main>/i.test(out) ? out.replace(/<\/main>/i, diffStrip + '</main>') : out.replace(/<\/body>/i, diffStrip + '</body>');
  }

  // Free Security Headers + TLS X25519MLKEM768 + HYBRID-PQ-ATTEST/1.0 verifier link on /services.
  if (route === '/services' && !out.includes('id="freeSecurityAuditStrip"')) {
    const secStrip = '<aside id="freeSecurityAuditStrip" aria-label="Free security and post-quantum audit tool" style="margin:22px auto 0;max-width:1180px;padding:16px 20px;border:1px solid rgba(79,209,197,.35);border-radius:14px;background:rgba(12,20,40,.94);color:#e8edf9;display:flex;flex-wrap:wrap;gap:14px;align-items:center;justify-content:space-between;font-size:14px;line-height:1.5">'
      + '<div><strong style="color:#4fd1c5">Free tool:</strong> Audit HTTP security headers, TLS 1.3 <code>X25519MLKEM768</code> readiness, and verify <code>HYBRID-PQ-ATTEST/1.0</code> (<code>Ed25519 + ML-DSA-65</code>) envelopes — stateless, zero keys stored.</div>'
      + '<a href="/security-audit" style="background:#4fd1c5;color:#061218;font-weight:700;text-decoration:none;padding:9px 16px;border-radius:10px;white-space:nowrap">Open /security-audit →</a></aside>';
    out = /<\/main>/i.test(out) ? out.replace(/<\/main>/i, secStrip + '</main>') : out.replace(/<\/body>/i, secStrip + '</body>');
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
      + '.skip-link:focus{left:8px;top:8px}'
      + '@media(max-width:768px){.nav{padding:8px 10px!important;gap:6px;flex-wrap:nowrap!important;align-items:center}'
      + '.brand{gap:6px!important;min-width:0}.brand-logo{width:38px!important;height:38px!important}.brand small{display:none!important}'
      + '.brand .zeus-wordmark{font-size:19px!important;white-space:nowrap}'
      + '.nav-cta{gap:5px;flex-wrap:nowrap!important;margin-left:auto;flex-shrink:0}'
      + '.nav-cta .lang-mark,.nav-cta a[href="/telegram"],.nav-cta .nav-console-btn{display:none!important}'
      + '.nav-cta .btn{padding:7px 9px!important;font-size:11.5px!important;min-height:38px!important;white-space:nowrap}'
      + '.nav-cta .btn:not(.btn-primary):not(.btn-ghost){display:none!important}'
      + 'html[data-route="/"] .hero{padding-top:92px!important}'
      + '.cmdk-fab{display:none!important}'
      + '.hero-cta{gap:10px}.hero-cta .btn{flex:1 1 150px;justify-content:center}'
      + '.concierge{right:max(12px,env(safe-area-inset-right,0px))!important;bottom:calc(12px + env(safe-area-inset-bottom,0px))!important}'
      + '.concierge-btn{width:48px!important;height:48px!important}body{padding-bottom:76px}}'
      + ':root{--ink-dim:#b9c9ee}</style>';
    if (/<\/head>/i.test(out)) out = out.replace(/<\/head>/i, head + '</head>');
    if (!/class="skip-link"/.test(out)) {
      out = out.replace(/<body([^>]*)>/i, '<body$1><a class="skip-link" href="#app">Skip to content</a>');
    }
    // Bundles live inside the one catalog.
    if (route === '/services' && !out.includes('id="bundles"')) {
      const bCard = (href, tag, title, price, note) =>
        '<a href="' + href + '" style="display:block;border:1px solid rgba(92,255,192,.32);border-radius:12px;padding:14px;background:rgba(12,20,40,.94);color:#e8edf9;text-decoration:none">'
        + '<span style="font-size:11px;font-weight:800;letter-spacing:.06em;text-transform:uppercase;color:#5cffc0">' + tag + '</span>'
        + '<strong style="display:block;margin:4px 0;font-size:15px;color:#fff">' + title + '</strong>'
        + '<span style="display:block;font-weight:700;color:#4fd1c5;font-size:14px">' + price + '</span>'
        + '<span style="display:block;margin-top:4px;font-size:12.5px;color:#b9c9ee">' + note + '</span></a>';
      const bundles = '<section id="bundles" aria-label="Bundles" style="margin:32px auto;max-width:1180px;padding:20px">'
        + '<h2>Bundles</h2><p>Combine modules from this same catalog'
        + (Number.isFinite(count) && count > 0 ? ' (' + count + ' offers)' : '')
        + ' — bundle savings are quoted before payment and prices stay the shelf prices above. The old marketplace URLs redirect to this section; there is no second store or second price list.</p>'
        + '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:12px;margin-top:14px">'
        + bCard('/checkout/?plan=instant-website-audit', 'Entry · 1-time', 'Full Website Audit', '$49 (BTC $44.10)', '12-point SEO, AI-search & security report + fix preview.')
        + bCard('/checkout/?plan=instant-dfy-fix-starter', 'Done-For-You', 'DFY Fix Starter (5 gaps)', '$299 (BTC $269.10)', 'Install-ready files + re-scan + Ed25519 Proof-of-Fix.')
        + bCard('/checkout/?plan=instant-security-pqc-governance-bundle', 'Best Value · Save $148', 'Security, PQC & Governance (3 Kits)', '$499 (BTC $449.10)', 'Headers/TLS + HYBRID-PQ-ATTEST/1.0 + DGG-PROOF/1.0.')
        + bCard('/checkout/?plan=instant-security-program', 'Enterprise · 6 Packs', 'Complete Security Suite', '$349 (BTC $314.10)', 'Endpoint, Compliance, Zero-Trust, OWASP, SOC & Incident.')
        + bCard('/checkout/?plan=instant-agency-audit-5', 'Recurring · Agencies', 'Agency White-Label (5 Sites)', '$149/mo (BTC $134.10)', 'Branded client dossiers, weekly re-scans & alerts.')
        + '</div></section>';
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

