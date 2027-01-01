// =====================================================================
// OWNERSHIP: Acest fișier este proprietatea exclusivă a lui Vladoi Ionut
// Email: vladoi_ionut@yahoo.com
// BTC Address: bc1q4f7e66z87mdfj56kz0dj5hvcnpmh0qh4wuv22e
// Module: High-Intent Free Interactive Tool Hub (/tools/*) & Persistent Public Audit Reports (/audit/:domain)
// =====================================================================

'use strict';

const { isAuditStale } = require('./four-engine-xray');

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

const TOOL_CATALOG = {
  'ai-readiness-audit': {
    slug: 'ai-readiness-audit',
    title: 'Free Website AI-Search, SEO & Security Audit (12-Point Live Scanner)',
    description: 'Run a free real-time 12-point scan of any website: SEO tags, /llms.txt, AI crawler robots.txt, Schema.org JSON-LD, OpenGraph, HSTS & CSP headers + get a free tailored code fix.',
    h1: 'Free Website AI-Search & Security Scanner',
    subtitle: 'Enter any public URL: we show which of 12 SEO, AI-readiness and security checks already pass, explain the first 3 findings in full for free, and give you a copy-paste fix snippet. No account, no hidden results.',
    mode: 'scanner',
    defaultPlan: 'instant-website-audit',
    faq: [
      ['What does the ZeusAI AI-Readiness Scanner check?', 'It performs a live HTTP fetch of your URL, /robots.txt, /llms.txt, and /sitemap.xml to verify 12 signals including SEO metadata, Schema.org JSON-LD, OpenGraph cards, AI bot access, HSTS, and CSP headers.'],
      ['Is the scan really free with no signup?', 'Yes. You get all 12 checks with pass/gap shown, the first 3 findings explained in full with the concrete fix, a free tailored code snippet, and a shareable report badge — zero account required, and nothing in the result is hidden behind payment.'],
      ['What does the paid audit add, and do I need it?', 'It is optional. The $49 audit goes beyond these 12 signals: a full SEO/AI-search and security report, ready-to-deploy fix files generated for your domain, and a signed Proof-of-Fix receipt after you deploy (monitoring is $49/mo). If the free findings are enough, just fix those — a gap here is a configuration item, not a penalty or an emergency.'],
      ['What does the free scan not cover?', 'It reads the submitted page plus /robots.txt, /llms.txt and /sitemap.xml. It does not crawl your whole site, measure rankings or traffic, or guarantee AI citations.'],
      ['What is included in the Deployable Fix Pack?', 'A tailored /llms.txt, AI-crawler /robots.txt, validated Schema.org JSON-LD, drop-in <head> SEO/OG patch, and Nginx/Vercel/Cloudflare security headers generated for your domain.'],
    ],
  },
  'llms-txt-validator': {
    slug: 'llms-txt-validator',
    title: 'Free /llms.txt Validator & Generator for ChatGPT, Claude & Perplexity',
    description: 'Check if your website has a valid /llms.txt file for AI search engines (ChatGPT, Perplexity, Claude) and generate a tailored deployable /llms.txt.',
    h1: 'Free /llms.txt Validator & AI Citation Checker',
    subtitle: 'Verify whether ChatGPT, Perplexity, and Claude can discover your /llms.txt and cite your products accurately — with instant copy-paste remediation.',
    mode: 'scanner',
    defaultPlan: 'instant-website-audit',
    faq: [
      ['Why does /llms.txt matter in 2026?', 'AI search engines and autonomous agents fetch /llms.txt at your domain root to understand your exact services, pricing, and canonical URLs without guessing.'],
      ['How do I deploy /llms.txt?', 'Place the generated plain-text Markdown file at the root of your web server so https://your-domain.com/llms.txt returns HTTP 200.'],
    ],
  },
  'robots-txt-checker': {
    slug: 'robots-txt-checker',
    title: 'Free AI Crawler robots.txt Checker (GPTBot, OAI-SearchBot, PerplexityBot, ClaudeBot)',
    description: 'Test whether your /robots.txt accidentally blocks ChatGPT, Perplexity, Claude, or Googlebot from indexing and recommending your website.',
    h1: 'Free AI Crawler robots.txt Checker',
    subtitle: 'Many websites unknowingly block OAI-SearchBot, PerplexityBot, or ClaudeBot in robots.txt and lose AI referral traffic. Scan your domain live right now.',
    mode: 'scanner',
    defaultPlan: 'instant-website-audit',
    faq: [
      ['Which AI crawlers should my robots.txt allow?', 'To appear in AI search answers, allow OAI-SearchBot, GPTBot, PerplexityBot, ClaudeBot, and Googlebot alongside your XML Sitemap URL.'],
      ['Does this tool run a live fetch?', 'Yes. ZeusAI fetches your live /robots.txt and main HTML page on demand.'],
    ],
  },
  'schema-jsonld-checker': {
    slug: 'schema-jsonld-checker',
    title: 'Free Schema.org JSON-LD & OpenGraph Tag Checker',
    description: 'Inspect any webpage live for Schema.org JSON-LD structured data, canonical URLs, and OpenGraph social share cards, with an instant tailored snippet.',
    h1: 'Free Schema.org JSON-LD & OpenGraph Checker',
    subtitle: 'Verify structured data and social preview cards live on any URL and grab a ready-to-paste JSON-LD + OpenGraph snippet for your <head>.',
    mode: 'scanner',
    defaultPlan: 'instant-seo-content-pack',
    faq: [
      ['Why does Schema.org JSON-LD boost conversions?', 'Structured data enables Google rich results and gives AI assistants unambiguous facts about your business, offers, and pricing.'],
    ],
  },
  'llm-cost-calculator': {
    slug: 'llm-cost-calculator',
    title: 'Free Multi-LLM API Cost Calculator (GPT-4o vs Claude vs Gemini vs Open-Weight)',
    description: 'Estimate monthly AI API spend across GPT-4o, Claude, Gemini, and open-weight routed models and see exact savings from intelligent complexity routing.',
    h1: 'Free Multi-LLM API Cost Calculator',
    subtitle: 'Calculate your monthly LLM API spend by request volume and token size, and compare single-frontier pricing against multi-tier complexity routing.',
    mode: 'calculator',
    defaultPlan: 'instant-website-audit',
    faq: [
      ['How does multi-LLM routing reduce API costs?', 'Simple classification, extraction, and FAQ prompts route to fast low-cost models while only complex reasoning routes to frontier models.'],
    ],
  },
};

function getToolSlugs() {
  return Object.keys(TOOL_CATALOG);
}

