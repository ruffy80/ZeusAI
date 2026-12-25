'use strict';

/**
 * ZeusAI 1-Click AI Client & Viral Embed Installer (/install/mcp)
 *
 * Lets developers, agencies, and AI power users connect ZeusAI's 28 live MCP
 * JSON-RPC 2.0 tools into ChatGPT Business, Claude Desktop/Code, Cursor,
 * Windsurf/Cline/VS Code, Node.js (@zeusai/sdk), Python (zeusai), or embed the
 * 1-line Viral Partner Audit Widget on any website with 20% BTC referral attribution (manual payout).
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

function renderMcpInstallHtml(nonce = '') {
  const safeNonce = String(nonce || '').replace(/[^a-zA-Z0-9+/=_-]/g, '');
  const nonceAttr = safeNonce ? ` nonce="${safeNonce}"` : '';

  let tools = [];
  try {
    const umap = require('../../backend/modules/universal-mcp-a2a-mesh');
    const manifest = umap.getMcpDiscoveryManifest();
    tools = (manifest.tools || []).filter((t) => t && t.transport === 'jsonrpc-2.0');
  } catch (_) {}

  const mcpUrl = `${DOMAIN}/api/mcp`;
  const claudeConfig = JSON.stringify({
    mcpServers: {
      zeusai: {
        type: 'http',
        url: mcpUrl,
      },
    },
  }, null, 2);

  const cursorConfig = JSON.stringify({
    mcpServers: {
      'zeusai-unicorn': {
        url: mcpUrl,
      },
    },
  }, null, 2);

  const claudeCodeCmd = `claude mcp add --transport http zeusai ${mcpUrl}`;
  const nodeSnippet = `npm install ${DOMAIN}/sdk/zeusai-sdk.tgz\n\nconst { ZeusAI } = require('@zeusai/sdk');\nconst client = new ZeusAI({ baseUrl: '${DOMAIN}' });\nconst audit = await client.auditWebsite('https://your-site.com');\nconsole.log(audit.liveScore, audit.detectedGaps);`;
  const pySnippet = `pip install --extra-index-url ${DOMAIN}/sdk/simple/ zeusai\n\nfrom zeusai import ZeusAI\nclient = ZeusAI(base_url="${DOMAIN}")\nprint(client.audit_website("https://your-site.com"))`;
  const curlSnippet = `curl -sS -X POST ${mcpUrl} \\\n  -H 'Content-Type: application/json' \\\n  -d '{"jsonrpc":"2.0","id":1,"method":"tools/list"}'`;
  const defaultEmbed = `<script src="${DOMAIN}/embed/ai-checker.js"></script>`;
  const defaultSeal = `<script src="${DOMAIN}/embed/zeus-seal.js" data-domain="your-site.com"></script>`;
  const defaultTicker = `<script src="${DOMAIN}/embed/zeus-ticker.js"></script>`;
  const ogImg = `${DOMAIN}/og/default.png`;

  const toolsHtml = tools.map((t, idx) => `<div class="tool-card">
    <div class="tool-head"><span class="tool-num">#${idx + 1}</span><code>${esc(t.name)}</code></div>
    <p class="mut-sm">${esc(t.description || '')}</p>
    <button type="button" class="btn btn-ghost" style="padding:5px 10px;font-size:12px" data-run-mcp-tool="${esc(t.name)}">▶ Run Live →</button>
    <div class="tool-out" data-tool-out="${esc(t.name)}" style="display:none;margin-top:8px;padding:8px 10px;border-radius:8px;background:#050811;border:1px solid #1d2a44;font-size:12px;color:#a7f3d0;white-space:pre-wrap;word-break:break-word"></div>
  </div>`).join('');

  const appLd = {
    '@context': 'https://schema.org',
    '@type': 'SoftwareApplication',
    name: `ZeusAI Unicorn Remote MCP Server (${tools.length || 28} Live Tools)`,
    applicationCategory: 'DeveloperApplication',
    operatingSystem: 'Cross-Platform (ChatGPT, Claude, Cursor, Windsurf, VS Code, Node, Python)',
    url: `${DOMAIN}/install/mcp`,
    offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
  };

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="business-profile-verification" content="493GEy6S9jOZHkTSGs_BdiVZD4I2mRoJYKfe7lHH97o">
<link rel="me" href="https://mastodon.social/@zeusai">
<title>Install ZeusAI MCP Server (${tools.length || 28} Live AI Tools) &amp; Viral Embed Widgets | ZeusAI</title>
<meta name="description" content="Connect ZeusAI's ${tools.length || 28} live MCP tools to ChatGPT, Claude Desktop/Code, Cursor, Windsurf, Node &amp; Python in 10 seconds — zero API key required. Plus 1-line affiliate widgets &amp; GitHub Action.">
<meta name="robots" content="index, follow">
<link rel="canonical" href="${esc(DOMAIN)}/install/mcp">
<meta property="og:title" content="Install ZeusAI MCP Server (28 Live Tools) &amp; Viral Embed Widget">
<meta property="og:description" content="1-click copy configs for Claude, Cursor, ChatGPT, Windsurf, Node &amp; Python + 1-line viral affiliate audit widget earning 20% BTC commissions.">
<meta property="og:url" content="${esc(DOMAIN)}/install/mcp">
<meta property="og:type" content="website">
<meta property="og:image" content="${esc(ogImg)}">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:image" content="${esc(ogImg)}">
<script type="application/ld+json"${nonceAttr}>${JSON.stringify(appLd)}</script>
<style>
  :root{--bg:#060912;--card:#0d1323;--line:#1d2a44;--fg:#eaf0ff;--mut:#93a8cf;--acc:#00ffa3;--blue:#38bdf8;--gold:#ffd166;--vio:#a78bfa}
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
  .hero{background:linear-gradient(135deg,rgba(167,139,250,.14),rgba(0,255,163,.09));border:1px solid var(--line);border-radius:20px;padding:26px;margin-bottom:20px}
  .kicker{display:inline-block;font-size:11.5px;font-weight:800;letter-spacing:.08em;text-transform:uppercase;color:var(--acc);background:rgba(0,255,163,.12);border:1px solid rgba(0,255,163,.3);padding:4px 11px;border-radius:999px;margin-bottom:10px}
  .hero h1{margin:0 0 10px;font-size:clamp(26px,3.8vw,40px);line-height:1.14}
  .hero p{margin:0 0 16px;color:var(--mut);max-width:820px;font-size:15.5px}
  .grid2{display:grid;grid-template-columns:repeat(auto-fit,minmax(340px,1fr));gap:16px;margin-bottom:18px}
  .card{background:var(--card);border:1px solid var(--line);border-radius:16px;padding:20px;margin-bottom:16px}
  .card h2,.card h3{margin:0 0 8px}
  .mut-sm{font-size:13px;color:var(--mut);margin:0 0 10px}
  pre{background:#050811;border:1px solid #1d2a44;border-radius:10px;padding:12px;font-size:12.5px;color:#a7f3d0;overflow:auto;white-space:pre-wrap;word-break:break-word;margin:8px 0 12px}
  .row{display:flex;gap:10px;flex-wrap:wrap;align-items:center}
  .inp{flex:1;min-width:220px;padding:11px 13px;border-radius:10px;border:1px solid #273759;background:#101930;color:#fff;font-size:14px}
  .btn{display:inline-flex;align-items:center;justify-content:center;padding:9px 15px;border-radius:10px;border:0;font-weight:800;font-size:13px;cursor:pointer;text-decoration:none}
  .btn-acc{background:linear-gradient(135deg,#00ffa3,#38bdf8);color:#041018}
  .btn-ghost{background:rgba(255,255,255,.07);color:#eaf0ff;border:1px solid var(--line)}
  .btn-pp{background:#122444;color:#93c5fd;border:1px solid #233f73}
  .btn-now{background:#1b173a;color:#d8b4fe;border:1px solid #352b6b}
  .tools-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(290px,1fr));gap:12px;margin-top:12px}
  .tool-card{background:#0a1020;border:1px solid rgba(255,255,255,.08);border-radius:12px;padding:13px}
  .tool-head{display:flex;align-items:center;gap:8px;margin-bottom:6px;flex-wrap:wrap}
  .tool-num{font-size:11px;font-weight:800;color:var(--gold);background:rgba(255,209,102,.13);padding:2px 7px;border-radius:6px}
  code{color:#7dd3fc;font-size:12.5px}
</style>
</head>
<body>
<header class="top">
  <a class="brand" href="/">⚡ ZeusAI MCP &amp; Partner Installer</a>
  <nav class="nav">
    <a href="/flagship" style="color:#00ffa3">⭐ Top 3 Flagship</a>
    <a href="/index/ai-readiness" style="color:#7dd3fc">🌍 World Index</a>
    <a href="/install/github-action" style="color:#ffd166">⚙️ GitHub Action</a>
    <a href="/vs/zeusai.pro-vs-openai.com">⚔️ Battles</a>
    <a href="/services#bundles">Services &amp; Bundles</a>
    <a href="/partners">🤝 Partners</a>
    <a href="/lang/es">🌍 8 Languages</a>
  </nav>
</header>

<main class="wrap">
  <section class="hero">
    <span class="kicker">UMAP/1.0 · MCP 2025-03-26 Streamable HTTP · Zero Auth for Discovery &amp; Audits</span>
    <h1>Install ZeusAI into Your AI Agent or Website in 10 Seconds</h1>
    <p>Connect <b>${tools.length || 28} live autonomous MCP tools</b> (AI-Readiness Seismograph Movers, Fix-Pack Diff Previews, Self-Evolving CEGO/2.0 Bandit, Competitor Duels, World Index Leaderboard &amp; 77-SKU Live Preview) directly to Claude, Cursor, ChatGPT, Windsurf, Node.js, or Python — or embed our <b>1-line Viral Widgets</b> earning <b>20% partner commissions</b>.</p>
    <div class="row">
      <button type="button" class="btn btn-acc" id="mcpLivePingBtn">⚡ Test Live MCP Server Now (${tools.length || 28} Tools)</button>
      <a class="btn btn-ghost" href="#mcp-tools-playground">▶ Run Any of the ${tools.length || 28} Tools Live ↓</a>
      <a class="btn btn-ghost" href="/partners">🤝 Interactive Partner Widget Builder →</a>
      <a class="btn btn-ghost" href="/install/github-action">⚙️ 1-Click GitHub Action CI Gate →</a>
      <a class="btn btn-ghost" href="https://glama.ai/mcp/connectors/io.github.ruffy80/zeusai-unicorn-mcp" target="_blank" rel="noopener">🏅 Verified on Glama MCP Directory →</a>
    </div>
    <pre id="mcpPingOut" style="display:none;margin-top:12px"></pre>
  </section>

  <section class="card" style="border-color:rgba(0,255,163,.42)">
    <h2>🧩 1-Line Viral Partner Audit Widget (WordPress · Shopify · Webflow · Any HTML)</h2>
    <p class="mut-sm">Embed a free live 12-point AI-Readiness scanner on your blog, agency site, or SaaS docs. Every visitor who upgrades to a Fix Pack or Bundle via your widget gets <b>10% off</b> and credits you <b>20% BTC partner commission</b> (manual BTC payout). Cross-origin CORS is open worldwide.</p>
    <form id="mcpPartnerForm" class="row" style="margin-bottom:10px" novalidate>
      <input id="mcpPartnerEmail" class="inp" type="email" required placeholder="your@email.com — personalize embed snippet with your 20% partner code">
      <button class="btn btn-acc" type="submit">Inject My Partner Code →</button>
    </form>
    <div id="mcpPartnerMsg" class="mut-sm"></div>
    <pre id="embedSnippetPre">${esc(defaultEmbed)}</pre>
    <div class="row">
      <button type="button" class="btn btn-ghost" id="copyEmbedBtn">📋 Copy 1-Line Audit Scanner Embed</button>
      <a class="btn btn-ghost" href="/install/github-action">⚙️ GitHub Action + Trust Seals →</a>
      <a class="btn btn-ghost" href="/tools/ai-readiness-audit">Preview Live Scanner →</a>
    </div>
    <div class="grid2" style="margin-top:14px;margin-bottom:0">
      <div>
        <div class="mut-sm"><b>🛡️ Self-Updating Verified Trust Seal:</b></div>
        <pre id="mcpSealPre">${esc(defaultSeal)}</pre>
        <button type="button" class="btn btn-ghost" data-copy-target="mcpSealPre">📋 Copy Trust Seal</button>
      </div>
      <div>
        <div class="mut-sm"><b>📡 Global AI-Readiness Top-8 Ticker:</b></div>
        <pre id="mcpTickerPre">${esc(defaultTicker)}</pre>
        <button type="button" class="btn btn-ghost" data-copy-target="mcpTickerPre">📋 Copy World Ticker</button>
      </div>
    </div>
  </section>

  <div class="grid2">
    <section class="card" style="margin:0">
      <h3>🤖 Claude Code (CLI 1-Liner)</h3>
      <p class="mut-sm">Run once in terminal to unlock all ${tools.length || 28} ZeusAI MCP tools inside Claude Code:</p>
      <pre id="cfgClaudeCode">${esc(claudeCodeCmd)}</pre>
      <button type="button" class="btn btn-ghost" data-copy-target="cfgClaudeCode">📋 Copy Claude Code Command</button>
    </section>

    <section class="card" style="margin:0">
      <h3>🧠 Claude Desktop / ChatGPT / MCP Clients</h3>
      <p class="mut-sm">Add to <code>claude_desktop_config.json</code> or any MCP 2025-03-26 Streamable HTTP client:</p>
      <pre id="cfgClaudeDesktop">${esc(claudeConfig)}</pre>
      <button type="button" class="btn btn-ghost" data-copy-target="cfgClaudeDesktop">📋 Copy JSON Config</button>
    </section>

    <section class="card" style="margin:0">
      <h3>💻 Cursor / Windsurf / Cline / VS Code</h3>
      <p class="mut-sm">Paste into <code>.cursor/mcp.json</code> or Windsurf/Cline MCP settings:</p>
      <pre id="cfgCursor">${esc(cursorConfig)}</pre>
      <button type="button" class="btn btn-ghost" data-copy-target="cfgCursor">📋 Copy Cursor / IDE Config</button>
    </section>

    <section class="card" style="margin:0">
      <h3>⚡ Direct cURL JSON-RPC 2.0 Verification</h3>
      <p class="mut-sm">Test the live remote MCP server from any shell with zero auth:</p>
      <pre id="cfgCurl">${esc(curlSnippet)}</pre>
      <button type="button" class="btn btn-ghost" data-copy-target="cfgCurl">📋 Copy cURL Command</button>
    </section>

    <section class="card" style="margin:0">
      <h3>📦 Node.js Sovereign SDK (<code>@zeusai/sdk</code>)</h3>
      <p class="mut-sm">Install directly from ZeusAI (zero third-party lock-in) or GitHub Packages:</p>
      <pre id="cfgNode">${esc(nodeSnippet)}</pre>
      <button type="button" class="btn btn-ghost" data-copy-target="cfgNode">📋 Copy Node.js Snippet</button>
    </section>

    <section class="card" style="margin:0">
      <h3>🐍 Python Sovereign SDK (<code>zeusai</code>)</h3>
      <p class="mut-sm">Install directly from ZeusAI&apos;s PEP 503 Simple Index:</p>
      <pre id="cfgPy">${esc(pySnippet)}</pre>
      <button type="button" class="btn btn-ghost" data-copy-target="cfgPy">📋 Copy Python Snippet</button>
    </section>
  </div>

  <section class="card" id="mcp-tools-playground">
    <h2>🛠️ Interactive Playground — Run Any of the ${tools.length || 28} Live MCP Tools</h2>
    <p class="mut-sm">Click <b>▶ Run Live →</b> on any tool below to execute a real JSON-RPC 2.0 call against <code>${esc(mcpUrl)}</code> and view the formatted live result right here.</p>
    <div class="tools-grid">${toolsHtml}</div>
    <details style="margin-top:16px;padding:10px 14px;border-radius:10px;background:#070c19;border:1px solid rgba(255,255,255,.1)">
      <summary style="cursor:pointer;font-size:13px;font-weight:700;color:#7dd3fc">Technical Discovery Manifests (For Automated MCP &amp; A2A Clients)</summary>
      <div class="row" style="margin-top:10px">
        <button type="button" class="btn btn-ghost" data-live-inspect="/.well-known/mcp/server-card.json" data-live-title="MCP Server Card (SEP-1649)">Inspect MCP Server Card</button>
        <button type="button" class="btn btn-ghost" data-live-inspect="/.well-known/smithery.json" data-live-title="Smithery Manifest">Inspect Smithery Manifest</button>
        <button type="button" class="btn btn-ghost" data-live-inspect="/.well-known/agent.json" data-live-title="Google A2A Agent Card">Inspect A2A Agent Card</button>
      </div>
    </details>
  </section>

  <section class="card" style="background:linear-gradient(135deg,rgba(0,255,163,.1),rgba(56,189,248,.09));border-color:rgba(0,255,163,.35)">
    <div class="row" style="justify-content:space-between">
      <div style="max-width:600px">
        <h2 style="margin:0 0 6px">🚀 Want Your Own Enterprise MCP + A2A Server &amp; Ed25519 Witness API?</h2>
        <p class="mut-sm" style="margin:0">Deploy ZeusAI&apos;s turnkey MCP + Google A2A + x402 agent-discovery stack for your own business so ChatGPT, Claude &amp; Cursor agents discover and buy from you 24/7.</p>
      </div>
      <div class="row">
        <a class="btn btn-acc" href="/checkout/?plan=unicorn%3Amcp-a2a-enterprise-bridge&amp;rail=btc">⚡ Bitcoin Direct ($314.10 · -10%)</a>
        <a class="btn btn-pp" href="/checkout/?plan=unicorn%3Amcp-a2a-enterprise-bridge&amp;rail=paypal">PayPal ($349)</a>
        <a class="btn btn-now" href="/checkout/?plan=unicorn%3Amcp-a2a-enterprise-bridge&amp;rail=nowpayments">Card / NOWPayments ($349)</a>
      </div>
    </div>
  </section>
</main>

${liveInspect.scriptTag(safeNonce)}
<script${nonceAttr}>
(function(){
  try{if(window.trustedTypes&&window.trustedTypes.createPolicy&&!window.trustedTypes.defaultPolicy){window.trustedTypes.createPolicy('default',{createHTML:function(s){return String(s);},createScriptURL:function(s){return String(s);},createScript:function(s){return String(s);}});}}catch(_){}

  function copyText(txt, btn){
    var s = String(txt || '');
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        var p = navigator.clipboard.writeText(s);
        if (p && typeof p.catch === 'function') p.catch(function(){});
      } else {
        var ta = document.createElement('textarea');
        ta.value = s;
        ta.style.cssText = 'position:fixed;opacity:0;pointer-events:none';
        document.body.appendChild(ta);
        ta.select();
        try { document.execCommand('copy'); } catch(_) {}
        document.body.removeChild(ta);
      }
    } catch(_) {}
    if (btn) {
      if (!btn.dataset.origLabel) btn.dataset.origLabel = btn.textContent;
      btn.textContent = 'Copied! ✓';
      clearTimeout(btn._cpTimer);
      btn._cpTimer = setTimeout(function(){ btn.textContent = btn.dataset.origLabel; }, 1800);
    }
  }

  function formatMcpResult(name, j){
    var rawText = j && j.result && Array.isArray(j.result.content) && j.result.content[0] && j.result.content[0].text;
    var parsed = null;
    if (rawText) { try { parsed = JSON.parse(rawText); } catch(_) {} }
    if (parsed && typeof parsed === 'object') {
      var lines = ['✓ ' + name + ' (live)'];
      Object.keys(parsed).slice(0, 8).forEach(function(k){
        var v = parsed[k];
        if (v == null) return;
        if (Array.isArray(v)) lines.push('• ' + k + ': ' + v.length + ' item(s)');
        else if (typeof v === 'object') lines.push('• ' + k + ': ' + JSON.stringify(v).slice(0, 120));
        else lines.push('• ' + k + ': ' + String(v).slice(0, 120));
      });
      return lines.join('\\n');
    }
    if (rawText) return String(rawText).slice(0, 400);
    if (j && j.error) return 'Error: ' + String(j.error.message || j.error);
    return '✓ Live response received (' + name + ')';
  }

  document.addEventListener('click', function(ev){
    var b = ev.target && ev.target.closest && ev.target.closest('button[data-copy-target]');
    if (b) {
      var el = document.getElementById(b.getAttribute('data-copy-target'));
      if (el) copyText(el.textContent || '', b);
      return;
    }
    var runBtn = ev.target && ev.target.closest && ev.target.closest('button[data-run-mcp-tool]');
    if (runBtn) {
      var tName = runBtn.getAttribute('data-run-mcp-tool');
      var outEl = document.querySelector('[data-tool-out="' + tName + '"]');
      if (outEl) { outEl.style.display = 'block'; outEl.textContent = 'Running ' + tName + ' live…'; }
      runBtn.disabled = true;
      var sampleArgs = /audit|scan|fix|diff|llms|cert/i.test(tName)
        ? { url: 'https://openai.com', domain: 'openai.com' }
        : (/duel|vs|battle/i.test(tName) ? { domainA: 'openai.com', domainB: 'anthropic.com' } : {});
      fetch('/api/mcp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ jsonrpc: '2.0', id: 'run-' + tName, method: 'tools/call', params: { name: tName, arguments: sampleArgs } })
      }).then(function(r){ return r.json(); }).then(function(j){
        runBtn.disabled = false;
        if (outEl) outEl.textContent = formatMcpResult(tName, j);
      }).catch(function(){
        runBtn.disabled = false;
        if (outEl) outEl.textContent = 'Network error — please retry.';
      });
    }
  });

  var copyEmbedBtn = document.getElementById('copyEmbedBtn');
  var embedPre = document.getElementById('embedSnippetPre');
  if (copyEmbedBtn && embedPre) {
    copyEmbedBtn.addEventListener('click', function(){ copyText(embedPre.textContent || '', copyEmbedBtn); });
  }

  var pingBtn = document.getElementById('mcpLivePingBtn');
  var pingOut = document.getElementById('mcpPingOut');
  if (pingBtn && pingOut) {
    pingBtn.addEventListener('click', function(){
      pingOut.style.display = 'block';
      pingOut.textContent = 'Calling POST /api/mcp (JSON-RPC 2.0 tools/list)…';
      fetch('/api/mcp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ jsonrpc: '2.0', id: 'install-ping', method: 'tools/list' })
      }).then(function(r){ return r.json(); }).then(function(j){
        var list = j && j.result && Array.isArray(j.result.tools) ? j.result.tools : [];
        pingOut.textContent = '✅ MCP SERVER ONLINE — ' + list.length + ' LIVE TOOLS VERIFIED:\\n'
          + list.map(function(t, i){ return (i + 1) + '. ' + t.name; }).join('\\n');
      }).catch(function(){
        pingOut.textContent = 'Network error calling /api/mcp — please retry.';
      });
    });
  }

  var pForm = document.getElementById('mcpPartnerForm');
  var pMsg = document.getElementById('mcpPartnerMsg');
  if (pForm && embedPre) {
    pForm.addEventListener('submit', function(ev){
      ev.preventDefault();
      var em = String((document.getElementById('mcpPartnerEmail') || {}).value || '').trim();
      if (!em || em.indexOf('@') < 1) {
        if (pMsg) { pMsg.style.color = '#fda4af'; pMsg.textContent = 'Please enter a valid email address to generate your 20% partner code.'; }
        return;
      }
      if (pMsg) { pMsg.style.color = '#93a8cf'; pMsg.textContent = 'Minting cryptographic partner code…'; }
      fetch('/api/referral/code', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: em })
      }).then(function(r){ return r.json(); }).then(function(j){
        var code = j && (j.code || (j.referral && j.referral.code));
        if (!code) { if (pMsg) { pMsg.style.color = '#fda4af'; pMsg.textContent = 'Could not mint partner code — verify email format.'; } return; }
        var snippet = '<script src="${DOMAIN}/embed/ai-checker.js" data-ref="' + code + '"><' + '/script>';
        embedPre.textContent = snippet;
        if (pMsg) { pMsg.style.color = '#00ffa3'; pMsg.textContent = '✅ Partner code ' + code + ' injected! Every checkout from your embedded widget now credits your 20% partner commission.'; }
      }).catch(function(){
        if (pMsg) { pMsg.style.color = '#fda4af'; pMsg.textContent = 'Network error — retry.'; }
      });
    });
  }
})();
</script>
</body>
</html>`;
}

module.exports = {
  renderMcpInstallHtml,
};

