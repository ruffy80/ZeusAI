// =====================================================================
// OWNERSHIP: Acest fișier este proprietatea exclusivă a lui Vladoi Ionut
// Email: vladoi_ionut@yahoo.com
// BTC Address: bc1q4f7e66z87mdfj56kz0dj5hvcnpmh0qh4wuv22e
// Data: 2026-05-01T16:49:42.269Z
// Orice copiere, modificare sau distribuție neautorizată este interzisă.
// =====================================================================

// =====================================================================
// OWNERSHIP: Vladoi Ionut — vladoi_ionut@yahoo.com
// BTC: bc1q4f7e66z87mdfj56kz0dj5hvcnpmh0qh4wuv22e
// =====================================================================
'use strict';
/*
 * programmatic-seo-engine (REAL implementation)
 * --------------------------------------------
 * Generates SEO landing pages — one per vertical OS — with full
 * server-rendered HTML, JSON-LD Product schema, OpenGraph + Twitter cards,
 * breadcrumbs, FAQ schema, and sitemap entries.
 *
 * No external dependencies. Deterministic output, suitable for caching.
 * RO+EN comments preserved.
 */

const NAME = 'programmatic-seo-engine';

const VERTICALS = [
  ['fintech-os',       'Fintech OS',       4999, 'compliance velocity & signed KPI'],
  ['health-os',        'HealthTech OS',    4999, 'HIPAA-aligned outcome billing'],
  ['retail-os',        'Retail OS',        3499, 'omnichannel conversion uplift'],
  ['logistics-os',     'Logistics OS',     3999, 'delivery SLA + carbon proof'],
  ['manufacturing-os', 'Manufacturing OS', 4499, 'OEE uplift, defect-rate proof'],
  ['energy-os',        'Energy OS',        4499, 'kWh optimization + carbon offset'],
  ['agri-os',          'AgriTech OS',      2999, 'yield-per-acre, water-use proof'],
  ['edu-os',           'EduTech OS',       2499, 'completion-rate, signed outcomes'],
  ['govtech-os',       'GovTech OS',       5999, 'audit trail + transparency feed'],
  ['legaltech-os',     'LegalTech OS',     3499, 'matter throughput + provable billing'],
  ['hospitality-os',   'Hospitality OS',   2799, 'RevPAR + guest NPS uplift'],
  ['media-os',         'Media OS',         2499, 'CPM + completion-rate proof'],
  ['gaming-os',        'Gaming OS',        2999, 'retention + MTX conversion proof'],
  ['realestate-os',    'RealEstate OS',    3299, 'time-to-close + yield proof'],
  ['mobility-os',      'Mobility OS',      3499, 'utilization + safety proof'],
  ['biotech-os',       'BioTech OS',       5499, 'experiment throughput + audit log'],
  ['security-os',      'Security OS',      4999, 'MTTD + MTTR signed KPI'],
  ['climate-os',       'ClimateTech OS',   3999, 'tCO2e abated + verified offset']
];

function listVerticals() { return VERTICALS.map(([id, title, priceUsd, kpi]) => ({ id, title, priceUsd, kpi })); }

function getVertical(slug) {
  const row = VERTICALS.find((r) => r[0] === String(slug || '').toLowerCase());
  if (!row) return null;
  return { id: row[0], title: row[1], priceUsd: row[2], kpi: row[3] };
}

