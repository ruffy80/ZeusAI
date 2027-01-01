'use strict';

/**
 * DIST-INNOV/1.0 — Three uncommon, practical autonomous distribution primitives
 * built on top of ATLAS-CORE/1.0 and live catalog facts (zero hype, zero fake data):
 *
 *   A. Agent-Procurement Card (/.well-known/agent-procurement.json)
 *      Compact, single-hop purchasing schema for autonomous AI/coding agents:
 *      maps problem_code -> exact SKU -> live USD/BTC price -> delivery mode.
 *
 *   B. Reverse-RFP Spec Card (/api/dist/rfp-match)
 *      Takes any raw RFP / job-post snippet, returns matched live SKUs AND
 *      explicit legitimacy/scope exclusions (paid mentions, manual certs/VPAT,
 *      manual pentests), plus an honest evidence-first reply frame.
 *
 *   C. Zero-JS Shareable Scan Diff Card (/api/dist/diff-badge.svg)
 *      Static 0-JS SVG card displaying measured before -> after gap reduction
 *      (never fabricates improvement; shows Pending Rescan if unmeasured).
 */

const PROTOCOL = 'DIST-INNOV/1.0';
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

const EXCLUSION_RULES = Object.freeze([
  {
    code: 'paid_mentions_or_fake_proof',
    re: /\b(paid\s+mentions?|guaranteed\s+backlinks?|fake\s+reviews?|buy\s+reviews?|astroturf|guaranteed\s+citation)/i,
    reason: 'Legitimacy carve-out: ZeusAI never sells deceptive mentions, fake reviews, or fabricated citations.',
  },
  {
    code: 'manual_legal_vpat_certification',
    re: /\b(signed\s+vpat|manual\s+eaa\s+certification|legal\s+opinion|attorney\s+sign[- ]?off|iso\s*27001\s+auditor\s+certificate)\b/i,
    reason: 'Scope honesty: self-serve HTML/evidence kits only — not manual legal, VPAT, or auditor certification.',
  },
  {
    code: 'manual_human_pentest',
    re: /\b(manual\s+pentest|black[- ]?box\s+red\s+team|certified\s+ethical\s+hacker\s+report|oscp)\b/i,
    reason: 'Scope honesty: automated hardening & scoping brief kits only — not a manual human penetration test.',
  },
]);

/**
 * Innovation A: compact single-hop procurement card for autonomous AI agents.
 */
function buildAgentProcurementCard(opts = {}) {
  const atlas = opts.atlas || require('./service-client-atlas');
  const shelfRows = Array.isArray(opts.shelf)
    ? opts.shelf
    : require('./public-shelf').publicShelf();
  const nowMs = Number.isFinite(opts.nowMs) ? opts.nowMs : Date.now();
  const shelfById = new Map(shelfRows.filter((s) => s && s.id).map((s) => [s.id, s]));

  const problemIndex = {};
  const catalog = atlas.ATLAS_ROWS.map((r) => {
    const s = shelfById.get(r.serviceId);
    const listPriceUsd = s ? Number(s.priceUsd != null ? s.priceUsd : s.priceUSD) : r.atlasPriceUsd;
    const btcPriceUsd = (s && Number.isFinite(Number(s.priceBtcPayUsd)))
      ? Number(s.priceBtcPayUsd)
      : Math.round(listPriceUsd * 0.9 * 100) / 100;
    for (const trig of r.triggers) {
      if (!problemIndex[trig]) problemIndex[trig] = [];
      problemIndex[trig].push(r.serviceId);
    }
    return {
      sku: r.serviceId,
      family: r.family,
      list_price_usd: listPriceUsd,
      btc_price_usd: btcPriceUsd,
      delivery_mode: r.readiness,
      trigger_type: r.triggerType,
      triggers: r.triggers,
      entry_sku: r.entryOfferId,
      cold_outreach_allowed: r.coldOutreachAllowed,
      checkout_url: `${PUBLIC_ORIGIN}/checkout/?plan=${encodeURIComponent(r.serviceId)}`,
      surface_url: `${PUBLIC_ORIGIN}/services/fit/${encodeURIComponent(r.serviceId)}`,
    };
  });

  return {
    ok: true,
    protocol: 'AGENT-PROCUREMENT/1.0',
    parentProtocol: PROTOCOL,
    atlasVersion: atlas.ATLAS_VERSION,
    generatedAt: new Date(nowMs).toISOString(),
    merchant: {
      name: 'ZeusAI',
      domain: PUBLIC_ORIGIN,
      currency: 'USD',
      live_payment_rail: 'bitcoin',
      btc_discount_pct: 10,
      digital_delivery_fee_usd: 0,
      verify_url: `${PUBLIC_ORIGIN}/witness/proof-of-fix/verify`,
      matcher_endpoint: `${PUBLIC_ORIGIN}/api/service-fit/match`,
    },
    sku_count: catalog.length,
    problem_index: problemIndex,
    catalog,
  };
}

/**
 * Innovation B: Reverse-RFP Spec Card — instant honest triage of any job post / RFP.
 */
