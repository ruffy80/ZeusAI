'use strict';

/**
 * RGL/1.0 — Verified Retention, Referral & Organic Growth Loop
 * (pure helper; zero timers, zero network calls, zero writes on require()).
 *
 * Triggered strictly ONCE when a customer's paid order genuinely verifies
 * closed (all baseline fixes FAIL -> PASS in DFYWATCH/1.0, or all cycle pages
 * verified_live in CAPWATCH/1.0). Never pitches unverified/broken orders.
 *
 * Bundles 5 verified, zero-spam growth & retention primitives:
 *   1. Smart Retention Offer: live publicShelf() price for Monitor ($49/mo)
 *      to protect the freshly verified score against silent future regressions.
 *   2. Embeddable Verified Badge: XSS-safe 1-line HTML snippet linking to the
 *      public audit passport (https://zeusai.pro/audit/<domain>).
 *   3. Personal Referral Code (referral-engine-real.js): 20% commission / 10%
 *      friend discount (honestly notes manual BTC payout after confirmation).
 *   4. FIX-DIFF-SHARE/1.0: proof-linked before -> after share post built ONLY
 *      from measured score gains and real verified flips (returns null on
 *      regressions or 0 flips — anti-hallucination gate).
 *   5. DEPLOY-GUARD-LINK/1.0 + SELF-HEAL-WORTH/1.0: copy-paste README/CI check
 *      snippet + honest illustrative cost comparison (never guaranteed savings
 *      or AI citation claims).
 */

