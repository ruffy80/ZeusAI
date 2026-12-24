'use strict';

/**
 * ZeusAI Global Live AI-Readiness World Index & Seismograph (/index/ai-readiness)
 *
 * Public, continuously updated global leaderboard (64 curated leaders + community scans)
 * scored live on 12 AI-Search, /llms.txt, AI-Crawler robots.txt, Schema.org JSON-LD,
 * OpenGraph, HSTS & CSP Security signals (AIWI/1.0 + ACME/1.0 + CEGO/2.0).
 *
 * Features:
 *   - Live AI-Readiness Seismograph (real score deltas, /llms.txt breaks, AI bot blocks, RSS 2.0 feed)
 *   - Featured Head-to-Head /vs/:pair Battles + Custom A vs B Battle Launcher
 *   - Live Before/After Fix-Pack Diff Preview modal (/api/magnet/fix-preview)
 *   - Self-Evolving CEGO/2.0 Growth Bandit CTA + zero-PII telemetry (/api/growth/telemetry)
 *
 * Zero fabricated scores. Live checkout rails: Bitcoin Direct (-10%), PayPal, NOWPayments (Card & 300+ Crypto).
 */

const aiwi = require('../../backend/modules/ai-readiness-world-index');
const cego = require('../../backend/modules/cognitive-growth-optimizer');
const liveInspect = require('./live-inspect-bootstrap');

const DOMAIN = (process.env.PUBLIC_APP_URL || 'https://zeusai.pro')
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

function safeJsonLd(obj) {
  return JSON.stringify(obj).replace(/</g, '\\u003c');
}

function renderSparklineSvg(history) {
  if (!Array.isArray(history) || history.length < 2) return '';
  const pts = history.slice(-12);
  const w = 56;
  const h = 18;
  const coords = pts.map((p, i) => {
    const x = Math.round((i / Math.max(1, pts.length - 1)) * (w - 4)) + 2;
    const y = Math.round(h - 2 - (Math.max(0, Math.min(100, Number(p.score || 0))) / 100) * (h - 4));
    return `${x},${y}`;
  }).join(' ');
  const delta = Number(pts[pts.length - 1].score || 0) - Number(pts[0].score || 0);
  const stroke = delta > 0 ? '#00ffa3' : (delta < 0 ? '#f87171' : '#38bdf8');
  return `<svg width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" style="vertical-align:middle;margin-left:6px" aria-hidden="true"><polyline fill="none" stroke="${stroke}" stroke-width="2" points="${coords}"/></svg>`;
}

function renderRowHtml(item, rowCtaLabel, cgQuery) {
  const scanned = item.status === 'scanned' && typeof item.score === 'number';
  const score = scanned ? Number(item.score) : null;
  const barColor = !scanned
    ? '#475569'
    : (score >= 85 ? '#00ffa3' : (score >= 60 ? '#fbbf24' : '#f87171'));
  const rankBadge = item.rank != null ? `#${item.rank}` : 'Queued';
  const hostEnc = encodeURIComponent(item.host);
  const urlEnc = encodeURIComponent(`https://${item.host}`);
  const vsHref = item.host === 'zeusai.pro'
    ? '/vs/zeusai.pro-vs-openai.com'
    : `/vs/zeusai.pro-vs-${hostEnc}`;
  const llmsPill = !scanned
    ? '<span class="pill p-mut">Pending</span>'
    : (item.hasLlmsTxt ? '<span class="pill p-ok">/llms.txt ✓</span>' : '<span class="pill p-bad">No /llms.txt</span>');
  const botsPill = !scanned
    ? ''
    : ((item.aiBotsBlocked && item.aiBotsBlocked.length > 0)
      ? `<span class="pill p-bad">Blocks ${esc(item.aiBotsBlocked.join(', '))}</span>`
      : '<span class="pill p-ok">AI Bots Open</span>');
  const deltaChip = (scanned && Number(item.scoreDelta || 0) !== 0)
    ? `<span class="pill ${item.scoreDelta > 0 ? 'p-ok' : 'p-bad'}" style="margin-left:6px">${item.scoreDelta > 0 ? `+${item.scoreDelta}` : item.scoreDelta}</span>`
    : '';
  const spark = scanned ? renderSparklineSvg(item.history) : '';

  return `<tr data-cat="${esc(item.category || 'community')}" data-host="${esc(item.host)}" data-scanned="${scanned ? '1' : '0'}">
    <td class="rank-cell"><span class="rank-pill ${item.rank && item.rank <= 3 ? 'rank-top' : ''}">${esc(rankBadge)}</span></td>
    <td>
      <div class="host-title"><a href="/audit/${hostEnc}">${esc(item.host)}</a></div>
      <div class="host-sub">${esc(item.label || item.host)} · <span class="cat-tag">${esc(item.category || 'community')}</span></div>
    </td>
    <td>
      ${scanned
        ? `<div class="score-wrap"><b style="color:${barColor}">${score}/100</b><span class="mut-sm">${Number(item.passedCount || 0)}/${Number(item.checksTotal || 12)}</span>${deltaChip}${spark}</div><div class="bar"><div class="bar-fill" style="width:${Math.max(4, score)}%;background:${barColor}"></div></div>`
        : '<span class="mut-sm">Queued for SAL/1.0 auto-scan</span>'}
    </td>
    <td><div class="sig-row">${llmsPill} ${botsPill}</div></td>
    <td>
      <div class="act-row">
        ${scanned
          ? `<a class="a-btn" href="/audit/${hostEnc}">Report</a><button type="button" class="a-btn" data-fix-preview="${esc(item.host)}">Diff</button>`
          : `<button type="button" class="a-btn a-scan" data-scan-host="${esc(item.host)}">Scan Live</button>`}
        <a class="a-btn" href="${vsHref}">⚔️ VS</a>
        <a class="a-btn a-fix" data-cego-checkout="1" href="/checkout/?plan=instant-website-audit&amp;url=${urlEnc}&amp;rail=btc${cgQuery}">${esc(rowCtaLabel)}</a>
      </div>
    </td>
  </tr>`;
}

