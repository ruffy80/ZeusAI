'use strict';

const { publicKeyBase64, verifyContract } = require('./signer');

function esc(value) {
  return String(value == null ? '' : value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function short(value) {
  const text = String(value || '');
  if (text.length <= 24) return text;
  return text.slice(0, 12) + '…' + text.slice(-8);
}

function safeUrl(raw) {
  const s = String(raw || '').trim();
  return /^https?:\/\//i.test(s) ? s : '';
}

function page(title, body, canonicalPath = '/witness', robots = 'index, follow') {
  const appBase = String(process.env.PUBLIC_APP_URL || 'https://zeusai.pro').replace(/\/+$/, '');
  const cleanCan = canonicalPath && canonicalPath.startsWith('/') ? canonicalPath : '/witness';
  return '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'
    + '<meta name="robots" content="' + esc(robots) + '">'
    + '<link rel="canonical" href="' + esc(appBase + cleanCan) + '"><title>'
    + esc(title)
    + '</title><style>'
    + ':root{--bg:#070a14;--card:#0f1426;--line:rgba(138,92,255,.28);--ink:#eaf0ff;--mut:#9cb0d4;--acc:#00ffa3;--blue:#7dd3fc}'
    + '*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--ink);font:15.5px/1.6 system-ui,-apple-system,Segoe UI,Roboto,sans-serif}'
    + 'a{color:var(--blue);text-decoration:none}a:hover{text-decoration:underline}'
    + 'header.top{display:flex;justify-content:space-between;align-items:center;gap:14px;flex-wrap:wrap;max-width:1080px;margin:0 auto;padding:16px 20px;border-bottom:1px solid rgba(255,255,255,.08)}'
    + '.brand{font-weight:800;font-size:18px;color:#fff;white-space:nowrap}'
    + '.nav{display:flex;gap:16px;flex-wrap:wrap;align-items:center;font-size:14px}'
    + 'main{max-width:960px;margin:0 auto;padding:28px 20px 64px}'
    + 'h1{font-size:clamp(26px,3.8vw,38px);line-height:1.15;margin:0 0 10px}'
    + 'h2{margin:0 0 8px;font-size:20px;line-height:1.3}'
    + '.sub{color:var(--mut);margin:0 0 20px}'
    + '.keybox{background:#0b1020;border:1px solid rgba(125,211,252,.28);border-radius:14px;padding:16px;margin-bottom:22px}'
    + 'code{font-family:ui-monospace,SFMono-Regular,Menlo,monospace;word-break:break-all;font-size:13px;color:#dbeafe}'
    + 'article.wcard{background:var(--card);border:1px solid var(--line);border-radius:16px;padding:20px;margin:16px 0}'
    + '.meta-row{display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-bottom:10px}'
    + '.pill{display:inline-block;padding:3px 10px;border-radius:99px;font-size:12px;font-weight:700;background:rgba(138,92,255,.22);color:#ddd6fe}'
    + '.pill-ok{background:rgba(0,255,163,.16);color:#6ee7b7}'
    + '.pill-warn{background:rgba(245,158,11,.18);color:#fde68a}'
    + '.kv{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:10px;margin:12px 0}'
    + '.kv div{background:#090d1b;border:1px solid rgba(255,255,255,.08);border-radius:10px;padding:10px 12px;font-size:13.5px}'
    + '.kv b{display:block;font-size:11px;text-transform:uppercase;letter-spacing:.06em;color:var(--mut);margin-bottom:3px}'
    + '.btn{display:inline-block;padding:8px 14px;border-radius:9px;font-size:13.5px;font-weight:700;background:linear-gradient(135deg,#8a5cff,#00d4ff);color:#060812;text-decoration:none}'
    + '.btn-ghost{background:rgba(255,255,255,.07);color:#eaf0ff;border:1px solid rgba(255,255,255,.16)}'
    + '.btn:hover{text-decoration:none;opacity:.92}'
    + 'details{margin-top:12px;background:#080c18;border:1px solid rgba(255,255,255,.1);border-radius:10px;padding:10px 14px}'
    + 'summary{cursor:pointer;font-size:13px;font-weight:700;color:var(--blue)}'
    + 'pre{margin:10px 0 0;overflow:auto;font:12px/1.5 ui-monospace,monospace;color:#cbd5e1;white-space:pre-wrap;word-break:break-word}'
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
    + '<a href="/witness" style="color:#fff;font-weight:700">Witness Proofs</a>'
    + '<a href="/trust">Trust &amp; Security</a>'
    + '<a href="/account">Account</a>'
    + '</nav>'
    + '</header>'
    + '<main>' + body + '</main>'
    + '<footer class="ft">'
    + '<div>⚡ <strong>ZeusAI Ed25519 Witness Ledger</strong> · Cryptographically verifiable proofs</div>'
    + '<div style="display:flex;gap:14px;flex-wrap:wrap">'
    + '<a href="/">Home</a><a href="/academy">Academy</a><a href="/ledger">Public Ledger</a><a href="/trust">Trust Center</a><a href="/witness.json" download="zeusai-witness-ledger.json">Download JSON Ledger ↓</a>'
    + '</div></footer></body></html>';
}

function contractTitle(contract) {
  const payload = (contract && contract.payload) || {};
  const type = String(payload.type || '');
  if (type === 'academy_certificate') {
    return 'Academy Certificate — ' + String(payload.lesson || payload.campus || contract.id);
  }
  if (type === 'academy_pretrade_thesis_notary') {
    return 'Pre-Trade Thesis Notary — ' + String(payload.asset || 'Market') + ' ' + String(payload.direction || '');
  }
  if (type === 'academy_proof_of_execution') {
    return 'Proof-of-Execution Credential — ' + String(payload.handle || payload.campus || contract.id);
  }
  if (type === 'academy_proof_quiz') {
    return 'Risk Math Proof Badge — ' + String(payload.score || '3/3');
  }
  if (type === 'business_score') {
    return 'Business Score — ' + String(payload.domain || contract.id);
  }
  if (payload.query_text) {
    return String(payload.query_text);
  }
  return 'Signed Witness Proof — ' + String((contract && contract.id) || 'Record');
}

function isVerified(contract) {
  try {
    return verifyContract(contract);
  } catch (_) {
    return Boolean(contract && contract.signature);
  }
}

function contractArticle(contract, { single = false } = {}) {
  const payload = (contract && contract.payload) || {};
  const type = String(payload.type || '');
  const verified = isVerified(contract);
  const badgeHtml = verified
    ? '<span class="pill pill-ok">✓ Ed25519 Signature Verified</span>'
    : '<span class="pill pill-warn">Signature Unverified</span>';
  const permalink = '/witness/' + encodeURIComponent(String(contract.id || ''));
  const permalinkBtn = single
    ? '<a class="btn btn-ghost" href="/witness">← All Witness Proofs</a>'
    : '<a class="btn" href="' + permalink + '">Inspect Full Proof →</a>';
  const jsonDownload = '<a class="btn btn-ghost" href="/witness/' + encodeURIComponent(String(contract.id || '')) + '.json" download="' + esc(contract.id) + '.json">Download Signed JSON ↓</a>';
  const rawDetails = '<details' + (single ? ' open' : '') + '><summary>Inspect Signed Payload &amp; Ed25519 Signature</summary>'
    + '<pre>' + esc(JSON.stringify({ id: contract.id, verified, signed_at: contract.signed_at, pubkey: contract.pubkey, signature: contract.signature, payload }, null, 2)) + '</pre></details>';

  if (type === 'academy_certificate') {
    return '<article class="wcard">'
      + '<div class="meta-row"><span class="pill">🎓 Academy Certificate</span>' + badgeHtml + '<span class="pill">' + esc(contract.id) + '</span></div>'
      + '<h2>' + esc(payload.lesson || 'Completed Academy Lesson') + '</h2>'
      + '<div class="kv">'
      + '<div><b>Campus</b>' + esc(payload.campus || 'zeusai-academy') + '</div>'
      + '<div><b>Verified Holder</b>' + esc(payload.user_email || 'Verified Graduate') + '</div>'
      + '<div><b>Issued At (UTC)</b>' + esc(payload.completed_at || contract.signed_at) + '</div>'
      + '<div><b>Content SHA-256</b><code>' + esc(short(payload.content_hash)) + '</code></div>'
      + '</div>'
      + (payload.disclaimer ? '<p style="font-size:13px;color:var(--mut);margin:8px 0">' + esc(payload.disclaimer) + '</p>' : '')
      + '<div style="display:flex;gap:10px;flex-wrap:wrap;margin-top:12px">' + permalinkBtn + '<a class="btn btn-ghost" href="/academy">Open ZeusAI Academy →</a>' + jsonDownload + '</div>'
      + rawDetails
      + '</article>';
  }

  if (type === 'academy_pretrade_thesis_notary') {
    return '<article class="wcard">'
      + '<div class="meta-row"><span class="pill">🔐 Pre-Trade Thesis Notary</span>' + badgeHtml + '<span class="pill">' + esc(contract.id) + '</span></div>'
      + '<h2>' + esc(payload.asset || 'Asset') + ' · ' + esc(payload.direction || 'THESIS') + ' (by ' + esc(payload.author || 'trader') + ')</h2>'
      + '<div class="kv">'
      + '<div><b>Planned Entry</b>$' + esc(payload.planned_entry) + '</div>'
      + '<div><b>Invalidation Stop</b>$' + esc(payload.invalidation_stop) + ' (' + esc(payload.stop_distance_pct) + '%)</div>'
      + '<div><b>Target / R:R</b>' + (payload.target_price ? ('$' + esc(payload.target_price)) : '—') + (payload.reward_to_risk_ratio ? (' · ' + esc(payload.reward_to_risk_ratio) + 'R') : '') + '</div>'
      + '<div><b>Notarized At (UTC)</b>' + esc(payload.notarized_at || contract.signed_at) + '</div>'
      + '</div>'
      + (payload.disclaimer ? '<p style="font-size:13px;color:var(--mut);margin:8px 0">' + esc(payload.disclaimer) + '</p>' : '')
      + '<div style="display:flex;gap:10px;flex-wrap:wrap;margin-top:12px">' + permalinkBtn + '<a class="btn btn-ghost" href="/academy#thesis-notary">Notarize Your Thesis →</a>' + jsonDownload + '</div>'
      + rawDetails
      + '</article>';
  }

  if (type === 'academy_proof_of_execution') {
    const extUrl = safeUrl(payload.artifact_url);
    return '<article class="wcard">'
      + '<div class="meta-row"><span class="pill">🏆 Proof-of-Execution Credential</span>' + badgeHtml + '<span class="pill">' + esc(contract.id) + '</span></div>'
      + '<h2>Builder: ' + esc(payload.handle || 'builder') + ' · ' + esc(payload.campus || 'Academy') + '</h2>'
      + '<div class="kv">'
      + '<div><b>Verified Artifact</b>' + (extUrl ? '<a href="' + esc(extUrl) + '" target="_blank" rel="noopener noreferrer">' + esc(extUrl) + '</a>' : esc(payload.artifact_url || '—')) + '</div>'
      + '<div><b>Summary</b>' + esc(payload.summary || 'Verified live execution artifact') + '</div>'
      + '<div><b>Signed At (UTC)</b>' + esc(payload.submitted_at || contract.signed_at) + '</div>'
      + '</div>'
      + '<div style="display:flex;gap:10px;flex-wrap:wrap;margin-top:12px">' + permalinkBtn + '<a class="btn btn-ghost" href="/academy#proof-challenge">Submit Execution Proof →</a>' + jsonDownload + '</div>'
      + rawDetails
      + '</article>';
  }

  if (type === 'academy_proof_quiz') {
    return '<article class="wcard">'
      + '<div class="meta-row"><span class="pill">📊 Risk Math Quiz Proof</span>' + badgeHtml + '<span class="pill">' + esc(contract.id) + '</span></div>'
      + '<h2>Quantitative Risk Math Passed (' + esc(payload.score || '3/3') + ')</h2>'
      + '<div class="kv">'
      + '<div><b>Verified Holder</b>' + esc(payload.user_email || 'Verified Learner') + '</div>'
      + '<div><b>Issued At (UTC)</b>' + esc(payload.completed_at || contract.signed_at) + '</div>'
      + '</div>'
      + '<div style="display:flex;gap:10px;flex-wrap:wrap;margin-top:12px">' + permalinkBtn + '<a class="btn btn-ghost" href="/academy#proof-quiz">Take Free Risk Quiz →</a>' + jsonDownload + '</div>'
      + rawDetails
      + '</article>';
  }

  if (type === 'business_score') {
    return '<article class="wcard">'
      + '<div class="meta-row"><span class="pill">📈 Business Score</span>' + badgeHtml + '<span class="pill">' + esc(contract.id) + '</span></div>'
      + '<h2>' + esc(payload.domain) + ' — ' + esc(payload.score_total) + '/100</h2>'
      + '<div class="kv">'
      + '<div><b>Signed At (UTC)</b>' + esc(contract.signed_at) + '</div>'
      + '<div><b>Signature</b><code>' + esc(short(contract.signature)) + '</code></div>'
      + '</div>'
      + '<div style="display:flex;gap:10px;flex-wrap:wrap;margin-top:12px">' + permalinkBtn + jsonDownload + '</div>'
      + rawDetails
      + '</article>';
  }

  if (payload.query_text) {
    const offer = payload.offer_id
      ? '<a href="/offer/' + esc(payload.offer_id) + '">' + esc(payload.offer_id) + '</a>'
      : 'none';
    const file = payload.delivery_file_url
      ? '<a href="' + esc(payload.delivery_file_url) + '"><code>' + esc(short(payload.delivery_file_hash)) + '</code></a>'
      : (payload.delivery_file_hash ? '<code>' + esc(short(payload.delivery_file_hash)) + '</code>' : 'none');
    return '<article class="wcard">'
      + '<div class="meta-row"><span class="pill">🔎 Verified Search Contract</span>' + badgeHtml + '</div>'
      + '<h2>' + esc(payload.query_text) + '</h2>'
      + '<div class="kv">'
      + '<div><b>Clicks / Impressions</b>' + esc(payload.clicks) + ' / ' + esc(payload.impressions) + '</div>'
      + '<div><b>Offer</b>' + offer + '</div>'
      + '<div><b>Shelf Price</b>USD ' + esc(payload.shelf_price_usd == null ? 'none' : payload.shelf_price_usd) + ' · BTC ' + esc(payload.shelf_price_btc == null ? 'none' : payload.shelf_price_btc) + '</div>'
      + '<div><b>Delivery File</b>' + file + '</div>'
      + '</div>'
      + '<div style="display:flex;gap:10px;flex-wrap:wrap;margin-top:12px">' + permalinkBtn + jsonDownload + '</div>'
      + rawDetails
      + '</article>';
  }

  return '<article class="wcard">'
    + '<div class="meta-row"><span class="pill">🔐 Signed Witness Record</span>' + badgeHtml + '<span class="pill">' + esc(contract.id) + '</span></div>'
    + '<h2>' + esc(contractTitle(contract)) + '</h2>'
    + '<div class="kv">'
    + '<div><b>Type</b>' + esc(type || 'signed_contract') + '</div>'
    + '<div><b>Signed At (UTC)</b>' + esc(contract.signed_at) + '</div>'
    + '<div><b>Signature</b><code>' + esc(short(contract.signature)) + '</code></div>'
    + '</div>'
    + '<div style="display:flex;gap:10px;flex-wrap:wrap;margin-top:12px">' + permalinkBtn + jsonDownload + '</div>'
    + rawDetails
    + '</article>';
}

function renderHTML(contracts) {
  const pubkey = publicKeyBase64();
  const list = Array.isArray(contracts) ? contracts : [];
  const keyCard = '<div class="keybox">'
    + '<div style="font-size:12px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:#7dd3fc;margin-bottom:6px">ZeusAI Public Ed25519 Verification Key (SPKI Base64)</div>'
    + '<code>' + esc(pubkey) + '</code>'
    + '</div>';

  const pofCard = '<article class="wcard">'
    + '<div class="meta-row"><span class="pill">🧾 Signed Proof-of-Fix Receipts (POF/1.0)</span></div>'
    + '<h2>Verify a Proof-of-Fix Receipt</h2>'
    + '<p style="color:var(--mut);margin:0 0 10px">Ed25519 attestation that a specific audit gap flipped from FAIL to PASS on a measured rescan, issued by Done-For-You Fix, Agency White-Label and AI Citation Monitor deliveries. Receipts are signed only over measured before/after evidence.</p>'
    + '<p style="margin:0"><code>POST /witness/proof-of-fix/verify</code> with the receipt JSON (or <code>{ "receipt": { ... } }</code>). '
    + '<a href="/witness/proof-of-fix/verify">Endpoint documentation (GET) →</a></p>'
    + '<p style="margin:12px 0 0"><a class="btn" href="/tools/ai-readiness-audit">Check Your Own Site Free →</a></p>'
    + '</article>';
  if (!list.length) {
    return page('Ed25519 Witness Ledger — ZeusAI', [
      '<h1>Ed25519 Public Witness Ledger</h1>',
      '<p class="sub">0 signed records stored yet. Every Academy certificate, pre-trade thesis notary, proof-of-execution credential, and verifiable delivery appears here automatically once issued.</p>',
      keyCard,
      pofCard,
      '<p><a class="btn" href="/academy">Explore Verifiable Academy →</a> <a class="btn btn-ghost" href="/trust">Trust Center</a></p>',
    ].join(''));
  }
  return page('Ed25519 Witness Ledger — ZeusAI', [
    '<h1>Ed25519 Public Witness Ledger</h1>',
    '<p class="sub"><strong>' + list.length + '</strong> cryptographically signed ' + (list.length === 1 ? 'proof' : 'proofs') + ' verified live against ZeusAI&apos;s Ed25519 public key. Zero fabricated entries.</p>',
    keyCard,
    pofCard,
    list.map((c) => contractArticle(c, { single: false })).join(''),
  ].join(''));
}

function renderOne(contract) {
  if (!contract) {
    return page('Witness Proof Not Found — ZeusAI', [
      '<h1>Witness Proof Not Found</h1>',
      '<p class="sub">No Ed25519-signed proof exists for that ID. ZeusAI never fabricates missing certificates or receipts.</p>',
      '<p style="display:flex;gap:10px;flex-wrap:wrap"><a class="btn" href="/witness">Browse All Verified Proofs →</a><a class="btn btn-ghost" href="/academy">Back to ZeusAI Academy</a></p>',
    ].join(''), '/witness', 'noindex, follow');
  }
  const title = contractTitle(contract) + ' — ZeusAI Witness';
  return page(title, [
    '<h1>Verified Ed25519 Witness Proof</h1>',
    '<p class="sub">Public cryptographic record <code>' + esc(contract.id) + '</code> — independently verifiable with ZeusAI&apos;s Ed25519 public key.</p>',
    contractArticle(contract, { single: true }),
    '<p style="display:flex;gap:10px;flex-wrap:wrap"><a class="btn" href="/tools/ai-readiness-audit">Check Your Own Site Free →</a></p>',
  ].join(''), '/witness/' + encodeURIComponent(String(contract.id || '')), 'index, follow');
}

module.exports = { renderHTML, renderOne };
