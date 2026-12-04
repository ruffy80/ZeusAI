// =====================================================================
// OWNERSHIP: Acest fișier este proprietatea exclusivă a lui Vladoi Ionut
// Email: vladoi_ionut@yahoo.com
// BTC Address: bc1q4f7e66z87mdfj56kz0dj5hvcnpmh0qh4wuv22e
// Module: ZeusAI Verifiable Academy — Public /academy Page Renderer
// =====================================================================

'use strict';

const academy = require('../../backend/modules/academy');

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

function renderAcademyPageHtml() {
  const campuses = academy.getCampuses();
  const tiers = academy.BASE_TIERS;
  const leaderboard = academy.getLeaderboard();

  const campusCardsHtml = campuses.map((c) => `
    <article class="card campus-card">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:8px">
        <span class="pill">${c.lessonCount} Signed Lessons</span>
        <strong style="color:#6ee7b7">$${c.priceUsd}/mo</strong>
      </div>
      <h3 style="margin:6px 0 8px;font-size:20px">${esc(c.name)}</h3>
      <p class="muted" style="font-size:14px;margin:0 0 14px">${esc(c.deliverable)}</p>
      <button type="button" class="btn btn-ghost" data-view-campus="${esc(c.id)}" style="width:100%">View campus →</button>
    </article>`).join('');

  const tierCardsHtml = tiers.map((t) => {
    const isPopular = t.id === 'pro';
    const feats = t.features.map((f) => `<li>${esc(f)}</li>`).join('');
    return `
    <article class="card tier-card${isPopular ? ' tier-pop' : ''}">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px">
        <h3 style="margin:0;font-size:20px">${esc(t.name)}</h3>
        ${isPopular ? '<span class="pill" style="background:rgba(16,185,129,.2);color:#6ee7b7">All Campuses</span>' : ''}
      </div>
      <div class="price-big">${t.priceUsd === 0 ? '$0' : ('$' + t.priceUsd + '/mo')}</div>
      <div class="muted" style="font-size:13px;min-height:20px" data-tier-btc="${esc(t.id)}">${t.priceUsd === 0 ? 'No credit card required' : 'Live BTC rate loading…'}</div>
      <p class="muted" style="font-size:14px;margin:10px 0">${esc(t.summary)}</p>
      <ul class="feat-list">${feats}</ul>
      <button type="button" class="btn ${isPopular ? 'btn-green' : ''}" data-subscribe-tier="${esc(t.id)}" style="width:100%;margin-top:auto">${t.priceUsd === 0 ? 'Start Free →' : 'Subscribe with BTC →'}</button>
    </article>`;
  }).join('');

  const lbHtml = leaderboard.total_certificates_issued === 0
    ? '<p class="muted" style="margin:8px 0"><strong>0 certificates issued — be the first.</strong></p>'
    : `<p style="margin:8px 0"><strong>${leaderboard.total_certificates_issued}</strong> Ed25519-signed certificates issued on-chain/witness ledger.</p>
       <ul>${leaderboard.recent_certificates.map((r) => `<li><code>${esc(r.id)}</code> · ${esc(r.member)} · ${esc(r.campus)} · <a href="/witness/${esc(r.id)}">Verify →</a></li>`).join('')}</ul>`;

  const schemaLd = {
    '@context': 'https://schema.org',
    '@type': 'EducationalOrganization',
    name: 'ZeusAI Verifiable Academy',
    url: `${DOMAIN}/academy`,
    description: 'Proof-based trading and AI business education where every lesson, signal, and certificate is cryptographically signed with Ed25519.',
  };

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>ZeusAI Verifiable Academy — Proof-Based Trading &amp; AI Business Education</title>
  <meta name="description" content="Learn trading and AI business. Every lesson signed with Ed25519. Every result verifiable at /witness. No guru, no promises — just proof." />
  <link rel="canonical" href="${esc(DOMAIN)}/academy" />
  <meta property="og:title" content="ZeusAI Verifiable Academy — Proof, Not Promises" />
  <meta property="og:description" content="The first education platform where every lesson and certificate is cryptographically signed with Ed25519." />
  <meta property="og:url" content="${esc(DOMAIN)}/academy" />
  <script type="application/ld+json">${JSON.stringify(schemaLd)}</script>
  <style>
    :root{--bg:#080814;--card:#111024;--border:rgba(138,92,255,.32);--text:#eef2ff;--muted:#a8b3d1;--accent:#8a5cff;--cyan:#00d4ff;--ok:#10b981;--warn:#f59e0b}
    *{box-sizing:border-box}body{margin:0;font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;background:var(--bg);color:var(--text);line-height:1.6}
    a{color:#7dd3fc;text-decoration:none}a:hover{text-decoration:underline}
    header{display:flex;justify-content:space-between;align-items:center;padding:16px 24px;border-bottom:1px solid rgba(255,255,255,.08);max-width:1160px;margin:0 auto;gap:12px;flex-wrap:wrap}
    .brand{font-weight:800;font-size:18px;color:#fff}.nav{display:flex;gap:16px;font-size:14px;flex-wrap:wrap;align-items:center}
    main{max-width:1120px;margin:0 auto;padding:28px 20px 72px}
    .hero{padding:36px 28px;border-radius:20px;background:radial-gradient(circle at top right,rgba(138,92,255,.22),transparent 55%),var(--card);border:1px solid var(--border);margin-bottom:20px}
    h1{font-size:clamp(28px,4.2vw,44px);line-height:1.14;margin:10px 0 14px}
    h2{font-size:clamp(22px,3vw,30px);margin:36px 0 14px}
    .sub{color:var(--muted);font-size:17px;max-width:780px;margin:0 0 22px}
    .disclaimer{background:rgba(245,158,11,.12);border:1px solid rgba(245,158,11,.45);color:#fde68a;border-radius:12px;padding:14px 18px;font-size:13.5px;margin-bottom:26px}
    .card{background:var(--card);border:1px solid var(--border);border-radius:16px;padding:22px}
    .grid-2{display:grid;grid-template-columns:repeat(auto-fit,minmax(280px,1fr));gap:16px}
    .grid-4{display:grid;grid-template-columns:repeat(auto-fit,minmax(230px,1fr));gap:16px}
    .tier-card{display:flex;flex-direction:column}.tier-pop{border-color:#10b981;box-shadow:0 0 28px rgba(16,185,129,.16)}
    .price-big{font-size:34px;font-weight:900;margin:10px 0 4px}
    .feat-list{padding-left:18px;margin:8px 0 18px;font-size:13.5px;color:#dbe4ff}
    .btn{padding:12px 18px;border-radius:10px;border:0;background:linear-gradient(135deg,var(--accent),var(--cyan));color:#070712;font-weight:800;font-size:14.5px;cursor:pointer;display:inline-block;text-align:center}
    .btn-green{background:var(--ok);color:#04120c}.btn-ghost{background:rgba(255,255,255,.07);color:#fff;border:1px solid rgba(255,255,255,.18)}
    .pill{display:inline-block;padding:4px 10px;border-radius:99px;font-size:12px;font-weight:700;background:rgba(138,92,255,.2);color:#ddd6fe}
    .muted{color:var(--muted)}
    table{width:100%;border-collapse:collapse;font-size:14px;overflow:hidden;border-radius:12px}
    th,td{padding:12px 14px;border-bottom:1px solid rgba(255,255,255,.08);text-align:left}
    th{background:rgba(138,92,255,.16);color:#fff}
    tr:last-child td{border-bottom:0}
    .hl-col{background:rgba(16,185,129,.1);color:#a7f3d0;font-weight:700}
    pre{background:#090818;border:1px solid rgba(255,255,255,.12);border-radius:10px;padding:14px;overflow:auto;font-size:12.5px;color:#dbeafe;white-space:pre-wrap;word-break:break-word}
    .inp{padding:11px 13px;border-radius:9px;border:1px solid rgba(255,255,255,.2);background:#171530;color:#fff;font-size:14px;width:100%}
    .modal-box{display:none;margin-top:18px;border:1px solid #00d4ff;background:#0d0c1f;border-radius:14px;padding:20px}
  </style>
</head>
<body>
  <header>
    <a class="brand" href="/">⚡ ZeusAI</a>
    <nav class="nav">
      <a href="/academy" style="color:#fff;font-weight:700">Academy</a>
      <a href="/tools/ai-readiness-audit">Free Tools</a>
      <a href="/witness">Witness Proofs</a>
      <a href="/pricing">Platform Pricing</a>
      <a class="btn" style="padding:8px 14px;font-size:13px" href="#pricing">Subscribe with BTC →</a>
    </nav>
  </header>

  <main>
    <section class="hero">
      <span class="pill">🔐 Ed25519 VERIFIABLE EDUCATION · PROOF, NOT PROMISES</span>
      <h1>Learn trading and AI business. Every lesson signed. Every result verifiable. No guru, no promises — just proof.</h1>
      <p class="sub">The first education platform where every certificate and every delivery is cryptographically signed. Verify it yourself at <code>/witness.json</code> or inspect public proofs at <a href="/witness">/witness</a>.</p>
      <div style="display:flex;gap:12px;flex-wrap:wrap;align-items:center">
        <button id="btnSampleLesson" type="button" class="btn btn-green">Start free — get a signed sample lesson →</button>
        <a class="btn btn-ghost" href="#campuses">Explore 4 Campuses</a>
        <a class="btn btn-ghost" href="#comparison">Compare vs Gurus</a>
      </div>
      <div id="sampleOut" class="modal-box"></div>
    </section>

    <div class="disclaimer" role="note">
      <strong>Risk &amp; Educational Disclaimer:</strong> ${esc(academy.LEGAL_DISCLAIMER)}
    </div>

    <section id="campuses">
      <h2>Campuses — Concrete Deliverables, Zero Fluff</h2>
      <div class="grid-2">${campusCardsHtml}</div>
      <div id="campusDrawer" class="modal-box"></div>
    </section>

    <section id="proof" style="margin-top:36px">
      <h2>Proof, not promises</h2>
      <div class="card">
        <ol style="margin:0;padding-left:20px;display:grid;gap:10px;font-size:15.5px">
          <li><strong>Every lesson delivery is signed with Ed25519.</strong> Verify any signed record publicly at <code>/witness/:id</code> or browse the live ledger at <a href="/witness">/witness</a>.</li>
          <li><strong>Every certificate has a SHA256 hash of the content + Ed25519 signature.</strong> Anyone — employers, clients, or auditors — can independently verify authenticity.</li>
          <li><strong>Zero guaranteed results.</strong> 100% transparency about what you receive: working code templates, quantitative calculators, and verifiable execution frameworks.</li>
        </ol>
      </div>
    </section>

    <section id="calculator" style="margin-top:36px">
      <h2>Free Interactive Position Sizing &amp; Risk Calculator</h2>
      <div class="card">
        <p class="muted" style="margin-top:0">Try one of the exact quantitative tools taught inside the Risk Management campus. Educational math only — not financial advice.</p>
        <div class="grid-4">
          <label>Account Equity ($)<input id="rkEq" class="inp" type="number" value="5000" min="10" /></label>
          <label>Max Risk / Trade (%)<input id="rkPct" class="inp" type="number" value="1" min="0.1" max="10" step="0.1" /></label>
          <label>Planned Entry ($)<input id="rkEnt" class="inp" type="number" value="100" min="0.0001" step="0.01" /></label>
          <label>Invalidation Stop ($)<input id="rkStp" class="inp" type="number" value="95" min="0.0001" step="0.01" /></label>
        </div>
        <div id="rkOut" style="margin-top:16px;padding:14px;border-radius:10px;background:#0b0a1a;border:1px solid rgba(16,185,129,.35);font-size:15px"></div>
      </div>
    </section>

    <section id="pricing">
      <h2>Transparent Pricing (Live Real-Time BTC Conversion)</h2>
      <div class="grid-4">${tierCardsHtml}</div>
      <div id="subDrawer" class="modal-box"></div>
    </section>

    <section id="comparison">
      <h2>Direct Comparison: Guru Platforms vs ZeusAI Academy</h2>
      <div class="card" style="overflow-x:auto;padding:0">
        <table>
          <thead>
            <tr>
              <th>Feature</th>
              <th>The Real World (Tate)</th>
              <th>Monetise (Gadzhi)</th>
              <th>Warrior Trading</th>
              <th class="hl-col">ZeusAI Academy</th>
            </tr>
          </thead>
          <tbody>
            <tr><td>Price</td><td>$99/mo</td><td>$1,995 one-time</td><td>$797-$2,997</td><td class="hl-col">$29/mo</td></tr>
            <tr><td>Proof of delivery</td><td>None</td><td>None</td><td>None</td><td class="hl-col">Ed25519 signed</td></tr>
            <tr><td>Verify results</td><td>No</td><td>No</td><td>No</td><td class="hl-col">Yes, at /witness.json</td></tr>
            <tr><td>Refund</td><td>None stated</td><td>7 days</td><td>Varies</td><td class="hl-col">Cancel anytime</td></tr>
            <tr><td>Content delivery</td><td>Manual (videos, chat)</td><td>Manual</td><td>Manual</td><td class="hl-col">Automatic + signed</td></tr>
          </tbody>
        </table>
      </div>
    </section>

    <section id="signals" style="margin-top:36px">
      <h2>AI-Generated Educational Signals (Not Financial Advice)</h2>
      <div class="card">
        <p class="muted" style="margin-top:0">Every AI-generated market structure brief is signed with Ed25519 and strictly labeled as educational analysis, never guaranteed calls.</p>
        <button id="btnLoadSignals" type="button" class="btn btn-ghost">Load Signed Educational Signals →</button>
        <div id="signalsOut" style="margin-top:14px"></div>
      </div>
    </section>

    <section id="community" style="margin-top:36px">
      <h2>Honest Community &amp; Public Verification</h2>
      <div class="grid-2">
        <div class="card">
          <h3 style="margin-top:0">Public Certificate Leaderboard (Live DB)</h3>
          <p class="muted" style="font-size:13.5px">No "power level" gamification. Only verifiable Ed25519 progress from SQLite.</p>
          <div id="leaderboardBox">${lbHtml}</div>
        </div>
        <div class="card">
          <h3 style="margin-top:0">Community Forum Preview (Read-Only)</h3>
          <ul class="feat-list" style="margin-bottom:14px">
            <li><strong>[Risk Math]</strong> Comparing 0.5% vs 1.0% fixed-fractional sizing across 200 simulated trades</li>
            <li><strong>[AI Automation]</strong> Deploying an MCP 2025-03-26 Streamable HTTP tool server in Node.js</li>
            <li><strong>[On-Chain]</strong> Verifying smart-contract timelocks before providing DEX liquidity</li>
          </ul>
          <form id="verifyCertForm" style="display:flex;gap:8px;flex-wrap:wrap">
            <input id="verifyCertId" class="inp" style="flex:1;min-width:160px" placeholder="Verify certificate ID (e.g. acad_...)" />
            <button type="submit" class="btn btn-ghost">Verify Ed25519 →</button>
          </form>
          <div id="verifyCertOut" style="margin-top:10px;font-size:13px"></div>
        </div>
      </div>
    </section>
  </main>

  <script>
  (function(){
    function escH(s){ return String(s==null?'':s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;'); }

    // 1. Live BTC pricing hydration
    fetch('/api/academy/pricing').then(function(r){ return r.json(); }).then(function(d){
      if (!d || !d.ok || !Array.isArray(d.tiers)) return;
      d.tiers.forEach(function(t){
        var el = document.querySelector('[data-tier-btc="' + t.id + '"]');
        if (el && t.priceUsd > 0) {
          el.textContent = t.btcAmount + ' BTC/mo (live BTC $' + Number(t.btcRateUsd).toLocaleString('en-US') + ')';
        }
      });
    }).catch(function(){});

    // 2. Free signed sample lesson CTA
    var sampleBtn = document.getElementById('btnSampleLesson');
    var sampleOut = document.getElementById('sampleOut');
    if (sampleBtn) {
      sampleBtn.addEventListener('click', function(){
        sampleOut.style.display = 'block';
        sampleOut.innerHTML = '<div class="muted">Signing sample lesson with Ed25519…</div>';
        fetch('/api/academy/sample', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' })
          .then(function(r){ return r.json(); })
          .then(function(d){
            if (!d || !d.ok) { sampleOut.textContent = 'Error loading signed sample lesson.'; return; }
            var blob = new Blob([d.markdown || ''], { type: 'text/markdown;charset=utf-8' });
            var dlUrl = URL.createObjectURL(blob);
            sampleOut.innerHTML =
              '<div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;margin-bottom:10px">'
              + '<span class="pill" style="background:rgba(16,185,129,.2);color:#6ee7b7">✓ Ed25519 Signature Verified: ' + String(d.witness && d.witness.verified) + '</span>'
              + '<a class="btn btn-green" style="padding:8px 14px;font-size:13px" href="' + dlUrl + '" download="zeusai-signed-sample-lesson.md">Download Signed Lesson (.md) ↓</a>'
              + '</div>'
              + '<div class="muted" style="font-size:12px;margin-bottom:8px">SHA-256: <code>' + escH(d.content_hash) + '</code><br/>Ed25519 Signature: <code>' + escH((d.witness && d.witness.signature || '').slice(0, 64)) + '…</code></div>'
              + '<pre>' + escH(d.markdown) + '</pre>';
          }).catch(function(){ sampleOut.textContent = 'Network error — please retry.'; });
      });
    }

    // 3. View campus lessons
    var drawer = document.getElementById('campusDrawer');
    document.querySelectorAll('[data-view-campus]').forEach(function(btn){
      btn.addEventListener('click', function(){
        var cid = btn.getAttribute('data-view-campus');
        drawer.style.display = 'block';
        drawer.innerHTML = '<div class="muted">Loading campus syllabus…</div>';
        fetch('/api/academy/lessons/' + encodeURIComponent(cid)).then(function(r){ return r.json(); }).then(function(d){
          if (!d || !d.ok) { drawer.textContent = 'Campus not found.'; return; }
          var rows = (d.lessons || []).map(function(l, idx){
            return '<li style="margin-bottom:8px"><strong>' + (idx + 1) + '. ' + escH(l.title) + '</strong> '
              + (l.locked ? '<span class="pill">Locked (Subscriber)</span>' : '<span class="pill" style="background:rgba(16,185,129,.2);color:#6ee7b7">Free Preview</span>')
              + '<div class="muted" style="font-size:13px">' + escH(l.summary) + '</div></li>';
          }).join('');
          drawer.innerHTML = '<h3 style="margin-top:0">' + escH(d.campus.name) + ' (' + d.campus.lessonCount + ' Lessons)</h3>'
            + '<div class="disclaimer" style="margin:10px 0">' + escH(d.disclaimer) + '</div>'
            + '<ol style="padding-left:18px;margin:10px 0">' + rows + '</ol>'
            + '<a class="btn btn-green" href="#pricing">Unlock Full Campus &amp; Ed25519 Certificates →</a>';
          drawer.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        }).catch(function(){ drawer.textContent = 'Unable to load campus.'; });
      });
    });

    // 4. Subscribe with BTC
    var subDrawer = document.getElementById('subDrawer');
    document.querySelectorAll('[data-subscribe-tier]').forEach(function(btn){
      btn.addEventListener('click', function(){
        var tier = btn.getAttribute('data-subscribe-tier');
        subDrawer.style.display = 'block';
        subDrawer.innerHTML =
          '<h3 style="margin-top:0">Activate ' + escH(tier.toUpperCase()) + ' Tier</h3>'
          + '<form id="subConfirmForm" style="display:flex;gap:10px;flex-wrap:wrap">'
          + '<input id="subEmail" class="inp" type="email" required placeholder="your@email.com (for your signed certificates)" style="flex:1;min-width:220px" />'
          + '<button class="btn btn-green" type="submit">Generate BTC Payment Invoice →</button>'
          + '</form><div id="subResult" style="margin-top:12px"></div>';
        subDrawer.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        document.getElementById('subConfirmForm').addEventListener('submit', function(ev){
          ev.preventDefault();
          var em = document.getElementById('subEmail').value.trim();
          var resEl = document.getElementById('subResult');
          resEl.innerHTML = '<div class="muted">Creating subscription &amp; locking live BTC rate…</div>';
          fetch('/api/academy/subscribe', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ tier: tier, email: em })
          }).then(function(r){ return r.json(); }).then(function(d){
            if (!d || !d.ok) { resEl.textContent = 'Error: ' + (d && d.error || 'failed'); return; }
            if (d.amountUsd === 0) {
              resEl.innerHTML = '<div class="pill" style="background:rgba(16,185,129,.2);color:#6ee7b7">✓ Free Tier Active</div>'
                + '<p>Subscription ID: <code>' + escH(d.subscriptionId) + '</code></p>'
                + '<p class="muted">Access token: <code>' + escH(d.accessToken) + '</code></p>';
              return;
            }
            resEl.innerHTML = '<div class="pill">Subscription Pending Payment (' + escH(d.subscriptionId) + ')</div>'
              + '<p>Send exactly <strong>' + d.amountBtc + ' BTC</strong> ($' + d.amountUsd + '/mo at $' + Number(d.btcRateUsd).toLocaleString('en-US') + '/BTC) to:</p>'
              + '<pre>' + escH(d.btcAddress) + '</pre>'
              + '<p><a class="btn btn-green" href="' + escH(d.bitcoinUri) + '">Open in Bitcoin Wallet ₿</a></p>'
              + '<p class="muted" style="font-size:12.5px">Save your access token for lesson &amp; certificate API access once confirmed: <code>' + escH(d.accessToken) + '</code></p>';
          }).catch(function(){ resEl.textContent = 'Network error — please retry.'; });
        });
      });
    });

    // 5. Position sizing calculator
    function calcRisk(){
      var eq = Number(document.getElementById('rkEq').value || 0);
      var pct = Number(document.getElementById('rkPct').value || 0);
      var ent = Number(document.getElementById('rkEnt').value || 0);
      var stp = Number(document.getElementById('rkStp').value || 0);
      var out = document.getElementById('rkOut');
      var dist = Math.abs(ent - stp);
      if (!(eq > 0 && pct > 0 && ent > 0 && dist > 0)) {
        out.textContent = 'Enter valid positive numbers where Entry != Stop.';
        return;
      }
      var riskUsd = eq * (pct / 100);
      var units = riskUsd / dist;
      var notional = units * ent;
      out.innerHTML = '<strong>Max Risk:</strong> $' + riskUsd.toFixed(2)
        + ' &nbsp;|&nbsp; <strong>Exact Position Size:</strong> ' + units.toFixed(4) + ' units'
        + ' &nbsp;|&nbsp; <strong>Notional Exposure:</strong> $' + notional.toFixed(2)
        + ' &nbsp;|&nbsp; <strong>Stop Distance:</strong> ' + ((dist / ent) * 100).toFixed(2) + '%';
    }
    ['rkEq','rkPct','rkEnt','rkStp'].forEach(function(id){ document.getElementById(id).addEventListener('input', calcRisk); });
    calcRisk();

    // 6. Signed Educational Signals
    var sigBtn = document.getElementById('btnLoadSignals');
    if (sigBtn) {
      sigBtn.addEventListener('click', function(){
        var out = document.getElementById('signalsOut');
        out.innerHTML = '<div class="muted">Fetching Ed25519-signed educational briefs…</div>';
        fetch('/api/academy/signals').then(function(r){ return r.json(); }).then(function(d){
          if (!d || !d.ok) { out.textContent = 'Could not load signals.'; return; }
          var items = (d.signals || []).map(function(s){
            return '<div style="padding:12px;border-radius:10px;background:#0b0a1a;border:1px solid rgba(255,255,255,.1);margin-bottom:10px">'
              + '<strong>' + escH(s.asset) + '</strong> · <span class="pill">' + escH(s.category) + '</span>'
              + '<div class="muted" style="margin-top:6px;font-size:13.5px">' + escH(s.educational_note) + '</div></div>';
          }).join('');
          out.innerHTML = '<div class="disclaimer">' + escH(d.disclaimer) + '</div>' + items
            + '<div class="muted" style="font-size:12px">Ed25519 Verified: <strong>' + String(d.witness && d.witness.verified) + '</strong> · Signature: <code>' + escH((d.witness && d.witness.signature || '').slice(0, 48)) + '…</code></div>';
        }).catch(function(){ out.textContent = 'Network error.'; });
      });
    }

    // 7. Live Certificate Verifier
    var vForm = document.getElementById('verifyCertForm');
    if (vForm) {
      vForm.addEventListener('submit', function(ev){
        ev.preventDefault();
        var id = document.getElementById('verifyCertId').value.trim();
        var out = document.getElementById('verifyCertOut');
        if (!id) return;
        out.textContent = 'Verifying Ed25519 signature…';
        fetch('/api/academy/certificate/' + encodeURIComponent(id)).then(function(r){ return r.json().then(function(j){ return { ok: r.ok, j: j }; }); }).then(function(res){
          if (!res.ok || !res.j || !res.j.ok) {
            out.innerHTML = '<span style="color:#fca5a5">Certificate not found (404). No fabricated records exist.</span>';
            return;
          }
          out.innerHTML = '<span style="color:#6ee7b7">✓ VALID Ed25519 Certificate</span> · ' + escH(res.j.payload.campus) + ' · <a href="' + escH(res.j.certificate_url) + '">Open Public Witness Proof →</a>';
        }).catch(function(){ out.textContent = 'Verification request failed.'; });
      });
    }
  })();
  </script>
</body>
</html>`;
}

module.exports = {
  renderAcademyPageHtml,
};
