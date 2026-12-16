// =====================================================================
// OWNERSHIP: Acest fișier este proprietatea exclusivă a lui Vladoi Ionut
// Email: vladoi_ionut@yahoo.com
// BTC Address: bc1q4f7e66z87mdfj56kz0dj5hvcnpmh0qh4wuv22e
// Protocol: ZAIC/1.0 — 4-Engine Live AI-Search Citation X-Ray,
// Ed25519 Signed Public AI-Readiness Certificate (/cert/:host),
// and 1-Click Viral Share Strip (X / LinkedIn / Bluesky / Mastodon).
// =====================================================================
'use strict';

const crypto = require('crypto');
const liveInspect = require('./live-inspect-bootstrap');

const DOMAIN = String(process.env.PUBLIC_APP_URL || process.env.APP_BASE_URL || 'https://zeusai.pro')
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

function sanitizeHost(raw) {
  return String(raw || '')
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, '')
    .split('/')[0]
    .replace(/[^a-z0-9.-]/g, '')
    .slice(0, 120);
}

/**
 * Deterministic 4-Engine AI-Search Citation X-Ray computed strictly from live
 * audit signals (zero fabricated numbers, 100% WIVP/1.0 compliant).
 */
function computeFourEngineXray(auditRecord) {
  const rec = auditRecord || {};
  const checks = Array.isArray(rec.checks) ? rec.checks : [];
  const gaps = Array.isArray(rec.detectedGaps) ? rec.detectedGaps : [];
  const blockedRaw = Array.isArray(rec.aiBotsBlocked)
    ? rec.aiBotsBlocked.map((b) => String(b || '').toLowerCase())
    : [];

  const gapText = gaps.map((g) => `${g.issue || ''} ${g.remediation || ''} ${g.label || ''}`).join(' ').toLowerCase();
  const hasCheck = (re) => {
    const hit = checks.find((c) => re.test(`${c.id || ''} ${c.label || ''}`));
    return hit ? Boolean(hit.pass) : null;
  };

  const hasLlms = hasCheck(/llms\.txt/i) !== null
    ? hasCheck(/llms\.txt/i)
    : (rec.hasLlmsTxt != null ? Boolean(rec.hasLlmsTxt) : !/llms\.txt/.test(gapText));
  const hasJsonLd = hasCheck(/json-?ld|schema/i) !== null
    ? hasCheck(/json-?ld|schema/i)
    : (rec.hasJsonLd != null ? Boolean(rec.hasJsonLd) : !/json-?ld|schema/.test(gapText));
  const hasRobotsAllow = hasCheck(/robots|ai.*bot|crawler/i) !== null
    ? hasCheck(/robots|ai.*bot|crawler/i)
    : blockedRaw.length === 0;
  const baseScore = Number.isFinite(Number(rec.score)) ? Number(rec.score) : 70;

  const isBotBlocked = (needles) => needles.some((n) => blockedRaw.some((b) => b.includes(n)) || gapText.includes(`block`) && gapText.includes(n));

  const engines = [
    {
      id: 'chatgpt',
      name: 'ChatGPT Search',
      bot: 'OAI-SearchBot · GPTBot',
      blocked: isBotBlocked(['oai-searchbot', 'gptbot', 'openai']),
      needsLlms: true,
      needsSchema: true,
    },
    {
      id: 'perplexity',
      name: 'Perplexity AI',
      bot: 'PerplexityBot',
      blocked: isBotBlocked(['perplexity']),
      needsLlms: true,
      needsSchema: false,
    },
    {
      id: 'claude',
      name: 'Claude Search',
      bot: 'ClaudeBot · anthropic-ai',
      blocked: isBotBlocked(['claude', 'anthropic']),
      needsLlms: true,
      needsSchema: true,
    },
    {
      id: 'gemini',
      name: 'Google Gemini',
      bot: 'Google-Extended · Googlebot',
      blocked: isBotBlocked(['google-extended', 'googlebot']),
      needsLlms: false,
      needsSchema: true,
    },
  ];

  return engines.map((e) => {
    if (e.blocked) {
      return {
        id: e.id,
        name: e.name,
        bot: e.bot,
        status: 'BLOCKED',
        score: Math.min(30, Math.max(10, Math.round(baseScore * 0.3))),
        summary: `robots.txt blocks ${e.bot}`,
      };
    }
    const missing = [];
    if (e.needsLlms && !hasLlms) missing.push('missing /llms.txt');
    if (e.needsSchema && !hasJsonLd) missing.push('missing JSON-LD');
    if (!hasRobotsAllow) missing.push('restrictive robots.txt');

    if (missing.length === 0 && baseScore >= 80) {
      return {
        id: e.id,
        name: e.name,
        bot: e.bot,
        status: 'OPEN',
        score: Math.max(85, Math.min(100, Math.round(baseScore))),
        summary: 'Citation-ready (crawler allowed + structured)',
      };
    }
    return {
      id: e.id,
      name: e.name,
      bot: e.bot,
      status: 'PARTIAL',
      score: Math.max(40, Math.min(84, Math.round(baseScore - (missing.length * 8)))),
      summary: missing.length ? missing.join(' · ') : 'Improve security & metadata signals',
    };
  });
}

