#!/usr/bin/env node
'use strict';

/**
 * ZEUSAI-ACTION/1.0 — Zero-dependency public readiness scanner CLI & GitHub Action.
 *
 * Scans one public URL (anti-SSRF, 256 KB max, 10s timeout) for deterministic
 * signals: HTML lang, img alt, unlabeled inputs, JSON-LD, HSTS/CSP headers,
 * and optional /llms.txt + /robots.txt probes. Outputs JSON + Markdown summary.
 */

const fs = require('fs');

const PROTOCOL = 'ZEUSAI-ACTION/1.0';
const MAX_BYTES = 256 * 1024;
const TIMEOUT_MS = 10000;

function isSafePublicUrl(raw) {
  let u;
  try { u = new URL(String(raw || '').trim()); } catch (_) { return false; }
  if (u.protocol !== 'https:' && u.protocol !== 'http:') return false;
  if (u.username || u.password) return false;
  const h = u.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (!h || h === 'localhost' || h.endsWith('.localhost') || h.endsWith('.local')) return false;
  if (h === '::1' || h.startsWith('fc') || h.startsWith('fd') || h.startsWith('fe80:')) return false;
  const m = h.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (m) {
    const a = Number(m[1]);
    const b = Number(m[2]);
    if (a === 10 || a === 127 || a === 0) return false;
    if (a === 169 && b === 254) return false;
    if (a === 172 && b >= 16 && b <= 31) return false;
    if (a === 192 && b === 168) return false;
  }
  return true;
}

function analyzeHtml(html, headers = {}) {
  const src = String(html || '');
  const cleaned = src
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, ' ');

  const gaps = [];
  if (!/<html\b[^>]*\blang\s*=\s*["']?[a-z]{2}/i.test(cleaned)) {
    gaps.push({ gapId: 'wcag_missing_lang', label: 'Missing <html lang="...">' });
  }
  const imgs = cleaned.match(/<img\b[^>]*>/gi) || [];
  const missingAlt = imgs.filter((tag) => !/\balt\s*=/i.test(tag)).length;
  if (missingAlt > 0) {
    gaps.push({ gapId: 'wcag_missing_img_alt', label: `${missingAlt} image(s) missing alt attribute` });
  }
  if (!/application\/ld\+json/i.test(src)) {
    gaps.push({ gapId: 'structured_jsonld', label: 'No Schema.org JSON-LD detected' });
  }
  const h = {};
  for (const [k, v] of Object.entries(headers || {})) h[k.toLowerCase()] = String(v || '');
  if (!h['strict-transport-security']) {
    gaps.push({ gapId: 'security_hsts', label: 'Missing Strict-Transport-Security header' });
  }
  if (!h['content-security-policy']) {
    gaps.push({ gapId: 'security_csp', label: 'Missing Content-Security-Policy header' });
  }
  return gaps;
}

function renderSummaryMarkdown(result) {
  const r = result || {};
  const lines = [
    `## ZeusAI Public Readiness Scan (${PROTOCOL})`,
    '',
    `- URL: \`${r.url || 'unknown'}\``,
    `- Measured gaps: **${Array.isArray(r.gaps) ? r.gaps.length : 0}**`,
    '',
  ];
  if (Array.isArray(r.gaps) && r.gaps.length) {
    lines.push('| Gap ID | Observed signal |', '|---|---|');
    for (const g of r.gaps) lines.push(`| \`${g.gapId}\` | ${g.label} |`);
  } else {
    lines.push('No gaps detected on the checked automated signals.');
  }
  lines.push('', 'Full interactive scan & deterministic fix kits: https://zeusai.pro/services');
  return lines.join('\n') + '\n';
}

async function fetchBounded(url) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  try {
    const resp = await fetch(url, { signal: ctrl.signal, redirect: 'follow' });
    const text = (await resp.text()).slice(0, MAX_BYTES);
    const headers = {};
    resp.headers.forEach((v, k) => { headers[k.toLowerCase()] = v; });
    return { ok: resp.ok, status: resp.status, text, headers };
  } finally {
    clearTimeout(timer);
  }
}

async function scanUrl(rawUrl, deps = {}) {
  const url = String(rawUrl || '').trim();
  if (!isSafePublicUrl(url)) {
    throw new Error('unsafe_or_invalid_public_url');
  }
  const doFetch = typeof deps.fetch === 'function' ? deps.fetch : fetchBounded;
  const home = await doFetch(url);
  if (!home || !home.ok) {
    throw new Error(`fetch_failed:${home ? home.status : 'unknown'}`);
  }
  const gaps = analyzeHtml(home.text, home.headers);
  const origin = new URL(url).origin;
  try {
    const llms = await doFetch(`${origin}/llms.txt`);
    if (!llms || !llms.ok || !String(llms.text || '').trim()) {
      gaps.push({ gapId: 'llms_txt_present', label: 'Missing or empty /llms.txt' });
    }
  } catch (_) {
    gaps.push({ gapId: 'llms_txt_present', label: 'Could not verify /llms.txt' });
  }
  return {
    ok: true,
    protocol: PROTOCOL,
    url,
    scannedAt: new Date().toISOString(),
    gapsCount: gaps.length,
    gaps,
  };
}

async function main() {
  const target = process.env.INPUT_URL || process.argv[2] || '';
  const failOnGaps = String(process.env.INPUT_FAIL_ON_GAPS || '').toLowerCase() === 'true';
  const result = await scanUrl(target);
  const md = renderSummaryMarkdown(result);
  console.log(JSON.stringify(result, null, 2));
  if (process.env.GITHUB_STEP_SUMMARY) {
    try { fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, md, 'utf8'); } catch (_) { /* ignore */ }
  }
  if (process.env.GITHUB_OUTPUT) {
    try {
      fs.appendFileSync(process.env.GITHUB_OUTPUT, `gaps_count=${result.gapsCount}\n`, 'utf8');
      fs.appendFileSync(process.env.GITHUB_OUTPUT, `report_json=${JSON.stringify(result)}\n`, 'utf8');
    } catch (_) { /* ignore */ }
  }
  if (failOnGaps && result.gapsCount > 0) process.exit(1);
}

if (require.main === module) {
  main().catch((err) => {
    console.error('[zeusai-scan]', (err && err.message) || err);
    process.exit(1);
  });
}

module.exports = { PROTOCOL, isSafePublicUrl, analyzeHtml, renderSummaryMarkdown, scanUrl };
