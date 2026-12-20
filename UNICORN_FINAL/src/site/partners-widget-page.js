// =====================================================================
// OWNERSHIP: Acest fișier este proprietatea exclusivă a lui Vladoi Ionut
// Email: vladoi_ionut@yahoo.com
// BTC Address: bc1q4f7e66z87mdfj56kz0dj5hvcnpmh0qh4wuv22e
// Module: Embeddable Interactive AI-Readiness Widget (/embed/ai-checker.js)
//         & Partner Viral Distribution Hub (/partners)
// Turns any SEO agency, tech blog, or AI newsletter into a 24/7 live
// acquisition channel powered by ZeusAI with automatic partner attribution.
// =====================================================================
'use strict';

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

/**
 * Zero-dependency Shadow-DOM interactive AI-Readiness Checker Widget.
 * Usage on any external website:
 *   <script src="https://zeusai.pro/embed/ai-checker.js" data-ref="YOUR_CODE"></script>
 */
function buildEmbedAiCheckerJs() {
  return `(function(){
  'use strict';
  var cur = document.currentScript;
  var ref = (cur && cur.getAttribute('data-ref')) ? String(cur.getAttribute('data-ref')).replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 48) : '';
  var apiBase = '${DOMAIN}';
  var mount = document.createElement('div');
  mount.className = 'zeusai-embed-checker';
  if (cur && cur.parentNode) cur.parentNode.insertBefore(mount, cur.nextSibling);
  else if (document.body) document.body.appendChild(mount);

  var root = mount.attachShadow ? mount.attachShadow({ mode: 'open' }) : mount;
  function el(tag, attrs, text){
    var node = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(function(k){
        if (k === 'className') node.className = attrs[k];
        else if (k === 'css') node.style.cssText = attrs[k];
        else node.setAttribute(k, attrs[k]);
      });
    }
    if (text != null) node.textContent = String(text);
    return node;
  }

  var styleEl = document.createElement('style');
  styleEl.textContent = ':host{display:block;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;max-width:680px;margin:16px auto}'
    + '.box{background:#090d1a;color:#eaf0ff;border:1px solid rgba(0,255,163,.35);border-radius:16px;padding:18px;box-shadow:0 16px 40px rgba(0,0,0,.35)}'
    + '.k{font-size:11px;font-weight:800;letter-spacing:.08em;text-transform:uppercase;color:#00ffa3;margin-bottom:6px}'
    + '.t{font-size:18px;font-weight:800;margin:0 0 10px;color:#fff}'
    + '.row{display:flex;gap:8px;flex-wrap:wrap}'
    + 'input{flex:1;min-width:190px;padding:10px 12px;border-radius:10px;border:1px solid #263554;background:#0e1529;color:#fff;font-size:14px}'
    + 'button{padding:10px 16px;border-radius:10px;border:0;background:linear-gradient(135deg,#00ffa3,#38bdf8);color:#041018;font-weight:800;font-size:14px;cursor:pointer}'
    + 'button:disabled{opacity:.6;cursor:wait}'
    + '.out{margin-top:14px;font-size:13px}'
    + '.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:8px;margin:10px 0}'
    + '.eng{padding:8px 10px;border-radius:10px;background:#101933;border:1px solid #1e2d4d}'
    + '.eng b{display:block;font-size:12.5px;color:#fff}.ok{color:#00ffa3;font-weight:800;font-size:11px}.warn{color:#ffd166;font-weight:800;font-size:11px}.bad{color:#fca5a5;font-weight:800;font-size:11px}'
    + '.cta{display:inline-block;margin:6px 6px 0 0;padding:8px 12px;border-radius:9px;font-weight:800;font-size:12.5px;text-decoration:none}'
    + '.cta-g{background:#00ffa3;color:#041018}.cta-b{background:rgba(56,189,248,.16);color:#7dd3fc;border:1px solid rgba(56,189,248,.4)}'
    + '.ft{margin-top:12px;font-size:11.5px;color:#7e93b8;display:flex;justify-content:space-between;flex-wrap:wrap;gap:6px}'
    + '.ft a{color:#7dd3fc;text-decoration:none}';
  root.appendChild(styleEl);

  var box = el('div', { className: 'box' });
  box.appendChild(el('div', { className: 'k' }, '⚡ Free 4-Engine AI-Search Readiness Checker'));
  box.appendChild(el('div', { className: 't' }, 'Can ChatGPT, Perplexity, Claude & Gemini Cite Your Website?'));
  var form = el('form', { className: 'row', id: 'zf' });
  var inp = el('input', { id: 'zu', type: 'text', inputmode: 'url', required: '', placeholder: 'yourwebsite.com', 'aria-label': 'Website domain' });
  var btn = el('button', { id: 'zb', type: 'submit' }, 'Scan Free (2s) →');
  form.appendChild(inp);
  form.appendChild(btn);
  box.appendChild(form);
  var out = el('div', { className: 'out', id: 'zo' });
  box.appendChild(out);
  var ft = el('div', { className: 'ft' });
  ft.appendChild(el('span', null, 'Checks /llms.txt, AI crawler robots.txt, JSON-LD & HSTS/CSP'));
  ft.appendChild(el('a', { href: apiBase + '/tools/ai-readiness-audit' + (ref ? ('?ref=' + encodeURIComponent(ref)) : ''), target: '_blank', rel: 'noopener' }, 'Powered by ZeusAI ⚡'));
  box.appendChild(ft);
  root.appendChild(box);

  form.addEventListener('submit', function(ev){
    ev.preventDefault();
    var raw = String(inp.value || '').trim();
    if (!raw) return;
    var url = /^https?:\\/\\//i.test(raw) ? raw : ('https://' + raw);
    btn.disabled = true;
    out.textContent = 'Scanning ' + url + ' across 12 live AI-Search signals…';
    fetch(apiBase + '/api/magnet/instant-audit-teaser', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url: url })
    }).then(function(r){ return r.json(); }).then(function(d){
      btn.disabled = false;
      while (out.firstChild) out.removeChild(out.firstChild);
      if (!d || !d.ok) { out.textContent = 'Could not scan domain (' + ((d && d.error) || 'unreachable') + ').'; return; }
      var score = Number(d.liveScore || 0);
      var refQ = ref ? ('&ref=' + encodeURIComponent(ref)) : '';
      // Engine status comes from the scan API (shared computeFourEngineXray);
      // never re-derive it here with local thresholds.
      var engines = (Array.isArray(d.engines) ? d.engines : []).map(function(e){
        return { name: e.name, st: e.status };
      });
      var gapIds = (Array.isArray(d.detectedGaps) ? d.detectedGaps : []).map(function(g){ return String(g.id || ''); });
      var isPerfect = score >= 100 || gapIds.length === 0;
      var hasLlmsGap = gapIds.indexOf('llms_txt_present') !== -1;
      var hdr = el('div', { css: 'font-weight:800;font-size:15px;color:#fff' });
      hdr.appendChild(document.createTextNode(String(d.host || '') + ' — '));
      hdr.appendChild(el('span', { css: 'color:#00ffa3' }, score + '/100'));
      hdr.appendChild(document.createTextNode(' (' + Number(d.checksPassed || 0) + '/' + Number(d.checksTotal || 12) + ' checks passed)'));
      out.appendChild(hdr);
      var grid = el('div', { className: 'grid' });
      engines.forEach(function(e){
        var card = el('div', { className: 'eng' });
        card.appendChild(el('b', null, e.name));
        card.appendChild(el('span', { className: e.st === 'OPEN' ? 'ok' : (e.st === 'BLOCKED' ? 'bad' : 'warn') }, e.st));
        grid.appendChild(card);
      });
      out.appendChild(grid);
      var reportUrl = apiBase + '/audit/' + encodeURIComponent(d.host) + (ref ? ('?ref=' + encodeURIComponent(ref)) : '');
      var certUrl = apiBase + '/cert/' + encodeURIComponent(d.host);
      var fixUrl = apiBase + '/checkout/?plan=unicorn%3Aai-fix-pack&url=' + encodeURIComponent(d.url) + '&rail=btc' + refQ;
      var expUrl = apiBase + '/checkout/?plan=unicorn%3Allms-express&url=' + encodeURIComponent(d.url) + '&rail=btc' + refQ;
      var actions = el('div');
      if (isPerfect) {
        actions.appendChild(el('a', { className: 'cta cta-g', href: apiBase + '/checkout/?plan=instant-website-audit&url=' + encodeURIComponent(d.url) + '&rail=btc' + refQ, target: '_blank', rel: 'noopener' }, '🛡️ Audit + Weekly Monitor ($49) →'));
      } else {
        actions.appendChild(el('a', { className: 'cta cta-g', href: fixUrl, target: '_blank', rel: 'noopener' }, '⚡ 5-File Fix Pack ($17.10 BTC / $19) →'));
        if (hasLlmsGap) actions.appendChild(el('a', { className: 'cta cta-b', href: expUrl, target: '_blank', rel: 'noopener' }, 'Express /llms.txt ($9)'));
      }
      actions.appendChild(el('a', { className: 'cta cta-b', href: reportUrl, target: '_blank', rel: 'noopener' }, 'Full Audit & X-Ray'));
      actions.appendChild(el('a', { className: 'cta cta-b', href: certUrl, target: '_blank', rel: 'noopener' }, '🛡️ Ed25519 Cert'));
      out.appendChild(actions);
    }).catch(function(){
      btn.disabled = false;
      out.textContent = 'Network error — please try again.';
    });
  });
})();
`;
}