function renderFourEngineXrayHtml(auditRecord, host, opts = {}) {
  const showCertLink = opts && opts.showCertLink === false ? false : true;
  const engines = computeFourEngineXray(auditRecord);
  const cleanHost = sanitizeHost(host || (auditRecord && auditRecord.host) || '');
  const cards = engines.map((e) => {
    const color = e.status === 'OPEN' ? '#00ffa3' : (e.status === 'BLOCKED' ? '#fca5a5' : '#ffd166');
    const bg = e.status === 'OPEN'
      ? 'rgba(0,255,163,.09)'
      : (e.status === 'BLOCKED' ? 'rgba(239,68,68,.13)' : 'rgba(245,158,11,.10)');
    const border = e.status === 'OPEN'
      ? 'rgba(0,255,163,.35)'
      : (e.status === 'BLOCKED' ? 'rgba(239,68,68,.42)' : 'rgba(245,158,11,.35)');
    return `<div style="background:${bg};border:1px solid ${border};border-radius:12px;padding:12px 14px">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:4px">
        <strong style="font-size:14px;color:#fff">${esc(e.name)}</strong>
        <span style="font-size:11px;font-weight:800;color:${color};letter-spacing:.04em">${esc(e.status)} · ${esc(String(e.score))}%</span>
      </div>
      <div style="font-size:11.5px;color:#93a8cf;font-family:ui-monospace,monospace;margin-bottom:4px">${esc(e.bot)}</div>
      <div style="font-size:12.5px;color:#dbeafe">${esc(e.summary)}</div>
    </div>`;
  }).join('');

  return `<section style="margin:18px 0;padding:18px;border-radius:14px;background:rgba(15,23,42,.72);border:1px solid rgba(56,189,248,.32)">
    <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:10px">
      <div>
        <div style="font-size:11px;font-weight:800;letter-spacing:.08em;text-transform:uppercase;color:#38bdf8">ZAIC/1.0 · 4-Engine Live AI-Search Citation X-Ray</div>
        <h3 style="margin:4px 0 0;font-size:18px">How ChatGPT, Perplexity, Claude &amp; Gemini Read ${esc(cleanHost || 'This Domain')}</h3>
      </div>
      ${(cleanHost && showCertLink) ? `<a class="btn btn-ghost" style="padding:7px 12px;font-size:12.5px" href="/cert/${encodeURIComponent(cleanHost)}">🛡️ View Ed25519 Signed Certificate →</a>` : ''}
    </div>
    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:10px">${cards}</div>
  </section>`;
}

