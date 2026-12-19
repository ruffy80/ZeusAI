'use strict';

/**
 * MC/1.0 — Executive Mission Control (Real-Truth Revenue & Autonomy Dashboard)
 *
 * Aggregates ONLY real, measured data from orders.jsonl, SAL/1.0, ASRI/1.0,
 * AODE/1.0, ACRE/1.0, and GAES/1.0 receipts — zero fabricated numbers.
 * Protected by adminTokenMiddleware on the API and a clean sessionStorage token
 * gate in the mobile-first HTML UI (Trusted Types compliant).
 */

const fs = require('fs');
const path = require('path');

const PROTOCOL = 'MC/1.0';
const ROOT = path.resolve(__dirname, '../..');
const DEFAULT_ORDERS_FILE = path.join(ROOT, 'data', 'commerce', 'orders.jsonl');
const DEFAULT_GAES_FILE = path.join(ROOT, 'data', 'evolution', 'receipts.jsonl');

function aggregateRealRevenue(ordersFile = DEFAULT_ORDERS_FILE, nowMs = Date.now()) {
  const byId = new Map();
  try {
    if (fs.existsSync(ordersFile)) {
      const lines = fs.readFileSync(ordersFile, 'utf8').split('\n');
      for (const line of lines) {
        if (!line.trim()) continue;
        try {
          const o = JSON.parse(line);
          if (o && o.orderId) byId.set(o.orderId, o);
        } catch (_) {}
      }
    }
  } catch (_) {}

  const DAY_MS = 24 * 60 * 60 * 1000;
  const out = {
    totalOrders: byId.size,
    paidCount: 0,
    pendingCount: 0,
    revokedCount: 0,
    usdToday: 0,
    usd7d: 0,
    usd30d: 0,
    usdAllTime: 0,
    byRail: { btc: 0, paypal: 0, nowpayments: 0, stripe: 0, other: 0 },
    recentPaid: [],
  };

  for (const o of byId.values()) {
    const st = String(o.status || 'pending').toLowerCase();
    if (st === 'paid') {
      out.paidCount += 1;
      const usd = Number(o.subtotal_fiat || 0);
      if (Number.isFinite(usd) && usd > 0) {
        out.usdAllTime += usd;
        const paidMs = Date.parse(o.paid_at || o.created_at || '') || 0;
        const age = paidMs ? (nowMs - paidMs) : Infinity;
        if (age <= DAY_MS) out.usdToday += usd;
        if (age <= 7 * DAY_MS) out.usd7d += usd;
        if (age <= 30 * DAY_MS) out.usd30d += usd;
        const via = String(o.paid_via || 'btc').toLowerCase();
        if (via.includes('paypal')) out.byRail.paypal += usd;
        else if (via.includes('now')) out.byRail.nowpayments += usd;
        else if (via.includes('stripe') || via.includes('card')) out.byRail.stripe += usd;
        else if (via.includes('btc') || via.includes('bitcoin')) out.byRail.btc += usd;
        else out.byRail.other += usd;
      }
      out.recentPaid.push({
        orderId: o.orderId,
        serviceId: o.serviceId,
        usd: Number(o.subtotal_fiat || 0),
        via: o.paid_via || 'btc',
        paidAt: o.paid_at || o.created_at || null,
      });
    } else if (st === 'pending') {
      out.pendingCount += 1;
    } else if (st === 'revoked' || st === 'refunded') {
      out.revokedCount += 1;
    }
  }

  out.usdToday = Math.round(out.usdToday * 100) / 100;
  out.usd7d = Math.round(out.usd7d * 100) / 100;
  out.usd30d = Math.round(out.usd30d * 100) / 100;
  out.usdAllTime = Math.round(out.usdAllTime * 100) / 100;
  out.recentPaid = out.recentPaid.slice(-10).reverse();
  return out;
}

function readLatestGaesReceipt(gaesFile = DEFAULT_GAES_FILE) {
  try {
    if (!fs.existsSync(gaesFile)) return null;
    const lines = fs.readFileSync(gaesFile, 'utf8').trim().split('\n').filter(Boolean);
    if (!lines.length) return null;
    return JSON.parse(lines[lines.length - 1]);
  } catch (_) {
    return null;
  }
}

function getSnapshot(opts = {}) {
  let sal = null;
  try { sal = require('./sovereign-autonomy-loop').getSingularityMatrix(); } catch (_) {}
  let aode = null;
  try { aode = require('./autonomous-organic-distribution').getStatus(); } catch (_) {}
  let acre = null;
  try { acre = require('./abandoned-checkout-recovery').getStatus(); } catch (_) {}

  return {
    ok: true,
    protocol: PROTOCOL,
    generatedAt: new Date().toISOString(),
    revenue: aggregateRealRevenue(opts.ordersFile || DEFAULT_ORDERS_FILE, opts.nowMs || Date.now()),
    autonomy: sal ? sal.autonomy : null,
    runtimeImmunity: sal ? sal.runtimeImmunity : null,
    paymentRails: sal ? sal.paymentRails : null,
    distribution: aode,
    recovery: acre,
    latestGaesReceipt: readLatestGaesReceipt(opts.gaesFile || DEFAULT_GAES_FILE),
  };
}

