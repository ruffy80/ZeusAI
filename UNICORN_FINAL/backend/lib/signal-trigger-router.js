'use strict';

/**
 * SIGNAL-ROUTER/1.0 (Wave 2) — Routes primary-source DOC-RADAR / regulatory
 * signals straight to the exact matching ATLAS-CORE/1.0 SKUs, regional packs,
 * and an RSS 2.0 + JSON discovery feed.
 *
 * Honesty contract:
 *   - Processes only real caller/feed HTTPS signals; never fabricates news.
 *   - Enforces CN PIPL (no cold outreach) via ATLAS-CORE/1.0.
 *   - Zero side effects, zero timers, zero network calls on require().
 */

const PROTOCOL = 'SIGNAL-ROUTER/1.0';
const PUBLIC_ORIGIN = (process.env.PUBLIC_APP_URL || 'https://zeusai.pro')
  .replace(/^['"]|['"]$/g, '')
  .replace(/\/+$/, '');

function escXml(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function isSafeHttps(url) {
  try {
    const u = new URL(String(url || ''));
    return u.protocol === 'https:';
  } catch (_) {
    return false;
  }
}

const RULE_HINTS = Object.freeze([
  { re: /\b(eaa|bfsg|wcag|accessibility|barrierefreiheit|accesibilitate)\b/i, geo: 'EU', lang: 'de', findings: ['wcag_missing_img_alt'] },
  { re: /\b(nis2|incident|24h|72h|breach|reporting)\b/i, geo: 'EU', lang: 'en', findings: ['nis2_sector_presence'] },
  { re: /\b(dora|iso\s*27001|soc\s*2|compliance|audit evidence)\b/i, geo: 'EU', lang: 'en', findings: ['compliance_deadline'] },
  { re: /\b(llms\.txt|ai search|chatgpt|perplexity|ai overview|crawler|robots\.txt)\b/i, geo: 'US', lang: 'en', findings: ['llms_txt_present'] },
  { re: /\b(mcp|model context protocol|agent manifest|ai agent|skill safety)\b/i, geo: 'US', lang: 'en', findings: ['agentic_manifest_present'] },
  { re: /\b(hsts|csp|security headers|post[- ]?quantum|pqc)\b/i, geo: 'US', lang: 'en', findings: ['security_hsts'] },
  { re: /\b(schema|json-ld|breadcrumb|structured data)\b/i, geo: 'US', lang: 'en', findings: ['schema_product_split'] },
]);

/**
 * Match primary-source HTTPS signals/briefs to exact ATLAS-CORE/1.0 SKUs.
 */
function routeSignalsToServices(signals = [], opts = {}) {
  const atlas = opts.atlas || require('../../src/commerce/service-client-atlas');
  const nowMs = Number.isFinite(opts.nowMs) ? opts.nowMs : Date.now();
  const maxAgeDays = Math.max(1, Math.min(365, Number(opts.maxAgeDays) || 45));
  const maxAgeMs = maxAgeDays * 86400 * 1000;
  const list = Array.isArray(signals) ? signals : [];

  const routed = [];
  let dropped = 0;

  for (const sig of list) {
    if (!sig || typeof sig !== 'object') {
      dropped += 1;
      continue;
    }
    const sourceUrl = String(sig.sourceUrl || sig.url || '').trim();
    if (!isSafeHttps(sourceUrl)) {
      dropped += 1;
      continue;
    }
    const title = String(sig.title || sig.headline || '').trim().slice(0, 180);
    if (!title) {
      dropped += 1;
      continue;
    }
    const pubMs = sig.publishedAt ? Date.parse(sig.publishedAt) : nowMs;
    if (Number.isFinite(pubMs) && nowMs - pubMs > maxAgeMs) {
      dropped += 1;
      continue;
    }

    const summary = String(sig.summary || sig.note || '').trim().slice(0, 400);
    const haystack = `${title} ${summary}`;
    const findings = new Set(Array.isArray(sig.findings) ? sig.findings : []);
    let geo = String(sig.geo || '').trim().toUpperCase();
    let lang = String(sig.lang || 'en').trim().toLowerCase().slice(0, 2);

    for (const rule of RULE_HINTS) {
      if (rule.re.test(haystack)) {
        for (const f of rule.findings) findings.add(f);
        if (!geo) geo = rule.geo;
        if (lang === 'en' && rule.lang !== 'en') lang = rule.lang;
      }
    }

    const match = atlas.matchServicesToClient({
      need: haystack,
      findings: [...findings],
      geo,
      lang,
      limit: 3,
    });
    if (!match.matches.length) {
      dropped += 1;
      continue;
    }

    const top = match.matches[0];
    routed.push({
      id: String(sig.id || `sig_${routed.length + 1}`),
      title,
      summary,
      sourceUrl,
      publishedAt: Number.isFinite(pubMs) ? new Date(pubMs).toISOString() : new Date(nowMs).toISOString(),
      geo: geo || 'GLOBAL',
      lang,
      coldOutreachAllowed: top.coldOutreachAllowed,
      matchedServiceId: top.serviceId,
      matchedTitle: top.title,
      listPriceUsd: top.listPriceUsd,
      btcPriceUsd: top.btcPriceUsd,
      surfaceUrl: `${PUBLIC_ORIGIN}/services/fit/${encodeURIComponent(top.serviceId)}`,
      recommendedChannel: top.recommendedChannel,
      alternates: match.matches.slice(1).map((m) => ({
        serviceId: m.serviceId,
        listPriceUsd: m.listPriceUsd,
        surfaceUrl: `${PUBLIC_ORIGIN}/services/fit/${encodeURIComponent(m.serviceId)}`,
      })),
    });
  }

  return {
    ok: true,
    protocol: PROTOCOL,
    generatedAt: new Date(nowMs).toISOString(),
    routedCount: routed.length,
    droppedCount: dropped,
    items: routed,
    honesty: {
      primarySourceHttpsOnly: true,
      zeroFabricatedSignals: true,
      respectsCnPipl: true,
    },
  };
}

function renderSignalRssXml(feed = {}, opts = {}) {
  const items = Array.isArray(feed.items) ? feed.items : [];
  const lastBuild = feed.generatedAt || new Date(Number.isFinite(opts.nowMs) ? opts.nowMs : Date.now()).toISOString();
  const itemXml = items.map((it) => [
    '    <item>',
    `      <title>${escXml(`${it.title} → ${it.matchedTitle} ($${it.listPriceUsd})`)}</title>`,
    `      <link>${escXml(it.surfaceUrl)}</link>`,
    `      <guid isPermaLink="false">${escXml(`zeusai-sig:${it.id}:${it.matchedServiceId}`)}</guid>`,
    `      <pubDate>${escXml(new Date(it.publishedAt).toUTCString())}</pubDate>`,
    `      <description>${escXml(`${it.summary || it.title} Source: ${it.sourceUrl}`)}</description>`,
    '    </item>',
  ].join('\n')).join('\n');

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<rss version="2.0">',
    '  <channel>',
    '    <title>ZeusAI Distribution Signal Radar</title>',
    `    <link>${escXml(PUBLIC_ORIGIN)}/services</link>`,
    '    <description>Primary-source regulatory and AI-search signals mapped deterministically to live ZeusAI services. Zero fabricated items.</description>',
    `    <lastBuildDate>${escXml(new Date(lastBuild).toUTCString())}</lastBuildDate>`,
    itemXml,
    '  </channel>',
    '</rss>',
  ].join('\n');
}

module.exports = {
  PROTOCOL,
  routeSignalsToServices,
  renderSignalRssXml,
};
