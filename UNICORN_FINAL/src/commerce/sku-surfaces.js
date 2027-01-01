'use strict';

/**
 * SKU-SURFACE/1.0 (Atlas I-6) — One SKU, One Surface.
 *
 * Generates dedicated, problem-specific JSON + SSR HTML intent pages for
 * ALL 87/87 buyable SKUs straight from ATLAS-CORE/1.0 + public-shelf.js, plus
 * a separate /sitemap-skus.xml (leaves the main marketing /sitemap.xml untouched).
 *
 * Honesty contract:
 *   - Prices are always read live from public-shelf.js (BTC pays 10% under list).
 *   - Readiness labels (AUTO/AUTO-R/KIT/SUP/FA/HUM) are stated transparently.
 *   - Zero fabricated testimonials, ratings, customer counts, or scores.
 *   - CTAs link to /checkout/?plan=... and / — never to raw JSON endpoints.
 */

const PROTOCOL = 'SKU-SURFACE/1.0';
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

function escXml(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

const READINESS_LABELS = Object.freeze({
  AUTO: 'Automated delivery',
  'AUTO-R': 'Automated recurring prepaid term',
  KIT: 'Automated self-serve file/CLI kit',
  SUP: 'Supervised hosted runtime (billing automated)',
  FA: 'Prepaid hosted service (scheduled refresh)',
  HUM: 'Human-fulfilled milestone engagement',
});

const LANG_COPY = Object.freeze({
  en: Object.freeze({
    eyebrow: 'Problem-specific service surface',
    whoFor: 'Who this fits',
    whatFixes: 'Measured need it addresses',
    triggers: 'Qualifying scan / signal triggers',
    channels: 'Recommended discovery channels',
    buyCta: 'Open checkout',
    scanCta: 'Run free scan first',
    entryLabel: 'Lower-cost entry step',
    btcNote: 'Bitcoin pays 10% under list price. File delivery is $0.',
  }),
  ro: Object.freeze({
    eyebrow: 'Pagină dedicată pe problemă reală',
    whoFor: 'Pentru cine este potrivit',
    whatFixes: 'Nevoia concretă rezolvată',
    triggers: 'Declanșatori măsurați / semnale',
    channels: 'Canale recomandate de distribuție',
    buyCta: 'Deschide checkout',
    scanCta: 'Rulează mai întâi scanarea gratuită',
    entryLabel: 'Pas de intrare cu cost redus',
    btcNote: 'Plata cu Bitcoin are 10% reducere față de prețul de listă. Livrarea fișierului este $0.',
  }),
  de: Object.freeze({
    eyebrow: 'Problemspezifische Service-Seite',
    whoFor: 'Für wen geeignet',
    whatFixes: 'Gelöster Bedarf',
    triggers: 'Messbare Auslöser / Signale',
    channels: 'Empfohlene Kanäle',
    buyCta: 'Zur Kasse',
    scanCta: 'Zuerst kostenlos scannen',
    entryLabel: 'Günstiger Einstieg',
    btcNote: 'Bitcoin zahlt 10 % unter Listenpreis. Dateilieferung ist $0.',
  }),
  fr: Object.freeze({
    eyebrow: 'Page service dédiée par besoin',
    whoFor: 'Public cible',
    whatFixes: 'Besoin concret traité',
    triggers: 'Signaux / déclencheurs mesurés',
    channels: 'Canaux recommandés',
    buyCta: 'Ouvrir le paiement',
    scanCta: 'Lancer le scan gratuit',
    entryLabel: 'Option d’entrée à moindre coût',
    btcNote: 'Bitcoin paie 10 % sous le prix catalogue. Livraison du fichier : $0.',
  }),
  es: Object.freeze({
    eyebrow: 'Página de servicio por problema',
    whoFor: 'Para quién encaja',
    whatFixes: 'Necesidad concreta que resuelve',
    triggers: 'Señales / disparadores medidos',
    channels: 'Canales recomendados',
    buyCta: 'Ir al pago',
    scanCta: 'Ejecutar escaneo gratis primero',
    entryLabel: 'Paso de entrada económico',
    btcNote: 'Bitcoin paga 10 % por debajo del precio de lista. Entrega del archivo: $0.',
  }),
});

function buildSkuSurface(serviceId, opts = {}) {
  const atlas = opts.atlas || require('./service-client-atlas');
  const shelfRows = Array.isArray(opts.shelf)
    ? opts.shelf
    : require('./public-shelf').publicShelf();
  const row = atlas.getAtlasRow(serviceId);
  if (!row) return null;

  const shelfItem = shelfRows.find((s) => s && s.id === row.serviceId) || null;
  const listPriceUsd = shelfItem
    ? Number(shelfItem.priceUsd != null ? shelfItem.priceUsd : shelfItem.priceUSD)
    : Number(row.atlasPriceUsd);
  const btcPriceUsd = (shelfItem && Number.isFinite(Number(shelfItem.priceBtcPayUsd)))
    ? Number(shelfItem.priceBtcPayUsd)
    : Math.round(listPriceUsd * 0.9 * 100) / 100;
  const checkoutPath = (shelfItem && shelfItem.ctaHref)
    ? shelfItem.ctaHref
    : `/checkout/?plan=${encodeURIComponent(row.serviceId)}`;
  const langRaw = String(opts.lang || 'en').trim().toLowerCase().slice(0, 2);
  const lang = LANG_COPY[langRaw] ? langRaw : 'en';

  return {
    ok: true,
    protocol: PROTOCOL,
    atlasVersion: atlas.ATLAS_VERSION,
    lang,
    serviceId: row.serviceId,
    title: shelfItem ? String(shelfItem.title || row.serviceId) : row.serviceId,
    description: shelfItem ? String(shelfItem.description || row.need) : row.need,
    family: row.family,
    readiness: row.readiness,
    readinessLabel: READINESS_LABELS[row.readiness] || row.readiness,
    listPriceUsd,
    btcPriceUsd,
    billingModel: shelfItem && shelfItem.billing === 'monthly' ? 'prepaid_30d_term' : 'one-time',
    idealClient: row.idealClient,
    need: row.need,
    triggerType: row.triggerType,
    triggers: row.triggers.slice(),
    keywords: row.keywords.slice(),
    entryOfferId: row.entryOfferId,
    entrySurfacePath: row.entryOfferId ? `/services/fit/${encodeURIComponent(row.entryOfferId)}` : null,
    channels: row.channels.slice(),
    geoPriority: row.geoPriority,
    coldOutreachAllowed: row.coldOutreachAllowed,
    honestyNote: row.honestyNote,
    surfacePath: `/services/fit/${encodeURIComponent(row.serviceId)}`,
    surfaceUrl: `${PUBLIC_ORIGIN}/services/fit/${encodeURIComponent(row.serviceId)}`,
    checkoutPath,
    checkoutUrl: `${PUBLIC_ORIGIN}${checkoutPath}`,
  };
}

function renderSkuSurfaceHtml(surface) {
  if (!surface) return null;
  const copy = LANG_COPY[surface.lang] || LANG_COPY.en;
  const triggerList = surface.triggers.length
    ? surface.triggers.map((t) => `<code>${esc(t)}</code>`).join(' · ')
    : '<span>Measured public signal / buyer request</span>';
  const entryHtml = surface.entryOfferId
    ? `<p><strong>${esc(copy.entryLabel)}:</strong> <a href="${esc(surface.entrySurfacePath)}">${esc(surface.entryOfferId)}</a></p>`
    : '';
  const honestyHtml = surface.honestyNote
    ? `<p class="note">${esc(surface.honestyNote)}</p>`
    : '';

  const ld = {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: surface.title,
    description: surface.need,
    sku: surface.serviceId,
    url: surface.surfaceUrl,
    offers: {
      '@type': 'Offer',
      price: Number(surface.listPriceUsd).toFixed(2),
      priceCurrency: 'USD',
      availability: 'https://schema.org/InStock',
      itemCondition: 'https://schema.org/NewCondition',
      url: surface.checkoutUrl,
    },
  };

  return `<!doctype html>
<html lang="${esc(surface.lang)}">
<head>
<meta charset="utf-8"/>
<meta name="viewport" content="width=device-width,initial-scale=1"/>
<title>${esc(surface.title)} — ZeusAI</title>
<meta name="description" content="${esc(surface.need)}"/>
<link rel="canonical" href="${esc(surface.surfaceUrl)}"/>
<script type="application/ld+json">${JSON.stringify(ld).replace(/</g, '\\u003c')}</script>
<style>
body{margin:0;background:#070a14;color:#e5e7eb;font-family:system-ui,-apple-system,sans-serif;line-height:1.55}
main{max-width:860px;margin:0 auto;padding:28px 16px}
.eyebrow{color:#5eead4;text-transform:uppercase;font-size:.78rem;letter-spacing:.08em;font-weight:700}
h1{font-size:1.85rem;margin:6px 0 12px}
.price{font-size:1.4rem;font-weight:700;color:#fff;margin:8px 0}
.btc{color:#86efac;font-size:.95rem}
.card{background:#0f172a;border:1px solid #1e293b;border-radius:12px;padding:18px;margin:16px 0}
.cta{display:inline-block;margin:8px 10px 0 0;padding:11px 18px;border-radius:10px;font-weight:700;text-decoration:none}
.cta-primary{background:#10b981;color:#052e16}
.cta-secondary{background:#1e293b;color:#e2e8f0}
code{background:#1e293b;padding:2px 6px;border-radius:4px;font-size:.86em}
.note{color:#94a3b8;font-size:.9rem}
a{color:#5eead4}
</style>
</head>
<body>
<main>
  <p class="eyebrow">${esc(copy.eyebrow)} · Family ${esc(surface.family)} · ${esc(surface.readiness)}</p>
  <h1>${esc(surface.title)}</h1>
  <p class="price">$${esc(surface.listPriceUsd)} USD <span class="btc">· BTC: $${esc(surface.btcPriceUsd)} (−10%)</span></p>
  <p class="note">${esc(copy.btcNote)} · ${esc(surface.readinessLabel)}.</p>
  <div>
    <a class="cta cta-primary" href="${esc(surface.checkoutPath)}">${esc(copy.buyCta)}</a>
    <a class="cta cta-secondary" href="/">${esc(copy.scanCta)}</a>
  </div>
  <section class="card">
    <h2>${esc(copy.whoFor)}</h2>
    <p>${esc(surface.idealClient)}</p>
    <h2>${esc(copy.whatFixes)}</h2>
    <p>${esc(surface.need)}</p>
    <h2>${esc(copy.triggers)}</h2>
    <p>${triggerList}</p>
    <h2>${esc(copy.channels)}</h2>
    <p>${surface.channels.map((c) => `<code>${esc(c)}</code>`).join(' ')}</p>
    ${entryHtml}
    ${honestyHtml}
  </section>
  <p class="note"><a href="/services">All 87 services</a> · <a href="/proof-gallery">Proof-of-Fix gallery</a></p>
</main>
</body>
</html>`;
}

function buildSkuSitemapXml(opts = {}) {
  const atlas = opts.atlas || require('./service-client-atlas');
  const lastmod = new Date(Number.isFinite(opts.nowMs) ? opts.nowMs : Date.now()).toISOString().slice(0, 10);
  const urls = atlas.ATLAS_ROWS.map((r) => [
    '  <url>',
    `    <loc>${escXml(`${PUBLIC_ORIGIN}/services/fit/${encodeURIComponent(r.serviceId)}`)}</loc>`,
    `    <lastmod>${escXml(lastmod)}</lastmod>`,
    '  </url>',
  ].join('\n')).join('\n');

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    urls,
    '</urlset>',
  ].join('\n');
}

module.exports = {
  PROTOCOL,
  READINESS_LABELS,
  buildSkuSurface,
  renderSkuSurfaceHtml,
  buildSkuSitemapXml,
};
