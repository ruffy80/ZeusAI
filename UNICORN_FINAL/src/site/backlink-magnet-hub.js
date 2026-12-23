// =====================================================================
// OWNERSHIP: Acest fișier este proprietatea exclusivă a lui Vladoi Ionut
// Email: vladoi_ionut@yahoo.com
// BTC Address: bc1q4f7e66z87mdfj56kz0dj5hvcnpmh0qh4wuv22e
// Protocol: OBME/1.0 — Organic Backlink Magnet Engine
//
// 4 Permanent High-DR Linkable Assets engineered to compound external
// referring domains organically (zero fabrication, 100% live AIWI data):
//   1. /research/state-of-ai-search  (+ /api/research/open-dataset.csv & .json)
//      CC-BY-4.0 empirical study + 1-click HTML/Markdown/BibTeX citation kit
//   2. /hall-of-fame
//      Verified Platinum (90-100/100) brand registry with 1-click Claim Badge
//      & Congratulate on X / LinkedIn buttons
//   3. /badges
//      Universal Live SVG Badge & Embeddable Widget Studio (GitHub README,
//      HTML Footer, Notion/Docs, Live Rival Duel Card)
//   4. /index/category/:cat
//      8 Dedicated Industry AI-Readiness League Tables with 1-click Embed Table
// =====================================================================
'use strict';

const fs = require('fs');
const path = require('path');
const aiwi = require('../../backend/modules/ai-readiness-world-index');
const liveInspect = require('./live-inspect-bootstrap');

