'use strict';

/**
 * ZeusAI Global Live AI-Readiness World Index (/index/ai-readiness)
 *
 * Public, continuously updated global leaderboard of real websites scored live
 * on 12 AI-Search, /llms.txt, AI-Crawler robots.txt, Schema.org JSON-LD,
 * OpenGraph, HSTS & CSP Security signals (AIWI/1.0 + ACME/1.0).
 *
 * Zero fabricated scores: queued domains clearly show "Pending Live Scan"
 * until scanned by SAL/1.0 Loop #8 or triggered on-demand by any visitor.
 * Live checkout rails: Bitcoin Direct (-10%), PayPal, NOWPayments (Card & 300+ Crypto).
 */

const aiwi = require('../../backend/modules/ai-readiness-world-index');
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

function renderRowHtml(item) {
  const scanned = item.status === 'scanned' && typeof item.score === 'number';
  const score = scanned ? Number(item.score) : null;
  const barColor = !scanned
    ? '#475569'
    : (score >= 85 ? '#00ffa3' : (score >= 60 ? '#fbbf24' : '#f87171'));
  const rankBadge = item.rank != null ? `#${item.rank}` : 'Queued';
  const hostEnc = encodeURIComponent(item.host);
  const urlEnc = encodeURIComponent(`https://${item.host}`);
  const llmsPill = !scanned
    ? '<span class="pill p-mut">Pending</span>'
    : (item.hasLlmsTxt ? '<span class="pill p-ok">/llms.txt ✓</span>' : '<span class="pill p-bad">No /llms.txt</span>');
  const botsPill = !scanned
    ? ''
    : ((item.aiBotsBlocked && item.aiBotsBlocked.length > 0)
      ? `<span class="pill p-bad">Blocks ${esc(item.aiBotsBlocked.join(', '))}</span>`
      : '<span class="pill p-ok">AI Bots Open</span>');

  return `<tr data-cat="${esc(item.category || 'community')}" data-host="${esc(item.host)}" data-scanned="${scanned ? '1' : '0'}">
    <td class="rank-cell"><span class="rank-pill ${item.rank && item.rank <= 3 ? 'rank-top' : ''}">${esc(rankBadge)}</span></td>
    <td>
      <div class="host-title"><a href="/audit/${hostEnc}">${esc(item.host)}</a></div>
      <div class="host-sub">${esc(item.label || item.host)} · <span class="cat-tag">${esc(item.category || 'community')}</span></div>
    </td>
    <td>
      ${scanned
        ? `<div class="score-wrap"><b style="color:${barColor}">${score}/100</b><span class="mut-sm">${Number(item.passedCount || 0)}/${Number(item.checksTotal || 12)}</span></div><div class="bar"><div class="bar-fill" style="width:${Math.max(4, score)}%;background:${barColor}"></div></div>`
        : '<span class="mut-sm">Queued for SAL/1.0 auto-scan</span>'}
    </td>
    <td><div class="sig-row">${llmsPill} ${botsPill}</div></td>
    <td>
      <div class="act-row">
        ${scanned
          ? `<a class="a-btn" href="/audit/${hostEnc}">Report</a>`
          : `<button type="button" class="a-btn a-scan" data-scan-host="${esc(item.host)}">Scan Live</button>`}
        <a class="a-btn" href="/tools/ai-readiness-audit?vs=${urlEnc}">⚔️ Duel</a>
        <a class="a-btn a-fix" href="/checkout/?plan=instant-website-audit&amp;url=${urlEnc}&amp;rail=btc">Fix BTC ($44.10)</a>
      </div>
    </td>
  </tr>`;
}

