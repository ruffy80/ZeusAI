// =====================================================================
// OWNERSHIP: Acest fișier este proprietatea exclusivă a lui Vladoi Ionut
// Email: vladoi_ionut@yahoo.com
// BTC Address: bc1q4f7e66z87mdfj56kz0dj5hvcnpmh0qh4wuv22e
// Module: Viral Dynamic GitHub README & Website SVG Score Badge (/badge/:host.svg)
// Zero-dependency shields.io-grade flat vector badges powered by live AIWI/ACME scans.
// Every embedded badge links back to https://zeusai.pro/audit/:host (compounding backlinks).
// =====================================================================
'use strict';

function escXml(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function sanitizeHost(raw) {
  const host = String(raw || '')
    .trim()
    .toLowerCase()
    .replace(/\.svg$/i, '')
    .replace(/^https?:\/\//, '')
    .replace(/[/?#].*$/, '')
    .replace(/:\d+$/, '')
    .replace(/[^a-z0-9.-]/g, '')
    .slice(0, 120);
  if (!host || host.length < 3 || !host.includes('.')) return null;
  return host;
}

function lookupHostScore(host) {
  // 1. Check live AI-Readiness World Index (73+ leaders + community-promoted domains)
  try {
    const aiwi = require('../../backend/modules/ai-readiness-world-index');
    const lb = aiwi.getLeaderboard({ category: 'all', limit: 250, scannedOnly: true });
    const hit = (lb && Array.isArray(lb.entries) ? lb.entries : [])
      .find((e) => e && String(e.host || '').toLowerCase() === host);
    if (hit && Number.isFinite(Number(hit.score))) {
      return {
        scanned: true,
        score: Math.max(0, Math.min(100, Math.round(Number(hit.score)))),
        hasLlmsTxt: Boolean(hit.hasLlmsTxt),
      };
    }
  } catch (_) {}

  // 2. Check persisted ACME audits
  try {
    const acme = require('../../backend/modules/autonomous-client-magnet');
    const rec = acme && typeof acme.getPersistedAudit === 'function' ? acme.getPersistedAudit(host) : null;
    if (rec && Number.isFinite(Number(rec.liveScore != null ? rec.liveScore : rec.score))) {
      const score = Math.max(0, Math.min(100, Math.round(Number(rec.liveScore != null ? rec.liveScore : rec.score))));
      const checks = Array.isArray(rec.checks) ? rec.checks : [];
      const llmsCheck = checks.find((c) => c && c.id === 'llms_txt_present');
      return {
        scanned: true,
        score,
        hasLlmsTxt: llmsCheck ? Boolean(llmsCheck.passed) : Boolean(rec.hasLlmsTxt),
      };
    }
  } catch (_) {}

  return { scanned: false, score: null, hasLlmsTxt: false };
}

function renderScoreBadgeSvg(rawHost, override) {
  const host = sanitizeHost(rawHost);
  const data = override || (host ? lookupHostScore(host) : { scanned: false, score: null, hasLlmsTxt: false });
  const leftText = 'ZeusAI AI-Readiness';
  let rightText = 'Run Free 12-Pt Audit';
  let rightBg = '#0284c7';

  if (data.scanned && Number.isFinite(data.score)) {
    const llmsTag = data.hasLlmsTxt ? ' · /llms.txt ✓' : '';
    rightText = `${data.score}/100${llmsTag}`;
    if (data.score >= 90) rightBg = '#059669';
    else if (data.score >= 75) rightBg = '#0284c7';
    else if (data.score >= 50) rightBg = '#d97706';
    else rightBg = '#dc2626';
  }

  const leftW = Math.max(118, leftText.length * 6.5 + 16);
  const rightW = Math.max(82, rightText.length * 6.5 + 18);
  const totalW = Math.round(leftW + rightW);
  const leftX = Math.round((leftW / 2) * 10);
  const rightX = Math.round((leftW + rightW / 2) * 10);
  const titleText = host ? `${leftText} (${host}): ${rightText}` : `${leftText}: ${rightText}`;

  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${totalW}" height="22" role="img" aria-label="${escXml(titleText)}">`,
    `<title>${escXml(titleText)}</title>`,
    `<linearGradient id="s" x2="0" y2="100%"><stop offset="0" stop-color="#fff" stop-opacity=".12"/><stop offset="1" stop-opacity=".18"/></linearGradient>`,
    `<clipPath id="r"><rect width="${totalW}" height="22" rx="4" fill="#fff"/></clipPath>`,
    `<g clip-path="url(#r)">`,
    `<rect width="${Math.round(leftW)}" height="22" fill="#0f172a"/>`,
    `<rect x="${Math.round(leftW)}" width="${Math.round(rightW)}" height="22" fill="${rightBg}"/>`,
    `<rect width="${totalW}" height="22" fill="url(#s)"/>`,
    `</g>`,
    `<g fill="#fff" text-anchor="middle" font-family="Verdana,Geneva,DejaVu Sans,sans-serif" text-rendering="geometricPrecision" font-size="110">`,
    `<text x="${leftX}" y="150" fill="#010101" fill-opacity=".35" transform="scale(.1)">${escXml(leftText)}</text>`,
    `<text x="${leftX}" y="140" fill="#e2e8f0" transform="scale(.1)">${escXml(leftText)}</text>`,
    `<text x="${rightX}" y="150" fill="#010101" fill-opacity=".35" transform="scale(.1)">${escXml(rightText)}</text>`,
    `<text x="${rightX}" y="140" fill="#ffffff" font-weight="bold" transform="scale(.1)">${escXml(rightText)}</text>`,
    `</g>`,
    `</svg>`,
  ].join('');
}

module.exports = {
  sanitizeHost,
  lookupHostScore,
  renderScoreBadgeSvg,
};