const PROTOCOL = 'RGL/1.0';
const PUBLIC_ORIGIN = (process.env.PUBLIC_APP_URL || 'https://zeusai.pro')
  .replace(/^['"]|['"]$/g, '')
  .replace(/\/+$/, '');
const MONITOR_SKU = 'instant-website-audit-monitor';
const DFY_REF_SKU = 'instant-dfy-fix-starter';

function escapeHtml(str) {
  return String(str == null ? '' : str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function safeDomain(input) {
  const s = String(input || '')
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, '')
    .replace(/^www\./, '')
    .replace(/[/?#].*$/, '')
    .replace(/[^a-z0-9.-]/g, '');
  return /^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$/.test(s) ? s : '';
}

function buildFixDiffShareCard({ domain, baselineScore, rescanScore, verifiedFlips, receiptIds }) {
  const d = safeDomain(domain);
  const b = Number(baselineScore);
  const a = Number(rescanScore);
  const flips = Array.isArray(verifiedFlips) ? verifiedFlips.map((x) => String(x || '').trim()).filter(Boolean) : [];
  const receipts = Array.isArray(receiptIds)
    ? receiptIds
      .map((x) => {
        if (typeof x === 'string') return x.trim();
        if (x && typeof x === 'object') return String(x.jti || x.receiptId || '').trim();
        return '';
      })
      .filter(Boolean)
    : [];

  // Anti-hallucination / anti-regression gate: refuse to emit share card unless
  // real flips were verified AND measured score strictly improved.
  if (!d || flips.length === 0 || !Number.isFinite(b) || !Number.isFinite(a) || a <= b) {
    return null;
  }

  const delta = Math.round((a - b) * 10) / 10;
  const passportUrl = PUBLIC_ORIGIN + '/audit/' + d;
  const verifyUrl = PUBLIC_ORIGIN + '/witness/proof-of-fix/verify';
  const receiptLine = receipts.length ? ' Receipt: ' + receipts[0] + ' (' + verifyUrl + ').' : '';
  const postText = 'Just closed ' + flips.length + ' technical AI-readiness & security gap(s) on ' + d
    + ' (' + b + ' -> ' + a + '/100, +' + delta + ' pts): ' + flips.join(', ') + '.'
    + receiptLine
    + ' Inspect the public report (no passwords shared): ' + passportUrl;

  return {
    protocol: 'FIX-DIFF-SHARE/1.0',
    domain: d,
    baselineScore: b,
    rescanScore: a,
    deltaPts: delta,
    flippedChecks: flips,
    passportUrl,
    postText,
    xIntentUrl: 'https://twitter.com/intent/tweet?text=' + encodeURIComponent(postText),
    linkedinIntentUrl: 'https://www.linkedin.com/sharing/share-offsite/?url=' + encodeURIComponent(passportUrl),
  };
}

function buildVerifiedBadgeSnippet(domain, rescanScore) {
  const d = safeDomain(domain);
  if (!d) return null;
  const safeD = escapeHtml(d);
  const passportUrl = PUBLIC_ORIGIN + '/audit/' + d;
  const scoreLabel = Number.isFinite(Number(rescanScore)) ? ' · ' + escapeHtml(Math.round(Number(rescanScore))) + '/100' : '';
  const html = '<a href="' + escapeHtml(passportUrl) + '" target="_blank" rel="noopener" '
    + 'style="display:inline-flex;align-items:center;gap:6px;padding:6px 12px;border-radius:999px;'
    + 'border:1px solid #00a86b;font:600 12px/1 system-ui,sans-serif;color:#0b1f18;text-decoration:none;background:#e8fbf2">'
    + 'Verified by ZeusAI' + scoreLabel + ' · ' + safeD + '</a>';
  const markdown = '[![ZeusAI Verified — ' + d + scoreLabel.replace(' · ', ' ') + '](' + passportUrl + ')](' + passportUrl + ')';
  return { passportUrl, html, markdown };
}

function buildDeployGuardSnippet(domain) {
  const d = safeDomain(domain);
  if (!d) return null;
  const endpoint = PUBLIC_ORIGIN + '/api/magnet/instant-audit-teaser';
  const curlCmd = 'curl -fsS -X POST "' + endpoint + '" -H "Content-Type: application/json" -d \'{"url":"https://' + d + '"}\'';
  return {
    protocol: 'DEPLOY-GUARD-LINK/1.0',
    curlCmd,
    readmeNote: 'Post-deploy AI-readiness check for ' + d + ': run `' + curlCmd + '` or inspect ' + PUBLIC_ORIGIN + '/audit/' + d,
  };
}

function buildSelfHealWorth({ flippedCount, baselineScore, rescanScore, monitorPriceUsd, monitorBtcUsd, dfyPriceUsd }) {
  const monUsd = Number(monitorPriceUsd);
  const dfyUsd = Number(dfyPriceUsd);
  if (!Number.isFinite(monUsd) || monUsd <= 0 || !Number.isFinite(dfyUsd) || dfyUsd <= 0) return null;
  const monthsCoveredByOneDfy = Math.round((dfyUsd / monUsd) * 10) / 10;
  const delta = (Number.isFinite(Number(baselineScore)) && Number.isFinite(Number(rescanScore)) && Number(rescanScore) > Number(baselineScore))
    ? Math.round((Number(rescanScore) - Number(baselineScore)) * 10) / 10
    : null;
  return {
    protocol: 'SELF-HEAL-WORTH/1.0',
    flippedCount: Math.max(0, Math.floor(Number(flippedCount) || 0)),
    deltaPts: delta,
    monitorPriceUsd: monUsd,
    monitorBtcUsd: Number.isFinite(Number(monitorBtcUsd)) ? Number(monitorBtcUsd) : Math.round(monUsd * 0.9 * 100) / 100,
    referenceDfyUsd: dfyUsd,
    monthsCoveredByOneDfy,
    note: 'Illustrative cost comparison only (not guaranteed savings or citation uplift): '
      + '1 year of regressions avoided or caught early at $' + monUsd.toFixed(2) + '/mo vs $' + dfyUsd.toFixed(2)
      + ' per re-issued DFY Starter fix pack (' + monthsCoveredByOneDfy + ' months of Monitor per DFY pack).',
  };
}

function buildReferralOffer({ email, customerId, getOrCreateCode }) {
  const em = String(email || '').trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(em)) return null;
  const issuer = typeof getOrCreateCode === 'function'
    ? getOrCreateCode
    : (() => {
      try { return require('./referral-engine-real').getOrCreateCode; } catch (_) { return null; }
    })();
  if (!issuer) return null;
  try {
    const rec = issuer(em, customerId || null);
    if (!rec || !rec.code) return null;
    const discountPct = Number(rec.discount_pct || rec.discountPct || 10);
    const payoutPct = Number(rec.payout_pct || rec.payoutPct || 20);
    const referralUrl = PUBLIC_ORIGIN + '/?ref=' + encodeURIComponent(String(rec.code));
    return {
      code: String(rec.code),
      discountPct,
      payoutPct,
      referralUrl,
      termsNote: 'Friends get ' + discountPct + '% off; you earn ' + payoutPct + '% commission (manual BTC payout after confirmed order).',
    };
  } catch (_) {
    return null;
  }
}

function findShelfSku(shelf, id) {
  const rows = Array.isArray(shelf) ? shelf : (() => {
    try { return require('./public-shelf').publicShelf() || []; } catch (_) { return []; }
  })();
  return rows.find((r) => r && r.id === id && r.buyable !== false && Number.isFinite(Number(r.priceUsd))) || null;
}

/**
 * Builds the full once-only post-verification growth, retention & viral block.
 * Returns null if domain is invalid.
 */
function buildVerifiedRetentionBlock(input) {
  const opts = input && typeof input === 'object' ? input : {};
  const domain = safeDomain(opts.domain);
  if (!domain) return null;

  const shelf = Array.isArray(opts.shelf) ? opts.shelf : null;
  const monitorSku = opts.excludeMonitorOffer ? null : findShelfSku(shelf, MONITOR_SKU);
  const dfySku = findShelfSku(shelf, DFY_REF_SKU);
  const monitorListUsd = monitorSku ? Number(monitorSku.priceUsd) : null;
  const monitorBtcUsd = monitorSku && Number.isFinite(Number(monitorSku.priceBtcPayUsd))
    ? Number(monitorSku.priceBtcPayUsd)
    : (monitorListUsd != null ? Math.round(monitorListUsd * 0.9 * 100) / 100 : null);
  const monitorCheckoutUrl = monitorSku
    ? (String(monitorSku.ctaHref || '').startsWith('http')
      ? String(monitorSku.ctaHref)
      : PUBLIC_ORIGIN + (monitorSku.ctaHref || ('/checkout/?plan=' + encodeURIComponent(monitorSku.id))))
    : null;

  const badge = buildVerifiedBadgeSnippet(domain, opts.rescanScore);
  const shareCard = buildFixDiffShareCard({
    domain,
    baselineScore: opts.baselineScore,
    rescanScore: opts.rescanScore,
    verifiedFlips: opts.verifiedFlips,
    receiptIds: opts.receiptIds,
  });
  const deployGuard = buildDeployGuardSnippet(domain);
  const referral = buildReferralOffer({
    email: opts.email,
    customerId: opts.customerId || null,
    getOrCreateCode: opts.getOrCreateCode,
  });
  const worth = (monitorListUsd != null && dfySku)
    ? buildSelfHealWorth({
      flippedCount: (opts.verifiedFlips || []).length,
      baselineScore: opts.baselineScore,
      rescanScore: opts.rescanScore,
      monitorPriceUsd: monitorListUsd,
      monitorBtcUsd,
      dfyPriceUsd: Number(dfySku.priceUsd),
    })
    : null;

  const lines = [
    '',
    '---',
    'Protect this result & share your verified proof (' + PROTOCOL + '):',
  ];

  if (monitorSku && monitorCheckoutUrl) {
    lines.push('');
    lines.push('1) Keep it protected (optional monthly monitor):');
    lines.push('   ' + monitorSku.title + ': $' + monitorListUsd.toFixed(2) + '/mo (Bitcoin -10%: $' + monitorBtcUsd.toFixed(2) + '/mo)');
    lines.push('   Activate: ' + monitorCheckoutUrl);
    if (worth) lines.push('   ' + worth.note);
  }

  if (badge) {
    lines.push('');
    lines.push('2) Embed your Verified Badge (public link, zero trackers):');
    lines.push('   HTML: ' + badge.html);
    lines.push('   Public report: ' + badge.passportUrl);
  }

  if (shareCard) {
    lines.push('');
    lines.push('3) Share your verified before -> after result (FIX-DIFF-SHARE/1.0):');
    lines.push('   "' + shareCard.postText + '"');
    lines.push('   1-tap X: ' + shareCard.xIntentUrl);
  }

  if (referral) {
    lines.push('');
    lines.push('4) Share & earn (' + referral.payoutPct + '% / ' + referral.discountPct + '% off):');
    lines.push('   Your personal link: ' + referral.referralUrl + ' (code: ' + referral.code + ')');
    lines.push('   ' + referral.termsNote);
  }

  if (deployGuard) {
    lines.push('');
    lines.push('5) Post-deploy check for your engineering team (DEPLOY-GUARD-LINK/1.0):');
    lines.push('   ' + deployGuard.curlCmd);
  }

  lines.push('');
  lines.push('Honest note: technical readiness badges and checks do not guarantee AI citations or search rankings.');

  return {
    protocol: PROTOCOL,
    domain,
    monitor: monitorSku ? {
      sku: monitorSku.id,
      listPriceUsd: monitorListUsd,
      btcPriceUsd: monitorBtcUsd,
      checkoutUrl: monitorCheckoutUrl,
    } : null,
    badge,
    shareCard,
    referral,
    deployGuard,
    worth,
    text: lines.join('\n'),
  };
}

module.exports = {
  PROTOCOL,
  MONITOR_SKU,
  DFY_REF_SKU,
  escapeHtml,
  buildFixDiffShareCard,
  buildVerifiedBadgeSnippet,
  buildDeployGuardSnippet,
  buildSelfHealWorth,
  buildReferralOffer,
  buildVerifiedRetentionBlock,
};