function renderPartnersPageHtml(nonce = '') {
  const safeNonce = String(nonce || '').replace(/[^a-zA-Z0-9+/=_-]/g, '');
  const N = safeNonce ? ` nonce="${safeNonce}"` : '';
  const defaultEmbed = `<script src="${DOMAIN}/embed/ai-checker.js" data-ref="YOUR_CODE"></script>`;
  const ogImg = `${DOMAIN}/og/default.png`;

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="business-profile-verification" content="493GEy6S9jOZHkTSGs_BdiVZD4I2mRoJYKfe7lHH97o">
<link rel="me" href="https://mastodon.social/@zeusai">
<title>Embed Free AI-Readiness Checker &amp; Earn Partner Commissions | ZeusAI Partners</title>
<meta name="description" content="Embed a free 1-line interactive ChatGPT/Perplexity/Claude AI-Readiness scanner widget on your blog or agency site and earn 20% affiliate commission on every upgrade (buyer gets 10% off; BTC payouts are manual).">
<meta name="robots" content="index, follow">
<link rel="canonical" href="${esc(DOMAIN)}/partners">
<meta property="og:title" content="Embed Free 4-Engine AI-Readiness Widget on Your Site | ZeusAI Partners">
<meta property="og:description" content="1-line Shadow-DOM interactive AI-Search checker for SEO agencies, blogs &amp; newsletters. Zero backend, instant partner attribution.">
<meta property="og:url" content="${esc(DOMAIN)}/partners">
<meta property="og:image" content="${esc(ogImg)}">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:image" content="${esc(ogImg)}">
<style${N}>
  :root{--bg:#060912;--card:#0d1323;--line:#1d2a44;--fg:#eaf0ff;--mut:#93a8cf;--acc:#00ffa3;--blue:#38bdf8}
  *{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--fg);font:15px/1.6 -apple-system,Segoe UI,Roboto,sans-serif;padding-bottom:64px}
  a{color:var(--blue);text-decoration:none}a:hover{text-decoration:underline}
  header{display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;padding:14px 20px;border-bottom:1px solid var(--line);background:rgba(6,9,18,.95)}
  main{max-width:960px;margin:0 auto;padding:28px 18px}
  .hero{background:linear-gradient(135deg,rgba(0,255,163,.11),rgba(56,189,248,.10));border:1px solid var(--line);border-radius:18px;padding:26px;margin-bottom:20px}
  .card{background:var(--card);border:1px solid var(--line);border-radius:16px;padding:20px;margin-bottom:16px}
  .row{display:flex;gap:10px;flex-wrap:wrap;align-items:center}
  .inp{flex:1;min-width:220px;padding:11px 14px;border-radius:10px;border:1px solid #263554;background:#080d1d;color:#fff;font-size:14px}
  .btn{display:inline-flex;align-items:center;gap:6px;padding:10px 16px;border-radius:10px;font-weight:800;font-size:13.5px;border:0;cursor:pointer;text-decoration:none}
  .btn-acc{background:linear-gradient(135deg,#00ffa3,#38bdf8);color:#041018}
  .btn-ghost{background:rgba(255,255,255,.07);color:#eaf0ff;border:1px solid var(--line)}
  pre{background:#050811;border:1px solid #1d2a44;border-radius:10px;padding:12px;overflow:auto;color:#a7f3d0;font-size:12.5px;white-space:pre-wrap;word-break:break-all}
</style>
</head>
<body>
<header>
  <a href="/" style="font-weight:800;color:#fff;font-size:16px">⚡ ZeusAI Partners</a>
  <nav class="row" style="font-size:13px">
    <a href="/tools/ai-readiness-audit">🔍 Free Audit</a>
    <a href="/tools/llms-txt-generator">⚡ /llms.txt Generator</a>
    <a href="/index/ai-readiness">🌍 World Index (529+)</a>
    <a href="/install/extension">🧩 Chrome Ext</a>
    <a href="/checkout/?plan=unicorn%3Aagency-ai-pack">🏢 Agency 10-Site Pack ($79)</a>
  </nav>
</header>
<main>
  <section class="hero">
    <div style="font-size:11.5px;font-weight:800;color:#00ffa3;letter-spacing:.08em;text-transform:uppercase;margin-bottom:8px">Zero-Backend Embeddable Lead Magnet · Earn 20% · Buyer 10% Off · Manual BTC Payouts</div>
    <h1 style="margin:0 0 10px;font-size:clamp(24px,3.8vw,38px);line-height:1.15">Give Your Readers a Free Live AI-Readiness Scanner — Earn Commission on Every Fix Pack</h1>
    <p style="margin:0 0 16px;color:#93a8cf">Paste 1 line of HTML into your SEO agency website, blog post, or newsletter hub. Your visitors get a real-time 12-point AI-Search audit right on your page, get <b>10% off</b> via your code, and every upgrade credits your partner account with <b>20% commission</b> (BTC payouts are manual — pending ledger, owner sends BTC, txid stored).</p>
    <form id="ptMintForm" class="row">
      <input id="ptEmail" class="inp" type="email" required placeholder="agency@yourdomain.com (mint instant partner code)" />
      <button id="ptBtn" class="btn btn-acc" type="submit">Mint My Partner Embed Code →</button>
    </form>
    <div id="ptStatus" style="margin-top:8px;font-size:13px;color:#7dd3fc"></div>
  </section>

  <section class="card">
    <div class="row" style="justify-content:space-between;margin-bottom:8px">
      <h2 style="margin:0;font-size:18px">1-Line Shadow-DOM Embed Snippet (Zero CSS Conflicts)</h2>
      <button type="button" class="btn btn-ghost" id="ptCopyBtn">📋 Copy Embed Code</button>
    </div>
    <pre id="ptEmbedPre">${esc(defaultEmbed)}</pre>
  </section>

  <section class="card">
    <h2 style="margin:0 0 8px;font-size:18px">Live Widget Preview (Try Scanning Any Domain Right Here)</h2>
    <script${N} src="/embed/ai-checker.js" data-ref="PARTNER_DEMO"></script>
  </section>

  <section class="card" style="border-color:rgba(138,92,255,.45)">
    <h2 style="margin:0 0 8px;font-size:18px">🏢 Want 100% White-Label Deliverables to Resell at $299–$999/Client?</h2>
    <p style="margin:0 0 12px;color:#93a8cf">Get the <b>Agency 10-Domain White-Label Pack ($79 · $71.10 BTC -10%)</b>: zero ZeusAI branding, batch 10-client CLI rollout script, printable HTML/PDF executive report template, and reusable GitHub Action CI workflow.</p>
    <div class="row">
      <a class="btn btn-acc" href="/checkout/?plan=unicorn%3Aagency-ai-pack&amp;rail=btc">₿ Bitcoin $71.10 (-10%) →</a>
      <a class="btn btn-ghost" href="/checkout/?plan=unicorn%3Aagency-ai-pack&amp;rail=paypal">PayPal ($79)</a>
      <a class="btn btn-ghost" href="/checkout/?plan=unicorn%3Aagency-ai-pack&amp;rail=card">💳 Visa / Mastercard ($79)</a>
    </div>
  </section>
</main>
<script${N}>
(function(){
  try{if(window.trustedTypes&&window.trustedTypes.createPolicy&&!window.trustedTypes.defaultPolicy){window.trustedTypes.createPolicy('default',{createHTML:function(s){return String(s==null?'':s);},createScriptURL:function(s){return String(s==null?'':s);},createScript:function(s){return String(s==null?'':s);}});}}catch(_){}
  var form = document.getElementById('ptMintForm');
  var emailInp = document.getElementById('ptEmail');
  var statusEl = document.getElementById('ptStatus');
  var pre = document.getElementById('ptEmbedPre');
  var copyBtn = document.getElementById('ptCopyBtn');
  if (copyBtn && pre) {
    copyBtn.addEventListener('click', function(){
      try { if (navigator.clipboard) navigator.clipboard.writeText(pre.textContent || ''); } catch(_){}
      var prev = copyBtn.textContent;
      copyBtn.textContent = 'Copied! ✓';
      setTimeout(function(){ copyBtn.textContent = prev; }, 1800);
    });
  }
  if (form && emailInp && pre) {
    form.addEventListener('submit', function(ev){
      ev.preventDefault();
      var em = String(emailInp.value || '').trim();
      if (!em) return;
      if (statusEl) statusEl.textContent = 'Minting your partner code…';
      fetch('/api/referral/code', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: em })
      }).then(function(r){ return r.json(); }).then(function(d){
        var code = (d && (d.code || (d.referral && d.referral.code))) || '';
        if (!code) { if (statusEl) statusEl.textContent = 'Could not mint a partner code — check the email and retry.'; return; }
        pre.textContent = '<script src="${DOMAIN}/embed/ai-checker.js" data-ref="' + code + '"><' + '/script>';
        if (statusEl) statusEl.textContent = '✅ Partner code ' + code + ' ready (20% commission, buyer 10% off, manual BTC payout)! Paste the 1-line snippet below onto any webpage.';
      }).catch(function(){
        if (statusEl) statusEl.textContent = 'Network error — no code was minted. Please retry.';
      });
    });
  }
})();
</script>
</body>
</html>`;
}

module.exports = {
  buildEmbedAiCheckerJs,
  renderPartnersPageHtml,
};
