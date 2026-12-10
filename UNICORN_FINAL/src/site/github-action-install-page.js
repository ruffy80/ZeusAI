'use strict';

/**
 * ZeusAI 1-Click GitHub Action & CI/CD AI-Readiness Gate (/install/github-action)
 * + Direct downloadable YAML (/install/github-action.yml)
 *
 * Zero API keys required: runs on every push/PR, scans the target domain live via
 * POST https://zeusai.pro/api/magnet/instant-audit-teaser, posts a rich Markdown
 * 12-point scorecard + live SVG badge + /vs/ duel link into $GITHUB_STEP_SUMMARY,
 * and optionally enforces a minimum AI-Readiness quality score threshold.
 *
 * Also includes GitHub README Badge Generator, Self-Updating Trust Seal (/embed/zeus-seal.js),
 * and Global World-Index Ticker (/embed/zeus-ticker.js) with 10% BTC partner attribution.
 *
 * Live checkout rails: Bitcoin Direct (-10%), PayPal, NOWPayments (Card & 300+ Crypto).
 * Trusted Types & strict CSP nonce compliant.
 */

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

function buildGithubActionWorkflowYaml({
  domain = 'https://your-site.com',
  minScore = 80,
  competitorUrl = '',
  refCode = '',
} = {}) {
  const cleanUrl = String(domain || 'https://your-site.com').trim().replace(/[\r\n'"]/g, '');
  const cleanTarget = /^https?:\/\//i.test(cleanUrl) ? cleanUrl : `https://${cleanUrl}`;
  const cleanMin = Math.max(0, Math.min(100, Number.isFinite(Number(minScore)) ? Number(minScore) : 80));
  const cleanComp = String(competitorUrl || '').trim().replace(/[\r\n'"]/g, '');
  const cleanRef = String(refCode || '').trim().replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 40);

  return `name: ZeusAI AI-Readiness & Security Gate

on:
  push:
    branches: [main]
  pull_request:
  schedule:
    - cron: '0 9 * * 1' # Weekly drift check every Monday 09:00 UTC
  workflow_dispatch:

permissions:
  contents: read

jobs:
  ai-readiness-audit:
    runs-on: ubuntu-latest
    env:
      TARGET_URL: '${cleanTarget}'
      MIN_SCORE: '${cleanMin}' # Set to '0' for non-blocking PR summary only
      COMPETITOR_URL: '${cleanComp}'
      ZEUS_REF: '${cleanRef}'
    steps:
      - name: Run Live 12-Point ZeusAI AI-Readiness Scan (Zero API Keys)
        run: |
          node -e '
            const fs = require("fs");
            (async () => {
              const target = process.env.TARGET_URL;
              const minScore = Number(process.env.MIN_SCORE || 0);
              const comp = (process.env.COMPETITOR_URL || "").trim();
              const ref = (process.env.ZEUS_REF || "").trim();
              const res = await fetch("${DOMAIN}/api/magnet/instant-audit-teaser", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ url: target })
              });
              const data = await res.json();
              if (!data || !data.ok) {
                console.error("ZeusAI scan failed:", data);
                process.exit(1);
              }
              const refQ = ref ? ("?ref=" + encodeURIComponent(ref)) : "";
              const refAmp = ref ? ("&ref=" + encodeURIComponent(ref)) : "";
              const badgeUrl = "${DOMAIN}/api/magnet/badge?domain=" + encodeURIComponent(data.host);
              const reportUrl = "${DOMAIN}/audit/" + encodeURIComponent(data.host) + refQ;
              const fixBtcUrl = "${DOMAIN}/checkout/?plan=instant-website-audit&url=" + encodeURIComponent(data.url) + "&rail=btc" + refAmp;
              const compHost = comp ? comp.replace(/^https?:\\/\\//i, "").split("/")[0] : "";
              const battleUrl = compHost
                ? ("${DOMAIN}/vs/" + encodeURIComponent(data.host + "-vs-" + compHost))
                : ("${DOMAIN}/vs/" + encodeURIComponent("zeusai.pro-vs-" + data.host));

              const rows = (data.checks || []).map(c =>
                "| " + c.label + " | " + (c.pass ? "PASS" : "GAP") + " | " + (c.pass ? "OK" : c.fix) + " |"
              ).join("\\n");
              const md = [
                "## ⚡ ZeusAI Live AI-Readiness Report — " + data.host + " (" + data.liveScore + "/100)",
                "",
                "[![ZeusAI AI-Readiness " + data.liveScore + "/100](" + badgeUrl + ")](" + reportUrl + ")",
                "",
                "| 12-Point Signal | Status | Action |",
                "|---|---|---|",
                rows,
                "",
                "- Permanent OG Scorecard: " + reportUrl,
                "- Head-to-Head Battle: " + battleUrl,
                "- Deployable Fix Pack (-10% BTC / PayPal / NOWPayments): " + fixBtcUrl,
              ].join("\\n");
              if (process.env.GITHUB_STEP_SUMMARY) {
                fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, md + "\\n");
              }
              console.log(md);
              if (minScore > 0 && Number(data.liveScore) < minScore) {
                console.error("::error::AI-Readiness score " + data.liveScore + "/100 is below MIN_SCORE (" + minScore + "). View diff preview at " + reportUrl);
                process.exit(1);
              }
            })();
          '
`;
}

function renderGithubActionInstallHtml(nonce = '') {
  const safeNonce = String(nonce || '').replace(/[^a-zA-Z0-9+/=_-]/g, '');
  const nonceAttr = safeNonce ? ` nonce="${safeNonce}"` : '';
  const defaultYaml = buildGithubActionWorkflowYaml({});
  const curlInstallCmd = `mkdir -p .github/workflows && curl -fsSL ${DOMAIN}/install/github-action.yml -o .github/workflows/zeusai-ai-readiness.yml`;
  const sealDefault = `<script src="${DOMAIN}/embed/zeus-seal.js" data-domain="your-site.com"></script>`;
  const tickerDefault = `<script src="${DOMAIN}/embed/zeus-ticker.js"></script>`;
  const ogImg = `${DOMAIN}/api/og/audit-card.svg?domain=zeusai.pro`;

  const appLd = {
    '@context': 'https://schema.org',
    '@type': 'SoftwareApplication',
    name: 'ZeusAI GitHub Action AI-Readiness CI Gate & Embeddable Trust Seals',
    applicationCategory: 'DeveloperApplication',
    operatingSystem: 'GitHub Actions / Any Website',
    url: `${DOMAIN}/install/github-action`,
    offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
  };

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="business-profile-verification" content="493GEy6S9jOZHkTSGs_BdiVZD4I2mRoJYKfe7lHH97o">
<title>Install ZeusAI GitHub Action CI Gate, README Badges &amp; Trust Seal | ZeusAI</title>
<meta name="description" content="Drop a zero-key GitHub Action into any repo to audit AI-Search readiness (/llms.txt, AI bots, JSON-LD, HSTS/CSP) on every PR, plus embeddable Verified AI-Ready Seals &amp; World Index Ticker.">
<meta name="robots" content="index, follow">
<link rel="canonical" href="${esc(DOMAIN)}/install/github-action">
<meta property="og:title" content="ZeusAI GitHub Action AI-Readiness CI Gate &amp; Embeddable Trust Seals">
<meta property="og:description" content="Zero-key GitHub Actions workflow + live README badge generator + Shadow-DOM Trust Seal &amp; World Index Ticker earning 10% BTC partner commissions.">
<meta property="og:url" content="${esc(DOMAIN)}/install/github-action">
<meta property="og:type" content="website">
<meta property="og:image" content="${esc(ogImg)}">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:image" content="${esc(ogImg)}">
<script type="application/ld+json"${nonceAttr}>${JSON.stringify(appLd).replace(/</g, '\\u003c')}</script>
<style>
  :root{--bg:#060912;--card:#0d1323;--line:#1d2a44;--fg:#eaf0ff;--mut:#93a8cf;--acc:#00ffa3;--blue:#38bdf8;--gold:#ffd166}
  *{box-sizing:border-box}
  body{margin:0;background:var(--bg);color:var(--fg);font:15px/1.55 -apple-system,Segoe UI,Roboto,sans-serif;padding-bottom:76px}
  a{color:var(--blue);text-decoration:none}
  a:hover{text-decoration:underline}
  .top{display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;padding:14px 20px;border-bottom:1px solid var(--line);background:rgba(6,9,18,.95);position:sticky;top:0;z-index:20}
  .brand{font-weight:800;font-size:17px;color:#fff}
  .nav{display:flex;gap:14px;flex-wrap:wrap;font-size:13px;align-items:center}
  .nav a{color:var(--mut);font-weight:600}
  .nav a:hover{color:#fff}
  .wrap{max-width:1200px;margin:0 auto;padding:26px 18px}
  .hero{background:linear-gradient(135deg,rgba(0,255,163,.11),rgba(56,189,248,.11));border:1px solid var(--line);border-radius:20px;padding:26px;margin-bottom:20px}
  .kicker{display:inline-block;font-size:11.5px;font-weight:800;letter-spacing:.08em;text-transform:uppercase;color:var(--acc);background:rgba(0,255,163,.12);border:1px solid rgba(0,255,163,.3);padding:4px 11px;border-radius:999px;margin-bottom:10px}
  .hero h1{margin:0 0 10px;font-size:clamp(26px,3.8vw,40px);line-height:1.14}
  .hero p{margin:0 0 16px;color:var(--mut);max-width:840px;font-size:15.5px}
  .card{background:var(--card);border:1px solid var(--line);border-radius:16px;padding:20px;margin-bottom:18px}
  .grid2{display:grid;grid-template-columns:repeat(auto-fit,minmax(340px,1fr));gap:16px;margin-bottom:18px}
  .row{display:flex;gap:10px;flex-wrap:wrap;align-items:center}
  .inp{flex:1;min-width:190px;padding:10px 13px;border-radius:10px;border:1px solid #273759;background:#101930;color:#fff;font-size:14px}
  .btn{display:inline-flex;align-items:center;justify-content:center;padding:9px 15px;border-radius:10px;border:0;font-weight:800;font-size:13px;cursor:pointer;text-decoration:none}
  .btn-acc{background:linear-gradient(135deg,#00ffa3,#38bdf8);color:#041018}
  .btn-ghost{background:rgba(255,255,255,.07);color:#eaf0ff;border:1px solid var(--line)}
  .btn-pp{background:#122444;color:#93c5fd;border:1px solid #233f73}
  .btn-now{background:#1b173a;color:#d8b4fe;border:1px solid #352b6b}
  .mut-sm{font-size:13px;color:var(--mut);margin:0 0 10px}
  pre{background:#050811;border:1px solid #1d2a44;border-radius:10px;padding:12px;font-size:12px;color:#a7f3d0;overflow:auto;white-space:pre-wrap;word-break:break-word;margin:8px 0 12px}
  code{color:#7dd3fc}
</style>
</head>
<body>
<header class="top">
  <a class="brand" href="/">⚡ ZeusAI GitHub Action &amp; Trust Seals</a>
  <nav class="nav">
    <a href="/index/ai-readiness" style="color:#7dd3fc">🌍 World Index</a>
    <a href="/install/mcp">🤖 MCP (27 Tools)</a>
    <a href="/vs/zeusai.pro-vs-openai.com">⚔️ Battles</a>
    <a href="/flagship" style="color:#00ffa3">⭐ Top 3 Flagship</a>
    <a href="/marketplace/unicorn">Unicorn Store (84)</a>
  </nav>
</header>

<main class="wrap">
  <section class="hero">
    <span class="kicker">Zero-Key CI/CD Gate · Live PR Scorecards · Self-Updating Trust Seals</span>
    <h1>Automate AI-Readiness Audits in Every GitHub PR &amp; Website</h1>
    <p>Drop a <b>zero-API-key GitHub Action</b> into any repository to enforce 12-point AI-Search (<code>/llms.txt</code>, GPTBot/PerplexityBot/ClaudeBot, Schema JSON-LD, HSTS/CSP) quality gates on every pull request — and embed our self-updating <b>Trust Seal</b> or <b>Global World-Index Ticker</b> with automatic <b>10% BTC partner commissions</b>.</p>
    <div class="row">
      <a class="btn btn-acc" href="/install/github-action.yml" download="zeusai-ai-readiness.yml">⬇️ Download Workflow YAML</a>
      <button type="button" class="btn btn-ghost" data-copy-target="ghCurlPre">📋 Copy 1-Line Terminal Install</button>
      <button type="button" class="btn btn-ghost" data-live-inspect="/api/sdk/manifest" data-live-title="ZeusAI Embed &amp; SDK Manifest">🔍 Inspect Embed Manifest</button>
    </div>
    <pre id="ghCurlPre">${esc(curlInstallCmd)}</pre>
  </section>

  <section class="card" style="border-color:rgba(0,255,163,.4)">
    <h2 style="margin:0 0 8px">⚙️ Customize Your <code>.github/workflows/zeusai-ai-readiness.yml</code></h2>
    <p class="mut-sm">Customize your production domain, optional score threshold (0 = summary only), competitor duel URL, and optional 10% BTC partner code:</p>
    <div class="row" style="margin-bottom:10px">
      <input id="ghDomain" class="inp" type="text" value="https://your-site.com" placeholder="https://your-site.com">
      <input id="ghMinScore" class="inp" style="max-width:160px" type="number" min="0" max="100" value="80" placeholder="Min Score (80)">
      <input id="ghComp" class="inp" type="text" placeholder="Competitor URL (optional, e.g. openai.com)">
      <input id="ghRef" class="inp" style="max-width:190px" type="text" placeholder="Partner Ref (optional)">
    </div>
    <pre id="ghYamlPre">${esc(defaultYaml)}</pre>
    <div class="row">
      <button type="button" class="btn btn-acc" data-copy-target="ghYamlPre">📋 Copy Customized Workflow YAML</button>
      <a class="btn btn-ghost" href="/install/github-action.yml" download="zeusai-ai-readiness.yml">⬇️ Download Default YAML</a>
    </div>
  </section>

  <div class="grid2">
    <section class="card" style="margin:0">
      <h2 style="margin:0 0 8px">🛡️ Self-Updating Trust Seal (<code>/embed/zeus-seal.js</code>)</h2>
      <p class="mut-sm">Shadow-DOM badge card that automatically displays your live World Index score, rank, and <code>/llms.txt</code> status on any website (Strict Trusted-Types safe):</p>
      <pre id="sealPre">${esc(sealDefault)}</pre>
      <button type="button" class="btn btn-ghost" data-copy-target="sealPre">📋 Copy Trust Seal Snippet</button>
    </section>

    <section class="card" style="margin:0">
      <h2 style="margin:0 0 8px">📡 Live World-Index Ticker (<code>/embed/zeus-ticker.js</code>)</h2>
      <p class="mut-sm">Horizontal live Top-8 AI-Readiness ticker for AI newsletters, engineering blogs, and agency portals (10% BTC partner credit on clicks):</p>
      <pre id="tickerPre">${esc(tickerDefault)}</pre>
      <button type="button" class="btn btn-ghost" data-copy-target="tickerPre">📋 Copy World Ticker Snippet</button>
    </section>
  </div>

  <section class="card">
    <h2 style="margin:0 0 8px">🏷️ Live GitHub README Badge Generator</h2>
    <p class="mut-sm">Enter any domain to preview its live SVG badge and copy Markdown / HTML snippets:</p>
    <div class="row" style="margin-bottom:12px">
      <input id="badgeDomainInp" class="inp" type="text" value="zeusai.pro" placeholder="your-domain.com">
      <button type="button" class="btn btn-ghost" id="badgeRefreshBtn">Preview Live Badge</button>
    </div>
    <div style="margin-bottom:10px"><img id="badgeLiveImg" src="${esc(DOMAIN)}/api/magnet/badge?domain=zeusai.pro" alt="ZeusAI Live README Badge" /></div>
    <pre id="badgeMdPre">[![ZeusAI AI-Readiness Live](${esc(DOMAIN)}/api/magnet/badge?domain=zeusai.pro)](${esc(DOMAIN)}/audit/zeusai.pro)</pre>
    <button type="button" class="btn btn-ghost" data-copy-target="badgeMdPre">📋 Copy README Markdown</button>
  </section>

  <section class="card" style="background:linear-gradient(135deg,rgba(0,255,163,.1),rgba(56,189,248,.09));border-color:rgba(0,255,163,.35)">
    <div class="row" style="justify-content:space-between">
      <div style="max-width:600px">
        <h2 style="margin:0 0 6px">⚡ Need Your CI Gate to Pass 100/100 Immediately?</h2>
        <p class="mut-sm" style="margin:0">Unlock the complete production Fix Pack tailored to your repo: <code>/llms.txt</code>, AI-crawler <code>robots.txt</code>, Schema JSON-LD, OpenGraph, and HSTS/CSP headers.</p>
      </div>
      <div class="row">
        <a class="btn btn-acc" href="/checkout/?plan=instant-website-audit&amp;rail=btc">⚡ Bitcoin Direct ($44.10 · -10%)</a>
        <a class="btn btn-pp" href="/checkout/?plan=instant-website-audit&amp;rail=paypal">PayPal ($49)</a>
        <a class="btn btn-now" href="/checkout/?plan=instant-website-audit&amp;rail=nowpayments">Card / NOWPayments ($49)</a>
      </div>
    </div>
  </section>
</main>

${liveInspect.scriptTag(safeNonce)}
<script${nonceAttr}>
(function(){
  try{if(window.trustedTypes&&window.trustedTypes.createPolicy&&!window.trustedTypes.defaultPolicy){window.trustedTypes.createPolicy('default',{createHTML:function(s){return String(s);},createScriptURL:function(s){return String(s);},createScript:function(s){return String(s);}});}}catch(_){}

  var originBase = ${JSON.stringify(DOMAIN)};
  var yamlPre = document.getElementById('ghYamlPre');
  var sealPre = document.getElementById('sealPre');
  var tickerPre = document.getElementById('tickerPre');
  var dInp = document.getElementById('ghDomain');
  var mInp = document.getElementById('ghMinScore');
  var cInp = document.getElementById('ghComp');
  var rInp = document.getElementById('ghRef');

  function copyTxt(txt, btn){
    try{
      if(navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(txt);
      if(btn){ var p = btn.textContent; btn.textContent = 'Copied! ✓'; setTimeout(function(){ btn.textContent = p; }, 1800); }
    }catch(_){}
  }

  function cleanHost(v){
    return String(v||'').trim().toLowerCase().replace(/^https?:\\/\\//,'').replace(/[/?#].*$/,'').replace(/[^a-z0-9.-]/g,'');
  }

  function rebuildSnippets(){
    var rawUrl = String((dInp && dInp.value) || 'https://your-site.com').trim();
    var targetUrl = /^https?:\\/\\//i.test(rawUrl) ? rawUrl : ('https://' + rawUrl);
    var minS = Math.max(0, Math.min(100, Number((mInp && mInp.value) || 80) || 0));
    var comp = String((cInp && cInp.value) || '').trim();
    var ref = String((rInp && rInp.value) || '').trim().replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 40);
    var host = cleanHost(targetUrl) || 'your-site.com';
    var refAttr = ref ? (' data-ref="' + ref + '"') : '';
    if(sealPre) sealPre.textContent = '<script src="' + originBase + '/embed/zeus-seal.js" data-domain="' + host + '"' + refAttr + '><' + '/script>';
    if(tickerPre) tickerPre.textContent = '<script src="' + originBase + '/embed/zeus-ticker.js"' + refAttr + '><' + '/script>';
    if(yamlPre){
      var txt = yamlPre.textContent || '';
      txt = txt.replace(/TARGET_URL: '[^']*'/, "TARGET_URL: '" + targetUrl.replace(/'/g, '') + "'");
      txt = txt.replace(/MIN_SCORE: '[^']*'/, "MIN_SCORE: '" + minS + "'");
      txt = txt.replace(/COMPETITOR_URL: '[^']*'/, "COMPETITOR_URL: '" + comp.replace(/'/g, '') + "'");
      txt = txt.replace(/ZEUS_REF: '[^']*'/, "ZEUS_REF: '" + ref + "'");
      yamlPre.textContent = txt;
    }
  }

  [dInp, mInp, cInp, rInp].forEach(function(el){
    if(el) el.addEventListener('input', rebuildSnippets);
  });

  var bInp = document.getElementById('badgeDomainInp');
  var bImg = document.getElementById('badgeLiveImg');
  var bPre = document.getElementById('badgeMdPre');
  var bBtn = document.getElementById('badgeRefreshBtn');
  function updateBadge(){
    var h = cleanHost(bInp && bInp.value) || 'zeusai.pro';
    var bUrl = originBase + '/api/magnet/badge?domain=' + encodeURIComponent(h);
    var rUrl = originBase + '/audit/' + encodeURIComponent(h);
    if(bImg) bImg.src = bUrl;
    if(bPre) bPre.textContent = '[![ZeusAI AI-Readiness Live](' + bUrl + ')](' + rUrl + ')';
  }
  if(bBtn) bBtn.addEventListener('click', updateBadge);
  if(bInp) bInp.addEventListener('change', updateBadge);

  document.addEventListener('click', function(ev){
    var b = ev.target && ev.target.closest && ev.target.closest('button[data-copy-target]');
    if(!b) return;
    var el = document.getElementById(b.getAttribute('data-copy-target'));
    if(el) copyTxt(el.textContent || '', b);
  });
})();
</script>
</body>
</html>`;
}

module.exports = {
  buildGithubActionWorkflowYaml,
  renderGithubActionInstallHtml,
};
