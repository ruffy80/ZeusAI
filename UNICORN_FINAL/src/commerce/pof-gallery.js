'use strict';

/**
 * POF-GALLERY/1.0 (Atlas I-1) — Proof-of-Fix public gallery, static 0-JS
 * verifiable SVG badge, and IndexNow discovery URL inventory builder.
 *
 * Honesty contract:
 *   - Displays ONLY supplied verified POF/1.0 receipts; zero fabricated fixes.
 *   - If 0 receipts are verified, reports verifiedCount: 0 cleanly.
 *   - Badge renders VERIFIED only when proof-of-fix.verifyReceipt() passes.
 *   - IndexNow submission reuses backend/modules/traffic-engine.js (no duplicate client).
 */

const PROTOCOL = 'POF-GALLERY/1.0';
const PUBLIC_ORIGIN = (process.env.PUBLIC_APP_URL || 'https://zeusai.pro')
  .replace(/^['"]|['"]$/g, '')
  .replace(/\/+$/, '');

function esc(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function cleanRef(code) {
  const s = String(code || '').trim();
  return /^[A-Za-z0-9_-]{3,40}$/.test(s) ? s : '';
}

function cleanGap(gapId) {
  return String(gapId || '').trim().toLowerCase().replace(/[^a-z0-9_.-]/g, '').slice(0, 64);
}

function redactHost(host) {
  const s = String(host || '').trim().toLowerCase();
  if (!s) return 'unknown';
  return s.replace(/^https?:\/\//, '').split('/')[0].slice(0, 80);
}

function verifyOne(record, pof) {
  if (!record || typeof record !== 'object') return null;
  const check = pof.verifyReceipt(record);
  if (!check || !check.ok) return null;
  const receipt = record.receipt && !record.payload ? record.receipt : record;
  const p = receipt.payload || {};
  return {
    jti: String(p.jti || ''),
    domain: redactHost(p.domain),
    gapId: cleanGap(p.gapId),
    serviceId: p.serviceId ? String(p.serviceId) : null,
    issuedAt: String(p.issuedAt || ''),
    beforeHashPrefix: String(p.beforeHash || '').slice(0, 12),
    afterHashPrefix: String(p.afterHash || '').slice(0, 12),
    rescanScore: Number.isFinite(Number(p.rescanScore)) ? Number(p.rescanScore) : null,
    verifyUrl: `${PUBLIC_ORIGIN}/witness/proof-of-fix/verify`,
  };
}

/**
 * Group verified POF/1.0 receipts by gap class, enriching each group with the
 * matched live SKU from ATLAS-CORE/1.0. Invalid/unsigned inputs are dropped.
 */
function buildGalleryJson(records = [], opts = {}) {
  const pof = opts.pof || require('./proof-of-fix');
  const atlas = opts.atlas || require('./service-client-atlas');
  const nowMs = Number.isFinite(opts.nowMs) ? opts.nowMs : Date.now();
  const list = Array.isArray(records) ? records : [];

  const groups = new Map();
  let verifiedCount = 0;
  let rejectedCount = 0;

  for (const rec of list) {
    const v = verifyOne(rec, pof);
    if (!v || !v.gapId) {
      rejectedCount += 1;
      continue;
    }
    verifiedCount += 1;
    if (!groups.has(v.gapId)) {
      const match = atlas.matchServicesToClient({ findings: [v.gapId], limit: 1 });
      const top = match.matches && match.matches[0] ? match.matches[0] : null;
      groups.set(v.gapId, {
        gapId: v.gapId,
        count: 0,
        matchedServiceId: top ? top.serviceId : null,
        matchedServiceTitle: top ? top.title : null,
        matchedListPriceUsd: top ? top.listPriceUsd : null,
        matchedCheckoutPath: top ? `/checkout/?plan=${encodeURIComponent(top.serviceId)}` : '/services',
        surfacePath: top ? `/services/fit/${encodeURIComponent(top.serviceId)}` : '/services',
        entries: [],
      });
    }
    const g = groups.get(v.gapId);
    g.count += 1;
    if (g.entries.length < 25) g.entries.push(v);
  }

  const gapClasses = [...groups.values()].sort((a, b) => (b.count - a.count) || a.gapId.localeCompare(b.gapId));

  return {
    ok: true,
    protocol: PROTOCOL,
    generatedAt: new Date(nowMs).toISOString(),
    verifiedCount,
    rejectedCount,
    gapClassCount: gapClasses.length,
    gapClasses,
    honesty: {
      verifiedReceiptsOnly: true,
      zeroFabricatedProofs: true,
      note: verifiedCount === 0
        ? 'No signed POF/1.0 receipts supplied yet; gallery renders empty rather than inventing examples.'
        : 'Every entry passed Ed25519 signature verification over distinct before/after SHA-256 evidence hashes.',
    },
  };
}

function renderGalleryHtml(records = [], opts = {}) {
  const data = opts.galleryData || buildGalleryJson(records, opts);
  const title = 'ZeusAI Proof-of-Fix Gallery — Verified Fix Receipts';
  const cards = data.gapClasses.map((g) => {
    const items = g.entries.map((e) => (
      `<li><strong>${esc(e.domain)}</strong> · <code>${esc(e.beforeHashPrefix)}→${esc(e.afterHashPrefix)}</code>` +
      (e.rescanScore != null ? ` · score ${esc(e.rescanScore)}` : '') +
      ` · ${esc((e.issuedAt || '').slice(0, 10))}</li>`
    )).join('');
    const skuLink = g.matchedServiceId
      ? `<a href="${esc(g.surfacePath)}">${esc(g.matchedServiceTitle || g.matchedServiceId)} ($${esc(g.matchedListPriceUsd)})</a>`
      : '<a href="/services">View services</a>';
    return `<section class="card"><h2>${esc(g.gapId)} <small>(${esc(g.count)} verified)</small></h2><ul>${items}</ul><p>Matched fix: ${skuLink} · <a href="/">Run free scan</a></p></section>`;
  }).join('\n');

  const emptyState = data.verifiedCount === 0
    ? '<section class="card"><p>No signed Proof-of-Fix receipts are loaded on this gallery view yet. Every fix verified with before/after evidence appears here automatically — zero synthetic entries.</p><p><a href="/">Run a free AI-readiness scan</a> or <a href="/services">browse all 87 services</a>.</p></section>'
    : '';

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8"/>
<meta name="viewport" content="width=device-width,initial-scale=1"/>
<title>${esc(title)}</title>
<meta name="description" content="Public index of Ed25519-verified Proof-of-Fix receipts grouped by measured gap class. Zero fabricated entries."/>
<link rel="canonical" href="${esc(PUBLIC_ORIGIN)}/proof-gallery"/>
<style>
body{margin:0;background:#070a14;color:#e5e7eb;font-family:system-ui,-apple-system,sans-serif;line-height:1.5}
main{max-width:960px;margin:0 auto;padding:28px 16px}
h1{font-size:1.75rem;margin:0 0 8px}
.meta{color:#94a3b8;font-size:.92rem;margin-bottom:20px}
.card{background:#0f172a;border:1px solid #1e293b;border-radius:12px;padding:16px;margin-bottom:14px}
.card h2{font-size:1.1rem;margin:0 0 8px}
a{color:#5eead4;text-decoration:none}a:hover{text-decoration:underline}
code{background:#1e293b;padding:1px 5px;border-radius:4px;font-size:.86em}
</style>
</head>
<body>
<main>
<h1>Proof-of-Fix Gallery</h1>
<p class="meta">Protocol: ${esc(PROTOCOL)} · Verified receipts: <strong>${esc(data.verifiedCount)}</strong> · Gap classes: <strong>${esc(data.gapClassCount)}</strong></p>
${emptyState}${cards}
<p class="meta">${esc(data.honesty.note)}</p>
</main>
</body>
</html>`;
}

/**
 * Static 0-JS SVG badge reflecting true Ed25519 POF/1.0 verification state.
 * Never displays VERIFIED unless verifyReceipt() succeeds.
 */
function renderPofBadgeSvg(opts = {}) {
  const verified = Boolean(opts.verified);
  const gap = cleanGap(opts.gapId || '') || 'audit';
  const dateStr = String(opts.issuedAt || '').slice(0, 10);
  const rightLabel = verified
    ? `VERIFIED ${gap}${dateStr ? ' · ' + dateStr : ''}`
    : 'UNVERIFIED';
  const color = verified ? '#10b981' : '#64748b';
  const safeRight = esc(rightLabel.slice(0, 44));
  const leftW = 132;
  const rightW = Math.max(96, safeRight.length * 7 + 18);
  const totalW = leftW + rightW;

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${totalW}" height="24" role="img" aria-label="ZeusAI POF ${safeRight}">
  <rect width="${leftW}" height="24" rx="4" fill="#0f172a"/>
  <rect x="${leftW}" width="${rightW}" height="24" rx="4" fill="${color}"/>
  <rect x="${leftW}" width="4" height="24" fill="${color}"/>
  <text x="${Math.round(leftW / 2)}" y="16" fill="#f8fafc" font-family="Verdana,Geneva,sans-serif" font-size="11" text-anchor="middle">ZeusAI Proof-of-Fix</text>
  <text x="${leftW + Math.round(rightW / 2)}" y="16" fill="#052e16" font-family="Verdana,Geneva,sans-serif" font-size="11" font-weight="700" text-anchor="middle">${safeRight}</text>
</svg>`;
}

function buildBadgeSnippets(opts = {}) {
  const ref = cleanRef(opts.refCode);
  const gap = cleanGap(opts.gapId || '') || 'audit';
  const badgeUrl = `${PUBLIC_ORIGIN}/api/pof/badge.svg?gap=${encodeURIComponent(gap)}`;
  const targetUrl = ref
    ? `${PUBLIC_ORIGIN}/proof-gallery?ref=${encodeURIComponent(ref)}`
    : `${PUBLIC_ORIGIN}/proof-gallery`;
  return {
    badgeUrl,
    targetUrl,
    markdown: `[![ZeusAI Proof-of-Fix](${badgeUrl})](${targetUrl})`,
    html: `<a href="${esc(targetUrl)}" rel="noopener"><img src="${esc(badgeUrl)}" alt="ZeusAI Proof-of-Fix" height="24"/></a>`,
  };
}

/**
 * Collect canonical, newly added discovery URLs to pass into existing
 * backend/modules/traffic-engine.js pingAll() (zero duplicate IndexNow client).
 */
function collectIndexNowUrls(opts = {}) {
  const atlas = opts.atlas || require('./service-client-atlas');
  const limitSkus = Math.max(1, Math.min(87, Math.floor(Number(opts.skuLimit) || 87)));
  const baseUrls = [
    `${PUBLIC_ORIGIN}/`,
    `${PUBLIC_ORIGIN}/services`,
    `${PUBLIC_ORIGIN}/proof-gallery`,
    `${PUBLIC_ORIGIN}/sitemap-skus.xml`,
    `${PUBLIC_ORIGIN}/feeds/dist-radar.xml`,
    `${PUBLIC_ORIGIN}/.well-known/service-fit.json`,
    `${PUBLIC_ORIGIN}/.well-known/gap-census.json`,
    `${PUBLIC_ORIGIN}/.well-known/agent-procurement.json`,
  ];
  const skuUrls = atlas.ATLAS_ROWS.slice(0, limitSkus).map(
    (r) => `${PUBLIC_ORIGIN}/services/fit/${encodeURIComponent(r.serviceId)}`
  );
  return [...new Set([...baseUrls, ...skuUrls])];
}

module.exports = {
  PROTOCOL,
  buildGalleryJson,
  renderGalleryHtml,
  renderPofBadgeSvg,
  buildBadgeSnippets,
  collectIndexNowUrls,
};