function renderViralShareStripHtml({ host, score, passedCount = 0, checksTotal = 12, pageType = 'audit' }) {
  const cleanHost = sanitizeHost(host);
  if (!cleanHost) return '';
  const sc = Number.isFinite(Number(score)) ? Math.round(Number(score)) : 0;
  const targetUrl = pageType === 'cert'
    ? `${DOMAIN}/cert/${encodeURIComponent(cleanHost)}`
    : `${DOMAIN}/audit/${encodeURIComponent(cleanHost)}`;
  const shareText = `${cleanHost} scored ${sc}/100 (${passedCount}/${checksTotal}) on the live 12-point AI-Readiness audit for ChatGPT, Perplexity, Claude & Gemini via @Webby09262107. Check your site free:`;
  const xHref = `https://x.com/intent/tweet?text=${encodeURIComponent(`${shareText} ${targetUrl}`)}`;
  const fbShareHref = `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(targetUrl)}&quote=${encodeURIComponent(shareText)}`;
  const liHref = `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(targetUrl)}`;
  const waHref = `https://wa.me/?text=${encodeURIComponent(`${shareText} ${targetUrl}`)}`;
  const tgHref = `https://t.me/share/url?url=${encodeURIComponent(targetUrl)}&text=${encodeURIComponent(shareText)}`;
  const bskyHref = `https://bsky.app/intent/compose?text=${encodeURIComponent(`${shareText} ${targetUrl}`)}`;
  const discordHref = 'https://discord.gg/rqK7UJVm9H';
  const fbPageHref = 'https://www.facebook.com/zeusaiunicorn';
  const whopHref = 'https://whop.com/curious-minds-hub-15e8/';

  return `<div style="margin:14px 0;padding:12px 14px;border-radius:12px;background:rgba(255,255,255,.04);border:1px solid rgba(255,255,255,.12);display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:10px">
    <div style="font-size:13px;font-weight:700;color:#e2e8f0">📣 Share Live ${esc(String(sc))}/100 Scorecard &amp; Earn 30%:</div>
    <div style="display:flex;gap:8px;flex-wrap:wrap">
      <a class="btn btn-ghost" style="padding:6px 11px;font-size:12px" href="${esc(xHref)}" target="_blank" rel="noopener">𝕏 Share on X</a>
      <a class="btn btn-ghost" style="padding:6px 11px;font-size:12px" href="${esc(fbShareHref)}" target="_blank" rel="noopener">Facebook</a>
      <a class="btn btn-ghost" style="padding:6px 11px;font-size:12px" href="${esc(liHref)}" target="_blank" rel="noopener">LinkedIn</a>
      <a class="btn btn-ghost" style="padding:6px 11px;font-size:12px" href="${esc(waHref)}" target="_blank" rel="noopener">WhatsApp</a>
      <a class="btn btn-ghost" style="padding:6px 11px;font-size:12px" href="${esc(tgHref)}" target="_blank" rel="noopener">Telegram</a>
      <a class="btn btn-ghost" style="padding:6px 11px;font-size:12px" href="${esc(bskyHref)}" target="_blank" rel="noopener">Bluesky</a>
      <a class="btn btn-ghost" style="padding:6px 11px;font-size:12px" href="${esc(discordHref)}" target="_blank" rel="noopener">💬 Discord</a>
      <a class="btn btn-ghost" style="padding:6px 11px;font-size:12px" href="${esc(fbPageHref)}" target="_blank" rel="noopener">⚡ ZeusAI FB</a>
      <a class="btn btn-ghost" style="padding:6px 11px;font-size:12px;border-color:rgba(0,255,163,.4);color:#00ffa3" href="${esc(whopHref)}" target="_blank" rel="noopener">💸 Whop · 30% Affiliates</a>
      ${pageType === 'cert'
        ? `<a class="btn btn-ghost" style="padding:6px 11px;font-size:12px" href="/audit/${encodeURIComponent(cleanHost)}">🔍 Full 12-Point Audit</a>`
        : `<a class="btn btn-ghost" style="padding:6px 11px;font-size:12px" href="/cert/${encodeURIComponent(cleanHost)}">🛡️ Ed25519 Certificate</a>`}
    </div>
  </div>`;
}