function _esc(s) { return String(s || '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }

function _verticalSpec(id) {
  try { return require('../../src/commerce/vertical-and-pro-kits').verticalSpec(id); } catch (_) { return null; }
}

function _scopeGuardrail() {
  try { return require('../../src/commerce/scope-guardrail'); } catch (_) { return null; }
}

function _buildJsonLd(v, baseUrl) {
  const spec = _verticalSpec(v.id);
  const desc = (spec && spec.summary)
    ? spec.summary
    : `${v.title} — deployable architecture pack, PostgreSQL schema, OpenAPI contract & live ASPE workspace focused on ${v.kpi}.`;
  return {
    '@context': 'https://schema.org',
    '@type': 'WebPage',
    name: v.title,
    description: desc,
    url: `${baseUrl}/vertical/${v.id}`,
  };
}

function _buildFaqLd(v) {
  const spec = _verticalSpec(v.id);
  const desc = (spec && spec.summary)
    ? spec.summary
    : `${v.title} is a deployable industry architecture kit focused on ${v.kpi}, delivered with PostgreSQL schema, OpenAPI contract, KPI queries, and live ASPE workspace.`;
  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: [
      { '@type': 'Question', name: `What is ${v.title}?`, acceptedAnswer: { '@type': 'Answer', text: `${desc} Note: this is a deployable engineering kit and live ASPE workspace; external regulatory certification and host OS setup remain under your control.` } },
      { '@type': 'Question', name: 'How is it priced?', acceptedAnswer: { '@type': 'Answer', text: `One-time $${v.priceUsd} USD (or 10% less with direct Bitcoin). Includes complete architecture, schemas, OpenAPI spec, KPI queries, rollout plan, and live ASPE workspace.` } },
      { '@type': 'Question', name: 'How fast can I launch?', acceptedAnswer: { '@type': 'Answer', text: 'Your complete architecture kit, SQL/OpenAPI assets, and live ASPE vertical workspace activate immediately upon payment settlement.' } },
      { '@type': 'Question', name: 'What if I need something beyond this scope?', acceptedAnswer: { '@type': 'Answer', text: 'Requests beyond this scope are quoted separately before any work begins \u2013 the package price never silently absorbs custom work. Request a custom quote at https://zeusai.pro/enterprise#custom-quote.' } }
    ]
  };
}

function renderLandingHtml(slug, opts) {
  const v = getVertical(slug);
  if (!v) return null;
  const baseUrl = String((opts && opts.baseUrl) || 'https://zeusai.pro').replace(/\/+$/, '');
  const ldProduct = _buildJsonLd(v, baseUrl);
  const ldFaq = _buildFaqLd(v);
  const ldBreadcrumb = {
    '@context': 'https://schema.org', '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Home',      item: `${baseUrl}/` },
      { '@type': 'ListItem', position: 2, name: 'Verticals', item: `${baseUrl}/verticals` },
      { '@type': 'ListItem', position: 3, name: v.title,     item: `${baseUrl}/vertical/${v.id}` }
    ]
  };
  const spec = _verticalSpec(v.id);
  const summary = (spec && spec.summary)
    ? spec.summary
    : `Deployable architecture suite, PostgreSQL schema, OpenAPI 3.1 contract, KPI SQL telemetry, and live ASPE workspace focused on ${v.kpi}.`;
  const systemsList = (spec && Array.isArray(spec.systems))
    ? spec.systems.map((sys) => `<li>${_esc(sys)}</li>`).join('')
    : `<li>Domain-specific workflow architecture, PostgreSQL schema, OpenAPI contract, and 4-week rollout plan for ${_esc(v.kpi)}.</li>`;
  const guardrail = _scopeGuardrail();
  const includedItems = ((spec && Array.isArray(spec.systems)) ? spec.systems.slice() : ['Domain-specific workflow architecture for ' + v.kpi])
    .concat([
      'Production PostgreSQL DDL schema, live KPI SQL queries, OpenAPI 3.1 endpoint blueprint, and 4-week implementation plan.',
      'Active ASPE/1.0 vertical workspace with scoped API access and Ed25519 delivery receipt.',
    ]);
  const scopeHtml = guardrail ? guardrail.scopeBoxHtml(includedItems) : '';
  const quoteHtml = guardrail ? guardrail.customQuoteFormHtml({ serviceId: v.id }) : '';
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>${_esc(v.title)} — Architecture &amp; Workspace Suite — ZeusAI</title>
<meta name="description" content="${_esc(summary)}">
<meta name="robots" content="index, follow">
<link rel="canonical" href="${baseUrl}/vertical/${v.id}">
<meta property="og:title" content="${_esc(v.title)} — ZeusAI Architecture &amp; Workspace Suite">
<meta property="og:description" content="${_esc(summary)}">
<meta property="og:type" content="website">
<meta property="og:url" content="${baseUrl}/vertical/${v.id}">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${_esc(v.title)} — ZeusAI">
<meta name="twitter:description" content="${_esc(summary)}">
<script type="application/ld+json">${JSON.stringify(ldProduct)}</script>
<script type="application/ld+json">${JSON.stringify(ldFaq)}</script>
<script type="application/ld+json">${JSON.stringify(ldBreadcrumb)}</script>
<style>
  /* Zeus full-bleed page background — same hero/brand alternation as the
     v2 shell. Deterministic per slug so each vertical always shows the
     same Zeus. Low opacity preserves text legibility. */
  html { min-height: 100%; }
  body::before { content:""; position:fixed; inset:0; z-index:-2; background-image:url("/assets/zeus/${ ((v.id||'').length % 2 === 0) ? 'hero.jpg' : 'brand.jpg' }"); background-size:cover; background-position:center; background-repeat:no-repeat; opacity:.16; pointer-events:none; }
  body::after  { content:""; position:fixed; inset:0; z-index:-1; background:linear-gradient(180deg, rgba(250,250,250,.78), rgba(250,250,250,.92)); pointer-events:none; }
  body { font: 16px/1.55 -apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif; max-width: 880px; margin: 2rem auto; padding: 0 1rem; color: #111; background: transparent; position: relative; }
  header { border-bottom: 1px solid #ddd; padding-bottom: 1rem; margin-bottom: 1.5rem; }
  h1 { font-size: 2rem; margin: 0 0 .25rem; }
  .kpi { display:inline-block; background:#0b8a3e; color:#fff; padding:.25rem .5rem; border-radius:4px; font-size:.85rem; }
  .price { font-size: 2rem; font-weight: 700; color: #0a0; margin: 1rem 0; }
  .btc { font-family: ui-monospace, Menlo, monospace; font-size: .85rem; color: #555; word-break: break-all; }
  a.cta { display:inline-block; background:#111; color:#fff; padding:.85rem 1.5rem; border-radius:6px; text-decoration:none; font-weight:600; }
  ul { padding-left: 1.25rem; }
  nav.breadcrumb { font-size: .85rem; color: #666; margin-bottom: 1rem; }
  nav.breadcrumb a { color: #06c; text-decoration: none; }
  section { margin: 1.5rem 0; }
  footer { font-size: .85rem; color: #777; border-top: 1px solid #ddd; margin-top: 2rem; padding-top: 1rem; }
</style>
</head>
<body>
<nav class="breadcrumb"><a href="/">Home</a> › <a href="/verticals">Verticals</a> › ${_esc(v.title)}</nav>
<header>
  <span class="kpi">KPI Focus: ${_esc(v.kpi)}</span>
  <h1>${_esc(v.title)}</h1>
  <p>${_esc(summary)}</p>
</header>

<section>
  <div class="price">$${v.priceUsd} <span style="font-size:.6em;color:#666;">Architecture &amp; Workspace Suite (10% off with BTC)</span></div>
  <p style="margin-top:1rem;"><a class="cta" href="/checkout/?plan=${_esc(v.id)}">Get Architecture Suite →</a></p>
  <p style="margin-top:0.75rem;"><a href="/services/${_esc(v.id)}">View full service specifications</a></p>
</section>

<section>
  <h2>What is delivered immediately end-to-end</h2>
  <ul>
    ${systemsList}
    <li>Production PostgreSQL DDL schema, live KPI SQL queries, OpenAPI 3.1 endpoint blueprint, and 4-week implementation plan.</li>
    <li>Active ASPE/1.0 vertical workspace with scoped API access and Ed25519 delivery receipt.</li>
    <li>Transparent scope: this is a deployable architecture kit &amp; workspace (it does not auto-install a host operating system onto your private servers or substitute for external regulatory certification).</li>
  </ul>
</section>

${scopeHtml}
<section>
  <h2>FAQ</h2>
  <h3>What is ${_esc(v.title)}?</h3>
  <p>${_esc(summary)}</p>
  <h3>How is it priced?</h3>
  <p>One-time $${v.priceUsd} USD via Card, PayPal, or NOWPayments — or 10% off with direct Bitcoin.</p>
  <h3>How fast can I start?</h3>
  <p>Immediately after payment settles, your complete architecture suite, SQL/OpenAPI blueprints, and live ASPE workspace unlock automatically.</p>
  <h3>What if I need something beyond this scope?</h3>
  <p>Requests beyond this scope are quoted separately before any work begins – the package price never silently absorbs custom work. Use the custom quote form below.</p>
</section>

${quoteHtml}

<footer>
  ZeusAI / Unicorn — owner-controlled, global multi-rail checkout. <a href="/transparency/live">Live transparency feed</a> · <a href="/sitemap.xml">Sitemap</a>
</footer>
</body>
</html>`;
}

function buildSitemapEntries(baseUrl) {
  const base = String(baseUrl || 'https://zeusai.pro').replace(/\/+$/, '');
  return VERTICALS.map(([id]) => ({ loc: `${base}/vertical/${id}`, changefreq: 'weekly', priority: '0.8' }));
}

function getStatus(opts) {
  return {
    ok: true,
    name: NAME,
    title: 'Programmatic SEO Engine',
    domain: 'seo',
    summary: 'Generates SEO landing pages + JSON-LD Product/FAQ/Breadcrumb schema for 18 vertical OSes.',
    verticalsCount: VERTICALS.length,
    sampleVerticals: listVerticals().slice(0, 3),
    payout: { rail: 'btc-direct', btcAddress: (opts && opts.btcWallet) || process.env.LEGAL_OWNER_BTC || 'bc1q4f7e66z87mdfj56kz0dj5hvcnpmh0qh4wuv22e' },
    generatedAt: new Date().toISOString()
  };
}

function run(input) {
  if (input && input.slug) return renderLandingHtml(input.slug, input);
  return { verticals: listVerticals() };
}

module.exports = { name: NAME, listVerticals, getVertical, renderLandingHtml, buildSitemapEntries, getStatus, run };
