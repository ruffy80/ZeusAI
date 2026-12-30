'use strict';

/**
 * Public free security & post-quantum readiness tool page: /security-audit
 * Machine-readable metadata: /.well-known/hybrid-pq-attest.json
 *
 * Calls the stateless backend endpoints:
 *   - POST /api/security/headers-audit
 *   - GET  /api/security/hybrid-pq/status
 *   - POST /api/security/verify-hybrid-pq
 *
 * Zero SSRF (caller supplies headers/envelopes directly).
 * Zero private keys stored or generated.
 * Honest labelling: no quantum hardware, no world-first claim.
 */

const hybridPqAttest = require('../../backend/lib/hybrid-pq-attest');

function esc(v) {
  return String(v == null ? '' : v).replace(/[&<>"']/g, (ch) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  }[ch]));
}

function wellKnownJson() {
  const st = hybridPqAttest.getStatus();
  return {
    ...st,
    toolPage: 'https://zeusai.pro/security-audit',
    endpoints: {
      status: 'GET /api/security/hybrid-pq/status',
      headersAudit: 'POST /api/security/headers-audit',
      verifyHybridPq: 'POST /api/security/verify-hybrid-pq',
    },
    properties: [
      'Canonical JSON payload digest (SHA-256)',
      'Domain-separated transcript binding',
      'Dual-key fingerprint (hybridKid binding Ed25519 + ML-DSA-65)',
      'Strict anti-downgrade AND-verification (requireBoth=true default)',
      'Dual-signed key-rotation continuity proof (K1 -> K2)',
    ],
    upgradePaths: {
      services: 'https://zeusai.pro/services',
      enterprise: 'https://zeusai.pro/enterprise#enterprise-contact',
    },
    generatedAt: new Date().toISOString(),
  };
}

function pageHtml(opts = {}) {
  const nonce = String(opts.cspNonce || '').replace(/[^A-Za-z0-9+/=_-]/g, '');
  const nonceAttr = nonce ? ` nonce="${nonce}"` : '';
  const st = hybridPqAttest.getStatus();
  const pqBadge = st.pqAvailable
    ? 'ML-DSA-65 available in runtime'
    : 'Ed25519 active (install @noble/post-quantum for ML-DSA-65)';

  return `<!doctype html><html lang="en"><head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Free HTTP Security Headers &amp; Hybrid Post-Quantum Verifier — ZeusAI</title>
<meta name="description" content="Free stateless auditor for HTTP security headers, TLS 1.3 X25519MLKEM768 readiness, and HYBRID-PQ-ATTEST/1.0 (Ed25519 + ML-DSA-65) anti-downgrade envelope verification. No outbound scanning, no keys stored.">
<link rel="canonical" href="https://zeusai.pro/security-audit">
<style>
  :root{--bg:#0b1020;--panel:#121a30;--line:#253152;--text:#e8edf9;--muted:#9fb0d6;--accent:#4fd1c5;--ok:#34d399;--warn:#fbbf24;--bad:#f87171}
  *{box-sizing:border-box}
  body{margin:0;font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;background:var(--bg);color:var(--text);line-height:1.55}
  .wrap{max-width:1040px;margin:0 auto;padding:24px 18px 56px}
  nav{display:flex;flex-wrap:wrap;gap:14px;font-size:14px;margin-bottom:24px;border-bottom:1px solid var(--line);padding-bottom:12px}
  nav a{color:var(--muted);text-decoration:none}
  nav a:hover,nav a[aria-current="page"]{color:var(--accent)}
  h1{margin:0 0 10px;font-size:clamp(24px,4vw,34px)}
  h2{margin:0 0 10px;font-size:20px}
  .sub{color:var(--muted);max-width:780px;margin:0 0 18px}
  .badge{display:inline-block;padding:4px 10px;border-radius:999px;border:1px solid var(--line);background:#162241;font-size:12px;color:var(--accent);margin-right:8px}
  .grid{display:grid;grid-template-columns:1fr;gap:20px;margin-top:20px}
  .card{background:var(--panel);border:1px solid var(--line);border-radius:14px;padding:20px}
  label{display:block;font-size:13px;color:var(--muted);margin:12px 0 6px}
  textarea,input,select{width:100%;background:#0a0f1f;color:var(--text);border:1px solid var(--line);border-radius:10px;padding:10px 12px;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:13px}
  textarea{min-height:132px;resize:vertical}
  .row{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:12px}
  .actions{display:flex;flex-wrap:wrap;gap:10px;margin-top:14px}
  button{background:var(--accent);color:#061218;border:0;border-radius:10px;padding:10px 16px;font-weight:700;cursor:pointer;font-size:14px}
  button.sec{background:#1b2747;color:var(--text);border:1px solid var(--line);font-weight:600}
  pre{background:#090e1c;border:1px solid var(--line);border-radius:10px;padding:12px;overflow:auto;font-size:12px;color:#d6e2ff;white-space:pre-wrap;word-break:break-word}
  .result{margin-top:14px;padding:14px;border-radius:10px;border:1px solid var(--line);background:#0c1428;display:none}
  .ok{color:var(--ok)}.warn{color:var(--warn)}.bad{color:var(--bad)}
  table{width:100%;border-collapse:collapse;margin-top:10px;font-size:13px}
  th,td{padding:8px 6px;border-bottom:1px solid var(--line);text-align:left}
  .cta{margin-top:24px;display:flex;flex-wrap:wrap;gap:14px;align-items:center;justify-content:space-between;background:linear-gradient(135deg,#10213d,#162f42)}
  .cta a.btn{background:var(--accent);color:#061218;text-decoration:none;font-weight:700;padding:10px 18px;border-radius:10px;display:inline-block}
  .cta a.link{color:var(--accent);text-decoration:none;font-weight:600}
  .note{font-size:12px;color:var(--muted);margin-top:10px}
</style>
</head>
<body><div class="wrap">
<nav>
  <a href="/">ZeusAI</a>
  <a href="/services">Services</a>
  <a href="/pricing">Pricing</a>
  <a href="/modules">Modules</a>
  <a href="/quantum">Quantum research</a>
  <a href="/security-audit" aria-current="page">Security &amp; PQC Audit</a>
</nav>

<h1>Free Security Headers &amp; Hybrid Post-Quantum Verifier</h1>
<p class="sub">Stateless diagnostics powered by <code>QuantumSecurityLayer</code> and <code>HYBRID-PQ-ATTEST/1.0</code> (<code>Ed25519</code> + <code>ML-DSA-65</code>). Paste your own HTTP response headers or attestation envelope — we make <strong>zero outbound requests</strong> and <strong>never store private keys</strong>.</p>
<div>
  <span class="badge">${esc(st.protocol)}</span>
  <span class="badge">${esc(pqBadge)}</span>
  <span class="badge">quantumHardware: false</span>
</div>

<div class="grid">
  <section class="card" id="headers-tool">
    <h2>1. HTTP Security Headers &amp; TLS PQC Readiness Audit</h2>
    <p class="note">Paste raw HTTP response headers (<code>Header: value</code>, one per line). Checks HSTS, CSP, clickjacking protection, MIME sniffing, Referrer-Policy, Permissions-Policy, COOP/CORP, fingerprinting leaks, and TLS 1.3 + <code>X25519MLKEM768</code> edge readiness.</p>
    <label for="rawHeaders">Response headers</label>
    <textarea id="rawHeaders" placeholder="Strict-Transport-Security: max-age=63072000; includeSubDomains&#10;Content-Security-Policy: default-src 'self'; frame-ancestors 'none'&#10;X-Content-Type-Options: nosniff"></textarea>
    <div class="row">
      <div>
        <label for="tlsVersion">TLS version</label>
        <select id="tlsVersion">
          <option value="TLSv1.3" selected>TLSv1.3</option>
          <option value="TLSv1.2">TLSv1.2</option>
          <option value="">Not checked / omit</option>
        </select>
      </div>
      <div>
        <label for="kexGroup">Key exchange group</label>
        <select id="kexGroup">
          <option value="X25519MLKEM768" selected>X25519MLKEM768 (hybrid PQ)</option>
          <option value="X25519">X25519 (classical)</option>
          <option value="SecP256r1MLKEM768">SecP256r1MLKEM768 (hybrid PQ)</option>
          <option value="">Unknown / omit</option>
        </select>
      </div>
    </div>
    <div class="actions">
      <button id="runHeadersAudit" type="button">Audit Headers</button>
      <button id="presetStrong" class="sec" type="button">Load hardened example</button>
      <button id="presetWeak" class="sec" type="button">Load weak example</button>
    </div>
    <div id="headersResult" class="result" aria-live="polite"></div>
  </section>

  <section class="card" id="hybrid-pq-tool">
    <h2>2. HYBRID-PQ-ATTEST/1.0 Envelope Verifier</h2>
    <p class="note">Verifies caller-supplied <code>Ed25519</code> + <code>ML-DSA-65</code> dual-signed attestation envelopes with strict anti-downgrade AND-verification. Embedded keys are untrusted unless you explicitly opt in. Spec JSON: <a style="color:var(--accent)" href="/.well-known/hybrid-pq-attest.json">/.well-known/hybrid-pq-attest.json</a>.</p>
    <label for="pqEnvelope">Attestation envelope (JSON)</label>
    <textarea id="pqEnvelope" placeholder='{"protocol":"HYBRID-PQ-ATTEST/1.0","payload":{...},"transcript":{...},"signatures":{"ed25519":{...},"mlDsa65":{...}}}'></textarea>
    <div class="row">
      <div>
        <label for="edPub">Trusted Ed25519 public key (PEM, optional if trusting embedded)</label>
        <textarea id="edPub" style="min-height:92px" placeholder="-----BEGIN PUBLIC KEY-----&#10;...&#10;-----END PUBLIC KEY-----"></textarea>
      </div>
      <div>
        <label for="mlPub">Trusted ML-DSA-65 public key (base64url)</label>
        <textarea id="mlPub" style="min-height:92px" placeholder="base64url encoded FIPS 204 ML-DSA-65 public key"></textarea>
      </div>
    </div>
    <label style="display:flex;align-items:center;gap:8px;color:var(--text)">
      <input type="checkbox" id="requireBoth" checked style="width:auto">
      Require BOTH Ed25519 AND ML-DSA-65 signatures (strict anti-downgrade)
    </label>
    <div class="actions">
      <button id="runVerifyPq" type="button">Verify Envelope</button>
      <button id="checkPqStatus" class="sec" type="button">Check live PQC runtime status</button>
    </div>
    <div id="pqResult" class="result" aria-live="polite"></div>
  </section>

  <section class="card" id="security-kits">
    <h2>3. Downloadable Engineering Kits (instant file delivery · BTC −10%)</h2>
    <p class="note" style="margin-top:0">Everything powers our own server for free. If you want ready-to-deploy kits for your own stack, buy any standalone pack below — $0 file delivery, keep forever:</p>
    <div class="row" style="margin-top:12px">
      <div style="border:1px solid var(--line);border-radius:12px;padding:14px;background:#0c1428">
        <div style="font-weight:700">Headers &amp; PQC TLS Hardening Kit</div>
        <div style="color:var(--accent);font-weight:700;margin:4px 0">$99 <span style="color:var(--muted);font-weight:400;font-size:12px">(BTC $89.10)</span></div>
        <p class="note" style="margin:6px 0 12px">nginx, Cloudflare &amp; Express/Helmet templates + <code>TLS 1.3 X25519MLKEM768</code> checklist.</p>
        <a style="display:inline-block;background:var(--accent);color:#061218;text-decoration:none;font-weight:700;padding:8px 12px;border-radius:8px;font-size:13px" href="/checkout/?plan=instant-security-headers-pqc-kit">Buy Kit →</a>
      </div>
      <div style="border:1px solid var(--line);border-radius:12px;padding:14px;background:#0c1428">
        <div style="font-weight:700">HYBRID-PQ-ATTEST/1.0 Signing Kit</div>
        <div style="color:var(--accent);font-weight:700;margin:4px 0">$249 <span style="color:var(--muted);font-weight:400;font-size:12px">(BTC $224.10)</span></div>
        <p class="note" style="margin:6px 0 12px">Runnable Node.js <code>Ed25519 + ML-DSA-65</code> dual-signing, anti-downgrade &amp; rotation bridge.</p>
        <a style="display:inline-block;background:var(--accent);color:#061218;text-decoration:none;font-weight:700;padding:8px 12px;border-radius:8px;font-size:13px" href="/checkout/?plan=instant-hybrid-pq-attest-kit">Buy Kit →</a>
      </div>
      <div style="border:1px solid var(--line);border-radius:12px;padding:14px;background:#0c1428">
        <div style="font-weight:700">DGG-PROOF/1.0 Governance Kit</div>
        <div style="color:var(--accent);font-weight:700;margin:4px 0">$299 <span style="color:var(--muted);font-weight:400;font-size:12px">(BTC $269.10)</span></div>
        <p class="note" style="margin:6px 0 12px">AI agent invariants, counterfactual scoring, oscillation breaker &amp; chained receipts.</p>
        <a style="display:inline-block;background:var(--accent);color:#061218;text-decoration:none;font-weight:700;padding:8px 12px;border-radius:8px;font-size:13px" href="/checkout/?plan=instant-dgg-proof-governance-kit">Buy Kit →</a>
      </div>
    </div>
    <div id="security-bundle-card" style="margin-top:14px;border:1px solid rgba(79,209,197,.65);border-radius:12px;padding:16px;background:linear-gradient(135deg,#0d1b35,#0c2230);display:flex;flex-wrap:wrap;gap:14px;align-items:center;justify-content:space-between">
      <div>
        <div style="font-size:11px;font-weight:800;letter-spacing:.08em;text-transform:uppercase;color:var(--accent)">Best Value · Save $148 (23% off $647 separate)</div>
        <div style="font-weight:800;font-size:17px;margin-top:3px">All 3 Kits Bundle — Security, Hybrid PQC &amp; Agent Governance Suite</div>
        <div style="color:var(--muted);font-size:13px;margin-top:4px">Hardening templates + runnable <code>HYBRID-PQ-ATTEST/1.0</code> + runnable <code>DGG-PROOF/1.0</code> in one instant download ($0 file delivery).</div>
      </div>
      <div style="text-align:right">
        <div style="font-size:20px;font-weight:800;color:var(--accent)">$499 <span style="font-size:12px;font-weight:400;color:var(--muted)">(BTC $449.10)</span></div>
        <a style="display:inline-block;margin-top:6px;background:var(--accent);color:#061218;text-decoration:none;font-weight:800;padding:10px 16px;border-radius:8px;font-size:13.5px;white-space:nowrap" href="/checkout/?plan=instant-security-pqc-governance-bundle">Buy All 3 Kits ($499) →</a>
      </div>
    </div>
    ${(() => {
      try {
        const prov = require('../commerce/provisioner');
        const ids = [
          'instant-security-headers-pqc-kit',
          'instant-hybrid-pq-attest-kit',
          'instant-dgg-proof-governance-kit',
          'instant-security-pqc-governance-bundle',
        ];
        const rows = ids.map((sid) => {
          const m = prov.deliverableManifestFor(sid);
          if (!m) return '';
          return `<tr><td style="padding:6px 8px"><code>${esc(m.filename)}</code></td><td style="padding:6px 8px">${Number(m.byteSize).toLocaleString('en-US')} B</td><td style="padding:6px 8px"><code>${esc(m.sha256.slice(0, 16))}…</code></td><td style="padding:6px 8px"><button type="button" data-live-inspect="/api/catalog/deliverable-manifest/${encodeURIComponent(sid)}" data-live-title="Deliverable Manifest: ${esc(m.filename)}" style="background:transparent;border:0;padding:0;color:var(--accent);font:inherit;font-weight:700;cursor:pointer">Inspect →</button></td></tr>`;
        }).join('');
        if (!rows) return '';
        return `<details id="deliverable-manifest-preview" style="margin-top:14px;border:1px solid var(--line);border-radius:10px;padding:10px 14px;background:#0a1122"><summary style="cursor:pointer;font-weight:700;color:var(--accent);font-size:13px">Proof-Before-Pay: Inspect exact deliverable filenames, sizes &amp; SHA-256</summary><div style="overflow-x:auto;margin-top:10px"><table style="width:100%;border-collapse:collapse;font-size:12.5px;text-align:left"><thead><tr style="border-bottom:1px solid var(--line);color:var(--muted)"><th style="padding:6px 8px">File</th><th style="padding:6px 8px">Size</th><th style="padding:6px 8px">SHA-256</th><th style="padding:6px 8px">Manifest</th></tr></thead><tbody>${rows}</tbody></table></div><div id="deliverable-manifest-out" class="result" aria-live="polite" style="margin-top:10px"></div></details>`;
      } catch (_) {
        return '';
      }
    })()}
  </section>

  <section class="card cta">
    <div>
      <h2>Need custom production integration?</h2>
      <p class="note" style="margin:0;color:var(--muted)">Upgrade to a done-for-you fix pack or request a custom hybrid PQC + DGG-PROOF integration quote.</p>
    </div>
    <div style="display:flex;gap:12px;align-items:center;flex-wrap:wrap">
      <a class="btn" href="/services">Explore All 85 Services</a>
      <a class="link" href="/enterprise#enterprise-contact">Request Enterprise Quote</a>
    </div>
  </section>
</div>

<p class="note">Honesty note: AES-256-GCM protects confidentiality at rest with ~128-bit Grover-adjusted symmetric margin; asymmetric post-quantum signatures use NIST FIPS 204 <code>ML-DSA-65</code> via <code>@noble/post-quantum</code>. No quantum hardware is attached or claimed, and <code>HYBRID-PQ-ATTEST/1.0</code> is an original ZeusAI composition — not claimed as an IETF RFC or world-first.</p>
</div>
<script${nonceAttr}>
(function(){
  function escHtml(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});}
  function parseHeaders(text){
    var h={};
    String(text||'').split(/\\r?\\n/).forEach(function(line){
      var idx=line.indexOf(':');
      if(idx>0){
        var k=line.slice(0,idx).trim();
        var v=line.slice(idx+1).trim();
        if(k) h[k]=v;
      }
    });
    return h;
  }
  function show(el,html){el.style.display='block';el.innerHTML=html;}
  document.getElementById('presetStrong').addEventListener('click',function(){
    document.getElementById('rawHeaders').value=[
      'Strict-Transport-Security: max-age=63072000; includeSubDomains',
      "Content-Security-Policy: default-src 'self'; frame-ancestors 'none'",
      'X-Content-Type-Options: nosniff',
      'Referrer-Policy: strict-origin-when-cross-origin',
      'Permissions-Policy: camera=(), microphone=()',
      'Cross-Origin-Opener-Policy: same-origin',
      'Cross-Origin-Resource-Policy: same-origin'
    ].join('\\n');
    document.getElementById('tlsVersion').value='TLSv1.3';
    document.getElementById('kexGroup').value='X25519MLKEM768';
  });
  document.getElementById('presetWeak').addEventListener('click',function(){
    document.getElementById('rawHeaders').value='Server: nginx/1.24.0\\nX-Powered-By: Express';
    document.getElementById('tlsVersion').value='TLSv1.2';
    document.getElementById('kexGroup').value='X25519';
  });
  document.getElementById('runHeadersAudit').addEventListener('click',async function(){
    var out=document.getElementById('headersResult');
    var payload={
      headers:parseHeaders(document.getElementById('rawHeaders').value),
      tlsVersion:document.getElementById('tlsVersion').value||undefined,
      kexGroup:document.getElementById('kexGroup').value||undefined
    };
    try{
      var r=await fetch('/api/security/headers-audit',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});
      var j=await r.json();
      if(!j.ok) return show(out,'<span class="bad">Error: '+escHtml(j.error||'failed')+'</span>');
      var ha=j.headersAudit||{};
      var cls=ha.score>=85?'ok':(ha.score>=60?'warn':'bad');
      var rows=Object.keys(ha.checks||{}).map(function(k){
        var c=ha.checks[k];
        return '<tr><td><code>'+escHtml(k)+'</code></td><td class="'+(c.ok?'ok':'bad')+'">'+(c.ok?'PASS':'FAIL')+'</td><td>'+escHtml(c.weight)+'</td></tr>';
      }).join('');
      var tls=j.tlsReadiness?'<p><strong>TLS/PQC edge:</strong> <code>'+escHtml(j.tlsReadiness.status)+'</code> (TLS 1.3: '+escHtml(j.tlsReadiness.tls13)+', hybrid PQ KEX: '+escHtml(j.tlsReadiness.hybridPqKex)+')</p>':'';
      var recs=(ha.recommendations||[]).concat((j.tlsReadiness&&j.tlsReadiness.recommendations)||[]);
      var recHtml=recs.length?'<ul>'+recs.map(function(x){return '<li>'+escHtml(x)+'</li>';}).join('')+'</ul>':'<p class="ok">No header or TLS recommendations.</p>';
      show(out,'<p><strong>Grade:</strong> <span class="'+cls+'">'+escHtml(ha.grade)+' ('+escHtml(ha.score)+'/100)</span></p>'+tls+'<table><thead><tr><th>Header check</th><th>Status</th><th>Weight</th></tr></thead><tbody>'+rows+'</tbody></table>'+recHtml);
    }catch(e){show(out,'<span class="bad">Network error: '+escHtml(e.message)+'</span>');}
  });
  document.getElementById('checkPqStatus').addEventListener('click',async function(){
    var out=document.getElementById('pqResult');
    try{
      var r=await fetch('/api/security/hybrid-pq/status');
      var j=await r.json();
      show(out,'<pre>'+escHtml(JSON.stringify(j,null,2))+'</pre>');
    }catch(e){show(out,'<span class="bad">Network error: '+escHtml(e.message)+'</span>');}
  });
  document.getElementById('runVerifyPq').addEventListener('click',async function(){
    var out=document.getElementById('pqResult');
    var env;
    try{env=JSON.parse(document.getElementById('pqEnvelope').value);}catch(e){return show(out,'<span class="bad">Invalid envelope JSON: '+escHtml(e.message)+'</span>');}
    var payload={
      envelope:env,
      ed25519PublicKey:document.getElementById('edPub').value.trim()||undefined,
      mlDsaPublicKey:document.getElementById('mlPub').value.trim()||undefined,
      requireBoth:document.getElementById('requireBoth').checked
    };
    try{
      var r=await fetch('/api/security/verify-hybrid-pq',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});
      var j=await r.json();
      var cls=j.ok?'ok':'bad';
      show(out,'<p><strong class="'+cls+'">'+(j.ok?'VERIFIED':'REJECTED')+'</strong> — reason/mode: <code>'+escHtml(j.reason||j.mode)+'</code></p><pre>'+escHtml(JSON.stringify(j,null,2))+'</pre>');
    }catch(e){show(out,'<span class="bad">Network error: '+escHtml(e.message)+'</span>');}
  });
  var mOut=document.getElementById('deliverable-manifest-out');
  document.querySelectorAll('button[data-live-inspect]').forEach(function(btn){
    btn.addEventListener('click',async function(){
      if(!mOut) return;
      var url=btn.getAttribute('data-live-inspect');
      show(mOut,'Loading manifest...');
      try{
        var r=await fetch(url);
        var j=await r.json();
        show(mOut,'<p><strong>'+escHtml(btn.getAttribute('data-live-title')||'Manifest')+'</strong></p><pre>'+escHtml(JSON.stringify(j,null,2))+'</pre>');
      }catch(e){show(mOut,'<span class="bad">Network error: '+escHtml(e.message)+'</span>');}
    });
  });
})();
</script>
</body></html>`;
}

module.exports = {
  wellKnownJson,
  pageHtml,
};
