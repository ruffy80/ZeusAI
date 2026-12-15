// =====================================================================
// OWNERSHIP: Acest fișier este proprietatea exclusivă a lui Vladoi Ionut
// Email: vladoi_ionut@yahoo.com
// BTC Address: bc1q4f7e66z87mdfj56kz0dj5hvcnpmh0qh4wuv22e
// Module: Enterprise B2B Tax Invoice, GDPR DPA/SLA Pack & 1-Line Viral Embed Widget
// =====================================================================

'use strict';

const crypto = require('crypto');

const DOMAIN = (process.env.PUBLIC_APP_URL || 'https://zeusai.pro')
  .replace(/^['"]|['"]$/g, '')
  .replace(/\/+$/, '');
const OWNER_EMAIL = process.env.OWNER_EMAIL || 'vladoi_ionut@yahoo.com';

function escHtml(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function buildEmbedWidgetJs() {
  return `(function(){
  'use strict';
  var scriptEl = document.currentScript;
  var ref = (scriptEl && scriptEl.getAttribute('data-ref')) || '';
  var mountId = (scriptEl && scriptEl.getAttribute('data-target')) || '';
  var host = mountId ? document.getElementById(mountId) : null;
  if (!host) {
    host = document.createElement('div');
    host.id = 'zeusai-embed-audit-' + Math.random().toString(36).slice(2, 7);
    if (scriptEl && scriptEl.parentNode) scriptEl.parentNode.insertBefore(host, scriptEl.nextSibling);
    else document.body.appendChild(host);
  }
  var root = host.attachShadow ? host.attachShadow({ mode: 'open' }) : host;
  var wrap = document.createElement('div');
  wrap.style.cssText = 'font-family:system-ui,-apple-system,sans-serif;background:#0e0d1d;color:#eaf0ff;border:1px solid rgba(138,92,255,.4);border-radius:14px;padding:16px;max-width:520px;box-shadow:0 12px 32px rgba(0,0,0,.35)';
  wrap.innerHTML = '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px">'
    + '<strong style="font-size:15px">Free Instant Website &amp; AI Readiness Audit</strong>'
    + '<span style="font-size:11px;padding:3px 8px;border-radius:99px;background:rgba(138,92,255,.22);color:#c4b5fd">ZeusAI Live</span>'
    + '</div>'
    + '<div style="font-size:12.5px;color:#b7c0e0;margin-bottom:10px">Run a real 12-point SEO, AI-Search (/llms.txt, AI bots) &amp; Security scan in seconds.</div>'
    + '<form style="display:flex;gap:8px;flex-wrap:wrap">'
    + '<input type="url" placeholder="https://your-site.com" required style="flex:1;min-width:190px;padding:9px 11px;border-radius:8px;border:1px solid rgba(255,255,255,.18);background:#171530;color:#fff;font-size:13px"/>'
    + '<button type="submit" style="padding:9px 14px;border-radius:8px;border:0;background:linear-gradient(135deg,#8a5cff,#00d4ff);color:#090915;font-weight:700;font-size:13px;cursor:pointer">Scan Free →</button>'
    + '</form>'
    + '<div data-out style="margin-top:10px;font-size:12.5px;line-height:1.5"></div>';
  root.appendChild(wrap);
  var form = wrap.querySelector('form');
  var inp = wrap.querySelector('input');
  var out = wrap.querySelector('[data-out]');
  form.addEventListener('submit', function(ev){
    ev.preventDefault();
    var u = (inp.value || '').trim();
    if (!u) return;
    if (!/^https?:\\/\\//i.test(u)) u = 'https://' + u;
    out.textContent = 'Scanning ' + u + ' live…';
    fetch('${DOMAIN}/api/magnet/instant-audit-teaser', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url: u })
    }).then(function(r){ return r.json(); }).then(function(d){
      while (out.firstChild) out.removeChild(out.firstChild);
      if (!d || !d.ok) { out.textContent = 'Unable to scan URL — enter a public https:// domain.'; return; }
      var h = document.createElement('div');
      h.style.fontWeight = '700';
      h.textContent = d.host + ' · Score: ' + d.liveScore + '/100 (' + d.checksPassed + '/' + d.checksTotal + ' passed)';
      out.appendChild(h);
      var a = document.createElement('a');
      var refQ = ref ? ('&ref=' + encodeURIComponent(ref)) : '';
      a.href = '${DOMAIN}/checkout/?plan=' + encodeURIComponent((d.instantActivation && d.instantActivation.recommendedServiceId) || 'instant-website-audit') + '&add=instant-seo-content-pack&url=' + encodeURIComponent(u) + refQ + '&rail=btc';
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      a.style.cssText = 'display:inline-block;margin-top:8px;margin-right:8px;padding:8px 12px;border-radius:8px;background:#10b981;color:#04120c;font-weight:700;text-decoration:none;font-size:12.5px';
      a.textContent = 'Fix Gaps (-15% Bundle + -10% BTC) →';
      out.appendChild(a);
      var rLink = document.createElement('a');
      rLink.href = '${DOMAIN}/audit/' + encodeURIComponent(d.host || '') + (ref ? ('?ref=' + encodeURIComponent(ref)) : '');
      rLink.target = '_blank';
      rLink.rel = 'noopener noreferrer';
      rLink.style.cssText = 'display:inline-block;margin-top:8px;padding:8px 12px;border-radius:8px;background:rgba(255,255,255,.1);color:#eaf0ff;font-weight:700;text-decoration:none;font-size:12.5px';
      rLink.textContent = 'View Full Report & OG Card';
      out.appendChild(rLink);
    }).catch(function(){ out.textContent = 'Network error — retry scan.'; });
  });
})();`;
}

function buildTrustSealJs() {
  return `(function(){
  'use strict';
  var scriptEl = document.currentScript;
  var rawDomain = (scriptEl && scriptEl.getAttribute('data-domain')) || '';
  var ref = String((scriptEl && scriptEl.getAttribute('data-ref')) || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 40);
  var mountId = (scriptEl && scriptEl.getAttribute('data-target')) || '';
  var theme = String((scriptEl && scriptEl.getAttribute('data-theme')) || 'dark').toLowerCase();
  var domain = String(rawDomain || (window.location && window.location.hostname) || 'zeusai.pro')
    .trim().toLowerCase().replace(/^https?:\\/\\//, '').replace(/\\/.*$/, '').replace(/[^a-z0-9.-]/g, '').slice(0, 64);
  if (!domain || domain === 'localhost' || /^127\\./.test(domain)) domain = 'zeusai.pro';
  var host = mountId ? document.getElementById(mountId) : null;
  if (!host) {
    host = document.createElement('div');
    host.id = 'zeusai-trust-seal-' + Math.random().toString(36).slice(2, 7);
    if (scriptEl && scriptEl.parentNode) scriptEl.parentNode.insertBefore(host, scriptEl.nextSibling);
    else if (document.body) document.body.appendChild(host);
  }
  var root = host.attachShadow ? host.attachShadow({ mode: 'open' }) : host;
  var isLight = theme === 'light';
  var card = document.createElement('div');
  card.style.cssText = 'font-family:system-ui,-apple-system,Segoe UI,sans-serif;display:inline-flex;flex-direction:column;gap:8px;padding:12px 14px;border-radius:14px;max-width:340px;border:1px solid ' + (isLight ? '#cbd5e1' : 'rgba(0,255,163,.35)') + ';background:' + (isLight ? '#ffffff' : '#0b1020') + ';color:' + (isLight ? '#0f172a' : '#eaf0ff') + ';box-shadow:0 10px 26px rgba(0,0,0,.22)';

  var topRow = document.createElement('div');
  topRow.style.cssText = 'display:flex;align-items:center;justify-content:space-between;gap:10px';
  var titleEl = document.createElement('strong');
  titleEl.style.fontSize = '13px';
  titleEl.textContent = 'ZeusAI Verified AI-Readiness';
  var scorePill = document.createElement('span');
  scorePill.style.cssText = 'font-size:11.5px;font-weight:800;padding:3px 8px;border-radius:99px;background:rgba(56,189,248,.16);color:#38bdf8';
  scorePill.textContent = 'Live Scan Ready';
  topRow.appendChild(titleEl);
  topRow.appendChild(scorePill);
  card.appendChild(topRow);

  var badgeImg = document.createElement('img');
  badgeImg.setAttribute('src', '${DOMAIN}/api/magnet/badge?domain=' + encodeURIComponent(domain));
  badgeImg.setAttribute('alt', 'ZeusAI Live AI-Readiness Badge for ' + domain);
  badgeImg.setAttribute('loading', 'lazy');
  badgeImg.setAttribute('decoding', 'async');
  badgeImg.style.cssText = 'height:24px;width:auto;align-self:flex-start';
  card.appendChild(badgeImg);

  var subEl = document.createElement('div');
  subEl.style.cssText = 'font-size:11.5px;color:' + (isLight ? '#475569' : '#93a8cf');
  subEl.textContent = domain + ' · 12-point live AI-Search & Security verification';
  card.appendChild(subEl);

  var linkRow = document.createElement('div');
  linkRow.style.cssText = 'display:flex;gap:8px;flex-wrap:wrap;font-size:11.5px;font-weight:700';
  var refQ = ref ? ('?ref=' + encodeURIComponent(ref)) : '';
  var aReport = document.createElement('a');
  aReport.setAttribute('href', '${DOMAIN}/audit/' + encodeURIComponent(domain) + refQ);
  aReport.setAttribute('target', '_blank');
  aReport.setAttribute('rel', 'noopener noreferrer');
  aReport.style.cssText = 'color:#10b981;text-decoration:none';
  aReport.textContent = 'Live Report →';
  var aIdx = document.createElement('a');
  aIdx.setAttribute('href', '${DOMAIN}/index/ai-readiness' + refQ);
  aIdx.setAttribute('target', '_blank');
  aIdx.setAttribute('rel', 'noopener noreferrer');
  aIdx.style.cssText = 'color:#38bdf8;text-decoration:none';
  aIdx.textContent = 'World Index';
  linkRow.appendChild(aReport);
  linkRow.appendChild(aIdx);
  card.appendChild(linkRow);
  root.appendChild(card);

  fetch('${DOMAIN}/api/aiwi/index?q=' + encodeURIComponent(domain) + '&limit=10')
    .then(function(r){ return r.json(); })
    .then(function(d){
      if (!d || !d.ok || !Array.isArray(d.entries)) return;
      var hit = null;
      for (var i = 0; i < d.entries.length; i += 1) {
        if (d.entries[i] && d.entries[i].host === domain) { hit = d.entries[i]; break; }
      }
      if (!hit || hit.status !== 'scanned' || typeof hit.score !== 'number') return;
      var sc = Number(hit.score);
      var col = sc >= 85 ? '#10b981' : (sc >= 60 ? '#f59e0b' : '#ef4444');
      scorePill.textContent = sc + '/100' + (hit.rank ? (' · #' + hit.rank) : '');
      scorePill.style.color = col;
      scorePill.style.background = 'rgba(16,185,129,.14)';
      subEl.textContent = domain + ' · ' + Number(hit.passedCount || 0) + '/' + Number(hit.checksTotal || 12) + ' checks' + (hit.hasLlmsTxt ? ' · /llms.txt ✓' : ' · No /llms.txt');
      if (sc < 90) {
        var aFix = document.createElement('a');
        aFix.setAttribute('href', '${DOMAIN}/tools/ai-readiness-audit?url=' + encodeURIComponent('https://' + domain) + (ref ? ('&ref=' + encodeURIComponent(ref)) : ''));
        aFix.setAttribute('target', '_blank');
        aFix.setAttribute('rel', 'noopener noreferrer');
        aFix.style.cssText = 'color:#fbbf24;text-decoration:none';
        aFix.textContent = 'Fix Gaps →';
        linkRow.appendChild(aFix);
      }
    }).catch(function(){});
})();`;
}

function buildWorldTickerJs() {
  return `(function(){
  'use strict';
  var scriptEl = document.currentScript;
  var ref = String((scriptEl && scriptEl.getAttribute('data-ref')) || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 40);
  var cat = String((scriptEl && scriptEl.getAttribute('data-category')) || 'all').replace(/[^a-z0-9_-]/gi, '').slice(0, 24) || 'all';
  var rawLim = Number((scriptEl && scriptEl.getAttribute('data-limit')) || 8);
  var limit = Math.max(4, Math.min(12, isNaN(rawLim) ? 8 : rawLim));
  var mountId = (scriptEl && scriptEl.getAttribute('data-target')) || '';
  var host = mountId ? document.getElementById(mountId) : null;
  if (!host) {
    host = document.createElement('div');
    host.id = 'zeusai-world-ticker-' + Math.random().toString(36).slice(2, 7);
    if (scriptEl && scriptEl.parentNode) scriptEl.parentNode.insertBefore(host, scriptEl.nextSibling);
    else if (document.body) document.body.appendChild(host);
  }
  var root = host.attachShadow ? host.attachShadow({ mode: 'open' }) : host;
  var refQ = ref ? ('?ref=' + encodeURIComponent(ref)) : '';

  var bar = document.createElement('div');
  bar.style.cssText = 'font-family:system-ui,-apple-system,Segoe UI,sans-serif;display:flex;align-items:center;gap:10px;overflow-x:auto;padding:10px 14px;border-radius:12px;background:#080d1a;border:1px solid rgba(56,189,248,.32);color:#eaf0ff;white-space:nowrap';

  var brandLink = document.createElement('a');
  brandLink.setAttribute('href', '${DOMAIN}/index/ai-readiness' + refQ);
  brandLink.setAttribute('target', '_blank');
  brandLink.setAttribute('rel', 'noopener noreferrer');
  brandLink.style.cssText = 'font-size:12px;font-weight:800;color:#00ffa3;text-decoration:none;flex-shrink:0';
  brandLink.textContent = '⚡ AI-Readiness World Index';
  bar.appendChild(brandLink);

  var itemsWrap = document.createElement('div');
  itemsWrap.style.cssText = 'display:inline-flex;align-items:center;gap:8px;flex:1';
  var loadingSpan = document.createElement('span');
  loadingSpan.style.cssText = 'font-size:12px;color:#93a8cf';
  loadingSpan.textContent = 'Loading live global rankings…';
  itemsWrap.appendChild(loadingSpan);
  bar.appendChild(itemsWrap);

  var ctaLink = document.createElement('a');
  ctaLink.setAttribute('href', '${DOMAIN}/tools/ai-readiness-audit' + refQ);
  ctaLink.setAttribute('target', '_blank');
  ctaLink.setAttribute('rel', 'noopener noreferrer');
  ctaLink.style.cssText = 'font-size:11.5px;font-weight:800;padding:5px 10px;border-radius:99px;background:linear-gradient(135deg,#00ffa3,#38bdf8);color:#041018;text-decoration:none;flex-shrink:0';
  ctaLink.textContent = 'Scan Your Site →';
  bar.appendChild(ctaLink);
  root.appendChild(bar);

  fetch('${DOMAIN}/api/aiwi/index?scannedOnly=1&limit=' + limit + '&category=' + encodeURIComponent(cat))
    .then(function(r){ return r.json(); })
    .then(function(d){
      while (itemsWrap.firstChild) itemsWrap.removeChild(itemsWrap.firstChild);
      var list = (d && d.ok && Array.isArray(d.entries)) ? d.entries : [];
      if (!list.length) {
        var emptyEl = document.createElement('span');
        emptyEl.style.cssText = 'font-size:12px;color:#93a8cf';
        emptyEl.textContent = 'Live 12-point global benchmark active';
        itemsWrap.appendChild(emptyEl);
        return;
      }
      for (var i = 0; i < list.length; i += 1) {
        var e = list[i];
        var chip = document.createElement('a');
        chip.setAttribute('href', '${DOMAIN}/audit/' + encodeURIComponent(e.host) + refQ);
        chip.setAttribute('target', '_blank');
        chip.setAttribute('rel', 'noopener noreferrer');
        var sc = Number(e.score || 0);
        var col = sc >= 85 ? '#00ffa3' : (sc >= 60 ? '#fbbf24' : '#f87171');
        chip.style.cssText = 'display:inline-flex;align-items:center;gap:5px;padding:4px 9px;border-radius:99px;background:#101930;border:1px solid #1d2a44;color:#eaf0ff;font-size:11.5px;font-weight:700;text-decoration:none';
        var rk = document.createElement('span');
        rk.style.color = '#93a8cf';
        rk.textContent = e.rank ? ('#' + e.rank) : '•';
        var hn = document.createElement('span');
        hn.textContent = e.host;
        var sv = document.createElement('span');
        sv.style.color = col;
        sv.textContent = sc + '/100';
        chip.appendChild(rk);
        chip.appendChild(hn);
        chip.appendChild(sv);
        itemsWrap.appendChild(chip);
      }
    }).catch(function(){});
})();`;
}

function getSdkAndEmbedManifest(refCode) {
  const cleanRef = String(refCode || '').trim().replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 40);
  const refAttr = cleanRef ? ` data-ref="${cleanRef}"` : '';
  const embedScript = `<script src="${DOMAIN}/embed/zeus-audit.js"${refAttr}></script>`;
  const sealScript = `<script src="${DOMAIN}/embed/zeus-seal.js" data-domain="your-site.com"${refAttr}></script>`;
  const tickerScript = `<script src="${DOMAIN}/embed/zeus-ticker.js"${refAttr}></script>`;
  return {
    ok: true,
    domain: DOMAIN,
    mcpServer: {
      registryName: 'io.github.ruffy80/zeusai-unicorn-mcp',
      endpoint: `${DOMAIN}/api/mcp`,
      installPageUrl: `${DOMAIN}/install/mcp`,
      transport: 'streamable-http',
      toolsCount: 27,
    },
    sdks: {
      nodejs: {
        packageName: '@zeusai/sdk',
        githubPackageName: '@ruffy80/zeusai-sdk',
        version: '1.0.0',
        pathInRepo: 'packages/zeusai-sdk',
        directInstallCommand: `npm install ${DOMAIN}/sdk/zeusai-sdk.tgz`,
        githubPackageCommand: 'npm install @ruffy80/zeusai-sdk --registry=https://npm.pkg.github.com',
        tarballUrl: `${DOMAIN}/sdk/zeusai-sdk.tgz`,
        installSnippet: 'const { ZeusAI } = require("@zeusai/sdk");',
      },
      python: {
        packageName: 'zeusai',
        version: '1.0.0',
        pathInRepo: 'packages/zeusai-python',
        directInstallCommand: `pip install --extra-index-url ${DOMAIN}/sdk/simple/ zeusai`,
        wheelInstallCommand: `pip install ${DOMAIN}/sdk/zeusai-1.0.0-py3-none-any.whl`,
        simpleIndexUrl: `${DOMAIN}/sdk/simple/`,
        wheelUrl: `${DOMAIN}/sdk/zeusai-1.0.0-py3-none-any.whl`,
        installSnippet: 'from zeusai import ZeusAI',
      },
      checksumsUrl: `${DOMAIN}/sdk/SHA256SUMS.txt`,
    },
    viralEmbedWidget: {
      scriptUrl: `${DOMAIN}/embed/zeus-audit.js`,
      htmlSnippet: embedScript,
      wordpressSnippet: `<!-- Paste in WordPress Custom HTML block or Footer -->\n${embedScript}`,
      shopifySnippet: `<!-- Paste in Shopify theme.liquid before </body> -->\n${embedScript}`,
      affiliateAttributionPct: 10,
      friendDiscountPct: 10,
    },
    trustSealWidget: {
      scriptUrl: `${DOMAIN}/embed/zeus-seal.js`,
      htmlSnippet: sealScript,
      description: 'Self-updating Shadow-DOM Verified AI-Readiness Trust Seal with automatic 10% BTC affiliate attribution',
    },
    worldTickerWidget: {
      scriptUrl: `${DOMAIN}/embed/zeus-ticker.js`,
      htmlSnippet: tickerScript,
      description: 'Live horizontal Global AI-Readiness World Index Top-8 ticker for tech blogs, newsletters & agencies',
    },
    githubAction: {
      installPageUrl: `${DOMAIN}/install/github-action`,
      workflowDownloadUrl: `${DOMAIN}/install/github-action.yml`,
      description: 'Zero-key GitHub Actions CI/CD AI-Readiness gate posting live 12-point scorecards into PR summaries',
    },
  };
}

function getEnterpriseCompliancePack() {
  return {
    ok: true,
    protocol: 'ECP/1.0',
    organization: 'ZeusAI / Unicorn',
    ownerContact: OWNER_EMAIL,
    domain: DOMAIN,
    gdprDpa: {
      dataMinimization: true,
      buyerEmailOptionalAtCheckout: true,
      zeroPiiPublicTreasury: true,
      dpaUrl: `${DOMAIN}/legal/dpa`,
      subprocessors: ['Hetzner Online GmbH (EU — Helsinki)', 'Groq / OpenRouter (optional cloud LLM rails)', 'Local Sovereign Ollama (EU on-box zero-egress inference)'],
    },
    sla: {
      slaUrl: `${DOMAIN}/legal/sla`,
      targetUptimePct: 99.9,
      canaryAutoRollbackSec: 5,
      zeroCveSupplyChainVerified: true,
      ed25519VerifiableReceipts: true,
      backupEngine: 'Daily SQLite WAL checkpoint + AES-256-CBC archive + optional S3/R2 off-site sync',
    },
    invoicing: {
      b2bPrintableInvoicePattern: `${DOMAIN}/invoice/{orderId}?access_token={accessToken}`,
      supportsVatAndCompanyFields: true,
      settlementRails: ['Bitcoin Direct On-Chain (-10%)', 'PayPal Live', 'NOWPayments Live (Multi-Crypto + Card)'],
    },
  };
}

function renderB2BInvoiceHtml(order, aspeInstance) {
  const ord = order || {};
  const invoiceNo = 'INV-' + String(ord.orderId || 'UNKNOWN').toUpperCase();
  const issuedAt = ord.paid_at || ord.created_at || new Date().toISOString();
  const status = String(ord.status || 'pending').toUpperCase();
  const items = (ord.bundle && Array.isArray(ord.bundle.items) && ord.bundle.items.length)
    ? ord.bundle.items
    : [{ id: ord.serviceId || 'service', name: ord.serviceName || ord.serviceId || 'ZeusAI Autonomous Service', listPriceUsd: Number(ord.unit_price_full_fiat || ord.subtotal_fiat || 0) }];

  const rowsHtml = items.map((it) => `<tr>
    <td>${escHtml(it.name || it.id)}</td>
    <td style="font-family:monospace;font-size:12px">${escHtml(it.id)}</td>
    <td style="text-align:right">${Number(it.listPriceUsd || 0).toFixed(2)} ${escHtml(ord.currency || 'USD')}</td>
  </tr>`).join('');

  const txid = (Array.isArray(ord.txids) && ord.txids[0]) || (ord.paid_via ? ('rail:' + ord.paid_via) : 'pending');
  const sigShort = ord.signature ? String(ord.signature).slice(0, 48) + '…' : 'Ed25519-pending';
  const aspeBlock = aspeInstance
    ? `<div class="box"><strong>ASPE/1.0 Autonomous Execution Proof</strong><br/>Workspace: <code>${escHtml(aspeInstance.workspaceId)}</code> · Modules Activated: <code>${escHtml((aspeInstance.modulesActivated || []).join(', '))}</code> · Cycles Executed: <code>${Number(aspeInstance.cyclesExecuted || 1)}</code></div>`
    : '';

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8"/>
  <meta name="viewport" content="width=device-width,initial-scale=1"/>
  <title>ZeusAI B2B Tax Invoice · ${escHtml(invoiceNo)}</title>
  <style>
    body{font-family:system-ui,-apple-system,sans-serif;background:#f7f8fc;color:#111827;margin:0;padding:24px}
    .sheet{max-width:820px;margin:0 auto;background:#fff;border:1px solid #e5e7eb;border-radius:12px;padding:32px;box-shadow:0 8px 28px rgba(0,0,0,.06)}
    .row{display:flex;justify-content:space-between;gap:16px;flex-wrap:wrap;margin-bottom:20px}
    h1{margin:0;font-size:22px}
    .badge{display:inline-block;padding:4px 10px;border-radius:99px;font-size:12px;font-weight:700;background:${status === 'PAID' ? '#dcfce7;color:#166534' : '#fef3c7;color:#92400e'}}
    table{width:100%;border-collapse:collapse;margin:18px 0}
    th,td{border-bottom:1px solid #e5e7eb;padding:10px 8px;text-align:left;font-size:14px}
    th{background:#f9fafb;font-weight:700}
    .box{background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;padding:12px;font-size:13px;margin-top:14px}
    .btn{padding:10px 16px;border-radius:8px;border:0;background:#111827;color:#fff;font-weight:700;cursor:pointer}
    input{border:1px solid #d1d5db;border-radius:6px;padding:6px 8px;font-size:13px;width:260px}
    @media print{.no-print{display:none!important}body{background:#fff;padding:0}.sheet{box-shadow:none;border:0}}
  </style>
</head>
<body>
  <div class="sheet">
    <div class="row">
      <div>
        <h1>ZeusAI / Unicorn — Commercial Tax Invoice</h1>
        <div style="font-size:13px;color:#4b5563">Invoice No: <strong>${escHtml(invoiceNo)}</strong> · Issued: ${escHtml(issuedAt)}</div>
      </div>
      <div><span class="badge">${escHtml(status)}</span></div>
    </div>
    <div class="row">
      <div>
        <strong>Supplier</strong><br/>
        ZeusAI / Unicorn Sovereign Platform<br/>
        Owner: Vladoi Ionut · ${escHtml(OWNER_EMAIL)}<br/>
        ${escHtml(DOMAIN)}
      </div>
      <div>
        <strong>Bill To (editable before PDF print)</strong><br/>
        <input type="text" placeholder="Company Name / Individual" value="${escHtml((ord.buyer && ord.buyer.email) || '')}"/><br/>
        <input type="text" placeholder="VAT / CUI / Tax ID (optional)" style="margin-top:6px"/>
      </div>
    </div>
    <table>
      <thead><tr><th>Autonomous Service</th><th>SKU</th><th style="text-align:right">List Price</th></tr></thead>
      <tbody>${rowsHtml}</tbody>
      <tfoot>
        <tr><th colspan="2">Total Settled (${escHtml(ord.currency || 'USD')}${ord.bundle ? ` · Bundle -${ord.bundle.discountPct}%` : ''})</th><th style="text-align:right">${Number(ord.subtotal_fiat || 0).toFixed(2)} ${escHtml(ord.currency || 'USD')}</th></tr>
      </tfoot>
    </table>
    <div class="box">
      <strong>Settlement &amp; Cryptographic Receipt</strong><br/>
      Order ID: <code>${escHtml(ord.orderId)}</code> · Rail/TX: <code>${escHtml(txid)}</code><br/>
      Ed25519 Signature: <code>${escHtml(sigShort)}</code>
    </div>
    ${aspeBlock}
    <div class="no-print" style="margin-top:20px;display:flex;gap:10px">
      <button type="button" class="btn" id="printInvoiceBtn">Print / Save as PDF</button>
      <a href="/checkout/${encodeURIComponent(ord.orderId || '')}" style="padding:10px 14px;border-radius:8px;border:1px solid #d1d5db;color:#111827;text-decoration:none;font-size:13px;font-weight:600">← Back to Order</a>
    </div>
  </div>
  <script>document.getElementById('printInvoiceBtn').addEventListener('click',function(){window.print();});</script>
</body>
</html>`;
}

function renderLegalPageHtml(kind) {
  const isDpa = kind === 'dpa';
  const title = isDpa ? 'GDPR Data Processing Agreement (DPA)' : 'Enterprise Service Level Agreement (SLA)';
  const body = isDpa
    ? `<p>ZeusAI / Unicorn adheres strictly to GDPR data minimization principles:</p>
       <ul>
         <li><strong>Email-Optional Checkout:</strong> Buyers may settle and receive Ed25519-signed autonomous deliverables without submitting personal email addresses.</li>
         <li><strong>Zero-PII Public Attestations:</strong> All public endpoints (<code>/.well-known/treasury-autonomy.json</code>, <code>/.well-known/living-organism.json</code>, <code>/.well-known/evolution-ledger.json</code>) strip personal emails, hashes, and tokens.</li>
         <li><strong>Sovereign EU Infrastructure:</strong> Primary compute runs in Helsinki, Finland (Hetzner Online GmbH) with local on-box Ollama inference for zero-egress workloads.</li>
         <li><strong>Data Controller Contact:</strong> ${escHtml(OWNER_EMAIL)}</li>
       </ul>`
    : `<p>ZeusAI / Unicorn Enterprise SLA &amp; Operational Immortality Commitments:</p>
       <ul>
         <li><strong>Availability Target:</strong> 99.9% monthly uptime backed by PM2 cluster mode, Nginx reverse proxy, and automated 5-minute Canary Auto-Rollback (&lt;5s atomic symlink recovery).</li>
         <li><strong>Cryptographic Verifiability:</strong> Every autonomous service activation, evolution ledger entry, and M2M quote is signed with Ed25519.</li>
         <li><strong>Zero-CVE Supply Chain:</strong> Continuous <code>npm audit</code> enforcement and weekly GitHub Actions perpetual audits.</li>
         <li><strong>Backup &amp; Recovery:</strong> Daily SQLite WAL checkpoints and AES-256-CBC state snapshots with off-site S3/R2 sync support.</li>
       </ul>`;
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"/><meta name="viewport" content="width=device-width,initial-scale=1"/><title>ZeusAI · ${escHtml(title)}</title><style>*{box-sizing:border-box}body{font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;background:#070a14;color:#eaf0ff;margin:0;line-height:1.65}header.top{display:flex;justify-content:space-between;align-items:center;gap:14px;flex-wrap:wrap;max-width:1080px;margin:0 auto;padding:16px 20px;border-bottom:1px solid rgba(255,255,255,.08)}.brand{font-weight:800;font-size:18px;color:#fff;text-decoration:none}.nav{display:flex;gap:16px;flex-wrap:wrap;font-size:14px}.nav a{color:#9cb0d4;text-decoration:none}.nav a:hover{color:#fff}main{padding:28px 20px 64px}.card{max-width:820px;margin:0 auto;background:#101326;border:1px solid rgba(138,92,255,.32);border-radius:16px;padding:28px}a{color:#7dd3fc}code{font-family:ui-monospace,monospace;font-size:13px;color:#cbd5e1}</style></head><body><header class="top"><a class="brand" href="/">⚡ ZeusAI</a><nav class="nav"><a href="/">Home</a><a href="/academy">Academy</a><a href="/products">Products</a><a href="/enterprise">Enterprise</a><a href="/pricing">Pricing</a><a href="/witness">Witness Proofs</a><a href="/trust">Trust &amp; Security</a><a href="/account">Account</a></nav></header><main><div class="card"><h1>${escHtml(title)}</h1>${body}<p style="margin-top:24px;display:flex;gap:14px;flex-wrap:wrap"><a href="/academy">← Back to Academy</a><a href="/enterprise">Enterprise</a><a href="/trust">Trust Center</a><a href="/">Home</a></p></div></main></body></html>`;
}

function constantTimeEqual(a, b) {
  const s1 = String(a || '');
  const s2 = String(b || '');
  if (!s1 || !s2 || s1.length !== s2.length) return false;
  try { return crypto.timingSafeEqual(Buffer.from(s1, 'utf8'), Buffer.from(s2, 'utf8')); } catch (_) { return false; }
}

const SDK_RELEASE_BASE = 'https://github.com/ruffy80/ZeusAI/releases/download/sdk-v1.0.0';
const SDK_ASSET_MAP = {
  'zeusai-sdk.tgz': `${SDK_RELEASE_BASE}/zeusai-sdk-1.0.0.tgz`,
  'zeusai-sdk-1.0.0.tgz': `${SDK_RELEASE_BASE}/zeusai-sdk-1.0.0.tgz`,
  'zeusai-1.0.0-py3-none-any.whl': `${SDK_RELEASE_BASE}/zeusai-1.0.0-py3-none-any.whl`,
  'zeusai-1.0.0.tar.gz': `${SDK_RELEASE_BASE}/zeusai-1.0.0.tar.gz`,
  'SHA256SUMS.txt': `${SDK_RELEASE_BASE}/SHA256SUMS.txt`,
};

function getSovereignSdkRedirectUrl(filename) {
  const clean = String(filename || '').replace(/^\/+/, '');
  return SDK_ASSET_MAP[clean] || null;
}

function renderPep503SimpleIndexHtml(pkgName) {
  const norm = String(pkgName || '').trim().toLowerCase();
  if (!norm) {
    return '<!doctype html><html><head><title>ZeusAI Sovereign Python Index</title></head><body><h1>ZeusAI PEP 503 Simple Index</h1><a href="zeusai/">zeusai</a></body></html>';
  }
  if (norm !== 'zeusai') return null;
  return `<!doctype html><html><head><title>Links for zeusai</title></head><body><h1>Links for zeusai</h1>`
    + `<a href="${DOMAIN}/sdk/zeusai-1.0.0-py3-none-any.whl" data-requires-python="&gt;=3.9">zeusai-1.0.0-py3-none-any.whl</a><br/>`
    + `<a href="${DOMAIN}/sdk/zeusai-1.0.0.tar.gz" data-requires-python="&gt;=3.9">zeusai-1.0.0.tar.gz</a><br/>`
    + `</body></html>`;
}

module.exports = {
  buildEmbedWidgetJs,
  buildTrustSealJs,
  buildWorldTickerJs,
  getSdkAndEmbedManifest,
  getEnterpriseCompliancePack,
  renderB2BInvoiceHtml,
  renderLegalPageHtml,
  constantTimeEqual,
  getSovereignSdkRedirectUrl,
  renderPep503SimpleIndexHtml,
};