function triageRfpSpec(input = {}, opts = {}) {
  const atlas = opts.atlas || require('./service-client-atlas');
  const rawText = String(input.text || input.rfp || input.need || '').trim().slice(0, 4000);
  const geo = String(input.geo || input.country || '').trim().toUpperCase();
  const lang = String(input.lang || 'en').trim().toLowerCase().slice(0, 2);

  if (!rawText) {
    return { ok: false, error: 'rfp_text_required' };
  }

  const exclusions = [];
  for (const rule of EXCLUSION_RULES) {
    if (rule.re.test(rawText)) {
      exclusions.push({ code: rule.code, reason: rule.reason });
    }
  }

  const match = atlas.matchServicesToClient({
    need: rawText,
    geo,
    lang,
    limit: Math.max(1, Math.min(5, Number(input.limit) || 3)),
  });

  const verdict = exclusions.length > 0 && match.matches.length === 0
    ? 'DECLINE_EXCLUDED'
    : (exclusions.length > 0 ? 'PARTIAL_FIT_WITH_EXCLUSIONS' : (match.matches.length > 0 ? 'FIT' : 'NO_MATCH'));

  const top = match.matches[0] || null;
  const replyFrame = top
    ? `We ran this against ZeusAI's live catalog (evidence-first). Closest match: ${top.title} ($${top.listPriceUsd} list, $${top.btcPriceUsd} BTC −10%, readiness: ${top.readiness}). Before any paid step, run the free scan at ${PUBLIC_ORIGIN}/ to confirm measured gaps.` +
      (exclusions.length ? ` Excluded from scope: ${exclusions.map((e) => e.code).join(', ')}.` : '')
    : (exclusions.length
      ? `Out of scope: ${exclusions.map((e) => e.reason).join(' ')}`
      : 'No exact catalog match yet; share a domain URL for a free readiness scan before scoping.');

  return {
    ok: true,
    protocol: 'REVERSE-RFP/1.0',
    parentProtocol: PROTOCOL,
    verdict,
    geo: geo || null,
    coldOutreachBlockedForGeo: match.compliance.coldOutreachBlockedForGeo,
    exclusions,
    matchedCount: match.matchedCount,
    matches: match.matches,
    replyFrame,
    honesty: {
      zeroFabricatedClaims: true,
      noDeceptiveFulfillment: true,
    },
  };
}

/**
 * Innovation C: Zero-JS shareable before -> after scan diff SVG card.
 * Refuses to invent improvement — shows "Pending rescan" when after is absent
 * or does not improve over before.
 */
function renderScanDiffBadgeSvg(input = {}) {
  const beforeNum = Number(input.beforeGaps);
  const afterProvided = input.afterGaps !== undefined && input.afterGaps !== null && input.afterGaps !== '';
  const afterNum = afterProvided ? Number(input.afterGaps) : NaN;
  const host = String(input.host || '').trim().toLowerCase().replace(/[^a-z0-9.-]/g, '').slice(0, 40) || 'site';

  const hasValidBefore = Number.isFinite(beforeNum) && beforeNum >= 0 && beforeNum <= 999;
  const hasValidAfter = afterProvided && Number.isFinite(afterNum) && afterNum >= 0 && afterNum <= 999;

  let statusText = 'Pending rescan';
  let accent = '#64748b';
  let textDark = '#f8fafc';
  if (hasValidBefore && hasValidAfter) {
    const b = Math.floor(beforeNum);
    const a = Math.floor(afterNum);
    if (a < b) {
      statusText = `${b} → ${a} gaps (${b - a} fixed)`;
      accent = '#10b981';
      textDark = '#052e16';
    } else if (a === b) {
      statusText = `${b} → ${a} gaps (unchanged)`;
      accent = '#f59e0b';
      textDark = '#451a03';
    } else {
      statusText = `${b} → ${a} gaps (+${a - b} open)`;
      accent = '#ef4444';
      textDark = '#fef2f2';
    }
  } else if (hasValidBefore) {
    statusText = `${Math.floor(beforeNum)} open · pending rescan`;
    accent = '#38bdf8';
    textDark = '#082f49';
  }

  const leftText = esc(`${host} · scan diff`);
  const rightText = esc(statusText);
  const leftW = Math.max(124, leftText.length * 7 + 20);
  const rightW = Math.max(132, rightText.length * 7 + 20);
  const totalW = leftW + rightW;

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${totalW}" height="26" role="img" aria-label="${leftText}: ${rightText}">
  <rect width="${leftW}" height="26" rx="4" fill="#0f172a"/>
  <rect x="${leftW}" width="${rightW}" height="26" rx="4" fill="${accent}"/>
  <rect x="${leftW}" width="4" height="26" fill="${accent}"/>
  <text x="${Math.round(leftW / 2)}" y="17" fill="#f8fafc" font-family="Verdana,Geneva,sans-serif" font-size="11" text-anchor="middle">${leftText}</text>
  <text x="${leftW + Math.round(rightW / 2)}" y="17" fill="${textDark}" font-family="Verdana,Geneva,sans-serif" font-size="11" font-weight="700" text-anchor="middle">${rightText}</text>
</svg>`;
}

module.exports = {
  PROTOCOL,
  EXCLUSION_RULES,
  buildAgentProcurementCard,
  triageRfpSpec,
  renderScanDiffBadgeSvg,
};
