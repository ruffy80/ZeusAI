'use strict';

/**
 * ZeusAI Programmatic Head-to-Head Battle Pages (GET /vs/:pair)
 * e.g. /vs/openai.com-vs-anthropic.com, /vs/zeusai.pro-vs-openai.com
 *
 * Zero fabrication:
 *   - Displays real live 12-point scores when cached in ACME/1.0 or AIWI/1.0.
 *   - If either side is unscanned, marks page noindex and provides 1-click live scan
 *     right on the page (never invents numeric scores).
 *   - Includes 1200x630 Split-Screen VS OG Card, 12-point check-by-check winner matrix,
 *     Before/After Fix-Pack Diff Preview for the trailing domain, X/LinkedIn share bar,
 *     and 3-rail checkout (BTC -10%, PayPal, NOWPayments — ZERO Stripe).
 *
 * Trusted Types & strict CSP nonce compliant.
 */

const acme = require('../../backend/modules/autonomous-client-magnet');
const aiwi = require('../../backend/modules/ai-readiness-world-index');
const liveInspect = require('./live-inspect-bootstrap');

const DOMAIN = (process.env.PUBLIC_APP_URL || 'https://zeusai.pro')
  .replace(/^['"]|['"]$/g, '')
  .replace(/\/+$/, '');

const CURATED_BATTLE_PAIRS = aiwi.CURATED_BATTLE_PAIRS || [];

function esc(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function safeJsonLd(obj) {
  return JSON.stringify(obj).replace(/</g, '\\u003c');
}

/**
 * Ambiguity-safe parser for ':pair' (e.g. 'openai.com-vs-anthropic.com').
 * Tests every '-vs-' split index so even hostnames containing '-vs-' resolve cleanly,
 * and rejects private IPs / invalid FQDNs / identical hosts.
 */
function parseVsPair(rawPair) {
  let decoded = '';
  try {
    decoded = decodeURIComponent(String(rawPair || ''));
  } catch (_) {
    return { ok: false, statusCode: 400, error: 'malformed_pair' };
  }
  const clean = decoded.trim().toLowerCase().replace(/^\/+|\/+$/g, '');
  if (!clean || clean.length > 520) {
    return { ok: false, statusCode: 400, error: 'invalid_pair_length' };
  }

  let match = null;
  let searchFrom = 0;
  while (searchFrom < clean.length) {
    const idx = clean.indexOf('-vs-', searchFrom);
    if (idx === -1) break;
    const leftRaw = clean.slice(0, idx);
    const rightRaw = clean.slice(idx + 4);
    const vA = acme.validatePublicBattleHost(leftRaw);
    const vB = acme.validatePublicBattleHost(rightRaw);
    if (vA.ok && vB.ok) {
      match = { hostA: vA.host, hostB: vB.host };
      break;
    }
    searchFrom = idx + 1;
  }

  if (!match) {
    return { ok: false, statusCode: 400, error: 'invalid_or_private_hosts' };
  }
  if (match.hostA === match.hostB) {
    return { ok: false, statusCode: 400, error: 'identical_hosts' };
  }
  return {
    ok: true,
    statusCode: 200,
    hostA: match.hostA,
    hostB: match.hostB,
    canonicalPair: `${match.hostA}-vs-${match.hostB}`,
  };
}

function resolveAuditSide(host) {
  const fromAcme = acme.getPersistedAudit(host);
  const fromAiwi = aiwi.getDomainRecord(host);
  const hasAiwi = Boolean(fromAiwi && fromAiwi.status === 'scanned' && typeof fromAiwi.score === 'number');
  let best = null;
  if (fromAcme && hasAiwi) {
    best = String(fromAcme.scannedAt || '') >= String(fromAiwi.scannedAt || '')
      ? { ...fromAcme, rank: fromAiwi.rank, scoreDelta: fromAiwi.scoreDelta }
      : {
        host: fromAiwi.host,
        url: `https://${fromAiwi.host}`,
        title: fromAiwi.label || fromAiwi.host,
        score: fromAiwi.score,
        passedCount: fromAiwi.passedCount,
        checksTotal: fromAiwi.checksTotal || 12,
        gapIds: fromAiwi.gapIds || [],
        detectedGaps: (fromAiwi.gapIds || []).map((id) => {
          const c = (acme.CANONICAL_CHECKS || []).find((x) => x.id === id);
          return { id, issue: c ? c.label : id, remediation: c ? c.fix : '' };
        }),
        aiBotsBlocked: fromAiwi.aiBotsBlocked || [],
        scannedAt: fromAiwi.scannedAt,
        rank: fromAiwi.rank,
        scoreDelta: fromAiwi.scoreDelta,
      };
  } else if (fromAcme) {
    best = { ...fromAcme, rank: fromAiwi ? fromAiwi.rank : null, scoreDelta: fromAiwi ? fromAiwi.scoreDelta : 0 };
  } else if (hasAiwi) {
    best = {
      host: fromAiwi.host,
      url: `https://${fromAiwi.host}`,
      title: fromAiwi.label || fromAiwi.host,
      score: fromAiwi.score,
      passedCount: fromAiwi.passedCount,
      checksTotal: fromAiwi.checksTotal || 12,
      gapIds: fromAiwi.gapIds || [],
      detectedGaps: (fromAiwi.gapIds || []).map((id) => {
        const c = (acme.CANONICAL_CHECKS || []).find((x) => x.id === id);
        return { id, issue: c ? c.label : id, remediation: c ? c.fix : '' };
      }),
      aiBotsBlocked: fromAiwi.aiBotsBlocked || [],
      scannedAt: fromAiwi.scannedAt,
      rank: fromAiwi.rank,
      scoreDelta: fromAiwi.scoreDelta,
    };
  }
  return best;
}

function renderVsBattleHtml(rawPair, nonce = '') {
  const safeNonce = String(nonce || '').replace(/[^a-zA-Z0-9+/=_-]/g, '');
  const nonceAttr = safeNonce ? ` nonce="${safeNonce}"` : '';
  const parsed = parseVsPair(rawPair);

  if (!parsed.ok) {
    const featured = aiwi.getFeaturedBattlePairs({ limit: 12 });
    const links = featured.map((f) => `<a class="vs-chip" href="/vs/${encodeURIComponent(f.pair)}">${esc(f.hostA)} <span>vs</span> ${esc(f.hostB)}</a>`).join('');
    const errHtml = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="business-profile-verification" content="493GEy6S9jOZHkTSGs_BdiVZD4I2mRoJYKfe7lHH97o">
<meta name="robots" content="noindex, follow">
<title>Head-to-Head AI-Readiness Battle · ZeusAI</title>
<style>
  :root{--bg:#060912;--card:#0d1323;--line:#1d2a44;--fg:#eaf0ff;--mut:#93a8cf;--acc:#00ffa3;--blue:#38bdf8}
  body{margin:0;background:var(--bg);color:var(--fg);font:15px/1.6 -apple-system,Segoe UI,Roboto,sans-serif;padding:32px 18px}
  .card{max-width:780px;margin:0 auto;background:var(--card);border:1px solid var(--line);border-radius:18px;padding:24px}
  .vs-chip{display:inline-block;margin:4px;padding:8px 12px;border-radius:10px;background:#101930;border:1px solid var(--line);color:#eaf0ff;text-decoration:none;font-weight:700;font-size:13px}
  .vs-chip span{color:var(--acc)}
  a{color:var(--blue)}
</style>
</head>
<body>
  <div class="card">
    <h1>⚔️ Choose Two Public Websites to Compare Live</h1>
    <p style="color:var(--mut)">Invalid or private domain pair (<code>${esc(parsed.error)}</code>). Pick a featured public AI-Readiness battle below or launch your own on the World Index:</p>
    <div style="margin:16px 0">${links}</div>
    <p><a href="/index/ai-readiness">← Back to Global AI-Readiness World Index</a></p>
  </div>
</body>
</html>`;
    return { ok: false, statusCode: 400, indexed: false, error: parsed.error, html: errHtml };
  }

  const { hostA, hostB, canonicalPair } = parsed;
  aiwi.recordDomainInterest(hostA);
  aiwi.recordDomainInterest(hostB);

  const recA = resolveAuditSide(hostA);
  const recB = resolveAuditSide(hostB);
  const indexed = Boolean(recA && recB);
  const scoreA = recA ? Number(recA.score) : null;
  const scoreB = recB ? Number(recB.score) : null;
  const checksA = recA ? acme.reconstructChecksFromAudit(recA) : [];
  const checksB = recB ? acme.reconstructChecksFromAudit(recB) : [];
  const mapA = new Map(checksA.map((c) => [c.id, c]));
  const mapB = new Map(checksB.map((c) => [c.id, c]));

  const colorOf = (s) => (s == null ? '#38bdf8' : (s >= 85 ? '#00ffa3' : (s >= 60 ? '#fbbf24' : '#f87171')));
  let verdictBanner = '⚡ Ready for Live 12-Point Scan';
  let trailingHost = hostB;
  let trailingRec = recB;
  if (scoreA != null && scoreB != null) {
    if (scoreA > scoreB) {
      verdictBanner = `🏆 ${hostA} leads by +${scoreA - scoreB} pts (${scoreA} vs ${scoreB})`;
      trailingHost = hostB;
      trailingRec = recB;
    } else if (scoreB > scoreA) {
      verdictBanner = `🏆 ${hostB} leads by +${scoreB - scoreA} pts (${scoreB} vs ${scoreA})`;
      trailingHost = hostA;
      trailingRec = recA;
    } else {
      verdictBanner = `🤝 Tied at ${scoreA}/100`;
      trailingHost = hostA === 'zeusai.pro' ? hostB : hostA;
      trailingRec = hostA === 'zeusai.pro' ? recB : recA;
    }
  } else if (recA && !recB) {
    trailingHost = hostB;
    trailingRec = recA;
  } else if (!recA && recB) {
    trailingHost = hostA;
    trailingRec = recB;
  }

  const fixPreview = trailingRec ? acme.buildFixPackPreviewFromAudit(trailingRec) : null;
  const canonicalUrl = `${DOMAIN}/vs/${encodeURIComponent(canonicalPair)}`;
  const ogCardUrl = `${DOMAIN}/og/duel/${encodeURIComponent(canonicalPair)}.png`;
  const shareText = (scoreA != null && scoreB != null)
    ? `Live 12-point AI-Search & Security battle: ${hostA} (${scoreA}/100) vs ${hostB} (${scoreB}/100) via @Webby09262107 on ZeusAI World Index`
    : `Compare ${hostA} vs ${hostB} live on 12 AI-Search & Security signals (/llms.txt, AI bots, JSON-LD, HSTS/CSP) via @Webby09262107`;
  const xShareUrl = `https://x.com/intent/tweet?text=${encodeURIComponent(shareText)}&url=${encodeURIComponent(canonicalUrl)}`;
  const fbShareUrl = `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(canonicalUrl)}&quote=${encodeURIComponent(shareText)}`;
  const liShareUrl = `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(canonicalUrl)}`;
  const waShareUrl = `https://wa.me/?text=${encodeURIComponent(`${shareText} ${canonicalUrl}`)}`;
  const tgShareUrl = `https://t.me/share/url?url=${encodeURIComponent(canonicalUrl)}&text=${encodeURIComponent(shareText)}`;
  const mdCardSnippet = `[![${hostA} vs ${hostB} AI-Readiness Battle](${ogCardUrl})](${canonicalUrl})`;

  const matrixRowsHtml = (acme.CANONICAL_CHECKS || []).map((chk) => {
    const cA = mapA.get(chk.id);
    const cB = mapB.get(chk.id);
    const cell = (c) => (!c ? '<span class="pill p-mut">Pending</span>' : (c.pass ? '<span class="pill p-ok">PASS ✓</span>' : '<span class="pill p-bad">GAP ✗</span>'));
    let win = '<span class="pill p-mut">Pending</span>';
    if (cA && cB) {
      if (cA.pass && !cB.pass) win = `<span class="pill p-ok">${esc(hostA)} +1</span>`;
      else if (cB.pass && !cA.pass) win = `<span class="pill p-ok">${esc(hostB)} +1</span>`;
      else if (cA.pass && cB.pass) win = '<span class="pill p-mut">Tie ✓</span>';
      else win = '<span class="pill p-bad">Both Gap</span>';
    }
    return `<tr>
      <td><b>${esc(chk.label)}</b><div class="mut-sm">${esc(chk.fix)}</div></td>
      <td>${cell(cA)}</td>
      <td>${cell(cB)}</td>
      <td>${win}</td>
    </tr>`;
  }).join('');

  const fixPreviewHtml = fixPreview && fixPreview.files && fixPreview.files.length > 0
    ? `<section class="panel" id="vsFixPreview" style="border-color:rgba(0,255,163,.4)">
        <div class="row" style="justify-content:space-between">
          <div>
            <h2 style="margin:0 0 4px">🔍 Live Before/After Fix-Pack Diff Preview for <code>${esc(fixPreview.host)}</code></h2>
            <p class="mut-sm" style="margin:0">Measured score: <b>${fixPreview.currentScore}/100</b> → Projected after deploying missing files: <b style="color:#00ffa3">${fixPreview.projectedScore}/100 (+${fixPreview.scoreDelta} pts)</b></p>
          </div>
          <a class="btn btn-acc" href="${esc(fixPreview.checkoutRails.bitcoinDirect.url)}">⚡ Unlock Full Fix Pack BTC ($44.10 · -10%)</a>
        </div>
        <div class="diff-grid" style="margin-top:14px">
          ${fixPreview.files.slice(0, 4).map((f) => `<div class="diff-card">
            <div class="row" style="justify-content:space-between;margin-bottom:6px"><code>${esc(f.filename)}</code><span class="pill p-ok">+${f.pointsImpact} pts</span></div>
            <div class="mut-sm">${esc(f.beforeSummary)}</div>
            <pre class="diff-pre">${esc((f.diffLines || []).join('\n'))}</pre>
          </div>`).join('')}
        </div>
      </section>`
    : '';

  const relatedHtml = aiwi.getFeaturedBattlePairs({ limit: 12 })
    .filter((p) => p.pair !== canonicalPair)
    .slice(0, 10)
    .map((p) => `<a class="rel-card" href="/vs/${encodeURIComponent(p.pair)}">
      <b>${esc(p.hostA)}</b> <span style="color:#00ffa3">vs</span> <b>${esc(p.hostB)}</b>
      <div class="mut-sm">${p.bothScanned ? `${p.scoreA}/100 vs ${p.scoreB}/100` : 'Live 12-pt comparison →'}</div>
    </a>`).join('');

  const pageTitle = `${hostA} vs ${hostB} — AI-Readiness Score (${scoreA != null ? scoreA : 'Live'} vs ${scoreB != null ? scoreB : 'Live'}) · ZeusAI`;
  const pageDesc = `Live 12-point AI-Search & Security head-to-head comparison between ${hostA} and ${hostB}: /llms.txt, AI crawler robots.txt, Schema JSON-LD, OpenGraph, HSTS & CSP.`;
  const webPageLd = {
    '@context': 'https://schema.org',
    '@type': 'WebPage',
    name: pageTitle,
    description: pageDesc,
    url: canonicalUrl,
    publisher: { '@type': 'Organization', name: 'ZeusAI', url: DOMAIN },
  };
  const faqLd = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: [
      {
        '@type': 'Question',
        name: `How do ${hostA} and ${hostB} compare on AI-Search readiness?`,
        acceptedAnswer: {
          '@type': 'Answer',
          text: (scoreA != null && scoreB != null)
            ? `In live 12-point ZeusAI verification, ${hostA} scored ${scoreA}/100 and ${hostB} scored ${scoreB}/100 across /llms.txt, AI bots in robots.txt, Schema JSON-LD, OpenGraph, HSTS, and CSP headers.`
            : `ZeusAI measures ${hostA} and ${hostB} live across 12 verifiable SEO, /llms.txt, AI crawler, Schema JSON-LD, and security header checks without synthetic scores.`,
        },
      },
    ],
  };

  const targetEncUrl = encodeURIComponent(`https://${trailingHost}`);
  const sideCardHtml = (slot, host, rec, score) => {
    const c = colorOf(score);
    const hasScore = score != null;
    return `<article class="side-card" id="sideCard${slot}">
      <div class="row" style="justify-content:space-between">
        <h2 style="margin:0;font-size:22px"><a href="/audit/${encodeURIComponent(host)}" style="color:#fff">${esc(host)}</a></h2>
        ${rec && rec.rank != null ? `<span class="pill p-gold">World Rank #${rec.rank}</span>` : '<span class="pill p-mut">Live Domain</span>'}
      </div>
      <div class="score-big" id="scoreVal${slot}" style="color:${c}">${hasScore ? `${score}/100` : 'Pending Live Scan'}</div>
      <div class="mut-sm" id="scoreSub${slot}">${hasScore ? `${Number(rec.passedCount || 0)} of ${Number(rec.checksTotal || 12)} live checks passed · ${esc(String(rec.scannedAt || '').slice(0, 19).replace('T', ' '))} UTC` : 'Click "Run Live 12-Point Scan" below (0 synthetic scores)'}</div>
      <div class="row" style="margin-top:12px">
        <a class="btn btn-ghost" href="/audit/${encodeURIComponent(host)}">Full Report →</a>
        <button type="button" class="btn btn-ghost" data-rescan-host="${esc(host)}">🔄 Rescan Live</button>
      </div>
    </article>`;
  };

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="business-profile-verification" content="493GEy6S9jOZHkTSGs_BdiVZD4I2mRoJYKfe7lHH97o">
<title>${esc(pageTitle)}</title>
<meta name="description" content="${esc(pageDesc)}">
<meta name="robots" content="${indexed ? 'index, follow' : 'noindex, follow'}">
<link rel="canonical" href="${esc(canonicalUrl)}">
<meta property="og:title" content="${esc(pageTitle)}">
<meta property="og:description" content="${esc(pageDesc)}">
<meta property="og:url" content="${esc(canonicalUrl)}">
<meta property="og:type" content="website">
<meta property="og:image" content="${esc(ogCardUrl)}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:image" content="${esc(ogCardUrl)}">
<script type="application/ld+json"${nonceAttr}>${safeJsonLd(webPageLd)}</script>
<script type="application/ld+json"${nonceAttr}>${safeJsonLd(faqLd)}</script>
<style>
  :root{--bg:#060912;--card:#0d1323;--line:#1d2a44;--fg:#eaf0ff;--mut:#93a8cf;--acc:#00ffa3;--blue:#38bdf8;--gold:#ffd166;--bad:#f87171}
  *{box-sizing:border-box}
  body{margin:0;background:var(--bg);color:var(--fg);font:15px/1.55 -apple-system,Segoe UI,Roboto,sans-serif;padding-bottom:76px}
  a{color:var(--blue);text-decoration:none}
  a:hover{text-decoration:underline}
  .top{display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;padding:14px 20px;border-bottom:1px solid var(--line);background:rgba(6,9,18,.95);position:sticky;top:0;z-index:20}
  .brand{font-weight:800;font-size:17px;color:#fff}
  .nav{display:flex;gap:14px;flex-wrap:wrap;font-size:13px;align-items:center}
  .nav a{color:var(--mut);font-weight:600}
  .nav a:hover{color:#fff}
  .wrap{max-width:1180px;margin:0 auto;padding:24px 18px}
  .hero{background:linear-gradient(135deg,rgba(138,92,255,.15),rgba(0,255,163,.09));border:1px solid var(--line);border-radius:20px;padding:24px;margin-bottom:20px}
  .kicker{display:inline-block;font-size:11.5px;font-weight:800;letter-spacing:.08em;text-transform:uppercase;color:var(--acc);background:rgba(0,255,163,.12);border:1px solid rgba(0,255,163,.3);padding:4px 11px;border-radius:999px;margin-bottom:10px}
  .hero h1{margin:0 0 8px;font-size:clamp(26px,3.8vw,40px);line-height:1.15}
  .verdict{font-size:18px;font-weight:800;color:var(--gold);margin:8px 0 14px}
  .arena{display:grid;grid-template-columns:1fr auto 1fr;gap:14px;align-items:center;margin-bottom:20px}
  @media(max-width:780px){.arena{grid-template-columns:1fr}}
  .side-card{background:var(--card);border:1px solid var(--line);border-radius:18px;padding:20px}
  .vs-orb{width:54px;height:54px;border-radius:999px;background:#131030;border:2px solid #8a5cff;display:flex;align-items:center;justify-content:center;font-weight:900;font-size:18px;margin:0 auto}
  .score-big{font-size:44px;font-weight:900;line-height:1.1;margin:10px 0 4px}
  .panel{background:var(--card);border:1px solid var(--line);border-radius:18px;padding:20px;margin-bottom:18px}
  .row{display:flex;gap:10px;flex-wrap:wrap;align-items:center}
  .inp{flex:1;min-width:190px;padding:11px 13px;border-radius:10px;border:1px solid #273759;background:#101930;color:#fff;font-size:14px}
  .btn{display:inline-flex;align-items:center;justify-content:center;padding:10px 16px;border-radius:10px;border:0;font-weight:800;font-size:13px;cursor:pointer;text-decoration:none}
  .btn-acc{background:linear-gradient(135deg,#00ffa3,#38bdf8);color:#041018}
  .btn-ghost{background:rgba(255,255,255,.07);color:#eaf0ff;border:1px solid var(--line)}
  .btn-pp{background:#122444;color:#93c5fd;border:1px solid #233f73}
  .btn-now{background:#1b173a;color:#d8b4fe;border:1px solid #352b6b}
  .tbl-wrap{overflow-x:auto}
  table{width:100%;border-collapse:collapse;min-width:680px}
  th,td{text-align:left;padding:11px 10px;border-bottom:1px solid rgba(255,255,255,.07);vertical-align:top}
  th{font-size:11.5px;text-transform:uppercase;color:var(--mut)}
  .mut-sm{font-size:12.5px;color:var(--mut)}
  .pill{display:inline-block;padding:3px 9px;border-radius:999px;font-size:11.5px;font-weight:800}
  .p-ok{background:rgba(0,255,163,.13);color:var(--acc)}
  .p-bad{background:rgba(248,113,113,.15);color:#fca5a5}
  .p-mut{background:rgba(148,163,184,.14);color:#cbd5e1}
  .p-gold{background:rgba(255,209,102,.15);color:var(--gold)}
  .diff-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(310px,1fr));gap:12px}
  .diff-card{background:#090e1c;border:1px solid var(--line);border-radius:12px;padding:13px}
  .diff-pre{background:#050811;border:1px solid #1d2a44;border-radius:8px;padding:10px;font-size:11.5px;color:#a7f3d0;overflow:auto;white-space:pre-wrap;word-break:break-word;margin:8px 0 0}
  .rel-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(230px,1fr));gap:10px}
  .rel-card{display:block;background:#0a1020;border:1px solid var(--line);border-radius:12px;padding:12px;color:#eaf0ff;text-decoration:none}
  .rel-card:hover{border-color:var(--blue);text-decoration:none}
</style>
</head>
<body>
<header class="top">
  <a class="brand" href="/">⚡ ZeusAI Head-to-Head Battles</a>
  <nav class="nav">
    <a href="/index/ai-readiness" style="color:#7dd3fc">🌍 World Index</a>
    <a href="/flagship" style="color:#00ffa3">⭐ Top 3 Flagship</a>
    <a href="/install/mcp">🤖 MCP (27 Tools)</a>
    <a href="/install/github-action">⚙️ GitHub Action</a>
    <a href="/services#bundles">Services &amp; Bundles</a>
  </nav>
</header>

<main class="wrap">
  <section class="hero">
    <span class="kicker">AIWI/1.0 · Live 12-Point AI-Search &amp; Security Battle</span>
    <h1>${esc(hostA)} <span style="color:#00ffa3">vs</span> ${esc(hostB)}</h1>
    <div class="verdict" id="vsVerdict">${esc(verdictBanner)}</div>
    <div class="row">
      ${!indexed ? '<button type="button" class="btn btn-acc" id="vsRunMissingBtn">⚔️ Run Live 12-Point Scan Now (Free · 3s)</button>' : ''}
      <button type="button" class="btn btn-ghost" id="vsCopyUrlBtn" data-copy-val="${esc(canonicalUrl)}">🔗 Copy Battle Link</button>
      <a class="btn btn-ghost" href="${esc(xShareUrl)}" target="_blank" rel="noopener noreferrer">𝕏 Share on X</a>
      <a class="btn btn-ghost" href="${esc(fbShareUrl)}" target="_blank" rel="noopener noreferrer">Facebook</a>
      <a class="btn btn-ghost" href="${esc(liShareUrl)}" target="_blank" rel="noopener noreferrer">in Share on LinkedIn</a>
      <a class="btn btn-ghost" href="${esc(waShareUrl)}" target="_blank" rel="noopener noreferrer">WhatsApp</a>
      <a class="btn btn-ghost" href="${esc(tgShareUrl)}" target="_blank" rel="noopener noreferrer">Telegram</a>
      <a class="btn btn-ghost" href="https://discord.gg/rqK7UJVm9H" target="_blank" rel="noopener noreferrer">💬 Discord</a>
      <a class="btn btn-ghost" style="border-color:rgba(0,255,163,.4);color:#00ffa3" href="https://whop.com/curious-minds-hub-15e8/" target="_blank" rel="noopener noreferrer">💸 Whop · 30% Affiliates</a>
      <button type="button" class="btn btn-ghost" data-live-inspect="/api/aiwi/movers" data-live-title="AIWI/1.0 Live Seismograph Movers">📡 Seismograph Movers</button>
    </div>
    <div id="vsScanStatus" class="mut-sm" style="margin-top:10px"></div>
  </section>

  <section class="arena">
    ${sideCardHtml('A', hostA, recA, scoreA)}
    <div class="vs-orb">VS</div>
    ${sideCardHtml('B', hostB, recB, scoreB)}
  </section>

  <section class="panel">
    <h2 style="margin:0 0 12px">📋 12-Point Check-by-Check Winner Matrix</h2>
    <div class="tbl-wrap">
      <table>
        <thead>
          <tr><th>12-Point AI-Search &amp; Security Signal</th><th>${esc(hostA)}</th><th>${esc(hostB)}</th><th>Winner</th></tr>
        </thead>
        <tbody id="vsMatrixBody">${matrixRowsHtml}</tbody>
      </table>
    </div>
  </section>

  ${fixPreviewHtml}

  <section class="panel">
    <h2 style="margin:0 0 8px">📣 Shareable 1200×630 Split-Screen Battle Card</h2>
    <p class="mut-sm" style="margin:0 0 12px">Auto-updates from live scans — embeds cleanly on X, LinkedIn, Slack, Discord &amp; GitHub READMEs:</p>
    <img id="vsOgImg" src="${esc(ogCardUrl)}" width="1200" height="630" alt="${esc(`${hostA} vs ${hostB} AI-Readiness Battle Card`)}" style="width:100%;max-width:760px;height:auto;border-radius:14px;border:1px solid rgba(138,92,255,.4)" />
    <div class="row" style="margin-top:10px">
      <button type="button" class="btn btn-ghost" data-copy-val="${esc(mdCardSnippet)}">📋 Copy Markdown Battle Card</button>
    </div>
  </section>

  <section class="panel" style="background:linear-gradient(135deg,rgba(0,255,163,.11),rgba(56,189,248,.1));border-color:rgba(0,255,163,.4)">
    <div class="row" style="justify-content:space-between">
      <div>
        <h2 style="margin:0 0 6px">⚡ Outrank Your Rival With a 100/100 Deployable Fix Pack</h2>
        <div class="row" style="margin-bottom:8px">
          <span class="mut-sm">Target domain:</span>
          <button type="button" class="btn btn-ghost" data-fix-target="${esc(hostA)}" style="padding:5px 10px;font-size:12px">Fix ${esc(hostA)}</button>
          <button type="button" class="btn btn-ghost" data-fix-target="${esc(hostB)}" style="padding:5px 10px;font-size:12px">Fix ${esc(hostB)}</button>
          <b id="vsFixTargetLbl" style="color:#00ffa3">${esc(trailingHost)}</b>
        </div>
      </div>
      <div class="row">
        <a class="btn btn-acc" id="vsCoBtc" href="/checkout/?plan=instant-website-audit&amp;url=${targetEncUrl}&amp;rail=btc">⚡ Bitcoin Direct ($44.10 · -10%)</a>
        <a class="btn btn-pp" id="vsCoPp" href="/checkout/?plan=instant-website-audit&amp;url=${targetEncUrl}&amp;rail=paypal">PayPal ($49)</a>
        <a class="btn btn-now" id="vsCoNow" href="/checkout/?plan=instant-website-audit&amp;url=${targetEncUrl}&amp;rail=nowpayments">Card / NOWPayments ($49)</a>
      </div>
    </div>
  </section>

  <section class="panel">
    <h2 style="margin:0 0 10px">⚔️ Launch Any Custom Head-to-Head Battle</h2>
    <form id="vsCustomForm" class="row">
      <input id="vsInpA" class="inp" type="text" required placeholder="domain-a.com" value="${esc(hostA)}">
      <span style="font-weight:900;color:#00ffa3">VS</span>
      <input id="vsInpB" class="inp" type="text" required placeholder="domain-b.com" value="${esc(hostB)}">
      <button class="btn btn-acc" type="submit">Battle Live →</button>
    </form>
  </section>

  <section class="panel">
    <h2 style="margin:0 0 12px">🔥 Trending AI-Readiness Battles</h2>
    <div class="rel-grid">${relatedHtml}</div>
  </section>
</main>

${liveInspect.scriptTag(safeNonce)}
<script${nonceAttr}>
(function(){
  try{if(window.trustedTypes&&window.trustedTypes.createPolicy&&!window.trustedTypes.defaultPolicy){window.trustedTypes.createPolicy('default',{createHTML:function(s){return String(s);},createScriptURL:function(s){return String(s);},createScript:function(s){return String(s);}});}}catch(_){}

  var hostA = ${JSON.stringify(hostA)};
  var hostB = ${JSON.stringify(hostB)};
  var stEl = document.getElementById('vsScanStatus');
  var ogImg = document.getElementById('vsOgImg');

  function cleanHost(v){
    return String(v||'').trim().toLowerCase().replace(/^https?:\\/\\//,'').replace(/[/?#].*$/,'').replace(/[^a-z0-9.-]/g,'');
  }
  function copyTxt(txt, btn){
    var s = String(txt || '');
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        var p = navigator.clipboard.writeText(s);
        if (p && typeof p.catch === 'function') p.catch(function(){});
      } else {
        var ta = document.createElement('textarea');
        ta.value = s;
        ta.style.cssText = 'position:fixed;opacity:0;pointer-events:none';
        document.body.appendChild(ta);
        ta.select();
        try { document.execCommand('copy'); } catch(_) {}
        document.body.removeChild(ta);
      }
    } catch(_) {}
    if (btn) {
      if (!btn.dataset.origLabel) btn.dataset.origLabel = btn.textContent;
      btn.textContent = 'Copied! ✓';
      clearTimeout(btn._cpTimer);
      btn._cpTimer = setTimeout(function(){ btn.textContent = btn.dataset.origLabel; }, 1800);
    }
  }
  function scanHost(h){
    return fetch('/api/magnet/instant-audit-teaser', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ url: 'https://' + h })
    }).then(function(r){ return r.json(); });
  }
  function runDualScan(targets){
    if(stEl) stEl.textContent = 'Running live 12-point scan on ' + targets.join(' & ') + '…';
    Promise.all(targets.map(scanHost)).then(function(){
      if(stEl) stEl.textContent = '✅ Live scan complete — refreshing battle scorecard…';
      if(ogImg) ogImg.src = '/api/og/duel-card.svg?a=' + encodeURIComponent(hostA) + '&b=' + encodeURIComponent(hostB) + '&t=' + Date.now();
      window.location.reload();
    }).catch(function(){
      if(stEl) stEl.textContent = 'Network error — please retry scan.';
    });
  }

  document.addEventListener('click', function(ev){
    var cp = ev.target && ev.target.closest && ev.target.closest('[data-copy-val]');
    if(cp){ copyTxt(cp.getAttribute('data-copy-val'), cp); return; }
    var rs = ev.target && ev.target.closest && ev.target.closest('button[data-rescan-host]');
    if(rs){ rs.disabled = true; runDualScan([rs.getAttribute('data-rescan-host')]); return; }
    var ft = ev.target && ev.target.closest && ev.target.closest('button[data-fix-target]');
    if(ft){
      var h = ft.getAttribute('data-fix-target');
      var u = encodeURIComponent('https://' + h);
      var lbl = document.getElementById('vsFixTargetLbl');
      if(lbl) lbl.textContent = h;
      var b1 = document.getElementById('vsCoBtc'), b2 = document.getElementById('vsCoPp'), b3 = document.getElementById('vsCoNow');
      if(b1) b1.href = '/checkout/?plan=instant-website-audit&url=' + u + '&rail=btc';
      if(b2) b2.href = '/checkout/?plan=instant-website-audit&url=' + u + '&rail=paypal';
      if(b3) b3.href = '/checkout/?plan=instant-website-audit&url=' + u + '&rail=nowpayments';
    }
  });

  var missBtn = document.getElementById('vsRunMissingBtn');
  if(missBtn){
    missBtn.addEventListener('click', function(){
      missBtn.disabled = true;
      runDualScan([hostA, hostB]);
    });
  }

  var cf = document.getElementById('vsCustomForm');
  if(cf){
    cf.addEventListener('submit', function(ev){
      ev.preventDefault();
      var a = cleanHost((document.getElementById('vsInpA')||{}).value);
      var b = cleanHost((document.getElementById('vsInpB')||{}).value);
      if(a && b && a !== b) window.location.href = '/vs/' + encodeURIComponent(a + '-vs-' + b);
    });
  }
})();
</script>
</body>
</html>`;

  return { ok: true, statusCode: 200, indexed, canonicalPair, hostA, hostB, html };
}

module.exports = {
  CURATED_BATTLE_PAIRS,
  parseVsPair,
  renderVsBattleHtml,
};
