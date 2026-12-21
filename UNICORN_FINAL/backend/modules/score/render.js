'use strict';
function fmtScore(v){if(v==null||v==='')return 'not measured yet';const n=Number(v);return Number.isFinite(n)&&n>=0&&n<=100?Math.round(n)+'/100':'not measured yet';}

function esc(value) {
  return String(value == null ? '' : value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function page(title, body, extraHead) {
  return '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'
    + esc(title) + '</title>' + (extraHead || '')
    + '<style>'
    + ':root{--bg:#070a14;--card:#0f1426;--line:rgba(138,92,255,.28);--ink:#eaf0ff;--mut:#9cb0d4;--blue:#7dd3fc;--acc:#00ffa3}'
    + '*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--ink);font:15.5px/1.6 system-ui,-apple-system,Segoe UI,Roboto,sans-serif}'
    + 'a{color:var(--blue);text-decoration:none}a:hover{text-decoration:underline}'
    + 'header.top{display:flex;justify-content:space-between;align-items:center;gap:14px;flex-wrap:wrap;max-width:1080px;margin:0 auto;padding:16px 20px;border-bottom:1px solid rgba(255,255,255,.08)}'
    + '.brand{font-weight:800;font-size:18px;color:#fff;white-space:nowrap}'
    + '.nav{display:flex;gap:16px;flex-wrap:wrap;align-items:center;font-size:14px}'
    + 'main{max-width:860px;margin:0 auto;padding:28px 20px 64px}'
    + '.card{background:var(--card);border:1px solid var(--line);border-radius:16px;padding:22px;margin:16px 0}'
    + '.btn{display:inline-block;padding:10px 16px;border-radius:10px;border:0;background:linear-gradient(135deg,#8a5cff,#00d4ff);color:#060812;font-weight:700;font-size:14px;cursor:pointer;text-decoration:none}'
    + '.btn-ghost{background:rgba(255,255,255,.07);color:#eaf0ff;border:1px solid rgba(255,255,255,.16)}'
    + 'input{font:inherit;padding:10px 12px;border-radius:9px;border:1px solid rgba(255,255,255,.2);background:#090d1b;color:#fff;min-width:260px}'
    + 'code{font-family:ui-monospace,monospace;word-break:break-all;font-size:13px}'
    + 'pre{background:#090d1b;border:1px solid rgba(255,255,255,.12);border-radius:10px;padding:12px;overflow:auto;font-size:12.5px}'
    + 'footer.ft{max-width:1080px;margin:24px auto 0;padding:22px 20px 36px;border-top:1px solid rgba(255,255,255,.08);display:flex;justify-content:space-between;flex-wrap:wrap;gap:12px;color:var(--mut);font-size:13px}'
    + '</style></head><body>'
    + '<header class="top">'
    + '<a class="brand" href="/">⚡ ZeusAI</a>'
    + '<nav class="nav">'
    + '<a href="/">Home</a>'
    + '<a href="/academy">Academy</a>'
    + '<a href="/products">Products</a>'
    + '<a href="/marketplace/unicorn">Marketplace</a>'
    + '<a href="/index/ai-readiness">World AI Index</a>'
    + '<a href="/witness">Witness Proofs</a>'
    + '<a href="/trust">Trust &amp; Security</a>'
    + '<a href="/account">Account</a>'
    + '</nav></header>'
    + '<main>' + body + '</main>'
    + '<footer class="ft">'
    + '<div>⚡ <strong>ZeusAI Verifiable Delivery Ledger</strong> · Ed25519 Signed</div>'
    + '<div style="display:flex;gap:14px;flex-wrap:wrap">'
    + '<a href="/">Home</a><a href="/witness">Witness Proofs</a><a href="/academy">Academy</a><a href="/trust">Trust Center</a><a href="/tools/ai-readiness-audit">Free AI Audit</a>'
    + '</div></footer></body></html>';
}

function landing(stats, examples) {
  const cards = examples.length
    ? examples.map((row) => '<p><a href="/score/' + esc(row.public_slug) + '">' + esc(row.domain) + ' · ' + esc(fmtScore(row.score_total)) + '</a></p>').join('')
    : '<p style="color:var(--mut)">No business score has been stored yet — run a free scan above or try our <a href="/tools/ai-readiness-audit">12-Point AI-Search Readiness Audit</a>.</p>';
  return page('What\'s your business score? — ZeusAI', [
    '<h1>What\'s your business score? Free, signed, verifiable.</h1>',
    '<div class="card"><form method="post" action="/api/score" style="display:flex;gap:10px;flex-wrap:wrap"><input name="url" type="url" required placeholder="https://example.com" style="flex:1"> <button class="btn" type="submit">Get my score →</button></form></div>',
    '<p><strong>' + Number(stats.total_scores || 0) + '</strong> businesses scored · First 100 scores are Founding Scores permanently logged in the public ledger.</p>',
    '<div class="card">' + cards + '</div>',
    '<p>Every score is cryptographically signed with Ed25519. Inspect live proofs at <a href="/witness">/witness</a> or browse the <a href="/index/ai-readiness">Global AI-Readiness World Index</a>.</p>',
  ].join(''));
}

function report(score, pack) {
  const bars = Object.keys(score.sub_scores || {}).map((name) => (
    '<p>' + esc(name) + ': <strong>' + esc(score.sub_scores[name]) + '/20</strong></p>'
  )).join('');
  const recs = (score.recommendations || []).map((line) => '<li>' + esc(line) + '</li>').join('');
  const head = '<meta property="og:title" content="' + esc(score.domain) + ' scored ' + esc(fmtScore(score.score_total)) + '">'
    + '<meta property="og:image" content="' + esc(pack.og_image_url) + '">'
    + '<meta name="twitter:card" content="summary_large_image">'
    + '<meta name="twitter:image" content="' + esc(pack.og_image_url) + '">';
  return page(score.domain + ' · ' + fmtScore(score.score_total) + ' — ZeusAI', [
    '<h1>' + esc(score.domain) + '</h1>',
    '<div class="card"><p style="font-size:48px;font-weight:900;margin:0 0 12px;color:var(--acc)">' + esc(fmtScore(score.score_total)) + '</p>',
    bars,
    '<p>' + esc(score.summary || 'No summary was produced.') + '</p>',
    '<ul>' + recs + '</ul>',
    '<p style="color:var(--mut)">Price locked for 24h until ' + esc(pack.locked_until) + '.</p>',
    '<p style="display:flex;gap:10px;flex-wrap:wrap"><a class="btn" href="/score/' + esc(score.public_slug) + '/upgrade?tier=report">Full report — $' + esc(pack.report_usd) + '</a> <a class="btn btn-ghost" href="/score/' + esc(score.public_slug) + '/upgrade?tier=audit">Full audit — $' + esc(pack.audit_usd) + '</a></p></div>',
    '<div class="card"><p>' + esc(pack.copy_text) + '</p><pre>' + esc(pack.badge_embed_code) + '</pre></div>',
    '<p><a href="' + esc(pack.witness_url) + '">Witness Proof</a> · <a href="' + esc(pack.ledger_url) + '">Public Ledger</a> · <a href="/witness">Public Ed25519 Key</a></p>',
    '<p>Powered by ZeusAI — <a href="/score">get your free score</a></p>',
  ].join(''), head);
}

function ledgerPage(rows, witnessCount) {
  const list = Array.isArray(rows) ? rows : [];
  const itemsHtml = list.length
    ? '<ul style="padding-left:20px">' + list.map((row) => '<li style="margin:8px 0"><code>' + esc(row.id) + '</code>' + (row.offerId ? (' · ' + esc(row.offerId)) : '') + ' · <a href="/ledger/' + esc(encodeURIComponent(String(row.id))) + '">Inspect →</a></li>').join('') + '</ul>'
    : '<p style="color:var(--mut);margin:0">No public paid delivery has been recorded yet. ZeusAI never fabricates deliveries or customer orders — every real settled delivery appears here automatically with an Ed25519 signature.</p>';
  return page('Public Verifiable Delivery Ledger — ZeusAI', [
    '<h1>Public Verifiable Delivery Ledger</h1>',
    '<p style="color:var(--mut)">Every settled digital delivery and Ed25519 cryptographic proof is recorded transparently. Zero fabricated rows.</p>',
    '<div class="card"><h2 style="margin-top:0">Settled Public Deliveries (' + list.length + ')</h2>' + itemsHtml + '</div>',
    '<div class="card"><h2 style="margin-top:0">Ed25519 Witness Proofs (' + Number(witnessCount || 0) + ' Active)</h2>'
      + '<p style="color:var(--mut)">Academy certificates, pre-trade thesis time-capsules, proof-of-execution credentials, and public attestations are stored in the live Ed25519 Witness Ledger.</p>'
      + '<p style="display:flex;gap:10px;flex-wrap:wrap"><a class="btn" href="/witness">Inspect Ed25519 Witness Ledger →</a><a class="btn btn-ghost" href="/academy">Explore Verifiable Academy</a><a class="btn btn-ghost" href="/trust">Trust Center</a></p></div>',
  ].join(''));
}

function ledgerEntryPage(entryId) {
  const clean = String(entryId || '').replace(/[^a-zA-Z0-9._-]/g, '');
  return page('Ledger Entry ' + clean + ' — ZeusAI', [
    '<h1>Public Ledger Entry</h1>',
    '<div class="card"><p>Entry ID: <code>' + esc(clean) + '</code></p>'
      + '<p style="color:var(--mut)">Inspect matching cryptographic signatures in the live Ed25519 Witness Registry.</p>'
      + '<p style="display:flex;gap:10px;flex-wrap:wrap"><a class="btn" href="/witness/' + esc(encodeURIComponent(clean)) + '">Check Witness Proof →</a><a class="btn btn-ghost" href="/ledger">← Back to Public Ledger</a></p></div>',
  ].join(''));
}

module.exports = { landing, report, ledgerPage, ledgerEntryPage };