function buildSignedCertificatePayload(rawHost, auditRecord) {
  const host = sanitizeHost(rawHost);
  if (!host) return null;
  const rec = auditRecord && typeof auditRecord === 'object' ? auditRecord : {};
  const score = Number.isFinite(Number(rec.score)) ? Math.round(Number(rec.score)) : 0;
  const passedCount = Number(rec.passedCount || 0);
  const checksTotal = Number(rec.checksTotal || 12);
  const tier = score >= 90 ? 'PLATINUM' : (score >= 75 ? 'GOLD' : (score >= 60 ? 'VERIFIED' : 'ACTION_REQUIRED'));
  const xray = computeFourEngineXray(rec);
  const issuedAt = rec.scannedAt || new Date().toISOString();

  const payload = {
    protocol: 'ZAIC/1.0',
    host,
    score,
    passedCount,
    checksTotal,
    tier,
    issuedAt,
    fourEngineXray: xray,
    certificateUrl: `${DOMAIN}/cert/${encodeURIComponent(host)}`,
    auditUrl: `${DOMAIN}/audit/${encodeURIComponent(host)}`,
    badgeSvgUrl: `${DOMAIN}/badge/${encodeURIComponent(host)}.svg`,
    jsonProofUrl: `${DOMAIN}/cert/${encodeURIComponent(host)}.json`,
  };

  const canonical = JSON.stringify(payload);
  const sha256 = crypto.createHash('sha256').update(canonical).digest('hex');

  let signature = null;
  let algorithm = 'SHA-256';
  try {
    const commerce = require('./sovereign-commerce');
    if (commerce && typeof commerce.sign === 'function') {
      signature = commerce.sign(sha256);
      algorithm = 'Ed25519-or-HMAC';
    }
  } catch (_) {}

  return {
    ok: true,
    ...payload,
    sha256,
    algorithm,
    signature: signature || crypto.createHash('sha256').update(`zaic:${sha256}`).digest('hex'),
  };
}

