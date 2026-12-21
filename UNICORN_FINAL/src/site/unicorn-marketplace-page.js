'use strict';

/**
 * ZeusAI Sovereign Unicorn Marketplace & Autonomous Bundle Composer
 * Route: /marketplace/unicorn
 *
 * Bundle composer for the one public catalog (count derived from the shelf) with a live Multi-Module Synergy Bundle Composer
 * (-15% for 2-3 items, -25% for 4+ items + extra -10% BTC direct) and all 4
 * payment rails (BTC · PayPal · Card · NOWPayments). Trusted Types compliant.
 */

const usc = require('../../backend/modules/unicorn-sovereign-catalog');
function shelfCount() { try { return require('../commerce/public-shelf').publicShelf().length; } catch (_) { return 0; } }
const liveInspect = require('./live-inspect-bootstrap');

function esc(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function renderMarketplaceHtml(nonce) {
  const nonceAttr = nonce ? ` nonce="${String(nonce).replace(/[^a-zA-Z0-9+/=_-]/g, '')}"` : '';
  const products = usc.listExpansionProducts();
  const cardsHtml = products.map((p) => {
    const cat = p.id.startsWith('academy:') ? 'academy' : 'unicorn';
    const btcUsd = (Number(p.priceUsd) * 0.90).toFixed(2);
    const baseHref = `/checkout/?plan=${encodeURIComponent(p.id)}&amount=${encodeURIComponent(String(p.priceUsd))}`;
    const modBadges = (p.unicornModules || []).map((m) => `<span class="tag">${esc(m)}</span>`).join('');
    return `
      <article class="card" data-cat="${cat}" data-sku="${esc(p.id)}" data-price="${p.priceUsd}">
        <div class="card-top">
          <span class="pill">${cat === 'academy' ? '🎓 ACADEMY MODULE' : '⚡ UNICORN MODULE'}</span>
          <label class="bundle-pick"><input type="checkbox" class="bundle-cb" value="${esc(p.id)}"> Add to Bundle</label>
        </div>
        <h3>${esc(p.title)}</h3>
        <p class="desc">${esc(p.summary)}</p>
        <div class="deliv"><b>Auto-Delivery:</b> ${esc(p.deliverable)}</div>
        <div class="tags">${modBadges}</div>
        <div class="price-row">
          <div class="price">$${Number(p.priceUsd).toLocaleString('en-US')} <small>USD</small></div>
          <div class="btc-note">⚡ $${btcUsd} with BTC (-10%)</div>
        </div>
        <button type="button" class="preview-btn" data-preview-sku="${esc(p.id)}">👁️ Try Free Live Preview</button>
        <div class="rails">
          <a class="rbtn r-btc" href="${esc(baseHref + '&rail=btc')}">⚡ Bitcoin (-10%)</a>
          <a class="rbtn r-pp" href="${esc(baseHref + '&rail=paypal')}">PayPal</a>
          <a class="rbtn r-card" href="${esc(baseHref + '&rail=card')}">Card</a>
          <a class="rbtn r-now" href="${esc(baseHref + '&rail=nowpayments')}">NOWPayments</a>
        </div>
      </article>`;
  }).join('\n');

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="business-profile-verification" content="493GEy6S9jOZHkTSGs_BdiVZD4I2mRoJYKfe7lHH97o">
<link rel="me" href="https://mastodon.social/@zeusai">
<title>ZeusAI Bundles — Bundle Composer for the One Catalog</title>
<meta name="description" content="Deploy standalone Unicorn AI modules, MCP/A2A bridges, Ed25519 Witness APIs, and modular Academy campuses with instant BTC (-10%), PayPal, Card, and NOWPayments checkout.">
<meta name="robots" content="index, follow">
<link rel="canonical" href="https://zeusai.pro/marketplace/unicorn">
<style>
  :root{--bg:#060912;--card:#0d1323;--line:#1d2a44;--fg:#eaf0ff;--mut:#8fa5cc;--acc:#00ffa3;--blue:#38bdf8;--gold:#ffd166}
  *{box-sizing:border-box}
  body{margin:0;background:var(--bg);color:var(--fg);font:15px/1.55 -apple-system,Segoe UI,Roboto,sans-serif;padding-bottom:120px}
  a{color:var(--blue);text-decoration:none}
  .top{display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;padding:14px 20px;border-bottom:1px solid var(--line);background:rgba(6,9,18,.94);position:sticky;top:0;z-index:20}
  .brand{font-weight:800;font-size:17px;color:#fff;display:flex;align-items:center;gap:8px}
  .nav{display:flex;gap:14px;flex-wrap:wrap;font-size:13px;align-items:center}
  .nav a{color:var(--mut);font-weight:600}
  .nav a:hover{color:#fff}
  .wrap{max-width:1240px;margin:0 auto;padding:28px 18px}
  .hero{background:linear-gradient(135deg,rgba(0,255,163,.09),rgba(56,189,248,.08));border:1px solid var(--line);border-radius:18px;padding:26px;margin-bottom:22px}
  .hero h1{margin:0 0 8px;font-size:clamp(24px,3.6vw,38px);line-height:1.15}
  .hero p{margin:0 0 14px;color:var(--mut);max-width:820px}
  .stats{display:flex;gap:12px;flex-wrap:wrap}
  .stat{background:rgba(13,19,35,.9);border:1px solid var(--line);border-radius:10px;padding:8px 14px;font-size:13px}
  .stat b{color:var(--acc)}
  .filters{display:flex;gap:8px;flex-wrap:wrap;margin:18px 0}
  .fbtn{background:#11192e;color:var(--fg);border:1px solid var(--line);border-radius:999px;padding:8px 16px;font-weight:700;font-size:13px;cursor:pointer}
  .fbtn.active{background:linear-gradient(135deg,var(--acc),var(--blue));color:#041018;border-color:transparent}
  .grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(320px,1fr));gap:16px}
  .card{background:var(--card);border:1px solid var(--line);border-radius:16px;padding:18px;display:flex;flex-direction:column;gap:10px}
  .card-top{display:flex;justify-content:space-between;align-items:center;gap:8px}
  .pill{font-size:11px;font-weight:800;letter-spacing:.05em;color:var(--acc);background:rgba(0,255,163,.1);border:1px solid rgba(0,255,163,.25);padding:3px 9px;border-radius:999px}
  .bundle-pick{font-size:12px;color:var(--gold);font-weight:700;display:flex;align-items:center;gap:6px;cursor:pointer}
  .card h3{margin:0;font-size:17px;line-height:1.3}
  .desc{margin:0;color:var(--mut);font-size:13.5px}
  .deliv{font-size:12px;color:#b8cdf2;background:#0a1020;border:1px solid rgba(56,189,248,.18);padding:8px 10px;border-radius:8px}
  .tags{display:flex;gap:6px;flex-wrap:wrap}
  .tag{font-size:11px;font-family:ui-monospace,monospace;color:#93c5fd;background:#101a33;padding:2px 7px;border-radius:6px}
  .price-row{display:flex;justify-content:space-between;align-items:baseline;gap:8px;margin-top:auto;padding-top:6px}
  .price{font-size:24px;font-weight:900;color:#fff}
  .price small{font-size:12px;color:var(--mut);font-weight:600}
  .btc-note{font-size:12px;color:var(--acc);font-weight:700}
  .rails{display:grid;grid-template-columns:1fr 1fr;gap:7px}
  .rbtn{text-align:center;padding:8px 10px;border-radius:9px;font-weight:700;font-size:12.5px;border:1px solid var(--line)}
  .r-btc{background:linear-gradient(135deg,#00ffa3,#38bdf8);color:#051018;border:0}
  .r-pp{background:#12203b;color:#93c5fd}
  .r-card{background:#151d33;color:#e2e8f0}
  .r-now{background:#181633;color:#d8b4fe}
  .bundle-bar{position:fixed;left:12px;right:12px;bottom:12px;max-width:1180px;margin:0 auto;background:#0b1224;border:1px solid var(--acc);border-radius:16px;padding:14px 18px;display:none;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;box-shadow:0 16px 40px rgba(0,0,0,.6);z-index:40}
  .bundle-bar.show{display:flex}
  .b-title{font-weight:800;font-size:15px}
  .b-sub{font-size:12.5px;color:var(--acc)}
  .b-actions{display:flex;gap:8px;flex-wrap:wrap}
  .preview-btn{width:100%;padding:8px 10px;border-radius:9px;border:1px solid rgba(56,189,248,.38);background:rgba(56,189,248,.1);color:#7dd3fc;font-weight:700;font-size:12.5px;cursor:pointer}
  .preview-btn:hover{background:rgba(56,189,248,.2)}
  .pv-backdrop{position:fixed;inset:0;background:rgba(3,6,15,.82);z-index:90;display:none;align-items:center;justify-content:center;padding:18px}
  .pv-backdrop.open{display:flex}
  .pv-modal{background:#0b1224;border:1px solid rgba(0,255,163,.45);border-radius:18px;max-width:740px;width:100%;max-height:88vh;overflow:auto;padding:22px;box-shadow:0 24px 64px rgba(0,0,0,.7)}
  .pv-btn{background:#11192e;color:var(--fg);border:1px solid var(--line);border-radius:999px;padding:7px 14px;font-weight:700;font-size:13px;cursor:pointer}
  .pv-btn-go{background:linear-gradient(135deg,var(--acc),var(--blue));color:#041018;border:0}
  .pv-pre{background:#050811;border:1px solid #1d2a44;border-radius:10px;padding:12px;font-size:12px;color:#a7f3d0;white-space:pre-wrap;word-break:break-word;margin:10px 0}
</style>
</head>
<body>
<header class="top">
  <a class="brand" href="/">⚡ ZeusAI Unicorn Marketplace</a>
  <nav class="nav">
    <a href="/">Home</a>
    <a href="/flagship" style="color:var(--acc);font-weight:800">⭐ Top 3 Flagship</a>
    <a href="/index/ai-readiness" style="color:#7dd3fc;font-weight:700">🌍 World Index</a>
    <a href="/install/mcp">🤖 MCP (27)</a>
    <a href="/install/github-action">⚙️ GitHub Action</a>
    <a href="/services">Services</a>
    <a href="/social-network">Social</a>
    <a href="/academy">Verifiable Academy</a>
    <a href="/login">Account / Login</a>
  </nav>
</header>

<main class="wrap">
  <section class="hero">
    <h1>Bundles — compose modules from the one ZeusAI catalog</h1>
    <p>Every Unicorn module on our server is packaged for instant autonomous fulfillment (ASPE/1.0 workspace + Ed25519 receipt). Select any <b>2–3 modules for -15%</b> or <b>4+ modules for -25% Synergy Savings</b> — plus an extra <b>-10% with Bitcoin</b>.</p>
    <div class="stats">
      <div class="stat"><b>${shelfCount()}</b> offers on the one public shelf · ${products.length} bundle modules below</div>
      <div class="stat"><b>3 Active Rails:</b> BTC (-10%) · PayPal · NOWPayments (Card &amp; 300+ Crypto)</div>
      <div class="stat"><b>Instant Delivery:</b> ASPE/1.0 + Ed25519 Proof</div>
      <div class="stat"><a href="/flagship" style="color:var(--gold);font-weight:800">⭐ Not sure where to start? Top 3 Flagship →</a></div>
      <div class="stat"><button type="button" class="btn btn-ghost" data-live-inspect="/api/v1/catalog" data-live-title="Live JSON Catalog API" style="color:var(--acc);font-weight:700;background:transparent;border:0;cursor:pointer;padding:0">Live JSON Catalog API →</button></div>
    </div>
  </section>

  <div class="filters">
    <button type="button" class="fbtn active" data-filter="all">All ${products.length} Expansion Modules</button>
    <button type="button" class="fbtn" data-filter="unicorn">⚡ Unicorn SaaS / API (${products.filter((p) => String(p.id).startsWith('unicorn:')).length})</button>
    <button type="button" class="fbtn" data-filter="academy">🎓 Modular Academy &amp; Team (${products.filter((p) => String(p.id).startsWith('academy:')).length})</button>
  </div>

  <section class="grid" id="productGrid">
    ${cardsHtml}
  </section>
</main>

<div class="bundle-bar" id="bundleBar">
  <div>
    <div class="b-title" id="bundleTitle">Custom Autonomous Bundle</div>
    <div class="b-sub" id="bundleSub">Select 2+ modules to unlock Synergy Savings</div>
  </div>
  <div class="b-actions" id="bundleActions">
    <a class="rbtn r-btc" id="bBtc" href="#">⚡ Buy Bundle BTC (-10%)</a>
    <a class="rbtn r-pp" id="bPp" href="#">PayPal</a>
    <a class="rbtn r-card" id="bCard" href="#">Card</a>
    <a class="rbtn r-now" id="bNow" href="#">NOWPayments</a>
  </div>
</div>

<div class="pv-backdrop" id="pvBackdrop" role="dialog" aria-modal="true" aria-labelledby="pvTitle">
  <div class="pv-modal">
    <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;margin-bottom:10px">
      <h2 id="pvTitle" style="margin:0;font-size:20px">Live Service Preview</h2>
      <button type="button" id="pvCloseBtn" class="pv-btn">✕ Close</button>
    </div>
    <form id="pvCustomizeForm" style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:12px">
      <input id="pvDomainInp" type="text" placeholder="Optional: your-domain.com (injects live audit data)" style="flex:1;min-width:210px;padding:9px 11px;border-radius:8px;border:1px solid #273759;background:#101930;color:#fff;font-size:13px">
      <button type="submit" class="pv-btn pv-btn-go">Personalize Preview →</button>
    </form>
    <div id="pvBody" style="font-size:13.5px;color:#cbd5e1">Loading live preview…</div>
  </div>
</div>

<script${nonceAttr}>
(function(){
  try{if(window.trustedTypes&&window.trustedTypes.createPolicy&&!window.trustedTypes.defaultPolicy){window.trustedTypes.createPolicy('default',{createHTML:function(s){return String(s);},createScriptURL:function(s){return String(s);},createScript:function(s){return String(s);}});}}catch(_){}

  var filterBtns = document.querySelectorAll('.filters .fbtn[data-filter]');
  var cards = document.querySelectorAll('#productGrid .card');
  filterBtns.forEach(function(btn){
    btn.addEventListener('click', function(){
      filterBtns.forEach(function(b){ b.classList.remove('active'); });
      btn.classList.add('active');
      var f = btn.getAttribute('data-filter');
      cards.forEach(function(c){
        c.style.display = (f === 'all' || c.getAttribute('data-cat') === f) ? 'flex' : 'none';
      });
    });
  });

  var cbs = document.querySelectorAll('.bundle-cb');
  var bar = document.getElementById('bundleBar');
  var bTitle = document.getElementById('bundleTitle');
  var bSub = document.getElementById('bundleSub');
  function updateBundle(){
    var selected = [];
    cbs.forEach(function(cb){ if(cb.checked) selected.push(cb.value); });
    if(!selected.length){ bar.classList.remove('show'); return; }
    bar.classList.add('show');
    fetch('/api/ecosystem/quote-bundle', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ skus: selected })
    }).then(function(r){ return r.json(); }).then(function(q){
      if(!q || !q.ok) return;
      bTitle.textContent = q.itemCount + ' Module' + (q.itemCount > 1 ? 's' : '') + ' Selected — $' + Number(q.finalUsd || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' USD';
      bSub.textContent = (q.synergyDiscountPct > 0 ? ('Synergy Discount -' + q.synergyDiscountPct + '% applied (was $' + Number(q.subtotalUsd || 0).toFixed(2) + ') · ') : '') + 'BTC Direct: $' + Number(q.btcFinalUsd || 0).toFixed(2) + ' (-10%)';
      document.getElementById('bBtc').href = q.rails.btc;
      document.getElementById('bPp').href = q.rails.paypal;
      document.getElementById('bCard').href = q.rails.card;
      document.getElementById('bNow').href = q.rails.nowpayments;
    }).catch(function(){});
  }
  cbs.forEach(function(cb){ cb.addEventListener('change', updateBundle); });

  var pvBackdrop = document.getElementById('pvBackdrop');
  var pvTitle = document.getElementById('pvTitle');
  var pvBody = document.getElementById('pvBody');
  var pvClose = document.getElementById('pvCloseBtn');
  var pvForm = document.getElementById('pvCustomizeForm');
  var pvDom = document.getElementById('pvDomainInp');
  var activePreviewSku = '';

  function escH(s){return String(s==null?'':s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');}
  function loadLivePreview(sku, domain){
    activePreviewSku = sku;
    if(!pvBackdrop || !pvBody) return;
    pvBackdrop.classList.add('open');
    if(pvTitle) pvTitle.textContent = '👁️ Live Preview · ' + sku;
    pvBody.textContent = 'Generating live SHA-256 preview blueprint & Synergy Bundle quote…';
    fetch('/api/demo/live-preview', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ serviceId: sku, domain: domain || '' })
    }).then(function(r){ return r.json(); }).then(function(d){
      if(!d || !d.ok){ pvBody.textContent = 'Could not generate preview (' + escH(d && d.error || 'error') + ').'; return; }
      if(pvTitle) pvTitle.textContent = '👁️ ' + (d.service && d.service.title ? d.service.title : sku);
      var rails = d.checkoutRails || {};
      var bun = d.synergyBundle;
      var gExp = bun && bun.growthExperiment ? bun.growthExperiment : null;
      var sendPvCego = function(evt){
        if(!gExp) return;
        try{
          var p = JSON.stringify({ experimentId: gExp.experimentId, variantId: gExp.variantId, event: evt });
          if(navigator.sendBeacon) navigator.sendBeacon('/api/growth/telemetry', new Blob([p], { type: 'application/json' }));
        }catch(_){}
      };
      if(gExp) sendPvCego('impression');
      var bunHtml = bun ? ('<div style="margin:12px 0;padding:12px;border-radius:10px;background:rgba(0,255,163,.09);border:1px solid rgba(0,255,163,.35)">'
        + '<b style="color:#00ffa3">' + escH(bun.hookBadge || ('🔥 Synergy Bundle Upgrade (-' + bun.discountPct + '% + -10% BTC)')) + ':</b> '
        + escH(bun.hookHeadline || ('Add ' + bun.companionId + ' — Pay $' + Number(bun.bundleBtcUsd).toFixed(2) + ' BTC (save $' + Number(bun.savingsUsd).toFixed(2) + ')')) + '<br/>'
        + '<a class="rbtn r-btc" data-pv-bun-co="1" style="display:inline-block;margin-top:8px" href="' + escH(bun.btcCheckoutUrl) + '">' + escH(bun.hookCtaLabel || ('⚡ Unlock Sealed 2-Module Bundle ($' + Number(bun.bundleBtcUsd).toFixed(2) + ' BTC) →')) + '</a></div>') : '';
      pvBody.innerHTML = '<div style="font-size:12px;color:#8fa5cc;margin-bottom:8px">Preview Fingerprint: <code>' + escH(d.previewFingerprint) + '</code> · Catalog: ' + Number(d.totalCatalogSkus || 0) + ' Live SKUs</div>'
        + '<pre class="pv-pre">' + escH(d.sampleDeliverablePreview || '') + '</pre>'
        + bunHtml
        + '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px">'
        + (rails.bitcoinDirect ? ('<a class="rbtn r-btc" href="' + escH(rails.bitcoinDirect.url) + '">⚡ ' + escH(rails.bitcoinDirect.label) + '</a>') : '')
        + (rails.paypal ? ('<a class="rbtn r-pp" href="' + escH(rails.paypal.url) + '">' + escH(rails.paypal.label) + '</a>') : '')
        + (rails.nowpayments ? ('<a class="rbtn r-now" href="' + escH(rails.nowpayments.url) + '">' + escH(rails.nowpayments.label) + '</a>') : '')
        + '</div>';
      var bunLink = pvBody.querySelector('[data-pv-bun-co]');
      if(bunLink) bunLink.addEventListener('click', function(){ sendPvCego('checkout_click'); });
    }).catch(function(){ pvBody.textContent = 'Network error loading live preview.'; });
  }

  document.addEventListener('click', function(ev){
    var b = ev.target && ev.target.closest && ev.target.closest('button[data-preview-sku]');
    if(b) loadLivePreview(b.getAttribute('data-preview-sku'), pvDom ? pvDom.value : '');
  });
  if(pvClose && pvBackdrop) pvClose.addEventListener('click', function(){ pvBackdrop.classList.remove('open'); });
  if(pvBackdrop) pvBackdrop.addEventListener('click', function(ev){ if(ev.target === pvBackdrop) pvBackdrop.classList.remove('open'); });
  if(pvForm) pvForm.addEventListener('submit', function(ev){ ev.preventDefault(); if(activePreviewSku) loadLivePreview(activePreviewSku, pvDom ? pvDom.value : ''); });
})();
</script>
${liveInspect.scriptTag(nonce)}
</body>
</html>`;
}

module.exports = {
  renderMarketplaceHtml,
};
