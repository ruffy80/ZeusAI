// =====================================================================
// OWNERSHIP: Acest fișier este proprietatea exclusivă a lui Vladoi Ionut
// Email: vladoi_ionut@yahoo.com
// BTC Address: bc1q4f7e66z87mdfj56kz0dj5hvcnpmh0qh4wuv22e
// Module: High-Intent Free Interactive Tool Hub (/tools/*) & Persistent Public Audit Reports (/audit/:domain)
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

const TOOL_CATALOG = {
  'ai-readiness-audit': {
    slug: 'ai-readiness-audit',
    title: 'Free Website AI-Search, SEO & Security Audit (12-Point Live Scanner)',
    description: 'Run a free real-time 12-point scan of any website: SEO tags, /llms.txt, AI crawler robots.txt, Schema.org JSON-LD, OpenGraph, HSTS & CSP headers + get a free tailored code fix.',
    h1: 'Free Website AI-Search & Security Scanner',
    subtitle: 'Enter any public URL to inspect 12 live SEO, ChatGPT/Perplexity AI-readiness, and security signals in seconds — plus get an instant copy-paste fix for your exact domain.',
    mode: 'scanner',
    defaultPlan: 'instant-website-audit',
    faq: [
      ['What does the ZeusAI AI-Readiness Scanner check?', 'It performs a live HTTP fetch of your URL, /robots.txt, /llms.txt, and /sitemap.xml to verify 12 signals including SEO metadata, Schema.org JSON-LD, OpenGraph cards, AI bot access, HSTS, and CSP headers.'],
      ['Is the scan really free with no signup?', 'Yes. You get the full 12-point score, detected gaps, a free tailored code snippet, and a shareable report badge with zero account required.'],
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

function renderBaseLayout({ title, description, canonicalPath, bodyHtml, jsonLdList = [] }) {
  const canonicalUrl = `${DOMAIN}${canonicalPath}`;
  const ldScripts = jsonLdList
    .map((obj) => `<script type="application/ld+json">${JSON.stringify(obj)}</script>`)
    .join('\n');
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>${esc(title)} · ZeusAI</title>
  <meta name="description" content="${esc(description)}" />
  <link rel="canonical" href="${esc(canonicalUrl)}" />
  <meta property="og:title" content="${esc(title)} · ZeusAI" />
  <meta property="og:description" content="${esc(description)}" />
  <meta property="og:url" content="${esc(canonicalUrl)}" />
  <meta property="og:type" content="website" />
  ${ldScripts}
  <script>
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
    .score-big{font-size:42px;font-weight:900;line-height:1}.muted{color:var(--muted)}
  </style>
</head>
<body>
  <header>
    <a class="brand" href="/">⚡ ZeusAI</a>
    <nav class="nav">
      <a href="/tools/ai-readiness-audit">Free Tools</a>
      <a href="/pricing">Pricing</a>
      <a href="/services">Services</a>
      <a href="/enterprise">Enterprise</a>
      <a class="btn" style="padding:8px 14px;font-size:13px" href="/checkout/?plan=instant-website-audit">Get Full Fix Pack →</a>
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

function renderToolPageHtml(slug) {
  const tool = TOOL_CATALOG[String(slug || '').trim().toLowerCase()];
  if (!tool) return null;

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
        <label>Monthly Requests<input id="calcReqs" class="inp" type="number" value="250000" min="1000" step="1000" style="width:100%;margin-top:6px" /></label>
        <label>Avg Tokens / Request<input id="calcTok" class="inp" type="number" value="1200" min="100" step="100" style="width:100%;margin-top:6px" /></label>
        <label>Simple/Routine Share (%)<input id="calcSimple" class="inp" type="number" value="75" min="10" max="95" style="width:100%;margin-top:6px" /></label>
      </div>
      <div id="calcOut" class="grid" style="margin-top:20px"></div>
      <div style="margin-top:20px;display:flex;gap:10px;flex-wrap:wrap">
        <a class="btn btn-green" href="/checkout/?plan=instant-website-audit">Audit Your Site &amp; AI Stack ($49) →</a>
        <a class="btn btn-ghost" href="/tools/ai-readiness-audit">Run Free 12-Point AI-Readiness Scan</a>
      </div>
    </div>
    <script>
    (function(){
      function recalc(){
        var reqs = Math.max(1000, Number(document.getElementById('calcReqs').value || 0));
        var tok = Math.max(100, Number(document.getElementById('calcTok').value || 0));
        var simplePct = Math.min(95, Math.max(10, Number(document.getElementById('calcSimple').value || 75))) / 100;
        var mTokens = (reqs * tok) / 1e6;
        var frontierCost = mTokens * 10.0;
        var routedCost = (mTokens * simplePct * 0.35) + (mTokens * (1 - simplePct) * 10.0);
        var saved = Math.max(0, frontierCost - routedCost);
        var pct = frontierCost > 0 ? Math.round((saved / frontierCost) * 100) : 0;
        document.getElementById('calcOut').innerHTML =
          '<div class="card" style="margin:0"><div class="muted">Single Frontier Model / mo</div><div class="score-big">$' + frontierCost.toFixed(0) + '</div></div>' +
          '<div class="card" style="margin:0"><div class="muted">Routed Multi-LLM / mo</div><div class="score-big" style="color:#6ee7b7">$' + routedCost.toFixed(0) + '</div></div>' +
          '<div class="card" style="margin:0"><div class="muted">Estimated Monthly Savings</div><div class="score-big" style="color:#7dd3fc">$' + saved.toFixed(0) + ' (' + pct + '%)</div></div>';
      }
      ['calcReqs','calcTok','calcSimple'].forEach(function(id){ document.getElementById(id).addEventListener('input', recalc); });
      recalc();
    })();
    </script>`;
  } else {
    interactiveHtml = `
    <div class="card">
      <h1>${esc(tool.h1)}</h1>
      <p class="sub">${esc(tool.subtitle)}</p>
      <form id="toolScanForm" class="row">
        <input id="toolUrl" class="inp" type="url" required placeholder="https://your-website.com" />
        <button class="btn" type="submit">Scan Live Now →</button>
      </form>
      <div id="toolStatus" class="muted" style="margin-top:12px;font-size:14px"></div>
      <div id="toolResult" style="display:none;margin-top:18px"></div>
    </div>
    <script>
    (function(){
      var form = document.getElementById('toolScanForm');
      var inp = document.getElementById('toolUrl');
      var st = document.getElementById('toolStatus');
      var out = document.getElementById('toolResult');
      function escH(s){ return String(s==null?'':s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;'); }
      form.addEventListener('submit', function(ev){
        ev.preventDefault();
        var u = (inp.value || '').trim();
        if (!u) return;
        if (!/^https?:\\/\\//i.test(u)) u = 'https://' + u;
        st.textContent = 'Running live 12-point scan on ' + u + ' (HTML + /robots.txt + /llms.txt + /sitemap.xml + security headers)…';
        out.style.display = 'none';
        fetch('/api/magnet/instant-audit-teaser', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ url: u })
        }).then(function(r){ return r.json(); }).then(function(d){
          if (!d || !d.ok) {
            st.textContent = 'Could not scan that URL (' + escH(d && d.error || 'unreachable') + '). Enter a public https:// domain.';
            return;
          }
          st.textContent = d.proofSummary || 'Scan complete.';
          var checksHtml = (d.checks || []).map(function(c){
            return '<div style="padding:10px 12px;border-radius:10px;background:#0e0d1d;border:1px solid rgba(255,255,255,.08)">'
              + '<span class="pill ' + (c.pass ? 'pass' : 'fail') + '">' + (c.pass ? 'PASS' : 'GAP') + '</span> '
              + '<strong>' + escH(c.label) + '</strong>'
              + (c.pass ? '' : '<div class="muted" style="font-size:12.5px;margin-top:4px">' + escH(c.fix) + '</div>')
              + '</div>';
          }).join('');
          var packList = (d.deployableFixPackIncluded || []).map(function(item){ return '<li>' + escH(item) + '</li>'; }).join('');
          var directCo = '/checkout/?plan=${esc(tool.defaultPlan)}&url=' + encodeURIComponent(d.url);
          var bundleCo = '/checkout/?plan=instant-website-audit&add=instant-seo-content-pack&url=' + encodeURIComponent(d.url);
          out.innerHTML =
            '<div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px;padding:16px;border-radius:12px;background:rgba(138,92,255,.12);border:1px solid rgba(138,92,255,.35)">'
            + '<div><div class="muted">Live AI-Search &amp; Security Score for ' + escH(d.host) + '</div><div class="score-big">' + d.liveScore + '/100 <span style="font-size:16px;color:#a9b4d4">(' + d.checksPassed + '/' + d.checksTotal + ' passed)</span></div></div>'
            + '<div style="display:flex;gap:8px;flex-wrap:wrap">'
            + '<a class="btn btn-green" href="' + directCo + '">Unlock Full Deployable Fix Pack ($49) →</a>'
            + '<a class="btn" href="' + bundleCo + '">Audit + SEO Pack (-15% Bundle) →</a>'
            + '</div></div>'
            + '<div class="grid">' + checksHtml + '</div>'
            + '<div style="margin-top:18px"><h3>🎁 Free Instant Tailored Fix for ' + escH(d.host) + '</h3><pre>' + escH(d.freeTailoredFix || '') + '</pre></div>'
            + '<div style="margin-top:14px"><h3>📦 Full Deployable Fix Pack Included at Checkout</h3><ul class="muted">' + packList + '</ul></div>'
            + '<div style="margin-top:14px;display:flex;gap:12px;flex-wrap:wrap;align-items:center">'
            + '<a class="btn btn-ghost" href="' + escH(d.shareableReportUrl) + '">Open Permanent Shareable Report →</a>'
            + '<span class="muted" style="font-size:12.5px">Badge Markdown: <code>' + escH(d.badgeMarkdown || '') + '</code></span>'
            + '</div>';
          out.style.display = 'block';
        }).catch(function(){ st.textContent = 'Network error — please retry.'; });
      });
    })();
    </script>`;
  }

  const bodyHtml = `${interactiveHtml}
  <div class="card">
    <h2 style="margin-top:0">Frequently Asked Questions</h2>
    ${faqHtml}
  </div>`;

  return renderBaseLayout({
    title: tool.title,
    description: tool.description,
    canonicalPath: `/tools/${tool.slug}`,
    bodyHtml,
    jsonLdList: [appSchema, faqSchema],
  });
}

function renderPublicAuditReportHtml(rawDomain, auditRecord) {
  const cleanHost = String(rawDomain || '').trim().toLowerCase().replace(/^https?:\/\//, '').split('/')[0].replace(/[^a-z0-9.-]/g, '');
  if (!cleanHost) return null;

  if (!auditRecord) {
    const bodyHtml = `
    <div class="card">
      <h1>Live AI-Search &amp; Security Audit for ${esc(cleanHost)}</h1>
      <p class="sub">No cached scan found yet for <strong>${esc(cleanHost)}</strong>. Run a live 12-point scan now to generate your permanent report &amp; free code fix.</p>
      <a class="btn" href="/tools/ai-readiness-audit">Run Live Scan Now →</a>
    </div>`;
    return {
      indexed: false,
      html: renderBaseLayout({
        title: `AI-Readiness Audit for ${cleanHost}`,
        description: `Run a live 12-point AI-Search, SEO, and Security audit for ${cleanHost}.`,
        canonicalPath: `/audit/${encodeURIComponent(cleanHost)}`,
        bodyHtml,
      }),
    };
  }

  const gapsHtml = (auditRecord.detectedGaps || []).length
    ? (auditRecord.detectedGaps || []).map((g) => `<li><strong>${esc(g.issue)}</strong>: ${esc(g.remediation)}</li>`).join('')
    : '<li>All 12 baseline AI-Search &amp; Security checks passed!</li>';
  const targetUrl = auditRecord.url || `https://${cleanHost}`;
  const checkoutUrl = `/checkout/?plan=instant-website-audit&url=${encodeURIComponent(targetUrl)}`;
  const bundleUrl = `/checkout/?plan=instant-website-audit&add=instant-seo-content-pack&url=${encodeURIComponent(targetUrl)}`;
  const badgeUrl = `${DOMAIN}/api/magnet/badge?domain=${encodeURIComponent(cleanHost)}`;
  const badgeMd = `[![ZeusAI AI-Readiness ${auditRecord.score}/100](${badgeUrl})](${DOMAIN}/audit/${encodeURIComponent(cleanHost)})`;

  const bodyHtml = `
  <div class="card">
    <div class="muted" style="font-size:13px">Verified Live Scan · ${esc(auditRecord.scannedAt)}</div>
    <h1>${esc(cleanHost)} — AI-Readiness &amp; Security Report</h1>
    <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:14px;margin:16px 0">
      <div>
        <div class="score-big">${Number(auditRecord.score || 0)}/100</div>
        <div class="muted">${Number(auditRecord.passedCount || 0)} of ${Number(auditRecord.checksTotal || 12)} live checks passed</div>
      </div>
      <div style="display:flex;gap:10px;flex-wrap:wrap">
        <a class="btn btn-green" href="${checkoutUrl}">Download Full Deployable Fix Pack ($49) →</a>
        <a class="btn" href="${bundleUrl}">Audit + SEO Pack (-15% Bundle) →</a>
      </div>
    </div>
    <h3>Detected Gaps &amp; Actionable Fixes</h3>
    <ul>${gapsHtml}</ul>
    ${auditRecord.freeTailoredFix ? `<h3>🎁 Free Tailored Code Fix for ${esc(cleanHost)}</h3><pre>${esc(auditRecord.freeTailoredFix)}</pre>` : ''}
    <h3>Embed Live Score Badge</h3>
    <p><img src="${esc(badgeUrl)}" alt="ZeusAI AI-Readiness Badge for ${esc(cleanHost)}" /></p>
    <pre>${esc(badgeMd)}</pre>
    <div style="margin-top:16px"><a class="btn btn-ghost" href="/tools/ai-readiness-audit">Scan Another Domain →</a></div>
  </div>`;

  return {
    indexed: true,
    html: renderBaseLayout({
      title: `${cleanHost} AI-Readiness & Security Audit (${auditRecord.score}/100)`,
      description: `Live 12-point AI-Search, SEO, /llms.txt, robots.txt & Security scorecard for ${cleanHost}: ${auditRecord.score}/100.`,
      canonicalPath: `/audit/${encodeURIComponent(cleanHost)}`,
      bodyHtml,
    }),
  };
}

module.exports = {
  TOOL_CATALOG,
  getToolSlugs,
  renderToolPageHtml,
  renderPublicAuditReportHtml,
};