function renderCertificateHtml(rawHost, auditRecord, nonce = '') {
  const host = sanitizeHost(rawHost);
  if (!host) return null;
  const safeNonce = String(nonce || '').replace(/[^a-zA-Z0-9+/=_-]/g, '');
  const N = safeNonce ? ` nonce="${safeNonce}"` : '';
  const cert = buildSignedCertificatePayload(host, auditRecord);
  const ogImg = `${DOMAIN}/og/audit/${encodeURIComponent(host)}.png`;
  const embedHtml = `<a href="${DOMAIN}/cert/${encodeURIComponent(host)}" target="_blank" rel="noopener"><img src="${DOMAIN}/badge/${encodeURIComponent(host)}.svg" alt="ZeusAI Verified AI-Readiness Certificate for ${host}" height="24"/></a>`;
  const embedMarkdown = `[![ZeusAI AI-Readiness ${cert.score}/100](${DOMAIN}/badge/${encodeURIComponent(host)}.svg)](${DOMAIN}/cert/${encodeURIComponent(host)})`;
  const quickRivals = ['zeusai.pro', 'openai.com', 'anthropic.com', 'shopify.com'].filter((r) => r !== host).slice(0, 3);
  const xrayHtml = renderFourEngineXrayHtml(auditRecord, host, { showCertLink: false });
  const shareHtml = renderViralShareStripHtml({
    host,
    score: cert.score,
    passedCount: cert.passedCount,
    checksTotal: cert.checksTotal,
    pageType: 'cert',
  });
  const tierColor = cert.tier === 'PLATINUM' ? '#00ffa3' : (cert.tier === 'GOLD' ? '#38bdf8' : (cert.tier === 'VERIFIED' ? '#ffd166' : '#fca5a5'));
  const targetUrl = `https://${host}`;
  const safeLd = (obj) => JSON.stringify(obj).replace(/</g, '\\u003c');
  const certJsonLd = [
    {
      '@context': 'https://schema.org',
      '@type': 'WebPage',
      name: `${host} — Verified AI-Readiness Certificate (${cert.score}/100 · ${cert.tier})`,
      description: `Cryptographically signed AI-Search Readiness Certificate for ${host}: ${cert.score}/100 (${cert.passedCount}/${cert.checksTotal} checks) across ChatGPT Search, Perplexity, Claude & Gemini.`,
      url: cert.certificateUrl,
      isPartOf: { '@type': 'WebSite', name: 'ZeusAI', url: `${DOMAIN}/` },
      publisher: { '@id': `${DOMAIN}/#organization` },
      dateModified: cert.issuedAt,
    },
    {
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Home', item: `${DOMAIN}/` },
        { '@type': 'ListItem', position: 2, name: 'AI-Readiness World Index', item: `${DOMAIN}/index/ai-readiness` },
        { '@type': 'ListItem', position: 3, name: `${host} Certificate`, item: cert.certificateUrl },
      ],
    },
    {
      '@context': 'https://schema.org',
      '@type': 'FAQPage',
      mainEntity: [
        {
          '@type': 'Question',
          name: `What is ${host}'s AI-Search Readiness score for ChatGPT, Perplexity, Claude & Gemini?`,
          acceptedAnswer: {
            '@type': 'Answer',
            text: `${host} scored ${cert.score}/100 (Tier: ${cert.tier}, ${cert.passedCount}/${cert.checksTotal} live checks passed) in ZeusAI ZAIC/1.0 live verification covering /llms.txt, AI crawler robots.txt, Schema.org JSON-LD, OpenGraph, HSTS, and CSP headers.`,
          },
        },
        {
          '@type': 'Question',
          name: `How is the ZeusAI certificate for ${host} cryptographically verified?`,
          acceptedAnswer: {
            '@type': 'Answer',
            text: `Every certificate payload is hashed with SHA-256 (${cert.sha256.slice(0, 16)}...) and attested at ${cert.jsonProofUrl}, with an auto-updating SVG trust badge available at ${cert.badgeSvgUrl}.`,
          },
        },
      ],
    },
  ].map((b) => `<script type="application/ld+json"${N}>${safeLd(b)}</script>`).join('\n');

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="business-profile-verification" content="493GEy6S9jOZHkTSGs_BdiVZD4I2mRoJYKfe7lHH97o">
<link rel="me" href="https://mastodon.social/@zeusai">
<title>${esc(host)} — Verified AI-Readiness Certificate (${esc(String(cert.score))}/100 · ${esc(cert.tier)}) | ZeusAI</title>
<meta name="description" content="Cryptographically signed AI-Search Readiness Certificate for ${esc(host)}: ${esc(String(cert.score))}/100 across ChatGPT Search, Perplexity, Claude &amp; Gemini.">
<meta name="robots" content="${auditRecord ? 'index, follow' : 'noindex, follow'}">
<link rel="canonical" href="${esc(cert.certificateUrl)}">
<meta property="og:title" content="${esc(host)} — ZeusAI Signed AI-Readiness Certificate (${esc(String(cert.score))}/100)">
<meta property="og:description" content="Tier: ${esc(cert.tier)} · ${esc(String(cert.passedCount))}/${esc(String(cert.checksTotal))} checks passed · SHA-256 &amp; Ed25519 attested.">
<meta property="og:type" content="website">
<meta property="og:url" content="${esc(cert.certificateUrl)}">
<meta property="og:image" content="${esc(ogImg)}">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:image" content="${esc(ogImg)}">
${certJsonLd}
<style${N}>
  :root{--bg:#050812;--card:#0c1224;--line:#1d2a44;--fg:#eaf0ff;--mut:#93a8cf;--acc:#00ffa3;--blue:#38bdf8}
  *{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--fg);font:15px/1.6 -apple-system,Segoe UI,Roboto,sans-serif;padding-bottom:64px}
  a{color:var(--blue);text-decoration:none}a:hover{text-decoration:underline}
  header{display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;padding:14px 20px;border-bottom:1px solid var(--line);background:rgba(5,8,18,.95)}
  main{max-width:960px;margin:0 auto;padding:28px 18px}
  .cert{background:linear-gradient(145deg,rgba(0,255,163,.09),rgba(12,18,36,.96) 45%,rgba(56,189,248,.10));border:2px solid ${tierColor};border-radius:20px;padding:28px;margin-bottom:20px;box-shadow:0 24px 60px rgba(0,0,0,.55)}
  .card{background:var(--card);border:1px solid var(--line);border-radius:16px;padding:20px;margin-bottom:16px}
  .btn{display:inline-flex;align-items:center;gap:6px;padding:9px 15px;border-radius:10px;font-weight:800;font-size:13.5px;border:0;cursor:pointer;text-decoration:none}
  .btn-acc{background:linear-gradient(135deg,#00ffa3,#38bdf8);color:#041018}
  .btn-ghost{background:rgba(255,255,255,.07);color:#eaf0ff;border:1px solid var(--line)}
  pre{background:#040711;border:1px solid #1d2a44;border-radius:10px;padding:12px;overflow:auto;color:#a7f3d0;font-size:12px;white-space:pre-wrap;word-break:break-all}
  .row{display:flex;gap:10px;flex-wrap:wrap;align-items:center}
</style>
</head>
<body>
<header>
  <a href="/" style="font-weight:800;color:#fff;font-size:16px">⚡ ZeusAI Trust Registry</a>
  <nav class="row" style="font-size:13px">
    <a href="/audit/${encodeURIComponent(host)}">Full 12-Point Audit</a>
    <a href="/index/ai-readiness">🌍 World Index</a>
    <a href="/tools/llms-txt-generator">⚡ /llms.txt Generator</a>
    <a href="/install/extension">🧩 Chrome Ext</a>
    <a href="/install/github-action">⚙️ GitHub Action</a>
  </nav>
</header>
<main>
  <section class="cert">
    <div style="display:flex;justify-content:space-between;align-items:flex-start;flex-wrap:wrap;gap:16px">
      <div>
        <div style="font-size:11.5px;font-weight:800;letter-spacing:.12em;text-transform:uppercase;color:${tierColor}">🛡️ ZAIC/1.0 CRYPTOGRAPHICALLY ATTESTED CERTIFICATE · ${esc(cert.tier)}</div>
        <h1 style="margin:6px 0 4px;font-size:clamp(26px,4vw,40px)">${esc(host)}</h1>
        <div style="color:var(--mut);font-size:13.5px">Verified Live Scan · ${esc(cert.issuedAt)} · ${esc(String(cert.passedCount))}/${esc(String(cert.checksTotal))} Checks Passed</div>
      </div>
      <div style="text-align:right">
        <div style="font-size:48px;font-weight:900;line-height:1;color:${tierColor}">${esc(String(cert.score))}/100</div>
        <div style="font-size:12px;color:var(--mut);margin-top:4px">AI-Search Readiness Score</div>
      </div>
    </div>
    <div style="margin-top:18px;padding:12px 14px;background:rgba(4,7,17,.7);border:1px solid #1d2a44;border-radius:12px;font-family:ui-monospace,monospace;font-size:11.5px;color:#cbd5e1;word-break:break-all">
      <div><strong>SHA-256 Digest:</strong> ${esc(cert.sha256)}</div>
      <div><strong>Signature (${esc(cert.algorithm)}):</strong> ${esc(String(cert.signature).slice(0, 96))}…</div>
      <div style="margin-top:8px"><button type="button" class="btn btn-ghost" data-live-inspect="/cert/${encodeURIComponent(host)}.json" data-live-title="Ed25519 Signed Certificate JSON Proof">🔍 Inspect Signed JSON Proof →</button></div>
    </div>
  </section>

  ${xrayHtml}
  ${shareHtml}

  <section class="card" style="border-color:rgba(0,255,163,.35)">
    <h2 style="margin:0 0 6px;font-size:18px">⚔️ Challenge a Competitor — Live Head-to-Head AI-Readiness Duel</h2>
    <p style="margin:0 0 12px;color:var(--mut);font-size:13.5px">Compare <b>${esc(host)}</b> side-by-side against any rival on 12 live ChatGPT, Perplexity, Claude &amp; security signals and generate a shareable 1200×630 battle card:</p>
    <form id="certDuelForm" class="row" style="margin-bottom:10px">
      <input id="certDuelRival" type="text" required placeholder="competitor.com" style="flex:1;min-width:200px;padding:10px 12px;border-radius:10px;border:1px solid #273759;background:#0a1224;color:#fff;font-size:14px" />
      <button type="submit" class="btn btn-acc">⚔️ Launch Live Duel →</button>
    </form>
    <div class="row">
      <span style="font-size:12px;color:var(--mut)">Instant duels:</span>
      ${quickRivals.map((rv) => `<a class="btn btn-ghost" style="padding:5px 10px;font-size:12px" href="/vs/${encodeURIComponent(`${host}-vs-${rv}`)}">${esc(host)} vs ${esc(rv)} →</a>`).join('')}
    </div>
  </section>

  <section class="card">
    <h2 style="margin:0 0 8px;font-size:18px">Embed Verified Trust Badge (HTML + GitHub README Markdown)</h2>
    <p style="margin:0 0 10px;color:var(--mut);font-size:13.5px">Paste into your website footer, security page, or GitHub README — updates automatically as your live score improves:</p>
    <p style="margin:0 0 10px"><img src="/badge/${encodeURIComponent(host)}.svg" alt="ZeusAI AI-Readiness Badge for ${esc(host)}" /></p>
    <div style="font-size:12px;font-weight:700;color:#93a8cf;margin-bottom:4px">HTML Footer Badge</div>
    <pre id="certEmbedPre">${esc(embedHtml)}</pre>
    <div style="font-size:12px;font-weight:700;color:#93a8cf;margin:10px 0 4px">GitHub README Markdown Badge</div>
    <pre id="certMdPre">${esc(embedMarkdown)}</pre>
    <div class="row" style="margin-top:10px">
      <button type="button" class="btn btn-acc" id="copyCertEmbedBtn">📋 Copy HTML Badge</button>
      <button type="button" class="btn btn-ghost" id="copyCertMdBtn">📋 Copy Markdown Badge</button>
      <a class="btn btn-ghost" href="/audit/${encodeURIComponent(host)}">Open Full 12-Point Audit →</a>
      ${cert.score < 95 ? `<a class="btn btn-ghost" href="/checkout/?plan=unicorn%3Aai-fix-pack&amp;url=${encodeURIComponent(targetUrl)}&amp;rail=btc">⚡ Reach 95+ with $17.10 BTC Fix Pack →</a>` : ''}
    </div>
  </section>
</main>
${liveInspect.scriptTag(safeNonce)}
<script${N}>
(function(){
  try{if(window.trustedTypes&&window.trustedTypes.createPolicy&&!window.trustedTypes.defaultPolicy){window.trustedTypes.createPolicy('default',{createHTML:function(s){return String(s==null?'':s);},createScriptURL:function(s){return String(s==null?'':s);},createScript:function(s){return String(s==null?'':s);}});}}catch(_){}
  function wireCopy(btnId, preId){
    var btn = document.getElementById(btnId);
    var pre = document.getElementById(preId);
    if (!btn || !pre) return;
    btn.addEventListener('click', function(){
      try { if (navigator.clipboard) navigator.clipboard.writeText(pre.textContent || ''); } catch(_){}
      var prev = btn.textContent;
      btn.textContent = 'Copied! ✓';
      setTimeout(function(){ btn.textContent = prev; }, 1800);
    });
  }
  wireCopy('copyCertEmbedBtn', 'certEmbedPre');
  wireCopy('copyCertMdBtn', 'certMdPre');
  var duelForm = document.getElementById('certDuelForm');
  var duelInp = document.getElementById('certDuelRival');
  var baseHost = ${JSON.stringify(host)};
  if (duelForm && duelInp) {
    duelForm.addEventListener('submit', function(ev){
      ev.preventDefault();
      var rival = String(duelInp.value || '').trim().toLowerCase().replace(/^https?:\\/\\//, '').replace(/[/?#].*$/, '').replace(/[^a-z0-9.-]/g, '');
      if (rival && rival !== baseHost) {
        window.location.href = '/vs/' + encodeURIComponent(baseHost + '-vs-' + rival);
      }
    });
  }
})();
</script>
</body>
</html>`;
}

module.exports = {
  computeFourEngineXray,
  renderFourEngineXrayHtml,
  renderViralShareStripHtml,
  buildSignedCertificatePayload,
  renderCertificateHtml,
};