const DOMAIN = String(process.env.PUBLIC_APP_URL || process.env.APP_BASE_URL || 'https://zeusai.pro')
  .replace(/^['"]|['"]$/g, '')
  .replace(/\/+$/, '');

const ADOPTERS_FILE = path.join(__dirname, '..', '..', 'data', 'verified-badge-adopters.json');
const adoptersMemory = new Map();
let adoptersLoaded = false;

function _loadAdopters() {
  if (adoptersLoaded) return;
  adoptersLoaded = true;
  try {
    if (fs.existsSync(ADOPTERS_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(ADOPTERS_FILE, 'utf8'));
      if (parsed && Array.isArray(parsed.adopters)) {
        for (const item of parsed.adopters) {
          if (item && item.referrerHost) adoptersMemory.set(item.referrerHost, item);
        }
      }
    }
  } catch (_) { /* optional disk persistence */ }
}

function _isPublicExternalHost(hostname) {
  const h = String(hostname || '').trim().toLowerCase().replace(/\.$/, '');
  if (!h || !h.includes('.') || h.length > 253) return false;
  if (h === 'localhost' || h.endsWith('.local') || h.endsWith('.internal')) return false;
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(h) || h.includes(':')) return false;
  let ownHost = 'zeusai.pro';
  try { ownHost = new URL(DOMAIN).hostname.toLowerCase(); } catch (_) { /* default */ }
  if (h === ownHost || h.endsWith('.' + ownHost)) return false;
  return /^[a-z0-9.-]+$/.test(h);
}

function recordBadgeEmbedReferer(badgeHost, refererHeader) {
  try {
    const rawRef = String(refererHeader || '').trim();
    if (!rawRef) return null;
    const u = new URL(rawRef);
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return null;
    const refHost = u.hostname.toLowerCase();
    if (!_isPublicExternalHost(refHost)) return null;
    _loadAdopters();
    const now = new Date().toISOString();
    const prev = adoptersMemory.get(refHost);
    const cleanBadgeHost = String(badgeHost || '').trim().toLowerCase().replace(/[^a-z0-9.-]/g, '').slice(0, 128);
    const entry = {
      referrerHost: refHost,
      badgeHost: cleanBadgeHost || (prev && prev.badgeHost) || refHost,
      firstSeenAt: (prev && prev.firstSeenAt) || now,
      lastSeenAt: now,
      hits: Number((prev && prev.hits) || 0) + 1,
    };
    adoptersMemory.set(refHost, entry);
    if (adoptersMemory.size > 1000) {
      const oldestKey = adoptersMemory.keys().next().value;
      if (oldestKey) adoptersMemory.delete(oldestKey);
    }
    try {
      fs.mkdirSync(path.dirname(ADOPTERS_FILE), { recursive: true });
      fs.writeFileSync(ADOPTERS_FILE, JSON.stringify({
        updatedAt: now,
        adopters: Array.from(adoptersMemory.values()),
      }, null, 2));
    } catch (_) { /* ignore read-only fs in tests */ }
    return entry;
  } catch (_) {
    return null;
  }
}

function getVerifiedBadgeAdopters() {
  _loadAdopters();
  const list = Array.from(adoptersMemory.values())
    .sort((a, b) => (b.hits - a.hits) || String(b.lastSeenAt).localeCompare(String(a.lastSeenAt)));
  return {
    ok: true,
    protocol: 'OBME/2.0',
    count: list.length,
    note: 'Strictly live external HTTP(S) Referer detections from /badge/:host.svg and /embed/badge.js (zero fabricated rows).',
    adopters: list,
  };
}

const INDUSTRY_META = Object.freeze({
  ai: { slug: 'ai', name: 'AI Labs & Foundation Models', desc: 'Live AI-Search readiness benchmark of leading AI labs, LLM platforms, and generative AI companies.' },
  devtools: { slug: 'devtools', name: 'Developer Tools & Cloud Infrastructure', desc: 'Live /llms.txt, AI crawler access, Schema JSON-LD & security benchmark across top developer platforms.' },
  saas: { slug: 'saas', name: 'B2B SaaS & Productivity Platforms', desc: 'How leading SaaS brands rank for ChatGPT Search, Perplexity, Claude & Google AI Overviews visibility.' },
  crypto: { slug: 'crypto', name: 'Crypto, Web3 & Hardware Wallets', desc: 'Live AI-Search readiness comparison across blockchains, exchanges, DeFi protocols & self-custody wallets.' },
  commerce: { slug: 'commerce', name: 'E-Commerce & Payments Platforms', desc: 'Empirical AI-Search readiness benchmark across global e-commerce stores and payment platforms.' },
  enterprise: { slug: 'enterprise', name: 'Enterprise Software & Cloud', desc: 'Live 12-point AI-Search & security header rankings for enterprise technology leaders.' },
  media: { slug: 'media', name: 'Media, News & Publishers', desc: 'Which global newsrooms and media publishers publish /llms.txt vs block GPTBot, ClaudeBot & PerplexityBot.' },
  community: { slug: 'community', name: 'Community, Open-Source & Audited Sites', desc: 'Live community-scanned websites benchmarked across 12 AI-Search & security signals.' },
});

const INDUSTRY_SLUGS = Object.freeze(Object.keys(INDUSTRY_META));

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

function getLiveScannedSnapshot() {
  const lb = aiwi.getLeaderboard({ category: 'all', limit: 1000, scannedOnly: true });
  const entries = ((lb && lb.entries) || [])
    .filter((e) => e && e.status === 'scanned' && typeof e.score === 'number')
    .sort((a, b) => (b.score - a.score) || String(a.host).localeCompare(String(b.host)));

  const byCat = {};
  for (const slug of INDUSTRY_SLUGS) {
    byCat[slug] = { slug, name: INDUSTRY_META[slug].name, count: 0, sum: 0, llms: 0, blocked: 0, entries: [] };
  }
  for (const e of entries) {
    const c = INDUSTRY_META[e.category] ? e.category : 'community';
    byCat[c].count += 1;
    byCat[c].sum += Number(e.score || 0);
    if (e.hasLlmsTxt) byCat[c].llms += 1;
    if (Array.isArray(e.aiBotsBlocked) && e.aiBotsBlocked.length > 0) byCat[c].blocked += 1;
    byCat[c].entries.push(e);
  }
  const industries = Object.values(byCat)
    .map((c) => ({
      slug: c.slug,
      name: c.name,
      count: c.count,
      avgScore: c.count > 0 ? Number((c.sum / c.count).toFixed(1)) : 0,
      llmsPct: c.count > 0 ? Math.round((c.llms / c.count) * 100) : 0,
      blockedCount: c.blocked,
      entries: c.entries,
    }))
    .sort((a, b) => b.avgScore - a.avgScore || b.count - a.count);

  const total = entries.length;
  const avgScore = total > 0 ? Number((entries.reduce((s, e) => s + e.score, 0) / total).toFixed(1)) : 0;
  const llmsCount = entries.filter((e) => e.hasLlmsTxt).length;
  const llmsPct = total > 0 ? Math.round((llmsCount / total) * 100) : 0;
  const blockedCount = entries.filter((e) => Array.isArray(e.aiBotsBlocked) && e.aiBotsBlocked.length > 0).length;
  const platinum = entries.filter((e) => e.score >= 90);
  const lowest = entries.slice().sort((a, b) => (a.score - b.score) || String(a.host).localeCompare(String(b.host)));

  return { total, avgScore, llmsCount, llmsPct, blockedCount, platinum, lowest, entries, industries, byCat };
}

function buildOpenDatasetJson() {
  const snap = getLiveScannedSnapshot();
  const latestScannedAt = snap.entries
    .map((e) => String(e.scannedAt || ''))
    .filter(Boolean)
    .sort()
    .pop() || new Date().toISOString().slice(0, 10);
  return {
    ok: true,
    protocol: 'OBME/1.0',
    license: 'CC-BY-4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by/4.0/',
    attribution: `ZeusAI State of AI-Search Readiness 2026 (${DOMAIN}/research/state-of-ai-search)`,
    generatedAt: latestScannedAt,
    summary: {
      totalScanned: snap.total,
      globalAvgScore: snap.avgScore,
      publishingLlmsTxt: snap.llmsCount,
      publishingLlmsTxtPct: snap.llmsPct,
      blockingAiCrawlers: snap.blockedCount,
      platinumBrandsCount: snap.platinum.length,
    },
    industries: snap.industries.map(({ entries, ...rest }) => rest),
    entries: snap.entries.map((e, idx) => ({
      rank: idx + 1,
      host: e.host,
      category: e.category || 'community',
      score: e.score,
      passedCount: Number(e.passedCount || 0),
      checksTotal: Number(e.checksTotal || 12),
      hasLlmsTxt: Boolean(e.hasLlmsTxt),
      aiBotsBlocked: e.aiBotsBlocked || [],
      scannedAt: e.scannedAt || null,
      certificateUrl: `${DOMAIN}/cert/${encodeURIComponent(e.host)}`,
      auditUrl: `${DOMAIN}/audit/${encodeURIComponent(e.host)}`,
      badgeSvgUrl: `${DOMAIN}/badge/${encodeURIComponent(e.host)}.svg`,
    })),
  };
}

function buildOpenDatasetCsv() {
  const data = buildOpenDatasetJson();
  const lines = ['rank,host,category,score,passed,total,has_llms_txt,ai_bots_blocked,scanned_at,certificate_url,badge_svg_url'];
  for (const e of data.entries) {
    lines.push([
      e.rank,
      e.host,
      e.category,
      e.score,
      e.passedCount,
      e.checksTotal,
      e.hasLlmsTxt,
      `"${(e.aiBotsBlocked || []).join(';')}"`,
      e.scannedAt || '',
      e.certificateUrl,
      e.badgeSvgUrl,
    ].join(','));
  }
  return lines.join('\n') + '\n';
}

function renderObmeShell({ title, description, canonicalPath, jsonLdBlocks, bodyHtml, scriptCode = '', nonce = '' }) {
  const safeNonce = String(nonce || '').replace(/[^a-zA-Z0-9+/=_-]/g, '');
  const N = safeNonce ? ` nonce="${safeNonce}"` : '';
  const canonicalUrl = `${DOMAIN}${canonicalPath}`;
  const ogImg = `${DOMAIN}/og/default.png`;
  const ldHtml = (jsonLdBlocks || [])
    .map((b) => `<script type="application/ld+json"${N}>${safeJsonLd(b)}</script>`)
    .join('\n');

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="business-profile-verification" content="493GEy6S9jOZHkTSGs_BdiVZD4I2mRoJYKfe7lHH97o">
<link rel="me" href="https://www.facebook.com/zeusaiunicorn">
<link rel="me" href="https://x.com/Webby09262107">
<link rel="me" href="https://github.com/ruffy80/ZeusAI">
<title>${esc(title)} · ZeusAI</title>
<meta name="description" content="${esc(description)}">
<meta name="robots" content="index, follow">
<link rel="canonical" href="${esc(canonicalUrl)}">
<link rel="alternate" type="application/rss+xml" title="ZeusAI AI-Search Readiness Research Feed" href="${esc(DOMAIN)}/research/feed.xml">
<link rel="alternate" type="application/feed+json" title="ZeusAI Research JSON Feed" href="${esc(DOMAIN)}/research/feed.json">
<meta property="og:title" content="${esc(title)} · ZeusAI">
<meta property="og:description" content="${esc(description)}">
<meta property="og:url" content="${esc(canonicalUrl)}">
<meta property="og:type" content="website">
<meta property="og:image" content="${esc(ogImg)}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:image" content="${esc(ogImg)}">
${ldHtml}
<style${N}>
  :root{--bg:#060912;--card:#0d1323;--line:#1d2a44;--fg:#eaf0ff;--mut:#93a8cf;--acc:#00ffa3;--blue:#38bdf8;--gold:#ffd166;--bad:#f87171}
  *{box-sizing:border-box}
  body{margin:0;background:var(--bg);color:var(--fg);font:15px/1.6 -apple-system,Segoe UI,Roboto,sans-serif;padding-bottom:76px}
  a{color:var(--blue);text-decoration:none}a:hover{text-decoration:underline}
  .top{display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;padding:14px 20px;border-bottom:1px solid var(--line);background:rgba(6,9,18,.95);position:sticky;top:0;z-index:20}
  .brand{font-weight:800;font-size:16.5px;color:#fff}.nav{display:flex;gap:13px;flex-wrap:wrap;font-size:13px;align-items:center}
  .nav a{color:var(--mut);font-weight:600}.nav a:hover{color:#fff}
  .wrap{max-width:1180px;margin:0 auto;padding:24px 18px}
  .hero{background:linear-gradient(135deg,rgba(0,255,163,.10),rgba(56,189,248,.11),rgba(138,92,255,.10));border:1px solid var(--line);border-radius:20px;padding:26px;margin-bottom:20px}
  .kicker{display:inline-block;font-size:11.5px;font-weight:800;letter-spacing:.08em;text-transform:uppercase;color:var(--acc);background:rgba(0,255,163,.12);border:1px solid rgba(0,255,163,.3);padding:4px 11px;border-radius:999px;margin-bottom:10px}
  .hero h1{margin:0 0 10px;font-size:clamp(26px,3.8vw,40px);line-height:1.14}
  .sub{color:var(--mut);max-width:860px;font-size:15.5px;margin:0 0 14px}
  .kpi-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(175px,1fr));gap:12px;margin-top:16px}
  .kpi{background:#0b1120;border:1px solid var(--line);border-radius:14px;padding:14px}
  .kpi b{display:block;font-size:26px;color:#fff;line-height:1.15}.kpi span{font-size:12px;color:var(--mut)}
  .panel{background:var(--card);border:1px solid var(--line);border-radius:18px;padding:20px;margin-bottom:18px}
  .row{display:flex;gap:10px;flex-wrap:wrap;align-items:center}
  .inp{flex:1;min-width:210px;padding:11px 14px;border-radius:10px;border:1px solid #273759;background:#101930;color:#fff;font-size:14.5px}
  .btn{display:inline-flex;align-items:center;justify-content:center;gap:6px;padding:9px 15px;border-radius:10px;border:0;font-weight:800;font-size:13px;cursor:pointer;text-decoration:none}
  .btn-acc{background:linear-gradient(135deg,#00ffa3,#38bdf8);color:#041018}
  .btn-ghost{background:rgba(255,255,255,.07);color:#eaf0ff;border:1px solid var(--line)}
  .tbl-wrap{overflow-x:auto}
  table{width:100%;border-collapse:collapse;min-width:640px}
  th,td{text-align:left;padding:11px 10px;border-bottom:1px solid rgba(255,255,255,.07);vertical-align:middle}
  th{font-size:11.5px;text-transform:uppercase;color:var(--mut)}
  .pill{display:inline-block;padding:3px 8px;border-radius:999px;font-size:11px;font-weight:800}
  .p-ok{background:rgba(0,255,163,.13);color:var(--acc)}.p-bad{background:rgba(248,113,113,.15);color:#fca5a5}.p-gold{background:rgba(255,209,102,.16);color:var(--gold)}
  pre{background:#050811;border:1px solid #1d2a44;border-radius:10px;padding:12px;font-size:12px;color:#a7f3d0;overflow:auto;white-space:pre-wrap;word-break:break-word;margin:8px 0}
  .grid-2{display:grid;grid-template-columns:repeat(auto-fit,minmax(310px,1fr));gap:14px}
  .mut-sm{font-size:12.5px;color:var(--mut)}
</style>
</head>
<body>
<header class="top">
  <a class="brand" href="/">⚡ ZeusAI Unicorn</a>
  <nav class="nav">
    <a href="/research/state-of-ai-search" style="color:#00ffa3">📊 2026 Research</a>
    <a href="/hall-of-fame" style="color:#ffd166">🏆 Hall of Fame</a>
    <a href="/badges" style="color:#7dd3fc">🛡️ Badge Studio</a>
    <a href="/index/ai-readiness">🌍 World Index</a>
    <a href="/tools/ai-readiness-audit">🔍 Free Audit</a>
    <a href="/install/mcp">🤖 27 MCP Tools</a>
    <a href="/academy">🎓 Academy</a>
  </nav>
</header>
<main class="wrap">${bodyHtml}</main>
${liveInspect.scriptTag(safeNonce)}
<script${N}>
(function(){
  try{if(window.trustedTypes&&window.trustedTypes.createPolicy&&!window.trustedTypes.defaultPolicy){window.trustedTypes.createPolicy('default',{createHTML:function(s){return String(s==null?'':s);},createScriptURL:function(s){return String(s==null?'':s);},createScript:function(s){return String(s==null?'':s);}});}}catch(_){}
  document.addEventListener('click', function(ev){
    var b = ev.target && ev.target.closest && ev.target.closest('[data-copy-txt],[data-copy-el]');
    if (!b) return;
    var txt = b.getAttribute('data-copy-txt');
    if (!txt && b.getAttribute('data-copy-el')) {
      var el = document.getElementById(b.getAttribute('data-copy-el'));
      txt = el ? (el.textContent || '') : '';
    }
    if (!txt) return;
    try { if (navigator.clipboard) navigator.clipboard.writeText(txt); } catch(_) {}
    if (!b.dataset.origLabel) b.dataset.origLabel = b.textContent;
    b.textContent = 'Copied! ✓';
    clearTimeout(b._t);
    b._t = setTimeout(function(){ b.textContent = b.dataset.origLabel; }, 1800);
  });
  ${scriptCode}
})();
</script>
</body>
</html>`;
}

// ── 1. /research/state-of-ai-search ──────────────────────────────────────────
function renderStateOfAiSearchHtml(nonce = '') {
  const snap = getLiveScannedSnapshot();
  const studyUrl = `${DOMAIN}/research/state-of-ai-search`;
  const htmlCite = `<blockquote>According to the <a href="${studyUrl}" rel="noopener">ZeusAI State of AI-Search Readiness 2026 Benchmark</a> (${snap.total} live-scanned global websites), the global average AI-Readiness score is ${snap.avgScore}/100, with ${snap.llmsPct}% publishing <code>/llms.txt</code> and ${snap.platinum.length} brands achieving Platinum (90–100/100) verification.</blockquote>`;
  const mdCite = `According to the [ZeusAI State of AI-Search Readiness 2026 Benchmark](${studyUrl}) (${snap.total} live-scanned websites), the global average score is **${snap.avgScore}/100**, with **${snap.llmsPct}%** publishing \`/llms.txt\` and **${snap.platinum.length}** Platinum brands.`;
  const bibtexCite = `@misc{zeusai_ai_readiness_2026,\n  author = {Vladoi, Ionut and ZeusAI Research},\n  title = {State of AI-Search Readiness 2026: Live 12-Point Benchmark Across ${snap.total} Global Websites},\n  year = {2026},\n  howpublished = {\\url{${studyUrl}}},\n  note = {Open Empirical Dataset licensed under CC-BY-4.0}\n}`;

  const industryRows = snap.industries.map((c) => `<tr>
    <td><a href="/index/category/${encodeURIComponent(c.slug)}" style="font-weight:800;color:#fff">${esc(c.name)}</a></td>
    <td>${c.count}</td>
    <td><b style="color:${c.avgScore >= 75 ? '#00ffa3' : (c.avgScore >= 60 ? '#ffd166' : '#f87171')}">${c.avgScore}/100</b></td>
    <td>${c.llmsPct}%</td>
    <td>${c.blockedCount > 0 ? `<span class="pill p-bad">${c.blockedCount} blocking</span>` : '<span class="pill p-ok">0 blocking</span>'}</td>
    <td><a class="btn btn-ghost" style="padding:5px 10px;font-size:12px" href="/index/category/${encodeURIComponent(c.slug)}">Industry Table →</a></td>
  </tr>`).join('');

  const notableGapRows = snap.lowest.slice(0, 12).map((e) => `<tr>
    <td><a href="/audit/${encodeURIComponent(e.host)}" style="font-weight:800;color:#fff">${esc(e.host)}</a></td>
    <td><span class="mut-sm">${esc(e.category || 'community')}</span></td>
    <td><b style="color:#f87171">${e.score}/100</b></td>
    <td>${e.hasLlmsTxt ? '<span class="pill p-ok">/llms.txt ✓</span>' : '<span class="pill p-bad">Missing /llms.txt</span>'}</td>
    <td>${(e.aiBotsBlocked && e.aiBotsBlocked.length) ? `<span class="pill p-bad">${esc(e.aiBotsBlocked.join(', '))}</span>` : '<span class="mut-sm">Open</span>'}</td>
    <td><a href="/vs/zeusai.pro-vs-${encodeURIComponent(e.host)}">⚔️ VS ZeusAI</a> · <a href="/cert/${encodeURIComponent(e.host)}">Cert</a></td>
  </tr>`).join('');

  const shareText = `State of AI-Search Readiness 2026 (${snap.total} global sites scanned live via @Webby09262107): avg ${snap.avgScore}/100, ${snap.llmsPct}% publish /llms.txt, ${snap.platinum.length} Platinum brands. Open CC-BY-4.0 dataset:`;
  const xShare = `https://x.com/intent/tweet?text=${encodeURIComponent(shareText)}&url=${encodeURIComponent(studyUrl)}`;
  const fbShare = `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(studyUrl)}&quote=${encodeURIComponent(shareText)}`;
  const liShare = `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(studyUrl)}`;

  const bodyHtml = `
  <section class="hero">
    <span class="kicker">OBME/1.0 · Open Empirical Research Study (CC-BY-4.0)</span>
    <h1>State of AI-Search Readiness 2026: Live Benchmark Across ${snap.total} Global Websites</h1>
    <p class="sub">Real-time empirical study measuring how ${snap.total} major AI labs, SaaS, DevTools, Crypto, Commerce, Enterprise &amp; Media websites perform across 12 deterministic signals for <b>ChatGPT Search, Perplexity, Claude &amp; Google AI Overviews</b> — zero synthetic numbers, auto-updated from live HTTP fetches.</p>
    <div class="row">
      <a class="btn btn-acc" href="/research/open-dataset.csv" download="zeusai-ai-readiness-2026.csv">⬇ Download CSV Dataset (CC-BY-4.0)</a>
      <button type="button" class="btn btn-ghost" data-live-inspect="/research/open-dataset.json" data-live-title="State of AI-Search Readiness 2026 Open Dataset (CC-BY-4.0)">🔍 Inspect Live Dataset</button>
      <a class="btn btn-ghost" href="https://github.com/ruffy80/ai-readiness-open-dataset" target="_blank" rel="noopener">🐙 GitHub Open Dataset</a>
      <a class="btn btn-ghost" href="${esc(xShare)}" target="_blank" rel="noopener">𝕏 Share Study</a>
      <a class="btn btn-ghost" href="${esc(fbShare)}" target="_blank" rel="noopener">Facebook</a>
      <a class="btn btn-ghost" href="${esc(liShare)}" target="_blank" rel="noopener">LinkedIn</a>
    </div>
    <div class="kpi-grid">
      <div class="kpi"><b>${snap.total}</b><span>Websites Live-Scanned</span></div>
      <div class="kpi"><b style="color:#38bdf8">${snap.avgScore}/100</b><span>Global Average Score</span></div>
      <div class="kpi"><b style="color:#00ffa3">${snap.llmsPct}% (${snap.llmsCount})</b><span>Publishing /llms.txt</span></div>
      <div class="kpi"><b style="color:#ffd166">${snap.platinum.length}</b><span>Platinum Brands (90–100)</span></div>
    </div>
  </section>

  <section class="panel">
    <h2 style="margin:0 0 10px">📊 Industry-by-Industry AI-Search Readiness League Table</h2>
    <p class="mut-sm" style="margin:0 0 12px">Click any industry to inspect its dedicated live ranking table and grab an embeddable HTML snippet for articles or newsletters:</p>
    <div class="tbl-wrap"><table><thead><tr><th>Industry</th><th>Scanned Sites</th><th>Avg Score</th><th>/llms.txt Adoption</th><th>AI Bots Blocked</th><th>Dedicated Page</th></tr></thead><tbody>${industryRows}</tbody></table></div>
  </section>

  <section class="panel">
    <h2 style="margin:0 0 10px">⚠️ Largest High-Profile AI-Search Gaps (Live Measured)</h2>
    <div class="tbl-wrap"><table><thead><tr><th>Domain</th><th>Industry</th><th>Live Score</th><th>/llms.txt</th><th>Bots Blocked</th><th>Verification</th></tr></thead><tbody>${notableGapRows}</tbody></table></div>
  </section>

  <section class="panel" style="border-color:rgba(0,255,163,.4)">
    <h2 style="margin:0 0 8px">📝 1-Click Journalist, Blogger &amp; Academic Citation Kit (CC-BY-4.0)</h2>
    <p class="mut-sm" style="margin:0 0 12px">Free to quote, chart, or republish with attribution link to <code>${esc(studyUrl)}</code>:</p>
    <div class="grid-2">
      <div>
        <strong>HTML Quote Block (Blog / News / Substack)</strong>
        <pre id="citeHtmlPre">${esc(htmlCite)}</pre>
        <button type="button" class="btn btn-acc" data-copy-el="citeHtmlPre">📋 Copy HTML Citation</button>
      </div>
      <div>
        <strong>Markdown &amp; BibTeX (GitHub / Research Papers)</strong>
        <pre id="citeMdPre">${esc(mdCite)}</pre>
        <button type="button" class="btn btn-ghost" data-copy-el="citeMdPre">📋 Copy Markdown</button>
        <pre id="citeBibPre">${esc(bibtexCite)}</pre>
        <button type="button" class="btn btn-ghost" data-copy-el="citeBibPre">📋 Copy BibTeX</button>
      </div>
    </div>
  </section>

  <section class="panel" style="border-color:rgba(56,189,248,.45)">
    <h2 style="margin:0 0 6px">📧 Get Your Domain's Free 12-Point Fix Pack &amp; Rival Score Alerts</h2>
    <p class="mut-sm" style="margin:0 0 12px">Enter your website and business email — ZeusAI's autonomous audit engine sends your live gap breakdown, matched fix files, and head-to-head competitor alerts (1-click unsubscribe anytime):</p>
    <form id="obmeLeadForm" class="row">
      <input id="obmeLeadDomain" class="inp" type="text" required placeholder="yourdomain.com">
      <input id="obmeLeadEmail" class="inp" type="email" required placeholder="you@yourdomain.com">
      <button type="submit" class="btn btn-acc">⚡ Send Free Fix Pack →</button>
    </form>
    <p id="obmeLeadStatus" class="mut-sm" style="margin:8px 0 0"></p>
  </section>`;

  const jsonLdBlocks = [
    {
      '@context': 'https://schema.org',
      '@type': 'ScholarlyArticle',
      headline: `State of AI-Search Readiness 2026: Live Benchmark Across ${snap.total} Global Websites`,
      description: `Empirical CC-BY-4.0 benchmark measuring /llms.txt adoption (${snap.llmsPct}%), AI crawler access, Schema.org JSON-LD, and security headers across ${snap.total} websites.`,
      url: studyUrl,
      dateModified: new Date().toISOString(),
      author: { '@type': 'Person', name: 'Vladoi Ionut' },
      publisher: {
        '@type': 'Organization',
        '@id': `${DOMAIN}/#organization`,
        name: 'ZeusAI',
        url: `${DOMAIN}/`,
        logo: { '@type': 'ImageObject', url: `${DOMAIN}/assets/og-image.png` },
      },
      license: 'https://creativecommons.org/licenses/by/4.0/',
    },
    {
      '@context': 'https://schema.org',
      '@type': 'Dataset',
      name: `State of AI-Search Readiness 2026 Open Dataset (${snap.total} Global Websites)`,
      description: `Open CC-BY-4.0 CSV and JSON dataset measuring 12 AI-Search & Security signals across ${snap.total} public domains.`,
      url: studyUrl,
      license: 'https://creativecommons.org/licenses/by/4.0/',
      creator: {
        '@type': 'Organization',
        '@id': `${DOMAIN}/#organization`,
        name: 'ZeusAI',
        url: `${DOMAIN}/`,
      },
      distribution: [
        { '@type': 'DataDownload', encodingFormat: 'text/csv', contentUrl: `${DOMAIN}/research/open-dataset.csv` },
        { '@type': 'DataDownload', encodingFormat: 'application/json', contentUrl: `${DOMAIN}/research/open-dataset.json` },
      ],
    },
    {
      '@context': 'https://schema.org',
      '@type': 'WebPage',
      name: 'State of AI-Search Readiness 2026 Research Study',
      url: studyUrl,
      speakable: { '@type': 'SpeakableSpecification', cssSelector: ['h1', '.sub', 'meta[name="description"]'] },
    },
  ];

  const leadScript = `
  var lf = document.getElementById('obmeLeadForm');
  if (lf) {
    lf.addEventListener('submit', function(ev) {
      ev.preventDefault();
      var dom = String((document.getElementById('obmeLeadDomain') || {}).value || '').trim();
      var em = String((document.getElementById('obmeLeadEmail') || {}).value || '').trim();
      var stEl = document.getElementById('obmeLeadStatus');
      if (stEl) stEl.textContent = 'Queueing your live 12-point diagnostic...';
      fetch('/api/lead', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: em, domain: dom, source: 'research_study_optin', vertical: 'ai_readiness' }),
      }).then(function(r){ return r.json().catch(function(){ return { ok: r.ok }; }); }).then(function(d){
        if (stEl) stEl.textContent = (d && d.ok !== false)
          ? '✓ Subscribed! Check your inbox shortly for your live diagnostic & matched fix pack.'
          : 'Could not submit right now — please check your email address and retry.';
      }).catch(function(){
        if (stEl) stEl.textContent = 'Network error — please retry.';
      });
    });
  }`;

  return renderObmeShell({
    title: `State of AI-Search Readiness 2026 (${snap.total} Global Sites Benchmarked)`,
    description: `Open CC-BY-4.0 research benchmark of ${snap.total} websites: ${snap.avgScore}/100 avg score, ${snap.llmsPct}% publish /llms.txt, ${snap.platinum.length} Platinum brands. Free CSV/JSON dataset & citation kit.`,
    canonicalPath: '/research/state-of-ai-search',
    jsonLdBlocks,
    bodyHtml,
    scriptCode: leadScript,
    nonce,
  });
}

// ── 2. /hall-of-fame ─────────────────────────────────────────────────────────
function renderHallOfFameHtml(nonce = '') {
  const snap = getLiveScannedSnapshot();
  const hofUrl = `${DOMAIN}/hall-of-fame`;
  const rowsHtml = snap.platinum.map((e, i) => {
    const hostEnc = encodeURIComponent(e.host);
    const mdBadge = `[![ZeusAI Platinum AI-Readiness ${e.score}/100](${DOMAIN}/badge/${hostEnc}.svg)](${DOMAIN}/cert/${hostEnc})`;
    const htmlBadge = `<a href="${DOMAIN}/cert/${hostEnc}" target="_blank" rel="noopener"><img src="${DOMAIN}/badge/${hostEnc}.svg" alt="${e.host} Verified Platinum AI-Readiness (${e.score}/100)" height="24"/></a>`;
    const shoutText = `🏆 Congrats to ${e.host} for earning Platinum AI-Search Readiness (${e.score}/100) in the live ZeusAI Global Benchmark via @Webby09262107! Claim your Ed25519 verification badge:`;
    const xShout = `https://x.com/intent/tweet?text=${encodeURIComponent(shoutText)}&url=${encodeURIComponent(`${DOMAIN}/cert/${hostEnc}`)}`;
    return `<tr data-host="${esc(e.host)}">
      <td><span class="pill p-gold">#${i + 1}</span></td>
      <td><a href="/cert/${hostEnc}" style="font-weight:800;color:#fff">${esc(e.host)}</a><div class="mut-sm">${esc(e.category || 'community')}</div></td>
      <td><b style="color:#00ffa3">${e.score}/100</b> <span class="pill p-gold">PLATINUM</span></td>
      <td><img src="/badge/${hostEnc}.svg" alt="${esc(e.host)} AI-Readiness Badge" height="22" loading="lazy"/></td>
      <td>
        <div class="row" style="gap:6px">
          <button type="button" class="btn btn-acc" style="padding:5px 10px;font-size:11.5px" data-copy-txt="${esc(mdBadge)}">📋 Markdown Badge</button>
          <button type="button" class="btn btn-ghost" style="padding:5px 10px;font-size:11.5px" data-copy-txt="${esc(htmlBadge)}">📋 HTML Seal</button>
          <a class="btn btn-ghost" style="padding:5px 10px;font-size:11.5px" href="${esc(xShout)}" target="_blank" rel="noopener">𝕏 Congratulate</a>
        </div>
      </td>
    </tr>`;
  }).join('');

  const bodyHtml = `
  <section class="hero">
    <span class="kicker">OBME/1.0 · Verified 90–100/100 Platinum Registry</span>
    <h1>🏆 Verified AI-Search Readiness Hall of Fame (${snap.platinum.length} Platinum Brands)</h1>
    <p class="sub">Every brand listed below independently passed <b>90–100/100</b> across live ChatGPT Search, Perplexity, Claude &amp; Google AI Overviews verification (<code>/llms.txt</code>, AI crawler access, Schema JSON-LD, OpenGraph, HSTS &amp; CSP). Claim your free auto-updating Ed25519 Platinum Shield below.</p>
    <div class="row">
      <a class="btn btn-acc" href="/tools/ai-readiness-audit">🔍 Qualify Your Site Free (5s) →</a>
      <a class="btn btn-ghost" href="/badges">🛡️ Customize Your SVG Badge →</a>
      <a class="btn btn-ghost" href="/research/state-of-ai-search">📊 Read 2026 Research Study</a>
    </div>
  </section>

  <section class="panel">
    <div class="row" style="justify-content:space-between;margin-bottom:12px">
      <h2 style="margin:0">Platinum Verified Brands (${snap.platinum.length})</h2>
      <input id="hofFilter" class="inp" style="max-width:300px;padding:9px 12px" type="search" placeholder="Find your brand or domain…">
    </div>
    <div class="tbl-wrap"><table><thead><tr><th>Rank</th><th>Brand</th><th>Verified Score</th><th>Live Shield</th><th>Claim Badge / Share</th></tr></thead><tbody id="hofTbody">${rowsHtml}</tbody></table></div>
  </section>`;

  const jsonLdBlocks = [
    {
      '@context': 'https://schema.org',
      '@type': 'ItemList',
      name: 'ZeusAI Verified Platinum AI-Readiness Hall of Fame (90-100/100)',
      url: hofUrl,
      numberOfItems: snap.platinum.length,
      itemListElement: snap.platinum.slice(0, 30).map((e, idx) => ({
        '@type': 'ListItem',
        position: idx + 1,
        name: `${e.host} — Platinum AI-Readiness (${e.score}/100)`,
        url: `${DOMAIN}/cert/${encodeURIComponent(e.host)}`,
      })),
    },
    {
      '@context': 'https://schema.org',
      '@type': 'WebPage',
      name: 'Verified AI-Readiness Platinum Hall of Fame',
      url: hofUrl,
      speakable: { '@type': 'SpeakableSpecification', cssSelector: ['h1', '.sub'] },
    },
  ];

  const scriptCode = `
  var hf = document.getElementById('hofFilter');
  var tb = document.getElementById('hofTbody');
  if (hf && tb) {
    hf.addEventListener('input', function(){
      var q = String(hf.value || '').trim().toLowerCase();
      tb.querySelectorAll('tr').forEach(function(tr){
        tr.style.display = (!q || (tr.textContent || '').toLowerCase().indexOf(q) !== -1) ? '' : 'none';
      });
    });
  }`;

  return renderObmeShell({
    title: `Verified AI-Readiness Hall of Fame (${snap.platinum.length} Platinum Brands)`,
    description: `Live directory of ${snap.platinum.length} global brands verified at 90–100/100 for ChatGPT, Perplexity, Claude & Google AI Overviews. Claim free auto-updating Ed25519 Platinum SVG badges.`,
    canonicalPath: '/hall-of-fame',
    jsonLdBlocks,
    bodyHtml,
    scriptCode,
    nonce,
  });
}

// ── 3. /badges ───────────────────────────────────────────────────────────────
function renderBadgeStudioHtml(nonce = '') {
  const badgesUrl = `${DOMAIN}/badges`;
  const defHost = 'zeusai.pro';
  const defWidget = `<script src="${DOMAIN}/embed/badge.js" data-domain="${defHost}" async></script>`;
  const defMd = `[![ZeusAI AI-Readiness](${DOMAIN}/badge/${defHost}.svg)](${DOMAIN}/cert/${defHost})`;
  const defHtml = `<a href="${DOMAIN}/cert/${defHost}" target="_blank" rel="noopener"><img src="${DOMAIN}/badge/${defHost}.svg" alt="ZeusAI Verified AI-Readiness for ${defHost}" height="24"/></a>`;
  const defDuel = `[![${defHost} vs openai.com AI-Readiness](${DOMAIN}/og/duel/${defHost}-vs-openai.com.png)](${DOMAIN}/vs/${defHost}-vs-openai.com)`;

  const bodyHtml = `
  <section class="hero">
    <span class="kicker">OBME/2.0 · Free Auto-Updating SVG Shields &amp; Shadow-DOM Trust Seals</span>
    <h1>🛡️ Universal AI-Readiness Badge &amp; Embed Studio</h1>
    <p class="sub">Generate live verification badges, one-line Shadow-DOM Trust Seals, and 1200×630 battle cards for your <b>GitHub README, website footer, Mintlify/Docusaurus docs, or Notion page</b>. Badges auto-update whenever your live 12-point score changes.</p>
    <form id="badgeGenForm" class="row">
      <input id="badgeHostInp" class="inp" type="text" required value="${defHost}" placeholder="your-domain.com">
      <button type="submit" class="btn btn-acc">⚡ Generate Live Badges →</button>
      <a class="btn btn-ghost" href="/tools/ai-readiness-audit">🔍 Run Fresh Live Scan First</a>
      <a class="btn btn-ghost" href="https://glama.ai/mcp/connectors/io.github.ruffy80/zeusai-unicorn-mcp" target="_blank" rel="noopener">🏅 Verified MCP on Glama</a>
    </form>
  </section>

  <section class="panel">
    <h2 style="margin:0 0 10px">Live Preview for <code id="badgeHostLbl">${defHost}</code></h2>
    <p style="margin:0 0 12px"><img id="badgeSvgPreview" src="/badge/${defHost}.svg" alt="Live ZeusAI AI-Readiness Badge" height="28"/></p>
    <div style="margin-bottom:16px">
      <strong>1. One-Line Website Footer Trust Seal (Zero-CSS-Leak Shadow-DOM Widget)</strong>
      <pre id="badgeWidgetOut">${esc(defWidget)}</pre>
      <button type="button" class="btn btn-acc" data-copy-el="badgeWidgetOut">📋 Copy 1-Line JS Widget</button>
    </div>
    <div class="grid-2">
      <div>
        <strong>2. GitHub README / Docs Markdown Badge</strong>
        <pre id="badgeMdOut">${esc(defMd)}</pre>
        <button type="button" class="btn btn-acc" data-copy-el="badgeMdOut">📋 Copy Markdown Badge</button>
      </div>
      <div>
        <strong>3. Website Footer / Security Page HTML SVG Seal</strong>
        <pre id="badgeHtmlOut">${esc(defHtml)}</pre>
        <button type="button" class="btn btn-ghost" data-copy-el="badgeHtmlOut">📋 Copy HTML Seal</button>
      </div>
    </div>
    <div style="margin-top:16px">
      <strong>5. AI-Readiness Certificate (ZAIC/1.0, Ed25519, 90-day expiry)</strong>
      <p style="margin:6px 0">Issued only from a real persisted scan at <code>/cert/&lt;domain&gt;</code>; verify any certificate at <a href="/witness/certificate/verify">/witness/certificate/verify</a>. No scan yet = unsigned not-yet-issued template, never a signed score. <a href="/certificate">How certificates work</a></p>
    </div>
    <div style="margin-top:16px">
      <strong>6. Agency Leaderboard Widget (white-label)</strong>
      <p style="margin:6px 0">Embed your client leaderboard under your agency name and brand color: <a href="/agency-leaderboard">/agency-leaderboard</a> (scores from persisted scans only; unscanned clients show not measured).</p>
      <pre>&lt;iframe src="${DOMAIN}/embed/agency-leaderboard?agency=Your%20Agency&amp;domains=client-one.com,client-two.com" width="100%" height="420" style="border:0;border-radius:14px" loading="lazy"&gt;&lt;/iframe&gt;</pre>
    </div>
    <div style="margin-top:16px">
      <strong>7. Score Drop Feed</strong>
      <p style="margin:6px 0">Measured AI-readiness regressions between dated scans: <a href="/score-drops">/score-drops</a> (<a href="/score-drops.xml">RSS</a> · <a href="/score-drops.json">JSON</a>). Nothing is auto-posted.</p>
    </div>
    <div style="margin-top:16px">
      <strong>4. Live Head-to-Head Competitor Duel Card (Markdown)</strong>
      <pre id="badgeDuelOut">${esc(defDuel)}</pre>
      <button type="button" class="btn btn-ghost" data-copy-el="badgeDuelOut">📋 Copy Duel Card Markdown</button>
    </div>
  </section>`;

  const jsonLdBlocks = [
    {
      '@context': 'https://schema.org',
      '@type': 'SoftwareApplication',
      name: 'ZeusAI Live AI-Readiness SVG Badge Studio',
      applicationCategory: 'DeveloperApplication',
      operatingSystem: 'Web',
      url: badgesUrl,
      offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
    },
    {
      '@context': 'https://schema.org',
      '@type': 'WebPage',
      name: 'Universal AI-Readiness Badge & Embed Studio',
      url: badgesUrl,
      speakable: { '@type': 'SpeakableSpecification', cssSelector: ['h1', '.sub'] },
    },
  ];

  const scriptCode = `
  var bf = document.getElementById('badgeGenForm');
  var bi = document.getElementById('badgeHostInp');
  var origin = ${JSON.stringify(DOMAIN)};
  function updateBadges(raw){
    var h = String(raw || '').trim().toLowerCase().replace(/^https?:\\/\\//, '').replace(/[/?#].*$/, '').replace(/[^a-z0-9.-]/g, '');
    if (!h || h.indexOf('.') === -1) return;
    var enc = encodeURIComponent(h);
    var rival = h === 'openai.com' ? 'anthropic.com' : 'openai.com';
    var lbl = document.getElementById('badgeHostLbl');
    var img = document.getElementById('badgeSvgPreview');
    var md = document.getElementById('badgeMdOut');
    var wg = document.getElementById('badgeWidgetOut');
    var ht = document.getElementById('badgeHtmlOut');
    var dl = document.getElementById('badgeDuelOut');
    if (lbl) lbl.textContent = h;
    if (img) img.src = '/badge/' + enc + '.svg';
    if (wg) wg.textContent = '<script src="' + origin + '/embed/badge.js" data-domain="' + h + '" async><' + '/script>';
    if (md) md.textContent = '[![ZeusAI AI-Readiness](' + origin + '/badge/' + enc + '.svg)](' + origin + '/cert/' + enc + ')';
    if (ht) ht.textContent = '<a href="' + origin + '/cert/' + enc + '" target="_blank" rel="noopener"><img src="' + origin + '/badge/' + enc + '.svg" alt="ZeusAI Verified AI-Readiness for ' + h + '" height="24"/></a>';
    if (dl) dl.textContent = '[![' + h + ' vs ' + rival + ' AI-Readiness](' + origin + '/og/duel/' + enc + '-vs-' + rival + '.png)](' + origin + '/vs/' + enc + '-vs-' + rival + ')';
  }
  if (bf && bi) {
    bf.addEventListener('submit', function(ev){ ev.preventDefault(); updateBadges(bi.value); });
    bi.addEventListener('input', function(){ updateBadges(bi.value); });
  }`;

  return renderObmeShell({
    title: 'Free Live AI-Readiness SVG Badge & Embed Studio (GitHub README & Footer)',
    description: 'Generate auto-updating AI-Search Readiness SVG badges and 1200x630 battle cards for GitHub READMEs, websites, Notion & developer docs — 100% free, zero JS required.',
    canonicalPath: '/badges',
    jsonLdBlocks,
    bodyHtml,
    scriptCode,
    nonce,
  });
}

// ── 4. /index/category/:cat ──────────────────────────────────────────────────
function renderIndustryIndexHtml(rawCat, nonce = '') {
  const slug = String(rawCat || '').trim().toLowerCase();
  const meta = INDUSTRY_META[slug];
  if (!meta) return null;

  const snap = getLiveScannedSnapshot();
  const catData = snap.industries.find((c) => c.slug === slug) || { slug, name: meta.name, count: 0, avgScore: 0, llmsPct: 0, blockedCount: 0, entries: [] };
  const pageUrl = `${DOMAIN}/index/category/${encodeURIComponent(slug)}`;

  const rowsHtml = catData.entries.map((e, i) => {
    const enc = encodeURIComponent(e.host);
    return `<tr>
      <td><span class="pill ${i < 3 ? 'p-gold' : 'p-ok'}">#${i + 1}</span></td>
      <td><a href="/audit/${enc}" style="font-weight:800;color:#fff">${esc(e.host)}</a></td>
      <td><b style="color:${e.score >= 85 ? '#00ffa3' : (e.score >= 60 ? '#ffd166' : '#f87171')}">${e.score}/100</b></td>
      <td>${e.hasLlmsTxt ? '<span class="pill p-ok">/llms.txt ✓</span>' : '<span class="pill p-bad">Missing</span>'}</td>
      <td>${(e.aiBotsBlocked && e.aiBotsBlocked.length) ? `<span class="pill p-bad">${esc(e.aiBotsBlocked.join(', '))}</span>` : '<span class="pill p-ok">Open</span>'}</td>
      <td><a href="/cert/${enc}">Cert</a> · <a href="/vs/zeusai.pro-vs-${enc}">⚔️ VS</a></td>
    </tr>`;
  }).join('');

  const embedSnippet = `<p>Live ${meta.name} AI-Search Readiness Benchmark: <strong>${catData.avgScore}/100 average</strong> across ${catData.count} websites (${catData.llmsPct}% publish <code>/llms.txt</code>) — <a href="${pageUrl}" rel="noopener">View live ${meta.name} rankings on ZeusAI</a>.</p>`;
  const otherCats = INDUSTRY_SLUGS.filter((s) => s !== slug)
    .map((s) => `<a class="btn btn-ghost" style="padding:6px 11px;font-size:12px" href="/index/category/${s}">${esc(INDUSTRY_META[s].name)}</a>`)
    .join('');

  const bodyHtml = `
  <section class="hero">
    <span class="kicker">OBME/1.0 · Live Industry AI-Search Benchmark</span>
    <h1>${esc(meta.name)} — 2026 AI-Readiness Leaderboard</h1>
    <p class="sub">${esc(meta.desc)} Measured live across <b>${catData.count} websites</b>: average score <b>${catData.avgScore}/100</b>, <b>${catData.llmsPct}%</b> publishing <code>/llms.txt</code>.</p>
    <div class="row">
      <a class="btn btn-acc" href="/tools/ai-readiness-audit">🔍 Benchmark Your ${esc(slug.toUpperCase())} Site Free →</a>
      <a class="btn btn-ghost" href="/research/state-of-ai-search">📊 Full 2026 Open Study</a>
      <a class="btn btn-ghost" href="/hall-of-fame">🏆 Platinum Hall of Fame</a>
    </div>
  </section>

  <section class="panel">
    <h2 style="margin:0 0 12px">Live ${esc(meta.name)} Rankings (${catData.count} Sites)</h2>
    <div class="tbl-wrap"><table><thead><tr><th>Rank</th><th>Domain</th><th>Live Score</th><th>/llms.txt</th><th>AI Crawlers</th><th>Proof</th></tr></thead><tbody>${rowsHtml}</tbody></table></div>
  </section>

  <section class="panel" style="border-color:rgba(0,255,163,.35)">
    <h2 style="margin:0 0 6px">📣 Embed / Cite This ${esc(meta.name)} Benchmark</h2>
    <pre id="catEmbedPre">${esc(embedSnippet)}</pre>
    <button type="button" class="btn btn-acc" data-copy-el="catEmbedPre">📋 Copy Citation HTML</button>
  </section>

  <section class="panel">
    <h2 style="margin:0 0 10px">🌍 Explore All 8 Industry Benchmarks</h2>
    <div class="row">${otherCats}</div>
  </section>`;

  const jsonLdBlocks = [
    {
      '@context': 'https://schema.org',
      '@type': 'ItemList',
      name: `${meta.name} AI-Readiness Leaderboard 2026`,
      url: pageUrl,
      numberOfItems: catData.entries.length,
      itemListElement: catData.entries.slice(0, 25).map((e, idx) => ({
        '@type': 'ListItem',
        position: idx + 1,
        name: `${e.host} (${e.score}/100)`,
        url: `${DOMAIN}/audit/${encodeURIComponent(e.host)}`,
      })),
    },
    {
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Home', item: `${DOMAIN}/` },
        { '@type': 'ListItem', position: 2, name: 'AI-Readiness World Index', item: `${DOMAIN}/index/ai-readiness` },
        { '@type': 'ListItem', position: 3, name: meta.name, item: pageUrl },
      ],
    },
    {
      '@context': 'https://schema.org',
      '@type': 'WebPage',
      name: `${meta.name} AI-Readiness Leaderboard`,
      url: pageUrl,
      speakable: { '@type': 'SpeakableSpecification', cssSelector: ['h1', '.sub'] },
    },
  ];

  return renderObmeShell({
    title: `${meta.name} AI-Readiness Leaderboard 2026 (${catData.count} Sites)`,
    description: `${meta.desc} Live average: ${catData.avgScore}/100 across ${catData.count} domains (${catData.llmsPct}% publish /llms.txt).`,
    canonicalPath: `/index/category/${encodeURIComponent(slug)}`,
    jsonLdBlocks,
    bodyHtml,
    nonce,
  });
}

// ── 5. OBME/2.0 One-Line Shadow-DOM Trust Widget (/embed/badge.js) ──────────
function renderEmbedBadgeScript() {
  return `(function(){
  var origin = ${JSON.stringify(DOMAIN)};
  var script = document.currentScript;
  if (!script) return;
  var rawDomain = script.getAttribute('data-domain') || (window.location && window.location.hostname) || 'zeusai.pro';
  var host = String(rawDomain).trim().toLowerCase().replace(/^https?:\\/\\//, '').replace(/[/?#].*$/, '').replace(/[^a-z0-9.-]/g, '');
  if (!host || host.indexOf('.') === -1) host = 'zeusai.pro';
  var enc = encodeURIComponent(host);
  var wrap = document.createElement('span');
  wrap.className = 'zeusai-trust-seal';
  wrap.style.display = 'inline-block';
  wrap.style.verticalAlign = 'middle';
  var target = wrap.attachShadow ? wrap.attachShadow({ mode: 'open' }) : wrap;
  var style = document.createElement('style');
  style.textContent = 'a{display:inline-flex;align-items:center;gap:8px;padding:5px 11px;border-radius:999px;background:#090f1d;border:1px solid #1e3358;color:#eaf0ff;font:600 12px/1 -apple-system,Segoe UI,Roboto,sans-serif;text-decoration:none;transition:border-color .15s}a:hover{border-color:#00ffa3}img{height:20px;display:block;border-radius:4px}';
  var a = document.createElement('a');
  a.href = origin + '/cert/' + enc;
  a.target = '_blank';
  a.rel = 'noopener';
  a.title = 'Verify live 12-point AI-Search Readiness certificate for ' + host + ' on ZeusAI';
  var img = document.createElement('img');
  img.src = origin + '/badge/' + enc + '.svg';
  img.alt = 'ZeusAI AI-Readiness Verified: ' + host;
  img.loading = 'lazy';
  a.appendChild(img);
  target.appendChild(style);
  target.appendChild(a);
  if (script.parentNode) script.parentNode.insertBefore(wrap, script.nextSibling);
})();\n`;
}

// ── 6. OBME/2.0 Research & Leaderboard RSS 2.0 + JSON Feed 1.1 ──────────────
function _buildResearchFeedItems() {
  const ds = buildOpenDatasetJson();
  const snap = getLiveScannedSnapshot();
  const updatedIso = /^\d{4}-\d{2}-\d{2}T/.test(String(ds.generatedAt || ''))
    ? ds.generatedAt
    : `${String(ds.generatedAt || '2026-12-16').slice(0, 10)}T00:00:00.000Z`;
  const items = [
    {
      id: `${DOMAIN}/research/state-of-ai-search`,
      url: `${DOMAIN}/research/state-of-ai-search`,
      title: `State of AI-Search Readiness 2026 (${snap.total} Live Domains · Mean ${snap.avgScore}/100)`,
      summary: `CC-BY-4.0 empirical benchmark of ${snap.total} production websites for ChatGPT Search, Perplexity, Claude & Google AI Overviews: ${snap.llmsPct}% publish /llms.txt, ${snap.platinum.length} brands reach Platinum (90–100/100).`,
      datePublished: updatedIso,
      tags: ['ai-search', 'geo', 'llms-txt', 'open-dataset'],
    },
    {
      id: `${DOMAIN}/hall-of-fame`,
      url: `${DOMAIN}/hall-of-fame`,
      title: `Verified AI-Readiness Platinum Hall of Fame (${snap.platinum.length} Brands at 90–100/100)`,
      summary: `Live registry of ${snap.platinum.length} verified Platinum websites with free auto-updating Ed25519 badges and instant duel links.`,
      datePublished: updatedIso,
      tags: ['hall-of-fame', 'ai-readiness', 'badges'],
    },
    {
      id: `${DOMAIN}/badges`,
      url: `${DOMAIN}/badges`,
      title: 'Universal Live AI-Readiness SVG Badge & Shadow-DOM Trust Seal Studio',
      summary: 'Embed auto-updating AI-Search Readiness SVG shields or the one-line Shadow-DOM JS Trust Seal in GitHub READMEs, docs, and site footers.',
      datePublished: updatedIso,
      tags: ['badges', 'github', 'developer-tools'],
    },
  ];
  for (const ind of snap.industries) {
    items.push({
      id: `${DOMAIN}/index/category/${ind.slug}`,
      url: `${DOMAIN}/index/category/${ind.slug}`,
      title: `${ind.name} AI-Readiness Leaderboard (${ind.count} Sites · Avg ${ind.avgScore}/100)`,
      summary: `${ind.llmsPct}% of audited ${ind.name} sites publish /llms.txt. Top site: ${(ind.entries[0] && ind.entries[0].host) || 'n/a'} (${(ind.entries[0] && ind.entries[0].score) || 0}/100).`,
      datePublished: updatedIso,
      tags: ['leaderboard', ind.slug, 'ai-readiness'],
    });
  }
  return { updatedIso, items };
}

function buildResearchJsonFeed() {
  const { updatedIso, items } = _buildResearchFeedItems();
  return {
    version: 'https://jsonfeed.org/version/1.1',
    title: 'ZeusAI AI-Search Readiness Research & Open Benchmark Feed',
    home_page_url: `${DOMAIN}/research/state-of-ai-search`,
    feed_url: `${DOMAIN}/research/feed.json`,
    description: 'Live empirical AI-Search Readiness reports, CC-BY-4.0 dataset updates, Platinum Hall of Fame & 8 industry leaderboards.',
    language: 'en',
    updated: updatedIso,
    items: items.map((it) => ({
      id: it.id,
      url: it.url,
      title: it.title,
      summary: it.summary,
      date_published: it.datePublished,
      tags: it.tags,
    })),
  };
}

function _xmlEsc(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function buildResearchRssXml() {
  const { updatedIso, items } = _buildResearchFeedItems();
  const pubRfc = new Date(updatedIso).toUTCString();
  const xmlItems = items.map((it) => [
    '    <item>',
    `      <title>${_xmlEsc(it.title)}</title>`,
    `      <link>${_xmlEsc(it.url)}</link>`,
    `      <guid isPermaLink="true">${_xmlEsc(it.id)}</guid>`,
    `      <description>${_xmlEsc(it.summary)}</description>`,
    `      <pubDate>${_xmlEsc(pubRfc)}</pubDate>`,
    '    </item>',
  ].join('\n')).join('\n');

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">',
    '  <channel>',
    '    <title>ZeusAI AI-Search Readiness Research &amp; Open Benchmark Feed</title>',
    `    <link>${_xmlEsc(DOMAIN)}/research/state-of-ai-search</link>`,
    `    <atom:link href="${_xmlEsc(DOMAIN)}/research/feed.xml" rel="self" type="application/rss+xml"/>`,
    '    <description>Live empirical AI-Search Readiness reports, CC-BY-4.0 dataset updates, Platinum Hall of Fame &amp; 8 industry leaderboards.</description>',
    '    <language>en-us</language>',
    `    <lastBuildDate>${_xmlEsc(pubRfc)}</lastBuildDate>`,
    xmlItems,
    '  </channel>',
    '</rss>',
    '',
  ].join('\n');
}

module.exports = {
  INDUSTRY_META,
  INDUSTRY_SLUGS,
  buildOpenDatasetJson,
  buildOpenDatasetCsv,
  buildResearchJsonFeed,
  buildResearchRssXml,
  renderEmbedBadgeScript,
  recordBadgeEmbedReferer,
  getVerifiedBadgeAdopters,
  renderStateOfAiSearchHtml,
  renderHallOfFameHtml,
  renderBadgeStudioHtml,
  renderIndustryIndexHtml,
};
