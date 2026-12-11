// =====================================================================
// OWNERSHIP: Acest fișier este proprietatea exclusivă a lui Vladoi Ionut
// Email: vladoi_ionut@yahoo.com
// BTC Address: bc1q4f7e66z87mdfj56kz0dj5hvcnpmh0qh4wuv22e
// Module: Free Instant /llms.txt & AI-Crawler Config Generator
// Route: /tools/llms-txt-generator + POST /api/tools/llms-txt-generate
// =====================================================================
'use strict';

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

function decodeHtmlEntities(s) {
  return String(s == null ? '' : s)
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&nbsp;/gi, ' ')
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCharCode(parseInt(h, 16)));
}

function stripTags(html) {
  return decodeHtmlEntities(
    String(html || '')
      .replace(/<script[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<[^>]+>/g, ' ')
  )
    .replace(/\s+/g, ' ')
    .trim();
}

function validatePublicUrl(rawUrl) {
  let s = String(rawUrl || '').trim();
  if (!s || s.length > 2048) return { ok: false, error: 'invalid_public_url' };
  if (!/^https?:\/\//i.test(s)) s = `https://${s}`;
  let u;
  try {
    u = new URL(s);
  } catch (_) {
    return { ok: false, error: 'invalid_public_url' };
  }
  if (u.protocol !== 'https:' && u.protocol !== 'http:') {
    return { ok: false, error: 'invalid_scheme' };
  }
  if (u.username || u.password) return { ok: false, error: 'credentials_not_allowed' };
  if (u.port && u.port !== '80' && u.port !== '443') return { ok: false, error: 'non_standard_port_blocked' };
  const host = String(u.hostname || '').toLowerCase().replace(/\.+$/, '');
  if (!host || host.length < 4 || host.length > 253) return { ok: false, error: 'invalid_host' };
  if (host.includes(':') || /^\d+\.\d+\.\d+\.\d+$/.test(host)) {
    return { ok: false, error: 'ip_literal_blocked' };
  }
  if (
    host === 'localhost'
    || host.endsWith('.localhost')
    || host.endsWith('.local')
    || host.endsWith('.internal')
    || host.endsWith('.lan')
    || host.endsWith('.home')
    || !/\.[a-z]{2,24}$/.test(host)
    || !/^[a-z0-9.-]+$/.test(host)
    || host.startsWith('.')
    || host.includes('..')
  ) {
    return { ok: false, error: 'private_host_blocked' };
  }
  return { ok: true, url: u.toString(), host };
}

async function generateLlmsTxtForUrl(rawUrl) {
  const validated = validatePublicUrl(rawUrl);
  if (!validated || !validated.ok) {
    return { ok: false, error: (validated && validated.error) || 'invalid_public_url' };
  }
  const urlObj = new URL(validated.url);
  const origin = `${urlObj.protocol}//${urlObj.host}`;
  const host = urlObj.host.toLowerCase();
  const started = Date.now();

  let html = '';
  let status = 0;
  let existingLlms = false;
  try {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 7000);
    const res = await fetch(validated.url, {
      redirect: 'follow',
      signal: ctrl.signal,
      headers: { 'User-Agent': 'ZeusAI-LlmsTxtGenerator/1.0 (+https://zeusai.pro/tools/llms-txt-generator)' },
    });
    clearTimeout(t);
    status = res.status;
    html = (await res.text()).slice(0, 120000);
  } catch (err) {
    return { ok: false, error: 'fetch_failed', detail: String((err && err.message) || err).slice(0, 120) };
  }

  try {
    const c2 = new AbortController();
    const t2 = setTimeout(() => c2.abort(), 3000);
    const r2 = await fetch(`${origin}/llms.txt`, { method: 'HEAD', signal: c2.signal });
    clearTimeout(t2);
    existingLlms = r2.ok;
  } catch (_) {}

  const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const descMatch = html.match(/<meta[^>]+name=["']description["'][^>]+content=["']([^"']+)["']/i)
    || html.match(/<meta[^>]+content=["']([^"']+)["'][^>]+name=["']description["']/i);
  const h1Match = html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i);

  const siteTitle = (titleMatch ? stripTags(titleMatch[1]) : host).slice(0, 90) || host;
  const siteDesc = (descMatch ? stripTags(descMatch[1]) : (h1Match ? stripTags(h1Match[1]) : `Official website and documentation for ${host}.`)).slice(0, 220);

  // Extract up to 12 clean same-origin navigation links
  const seen = new Set(['/', '']);
  const links = [];
  const aRe = /<a\b[^>]*href=["']([^"'#]+)["'][^>]*>([\s\S]*?)<\/a>/gi;
  let m;
  while ((m = aRe.exec(html)) && links.length < 12) {
    const hrefRaw = String(m[1] || '').trim();
    const label = stripTags(m[2]).slice(0, 64);
    if (!hrefRaw || !label || label.length < 2) continue;
    if (/^(mailto:|tel:|javascript:)/i.test(hrefRaw)) continue;
    try {
      const resolved = new URL(hrefRaw, origin);
      if (resolved.host.toLowerCase() !== host) continue;
      const p = resolved.pathname.replace(/\/+$/, '') || '/';
      if (seen.has(p) || /\.(png|jpg|jpeg|svg|ico|css|js|pdf|zip)$/i.test(p)) continue;
      seen.add(p);
      links.push({ url: `${origin}${p}`, label });
    } catch (_) {}
  }

  const coreLines = links.length
    ? links.slice(0, 8).map((l) => `- [${l.label}](${l.url})`)
    : [`- [Homepage](${origin}/)`, `- [Sitemap](${origin}/sitemap.xml)`];

  const fullLlmsTxt = [
    `# ${siteTitle}`,
    '',
    `> ${siteDesc}`,
    '',
    '## Core Pages',
    ...coreLines,
    '',
    '## Crawling & Citation Policy',
    `- Canonical Origin: ${origin}`,
    `- Sitemap: ${origin}/sitemap.xml`,
    '- AI Search Bots Allowed: OAI-SearchBot, GPTBot, PerplexityBot, ClaudeBot, Google-Extended',
    '',
    `## Generated by ZeusAI (https://zeusai.pro/tools/llms-txt-generator)`,
  ].join('\n');

  const previewLines = fullLlmsTxt.split('\n').slice(0, 8).join('\n')
    + '\n\n# ... Unlock full multi-file Fix Pack (complete llms.txt + robots.txt + Schema JSON-LD + HSTS/CSP + GitHub Action) — $19 ($17.10 BTC -10%)';

  const robotsSnippet = [
    '# AI Search Engine Allow Block (ChatGPT, Perplexity, Claude, Gemini)',
    'User-agent: OAI-SearchBot',
    'Allow: /',
    '',
    'User-agent: GPTBot',
    'Allow: /',
    '',
    'User-agent: PerplexityBot',
    'Allow: /',
    '',
    'User-agent: ClaudeBot',
    'Allow: /',
    '',
    `Sitemap: ${origin}/sitemap.xml`,
  ].join('\n');

  return {
    ok: true,
    host,
    url: validated.url,
    httpStatus: status,
    latencyMs: Date.now() - started,
    existingLlmsTxt: existingLlms,
    extractedLinksCount: links.length,
    siteTitle,
    siteDesc,
    previewLlmsTxt: previewLines,
    robotsSnippet,
    fullLineCount: fullLlmsTxt.split('\n').length,
    fixPackCheckout: {
      serviceId: 'unicorn:ai-fix-pack',
      priceUsd: 19,
      btcPriceUsd: 17.1,
      btcUrl: `/checkout/?plan=unicorn%3Aai-fix-pack&url=${encodeURIComponent(validated.url)}&rail=btc`,
      paypalUrl: `/checkout/?plan=unicorn%3Aai-fix-pack&url=${encodeURIComponent(validated.url)}&rail=paypal&go=1`,
      cardUrl: `/checkout/?plan=unicorn%3Aai-fix-pack&url=${encodeURIComponent(validated.url)}&rail=card&go=1`,
      nowpaymentsUrl: `/checkout/?plan=unicorn%3Aai-fix-pack&url=${encodeURIComponent(validated.url)}&rail=nowpayments&go=1`,
    },
    auditUrl: `/audit/${encodeURIComponent(host)}`,
  };
}

function renderLlmsTxtGeneratorHtml(nonce = '') {
  const N = nonce ? ` nonce="${esc(nonce)}"` : '';
  const appSchema = {
    '@context': 'https://schema.org',
    '@type': 'SoftwareApplication',
    name: 'ZeusAI Free /llms.txt & AI-Crawler Config Generator',
    applicationCategory: 'DeveloperApplication',
    operatingSystem: 'Web',
    url: `${DOMAIN}/tools/llms-txt-generator`,
    offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
  };
  const faqSchema = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: [
      {
        '@type': 'Question',
        name: 'What is /llms.txt and why do ChatGPT, Perplexity, and Claude read it?',
        acceptedAnswer: {
          '@type': 'Answer',
          text: '/llms.txt is a structured Markdown index placed at your domain root that helps AI search engines and LLM agents accurately understand, cite, and link your most important pages without HTML noise.',
        },
      },
      {
        '@type': 'Question',
        name: 'Is the ZeusAI /llms.txt Generator free?',
        acceptedAnswer: {
          '@type': 'Answer',
          text: 'Yes. Scanning your site and generating your live /llms.txt preview and AI-crawler robots.txt snippet is 100% free with zero signup. You can optionally unlock the complete multi-file Drop-In Fix Pack (llms.txt + robots.txt + JSON-LD + Security Headers + GitHub Action) for $19 ($17.10 in Bitcoin).',
        },
      },
    ],
  };

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8"/>
<meta name="viewport" content="width=device-width,initial-scale=1"/>
<meta name="business-profile-verification" content="493GEy6S9jOZHkTSGs_BdiVZD4I2mRoJYKfe7lHH97o"/>
<link rel="me" href="https://mastodon.social/@zeusai"/>
<title>Free /llms.txt Generator &amp; AI-Search Config Builder | ZeusAI</title>
<meta name="description" content="Generate a spec-compliant /llms.txt file and AI-crawler robots.txt rules for ChatGPT, Perplexity, Claude, and Gemini from any live website in 1 second — free, zero signup."/>
<meta name="robots" content="index, follow"/>
<link rel="canonical" href="${esc(DOMAIN)}/tools/llms-txt-generator"/>
<meta property="og:type" content="website"/>
<meta property="og:title" content="Free /llms.txt Generator — Make Your Website Visible to ChatGPT, Claude &amp; Perplexity"/>
<meta property="og:description" content="Enter any URL to auto-generate a spec-compliant /llms.txt and AI-crawler robots.txt block in 1 second. Zero signup."/>
<meta property="og:url" content="${esc(DOMAIN)}/tools/llms-txt-generator"/>
<meta property="og:image" content="${esc(DOMAIN)}/og/default.png"/>
<meta name="twitter:card" content="summary_large_image"/>
<meta name="twitter:image" content="${esc(DOMAIN)}/og/default.png"/>
<script type="application/ld+json"${N}>${JSON.stringify(appSchema).replace(/</g, '\\u003c')}</script>
<script type="application/ld+json"${N}>${JSON.stringify(faqSchema).replace(/</g, '\\u003c')}</script>
<style${N}>
:root{--bg:#060612;--card:#101024;--line:rgba(138,92,255,.32);--ink:#eef2ff;--muted:#a8b3d1;--acc:#00ffa3;--blue:#38bdf8;--gold:#ffd166}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--ink);font:15.5px/1.6 system-ui,-apple-system,Segoe UI,Roboto,sans-serif}
a{color:#7dd3fc;text-decoration:none}a:hover{text-decoration:underline}
header{max-width:1080px;margin:0 auto;padding:16px 20px;display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px;border-bottom:1px solid rgba(255,255,255,.08)}
.nav{display:flex;gap:14px;flex-wrap:wrap;font-size:13.5px}
main{max-width:980px;margin:0 auto;padding:30px 20px 64px}
.card{background:var(--card);border:1px solid var(--line);border-radius:16px;padding:24px;margin-bottom:20px}
.pill{display:inline-block;padding:4px 10px;border-radius:999px;font-size:12px;font-weight:700;background:rgba(0,255,163,.12);color:var(--acc);border:1px solid rgba(0,255,163,.35)}
h1{font-size:clamp(28px,4.5vw,42px);line-height:1.15;margin:12px 0}
.row{display:flex;gap:10px;flex-wrap:wrap}
.inp{flex:1;min-width:240px;padding:13px 15px;border-radius:11px;border:1px solid rgba(255,255,255,.18);background:#080818;color:#fff;font-size:15px}
.btn{display:inline-flex;align-items:center;justify-content:center;padding:12px 18px;border-radius:11px;font-weight:700;font-size:14px;border:0;cursor:pointer;text-decoration:none}
.btn-acc{background:linear-gradient(135deg,#00ffa3,#38bdf8);color:#041018}
.btn-pp{background:#0070ba;color:#fff}
.btn-card{background:#1f8f4e;color:#fff}
.btn-ghost{background:rgba(255,255,255,.07);color:#eef2ff;border:1px solid rgba(255,255,255,.16)}
pre{background:#050510;border:1px solid rgba(255,255,255,.12);border-radius:12px;padding:14px;overflow-x:auto;font:13px/1.55 ui-monospace,SFMono-Regular,Menlo,monospace;color:#dbeafe;white-space:pre-wrap}
footer{max-width:1080px;margin:24px auto 0;padding:20px;border-top:1px solid rgba(255,255,255,.08);display:flex;justify-content:space-between;flex-wrap:wrap;gap:12px;color:var(--muted);font-size:13px}
</style>
</head>
<body>
<header>
  <a href="/" style="font-weight:800;font-size:18px;color:#fff">⚡ ZeusAI</a>
  <nav class="nav">
    <a href="/flagship" style="color:#ffd166;font-weight:700">⭐ Flagship</a>
    <a href="/tools/ai-readiness-audit">12-Point Audit</a>
    <a href="/tools/llms-txt-generator" style="color:#00ffa3;font-weight:700">/llms.txt Generator</a>
    <a href="/tools/robots-txt-checker">Robots Checker</a>
    <a href="/tools/llm-cost-calculator">LLM Cost Calc</a>
    <a href="/index/ai-readiness">World AI Index</a>
    <a href="/install/mcp">27 MCP Tools</a>
  </nav>
</header>
<main>
  <section class="card">
    <span class="pill">⚡ FREE · ZERO SIGNUP · LIVE HTML EXTRACTION</span>
    <h1>Free <code>/llms.txt</code> &amp; AI-Crawler Config Generator</h1>
    <p style="color:var(--muted);margin:0 0 18px">Enter any public website URL. ZeusAI scans your live pages in under a second and builds a clean, spec-compliant <code>/llms.txt</code> + <code>robots.txt</code> allow block for ChatGPT, Perplexity, Claude, and Gemini.</p>
    <form id="llmsGenForm" class="row">
      <input id="llmsGenUrl" class="inp" type="text" required placeholder="https://yourcompany.com" aria-label="Website URL to generate llms.txt"/>
      <button id="llmsGenBtn" class="btn btn-acc" type="submit">Generate /llms.txt Live →</button>
    </form>
    <div id="llmsGenOut" style="margin-top:20px"></div>
  </section>

  <section class="card">
    <h2 style="margin:0 0 10px;font-size:20px">Need the Complete Drop-In AI-Readiness Fix Pack? ($19 · $17.10 BTC -10%)</h2>
    <p style="color:var(--muted);margin:0 0 14px">Get all 5 production files tailored to your exact domain in one instant download: complete <code>llms.txt</code>, <code>robots.txt</code> AI-bot allow block, Organization + FAQ <code>schema.jsonld</code>, Nginx/Cloudflare/Vercel HSTS+CSP security headers, and a ready-to-commit GitHub Action CI quality gate.</p>
    <div class="row">
      <a class="btn btn-acc" href="/checkout/?plan=unicorn%3Aai-fix-pack&amp;rail=btc">₿ Instant Fix Pack — $17.10 BTC (-10%) →</a>
      <a class="btn btn-pp" href="/checkout/?plan=unicorn%3Aai-fix-pack&amp;rail=paypal&amp;go=1">PayPal ($19) →</a>
      <a class="btn btn-card" href="/checkout/?plan=unicorn%3Aai-fix-pack&amp;rail=card&amp;go=1">💳 Debit / Credit Card ($19) →</a>
      <a class="btn btn-ghost" href="/tools/ai-readiness-audit">Run Full 12-Point Scan First</a>
    </div>
  </section>
</main>
<footer>
  <div>⚡ <strong>ZeusAI Sovereign Developer Tools</strong> · Ed25519 Signed Delivery</div>
  <div style="display:flex;gap:14px;flex-wrap:wrap">
    <a href="/">Home</a>
    <a href="/flagship">Flagship</a>
    <a href="/index/ai-readiness">World AI Index</a>
    <a href="/install/mcp">MCP Server</a>
    <a href="/services">Marketplace</a>
  </div>
</footer>
<script${N}>
(function(){
  if (window.trustedTypes && typeof window.trustedTypes.createPolicy === 'function' && !window.trustedTypes.defaultPolicy) {
    try { window.trustedTypes.createPolicy('default', { createHTML: function(s){ return String(s==null?'':s); }, createScriptURL: function(s){ return String(s==null?'':s); }, createScript: function(s){ return String(s==null?'':s); } }); } catch(_){}
  }
  var escH = function(s){ return String(s==null?'':s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;'); };
  var copyWithFeedback = function(text, el){
    try { if (navigator.clipboard) navigator.clipboard.writeText(String(text || '')); } catch(_){}
    if (el) { var prev = el.textContent; el.textContent = 'Copied! ✓'; setTimeout(function(){ el.textContent = prev; }, 1800); }
  };
  var form = document.getElementById('llmsGenForm');
  var inp = document.getElementById('llmsGenUrl');
  var btn = document.getElementById('llmsGenBtn');
  var out = document.getElementById('llmsGenOut');
  if (!form || !inp || !out) return;
  form.addEventListener('submit', function(ev){
    ev.preventDefault();
    var u = String(inp.value || '').trim();
    if (!u) return;
    if (!/^https?:\\/\\//i.test(u)) u = 'https://' + u;
    if (btn) btn.disabled = true;
    out.innerHTML = '<div style="color:#7dd3fc">⚡ Scanning live HTML &amp; extracting structure for <strong>' + escH(u) + '</strong>…</div>';
    fetch('/tools/llms-txt-generate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url: u })
    }).then(function(r){ return r.json(); }).then(function(d){
      if (btn) btn.disabled = false;
      if (!d || !d.ok) {
        out.innerHTML = '<div style="color:#fda4af">Could not scan URL (' + escH((d && d.error) || 'unreachable') + '). Try a public https:// domain.</div>';
        return;
      }
      var fp = d.fixPackCheckout || {};
      out.innerHTML = '<div style="margin-bottom:12px"><span class="pill">✓ Generated in ' + escH(String(d.latencyMs)) + 'ms · ' + escH(String(d.extractedLinksCount)) + ' pages extracted</span> '
        + (d.existingLlmsTxt ? '<span class="pill" style="background:rgba(56,189,248,.15);color:#7dd3fc">Existing /llms.txt detected</span>' : '<span class="pill" style="background:rgba(255,209,102,.15);color:#ffd166">No /llms.txt on site yet!</span>')
        + '</div>'
        + '<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin:10px 0 6px"><h3 style="margin:0">1. Generated <code>/llms.txt</code> Preview (' + escH(d.host) + ')</h3><button type="button" class="btn btn-ghost" id="copyLlmsBtn" style="padding:6px 12px;font-size:12px">📋 Copy /llms.txt</button></div>'
        + '<pre id="llmsPreviewPre">' + escH(d.previewLlmsTxt) + '</pre>'
        + '<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin:14px 0 6px"><h3 style="margin:0">2. AI-Crawler <code>robots.txt</code> Snippet</h3><button type="button" class="btn btn-ghost" id="copyRobotsBtn" style="padding:6px 12px;font-size:12px">📋 Copy robots.txt</button></div>'
        + '<pre id="robotsSnippetPre">' + escH(d.robotsSnippet) + '</pre>'
        + '<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin:14px 0 6px"><h3 style="margin:0">3. Embed Live GitHub README Score Badge (Free)</h3><button type="button" class="btn btn-ghost" id="copyBadgeBtn" style="padding:6px 12px;font-size:12px">📋 Copy Badge Markdown</button></div>'
        + '<p style="margin:6px 0"><img src="/badge/' + encodeURIComponent(d.host) + '.svg" alt="ZeusAI AI-Readiness Badge for ' + escH(d.host) + '" /></p>'
        + '<pre id="badgeMdPre">[![ZeusAI AI-Readiness](https://zeusai.pro/badge/' + encodeURIComponent(d.host) + '.svg)](https://zeusai.pro/audit/' + encodeURIComponent(d.host) + ')</pre>'
        + '<form id="llmsEmailReportForm" style="margin:14px 0;padding:14px;border-radius:12px;background:rgba(56,189,248,.08);border:1px solid rgba(56,189,248,.32)">'
        + '<div style="font-weight:700;margin-bottom:8px;color:#7dd3fc">📩 Email Me Full Diagnostic Report &amp; Fix Plan for ' + escH(d.host) + ' (Free · Opt-In)</div>'
        + '<div class="row"><input id="llmsReportEmail" class="inp" type="email" required placeholder="founder@company.com" /><button class="btn btn-pp" type="submit" id="llmsReportBtn">Send My Report →</button></div>'
        + '<div id="llmsReportMsg" style="margin-top:8px;font-size:13px;color:#93a8cf"></div></form>'
        + '<div style="margin-top:16px;padding:16px;border-radius:12px;background:rgba(0,255,163,.08);border:1px solid rgba(0,255,163,.35)">'
        + '<div style="font-weight:800;margin-bottom:8px;color:#00ffa3">⚡ Unlock Complete 5-File Production Fix Pack for ' + escH(d.host) + ' ($19 · $17.10 BTC -10%)</div>'
        + '<div class="row">'
        + '<a class="btn btn-acc" href="' + escH(fp.btcUrl || '/checkout/?plan=unicorn%3Aai-fix-pack&rail=btc') + '">₿ Pay with BTC ($17.10) →</a>'
        + '<a class="btn btn-pp" href="' + escH(fp.paypalUrl || '/checkout/?plan=unicorn%3Aai-fix-pack&rail=paypal&go=1') + '">PayPal ($19) →</a>'
        + '<a class="btn btn-card" href="' + escH(fp.cardUrl || '/checkout/?plan=unicorn%3Aai-fix-pack&rail=card&go=1') + '">💳 Card ($19) →</a>'
        + '<a class="btn btn-ghost" href="' + escH(d.auditUrl || '/tools/ai-readiness-audit') + '">Open Full 12-Point Scorecard →</a>'
        + '</div></div>';
      var bCopy1 = document.getElementById('copyLlmsBtn');
      if (bCopy1) bCopy1.addEventListener('click', function(){ copyWithFeedback(d.previewLlmsTxt || '', bCopy1); });
      var bCopy2 = document.getElementById('copyRobotsBtn');
      if (bCopy2) bCopy2.addEventListener('click', function(){ copyWithFeedback(d.robotsSnippet || '', bCopy2); });
      var bCopy3 = document.getElementById('copyBadgeBtn');
      var badgePre = document.getElementById('badgeMdPre');
      if (bCopy3 && badgePre) bCopy3.addEventListener('click', function(){ copyWithFeedback(badgePre.textContent || '', bCopy3); });
      var ef = document.getElementById('llmsEmailReportForm');
      if (ef) {
        ef.addEventListener('submit', function(e2){
          e2.preventDefault();
          var em = String((document.getElementById('llmsReportEmail') || {}).value || '').trim();
          var msg = document.getElementById('llmsReportMsg');
          var b2 = document.getElementById('llmsReportBtn');
          if (!em || !msg) return;
          if (b2) b2.disabled = true;
          msg.textContent = 'Sending personalized report from no-reply@zeusai.pro…';
          fetch('/tools/email-report', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ email: em, host: d.host, consent: true })
          }).then(function(r2){ return r2.json(); }).then(function(res2){
            if (b2) b2.disabled = false;
            msg.style.color = (res2 && res2.ok) ? '#00ffa3' : '#fda4af';
            msg.textContent = (res2 && res2.ok) ? ('✓ Sent to ' + em + ' from no-reply@zeusai.pro! Check your inbox.') : ('Could not send (' + ((res2 && res2.error) || 'retry') + ').');
          }).catch(function(){
            if (b2) b2.disabled = false;
            msg.style.color = '#fda4af';
            msg.textContent = 'Network error — please retry.';
          });
        });
      }
    }).catch(function(){
      if (btn) btn.disabled = false;
      out.innerHTML = '<div style="color:#fda4af">Network error — please retry.</div>';
    });
  });
})();
</script>
</body>
</html>`;
}

module.exports = {
  generateLlmsTxtForUrl,
  renderLlmsTxtGeneratorHtml,
};