function renderWorldIndexHtml(nonce = '') {
  const safeNonce = String(nonce || '').replace(/[^a-zA-Z0-9+/=_-]/g, '');
  const nonceAttr = safeNonce ? ` nonce="${safeNonce}"` : '';
  const snap = aiwi.getLeaderboard({ limit: 150 });
  const moversSnap = aiwi.getMovers({ limit: 8 });
  const battles = aiwi.getFeaturedBattlePairs({ limit: 8 });
  const ctaVar = cego.selectVariant('world_index_cta');
  const varId = (ctaVar && ctaVar.ok && ctaVar.variantId) ? ctaVar.variantId : 'score_100_speed';
  const ctaCopy = (ctaVar && ctaVar.ok && ctaVar.copy) ? ctaVar.copy : {
    headline: '⚡ Want a 100/100 AI-Readiness Score Today?',
    sub: 'Get the Deployable Fix Pack tailored to your exact domain: production /llms.txt, AI-crawler /robots.txt, Schema JSON-LD, OpenGraph tags, and security headers.',
    primaryCta: '⚡ Bitcoin Direct ($17.10 · -10%)',
    rowCta: 'Fix BTC ($17.10)',
  };
  const cgQuery = `&amp;cg_exp=world_index_cta&amp;cg_var=${encodeURIComponent(varId)}`;

  const stats = snap.stats || {};
  const mvSum = moversSnap.summary || {};
  const rowsHtml = (snap.entries || []).map((it) => renderRowHtml(it, ctaCopy.rowCta, cgQuery)).join('');
  const ogImg = `${DOMAIN}/og/default.png`;

  const moversHtml = (moversSnap.movers && moversSnap.movers.length > 0)
    ? moversSnap.movers.slice(0, 6).map((m) => {
      const isReg = Number(m.delta) < 0 || m.severity === 'critical' || m.type === 'regression';
      const pillLabel = isReg ? (Number(m.delta) < 0 ? `▼ ${m.delta}` : '⚠ DRIFT') : `▲ +${m.delta}`;
      return `<div class="mv-card">
        <div class="row" style="justify-content:space-between">
          <a href="/audit/${encodeURIComponent(m.host)}" style="font-weight:800;color:#fff">${esc(m.host)}</a>
          <span class="pill ${isReg ? 'p-bad' : 'p-ok'}">${pillLabel} (${m.fromScore}→${m.toScore})</span>
        </div>
        <div class="mut-sm" style="margin:6px 0">${esc(m.headline)}</div>
        <div class="act-row">
          <a class="a-btn" href="${esc(m.vsZeusUrl)}">⚔️ VS ZeusAI</a>
          ${isReg ? `<a class="a-btn a-fix" data-cego-checkout="1" href="/checkout/?plan=unicorn%3Aai-fix-pack&amp;url=${encodeURIComponent('https://' + m.host)}&amp;rail=btc${cgQuery}">Fix BTC ($17.10)</a>` : ''}
        </div>
      </div>`;
    }).join('')
    : `<div class="mut-sm" style="padding:10px 0">Seismograph armed — monitoring <b>${Number(stats.scannedCount || 0)}</b> live-scanned domains across SAL/1.0 Loop #8. Real score shifts, <code>/llms.txt</code> breaks, and AI-crawler blocks appear here automatically (zero synthetic alerts).</div>`;

  const battlesHtml = battles.map((b) => `<a class="battle-card" href="/vs/${encodeURIComponent(b.pair)}">
      <div style="font-weight:800">${esc(b.hostA)} <span style="color:#00ffa3">vs</span> ${esc(b.hostB)}</div>
      <div class="mut-sm" style="margin-top:4px">${b.bothScanned ? `${b.scoreA}/100 vs ${b.scoreB}/100 · Open Battle →` : 'Live 12-point comparison →'}</div>
    </a>`).join('');

  const datasetLd = {
    '@context': 'https://schema.org',
    '@type': 'Dataset',
    name: 'ZeusAI Global AI-Readiness World Index & Seismograph (AIWI/1.0)',
    description: 'Live 12-point benchmark ranking global websites on AI-Search readiness (/llms.txt, AI crawler robots.txt, Schema.org JSON-LD, OpenGraph, HSTS & CSP Security) with real-time score regression tracking.',
    url: `${DOMAIN}/index/ai-readiness`,
    creator: {
      '@type': 'Organization',
      '@id': `${DOMAIN}/#organization`,
      name: 'ZeusAI',
      url: `${DOMAIN}/`,
    },
    license: 'https://creativecommons.org/licenses/by/4.0/',
    isAccessibleForFree: true,
    distribution: [
      { '@type': 'DataDownload', encodingFormat: 'application/json', contentUrl: `${DOMAIN}/research/open-dataset.json` },
      { '@type': 'DataDownload', encodingFormat: 'text/csv', contentUrl: `${DOMAIN}/research/open-dataset.csv` },
    ],
    variableMeasured: ['AI-Readiness Score (0-100)', '/llms.txt presence', 'AI crawler access', 'Schema.org JSON-LD', 'HSTS & CSP Security Headers'],
  };
  const definedTermsLd = {
    '@context': 'https://schema.org',
    '@type': 'DefinedTermSet',
    name: 'AI-Search Readiness Technical Standards (AIWI/1.0)',
    url: `${DOMAIN}/index/ai-readiness`,
    hasDefinedTerm: [
      {
        '@type': 'DefinedTerm',
        name: 'AI-Readiness Score (0-100)',
        description: 'Live 12-point deterministic measurement of how clearly a public website exposes /llms.txt, AI crawler access (OAI-SearchBot, GPTBot, PerplexityBot, ClaudeBot), Schema.org JSON-LD, OpenGraph, HSTS, and CSP headers.',
      },
      {
        '@type': 'DefinedTerm',
        name: '/llms.txt',
        description: 'A root-level plain-text Markdown index designed for ChatGPT Search, Perplexity, Claude, and autonomous AI agents to read canonical product, pricing, and documentation links without guessing.',
      },
    ],
  };
  const speakableIdxLd = {
    '@context': 'https://schema.org',
    '@type': 'WebPage',
    name: 'Global AI-Readiness World Index & Seismograph',
    url: `${DOMAIN}/index/ai-readiness`,
    publisher: {
      '@type': 'Organization',
      '@id': `${DOMAIN}/#organization`,
      name: 'ZeusAI',
      url: `${DOMAIN}/`,
    },
    speakable: { '@type': 'SpeakableSpecification', cssSelector: ['h1', '.hero p', 'meta[name="description"]'] },
  };

  const scannedList = (snap.entries || []).filter((e) => e.status === 'scanned').slice(0, 20);
  const indexUrl = `${DOMAIN}/index/ai-readiness`;
  const indexShareText = `Live Global AI-Readiness World Index: ${Number(stats.scannedCount || 0)} top sites benchmarked on ChatGPT, Perplexity & Claude readiness (/llms.txt, AI bots, JSON-LD, HSTS/CSP) via @Webby09262107 — check your domain free:`;
  const idxXShare = `https://x.com/intent/tweet?text=${encodeURIComponent(indexShareText)}&url=${encodeURIComponent(indexUrl)}`;
  const idxFbShare = `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(indexUrl)}&quote=${encodeURIComponent(indexShareText)}`;
  const idxLiShare = `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(indexUrl)}`;
  const idxWaShare = `https://wa.me/?text=${encodeURIComponent(`${indexShareText} ${indexUrl}`)}`;
  const idxTgShare = `https://t.me/share/url?url=${encodeURIComponent(indexUrl)}&text=${encodeURIComponent(indexShareText)}`;
  const itemListLd = {
    '@context': 'https://schema.org',
    '@type': 'ItemList',
    name: 'Top AI-Ready Websites Ranked Live by ZeusAI',
    numberOfItems: scannedList.length,
    itemListElement: scannedList.map((e, i) => ({
      '@type': 'ListItem',
      position: i + 1,
      name: `${e.host} (${e.score}/100)`,
      url: `${DOMAIN}/audit/${encodeURIComponent(e.host)}`,
    })),
  };

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="business-profile-verification" content="493GEy6S9jOZHkTSGs_BdiVZD4I2mRoJYKfe7lHH97o">
<link rel="me" href="https://mastodon.social/@zeusai">
<title>Global AI-Readiness World Index &amp; Seismograph — Live Website Rankings | ZeusAI</title>
<meta name="description" content="See how ${Number(stats.totalTracked || 64)}+ top global websites rank live on ChatGPT, Perplexity &amp; Claude AI-Search readiness (/llms.txt, AI crawlers, Schema JSON-LD, HSTS/CSP), live score regressions &amp; head-to-head battles.">
<meta name="robots" content="index, follow">
<link rel="canonical" href="${esc(DOMAIN)}/index/ai-readiness">
<link rel="alternate" type="application/rss+xml" title="ZeusAI AI-Readiness Seismograph RSS" href="${esc(DOMAIN)}/feed/ai-readiness.xml">
<meta property="og:title" content="Global AI-Readiness World Index &amp; Seismograph · ZeusAI">
<meta property="og:description" content="Live 12-point AI-Search &amp; Security leaderboard, real-time regression seismograph, and head-to-head battles. Scan &amp; benchmark your site free in 3 seconds.">
<meta property="og:url" content="${esc(DOMAIN)}/index/ai-readiness">
<meta property="og:type" content="website">
<meta property="og:image" content="${esc(ogImg)}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:image" content="${esc(ogImg)}">
<script type="application/ld+json"${nonceAttr}>${safeJsonLd(datasetLd)}</script>
<script type="application/ld+json"${nonceAttr}>${safeJsonLd(itemListLd)}</script>
<script type="application/ld+json"${nonceAttr}>${safeJsonLd(definedTermsLd)}</script>
<script type="application/ld+json"${nonceAttr}>${safeJsonLd(speakableIdxLd)}</script>
<style>
  :root{--bg:#060912;--card:#0d1323;--line:#1d2a44;--fg:#eaf0ff;--mut:#93a8cf;--acc:#00ffa3;--blue:#38bdf8;--gold:#ffd166;--vio:#a78bfa;--bad:#f87171}
  *{box-sizing:border-box}
  body{margin:0;background:var(--bg);color:var(--fg);font:15px/1.55 -apple-system,Segoe UI,Roboto,sans-serif;padding-bottom:76px}
  a{color:var(--blue);text-decoration:none}
  a:hover{text-decoration:underline}
  .top{display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;padding:14px 20px;border-bottom:1px solid var(--line);background:rgba(6,9,18,.95);position:sticky;top:0;z-index:20}
  .brand{font-weight:800;font-size:17px;color:#fff}
  .nav{display:flex;gap:14px;flex-wrap:wrap;font-size:13px;align-items:center}
  .nav a{color:var(--mut);font-weight:600}
  .nav a:hover{color:#fff}
  .wrap{max-width:1240px;margin:0 auto;padding:26px 18px}
  .hero{background:linear-gradient(135deg,rgba(56,189,248,.12),rgba(0,255,163,.09));border:1px solid var(--line);border-radius:20px;padding:26px;margin-bottom:20px}
  .kicker{display:inline-block;font-size:11.5px;font-weight:800;letter-spacing:.08em;text-transform:uppercase;color:var(--acc);background:rgba(0,255,163,.12);border:1px solid rgba(0,255,163,.3);padding:4px 11px;border-radius:999px;margin-bottom:10px}
  .hero h1{margin:0 0 10px;font-size:clamp(26px,3.8vw,40px);line-height:1.14}
  .hero p{margin:0 0 16px;color:var(--mut);max-width:840px;font-size:15.5px}
  .kpi-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(175px,1fr));gap:12px;margin-top:16px}
  .kpi{background:#0b1120;border:1px solid var(--line);border-radius:14px;padding:14px}
  .kpi b{display:block;font-size:26px;color:#fff;line-height:1.15}
  .kpi span{font-size:12px;color:var(--mut)}
  .panel{background:var(--card);border:1px solid var(--line);border-radius:18px;padding:20px;margin-bottom:18px}
  .row{display:flex;gap:10px;flex-wrap:wrap;align-items:center}
  .inp{flex:1;min-width:210px;padding:11px 14px;border-radius:10px;border:1px solid #273759;background:#101930;color:#fff;font-size:14.5px}
  .btn{display:inline-flex;align-items:center;justify-content:center;padding:10px 16px;border-radius:10px;border:0;font-weight:800;font-size:13px;cursor:pointer;text-decoration:none}
  .btn-acc{background:linear-gradient(135deg,#00ffa3,#38bdf8);color:#041018}
  .btn-ghost{background:rgba(255,255,255,.07);color:#eaf0ff;border:1px solid var(--line)}
  .btn-pp{background:#122444;color:#93c5fd;border:1px solid #233f73}
  .btn-now{background:#1b173a;color:#d8b4fe;border:1px solid #352b6b}
  .tabs{display:flex;gap:8px;flex-wrap:wrap;margin:12px 0 14px}
  .tab{padding:7px 13px;border-radius:999px;border:1px solid var(--line);background:#0b1120;color:var(--mut);font-size:12.5px;font-weight:700;cursor:pointer}
  .tab.active{background:rgba(0,255,163,.14);color:var(--acc);border-color:rgba(0,255,163,.45)}
  .tbl-wrap{overflow-x:auto}
  table{width:100%;border-collapse:collapse;min-width:780px}
  th,td{text-align:left;padding:12px 10px;border-bottom:1px solid rgba(255,255,255,.07);vertical-align:middle}
  th{font-size:11.5px;text-transform:uppercase;letter-spacing:.06em;color:var(--mut)}
  .rank-cell{width:80px}
  .rank-pill{display:inline-block;padding:4px 9px;border-radius:8px;font-weight:800;font-size:12px;background:#111a31;color:#cbd5e1}
  .rank-top{background:rgba(255,209,102,.16);color:var(--gold);border:1px solid rgba(255,209,102,.4)}
  .host-title{font-weight:800;font-size:14.5px}
  .host-title a{color:#fff}
  .host-sub{font-size:12px;color:var(--mut)}
  .cat-tag{text-transform:uppercase;font-size:10.5px;letter-spacing:.05em;color:#7dd3fc}
  .score-wrap{display:flex;align-items:center;gap:6px;font-size:15px;flex-wrap:wrap}
  .bar{width:140px;height:7px;background:#1a243d;border-radius:999px;overflow:hidden;margin-top:5px}
  .bar-fill{height:100%;border-radius:999px}
  .mut-sm{font-size:12px;color:var(--mut)}
  .sig-row{display:flex;gap:6px;flex-wrap:wrap}
  .pill{display:inline-block;padding:3px 8px;border-radius:999px;font-size:11px;font-weight:700}
  .p-ok{background:rgba(0,255,163,.13);color:var(--acc)}
  .p-bad{background:rgba(248,113,113,.15);color:#fca5a5}
  .p-mut{background:rgba(148,163,184,.14);color:#cbd5e1}
  .act-row{display:flex;gap:6px;flex-wrap:wrap}
  .a-btn{padding:6px 10px;border-radius:8px;font-size:12px;font-weight:700;background:#111a31;color:#dbeafe;border:1px solid var(--line);cursor:pointer;text-decoration:none}
  .a-btn:hover{border-color:var(--blue);text-decoration:none}
  .a-fix{background:rgba(0,255,163,.12);color:var(--acc);border-color:rgba(0,255,163,.35)}
  .mv-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(300px,1fr));gap:10px;margin-top:12px}
  .mv-card{background:#090e1c;border:1px solid var(--line);border-radius:12px;padding:12px}
  .battle-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(240px,1fr));gap:10px;margin-top:12px}
  .battle-card{display:block;background:#0a1020;border:1px solid var(--line);border-radius:12px;padding:12px;color:#eaf0ff;text-decoration:none}
  .battle-card:hover{border-color:var(--acc);text-decoration:none}
  .cta-band{display:flex;justify-content:space-between;align-items:center;gap:16px;flex-wrap:wrap;background:linear-gradient(135deg,rgba(0,255,163,.11),rgba(167,139,250,.11));border:1px solid rgba(0,255,163,.35);border-radius:18px;padding:22px}
  .fp-backdrop{position:fixed;inset:0;background:rgba(3,6,15,.82);z-index:90;display:none;align-items:center;justify-content:center;padding:18px}
  .fp-backdrop.open{display:flex}
  .fp-modal{background:#0b1224;border:1px solid rgba(0,255,163,.45);border-radius:18px;max-width:760px;width:100%;max-height:88vh;overflow:auto;padding:22px;box-shadow:0 24px 64px rgba(0,0,0,.7)}
  .fp-pre{background:#050811;border:1px solid #1d2a44;border-radius:10px;padding:11px;font-size:12px;color:#a7f3d0;white-space:pre-wrap;word-break:break-word;margin:6px 0 12px}
</style>
</head>
<body>
<header class="top">
  <a class="brand" href="/">⚡ ZeusAI World Index</a>
  <nav class="nav">
    <a href="/flagship" style="color:#00ffa3">⭐ Top 3 Flagship</a>
    <a href="/vs/zeusai.pro-vs-openai.com">⚔️ Battles</a>
    <a href="/install/mcp">🤖 MCP (27 Tools)</a>
    <a href="/install/github-action">⚙️ GitHub Action</a>
    <a href="/services#bundles">Services &amp; Bundles</a>
    <a href="/lang/es">🌍 8 Languages</a>
  </nav>
</header>

<main class="wrap" data-cego-exp="world_index_cta" data-cego-var="${esc(varId)}">
  <section class="hero">
    <span class="kicker">AIWI/1.0 · Live Autonomous Global Benchmark &amp; Seismograph</span>
    <h1>Global AI-Readiness World Index</h1>
    <p>Real-time 12-point benchmark tracking <b>${Number(stats.totalTracked || 64)}+ world websites</b> for <b>ChatGPT Search, Perplexity, Claude, and Autonomous AI Agents</b> (<code>/llms.txt</code>, AI crawler <code>robots.txt</code>, Schema JSON-LD, OpenGraph, HSTS &amp; CSP). Updated autonomously 24/7 — zero fabricated scores.</p>
    <div class="row" style="margin-top:8px">
      <button type="button" class="btn btn-ghost" data-live-inspect="/api/aiwi/index" data-live-title="AIWI/1.0 Live World Index JSON">🔍 World Index API</button>
      <button type="button" class="btn btn-ghost" data-live-inspect="/api/growth/evolution" data-live-title="CEGO/2.0 Live Self-Evolving Bandit">🧠 Live CEGO/2.0 Bandit</button>
      <a class="btn btn-ghost" href="/feed/ai-readiness.xml" data-live-inspect="/feed/ai-readiness.xml" data-live-title="AI-Readiness Seismograph RSS Feed">📡 Seismograph RSS Feed</a>
      <a class="btn btn-ghost" href="/install/github-action">⚙️ Add CI Gate to GitHub →</a>
    </div>
    <div class="row" style="margin-top:10px;padding-top:10px;border-top:1px solid rgba(255,255,255,.08)">
      <span class="mut-sm" style="font-weight:700">📣 Share Live World Index:</span>
      <a class="a-btn" href="${esc(idxXShare)}" target="_blank" rel="noopener noreferrer">𝕏 Share on X</a>
      <a class="a-btn" href="${esc(idxFbShare)}" target="_blank" rel="noopener noreferrer">Facebook</a>
      <a class="a-btn" href="${esc(idxLiShare)}" target="_blank" rel="noopener noreferrer">LinkedIn</a>
      <a class="a-btn" href="${esc(idxWaShare)}" target="_blank" rel="noopener noreferrer">WhatsApp</a>
      <a class="a-btn" href="${esc(idxTgShare)}" target="_blank" rel="noopener noreferrer">Telegram</a>
      <a class="a-btn" href="https://discord.gg/rqK7UJVm9H" target="_blank" rel="noopener noreferrer">💬 Discord</a>
      <a class="a-btn" href="https://www.facebook.com/zeusaiunicorn" target="_blank" rel="noopener noreferrer">⚡ ZeusAI FB</a>
      <a class="a-btn a-fix" href="https://whop.com/curious-minds-hub-15e8/" target="_blank" rel="noopener noreferrer">💸 Whop · 30% Affiliates</a>
    </div>
    <div class="kpi-grid">
      <div class="kpi"><b id="kpiTracked">${Number(stats.totalTracked || 0)}</b><span>Domains Tracked Globally</span></div>
      <div class="kpi"><b id="kpiScanned" style="color:#00ffa3">${Number(stats.scannedCount || 0)}</b><span>Live-Scanned Rankings</span></div>
      <div class="kpi"><b id="kpiAvg" style="color:#38bdf8">${stats.avgScore != null ? `${stats.avgScore}/100` : 'Live'}</b><span>Global Average Score</span></div>
      <div class="kpi"><b id="kpiLlms" style="color:#ffd166">${Number(stats.passingLlmsTxtCount || 0)}</b><span>Sites Publishing /llms.txt</span></div>
    </div>
  </section>

  <section class="panel" style="border-color:rgba(0,255,163,.38)">
    <h2 style="margin:0 0 6px;font-size:20px">🚀 Scan &amp; Add Your Domain to the World Index (Free · 3 Seconds)</h2>
    <p class="mut-sm" style="margin:0 0 12px">Submit any public website. ZeusAI runs a live 12-point scan, ranks your site in the global leaderboard, generates a 1200×630 OG card, and builds your Before/After Fix-Pack diff preview.</p>
    <form id="aiwiScanForm" class="row">
      <input id="aiwiScanInput" class="inp" type="text" required placeholder="https://your-company.com">
      <button class="btn btn-acc" type="submit">Scan &amp; Rank Live →</button>
    </form>
    <div id="aiwiScanStatus" class="mut-sm" style="margin-top:10px"></div>
  </section>

  <section class="panel" id="aiwiSeismograph">
    <div class="row" style="justify-content:space-between">
      <div>
        <h2 style="margin:0 0 4px;font-size:19px">📡 AI-Readiness Seismograph — Live Movers &amp; Regressions</h2>
        <div class="mut-sm">24h Regressions: <b>${Number(mvSum.regressions24h || 0)}</b> · 24h Gains: <b>${Number(mvSum.improvements24h || 0)}</b> · Total Real Shift Events: <b>${Number(mvSum.totalEvents || 0)}</b></div>
      </div>
      <div class="row">
        <button type="button" class="btn btn-ghost" data-live-inspect="/api/aiwi/movers" data-live-title="AIWI/1.0 Live Seismograph Movers">🔍 Inspect Movers JSON</button>
        <a class="btn btn-ghost" href="/feed/ai-readiness.xml" data-live-inspect="/feed/ai-readiness.xml" data-live-title="AI-Readiness Seismograph RSS Feed">📡 Subscribe RSS</a>
      </div>
    </div>
    <div class="mv-grid" id="aiwiMoversList">${moversHtml}</div>
  </section>

  <section class="panel">
    <div class="row" style="justify-content:space-between">
      <h2 style="margin:0;font-size:20px">🏆 Live Global Rankings</h2>
      <input id="aiwiSearch" class="inp" style="max-width:300px;padding:9px 12px" type="search" placeholder="Filter domain or industry…">
    </div>
    <div class="tabs" id="aiwiTabs">
      <button type="button" class="tab active" data-cat="all">All</button>
      <button type="button" class="tab" data-cat="ai">AI Labs</button>
      <button type="button" class="tab" data-cat="devtools">DevTools</button>
      <button type="button" class="tab" data-cat="saas">SaaS</button>
      <button type="button" class="tab" data-cat="commerce">Commerce</button>
      <button type="button" class="tab" data-cat="enterprise">Enterprise</button>
      <button type="button" class="tab" data-cat="crypto">Crypto</button>
      <button type="button" class="tab" data-cat="media">Media</button>
      <button type="button" class="tab" data-cat="community">Community</button>
    </div>
    <div class="tbl-wrap">
      <table>
        <thead>
          <tr>
            <th>Rank</th>
            <th>Domain</th>
            <th>Live AI-Readiness Score</th>
            <th>AI-Search Signals</th>
            <th>Actions</th>
          </tr>
        </thead>
        <tbody id="aiwiTbody">${rowsHtml}</tbody>
      </table>
    </div>
  </section>

  <section class="panel">
    <div class="row" style="justify-content:space-between;margin-bottom:10px">
      <h2 style="margin:0;font-size:19px">⚔️ Featured Head-to-Head AI-Readiness Battles</h2>
      <form id="aiwiBattleForm" class="row" style="gap:6px">
        <input id="aiwiBattleA" class="inp" style="min-width:140px;padding:7px 10px;font-size:13px" type="text" required placeholder="openai.com">
        <span style="font-weight:800;color:#00ffa3">vs</span>
        <input id="aiwiBattleB" class="inp" style="min-width:140px;padding:7px 10px;font-size:13px" type="text" required placeholder="anthropic.com">
        <button class="btn btn-acc" style="padding:7px 12px" type="submit">Battle →</button>
      </form>
    </div>
    <div class="battle-grid">${battlesHtml}</div>
  </section>

  <section class="cta-band">
    <div style="max-width:620px">
      <h2 style="margin:0 0 6px;font-size:22px">${esc(ctaCopy.headline)}</h2>
      <p class="mut-sm" style="margin:0;font-size:14px">${esc(ctaCopy.sub)}</p>
    </div>
    <div class="row">
      <a class="btn btn-acc" data-cego-checkout="1" href="/checkout/?plan=instant-website-audit&amp;rail=btc${cgQuery}">${esc(ctaCopy.primaryCta)}</a>
      <a class="btn btn-pp" data-cego-checkout="1" href="/checkout/?plan=instant-website-audit&amp;rail=paypal${cgQuery}">PayPal ($49)</a>
      <a class="btn btn-now" data-cego-checkout="1" href="/checkout/?plan=instant-website-audit&amp;rail=nowpayments${cgQuery}">Card / NOWPayments ($49)</a>
    </div>
  </section>
</main>

<div class="fp-backdrop" id="fpBackdrop" role="dialog" aria-modal="true" aria-labelledby="fpTitle">
  <div class="fp-modal">
    <div class="row" style="justify-content:space-between;margin-bottom:10px">
      <h2 id="fpTitle" style="margin:0;font-size:19px">Before/After Fix-Pack Diff Preview</h2>
      <button type="button" id="fpCloseBtn" class="btn btn-ghost" style="padding:6px 12px">✕ Close</button>
    </div>
    <div id="fpBody" class="mut-sm">Loading real detected gaps &amp; production diff…</div>
  </div>
</div>

${liveInspect.scriptTag(safeNonce)}
<script${nonceAttr}>
(function(){
  try{if(window.trustedTypes&&window.trustedTypes.createPolicy&&!window.trustedTypes.defaultPolicy){window.trustedTypes.createPolicy('default',{createHTML:function(s){return String(s);},createScriptURL:function(s){return String(s);},createScript:function(s){return String(s);}});}}catch(_){}

  var mainEl = document.querySelector('main[data-cego-exp]');
  var cgExp = (mainEl && mainEl.getAttribute('data-cego-exp')) || 'world_index_cta';
  var cgVar = (mainEl && mainEl.getAttribute('data-cego-var')) || 'score_100_speed';
  var cgQueryRaw = '&cg_exp=' + encodeURIComponent(cgExp) + '&cg_var=' + encodeURIComponent(cgVar);
  var rowCtaTxt = ${JSON.stringify(ctaCopy.rowCta)};

  function sendCego(evt){
    try{
      var payload = JSON.stringify({ experimentId: cgExp, variantId: cgVar, event: evt });
      if(navigator.sendBeacon){
        navigator.sendBeacon('/api/growth/telemetry', new Blob([payload], { type: 'application/json' }));
      } else {
        fetch('/api/growth/telemetry', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: payload, keepalive: true }).catch(function(){});
      }
    }catch(_){}
  }
  sendCego('impression');

  var activeCat = 'all';
  var tbody = document.getElementById('aiwiTbody');
  var searchInp = document.getElementById('aiwiSearch');
  var scanForm = document.getElementById('aiwiScanForm');
  var scanInp = document.getElementById('aiwiScanInput');
  var scanSt = document.getElementById('aiwiScanStatus');
  var fpBackdrop = document.getElementById('fpBackdrop');
  var fpTitle = document.getElementById('fpTitle');
  var fpBody = document.getElementById('fpBody');
  var fpClose = document.getElementById('fpCloseBtn');

  function escH(s){return String(s==null?'':s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');}
  function normUrl(u){u=String(u||'').trim();if(!u)return '';return /^https?:\\/\\//i.test(u)?u:('https://'+u);}
  function cleanHost(v){return String(v||'').trim().toLowerCase().replace(/^https?:\\/\\//,'').replace(/[/?#].*$/,'').replace(/[^a-z0-9.-]/g,'');}

  function applyLocalFilter(){
    if(!tbody) return;
    var q = String((searchInp && searchInp.value) || '').trim().toLowerCase();
    var rows = tbody.querySelectorAll('tr');
    rows.forEach(function(tr){
      var cat = tr.getAttribute('data-cat') || '';
      var host = (tr.getAttribute('data-host') || '').toLowerCase();
      var txt = (tr.textContent || '').toLowerCase();
      var catOk = activeCat === 'all' || cat === activeCat;
      var qOk = !q || host.indexOf(q) !== -1 || txt.indexOf(q) !== -1;
      tr.style.display = (catOk && qOk) ? '' : 'none';
    });
  }

  function renderEntryRow(item){
    var scanned = item.status === 'scanned' && typeof item.score === 'number';
    var score = scanned ? Number(item.score) : 0;
    var barColor = !scanned ? '#475569' : (score >= 85 ? '#00ffa3' : (score >= 60 ? '#fbbf24' : '#f87171'));
    var rankText = item.rank != null ? ('#' + item.rank) : 'Queued';
    var hostEnc = encodeURIComponent(item.host);
    var urlEnc = encodeURIComponent('https://' + item.host);
    var vsHref = item.host === 'zeusai.pro' ? '/vs/zeusai.pro-vs-openai.com' : ('/vs/zeusai.pro-vs-' + hostEnc);
    var llmsPill = !scanned ? '<span class="pill p-mut">Pending</span>' : (item.hasLlmsTxt ? '<span class="pill p-ok">/llms.txt ✓</span>' : '<span class="pill p-bad">No /llms.txt</span>');
    var botsPill = !scanned ? '' : ((item.aiBotsBlocked && item.aiBotsBlocked.length) ? ('<span class="pill p-bad">Blocks ' + escH(item.aiBotsBlocked.join(', ')) + '</span>') : '<span class="pill p-ok">AI Bots Open</span>');
    var scoreHtml = scanned
      ? ('<div class="score-wrap"><b style="color:' + barColor + '">' + score + '/100</b><span class="mut-sm">' + Number(item.passedCount||0) + '/' + Number(item.checksTotal||12) + '</span></div><div class="bar"><div class="bar-fill" style="width:' + Math.max(4, score) + '%;background:' + barColor + '"></div></div>')
      : '<span class="mut-sm">Queued for SAL/1.0 auto-scan</span>';
    var act1 = scanned
      ? ('<a class="a-btn" href="/audit/' + hostEnc + '">Report</a><button type="button" class="a-btn" data-fix-preview="' + escH(item.host) + '">Diff</button>')
      : ('<button type="button" class="a-btn a-scan" data-scan-host="' + escH(item.host) + '">Scan Live</button>');
    return '<tr data-cat="' + escH(item.category||'community') + '" data-host="' + escH(item.host) + '" data-scanned="' + (scanned?'1':'0') + '">'
      + '<td class="rank-cell"><span class="rank-pill ' + (item.rank && item.rank <= 3 ? 'rank-top' : '') + '">' + escH(rankText) + '</span></td>'
      + '<td><div class="host-title"><a href="/audit/' + hostEnc + '">' + escH(item.host) + '</a></div><div class="host-sub">' + escH(item.label||item.host) + ' · <span class="cat-tag">' + escH(item.category||'community') + '</span></div></td>'
      + '<td>' + scoreHtml + '</td>'
      + '<td><div class="sig-row">' + llmsPill + ' ' + botsPill + '</div></td>'
      + '<td><div class="act-row">' + act1 + '<a class="a-btn" href="' + vsHref + '">⚔️ VS</a><a class="a-btn a-fix" data-cego-checkout="1" href="/checkout/?plan=instant-website-audit&amp;url=' + urlEnc + '&amp;rail=btc' + cgQueryRaw + '">' + escH(rowCtaTxt) + '</a></div></td>'
      + '</tr>';
  }

  function refreshLeaderboard(){
    return fetch('/api/aiwi/index?limit=150').then(function(r){return r.json();}).then(function(d){
      if(!d || !d.ok || !Array.isArray(d.entries)) return;
      if(d.stats){
        var elT=document.getElementById('kpiTracked'), elS=document.getElementById('kpiScanned'), elA=document.getElementById('kpiAvg'), elL=document.getElementById('kpiLlms');
        if(elT) elT.textContent = String(d.stats.totalTracked || 0);
        if(elS) elS.textContent = String(d.stats.scannedCount || 0);
        if(elA) elA.textContent = d.stats.avgScore != null ? (d.stats.avgScore + '/100') : 'Live';
        if(elL) elL.textContent = String(d.stats.passingLlmsTxtCount || 0);
      }
      if(tbody){
        tbody.innerHTML = d.entries.map(renderEntryRow).join('');
        applyLocalFilter();
      }
    }).catch(function(){});
  }

  function openFixPreviewModal(host){
    if(!fpBackdrop || !fpBody) return;
    sendCego('engage');
    fpBackdrop.classList.add('open');
    if(fpTitle) fpTitle.textContent = '🔍 Before/After Fix-Pack Diff · ' + host;
    fpBody.textContent = 'Loading real detected gaps & tailored production diff…';
    fetch('/api/magnet/fix-preview?domain=' + encodeURIComponent(host)).then(function(r){return r.json();}).then(function(d){
      if(!d || !d.ok || !d.scanned){
        fpBody.textContent = (d && d.note) || 'Run a live scan on this domain first to generate its Before/After diff.';
        return;
      }
      var rails = d.checkoutRails || {};
      var filesHtml = (d.files && d.files.length)
        ? d.files.map(function(f){
          return '<div><b style="color:#fff"><code>' + escH(f.filename) + '</code></b> <span class="pill p-ok">+' + f.pointsImpact + ' pts</span><div class="mut-sm">' + escH(f.beforeSummary) + '</div><pre class="fp-pre">' + escH((f.diffLines || []).join('\\n')) + '</pre></div>';
        }).join('')
        : '<div style="padding:12px;border-radius:10px;background:rgba(0,255,163,.1);color:#6ee7b7"><b>✅ Already 100/100!</b> All 12 AI-Search &amp; Security signals passed on ' + escH(d.host) + '.</div>';
      fpBody.innerHTML = '<div style="margin-bottom:12px;font-size:14.5px;color:#eaf0ff">Measured Score: <b>' + d.currentScore + '/100</b> → Projected After Fix Pack: <b style="color:#00ffa3">' + d.projectedScore + '/100 (+' + d.scoreDelta + ' pts)</b></div>'
        + filesHtml
        + '<div class="row" style="margin-top:12px">'
        + (rails.bitcoinDirect ? ('<a class="btn btn-acc" data-cego-checkout="1" href="' + escH(rails.bitcoinDirect.url + cgQueryRaw) + '">⚡ ' + escH(rails.bitcoinDirect.label) + '</a>') : '')
        + (rails.paypal ? ('<a class="btn btn-pp" data-cego-checkout="1" href="' + escH(rails.paypal.url + cgQueryRaw) + '">' + escH(rails.paypal.label) + '</a>') : '')
        + (rails.nowpayments ? ('<a class="btn btn-now" data-cego-checkout="1" href="' + escH(rails.nowpayments.url + cgQueryRaw) + '">' + escH(rails.nowpayments.label) + '</a>') : '')
        + '</div>';
    }).catch(function(){ fpBody.textContent = 'Network error loading fix preview.'; });
  }

  function triggerLiveScan(rawTarget){
    var u = normUrl(rawTarget);
    if(!u) return;
    sendCego('engage');
    if(scanSt) scanSt.textContent = 'Scanning ' + u + ' live (12 AI-Search & Security checks)…';
    fetch('/api/magnet/instant-audit-teaser', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ url: u })
    }).then(function(r){return r.json();}).then(function(d){
      if(!d || !d.ok){
        if(scanSt) scanSt.textContent = 'Could not scan ' + u + ' (' + escH(d && d.error || 'unreachable') + ').';
        return;
      }
      if(scanSt){
        scanSt.innerHTML = '<b style="color:#00ffa3">✅ Ranked Live: ' + escH(d.host) + ' scored ' + d.liveScore + '/100 (' + d.checksPassed + '/' + d.checksTotal + ')</b> · '
          + '<button type="button" class="a-btn" data-fix-preview="' + escH(d.host) + '">🔍 View Diff Preview</button> '
          + '<a href="/audit/' + encodeURIComponent(d.host) + '">Open Permanent OG Scorecard →</a> · '
          + '<a data-cego-checkout="1" href="/checkout/?plan=instant-website-audit&amp;url=' + encodeURIComponent(d.url) + '&amp;rail=btc' + cgQueryRaw + '" style="color:#00ffa3">Get Full Audit BTC ($44.10 · -10%) →</a>';
      }
      refreshLeaderboard();
    }).catch(function(){
      if(scanSt) scanSt.textContent = 'Network error — please retry.';
    });
  }

  var tabsEl = document.getElementById('aiwiTabs');
  if(tabsEl){
    tabsEl.addEventListener('click', function(ev){
      var btn = ev.target && ev.target.closest && ev.target.closest('.tab[data-cat]');
      if(!btn) return;
      activeCat = btn.getAttribute('data-cat') || 'all';
      tabsEl.querySelectorAll('.tab').forEach(function(b){ b.classList.toggle('active', b === btn); });
      applyLocalFilter();
    });
  }
  if(searchInp) searchInp.addEventListener('input', applyLocalFilter);
  if(scanForm){
    scanForm.addEventListener('submit', function(ev){
      ev.preventDefault();
      triggerLiveScan(scanInp ? scanInp.value : '');
    });
  }
  var bForm = document.getElementById('aiwiBattleForm');
  if(bForm){
    bForm.addEventListener('submit', function(ev){
      ev.preventDefault();
      var a = cleanHost((document.getElementById('aiwiBattleA')||{}).value);
      var b = cleanHost((document.getElementById('aiwiBattleB')||{}).value);
      if(a && b && a !== b) window.location.href = '/vs/' + encodeURIComponent(a + '-vs-' + b);
    });
  }
  document.addEventListener('click', function(ev){
    var fpBtn = ev.target && ev.target.closest && ev.target.closest('button[data-fix-preview]');
    if(fpBtn){ openFixPreviewModal(fpBtn.getAttribute('data-fix-preview')); return; }
    var scBtn = ev.target && ev.target.closest && ev.target.closest('button[data-scan-host]');
    if(scBtn){ scBtn.textContent = 'Scanning…'; scBtn.disabled = true; triggerLiveScan(scBtn.getAttribute('data-scan-host')); return; }
    var co = ev.target && ev.target.closest && ev.target.closest('[data-cego-checkout]');
    if(co) sendCego('checkout_click');
  });
  if(fpClose && fpBackdrop) fpClose.addEventListener('click', function(){ fpBackdrop.classList.remove('open'); });
  if(fpBackdrop) fpBackdrop.addEventListener('click', function(ev){ if(ev.target === fpBackdrop) fpBackdrop.classList.remove('open'); });
})();
</script>
</body>
</html>`;
}

module.exports = {
  renderWorldIndexHtml,
};
