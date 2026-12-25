'use strict';

/**
 * ZeusAI Top-3 Flagship Revenue Funnel (/flagship)
 *
 * Focuses buyer attention on the 3 highest-clarity, highest-ROI entry doors:
 *   1. Instant Website SEO/AEO/GEO Audit ($49) and Drop-In Fix Pack ($19)
 *      — interactive live 12-point Proof-Before-Pay scanner right inside Card #1.
 *   2. Autonomous AI CFO + AI SDR Revenue Suite (2-module sealed bundle: -15% + -10% BTC)
 *      — deterministic payback calculator + 1-click live HMAC bundle checkout.
 *   3. Sovereign MCP & Ed25519 Verifiable Delivery API ($79 / $71.10 BTC)
 *      — live interactive MCP JSON-RPC 2.0 playground calling /api/mcp.
 *
 * Live payment rails: Bitcoin Direct (-10%), PayPal, NOWPayments (Card & 300+ Crypto).
 * Trusted Types & strict CSP nonce compliant.
 */

const liveInspect = require('./live-inspect-bootstrap');
const cego = require('../../backend/modules/cognitive-growth-optimizer');
const { renderHreflangCluster } = require('./global-lang-doors');

function esc(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function renderFlagshipHtml(nonce = '') {
  const safeNonce = String(nonce || '').replace(/[^a-zA-Z0-9+/=_-]/g, '');
  const nonceAttr = safeNonce ? ` nonce="${safeNonce}"` : '';
  const heroVar = cego.selectVariant('flagship_hero_angle');
  const cgVarId = (heroVar && heroVar.ok && heroVar.variantId) ? heroVar.variantId : 'proof_first_60s';
  const heroCopy = (heroVar && heroVar.ok && heroVar.copy) ? heroVar.copy : {
    kicker: '⭐ Start Here · 3 Highest-ROI Entry Doors',
    h1: 'Test Live Before You Pay. Activate Autonomous AI in 60 Seconds.',
    sub: 'Instead of digging through the full catalog, start with our 3 proven entry doors below — each with a live interactive test right inside the card, instant autonomous activation, Ed25519 cryptographic receipts, and zero-custody global checkout.',
    ctaLabel: '⚡ Unlock Fix Pack · Bitcoin ($17.10)',
  };
  const cgParam = `&amp;cg_exp=flagship_hero_angle&amp;cg_var=${encodeURIComponent(cgVarId)}`;

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="business-profile-verification" content="493GEy6S9jOZHkTSGs_BdiVZD4I2mRoJYKfe7lHH97o">
<link rel="me" href="https://mastodon.social/@zeusai">
<title>Start Here — ZeusAI Top 3 Flagship AI Solutions | Instant Delivery</title>
<meta name="description" content="Start with ZeusAI's 3 highest-ROI autonomous solutions: live 12-point Proof-Before-Pay SEO/AEO/GEO audit ($49), AI CFO + AI SDR revenue bundle (-15% + -10% BTC), and Ed25519 MCP Delivery API.">
<meta name="robots" content="index, follow">
<link rel="canonical" href="https://zeusai.pro/flagship">
${renderHreflangCluster()}
<meta property="og:title" content="Start Here — ZeusAI Top 3 Flagship AI Solutions">
<meta property="og:description" content="Test live before you pay: 12-point website AI audit, AI CFO + AI SDR bundle calculator, and live MCP API playground. Pay with Bitcoin (-10%), PayPal, or NOWPayments (Card &amp; 300+ Crypto).">
<meta property="og:url" content="https://zeusai.pro/flagship">
<meta property="og:type" content="website">
<meta property="og:image" content="https://zeusai.pro/og/default.png">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:image" content="https://zeusai.pro/og/default.png">
<script type="application/ld+json"${nonceAttr}>${JSON.stringify({
  '@context': 'https://schema.org',
  '@type': 'CollectionPage',
  name: 'ZeusAI Flagship AI Solutions',
  url: 'https://zeusai.pro/flagship',
  description: 'Instant Drop-In AI-Readiness Fix Pack ($19), 12-Point Website Audit ($49), AI CFO + AI SDR Suite, and 28-Tool Sovereign MCP API.',
})}</script>
<style>
  :root{--bg:#060912;--card:#0d1323;--line:#1d2a44;--fg:#eaf0ff;--mut:#93a8cf;--acc:#00ffa3;--blue:#38bdf8;--gold:#ffd166;--vio:#a78bfa}
  *{box-sizing:border-box}
  body{margin:0;background:var(--bg);color:var(--fg);font:15px/1.55 -apple-system,Segoe UI,Roboto,sans-serif;padding-bottom:84px}
  a{color:var(--blue);text-decoration:none}
  .top{display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;padding:14px 20px;border-bottom:1px solid var(--line);background:rgba(6,9,18,.95);position:sticky;top:0;z-index:20}
  .brand{font-weight:800;font-size:17px;color:#fff}
  .nav{display:flex;gap:14px;flex-wrap:wrap;font-size:13px;align-items:center}
  .nav a{color:var(--mut);font-weight:600}
  .nav a:hover{color:#fff}
  .wrap{max-width:1200px;margin:0 auto;padding:28px 18px}
  .hero{background:linear-gradient(135deg,rgba(0,255,163,.1),rgba(56,189,248,.09));border:1px solid var(--line);border-radius:20px;padding:28px;margin-bottom:24px}
  .kicker{display:inline-block;font-size:11.5px;font-weight:800;letter-spacing:.08em;text-transform:uppercase;color:var(--acc);background:rgba(0,255,163,.12);border:1px solid rgba(0,255,163,.3);padding:4px 11px;border-radius:999px;margin-bottom:10px}
  .hero h1{margin:0 0 10px;font-size:clamp(26px,3.8vw,42px);line-height:1.12}
  .hero p{margin:0 0 16px;color:var(--mut);max-width:780px;font-size:16px}
  .trust-strip{display:flex;gap:10px;flex-wrap:wrap}
  .chip{background:#0b1120;border:1px solid var(--line);border-radius:10px;padding:7px 12px;font-size:12.5px;color:#d6e4ff}
  .chip b{color:var(--acc)}
  .grid3{display:grid;grid-template-columns:repeat(auto-fit,minmax(340px,1fr));gap:18px}
  .card{background:var(--card);border:1px solid var(--line);border-radius:18px;padding:22px;display:flex;flex-direction:column;gap:12px}
  .card.featured{border-color:rgba(0,255,163,.45);box-shadow:0 0 0 1px rgba(0,255,163,.12)}
  .badge{display:inline-block;font-size:11px;font-weight:800;letter-spacing:.06em;padding:4px 10px;border-radius:999px;width:fit-content}
  .b-green{background:rgba(0,255,163,.12);color:var(--acc);border:1px solid rgba(0,255,163,.3)}
  .b-gold{background:rgba(255,209,102,.12);color:var(--gold);border:1px solid rgba(255,209,102,.3)}
  .b-blue{background:rgba(56,189,248,.12);color:var(--blue);border:1px solid rgba(56,189,248,.3)}
  .card h2{margin:0;font-size:21px;line-height:1.25}
  .mut{color:var(--mut);font-size:13.5px;margin:0}
  .box{background:#090e1c;border:1px solid rgba(255,255,255,.09);border-radius:12px;padding:12px}
  .inp{width:100%;padding:10px 12px;border-radius:9px;border:1px solid #273759;background:#101930;color:#fff;font-size:14px}
  .row{display:flex;gap:8px;flex-wrap:wrap;align-items:center}
  .price-row{display:flex;justify-content:space-between;align-items:baseline;gap:8px;margin-top:auto;padding-top:6px}
  .price{font-size:28px;font-weight:900;color:#fff}
  .price small{font-size:12px;color:var(--mut);font-weight:600}
  .btc-note{font-size:12.5px;color:var(--acc);font-weight:700}
  .rails{display:grid;grid-template-columns:1fr;gap:8px}
  .rails-sub{display:grid;grid-template-columns:1fr 1fr;gap:8px}
  .btn{display:inline-flex;justify-content:center;align-items:center;text-align:center;padding:10px 14px;border-radius:10px;font-weight:800;font-size:13.5px;border:0;cursor:pointer}
  .btn-btc{background:linear-gradient(135deg,#00ffa3,#38bdf8);color:#041018}
  .btn-pp{background:#122444;color:#93c5fd;border:1px solid #233f73}
  .btn-now{background:#1b173a;color:#d8b4fe;border:1px solid #352b6b}
  .btn-ghost{background:rgba(255,255,255,.07);color:#eaf0ff;border:1px solid var(--line)}
  pre{margin:8px 0 0;background:#050811;border:1px solid #1d2a44;border-radius:10px;padding:10px;font-size:11.5px;color:#a7f3d0;max-height:175px;overflow:auto;white-space:pre-wrap;word-break:break-word}
  .partner{margin-top:24px;background:linear-gradient(135deg,rgba(167,139,250,.1),rgba(0,255,163,.06));border:1px solid rgba(167,139,250,.35);border-radius:18px;padding:22px}
  .calc-grid{display:grid;grid-template-columns:1fr 1fr;gap:8px}
  .calc-kpi{background:#0b1326;border:1px solid #1d2a44;border-radius:9px;padding:8px 10px}
  .calc-kpi b{display:block;font-size:18px;color:var(--acc)}
</style>
</head>
<body>
<header class="top">
  <a class="brand" href="/">⚡ ZeusAI Flagship</a>
  <nav class="nav">
    <a href="/">Home</a>
    <a href="/index/ai-readiness" style="color:#7dd3fc">🌍 World Index</a>
    <a href="/vs/zeusai.pro-vs-openai.com">⚔️ Battles</a>
    <a href="/install/mcp">🤖 MCP (28)</a>
    <a href="/install/github-action">⚙️ GitHub Action</a>
    <a href="/install/extension">🧩 Chrome Ext</a>
    <a href="/services#bundles">Bundles</a>
    <a href="/lang/es">🌍 8 Langs</a>
  </nav>
</header>

<main class="wrap" data-cego-exp="flagship_hero_angle" data-cego-var="${esc(cgVarId)}">
  <section class="hero">
    <span class="kicker">${esc(heroCopy.kicker)}</span>
    <h1>${esc(heroCopy.h1)}</h1>
    <p>${esc(heroCopy.sub)}</p>
    <div class="trust-strip">
      <div class="chip"><b>3 Live Rails:</b> Bitcoin Direct (-10%) · PayPal · NOWPayments (Card &amp; 300+ Crypto)</div>
      <div class="chip"><b>Zero-SMTP Recovery:</b> Instant browser pass + live delivery on checkout page</div>
      <div class="chip"><b>Live MCP:</b> 28 tools · <a href="/install/mcp" style="color:var(--blue);font-weight:700">1-Click Install</a> · <button type="button" data-live-inspect="/api/growth/evolution" data-live-title="CEGO/2.0 Live Self-Evolving Bandit" style="background:transparent;border:0;color:var(--acc);font-weight:700;cursor:pointer;padding:0">Live CEGO/2.0 Bandit →</button></div>
    </div>
  </section>

  <section class="grid3">
    <!-- FLAGSHIP 1 -->
    <article class="card featured">
      <span class="badge b-green">#1 · PROOF-BEFORE-PAY ENTRY</span>
      <h2>Live Website SEO / AEO / GEO Audit &amp; Deployable Fix Pack</h2>
      <p class="mut">Run a real 12-point scan on your website right here. See exact AI-search &amp; security gaps before paying, then unlock your tailored <code>/llms.txt</code>, AI <code>robots.txt</code>, Schema JSON-LD, and security headers.</p>
      <div class="box">
        <form id="flAuditForm" class="row">
          <input id="flAuditUrl" class="inp" type="text" inputmode="url" required placeholder="your-website.com or https://..." style="flex:1;min-width:170px">
          <button class="btn btn-ghost" type="submit" id="flAuditBtn">Run Free Scan →</button>
        </form>
        <div id="flAuditOut" class="mut" style="margin-top:8px;font-size:12.5px">Live HTTP fetch · checks GPTBot, PerplexityBot, /llms.txt, JSON-LD, HSTS, CSP.</div>
      </div>
      <div class="price-row">
        <div class="price">$19 <small>Drop-In Fix Pack</small></div>
        <div class="btc-note">⚡ $17.10 with BTC (-10%) · Full Audit $49</div>
      </div>
      <div class="rails">
        <a class="btn btn-btc" id="fl1Btc" data-cego-checkout="1" href="/checkout/?plan=unicorn%3Aai-fix-pack&amp;rail=btc${cgParam}">${esc(heroCopy.ctaLabel)}</a>
        <div class="rails-sub">
          <a class="btn btn-pp" id="fl1Pp" data-cego-checkout="1" href="/checkout/?plan=unicorn%3Aai-fix-pack&amp;rail=paypal&amp;go=1${cgParam}">PayPal ($19)</a>
          <a class="btn btn-now" id="fl1Now" data-cego-checkout="1" href="/checkout/?plan=unicorn%3Aai-fix-pack&amp;rail=card&amp;go=1${cgParam}">💳 Card / Crypto ($19)</a>
        </div>
        <a class="btn btn-ghost" href="/tools/llms-txt-generator" style="font-size:12.5px">⚡ Free /llms.txt Generator &amp; AI Duel →</a>
      </div>
    </article>

    <!-- FLAGSHIP 2 -->
    <article class="card featured">
      <span class="badge b-gold">#2 · BUSINESS REVENUE SUITE (-15% SYNERGY)</span>
      <h2>Autonomous AI CFO + AI SDR Sales Closer Suite</h2>
      <p class="mut">Two flagship enterprise Unicorn modules bundled automatically with <b>-15% synergy savings</b> + extra <b>-10% BTC</b>: live P&amp;L/margin ledger + autonomous B2B lead qualification &amp; closing workspace.</p>
      <div class="box">
        <div style="font-size:12px;color:var(--gold);font-weight:700;margin-bottom:8px">📊 Deterministic Payback Estimator (your own numbers)</div>
        <div class="calc-grid">
          <label style="font-size:11.5px;color:var(--mut)">Manual hrs/mo saved<input id="flHrs" class="inp" type="number" min="5" max="400" value="40" style="margin-top:4px;padding:7px"></label>
          <label style="font-size:11.5px;color:var(--mut)">Team hourly cost ($)<input id="flRate" class="inp" type="number" min="15" max="500" value="65" style="margin-top:4px;padding:7px"></label>
        </div>
        <div class="calc-grid" style="margin-top:8px">
          <div class="calc-kpi"><span style="font-size:11px;color:var(--mut)">Est. value / month</span><b id="flValMo">$2,600</b></div>
          <div class="calc-kpi"><span style="font-size:11px;color:var(--mut)">Deterministic payback</span><b id="flPayback">~7 days</b></div>
        </div>
      </div>
      <div class="price-row">
        <div class="price">$635.80 <small style="text-decoration:line-through">$748</small></div>
        <div class="btc-note">⚡ $572.22 with BTC (-15% + -10%)</div>
      </div>
      <div class="rails">
        <button type="button" class="btn btn-btc" data-fl-bundle="btc">⚡ Activate Suite · Bitcoin ($572.22)</button>
        <div class="rails-sub">
          <button type="button" class="btn btn-pp" data-fl-bundle="paypal">PayPal ($635.80)</button>
          <button type="button" class="btn btn-now" data-fl-bundle="nowpayments">Card / Crypto ($635.80)</button>
        </div>
        <div id="flBundleMsg" class="mut" style="font-size:12px;text-align:center">Server-sealed HMAC bundle · activates both modules via ASPE/1.0</div>
      </div>
    </article>

    <!-- FLAGSHIP 3 -->
    <article class="card">
      <span class="badge b-blue">#3 · DEVELOPERS &amp; AI AGENTS</span>
      <h2>Sovereign MCP &amp; Ed25519 Verifiable Delivery API</h2>
      <p class="mut">Connect ChatGPT Business, Claude, or custom agents to 28 live MCP tools and cryptographically notarized Ed25519 delivery receipts. Test our live MCP server right now:</p>
      <div class="box">
        <div class="row" style="margin-bottom:6px">
          <button type="button" class="btn btn-ghost" data-mcp-demo="immunity" style="padding:6px 10px;font-size:12px">🛡️ Runtime Immunity</button>
          <button type="button" class="btn btn-ghost" data-mcp-demo="tools" style="padding:6px 10px;font-size:12px">🔧 List 28 MCP Tools</button>
          <button type="button" class="btn btn-ghost" data-mcp-demo="swarm" style="padding:6px 10px;font-size:12px">🧠 LLM Swarm</button>
        </div>
        <pre id="mcpPlayOut">Click any button above to run a real live JSON-RPC 2.0 call against https://zeusai.pro/api/mcp…</pre>
      </div>
      <div class="price-row">
        <div class="price">$79 <small>Witness API</small></div>
        <div class="btc-note">⚡ $71.10 with BTC (-10%)</div>
      </div>
      <div class="rails">
        <a class="btn btn-btc" href="/checkout/?plan=unicorn%3Awitness-notary-api&amp;amount=79&amp;rail=btc">⚡ Activate Witness API · Bitcoin ($71.10)</a>
        <div class="rails-sub">
          <a class="btn btn-pp" href="/checkout/?plan=unicorn%3Awitness-notary-api&amp;amount=79&amp;rail=paypal&amp;go=1">PayPal ($79)</a>
          <a class="btn btn-now" href="/checkout/?plan=unicorn%3Awitness-notary-api&amp;amount=79&amp;rail=card&amp;go=1">💳 Card / Crypto ($79)</a>
        </div>
        <a class="btn btn-ghost" href="/checkout/?plan=unicorn%3Amcp-a2a-enterprise-bridge&amp;amount=349&amp;rail=btc" style="font-size:12.5px">Enterprise MCP + A2A Bridge ($314.10 BTC) →</a>
      </div>
    </article>
  </section>

  <section class="partner">
    <div style="display:flex;justify-content:space-between;align-items:center;gap:14px;flex-wrap:wrap">
      <div style="max-width:640px">
        <h2 style="margin:0 0 6px;font-size:21px">🤝 Instant Partner &amp; Affiliate Distribution Kit (10% Off + 20% Commission)</h2>
        <p class="mut">Refer businesses or AI developers to <code>/flagship</code> or the free Competitor Duel tool. Your link automatically applies a <b>10% friend discount</b> at checkout and credits <b>20% partner commission</b> (BTC payout is manual). Zero approval delay.</p>
      </div>
      <form id="flPartnerForm" class="row" style="flex:1;min-width:280px">
        <input id="flPartnerEmail" class="inp" type="email" required placeholder="partner@company.com" style="flex:1;min-width:190px">
        <button class="btn btn-btc" type="submit">Mint Partner Link →</button>
      </form>
    </div>
    <div id="flPartnerOut" style="display:none;margin-top:12px"></div>
  </section>
</main>

${liveInspect.scriptTag(safeNonce)}
<script${nonceAttr}>
(function(){
  try{if(window.trustedTypes&&window.trustedTypes.createPolicy&&!window.trustedTypes.defaultPolicy){window.trustedTypes.createPolicy('default',{createHTML:function(s){return String(s);},createScriptURL:function(s){return String(s);},createScript:function(s){return String(s);}});}}catch(_){}

  function escH(s){return String(s==null?'':s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');}
  function copyText(t,btn){try{if(navigator.clipboard)navigator.clipboard.writeText(t);if(btn){var p=btn.textContent;btn.textContent='Copied! ✓';setTimeout(function(){btn.textContent=p;},1800);}}catch(_){}}

  // Propagate ?ref= across checkout links on /flagship + CEGO/2.0 self-evolving bandit telemetry
  var mainEl = document.querySelector('main[data-cego-exp]');
  var cgExp = (mainEl && mainEl.getAttribute('data-cego-exp')) || 'flagship_hero_angle';
  var cgVar = (mainEl && mainEl.getAttribute('data-cego-var')) || 'proof_first_60s';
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
  document.addEventListener('click', function(ev){
    if(ev.target && ev.target.closest && ev.target.closest('[data-cego-checkout],[data-fl-bundle]')) sendCego('checkout_click');
    if(ev.target && ev.target.closest && ev.target.closest('[data-mcp-demo]')) sendCego('engage');
  });

  var urlRef = '';
  try {
    var sp = new URLSearchParams(window.location.search || '');
    urlRef = String(sp.get('ref') || localStorage.getItem('u_ref') || '').trim();
    if (sp.get('ref')) localStorage.setItem('u_ref', urlRef);
  } catch(_) {}

  // Flagship 1: Live Proof-Before-Pay Audit inside Card 1
  var auditForm = document.getElementById('flAuditForm');
  var auditOut = document.getElementById('flAuditOut');
  if (auditForm && auditOut) {
    auditForm.addEventListener('submit', function(ev){
      ev.preventDefault();
      var u = String((document.getElementById('flAuditUrl')||{}).value || '').trim();
      if (!u) return;
      if (!/^https?:\\/\\//i.test(u)) u = 'https://' + u;
      auditOut.textContent = 'Scanning ' + u + ' live (12 signals)…';
      fetch('/api/magnet/instant-audit-teaser', {
        method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({url:u})
      }).then(function(r){return r.json();}).then(function(d){
        if(!d||!d.ok){ auditOut.textContent='Scan error: '+(d&&d.error||'unreachable'); return; }
        var gaps=(d.checks||[]).filter(function(c){return !c.pass;}).slice(0,3);
        var cgQ='&cg_exp='+encodeURIComponent(cgExp)+'&cg_var='+encodeURIComponent(cgVar);
        var q='&url='+encodeURIComponent(d.url)+(urlRef?'&ref='+encodeURIComponent(urlRef):'')+cgQ;
        document.getElementById('fl1Btc').href='/checkout/?plan=unicorn%3Aai-fix-pack&rail=btc'+q;
        document.getElementById('fl1Pp').href='/checkout/?plan=unicorn%3Aai-fix-pack&rail=paypal&go=1'+q;
        document.getElementById('fl1Now').href='/checkout/?plan=unicorn%3Aai-fix-pack&rail=card&go=1'+q;
        auditOut.innerHTML='<b style="color:#00ffa3">'+escH(d.host)+': '+d.liveScore+'/100</b> ('+d.checksPassed+'/'+d.checksTotal+' passed)'
          +(gaps.length?'<br><span style="color:#fca5a5">Top gaps: '+gaps.map(function(g){return escH(g.label);}).join(' · ')+'</span>':'<br><span style="color:#6ee7b7">Baseline passed — full optimization pack ready.</span>');
      }).catch(function(){ auditOut.textContent='Network error — retry.'; });
    });
  }

  // Flagship 2: Deterministic Payback Estimator + Sealed Bundle Checkout
  function recalcRoi(){
    var h = Math.max(5, Number((document.getElementById('flHrs')||{}).value||40));
    var r = Math.max(15, Number((document.getElementById('flRate')||{}).value||65));
    var mo = h * r;
    var days = Math.max(1, Math.ceil((572.22 / Math.max(1, mo)) * 30));
    var elMo = document.getElementById('flValMo');
    var elPb = document.getElementById('flPayback');
    if (elMo) elMo.textContent = '$' + mo.toLocaleString('en-US');
    if (elPb) elPb.textContent = '~' + days + ' days';
  }
  ['flHrs','flRate'].forEach(function(id){ var e=document.getElementById(id); if(e) e.addEventListener('input', recalcRoi); });
  recalcRoi();

  document.querySelectorAll('[data-fl-bundle]').forEach(function(btn){
    btn.addEventListener('click', function(){
      var rail = btn.getAttribute('data-fl-bundle') || 'btc';
      var msg = document.getElementById('flBundleMsg');
      if (msg) msg.textContent = 'Sealing HMAC bundle quote (-15% synergy)…';
      fetch('/api/ecosystem/quote-bundle', {
        method:'POST', headers:{'Content-Type':'application/json'},
        body: JSON.stringify({ skus: ['unicorn:ai-cfo-agent', 'unicorn:ai-sdr-sales-closer'] })
      }).then(function(r){return r.json();}).then(function(q){
        if(!q||!q.ok||!q.rails||!q.rails[rail]){ if(msg) msg.textContent='Could not seal bundle quote — retry.'; return; }
        var target = q.rails[rail] + (urlRef ? ('&ref=' + encodeURIComponent(urlRef)) : '');
        window.location.href = target;
      }).catch(function(){ if(msg) msg.textContent='Network error — retry.'; });
    });
  });

  // Flagship 3: Live MCP Playground
  var mcpOut = document.getElementById('mcpPlayOut');
  document.querySelectorAll('[data-mcp-demo]').forEach(function(btn){
    btn.addEventListener('click', function(){
      var kind = btn.getAttribute('data-mcp-demo');
      var rpc = kind === 'tools'
        ? { jsonrpc:'2.0', id:1, method:'tools/list', params:{} }
        : { jsonrpc:'2.0', id:1, method:'tools/call', params:{ name: kind === 'swarm' ? 'zeus_llm_swarm_status' : 'zeus_runtime_immunity', arguments:{} } };
      if (mcpOut) mcpOut.textContent = 'Calling live POST /api/mcp (' + (rpc.params.name || rpc.method) + ')…';
      fetch('/api/mcp', {
        method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(rpc)
      }).then(function(r){return r.json();}).then(function(j){
        if (!mcpOut) return;
        if (kind === 'tools' && j && j.result && Array.isArray(j.result.tools)) {
          mcpOut.textContent = 'LIVE MCP TOOLS (' + j.result.tools.length + '):\\n' + j.result.tools.map(function(t){return '• ' + t.name + (t.description ? (' — ' + String(t.description).slice(0, 72)) : '');}).join('\\n');
          return;
        }
        var rawText = j && j.result && Array.isArray(j.result.content) && j.result.content[0] && j.result.content[0].text;
        var parsed = null;
        if (rawText) { try { parsed = JSON.parse(rawText); } catch(_) {} }
        if (parsed && typeof parsed === 'object') {
          var lines = ['✓ Live MCP Response (' + (rpc.params.name || rpc.method) + ')'];
          Object.keys(parsed).slice(0, 10).forEach(function(k){
            var v = parsed[k];
            if (v == null) return;
            if (typeof v === 'object') lines.push('• ' + k + ': ' + JSON.stringify(v).slice(0, 140));
            else lines.push('• ' + k + ': ' + String(v).slice(0, 140));
          });
          mcpOut.textContent = lines.join('\\n');
          return;
        }
        mcpOut.textContent = rawText ? String(rawText).slice(0, 1200) : JSON.stringify(j && j.result ? j.result : j, null, 2).slice(0, 1200);
      }).catch(function(){ if(mcpOut) mcpOut.textContent='MCP call error — retry.'; });
    });
  });

  // Instant Partner Kit
  var pf = document.getElementById('flPartnerForm');
  var po = document.getElementById('flPartnerOut');
  if (pf && po) {
    pf.addEventListener('submit', function(ev){
      ev.preventDefault();
      var em = String((document.getElementById('flPartnerEmail')||{}).value||'').trim();
      if (!em) return;
      fetch('/api/referral/code', {
        method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({email:em})
      }).then(function(r){return r.json();}).then(function(j){
        var code = j && (j.code || (j.referral && j.referral.code));
        if (!code) { po.style.display='block'; po.textContent='Could not generate code.'; return; }
        var link = window.location.origin + '/flagship?ref=' + encodeURIComponent(code);
        po.style.display='block';
        po.innerHTML='<div style="padding:12px;border-radius:10px;background:#090e1c;border:1px solid rgba(0,255,163,.35);display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap">'
          +'<div><b style="color:#00ffa3">✅ Partner Code Active: '+escH(code)+'</b> · <code>'+escH(link)+'</code></div>'
          +'<button type="button" class="btn btn-ghost" id="flCopyPartnerBtn" style="padding:6px 12px;font-size:12.5px">Copy Link</button></div>';
        var cb = document.getElementById('flCopyPartnerBtn');
        if (cb) cb.addEventListener('click', function(){ copyText(link, cb); });
      }).catch(function(){ po.style.display='block'; po.textContent='Network error — retry.'; });
    });
  }
})();
</script>
</body>
</html>`;
}

module.exports = { renderFlagshipHtml };
