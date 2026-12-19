// =====================================================================
// OWNERSHIP: Acest fișier este proprietatea exclusivă a lui Vladoi Ionut
// Email: vladoi_ionut@yahoo.com
// BTC Address: bc1q4f7e66z87mdfj56kz0dj5hvcnpmh0qh4wuv22e
// Protocol: LSP/1.0 — Instant Live Service Preview Sandbox (All 84 SKUs)
// Orice copiere, modificare sau distribuție neautorizată este interzisă.
// =====================================================================

'use strict';

const crypto = require('crypto');

const PROTOCOL = 'LSP/1.0';
const DOMAIN = (process.env.PUBLIC_APP_URL || 'https://zeusai.pro')
  .replace(/^['"]|['"]$/g, '')
  .replace(/\/+$/, '');

function safeReq(p) {
  try { return require(p); } catch (_) { return null; }
}

function getAllUnifiedItems() {
  const ussb = safeReq('./unicorn-site-synaptic-bridge');
  if (!ussb || typeof ussb.getUnifiedCatalog !== 'function') return [];
  const unified = ussb.getUnifiedCatalog();
  return Array.isArray(unified && unified.items) ? unified.items : [];
}

function pickSynergyCompanion(item, allItems) {
  if (!item) return 'instant-seo-content-pack';
  const id = String(item.id || '');
  const pairMap = {
    'instant-website-audit': 'instant-seo-content-pack',
    'instant-seo-content-pack': 'instant-website-audit',
    'unicorn:ai-cfo-agent': 'unicorn:ai-sdr-sales-agent',
    'unicorn:ai-sdr-sales-agent': 'unicorn:ai-cfo-agent',
    'unicorn:witness-notary-api': 'unicorn:mcp-a2a-enterprise-bridge',
    'unicorn:ai-search-drift-shield': 'unicorn:zero-key-organic-distribution',
    'unicorn:multi-llm-council-api': 'unicorn:witness-notary-api',
    'unicorn:mcp-a2a-enterprise-bridge': 'unicorn:witness-notary-api',
    'unicorn:runtime-immunity-shield': 'unicorn:mission-control-command',
    'unicorn:abandoned-cart-recovery': 'unicorn:ai-cfo-agent',
    'unicorn:gaes-ci-evolution-pack': 'unicorn:runtime-immunity-shield',
    'unicorn:zero-key-organic-distribution': 'unicorn:ai-search-drift-shield',
  };
  if (pairMap[id]) return pairMap[id];
  if (id.startsWith('academy:')) return id === 'academy:ai-agents-campus' ? 'academy:btc-commerce-campus' : 'academy:ai-agents-campus';
  if (id.startsWith('unicorn:')) return id === 'unicorn:witness-notary-api' ? 'unicorn:ai-search-drift-shield' : 'unicorn:witness-notary-api';
  const fallback = allItems.find((x) => x.id === 'instant-seo-content-pack' && x.id !== id)
    || allItems.find((x) => x.id === 'instant-website-audit' && x.id !== id);
  return fallback ? fallback.id : 'instant-seo-content-pack';
}

function cleanGoal(raw) {
  return String(raw || '').replace(/[\r\n\t]+/g, ' ').trim().slice(0, 220);
}

function normalizeDomainHost(raw) {
  const s = String(raw || '').trim();
  if (!s) return '';
  const withProto = /^https?:\/\//i.test(s) ? s : `https://${s}`;
  try {
    const u = new URL(withProto);
    return u.hostname.toLowerCase();
  } catch (_) {
    return '';
  }
}

/**
 * Generate an authentic, non-fabricated, SHA-256-fingerprinted live preview for ANY of the 84 unified SKUs.
 * Hydrates real metadata from USSB, USC (preserving true presetModules), ASPE blueprints, and optional
 * live/cached ACME/1.0 domain audit signals.
 */
async function generateLivePreview({ serviceId, domain = '', goal = '', runLiveScan = false } = {}) {
  const requestedId = String(serviceId || '').trim();
  const allItems = getAllUnifiedItems();
  if (!allItems.length) {
    return { ok: false, error: 'catalog_unavailable' };
  }

  let item = allItems.find((x) => x.id === requestedId);
  if (!item && requestedId) {
    const q = requestedId.toLowerCase();
    item = allItems.find((x) => String(x.id || '').toLowerCase() === q
      || String(x.title || '').toLowerCase().includes(q));
  }
  if (!item) {
    return {
      ok: false,
      error: 'service_not_found',
      requestedId,
      availableCount: allItems.length,
      sampleIds: allItems.slice(0, 10).map((x) => x.id),
    };
  }

  const usc = safeReq('./unicorn-sovereign-catalog');
  const aspe = safeReq('./autonomous-service-provisioning');
  const acme = safeReq('./autonomous-client-magnet');

  const uscRecord = (usc && typeof usc.getById === 'function') ? usc.getById(item.id) : null;
  let blueprint = null;
  if (aspe && typeof aspe.getServiceBlueprint === 'function') {
    try { blueprint = aspe.getServiceBlueprint(item.id); } catch (_) {}
  }

  // Avoid USSB generic ASPE fallback overwrite by preferring USC presetModules when present
  const activatedModules = Array.from(new Set([
    ...(Array.isArray(uscRecord && uscRecord.unicornModules) ? uscRecord.unicornModules : []),
    ...(Array.isArray(item.presetModules) ? item.presetModules : []),
    ...(Array.isArray(item.unicornModules) && (!uscRecord || !uscRecord.unicornModules) ? item.unicornModules : []),
  ].filter(Boolean)));

  const priceUsd = Number(item.priceUsd || 0);
  const btcPriceUsd = Number((priceUsd * 0.90).toFixed(2));
  const cleanHost = normalizeDomainHost(domain);
  const userGoal = cleanGoal(goal);

  let domainAudit = null;
  if (cleanHost && acme) {
    const isPrivate = typeof acme.isPrivateOrBlockedHost === 'function' && acme.isPrivateOrBlockedHost(cleanHost);
    if (!isPrivate) {
      domainAudit = typeof acme.getPersistedAudit === 'function' ? acme.getPersistedAudit(cleanHost) : null;
      if (!domainAudit && runLiveScan && process.env.NODE_ENV !== 'test' && typeof acme.runProofBeforePayTeaser === 'function') {
        try {
          const live = await acme.runProofBeforePayTeaser(`https://${cleanHost}`);
          if (live && live.ok) {
            domainAudit = {
              host: live.host,
              score: live.liveScore,
              passedCount: live.checksPassed,
              checksTotal: live.checksTotal,
              detectedGaps: live.detectedGaps,
              scannedAt: live.scannedAt,
            };
          }
        } catch (_) {}
      }
    }
  }

  const summary = (uscRecord && uscRecord.summary)
    || (blueprint && blueprint.description)
    || `Autonomous ${item.title} provisioned and verified end-to-end on the Unicorn ASPE/1.0 + Ed25519 runtime.`;
  const deliverable = (uscRecord && uscRecord.deliverable)
    || (blueprint && blueprint.deliverable)
    || 'Isolated ASPE/1.0 autonomous workspace + scoped zai_auto_* API key + Ed25519-signed execution receipt';

  const deliverySteps = [
    `1. Checkout verified automatically on Bitcoin Direct (-10%), PayPal, or NOWPayments (Card & 300+ Crypto) — zero manual approval.`,
    `2. ASPE/1.0 provisions isolated workspace activating [${activatedModules.join(', ') || 'autonomous-service-provisioning'}].`,
    `3. Scoped API key (zai_auto_*) + live deliverable capsule generated${cleanHost ? ` tailored to ${cleanHost}` : ''}.`,
    `4. Cryptographic Ed25519 receipt sealed & publicly verifiable at /witness/:receiptId + printable B2B Tax Invoice.`,
  ];

  let publicSample = null;
  try {
    publicSample = require('../../src/commerce/public-samples')
      .sampleForSku(item.id, priceUsd);
  } catch (_) { publicSample = null; }

  const sampleArtifactLines = [
    `# ZeusAI Live Preview Blueprint — ${item.title}`,
    ...(publicSample ? [`Public sample deliverable (${publicSample.date}): ${DOMAIN}${publicSample.url}`] : []),
    `SKU: ${item.id} | Tier: ${item.tier || 'pro'} | Group: ${item.group || 'unicorn'}`,
    cleanHost ? `Target Domain: https://${cleanHost}` : 'Target Domain: (add your domain for live 12-pt gap injection)',
    userGoal ? `Declared Objective: ${userGoal}` : 'Declared Objective: Autonomous production deployment & measurable ROI',
    '',
    '## Activated Unicorn Modules (Real Runtime Wiring)',
    ...activatedModules.map((m) => `- ${m}`),
    '',
    '## Post-Payment Deliverable Package',
    `- ${deliverable}`,
    '- Offline-verifiable Ed25519 Witness Receipt + B2B VAT/CUI Printable Invoice',
    '- Zero-friction Autonomous Provisioning (<60s from confirmed settlement)',
  ];

  if (domainAudit) {
    sampleArtifactLines.push(
      '',
      `## Live Domain Signals Detected for ${domainAudit.host}`,
      `- Current Live AI-Readiness Score: ${domainAudit.score}/100 (${domainAudit.passedCount}/${domainAudit.checksTotal} checks passed)`,
      ...((domainAudit.detectedGaps || []).slice(0, 5).map((g) => `- Gap to Auto-Remediate: ${g.issue} -> ${g.remediation}`)),
    );
  }

  const sampleDeliverablePreview = sampleArtifactLines.join('\n');
  const previewFingerprint = crypto
    .createHash('sha256')
    .update(`${item.id}|${cleanHost}|${userGoal}|${activatedModules.join(',')}`)
    .digest('hex')
    .slice(0, 24);

  // Live HMAC-sealed 2-module Synergy Bundle Upsell (-15% bundle + -10% BTC) + CEGO/2.0 self-evolving hook
  const companionId = pickSynergyCompanion(item, allItems);
  let synergyBundle = null;
  if (usc && typeof usc.quoteAutonomousBundle === 'function' && companionId && companionId !== item.id) {
    try {
      const q = usc.quoteAutonomousBundle([item.id, companionId]);
      if (q && q.ok) {
        const savingsUsd = Math.round((Number(q.subtotalUsd || 0) - Number(q.btcFinalUsd || 0)) * 100) / 100;
        const cego = safeReq('./cognitive-growth-optimizer');
        const variant = (cego && typeof cego.selectVariant === 'function')
          ? cego.selectVariant('preview_bundle_hook')
          : null;
        const discountPct = Number(q.synergyDiscountPct || 15);
        const listTotalUsd = Number(q.subtotalUsd || 0);
        const bundleFiatUsd = Number(q.finalUsd || 0);
        const bundleBtcUsd = Number(q.btcFinalUsd || 0);
        const interp = (tpl) => String(tpl || '')
          .replace(/\{discountPct\}/g, String(discountPct))
          .replace(/\{companionId\}/g, String(companionId))
          .replace(/\{serviceTitle\}/g, String(item.title || item.id))
          .replace(/\{savingsUsd\}/g, savingsUsd.toFixed(2))
          .replace(/\{bundleBtcUsd\}/g, bundleBtcUsd.toFixed(2))
          .replace(/\{listTotalUsd\}/g, listTotalUsd.toFixed(2));
        const cgQ = (variant && variant.ok)
          ? `&cg_exp=${encodeURIComponent(variant.experimentId)}&cg_var=${encodeURIComponent(variant.variantId)}`
          : '';
        const urlExtra = `${cleanHost ? `&url=${encodeURIComponent('https://' + cleanHost)}` : ''}${cgQ}`;
        synergyBundle = {
          bundleSku: q.bundleSku,
          skuIds: q.bundleIds || [item.id, companionId],
          companionId,
          discountPct,
          listTotalUsd,
          bundleFiatUsd,
          bundleBtcUsd,
          savingsUsd,
          bundleToken: q.bundleToken || null,
          hookBadge: (variant && variant.ok && variant.copy)
            ? interp(variant.copy.badgeTpl)
            : `🔥 Synergy Bundle Upgrade (-${discountPct}% + -10% BTC)`,
          hookHeadline: (variant && variant.ok && variant.copy)
            ? interp(variant.copy.headlineTpl)
            : `Pair with ${companionId} and save $${savingsUsd.toFixed(2)} instantly`,
          hookCtaLabel: (variant && variant.ok && variant.copy)
            ? interp(variant.copy.ctaTpl)
            : `⚡ Unlock Sealed 2-Module Bundle ($${bundleBtcUsd.toFixed(2)} BTC) →`,
          growthExperiment: (variant && variant.ok)
            ? {
              experimentId: variant.experimentId,
              variantId: variant.variantId,
              label: variant.label,
              phase: variant.phase,
              ucbScore: variant.ucbScore,
            }
            : null,
          btcCheckoutUrl: `${q.rails && q.rails.btc ? q.rails.btc : `${DOMAIN}/checkout/?plan=${encodeURIComponent(q.bundleSku)}&rail=btc`}${urlExtra}`,
          paypalCheckoutUrl: `${q.rails && q.rails.paypal ? q.rails.paypal : `${DOMAIN}/checkout/?plan=${encodeURIComponent(q.bundleSku)}&rail=paypal`}${urlExtra}`,
          nowpaymentsCheckoutUrl: `${q.rails && q.rails.nowpayments ? q.rails.nowpayments : `${DOMAIN}/checkout/?plan=${encodeURIComponent(q.bundleSku)}&rail=nowpayments`}${urlExtra}`,
        };
      }
    } catch (_) {}
  }

  const urlSuffix = cleanHost ? `&url=${encodeURIComponent('https://' + cleanHost)}` : '';
  const baseCheckout = `${DOMAIN}/checkout/?plan=${encodeURIComponent(item.id)}${urlSuffix}`;

  return {
    ok: true,
    protocol: PROTOCOL,
    generatedAt: new Date().toISOString(),
    previewFingerprint,
    totalCatalogSkus: allItems.length,
    service: {
      id: item.id,
      title: item.title,
      group: item.group || 'unicorn',
      tier: item.tier || 'pro',
      source: item.source || 'catalog',
      priceUsd,
      btcPriceUsd,
      buyable: Boolean(item.buyable),
      summary,
      deliverable,
      activatedModules,
    },
    domainContext: domainAudit
      ? {
        host: domainAudit.host,
        score: domainAudit.score,
        passedCount: domainAudit.passedCount,
        checksTotal: domainAudit.checksTotal,
        gapsCount: (domainAudit.detectedGaps || []).length,
        reportUrl: `${DOMAIN}/audit/${encodeURIComponent(domainAudit.host)}`,
      }
      : (cleanHost ? { host: cleanHost, note: 'No cached scan yet — run live scan at /tools/ai-readiness-audit' } : null),
    deliverySteps,
    sampleDeliverablePreview,
    sampleUrl: publicSample ? `${DOMAIN}${publicSample.url}` : null,
    sampleCategory: publicSample ? publicSample.id : null,
    sampleDate: publicSample ? publicSample.date : null,
    synergyBundle,
    checkoutRails: {
      bitcoinDirect: {
        label: `Bitcoin Direct ($${btcPriceUsd.toFixed(2)} · -10% Instant Discount)`,
        priceUsd: btcPriceUsd,
        url: `${baseCheckout}&rail=btc`,
      },
      paypal: {
        label: `PayPal ($${priceUsd.toFixed(2)})`,
        priceUsd,
        url: `${baseCheckout}&rail=paypal`,
      },
      nowpayments: {
        label: `Card / NOWPayments 300+ Crypto ($${priceUsd.toFixed(2)})`,
        priceUsd,
        url: `${baseCheckout}&rail=nowpayments`,
      },
    },
  };
}

module.exports = {
  PROTOCOL,
  generateLivePreview,
};