function renderBaseLayout({ title, description, canonicalPath, bodyHtml, jsonLdList = [], nonce = '', ogImage = '', robots = '' }) {
  const canonicalUrl = `${DOMAIN}${canonicalPath}`;
  const ogImgUrl = ogImage || `${DOMAIN}/og/default.png`;
  const safeNonce = String(nonce || '').replace(/[^a-zA-Z0-9+/=_-]/g, '');
  const nonceAttr = safeNonce ? ` nonce="${safeNonce}"` : '';
  const robotsMeta = robots ? `\n  <meta name="robots" content="${esc(robots)}" />` : '';
  const ldScripts = jsonLdList
    .map((obj) => `<script type="application/ld+json"${nonceAttr}>${JSON.stringify(obj).replace(/</g, '\\u003c')}</script>`)
    .join('\n');
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <meta name="business-profile-verification" content="493GEy6S9jOZHkTSGs_BdiVZD4I2mRoJYKfe7lHH97o" />
  <link rel="me" href="https://mastodon.social/@zeusai" />
  <title>${esc(title)} · ZeusAI</title>
  <meta name="description" content="${esc(description)}" />${robotsMeta}
  <link rel="canonical" href="${esc(canonicalUrl)}" />
  <meta property="og:title" content="${esc(title)} · ZeusAI" />
  <meta property="og:description" content="${esc(description)}" />
  <meta property="og:url" content="${esc(canonicalUrl)}" />
  <meta property="og:type" content="website" />
  <meta property="og:image" content="${esc(ogImgUrl)}" />
  <meta property="og:image:width" content="1200" />
  <meta property="og:image:height" content="630" />
  <meta name="twitter:card" content="summary_large_image" />
  <meta name="twitter:image" content="${esc(ogImgUrl)}" />
  ${ldScripts}
  <script${nonceAttr}>
  (function(){
    if (window.trustedTypes && typeof window.trustedTypes.createPolicy === 'function') {
      try {
        window.trustedTypes.createPolicy('default', {
          createHTML: function(s){ return String(s == null ? '' : s); },
          createScriptURL: function(s){ return String(s == null ? '' : s); },
          createScript: function(s){ return String(s == null ? '' : s); }
        });
      } catch (_) {}
    }
  })();
  </script>
  <style>
    :root{--bg:#090915;--card:#121126;--border:rgba(138,92,255,.32);--text:#eef2ff;--muted:#a9b4d4;--accent:#8a5cff;--cyan:#00d4ff;--ok:#10b981;--warn:#f59e0b;--bad:#ef4444}
    *{box-sizing:border-box}body{margin:0;font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;background:var(--bg);color:var(--text);line-height:1.6}
    a{color:#7dd3fc;text-decoration:none}a:hover{text-decoration:underline}
    header{display:flex;justify-content:space-between;align-items:center;padding:16px 24px;border-bottom:1px solid rgba(255,255,255,.08);max-width:1080px;margin:0 auto;gap:12px;flex-wrap:wrap}
    .brand{font-weight:800;font-size:18px;color:#fff;letter-spacing:.3px}.nav{display:flex;gap:16px;font-size:14px;flex-wrap:wrap;align-items:center}
    main{max-width:960px;margin:0 auto;padding:28px 20px 64px}
    .card{background:var(--card);border:1px solid var(--border);border-radius:16px;padding:24px;margin-bottom:20px}
    h1{font-size:clamp(26px,4vw,38px);line-height:1.18;margin:0 0 10px}.sub{color:var(--muted);font-size:16px;margin:0 0 20px}
    .row{display:flex;gap:10px;flex-wrap:wrap}.inp{flex:1;min-width:220px;padding:13px 14px;border-radius:10px;border:1px solid rgba(255,255,255,.2);background:#171530;color:#fff;font-size:15px}
    .btn{padding:13px 20px;border-radius:10px;border:0;background:linear-gradient(135deg,var(--accent),var(--cyan));color:#070712;font-weight:800;font-size:15px;cursor:pointer;display:inline-block}
    .btn-green{background:var(--ok);color:#04120c}.btn-ghost{background:rgba(255,255,255,.08);color:#fff;border:1px solid rgba(255,255,255,.16)}
    .grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:12px;margin-top:16px}
    .pill{display:inline-block;padding:4px 10px;border-radius:99px;font-size:12px;font-weight:700}
    .pass{background:rgba(16,185,129,.16);color:#6ee7b7}.fail{background:rgba(239,68,68,.18);color:#fca5a5}
    pre{background:#0b0a1a;border:1px solid rgba(255,255,255,.12);border-radius:10px;padding:14px;overflow:auto;font-size:12.5px;color:#dbeafe;white-space:pre-wrap;word-break:break-word}
    .tools-bar{display:flex;gap:8px;flex-wrap:wrap;margin-bottom:18px}.tools-bar a{padding:6px 12px;border-radius:99px;background:rgba(138,92,255,.14);border:1px solid rgba(138,92,255,.3);color:#ddd6fe;font-size:13px}
    .score-big{font-size:clamp(24px,3vw,38px);font-weight:900;line-height:1.1;overflow-wrap:anywhere}.muted{color:var(--muted)}
  </style>
</head>
<body>
  <header>
    <a class="brand" href="/">⚡ ZeusAI</a>
    <nav class="nav">
      <a href="/flagship" style="color:#00ffa3;font-weight:700">⭐ Top 3 Flagship</a>
      <a href="/index/ai-readiness" style="color:#7dd3fc;font-weight:700">🌍 World Index</a>
      <a href="/install/mcp">🤖 Install MCP</a>
      <a href="/install/github-action">⚙️ GitHub Action</a>
      <a href="/install/extension">🧩 Chrome Ext</a>
      <a href="/partners" style="color:#ffd166;font-weight:700">🤝 Embed Widget</a>
      <a href="/tools/ai-readiness-audit">Free Tools</a>
      <a href="/marketplace/unicorn">Unicorn Store</a>
      <a class="btn" style="padding:8px 14px;font-size:13px" href="/checkout/?plan=unicorn%3Aai-fix-pack&amp;rail=btc">Get Fix Pack ($17.10 BTC) →</a>
    </nav>
  </header>
  <main>
    <div class="tools-bar">
      <a href="/tools/ai-readiness-audit">12-Point AI Audit</a>
      <a href="/tools/llms-txt-validator">/llms.txt Validator</a>
      <a href="/tools/robots-txt-checker">AI robots.txt Checker</a>
      <a href="/tools/schema-jsonld-checker">Schema JSON-LD Checker</a>
      <a href="/tools/llm-cost-calculator">LLM Cost Calculator</a>
    </div>
    ${bodyHtml}
  </main>
</body>
</html>`;
}

function renderToolPageHtml(slug, nonce = '') {
  const tool = TOOL_CATALOG[String(slug || '').trim().toLowerCase()];
  if (!tool) return null;
  const safeNonce = String(nonce || '').replace(/[^a-zA-Z0-9+/=_-]/g, '');
  const nonceAttr = safeNonce ? ` nonce="${safeNonce}"` : '';

  const faqHtml = (tool.faq || []).map(([q, a]) => `<div style="margin-bottom:14px"><strong>${esc(q)}</strong><div class="muted" style="margin-top:4px">${esc(a)}</div></div>`).join('');
  const faqSchema = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: (tool.faq || []).map(([q, a]) => ({
      '@type': 'Question',
      name: q,
      acceptedAnswer: { '@type': 'Answer', text: a },
    })),
  };
  const appSchema = {
    '@context': 'https://schema.org',
    '@type': 'SoftwareApplication',
    name: tool.title,
    applicationCategory: 'DeveloperApplication',
    operatingSystem: 'Web',
    offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
    url: `${DOMAIN}/tools/${tool.slug}`,
  };

  let interactiveHtml = '';
  if (tool.mode === 'calculator') {
    interactiveHtml = `
    <div class="card">
      <h1>${esc(tool.h1)}</h1>
      <p class="sub">${esc(tool.subtitle)}</p>
      <div class="grid">
        <label>Primary Frontier Model
          <select id="calcModel" class="inp" style="width:100%;margin-top:6px">
            <option value="gpt4o" data-in="2.50" data-out="10.00">OpenAI GPT-4o ($2.50 in / $10.00 out per 1M)</option>
            <option value="claude37" data-in="3.00" data-out="15.00">Anthropic Claude 3.7 Sonnet ($3.00 in / $15.00 out)</option>
            <option value="gemini25" data-in="1.25" data-out="10.00">Google Gemini 2.5 Pro ($1.25 in / $10.00 out)</option>
            <option value="o3mini" data-in="1.10" data-out="4.40">OpenAI o3-mini ($1.10 in / $4.40 out)</option>
          </select>
        </label>
        <label>Monthly Requests<input id="calcReqs" class="inp" type="number" value="250000" min="1000" step="1000" style="width:100%;margin-top:6px" /></label>
        <label>Avg Tokens / Request (70% in / 30% out)<input id="calcTok" class="inp" type="number" value="1200" min="100" step="100" style="width:100%;margin-top:6px" /></label>
        <label>Routine Prompts Routed to DeepSeek/Groq (%)<input id="calcSimple" class="inp" type="number" value="75" min="10" max="95" style="width:100%;margin-top:6px" /></label>
      </div>
      <div id="calcOut" class="grid" style="margin-top:20px"></div>
      <div id="calcTable" style="margin-top:16px;overflow-x:auto"></div>
      <div style="margin-top:20px;display:flex;gap:10px;flex-wrap:wrap">
        <a class="btn btn-green" href="/checkout/?plan=unicorn%3Amulti-llm-council-api&amp;rail=btc">⚡ Deploy Multi-LLM Council API ($179.10 BTC -10%) →</a>
        <a class="btn" href="/checkout/?plan=unicorn%3Amulti-llm-council-api&amp;rail=paypal&amp;go=1">PayPal ($199) →</a>
        <a class="btn btn-ghost" href="/tools/llms-txt-generator">Free /llms.txt Generator</a>
        <a class="btn btn-ghost" href="/tools/ai-readiness-audit">Free 12-Point AI-Readiness Scan</a>
      </div>
    </div>
    <script${nonceAttr}>
    (function(){
      var MODELS = [
        { name: 'OpenAI GPT-4o', inRate: 2.50, outRate: 10.00 },
        { name: 'Claude 3.7 Sonnet', inRate: 3.00, outRate: 15.00 },
        { name: 'Gemini 2.5 Pro', inRate: 1.25, outRate: 10.00 },
        { name: 'DeepSeek V3', inRate: 0.27, outRate: 1.10 },
        { name: 'Groq Llama 3.3 70B', inRate: 0.59, outRate: 0.79 }
      ];
      function recalc(){
        var sel = document.getElementById('calcModel');
        var opt = sel && sel.options[sel.selectedIndex];
        var inR = Number((opt && opt.getAttribute('data-in')) || 2.5);
        var outR = Number((opt && opt.getAttribute('data-out')) || 10.0);
        var reqs = Math.max(1000, Number(document.getElementById('calcReqs').value || 0));
        var tok = Math.max(100, Number(document.getElementById('calcTok').value || 0));
        var simplePct = Math.min(95, Math.max(10, Number(document.getElementById('calcSimple').value || 75))) / 100;
        var mIn = (reqs * tok * 0.70) / 1e6;
        var mOut = (reqs * tok * 0.30) / 1e6;
        var frontierCost = (mIn * inR) + (mOut * outR);
        var cheapCost = (mIn * 0.27) + (mOut * 1.10);
        var routedCost = (cheapCost * simplePct) + (frontierCost * (1 - simplePct));
        var saved = Math.max(0, frontierCost - routedCost);
        var pct = frontierCost > 0 ? Math.round((saved / frontierCost) * 100) : 0;
        document.getElementById('calcOut').innerHTML =
          '<div class="card" style="margin:0"><div class="muted">Single Model / mo</div><div class="score-big">$' + Math.round(frontierCost).toLocaleString('en-US') + '</div></div>' +
          '<div class="card" style="margin:0"><div class="muted">ZeusAI Hybrid Routed / mo</div><div class="score-big" style="color:#6ee7b7">$' + Math.round(routedCost).toLocaleString('en-US') + '</div></div>' +
          '<div class="card" style="margin:0"><div class="muted">Monthly Savings (' + pct + '%)</div><div class="score-big" style="color:#7dd3fc">+$' + Math.round(saved).toLocaleString('en-US') + '/mo</div></div>';
        var rows = MODELS.map(function(m){
          var c = (mIn * m.inRate) + (mOut * m.outRate);
          return '<tr style="border-bottom:1px solid rgba(255,255,255,.08)"><td style="padding:8px 10px;font-weight:600">' + m.name + '</td><td style="padding:8px 10px">$' + m.inRate.toFixed(2) + '</td><td style="padding:8px 10px">$' + m.outRate.toFixed(2) + '</td><td style="padding:8px 10px;font-weight:700;color:#ffd166">$' + Math.round(c).toLocaleString('en-US') + '/mo</td></tr>';
        }).join('');
        document.getElementById('calcTable').innerHTML = '<table style="width:100%;border-collapse:collapse;font-size:13.5px;text-align:left"><thead><tr style="border-bottom:1px solid rgba(255,255,255,.15);color:var(--muted)"><th style="padding:8px 10px">Model</th><th style="padding:8px 10px">Input / 1M</th><th style="padding:8px 10px">Output / 1M</th><th style="padding:8px 10px">Your Monthly Cost</th></tr></thead><tbody>' + rows + '</tbody></table>';
      }
      ['calcModel','calcReqs','calcTok','calcSimple'].forEach(function(id){ var el = document.getElementById(id); if (el) el.addEventListener('input', recalc); if (el) el.addEventListener('change', recalc); });
      recalc();
    })();
    </script>`;
  } else {
    interactiveHtml = `
    <div class="card">
      <h1>${esc(tool.h1)}</h1>
      <p class="sub">${esc(tool.subtitle)}</p>
      <form id="toolScanForm" class="row">
        <input id="toolUrl" class="inp" type="text" inputmode="url" required placeholder="your-website.com or https://..." />
        <input id="toolCompetitorUrl" class="inp" type="text" inputmode="url" placeholder="competitor.com (optional — Live Duel)" />
        <button class="btn" type="submit">Scan Live Now →</button>
      </form>
      <div id="toolStatus" class="muted" style="margin-top:12px;font-size:14px"></div>
      <div id="toolResult" style="display:none;margin-top:18px"></div>
      <div style="margin-top:14px;padding-top:12px;border-top:1px solid rgba(255,255,255,.08);display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:10px;font-size:13px">
        <span class="muted">⚡ <strong>1-Click Retention Tool:</strong> Drag this button to your bookmarks bar to audit <em>any</em> website you visit:</span>
        <a class="btn btn-ghost" style="padding:7px 12px;font-size:12.5px" href="javascript:(function(){window.open('https://zeusai.pro/tools/ai-readiness-audit?url='+encodeURIComponent(location.href)+'&amp;autorun=1','_blank','noopener');})();">⚡ Audit with ZeusAI</a>
      </div>
    </div>
    <div class="card" style="border-color:rgba(16,185,129,.35)">
      <h2 style="margin:0 0 6px;font-size:20px">🤝 Instant Partner Kit — Earn 20% BTC Commission + Give 10% Off</h2>
      <p class="muted" style="margin:0 0 12px;font-size:14px">Share this free scanner or embed the live trust badge on client sites. Mint your instant cryptographic partner code below (no login required):</p>
      <form id="partnerMintForm" class="row">
        <input id="partnerEmail" class="inp" type="email" required placeholder="your@email.com (for referral tracking &amp; payouts)" />
        <button class="btn btn-green" type="submit">Generate Partner Link →</button>
      </form>
      <div id="partnerOut" style="display:none;margin-top:12px"></div>
    </div>
    <script${nonceAttr}>
    (function(){
      var form = document.getElementById('toolScanForm');
      var inp = document.getElementById('toolUrl');
      var compInp = document.getElementById('toolCompetitorUrl');
      var st = document.getElementById('toolStatus');
      var out = document.getElementById('toolResult');
      function escH(s){ return String(s==null?'':s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;'); }
      function normUrl(u){ u = String(u||'').trim(); if(!u) return ''; return /^https?:\\/\\//i.test(u) ? u : ('https://' + u); }
      function copyTxt(txt, btn){
        try {
          if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(txt);
          if (btn) { var p = btn.textContent; btn.textContent = 'Copied! ✓'; setTimeout(function(){ btn.textContent = p; }, 1800); }
        } catch(_) {}
      }
      function scanJson(url){
        return fetch('/api/magnet/instant-audit-teaser', {
          method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ url: url })
        }).then(function(r){
          return r.text().then(function(t){
            try { return JSON.parse(t); }
            catch(_) { return { ok: false, error: 'scanner_busy', detail: 'HTTP ' + r.status }; }
          });
        });
      }
      function runScan(u, comp){
        u = normUrl(u);
        comp = normUrl(comp);
        if (!u) return;
        st.textContent = comp
          ? ('Running live 12-point AI-Readiness Duel: ' + u + ' vs ' + comp + '…')
          : ('Running live 12-point scan on ' + u + ' (HTML + /robots.txt + /llms.txt + /sitemap.xml + security headers)…');
        out.style.display = 'none';
        var p1 = scanJson(u);
        var p2 = comp ? scanJson(comp).catch(function(){ return null; }) : Promise.resolve(null);
        Promise.all([p1, p2]).then(function(pair){
          var d = pair[0];
          var c = pair[1];
          if (!d || !d.ok) {
            var hostGuess = u.replace(/^https?:\\/\\//i, '').split('/')[0];
            st.innerHTML = 'Live scan could not complete (' + escH(d && d.error || 'unreachable') + '). '
              + '<a href="/audit/' + encodeURIComponent(hostGuess) + '">Open the last dated report</a> or retry in a moment.';
            return;
          }
          st.textContent = d.proofSummary || 'Scan complete.';
          var duelHtml = '';
          if (c && c.ok) {
            var delta = Number(d.liveScore || 0) - Number(c.liveScore || 0);
            var deltaLabel = delta >= 0 ? ('+' + delta + ' pts AHEAD') : (delta + ' pts BEHIND Competitor');
            var deltaColor = delta >= 0 ? '#6ee7b7' : '#fca5a5';
            var compPassMap = {};
            (c.checks || []).forEach(function(item){ if (item.pass) compPassMap[item.label] = true; });
            var beatenOn = (d.checks || []).filter(function(item){ return !item.pass && compPassMap[item.label]; });
            var shareDuelUrl = window.location.origin + '/tools/ai-readiness-audit?url=' + encodeURIComponent(d.url) + '&vs=' + encodeURIComponent(c.url) + '&autorun=1';
            duelHtml =
              '<div style="padding:16px;border-radius:14px;background:rgba(0,212,255,.08);border:1px solid rgba(0,212,255,.35);margin-bottom:16px">'
              + '<div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px">'
              + '<div><div class="muted" style="font-size:12px;text-transform:uppercase;letter-spacing:.06em">⚔️ Live Competitor AI-Readiness Duel</div>'
              + '<div style="font-size:24px;font-weight:900;margin-top:4px">' + escH(d.host) + ' <span style="color:#7dd3fc">' + d.liveScore + '/100</span> vs ' + escH(c.host) + ' <span style="color:#c4b5fd">' + c.liveScore + '/100</span></div>'
              + '<div style="font-weight:800;color:' + deltaColor + ';margin-top:4px">' + escH(deltaLabel) + (beatenOn.length ? (' · Competitor beats you on ' + beatenOn.length + ' live check(s)') : '') + '</div></div>'
              + '<button type="button" class="btn btn-ghost" id="copyDuelBtn" data-copy-val="' + escH(shareDuelUrl) + '">🔗 Copy Shareable Duel Link</button>'
              + '</div>'
              + (beatenOn.length ? ('<ul style="margin:10px 0 0;padding-left:18px;font-size:13px;color:#fca5a5">' + beatenOn.map(function(b){ return '<li><b>' + escH(b.label) + '</b> — ' + escH(b.fix) + '</li>'; }).join('') + '</ul>') : '')
              + '</div>';
          }
          var enginesHtml = (d.engines || []).map(function(e){
            var col = e.status === 'OPEN' ? '#6ee7b7' : (e.status === 'BLOCKED' ? '#fca5a5' : '#ffd166');
            return '<div style="padding:10px 12px;border-radius:10px;background:#0e0d1d;border:1px solid rgba(255,255,255,.08)">'
              + '<strong>' + escH(e.name) + '</strong> <span style="color:' + col + ';font-weight:800;font-size:12px">' + escH(e.status) + ' · ' + escH(e.score) + '%</span>'
              + '<div class="muted" style="font-size:12.5px;margin-top:4px">' + escH(e.summary || '') + '</div></div>';
          }).join('');
          var isPerfect = Number(d.liveScore || 0) >= 100 || !(d.detectedGaps || []).length;
          var checksHtml = (d.checks || []).map(function(chk){
            return '<div style="padding:10px 12px;border-radius:10px;background:#0e0d1d;border:1px solid rgba(255,255,255,.08)">'
              + '<span class="pill ' + (chk.pass ? 'pass' : 'fail') + '">' + (chk.pass ? 'PASS' : 'GAP') + '</span> '
              + '<strong>' + escH(chk.label) + '</strong>'
              + (chk.pass ? '' : '<div class="muted" style="font-size:12.5px;margin-top:4px">' + escH(chk.fix) + '</div>')
              + '</div>';
          }).join('');
          var packList = (d.deployableFixPackIncluded || []).map(function(item){ return '<li>' + escH(item) + '</li>'; }).join('');
          var directBtc = '/checkout/?plan=unicorn%3Aai-fix-pack&url=' + encodeURIComponent(d.url) + '&rail=btc';
          var directPp = '/checkout/?plan=unicorn%3Aai-fix-pack&url=' + encodeURIComponent(d.url) + '&rail=paypal&go=1';
          var directCard = '/checkout/?plan=unicorn%3Aai-fix-pack&url=' + encodeURIComponent(d.url) + '&rail=card&go=1';
          var bundleCo = '/checkout/?plan=unicorn%3Aagency-ai-pack&url=' + encodeURIComponent(d.url) + '&rail=btc';
          var badgeImgUrl = window.location.origin + '/api/magnet/badge?domain=' + encodeURIComponent(d.host);
          var badgeHtmlSnippet = '<a href="' + window.location.origin + '/cert/' + encodeURIComponent(d.host) + '" target="_blank" rel="noopener"><img src="' + badgeImgUrl + '" alt="ZeusAI Verified AI-Readiness ' + d.liveScore + '/100"/></a>';
          var badgeWidgetSnippet = '<script src="' + window.location.origin + '/widget/ai-readiness.js" data-domain="' + escH(d.host) + '" async><\\/script>';
          var badgeMdSnippet = d.badgeMarkdown || ('[![ZeusAI AI-Readiness ' + d.liveScore + '/100](' + badgeImgUrl + ')](' + window.location.origin + '/audit/' + encodeURIComponent(d.host) + ')');
          out.innerHTML = duelHtml
            + '<div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px;padding:16px;border-radius:12px;background:rgba(138,92,255,.12);border:1px solid rgba(138,92,255,.35)">'
            + '<div><div class="muted">Live AI-Search &amp; Security Score for ' + escH(d.host) + '</div><div class="score-big">' + d.liveScore + '/100 <span style="font-size:16px;color:#a9b4d4">(' + d.checksPassed + '/' + d.checksTotal + ' passed)</span></div></div>'
            + '<div style="display:flex;gap:8px;flex-wrap:wrap">'
            + (isPerfect
              ? '<a class="btn btn-green" href="/checkout/?plan=instant-website-audit-monitor&url=' + encodeURIComponent(d.url) + '&rail=btc">🛡️ Keep 100/100 — Monthly Monitor ($49/mo) →</a>'
              : '<a class="btn btn-green" href="' + directBtc + '">⚡ Drop-In Fix Pack BTC ($17.10 · -10%)</a>'
                + '<a class="btn btn-ghost" href="' + directPp + '">PayPal ($19)</a>'
                + '<a class="btn btn-ghost" href="' + directCard + '">💳 Card ($19)</a>'
                + '<a class="btn" href="' + bundleCo + '">Agency 10-Site Pack ($71.10 BTC) →</a>')
            + '</div></div>'
            + (function(){
                var sp = d.scanProof || {};
                var sig = sp.signature ? 'Ed25519 signed' : 'signature unavailable';
                return '<p class="muted" style="margin:10px 0 0;font-size:12.5px">12-point scan · ' + escH(d.scannedAt || sp.scannedAt || '') + ' · SHA-256 ' + escH(String(sp.sha256 || '').slice(0, 16)) + '… · ' + sig + '<br>' + escH(d.engineLabel || sp.engineLabel || 'Engine status derived from crawler-access signals.') + '</p>';
              })()
            + (function(){
                var ex = d.freeScanExplanation || {};
                var passed = (ex.whatPassed && ex.whatPassed.length) ? ex.whatPassed : (d.checks || []).filter(function(c){ return c.pass; }).map(function(c){ return c.label; });
                var findings = (ex.topFindings && ex.topFindings.length) ? ex.topFindings : (d.detectedGaps || []).slice(0, 3).map(function(g){ return { issue: g.issue, whatToDo: g.remediation }; });
                var html = '<div style="margin-top:14px;padding:14px;border-radius:12px;background:rgba(16,185,129,.08);border:1px solid rgba(16,185,129,.3)">'
                  + '<h3 style="margin:0 0 6px">What this free result means</h3>';
                if (passed.length) html += '<p class="muted" style="margin:0 0 8px"><strong>Already passing (' + passed.length + '):</strong> ' + passed.map(escH).join(' · ') + '</p>';
                if (findings.length) {
                  html += '<p class="muted" style="margin:0 0 4px"><strong>First ' + findings.length + ' finding(s), explained in full — free:</strong></p><ul class="muted" style="margin:0 0 8px;padding-left:18px">'
                    + findings.map(function(f){ return '<li><strong>' + escH(f.issue) + '</strong> — ' + escH(f.whatToDo) + '</li>'; }).join('') + '</ul>';
                } else {
                  html += '<p class="muted" style="margin:0 0 8px">No findings: everything this scan checks is already in place.</p>';
                }
                html += '<p class="muted" style="margin:0">Free includes all 12 checks, these findings and the snippet below — nothing is hidden behind payment. '
                  + 'The optional $49 audit adds a full-site report, ready-to-deploy fix files and a signed Proof-of-Fix receipt. '
                  + 'This scan reads the submitted page plus /robots.txt, /llms.txt and /sitemap.xml; it does not crawl your whole site or guarantee AI citations.</p></div>';
                return html;
              })()
            + (enginesHtml ? '<div class="grid">' + enginesHtml + '</div>' : '')
            + '<div class="grid">' + checksHtml + '</div>'
            + '<div style="margin-top:18px"><h3>🎁 Free Instant Tailored Fix for ' + escH(d.host) + '</h3><pre>' + escH(d.freeTailoredFix || '') + '</pre></div>'
            + '<div style="margin-top:14px"><h3>🛡️ Embed Live Verified Trust Badge (Free Backlink &amp; Proof)</h3>'
            + '<div style="margin:8px 0"><img src="' + escH(badgeImgUrl) + '" alt="ZeusAI AI-Readiness Live Badge"/></div>'
            + '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:8px">'
            + '<button type="button" class="btn btn-ghost" data-copy-val="' + escH(badgeMdSnippet) + '">📋 Copy GitHub Markdown Badge</button>'
            + '<button type="button" class="btn btn-ghost" data-copy-val="' + escH(badgeHtmlSnippet) + '">📋 Copy Website Footer HTML Badge</button>'
            + '<button type="button" class="btn btn-ghost" data-copy-val="' + escH(badgeWidgetSnippet) + '">⚡ Copy 1-Line Live Widget (&lt;script&gt;)</button>'
            + '<a class="btn btn-ghost" href="' + escH(d.shareableReportUrl) + '">Open Permanent Report →</a>'
            + '</div><pre>' + escH(badgeMdSnippet) + '</pre></div>'
            + '<div style="margin-top:14px" id="toolDiffPreviewBox"></div>'
            + '<form id="toolEmailForm" style="margin:16px 0;padding:16px;border-radius:14px;background:rgba(56,189,248,.08);border:1px solid rgba(56,189,248,.32)">'
            + '<div style="font-weight:800;margin-bottom:8px;color:#7dd3fc">📩 Email Me This Full Report + Weekly Score-Drop Alerts for ' + escH(d.host) + ' (Opt-In · 1-Click Unsubscribe)</div>'
            + '<div style="display:flex;gap:10px;flex-wrap:wrap">'
            + '<input id="toolEmailInp" type="email" required placeholder="founder@company.com" style="flex:1;min-width:220px;padding:10px 12px;border-radius:10px;border:1px solid rgba(148,163,184,.35);background:#090f20;color:#fff;font-size:14px" />'
            + '<button id="toolEmailBtn" type="submit" class="btn">Send Tailored Report →</button>'
            + '</div>'
            + '<label style="display:flex;align-items:center;gap:8px;margin-top:8px;font-size:12px;color:#a9b4d4;cursor:pointer">'
            + '<input id="toolEmailConsent" type="checkbox" required /> Send my tailored AI-readiness report &amp; free score-drop alerts (unsubscribe anytime).'
            + '</label>'
            + '<div id="toolEmailMsg" class="muted" style="margin-top:8px;font-size:13px"></div>'
            + '</form>'
            + (isPerfect ? '' : '<div style="margin-top:14px"><h3>📦 Full Deployable Fix Pack Included at Checkout</h3><ul class="muted">' + packList + '</ul></div>');
          out.style.display = 'block';
          var emailForm = document.getElementById('toolEmailForm');
          if (emailForm) {
            emailForm.addEventListener('submit', function(ev){
              ev.preventDefault();
              var em = String((document.getElementById('toolEmailInp') || {}).value || '').trim();
              var consentBox = document.getElementById('toolEmailConsent');
              var msg = document.getElementById('toolEmailMsg');
              var btn = document.getElementById('toolEmailBtn');
              if (!em || !msg) return;
              if (consentBox && !consentBox.checked) {
                msg.style.color = '#fda4af';
                msg.textContent = 'Please check the opt-in box to receive your report.';
                return;
              }
              if (btn) btn.disabled = true;
              msg.style.color = '#a9b4d4';
              msg.textContent = 'Sending personalized report from no-reply@zeusai.pro…';
              fetch('/tools/email-report', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ email: em, host: d.host, consent: true })
              }).then(function(r){ return r.json(); }).then(function(resp){
                if (btn) btn.disabled = false;
                msg.style.color = (resp && resp.ok) ? '#6ee7b7' : '#fda4af';
                msg.textContent = (resp && resp.ok) ? ('✓ Sent to ' + em + ' from no-reply@zeusai.pro! Check your inbox.') : ('Could not send (' + ((resp && resp.error) || 'retry') + ').');
              }).catch(function(){
                if (btn) btn.disabled = false;
                msg.style.color = '#fda4af';
                msg.textContent = 'Network error — please retry.';
              });
            });
          }
          fetch('/api/magnet/fix-preview?domain=' + encodeURIComponent(d.host)).then(function(r){ return r.json(); }).then(function(fp){
            var box = document.getElementById('toolDiffPreviewBox');
            if (!box || !fp || !fp.ok || !fp.scanned || !fp.files || !fp.files.length) return;
            box.innerHTML = '<h3>🔍 Live Before/After Fix-Pack Diff Preview (' + fp.currentScore + '/100 → <span style="color:#6ee7b7">' + fp.projectedScore + '/100, +' + fp.scoreDelta + ' pts</span>)</h3>'
              + fp.files.slice(0, 3).map(function(f){
                return '<div style="margin-bottom:10px"><code>' + escH(f.filename) + '</code> <span class="pill pass">+' + f.pointsImpact + ' pts</span><pre>' + escH((f.diffLines || []).join('\\n')) + '</pre></div>';
              }).join('');
          }).catch(function(){});
        }).catch(function(){
          var hostGuess = u.replace(/^https?:\\/\\//i, '').split('/')[0];
          st.innerHTML = 'Scanner connection interrupted. <a href="/audit/' + encodeURIComponent(hostGuess)
            + '">Open the last dated report</a> or retry in a moment.';
        });
      }
      out.addEventListener('click', function(ev){
        var b = ev.target && ev.target.closest && ev.target.closest('button[data-copy-val]');
        if (b) copyTxt(b.getAttribute('data-copy-val'), b);
      });
      form.addEventListener('submit', function(ev){
        ev.preventDefault();
        runScan(inp.value, compInp ? compInp.value : '');
      });
      try {
        var sp = new URLSearchParams(window.location.search || '');
        var qUrl = sp.get('url');
        var qVs = sp.get('vs');
        if (qUrl) inp.value = qUrl;
        if (qVs && compInp) compInp.value = qVs;
        if (qUrl && (sp.get('autorun') === '1' || qVs)) runScan(qUrl, qVs || '');
      } catch(_) {}
      var pForm = document.getElementById('partnerMintForm');
      if (pForm) {
        pForm.addEventListener('submit', function(ev){
          ev.preventDefault();
          var em = String((document.getElementById('partnerEmail') || {}).value || '').trim();
          var pOut = document.getElementById('partnerOut');
          if (!em || !pOut) return;
          fetch('/api/referral/code', {
            method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: em })
          }).then(function(r){ return r.json(); }).then(function(j){
            var code = j && (j.code || (j.referral && j.referral.code));
            if (!code) { pOut.style.display = 'block'; pOut.textContent = 'Could not create partner code — check email format.'; return; }
            var link = window.location.origin + '/flagship?ref=' + encodeURIComponent(code);
            pOut.style.display = 'block';
            pOut.innerHTML = '<div style="padding:12px;border-radius:10px;background:rgba(16,185,129,.12);border:1px solid rgba(16,185,129,.35)">'
              + '<b>✅ Your Partner Code:</b> <code>' + escH(code) + '</code> (10% client discount + 20% BTC commission, paid manually)<br/>'
              + '<div style="margin-top:6px;display:flex;gap:8px;flex-wrap:wrap;align-items:center"><code>' + escH(link) + '</code>'
              + '<button type="button" class="btn btn-ghost" id="copyPartnerLinkBtn" style="padding:6px 12px;font-size:12.5px">Copy Link</button></div></div>';
            var cb = document.getElementById('copyPartnerLinkBtn');
            if (cb) cb.addEventListener('click', function(){ copyTxt(link, cb); });
          }).catch(function(){ pOut.style.display = 'block'; pOut.textContent = 'Network error — retry.'; });
        });
      }
    })();
    </script>`;
  }

  const bodyHtml = `${interactiveHtml}
  <div class="card">
    <h2 style="margin-top:0">Frequently Asked Questions</h2>
    ${faqHtml}
  </div>`;

  const howToSchema = {
    '@context': 'https://schema.org',
    '@type': 'HowTo',
    name: `How to Use ${tool.h1}`,
    description: tool.description,
    totalTime: 'PT1M',
    step: tool.mode === 'calculator' ? [
      { '@type': 'HowToStep', position: 1, name: 'Select your current frontier LLM', text: 'Pick OpenAI GPT-4o, Claude 3.7 Sonnet, Gemini 2.5 Pro, or DeepSeek V3 and enter monthly API request volume.' },
      { '@type': 'HowToStep', position: 2, name: 'Set routine workload split', text: 'Adjust the percentage of classification, extraction, and FAQ calls eligible for lightweight routing.' },
      { '@type': 'HowToStep', position: 3, name: 'Review monthly savings & routing blueprint', text: 'Compare single-model API cost against hybrid complexity routing with zero signup required.' },
    ] : [
      { '@type': 'HowToStep', position: 1, name: 'Enter any public website URL', text: 'Paste your domain (and optional competitor URL for a head-to-head battle) — zero login required.' },
      { '@type': 'HowToStep', position: 2, name: 'Run live 12-point AI-Search verification', text: 'ZeusAI fetches live HTML, /robots.txt, /llms.txt, Schema JSON-LD, OpenGraph, HSTS, and CSP headers in ~3 seconds.' },
      { '@type': 'HowToStep', position: 3, name: 'Deploy generated fixes & signed badge', text: 'Copy the tailored code preview, claim your Ed25519 certificate at /cert/<domain>, or unlock the 5-file Fix Pack.' },
    ],
  };
  const speakablePageSchema = {
    '@context': 'https://schema.org',
    '@type': 'WebPage',
    name: tool.title,
    description: tool.description,
    url: `${DOMAIN}/tools/${tool.slug}`,
    publisher: {
      '@type': 'Organization',
      '@id': `${DOMAIN}/#organization`,
      name: 'ZeusAI',
      url: `${DOMAIN}/`,
    },
    speakable: {
      '@type': 'SpeakableSpecification',
      cssSelector: ['h1', '.sub', 'meta[name="description"]'],
    },
  };

  return renderBaseLayout({
    title: tool.title,
    description: tool.description,
    canonicalPath: `/tools/${tool.slug}`,
    robots: 'index, follow',
    bodyHtml,
    jsonLdList: [appSchema, faqSchema, howToSchema, speakablePageSchema],
    nonce: safeNonce,
  });
}

function renderPublicAuditReportHtml(rawDomain, auditRecord, nonce = '', opts = {}) {
  const cleanHost = String(rawDomain || '').trim().toLowerCase().replace(/^https?:\/\//, '').split('/')[0].replace(/[^a-z0-9.-]/g, '');
  if (!cleanHost) return null;
  // VIRAL-LOOP/1.0 (WP-155): a referral code in the page context
  // (the /audit/:domain?ref= query, passed by the route) is preserved
  // on the share intents and the live-scan CTA. Sanitized to the
  // ARP/1.0 code alphabet; absent/invalid -> pages render as before.
  const rawRef = String((opts && opts.ref) || '').trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 32);
  const pageRef = rawRef.length >= 3 ? rawRef : '';

  if (!auditRecord) {
    const bodyHtml = `
    <div class="card">
      <h1>Live AI-Search &amp; Security Audit for ${esc(cleanHost)}</h1>
      <p class="sub">No cached scan found yet for <strong>${esc(cleanHost)}</strong>. Run a live 12-point scan now to generate your permanent report &amp; free code fix.</p>
      <a class="btn" href="/tools/ai-readiness-audit${pageRef ? `?ref=${encodeURIComponent(pageRef)}` : ''}">Run Live Scan Now →</a>
    </div>`;
    return {
      indexed: false,
      html: renderBaseLayout({
        title: `AI-Readiness Audit for ${cleanHost}`,
        description: `Run a live 12-point AI-Search, SEO, and Security audit for ${cleanHost}.`,
        canonicalPath: `/audit/${encodeURIComponent(cleanHost)}`,
        ogImage: `${DOMAIN}/og/audit/${encodeURIComponent(cleanHost)}.png`,
        robots: 'noindex, follow',
        bodyHtml,
        nonce,
      }),
    };
  }

  const gapsHtml = (auditRecord.detectedGaps || []).length
    ? (auditRecord.detectedGaps || []).map((g) => `<li><strong>${esc(g.issue)}</strong>: ${esc(g.remediation)}</li>`).join('')
    : '<li>All 12 baseline AI-Search &amp; Security checks passed!</li>';
  const targetUrl = auditRecord.url || `https://${cleanHost}`;
  const expressBtcUrl = `/checkout/?plan=unicorn%3Allms-express&url=${encodeURIComponent(targetUrl)}&rail=btc`;
  const fixBtcUrl = `/checkout/?plan=unicorn%3Aai-fix-pack&url=${encodeURIComponent(targetUrl)}&rail=btc`;
  const fixPaypalUrl = `/checkout/?plan=unicorn%3Aai-fix-pack&url=${encodeURIComponent(targetUrl)}&rail=paypal&go=1`;
  const fixCardUrl = `/checkout/?plan=unicorn%3Aai-fix-pack&url=${encodeURIComponent(targetUrl)}&rail=card&go=1`;
  const fixNowUrl = `/checkout/?plan=unicorn%3Aai-fix-pack&url=${encodeURIComponent(targetUrl)}&rail=nowpayments&go=1`;
  const agencyBtcUrl = `/checkout/?plan=unicorn%3Aagency-ai-pack&url=${encodeURIComponent(targetUrl)}&rail=btc`;
  const agencyPaypalUrl = `/checkout/?plan=unicorn%3Aagency-ai-pack&url=${encodeURIComponent(targetUrl)}&rail=paypal&go=1`;
  const agencyCardUrl = `/checkout/?plan=unicorn%3Aagency-ai-pack&url=${encodeURIComponent(targetUrl)}&rail=card&go=1`;
  const auditBtcUrl = `/checkout/?plan=instant-website-audit&url=${encodeURIComponent(targetUrl)}&rail=btc`;
  const duelUrl = `/tools/ai-readiness-audit?vs=${encodeURIComponent(targetUrl)}`;
  const vsZeusUrl = cleanHost === 'zeusai.pro' ? '/vs/zeusai.pro-vs-openai.com' : `/vs/zeusai.pro-vs-${encodeURIComponent(cleanHost)}`;
  const badgeUrl = `${DOMAIN}/badge/${encodeURIComponent(cleanHost)}.svg`;
  const ogCardUrl = `${DOMAIN}/og/audit/${encodeURIComponent(cleanHost)}.png`;
  const badgeMd = `[![ZeusAI AI-Readiness ${auditRecord.score}/100](${badgeUrl})](${DOMAIN}/audit/${encodeURIComponent(cleanHost)})`;

  const currentScoreNum = Math.max(0, Math.min(100, Number(auditRecord.score || 0)));
  const gapCount = (auditRecord.detectedGaps || []).length;
  const gapIds = new Set((auditRecord.detectedGaps || []).map((g) => String((g && g.id) || '').toLowerCase()));
  const hasLlmsGap = gapIds.has('llms_txt_present')
    || (auditRecord.detectedGaps || []).some((g) => /llms\.txt/i.test(String((g && (g.issue || g.label)) || '')));
  const isPerfect = currentScoreNum >= 100 || gapCount === 0;
  const stale = typeof auditRecord.stale === 'boolean' ? auditRecord.stale : isAuditStale(auditRecord);
  const rescanUrl = `/tools/ai-readiness-audit?url=${encodeURIComponent(targetUrl)}&autorun=1`;
  const scanLabelHtml = stale
    ? `Cached result from ${esc(auditRecord.scannedAt || '')} · <a href="${rescanUrl}">Rescan →</a>`
    : `Verified Live Scan · ${esc(auditRecord.scannedAt || '')}`;
  const monitorHtml = isPerfect ? `<div style="margin:18px 0;padding:18px;border-radius:14px;background:rgba(16,185,129,.08);border:1px solid rgba(16,185,129,.35)">
    <h3 style="margin:0 0 8px">🛡️ All checks passed — keep it that way</h3>
    <p class="muted" style="margin:0 0 12px;font-size:13.5px">No fix pack needed for ${esc(cleanHost)}. The Instant Website Audit adds a weekly regression monitor so a future deploy cannot silently drop your AI-search readiness.</p>
    <a class="btn btn-green" href="${auditBtcUrl}">Audit + Weekly Monitor · $49 →</a>
  </div>` : '';
  const simProjected = Math.min(100, Math.max(currentScoreNum, currentScoreNum < 100 ? Math.min(100, currentScoreNum + Math.max(12, gapCount * 9)) : 100));
  const simDelta = Math.max(0, simProjected - currentScoreNum);

  let fixPreviewHtml = '';
  try {
    const acme = require('../../backend/modules/autonomous-client-magnet');
    const fp = acme && typeof acme.buildFixPackPreviewFromAudit === 'function'
      ? acme.buildFixPackPreviewFromAudit(auditRecord)
      : null;
    const files = (fp && Array.isArray(fp.files) && fp.files.length > 0) ? fp.files : [];
    const projScore = (fp && fp.projectedScore) ? fp.projectedScore : simProjected;
    const deltaPts = (fp && fp.scoreDelta != null) ? fp.scoreDelta : simDelta;
    if (!isPerfect && (files.length > 0 || currentScoreNum < 100)) {
      fixPreviewHtml = `<div style="margin:18px 0;padding:18px;border-radius:14px;background:rgba(16,185,129,.08);border:1px solid rgba(16,185,129,.35)">
        <h3 style="margin:0 0 8px">🎯 Before → After Score Simulator (${currentScoreNum}/100 → <span style="color:#6ee7b7">${projScore}/100, +${deltaPts} pts</span>)</h3>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;margin:10px 0 14px">
          <div style="background:rgba(239,68,68,.12);border:1px solid rgba(239,68,68,.3);border-radius:10px;padding:10px 12px">
            <div style="font-size:11px;text-transform:uppercase;color:#fca5a5;font-weight:800">Before (Live Now)</div>
            <div style="font-size:26px;font-weight:900;color:#fca5a5">${currentScoreNum}/100</div>
            <div style="height:6px;border-radius:99px;background:rgba(255,255,255,.1);margin-top:6px"><div style="height:6px;border-radius:99px;background:#ef4444;width:${currentScoreNum}%"></div></div>
          </div>
          <div style="background:rgba(16,185,129,.14);border:1px solid rgba(16,185,129,.45);border-radius:10px;padding:10px 12px">
            <div style="font-size:11px;text-transform:uppercase;color:#6ee7b7;font-weight:800">Projected After 5-File Fix Pack</div>
            <div style="font-size:26px;font-weight:900;color:#6ee7b7">${projScore}/100 (+${deltaPts})</div>
            <div style="height:6px;border-radius:99px;background:rgba(255,255,255,.1);margin-top:6px"><div style="height:6px;border-radius:99px;background:#10b981;width:${projScore}%"></div></div>
          </div>
        </div>
        ${files.length ? `<p class="muted" style="margin:0 0 12px;font-size:13.5px">${files.length} production files ready to deploy for <b>${esc(cleanHost)}</b> (first 3 lines shown free — unlock all 5 full production files for $19 / $17.10 BTC):</p>
        ${files.slice(0, 3).map((f) => `<div style="margin-bottom:10px"><strong><code>${esc(f.filename)}</code></strong> <span class="pill pass">+${f.pointsImpact} pts</span><pre>${esc((f.diffLines || []).slice(0, 3).join('\n'))}\n# … Unlock complete production file in the $19 Instant Fix Pack</pre></div>`).join('')}` : ''}
        <div style="display:flex;gap:10px;flex-wrap:wrap;margin-top:12px">
          <a class="btn btn-green" href="${fixBtcUrl}">⚡ Single-Site Fix Pack · ₿ $17.10 (-10%) →</a>
          <a class="btn" href="${fixPaypalUrl}">PayPal ($19) →</a>
          <a class="btn btn-ghost" href="${fixCardUrl}">💳 Visa / Mastercard ($19) →</a>
          <a class="btn btn-ghost" href="${fixNowUrl}">300+ Crypto ($19)</a>
        </div>
      </div>`;
    }
  } catch (_) {}

  const agencyUpsellHtml = isPerfect ? '' : `<div style="margin:18px 0;padding:18px;border-radius:14px;background:linear-gradient(135deg,rgba(138,92,255,.14),rgba(0,212,255,.08));border:1px solid rgba(138,92,255,.45)">
    <div style="font-size:11.5px;font-weight:800;letter-spacing:.08em;text-transform:uppercase;color:#c4b5fd">🏢 For SEO &amp; Web Agencies · B2B White-Label</div>
    <h3 style="margin:6px 0">Agency 10-Domain White-Label AI-Readiness Pack — $79 <span style="color:#6ee7b7;font-size:15px">(₿ $71.10 · -10%)</span></h3>
    <p class="muted" style="margin:0 0 12px;font-size:13.5px">Deploy tailored <code>/llms.txt</code>, AI-crawler <code>robots.txt</code>, JSON-LD, and security headers across <b>10 client websites</b> with a <b>zero-ZeusAI-branding HTML/PDF Client Report template</b> + automated GitHub Action CI workflow.</p>
    <div style="display:flex;gap:10px;flex-wrap:wrap">
      <a class="btn btn-green" href="${agencyBtcUrl}">₿ Bitcoin $71.10 (-10%) →</a>
      <a class="btn" href="${agencyPaypalUrl}">PayPal ($79) →</a>
      <a class="btn btn-ghost" href="${agencyCardUrl}">💳 Visa / Mastercard ($79)</a>
    </div>
  </div>`;

  const teaserSnippet = (!isPerfect && auditRecord.freeTailoredFix)
    ? String(auditRecord.freeTailoredFix).split('\n').slice(0, 6).join('\n')
      + '\n# ... Full 5-file Drop-In Fix Pack (llms.txt + robots.txt + Schema JSON-LD + HSTS/CSP + GitHub Action) unlocked immediately after $19 checkout'
    : '';

  let dossierHtml = '';
  try {
    const dossier = require('./audit-dossier');
    let rankLabel = null;
    let hasPassport = false;
    try {
      const gv = require('./global-viral');
      const entry = gv.getPassportEntry(cleanHost);
      if (entry) { hasPassport = true; rankLabel = gv.rankLabel(entry); }
    } catch (_) { /* dossier still renders without rank/passport context */ }
    dossierHtml = dossier.renderDossierSectionHtml(auditRecord, {
      host: cleanHost,
      targetUrl,
      rankLabel,
      hasPassport,
      suppressServices: isPerfect,
    });
  } catch (_) {}

  let xrayHtml = '';
  let viralShareHtml = '';
  try {
    const zaic = require('./ai-certification-and-xray');
    xrayHtml = zaic.renderFourEngineXrayHtml(auditRecord, cleanHost);
    viralShareHtml = zaic.renderViralShareStripHtml({
      host: cleanHost,
      score: currentScoreNum,
      passedCount: Number(auditRecord.passedCount || 0),
      checksTotal: Number(auditRecord.checksTotal || 12),
      pageType: 'audit',
      ref: pageRef,
    });
  } catch (_) {}

  const bodyHtml = `
  <div class="card">
    <div class="muted" style="font-size:13px">${scanLabelHtml}</div>
    <h1>${esc(cleanHost)} — AI-Readiness &amp; Security Report</h1>
    <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:14px;margin:16px 0">
      <div>
        <div class="score-big">${Number(auditRecord.score || 0)}/100</div>
        <div class="muted">${Number(auditRecord.passedCount || 0)} of ${Number(auditRecord.checksTotal || 12)} live checks passed</div>
      </div>
      <div style="display:flex;gap:10px;flex-wrap:wrap">
        ${isPerfect
          ? `<a class="btn btn-green" href="${auditBtcUrl}">🛡️ Audit + Weekly Monitor · $49</a>`
          : `<a class="btn btn-green" href="${fixBtcUrl}">⚡ 5-File Fix Pack · ₿ $17.10 (-10%)</a>
        <a class="btn" href="${fixPaypalUrl}">PayPal ($19)</a>
        ${hasLlmsGap ? `<a class="btn btn-ghost" href="${expressBtcUrl}">Express /llms.txt ($8.10 BTC / $9)</a>` : ''}`}
        <a class="btn btn-ghost" href="/cert/${encodeURIComponent(cleanHost)}">🛡️ Ed25519 Certificate</a>
      </div>
    </div>
    ${xrayHtml}
    ${viralShareHtml}
    <h3>Detected Gaps &amp; Remediation Summary</h3>
    <ul>${gapsHtml}</ul>
    ${fixPreviewHtml}
    ${dossierHtml}
    ${monitorHtml}
    ${agencyUpsellHtml}
    ${teaserSnippet ? `<h3>🎁 Free Code Preview for ${esc(cleanHost)}</h3><pre>${esc(teaserSnippet)}</pre>` : ''}
    <h3>📣 Shareable 1200×630 PNG Social Scorecard (X / LinkedIn / Slack / Discord)</h3>
    <p><img src="${esc(ogCardUrl)}" alt="ZeusAI Social Scorecard for ${esc(cleanHost)}" style="width:100%;max-width:720px;border-radius:14px;border:1px solid rgba(138,92,255,.35)" /></p>
    <h3>Embed Live Score Badge</h3>
    <p><img src="${esc(badgeUrl)}" alt="ZeusAI AI-Readiness Badge for ${esc(cleanHost)}" /></p>
    <pre>${esc(badgeMd)}</pre>
    <form id="auditReferralForm" style="margin:16px 0;padding:16px;border-radius:14px;background:rgba(16,185,129,.08);border:1px solid rgba(16,185,129,.35)">
      <div style="font-weight:800;margin-bottom:8px;color:#6ee7b7">🤝 Earn 20% referral commission — mint your code (opt-in, no login)</div>
      <p class="muted" style="margin:0 0 10px;font-size:13.5px">Share this scorecard with your referral link: buyers get <b>10% off</b>, you earn <b>20% commission</b> on referred orders. BTC payouts are manual (pending ledger, owner sends BTC, txid stored) — terms at <a href="/referral">/referral</a>.</p>
      <div style="display:flex;gap:10px;flex-wrap:wrap">
        <input id="auditReferralEmail" type="email" required placeholder="your@email.com (for referral tracking &amp; payouts)" style="flex:1;min-width:220px;padding:10px 12px;border-radius:10px;border:1px solid rgba(148,163,184,.35);background:#090f20;color:#fff;font-size:14px" />
        <button id="auditReferralBtn" type="submit" class="btn btn-green">Mint Referral Code →</button>
      </div>
      <div id="auditReferralMsg" class="muted" style="margin-top:8px;font-size:13px"></div>
    </form>
    <script${nonce ? ` nonce="${esc(nonce)}"` : ''}>
    (function(){
      var f = document.getElementById('auditReferralForm');
      if (!f) return;
      f.addEventListener('submit', function(ev){
        ev.preventDefault();
        var em = String((document.getElementById('auditReferralEmail') || {}).value || '').trim();
        var msg = document.getElementById('auditReferralMsg');
        var btn = document.getElementById('auditReferralBtn');
        if (!em || !msg) return;
        if (btn) btn.disabled = true;
        msg.textContent = 'Minting your referral code…';
        fetch('/api/referral/code', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: em })
        }).then(function(r){ return r.json(); }).then(function(d){
          if (btn) btn.disabled = false;
          var code = d && (d.code || (d.referral && d.referral.code));
          if (!code) { msg.style.color = '#fda4af'; msg.textContent = 'Could not mint a code — check the email and retry.'; return; }
          var link = window.location.origin + '/flagship?ref=' + encodeURIComponent(code);
          msg.style.color = '#6ee7b7';
          msg.textContent = '✓ Your code: ' + code + ' (20% commission, buyer 10% off, manual BTC payout) — share link: ' + link;
        }).catch(function(){
          if (btn) btn.disabled = false;
          msg.style.color = '#fda4af';
          msg.textContent = 'Network error — no code was minted. Please retry.';
        });
      });
    })();
    </script>
    <form id="auditEmailForm" style="margin:16px 0;padding:16px;border-radius:14px;background:rgba(56,189,248,.08);border:1px solid rgba(56,189,248,.32)">
      <div style="font-weight:800;margin-bottom:8px;color:#7dd3fc">📩 Email Me This Full Report + Free Weekly Score-Drop Alerts for ${esc(cleanHost)} (Opt-In · 1-Click Unsubscribe)</div>
      <div style="display:flex;gap:10px;flex-wrap:wrap">
        <input id="auditEmailInp" type="email" required placeholder="founder@company.com" style="flex:1;min-width:220px;padding:10px 12px;border-radius:10px;border:1px solid rgba(148,163,184,.35);background:#090f20;color:#fff;font-size:14px" />
        <button id="auditEmailBtn" type="submit" class="btn">Send Tailored Report →</button>
      </div>
      <div id="auditEmailMsg" class="muted" style="margin-top:8px;font-size:13px"></div>
    </form>
    <script${nonce ? ` nonce="${esc(nonce)}"` : ''}>
    (function(){
      var f = document.getElementById('auditEmailForm');
      if (!f) return;
      f.addEventListener('submit', function(ev){
        ev.preventDefault();
        var em = String((document.getElementById('auditEmailInp') || {}).value || '').trim();
        var msg = document.getElementById('auditEmailMsg');
        var btn = document.getElementById('auditEmailBtn');
        if (!em || !msg) return;
        if (btn) btn.disabled = true;
        msg.textContent = 'Sending personalized report from no-reply@zeusai.pro…';
        fetch('/tools/email-report', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: em, host: ${JSON.stringify(cleanHost)}, consent: true })
        }).then(function(r){ return r.json(); }).then(function(d){
          if (btn) btn.disabled = false;
          msg.style.color = (d && d.ok) ? '#6ee7b7' : '#fda4af';
          msg.textContent = (d && d.ok) ? ('✓ Sent to ' + em + ' from no-reply@zeusai.pro! Check your inbox.') : ('Could not send (' + ((d && d.error) || 'retry') + ').');
        }).catch(function(){
          if (btn) btn.disabled = false;
          msg.style.color = '#fda4af';
          msg.textContent = 'Network error — please retry.';
        });
      });
    })();
    </script>
    <div style="margin-top:16px;display:flex;gap:10px;flex-wrap:wrap">
      <a class="btn btn-ghost" href="/tools/llms-txt-generator">⚡ Free /llms.txt Generator</a>
      <a class="btn btn-ghost" href="${vsZeusUrl}">⚔️ Head-to-Head Battle vs ZeusAI</a>
      <a class="btn btn-ghost" href="${duelUrl}">⚔️ Duel ${esc(cleanHost)} vs Your Site</a>
      <a class="btn btn-ghost" href="/index/ai-readiness">🌍 World AI-Readiness Index — see where ${esc(cleanHost)} ranks</a>
      <a class="btn btn-ghost" href="/hall-of-fame">🏆 Platinum Hall of Fame (90–100/100)</a>
      <a class="btn btn-ghost" href="/badges">🏅 Badge &amp; Embed Studio</a>
      <a class="btn btn-ghost" href="/cert/${encodeURIComponent(cleanHost)}">🛡️ AI-Readiness Certificate (Ed25519, 90 days)</a>
      <a class="btn btn-ghost" href="/score-drops">📉 Score Drop Feed</a>
      <a class="btn btn-ghost" href="/agency-leaderboard">🏆 Agency Leaderboard Widget</a>
      <a class="btn btn-ghost" href="/scan-my-competitor">⚔️ Scan My Competitor (free credit with paid audit)</a>
      <a class="btn btn-ghost" href="/partners">🤝 Partners Widget — Earn 20%</a>
      <a class="btn btn-ghost" href="/share">📣 Share Scorecard</a>
      <a class="btn btn-ghost" href="/referral">💸 Referral — Earn 20%</a>
      <a class="btn btn-ghost" href="/install/github-action">⚙️ Automate via GitHub Action</a>
    </div>
  </div>`;

  const auditUrl = `${DOMAIN}/audit/${encodeURIComponent(cleanHost)}`;
  const auditJsonLdList = [
    {
      '@context': 'https://schema.org',
      '@type': 'WebPage',
      name: `Does ${cleanHost} Have /llms.txt? AI-Readiness Score ${currentScoreNum}/100`,
      description: `Live 12-point AI-Search audit & 4-Engine X-Ray for ${cleanHost}: ${currentScoreNum}/100 (${Number(auditRecord.passedCount || 0)}/${Number(auditRecord.checksTotal || 12)} checks).`,
      url: auditUrl,
      dateModified: auditRecord.scannedAt || new Date().toISOString(),
      isPartOf: { '@type': 'WebSite', name: 'ZeusAI', url: `${DOMAIN}/` },
      publisher: {
      '@type': 'Organization',
      '@id': `${DOMAIN}/#organization`,
      name: 'ZeusAI',
      url: `${DOMAIN}/`,
    },
    },
    {
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Home', item: `${DOMAIN}/` },
        { '@type': 'ListItem', position: 2, name: 'AI-Readiness World Index', item: `${DOMAIN}/index/ai-readiness` },
        { '@type': 'ListItem', position: 3, name: `${cleanHost} Audit`, item: auditUrl },
      ],
    },
    {
      '@context': 'https://schema.org',
      '@type': 'FAQPage',
      mainEntity: [
        {
          '@type': 'Question',
          name: `Does ${cleanHost} pass AI-Search readiness for ChatGPT, Perplexity & Claude?`,
          acceptedAnswer: {
            '@type': 'Answer',
            text: `In live 12-point ZeusAI verification, ${cleanHost} scored ${currentScoreNum}/100 (${Number(auditRecord.passedCount || 0)} of ${Number(auditRecord.checksTotal || 12)} checks passed), measuring /llms.txt, AI crawler robots.txt rules, Schema.org JSON-LD, OpenGraph, HSTS, and CSP headers.`,
          },
        },
        {
          '@type': 'Question',
          name: `Where can I inspect the Ed25519 certificate for ${cleanHost}?`,
          acceptedAnswer: {
            '@type': 'Answer',
            text: `The cryptographically attested ZAIC/1.0 certificate and auto-updating SVG trust badge for ${cleanHost} are published at ${DOMAIN}/cert/${encodeURIComponent(cleanHost)}.`,
          },
        },
      ],
    },
  ];

  return {
    indexed: true,
    html: renderBaseLayout({
      title: `Does ${cleanHost} Have /llms.txt? AI-Readiness Score ${auditRecord.score}/100 (ChatGPT, Perplexity, Claude)`,
      description: `Live 12-point AI-Search audit & 4-Engine X-Ray for ${cleanHost}: ${auditRecord.score}/100 (${auditRecord.passedCount}/${auditRecord.checksTotal} checks). Inspect /llms.txt, AI crawler robots.txt, JSON-LD & Ed25519 certificate.`,
      canonicalPath: `/audit/${encodeURIComponent(cleanHost)}`,
      ogImage: ogCardUrl,
      robots: 'index, follow',
      jsonLdList: auditJsonLdList,
      bodyHtml,
      nonce,
    }),
  };
}

module.exports = {
  TOOL_CATALOG,
  getToolSlugs,
  renderToolPageHtml,
  renderPublicAuditReportHtml,
};