function renderHtml(nonce) {
  const nonceAttr = nonce ? ` nonce="${String(nonce).replace(/[^a-zA-Z0-9+/=_-]/g, '')}"` : '';
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<title>ZeusAI · Mission Control</title>
<style>
  :root{--bg:#060912;--card:#0e1424;--line:#1e2942;--fg:#e8eeff;--mut:#8fa3c8;--acc:#00ffa3;--warn:#ffd166;--err:#ff5c7c}
  *{box-sizing:border-box}
  body{margin:0;background:var(--bg);color:var(--fg);font:14px/1.5 -apple-system,Segoe UI,Roboto,sans-serif;padding:16px}
  .wrap{max-width:1040px;margin:0 auto}
  h1{margin:0 0 6px;font-size:22px;display:flex;align-items:center;gap:10px}
  .sub{color:var(--mut);margin:0 0 18px;font-size:13px}
  .grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:12px;margin-bottom:14px}
  .card{background:var(--card);border:1px solid var(--line);border-radius:12px;padding:14px}
  .k{font-size:11px;text-transform:uppercase;letter-spacing:.06em;color:var(--mut)}
  .v{font-size:24px;font-weight:800;margin-top:4px;color:var(--acc)}
  .row{display:flex;justify-content:space-between;gap:8px;padding:6px 0;border-bottom:1px solid rgba(255,255,255,.06);font-size:13px}
  .row:last-child{border-bottom:0}
  .btn{background:linear-gradient(135deg,#00ffa3,#38bdf8);color:#051018;border:0;border-radius:8px;padding:9px 14px;font-weight:700;cursor:pointer;font-size:13px}
  .btn-ghost{background:#141d33;color:var(--fg);border:1px solid var(--line)}
  input{background:#0b1020;border:1px solid var(--line);color:var(--fg);padding:10px 12px;border-radius:8px;width:100%;max-width:360px}
  .actions{display:flex;gap:8px;flex-wrap:wrap;margin:12px 0}
  pre{background:#090e1c;border:1px solid var(--line);border-radius:8px;padding:10px;overflow:auto;font:12px/1.4 ui-monospace,monospace;color:#9ad}
</style>
</head>
<body>
<div class="wrap">
  <h1>⚡ ZeusAI Mission Control <span style="font-size:12px;color:var(--acc);font-weight:600">REAL-TRUTH</span></h1>
  <p class="sub">100% live revenue, autonomous loops (SAL/1.0), IndexNow distribution (AODE/1.0), checkout recovery (ACRE/1.0) &amp; GAES/1.0 ledger.</p>

  <div class="card" id="authBox">
    <div class="k">Admin Token</div>
    <div class="actions">
      <input id="tokIn" type="password" placeholder="Enter ADMIN_TOKEN" autocomplete="off">
      <button class="btn" id="loginBtn" type="button">Unlock Mission Control</button>
    </div>
    <div id="authMsg" style="color:var(--warn);font-size:12px"></div>
  </div>

  <div id="dash" style="display:none">
    <div class="grid">
      <div class="card"><div class="k">Revenue Today</div><div class="v" id="rToday">$0</div></div>
      <div class="card"><div class="k">Revenue 7d</div><div class="v" id="r7d">$0</div></div>
      <div class="card"><div class="k">Revenue 30d</div><div class="v" id="r30d">$0</div></div>
      <div class="card"><div class="k">Runtime Immunity (ASRI)</div><div class="v" id="asriVal">—</div></div>
    </div>

    <div class="actions">
      <button class="btn" id="refreshBtn" type="button">↻ Refresh Live</button>
      <button class="btn btn-ghost" id="pushIndexBtn" type="button">🚀 Push IndexNow Now</button>
      <button class="btn btn-ghost" id="sweepRecBtn" type="button">💌 Run Recovery Sweep</button>
      <button class="btn btn-ghost" id="logoutBtn" type="button">Lock</button>
    </div>
    <div id="opMsg" style="color:var(--acc);font-size:13px;margin-bottom:10px"></div>

    <div class="grid">
      <div class="card"><div class="k">Payment Rails &amp; Orders</div><div id="railsBox"></div></div>
      <div class="card"><div class="k">Autonomous Loops (SAL/1.0)</div><div id="loopsBox"></div></div>
    </div>
    <div class="card" style="margin-top:12px">
      <div class="k">Live Snapshot JSON</div>
      <pre id="rawBox">Loading…</pre>
    </div>
  </div>
</div>
<script${nonceAttr}>
(function(){
  try{if(window.trustedTypes&&window.trustedTypes.createPolicy&&!window.trustedTypes.defaultPolicy){window.trustedTypes.createPolicy('default',{createHTML:function(s){return String(s);},createScriptURL:function(s){return String(s);},createScript:function(s){return String(s);}});}}catch(_){}
  var tok = '';
  try { tok = sessionStorage.getItem('zeus_mc_tok') || ''; } catch(_) {}
  function $(id){ return document.getElementById(id); }
  function row(k,v){ var d=document.createElement('div'); d.className='row'; var s1=document.createElement('span'); s1.textContent=k; var s2=document.createElement('b'); s2.textContent=String(v); d.appendChild(s1); d.appendChild(s2); return d; }
  function load(){
    if(!tok) return;
    fetch('/api/admin/mission-control', { headers: { 'x-admin-token': tok }, cache: 'no-store' })
      .then(function(r){ if(!r.ok) throw new Error('HTTP '+r.status); return r.json(); })
      .then(function(d){
        $('authBox').style.display='none';
        $('dash').style.display='block';
        var rev = d.revenue || {};
        $('rToday').textContent = '$' + Number(rev.usdToday||0).toLocaleString('en-US');
        $('r7d').textContent = '$' + Number(rev.usd7d||0).toLocaleString('en-US');
        $('r30d').textContent = '$' + Number(rev.usd30d||0).toLocaleString('en-US');
        $('asriVal').textContent = d.runtimeImmunity ? (d.runtimeImmunity.score + '/100') : 'N/A';
        var rb = $('railsBox'); while(rb.firstChild) rb.removeChild(rb.firstChild);
        rb.appendChild(row('Paid / Pending', (rev.paidCount||0) + ' / ' + (rev.pendingCount||0)));
        rb.appendChild(row('BTC / PayPal / NOW', '$'+(rev.byRail&&rev.byRail.btc||0)+' / $'+(rev.byRail&&rev.byRail.paypal||0)+' / $'+(rev.byRail&&rev.byRail.nowpayments||0)));
        rb.appendChild(row('IndexNow URLs', (d.distribution&&d.distribution.urlCount)||0));
        rb.appendChild(row('Recovery Sent (S1/S2)', ((d.recovery&&d.recovery.metrics&&d.recovery.metrics.stage1Sent)||0)+' / '+((d.recovery&&d.recovery.metrics&&d.recovery.metrics.stage2Sent)||0)));
        var lb = $('loopsBox'); while(lb.firstChild) lb.removeChild(lb.firstChild);
        var loops = (d.autonomy && d.autonomy.loops) || {};
        Object.keys(loops).forEach(function(k){
          lb.appendChild(row(k.toUpperCase(), 'runs=' + (loops[k].runs||0) + ' · ok=' + String(loops[k].lastOk)));
        });
        $('rawBox').textContent = JSON.stringify(d, null, 2);
      })
      .catch(function(e){
        $('authBox').style.display='block';
        $('dash').style.display='none';
        $('authMsg').textContent = 'Auth failed: ' + (e && e.message || e);
      });
  }
  function postAction(url, label){
    $('opMsg').textContent = label + '…';
    fetch(url, { method: 'POST', headers: { 'x-admin-token': tok, 'Content-Type': 'application/json' }, body: '{}' })
      .then(function(r){ return r.json(); })
      .then(function(j){ $('opMsg').textContent = label + ': ' + JSON.stringify(j).slice(0, 220); load(); })
      .catch(function(e){ $('opMsg').textContent = 'Error: ' + (e && e.message || e); });
  }
  $('loginBtn').addEventListener('click', function(){
    tok = ($('tokIn').value || '').trim();
    try { sessionStorage.setItem('zeus_mc_tok', tok); } catch(_) {}
    load();
  });
  $('refreshBtn').addEventListener('click', load);
  $('pushIndexBtn').addEventListener('click', function(){ postAction('/api/admin/distribution/push-now', 'IndexNow Push'); });
  $('sweepRecBtn').addEventListener('click', function(){ postAction('/api/admin/recovery/sweep-now', 'Recovery Sweep'); });
  $('logoutBtn').addEventListener('click', function(){
    tok = '';
    try { sessionStorage.removeItem('zeus_mc_tok'); } catch(_) {}
    $('dash').style.display='none';
    $('authBox').style.display='block';
  });
  if(tok) load();
})();
</script>
</body>
</html>`;
}

module.exports = {
  PROTOCOL,
  aggregateRealRevenue,
  readLatestGaesReceipt,
  getSnapshot,
  renderHtml,
};