function renderWorldIndexHtml(nonce = '') {
  const safeNonce = String(nonce || '').replace(/[^a-zA-Z0-9+/=_-]/g, '');
  const nonceAttr = safeNonce ? ` nonce="${safeNonce}"` : '';
  const snap = aiwi.getLeaderboard({ limit: 120 });
  const stats = snap.stats || {};
  const rowsHtml = (snap.entries || []).map(renderRowHtml).join('');
  const ogImg = `${DOMAIN}/api/og/audit-card.svg?domain=zeusai.pro`;

  const datasetLd = {
    '@context': 'https://schema.org',
    '@type': 'Dataset',
    name: 'ZeusAI Global AI-Readiness World Index (AIWI/1.0)',
    description: 'Live 12-point benchmark ranking global websites on AI-Search readiness (/llms.txt, AI crawler robots.txt, Schema.org JSON-LD, OpenGraph, HSTS & CSP Security).',
    url: `${DOMAIN}/index/ai-readiness`,
    creator: { '@type': 'Organization', name: 'ZeusAI', url: DOMAIN },
    variableMeasured: ['AI-Readiness Score (0-100)', '/llms.txt presence', 'AI crawler access', 'Schema.org JSON-LD', 'HSTS & CSP Security Headers'],
  };

  const scannedList = (snap.entries || []).filter((e) => e.status === 'scanned').slice(0, 20);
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
<title>Global AI-Readiness World Index — Live Website Rankings | ZeusAI</title>
<meta name="description" content="See how top global websites rank live on ChatGPT, Perplexity &amp; Claude AI-Search readiness (/llms.txt, AI crawlers, Schema JSON-LD, HSTS/CSP). Scan &amp; add your domain free.">
<meta name="robots" content="index, follow">
<link rel="canonical" href="${esc(DOMAIN)}/index/ai-readiness">
<meta property="og:title" content="Global AI-Readiness World Index — Live Website Rankings · ZeusAI">
<meta property="og:description" content="Live 12-point AI-Search &amp; Security leaderboard across global tech leaders and community domains. Scan &amp; benchmark your site free in 3 seconds.">
<meta property="og:url" content="${esc(DOMAIN)}/index/ai-readiness">
<meta property="og:type" content="website">
<meta property="og:image" content="${esc(ogImg)}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:image" content="${esc(ogImg)}">
<script type="application/ld+json"${nonceAttr}>${JSON.stringify(datasetLd)}</script>
<script type="application/ld+json"${nonceAttr}>${JSON.stringify(itemListLd)}</script>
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
  .wrap{max-width:1220px;margin:0 auto;padding:26px 18px}
  .hero{background:linear-gradient(135deg,rgba(56,189,248,.12),rgba(0,255,163,.09));border:1px solid var(--line);border-radius:20px;padding:26px;margin-bottom:20px}
  .kicker{display:inline-block;font-size:11.5px;font-weight:800;letter-spacing:.08em;text-transform:uppercase;color:var(--acc);background:rgba(0,255,163,.12);border:1px solid rgba(0,255,163,.3);padding:4px 11px;border-radius:999px;margin-bottom:10px}
  .hero h1{margin:0 0 10px;font-size:clamp(26px,3.8vw,40px);line-height:1.14}
  .hero p{margin:0 0 16px;color:var(--mut);max-width:820px;font-size:15.5px}
  .kpi-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(175px,1fr));gap:12px;margin-top:16px}
  .kpi{background:#0b1120;border:1px solid var(--line);border-radius:14px;padding:14px}
  .kpi b{display:block;font-size:26px;color:#fff;line-height:1.15}
  .kpi span{font-size:12px;color:var(--mut)}
  .panel{background:var(--card);border:1px solid var(--line);border-radius:18px;padding:20px;margin-bottom:18px}
  .row{display:flex;gap:10px;flex-wrap:wrap;align-items:center}
  .inp{flex:1;min-width:220px;padding:12px 14px;border-radius:10px;border:1px solid #273759;background:#101930;color:#fff;font-size:14.5px}
  .btn{display:inline-flex;align-items:center;justify-content:center;padding:11px 18px;border-radius:10px;border:0;font-weight:800;font-size:13.5px;cursor:pointer;text-decoration:none}
  .btn-acc{background:linear-gradient(135deg,#00ffa3,#38bdf8);color:#041018}
  .btn-ghost{background:rgba(255,255,255,.07);color:#eaf0ff;border:1px solid var(--line)}
  .btn-pp{background:#122444;color:#93c5fd;border:1px solid #233f73}
  .btn-now{background:#1b173a;color:#d8b4fe;border:1px solid #352b6b}
  .tabs{display:flex;gap:8px;flex-wrap:wrap;margin:12px 0 14px}
  .tab{padding:7px 13px;border-radius:999px;border:1px solid var(--line);background:#0b1120;color:var(--mut);font-size:12.5px;font-weight:700;cursor:pointer}
  .tab.active{background:rgba(0,255,163,.14);color:var(--acc);border-color:rgba(0,255,163,.45)}
  .tbl-wrap{overflow-x:auto}
  table{width:100%;border-collapse:collapse;min-width:760px}
  th,td{text-align:left;padding:12px 10px;border-bottom:1px solid rgba(255,255,255,.07);vertical-align:middle}
  th{font-size:11.5px;text-transform:uppercase;letter-spacing:.06em;color:var(--mut)}
  .rank-cell{width:84px}
  .rank-pill{display:inline-block;padding:4px 9px;border-radius:8px;font-weight:800;font-size:12px;background:#111a31;color:#cbd5e1}
  .rank-top{background:rgba(255,209,102,.16);color:var(--gold);border:1px solid rgba(255,209,102,.4)}
  .host-title{font-weight:800;font-size:14.5px}
  .host-title a{color:#fff}
  .host-sub{font-size:12px;color:var(--mut)}
  .cat-tag{text-transform:uppercase;font-size:10.5px;letter-spacing:.05em;color:#7dd3fc}
  .score-wrap{display:flex;align-items:baseline;gap:8px;font-size:15px}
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
  .cta-band{display:flex;justify-content:space-between;align-items:center;gap:16px;flex-wrap:wrap;background:linear-gradient(135deg,rgba(0,255,163,.11),rgba(167,139,250,.11));border:1px solid rgba(0,255,163,.35);border-radius:18px;padding:22px}
</style>
</head>
<body>
<header class="top">
  <a class="brand" href="/">⚡ ZeusAI World Index</a>
  <nav class="nav">
    <a href="/flagship" style="color:#00ffa3">⭐ Top 3 Flagship</a>
    <a href="/install/mcp">🤖 Install MCP (24 Tools)</a>
    <a href="/tools/ai-readiness-audit">⚔️ Competitor Duel</a>
    <a href="/marketplace/unicorn">Unicorn Store (84)</a>
    <a href="/services">Services</a>
    <a href="/lang/es">🌍 ES/DE/FR/RO</a>
  </nav>
</header>

<main class="wrap">
  <section class="hero">
    <span class="kicker">AIWI/1.0 · Live Autonomous Global Benchmark</span>
    <h1>Global AI-Readiness World Index</h1>
    <p>Real-time 12-point benchmark measuring how ready the world&apos;s top websites are for <b>ChatGPT Search, Perplexity, Claude, and Autonomous AI Agents</b> (<code>/llms.txt</code>, AI crawler <code>robots.txt</code>, Schema JSON-LD, OpenGraph, HSTS &amp; CSP). Updated autonomously 24/7 — zero fabricated scores.</p>
    <div class="row" style="margin-top:8px">
      <button type="button" class="btn btn-ghost" data-live-inspect="/api/aiwi/index" data-live-title="AIWI/1.0 Live World Index JSON">🔍 Inspect Live World Index API</button>
      <a class="btn btn-ghost" href="/install/mcp">🤖 Connect via MCP / Embed Widget →</a>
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
    <p class="mut-sm" style="margin:0 0 12px">Submit any public website. ZeusAI runs a live 12-point HTTP + <code>/llms.txt</code> + <code>/robots.txt</code> + Schema + Security scan, adds your site to the live leaderboard, and generates a permanent shareable OG scorecard.</p>
    <form id="aiwiScanForm" class="row">
      <input id="aiwiScanInput" class="inp" type="text" required placeholder="https://your-company.com">
      <button class="btn btn-acc" type="submit">Scan &amp; Rank Live →</button>
    </form>
    <div id="aiwiScanStatus" class="mut-sm" style="margin-top:10px"></div>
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

  <section class="cta-band">
    <div style="max-width:620px">
      <h2 style="margin:0 0 6px;font-size:22px">⚡ Want a 100/100 AI-Readiness Score Today?</h2>
      <p class="mut-sm" style="margin:0;font-size:14px">Get the Deployable Fix Pack tailored to your exact domain: production <code>/llms.txt</code>, AI-crawler <code>/robots.txt</code>, Schema JSON-LD, OpenGraph tags, and Nginx/Vercel/Cloudflare security headers. Delivered autonomously in under 60 seconds.</p>
    </div>
    <div class="row">
      <a class="btn btn-acc" href="/checkout/?plan=instant-website-audit&amp;rail=btc">⚡ Bitcoin Direct ($44.10 · -10%)</a>
      <a class="btn btn-pp" href="/checkout/?plan=instant-website-audit&amp;rail=paypal">PayPal ($49)</a>
      <a class="btn btn-now" href="/checkout/?plan=instant-website-audit&amp;rail=nowpayments">Card / NOWPayments ($49)</a>
    </div>
  </section>
</main>

${liveInspect.scriptTag(safeNonce)}
<script${nonceAttr}>
(function(){
  try{if(window.trustedTypes&&window.trustedTypes.createPolicy&&!window.trustedTypes.defaultPolicy){window.trustedTypes.createPolicy('default',{createHTML:function(s){return String(s);},createScriptURL:function(s){return String(s);},createScript:function(s){return String(s);}});}}catch(_){}

  var activeCat = 'all';
  var tbody = document.getElementById('aiwiTbody');
  var searchInp = document.getElementById('aiwiSearch');
  var scanForm = document.getElementById('aiwiScanForm');
  var scanInp = document.getElementById('aiwiScanInput');
  var scanSt = document.getElementById('aiwiScanStatus');

  function escH(s){return String(s==null?'':s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');}
  function normUrl(u){u=String(u||'').trim();if(!u)return '';return /^https?:\\/\\//i.test(u)?u:('https://'+u);}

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
    var llmsPill = !scanned ? '<span class="pill p-mut">Pending</span>' : (item.hasLlmsTxt ? '<span class="pill p-ok">/llms.txt ✓</span>' : '<span class="pill p-bad">No /llms.txt</span>');
    var botsPill = !scanned ? '' : ((item.aiBotsBlocked && item.aiBotsBlocked.length) ? ('<span class="pill p-bad">Blocks ' + escH(item.aiBotsBlocked.join(', ')) + '</span>') : '<span class="pill p-ok">AI Bots Open</span>');
    var scoreHtml = scanned
      ? ('<div class="score-wrap"><b style="color:' + barColor + '">' + score + '/100</b><span class="mut-sm">' + Number(item.passedCount||0) + '/' + Number(item.checksTotal||12) + '</span></div><div class="bar"><div class="bar-fill" style="width:' + Math.max(4, score) + '%;background:' + barColor + '"></div></div>')
      : '<span class="mut-sm">Queued for SAL/1.0 auto-scan</span>';
    var act1 = scanned
      ? ('<a class="a-btn" href="/audit/' + hostEnc + '">Report</a>')
      : ('<button type="button" class="a-btn a-scan" data-scan-host="' + escH(item.host) + '">Scan Live</button>');
    return '<tr data-cat="' + escH(item.category||'community') + '" data-host="' + escH(item.host) + '" data-scanned="' + (scanned?'1':'0') + '">'
      + '<td class="rank-cell"><span class="rank-pill ' + (item.rank && item.rank <= 3 ? 'rank-top' : '') + '">' + escH(rankText) + '</span></td>'
      + '<td><div class="host-title"><a href="/audit/' + hostEnc + '">' + escH(item.host) + '</a></div><div class="host-sub">' + escH(item.label||item.host) + ' · <span class="cat-tag">' + escH(item.category||'community') + '</span></div></td>'
      + '<td>' + scoreHtml + '</td>'
      + '<td><div class="sig-row">' + llmsPill + ' ' + botsPill + '</div></td>'
      + '<td><div class="act-row">' + act1 + '<a class="a-btn" href="/tools/ai-readiness-audit?vs=' + urlEnc + '">⚔️ Duel</a><a class="a-btn a-fix" href="/checkout/?plan=instant-website-audit&amp;url=' + urlEnc + '&amp;rail=btc">Fix BTC ($44.10)</a></div></td>'
      + '</tr>';
  }

  function refreshLeaderboard(){
    return fetch('/api/aiwi/index?limit=120').then(function(r){return r.json();}).then(function(d){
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

  function triggerLiveScan(rawTarget){
    var u = normUrl(rawTarget);
    if(!u) return;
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
          + '<a href="/audit/' + encodeURIComponent(d.host) + '">Open Permanent OG Scorecard →</a> · '
          + '<a href="/checkout/?plan=instant-website-audit&amp;url=' + encodeURIComponent(d.url) + '&amp;rail=btc" style="color:#00ffa3">Get Fix Pack BTC ($44.10) →</a>';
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
  if(tbody){
    tbody.addEventListener('click', function(ev){
      var b = ev.target && ev.target.closest && ev.target.closest('button[data-scan-host]');
      if(!b) return;
      b.textContent = 'Scanning…';
      b.disabled = true;
      triggerLiveScan(b.getAttribute('data-scan-host'));
    });
  }
})();
</script>
</body>
</html>`;
}

module.exports = {
  renderWorldIndexHtml,
};
