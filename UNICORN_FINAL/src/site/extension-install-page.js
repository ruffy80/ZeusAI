'use strict';

/**
 * ZeusAI Chrome / Edge Extension Install Page (/install/extension)
 * Serves human install instructions, privacy summary, and direct zip download
 * (/install/extension.zip) for the zero-tracking Manifest V3 AI-Readiness Inspector.
 */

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

function renderExtensionInstallHtml(nonce = '') {
  const safeNonce = String(nonce || '').replace(/[^a-zA-Z0-9+/=_-]/g, '');
  const nonceAttr = safeNonce ? ` nonce="${safeNonce}"` : '';
  const ogImg = `${DOMAIN}/og/default.png`;
  const appLd = {
    '@context': 'https://schema.org',
    '@type': 'SoftwareApplication',
    name: 'ZeusAI AI-Readiness Inspector Chrome Extension',
    applicationCategory: 'BrowserApplication',
    operatingSystem: 'Chrome, Edge, Brave, Arc (Manifest V3)',
    url: `${DOMAIN}/install/extension`,
    downloadUrl: `${DOMAIN}/install/extension.zip`,
    offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
  };

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="business-profile-verification" content="493GEy6S9jOZHkTSGs_BdiVZD4I2mRoJYKfe7lHH97o">
<link rel="me" href="https://mastodon.social/@zeusai">
<title>ZeusAI Chrome &amp; Edge Extension — 1-Click AI-Readiness Inspector | ZeusAI</title>
<meta name="description" content="Inspect any website's ChatGPT, Perplexity, Claude &amp; security readiness (/llms.txt, AI crawler robots.txt, JSON-LD, HSTS/CSP) directly from your Chrome, Edge, or Brave toolbar in 1 click.">
<meta name="robots" content="index, follow">
<link rel="canonical" href="${esc(DOMAIN)}/install/extension">
<meta property="og:title" content="ZeusAI 1-Click AI-Readiness Inspector (Chrome / Edge Extension)">
<meta property="og:description" content="Zero-tracking Manifest V3 extension that runs a live 12-point AI-Search audit on any active browser tab in 2 seconds.">
<meta property="og:url" content="${esc(DOMAIN)}/install/extension">
<meta property="og:type" content="website">
<meta property="og:image" content="${esc(ogImg)}">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:image" content="${esc(ogImg)}">
<script type="application/ld+json"${nonceAttr}>${JSON.stringify(appLd).replace(/</g, '\\u003c')}</script>
<script${nonceAttr}>(function(){try{if(window.trustedTypes&&window.trustedTypes.createPolicy&&!window.trustedTypes.defaultPolicy){window.trustedTypes.createPolicy('default',{createHTML:function(s){return String(s==null?'':s);},createScriptURL:function(s){return String(s==null?'':s);},createScript:function(s){return String(s==null?'':s);}});}}catch(_){}})();</script>
<style>
  :root{--bg:#060912;--card:#0d1323;--line:#1d2a44;--fg:#eaf0ff;--mut:#93a8cf;--acc:#00ffa3;--blue:#38bdf8}
  *{box-sizing:border-box}
  body{margin:0;background:var(--bg);color:var(--fg);font:15px/1.6 -apple-system,Segoe UI,Roboto,sans-serif;padding-bottom:64px}
  a{color:var(--blue);text-decoration:none}a:hover{text-decoration:underline}
  .top{display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;padding:14px 20px;border-bottom:1px solid var(--line);background:rgba(6,9,18,.95)}
  .wrap{max-width:920px;margin:0 auto;padding:28px 18px}
  .hero{background:linear-gradient(135deg,rgba(0,255,163,.11),rgba(56,189,248,.10));border:1px solid var(--line);border-radius:18px;padding:26px;margin-bottom:20px}
  .card{background:var(--card);border:1px solid var(--line);border-radius:16px;padding:20px;margin-bottom:16px}
  .btn{display:inline-flex;align-items:center;gap:6px;padding:11px 18px;border-radius:10px;font-weight:800;font-size:14px;text-decoration:none}
  .btn-acc{background:linear-gradient(135deg,#00ffa3,#38bdf8);color:#041018}
  .btn-ghost{background:rgba(255,255,255,.07);color:#eaf0ff;border:1px solid var(--line)}
  .row{display:flex;gap:10px;flex-wrap:wrap;align-items:center}
  code{background:#050811;padding:2px 6px;border-radius:6px;color:#a7f3d0;font-size:13px}
</style>
</head>
<body>
<header class="top">
  <a href="/" style="font-weight:800;color:#fff;font-size:16px">⚡ ZeusAI Extension</a>
  <nav class="row" style="font-size:13px">
    <a href="/tools/ai-readiness-audit">🔍 Free Audit</a>
    <a href="/tools/llms-txt-generator">⚡ /llms.txt Generator</a>
    <a href="/install/github-action">⚙️ GitHub Action</a>
    <a href="/install/mcp">🤖 27 MCP Tools</a>
    <a href="/index/ai-readiness">🌍 World Index</a>
  </nav>
</header>
<main class="wrap">
  <section class="hero">
    <div style="font-size:11.5px;font-weight:800;color:#00ffa3;letter-spacing:.08em;text-transform:uppercase;margin-bottom:8px">Manifest V3 · Zero Tracking · ActiveTab-Only Privacy</div>
    <h1 style="margin:0 0 10px;font-size:clamp(24px,3.6vw,38px);line-height:1.15">ZeusAI 1-Click AI-Readiness Inspector for Chrome, Edge &amp; Brave</h1>
    <p style="margin:0 0 16px;color:#93a8cf">Click the toolbar icon on any website to see its live 0–100 AI-Search Readiness score across 12 checks (<code>/llms.txt</code>, AI crawler <code>robots.txt</code>, JSON-LD, OpenGraph, HSTS, CSP) in 2 seconds — zero signup, zero background tracking.</p>
    <div class="row">
      <a class="btn btn-acc" href="/install/extension.zip" download="zeusai-chrome-extension-v1.0.0.zip">⬇️ Download Chrome Extension (.zip)</a>
      <a class="btn btn-ghost" href="/tools/ai-readiness-audit">🔍 Try Web Scanner First →</a>
      <a class="btn btn-ghost" href="/install/github-action">⚙️ Install GitHub Action</a>
    </div>
  </section>

  <section class="card">
    <h2 style="margin:0 0 10px">Install in 30 Seconds (Chrome, Edge, Brave, Arc)</h2>
    <ol style="margin:0;padding-left:20px;color:#cbd5e1">
      <li>Click <b>Download Chrome Extension (.zip)</b> above and unzip the folder.</li>
      <li>Open <code>chrome://extensions</code> (or <code>edge://extensions</code>) and toggle <b>Developer mode</b> ON (top-right).</li>
      <li>Click <b>Load unpacked</b> and select the unzipped folder — pin ⚡ <b>ZeusAI Inspector</b> to your toolbar.</li>
    </ol>
  </section>

  <section class="card">
    <h2 style="margin:0 0 8px">Minimal Privacy Permissions</h2>
    <p style="margin:0;color:#93a8cf">Requests only <code>activeTab</code> (runs strictly when you click the icon) and communicates solely with <code>https://zeusai.pro/api/magnet/instant-audit-teaser</code>. Open source in <a href="https://github.com/ruffy80/ZeusAI" target="_blank" rel="noopener">github.com/ruffy80/ZeusAI</a>.</p>
  </section>
</main>
</body>
</html>`;
}

module.exports = {
  renderExtensionInstallHtml,
};
