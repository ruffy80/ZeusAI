// =====================================================================
// OWNERSHIP: Acest fișier este proprietatea exclusivă a lui Vladoi Ionut
// Email: vladoi_ionut@yahoo.com
// BTC Address: bc1q4f7e66z87mdfj56kz0dj5hvcnpmh0qh4wuv22e
// Module: ZeusAI Verifiable Academy — Public /academy Page Renderer
// =====================================================================

'use strict';

const academy = require('../../backend/modules/academy');
const academyViral = require('./academy-viral');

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

function renderAcademyPageHtml(nonce = '') {
  const safeNonce = String(nonce || '').replace(/[^a-zA-Z0-9+/=_-]/g, '');
  const N = safeNonce ? ` nonce="${safeNonce}"` : '';
  const campuses = academy.getCampuses();
  const tiers = academy.BASE_TIERS;
  const leaderboard = academy.getLeaderboard();
  const evo = academy.getEvolutionStatus();
  const activeVar = (evo && evo.activeVariant) || {
    id: 'proof_first_sample',
    badge: '🔐 Ed25519 VERIFIABLE EDUCATION · PROOF, NOT PROMISES',
    ctaLabel: 'Start free — get a signed sample lesson →',
  };
  const quizQuestionsHtml = (academy.PROOF_QUIZ || []).map((q, idx) => {
    const opts = q.options.map((opt, oi) => `<label style="display:block;margin:6px 0;cursor:pointer"><input type="radio" name="pq_${idx}" value="${oi}" required /> ${esc(opt)}</label>`).join('');
    return `<div style="padding:12px;border-radius:10px;background:#0b0a1a;border:1px solid rgba(255,255,255,.1);margin-bottom:10px"><strong>${idx + 1}. ${esc(q.question)}</strong><div style="margin-top:6px;font-size:13.5px">${opts}</div></div>`;
  }).join('');

  const campusCardsHtml = campuses.map((c) => {
    const sku = `academy:${c.id}`;
    const baseCo = `/checkout/?plan=${encodeURIComponent(sku)}&amount=${encodeURIComponent(String(c.priceUsd))}`;
    return `
    <article class="card campus-card">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:8px">
        <span class="pill">${c.lessonCount} Signed Lessons</span>
        <strong style="color:#6ee7b7">$${c.priceUsd}/mo</strong>
      </div>
      <h3 style="margin:6px 0 8px;font-size:20px">${esc(c.name)}</h3>
      <p class="muted" style="font-size:14px;margin:0 0 14px">${esc(c.deliverable)}</p>
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:10px">
        <button type="button" class="btn btn-ghost" data-view-campus="${esc(c.id)}" style="flex:1;min-width:130px">View campus →</button>
      </div>
      <div class="rail-row" aria-label="Payment options for ${esc(c.name)}">
        <a class="rail-btn rail-btc" href="${baseCo}&rail=btc">₿ BTC</a>
        <a class="rail-btn rail-pp" href="${baseCo}&rail=paypal">PayPal</a>
        <a class="rail-btn rail-card" href="${baseCo}&rail=card">💳 Card</a>
        <a class="rail-btn rail-np" href="${baseCo}&rail=nowpayments">Crypto</a>
      </div>
    </article>`;
  }).join('');

  const tierCardsHtml = tiers.map((t) => {
    const isPopular = t.id === 'pro';
    const feats = t.features.map((f) => `<li>${esc(f)}</li>`).join('');
    const sku = `academy:${t.id}`;
    const baseCo = `/checkout/?plan=${encodeURIComponent(sku)}&amount=${encodeURIComponent(String(t.priceUsd))}`;
    const paidRailsHtml = t.priceUsd === 0
      ? `<button type="button" class="btn" data-subscribe-tier="free" style="width:100%;margin-top:auto">Start Free →</button>`
      : `<button type="button" class="btn ${isPopular ? 'btn-green' : ''}" data-subscribe-tier="${esc(t.id)}" style="width:100%;margin-top:auto">Subscribe (BTC · PayPal · Card · Crypto) →</button>
         <div class="rail-row" style="margin-top:8px" data-tier-rails="${esc(t.id)}">
           <a class="rail-btn rail-btc" data-rail-link="btc" href="${baseCo}&rail=btc">₿ BTC</a>
           <a class="rail-btn rail-pp" data-rail-link="paypal" href="${baseCo}&rail=paypal">PayPal</a>
           <a class="rail-btn rail-card" data-rail-link="card" href="${baseCo}&rail=card">💳 Card</a>
           <a class="rail-btn rail-np" data-rail-link="nowpayments" href="${baseCo}&rail=nowpayments">Crypto</a>
         </div>`;
    return `
    <article class="card tier-card${isPopular ? ' tier-pop' : ''}">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px">
        <h3 style="margin:0;font-size:20px">${esc(t.name)}</h3>
        ${isPopular ? '<span class="pill" style="background:rgba(16,185,129,.2);color:#6ee7b7">All Campuses</span>' : ''}
      </div>
      <div class="price-big" data-tier-price="${esc(t.id)}">${t.priceUsd === 0 ? '$0' : ('$' + t.priceUsd + '/mo')}</div>
      <div class="muted" style="font-size:13px;min-height:20px" data-tier-btc="${esc(t.id)}">${t.priceUsd === 0 ? 'No credit card required' : 'Live BTC rate loading…'}</div>
      <p class="muted" style="font-size:14px;margin:10px 0">${esc(t.summary)}</p>
      <ul class="feat-list">${feats}</ul>
      ${paidRailsHtml}
    </article>`;
  }).join('');

  const safeMemberLabel = (raw, idx) => {
    const s = String(raw || '').trim();
    if (!s || s.includes('@')) return `Verified Graduate #${idx + 1}`;
    return s;
  };
  const lbHtml = leaderboard.total_certificates_issued === 0
    ? `<p class="muted" style="margin:8px 0"><strong>${esc(academyViral.leaderboardNote(0))}</strong></p>`
    : `<p style="margin:8px 0">${esc(academyViral.leaderboardNote(leaderboard.total_certificates_issued))}</p>
       <ul>${leaderboard.recent_certificates.map((r, i) => `<li><code>${esc(r.id)}</code> · ${esc(safeMemberLabel(r.member, i))} · ${esc(r.campus)} · <a href="/witness/${esc(r.id)}">Verify →</a></li>`).join('')}</ul>`;

  const safeLd = (obj) => JSON.stringify(obj).replace(/</g, '\\u003c');
  const schemaLd = {
    '@context': 'https://schema.org',
    '@type': 'EducationalOrganization',
    '@id': `${DOMAIN}/academy#org`,
    name: 'ZeusAI Verifiable Academy',
    url: `${DOMAIN}/academy`,
    description: 'Proof-based trading, DeFi, Cybersecurity, and AI Agents education across 6 hands-on campuses where every lesson, thesis, and certificate is cryptographically signed with Ed25519.',
    sameAs: [
      'https://www.facebook.com/zeusaiunicorn',
      'https://x.com/Webby09262107',
      'https://whop.com/curious-minds-hub-15e8/',
      'https://discord.gg/rqK7UJVm9H',
      'https://github.com/ruffy80/ZeusAI',
    ],
  };
  const courseListLd = {
    '@context': 'https://schema.org',
    '@type': 'ItemList',
    name: 'ZeusAI Verifiable Academy — 6 Hands-On Campuses',
    itemListElement: campuses.map((c, idx) => ({
      '@type': 'ListItem',
      position: idx + 1,
      item: {
        '@type': 'Course',
        name: c.name,
        description: c.deliverable,
        url: `${DOMAIN}/academy#${encodeURIComponent(c.id)}`,
        provider: { '@type': 'Organization', name: 'ZeusAI Verifiable Academy', sameAs: `${DOMAIN}/academy` },
        offers: {
          '@type': 'Offer',
          category: 'Paid',
          priceCurrency: 'USD',
          price: String(c.priceUsd || 29),
          availability: 'https://schema.org/InStock',
          url: `${DOMAIN}/academy`,
        },
      },
    })),
  };
  const breadcrumbLd = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Home', item: `${DOMAIN}/` },
      { '@type': 'ListItem', position: 2, name: 'Verifiable Academy', item: `${DOMAIN}/academy` },
    ],
  };
  const academyFaqLd = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: [
      {
        '@type': 'Question',
        name: 'How are ZeusAI Verifiable Academy certificates verified?',
        acceptedAnswer: {
          '@type': 'Answer',
          text: 'Every completed lesson, pre-trade thesis, and graduation certificate is cryptographically signed with Ed25519 and publicly inspectable at https://zeusai.pro/witness.',
        },
      },
      {
        '@type': 'Question',
        name: 'Can I start ZeusAI Academy for free?',
        acceptedAnswer: {
          '@type': 'Answer',
          text: 'Yes. Lesson 1 across all 6 campuses is open free with zero signup. Full 6-campus access supports Bitcoin (-10% automatic discount), Card, PayPal, NOWPayments, and Whop Storefront.',
        },
      },
    ],
  };
  const academySpeakableLd = {
    '@context': 'https://schema.org',
    '@type': 'WebPage',
    name: 'ZeusAI Verifiable Academy — 6-Campus Ed25519 Certified Education',
    url: `${DOMAIN}/academy`,
    publisher: {
      '@type': 'Organization',
      '@id': `${DOMAIN}/#organization`,
      name: 'ZeusAI',
      url: `${DOMAIN}/`,
    },
    speakable: { '@type': 'SpeakableSpecification', cssSelector: ['h1', '.sub', 'meta[name="description"]'] },
  };

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <meta name="robots" content="index, follow" />
  <title>ZeusAI Verifiable Academy — 6-Campus AI, DeFi &amp; Ed25519 Certified Education</title>
  <meta name="description" content="6 hands-on campuses (AI Agents, DeFi, Quant Trading, Cybersecurity, SaaS Growth &amp; LLM Systems). Free Lesson 1, Ed25519 signed certificates at /witness." />
  <link rel="canonical" href="${esc(DOMAIN)}/academy" />
  <meta property="og:title" content="ZeusAI Verifiable Academy — Proof, Not Promises" />
  <meta property="og:description" content="The first education platform where every lesson and certificate is cryptographically signed with Ed25519." />
  <meta property="og:url" content="${esc(DOMAIN)}/academy" />
  <meta property="og:type" content="website" />
  <meta property="og:image" content="${esc(DOMAIN)}/og/default.png" />
  <meta property="og:image:width" content="1200" />
  <meta property="og:image:height" content="630" />
  <meta name="twitter:card" content="summary_large_image" />
  <meta name="twitter:image" content="${esc(DOMAIN)}/og/default.png" />
  <script type="application/ld+json"${N}>${safeLd(schemaLd)}</script>
  <script type="application/ld+json"${N}>${safeLd(courseListLd)}</script>
  <script type="application/ld+json"${N}>${safeLd(breadcrumbLd)}</script>
  <script type="application/ld+json"${N}>${safeLd(academyFaqLd)}</script>
  <script type="application/ld+json"${N}>${safeLd(academySpeakableLd)}</script>
  <style>
    :root{--bg:#080814;--card:#111024;--border:rgba(138,92,255,.32);--text:#eef2ff;--muted:#a8b3d1;--accent:#8a5cff;--cyan:#00d4ff;--ok:#10b981;--warn:#f59e0b}
    *{box-sizing:border-box}body{margin:0;font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;background:var(--bg);color:var(--text);line-height:1.6}
    a{color:#7dd3fc;text-decoration:none}a:hover{text-decoration:underline}
    header{display:flex;justify-content:space-between;align-items:center;padding:13px 18px;border-bottom:1px solid rgba(255,255,255,.08);max-width:1240px;margin:0 auto;gap:10px;flex-wrap:wrap}
    .brand{font-weight:800;font-size:17px;color:#fff;white-space:nowrap}.nav{display:flex;gap:11px;font-size:13px;flex-wrap:wrap;align-items:center}.nav a{white-space:nowrap}
    .md-view{background:#090818;border:1px solid rgba(255,255,255,.12);border-radius:12px;padding:18px 20px;font-size:14px;line-height:1.68;color:#e2e8f0}
    .md-view h2,.md-view h3,.md-view h4{margin:16px 0 8px;color:#fff;line-height:1.3}.md-view h2{font-size:19px}.md-view h3{font-size:16px;color:#7dd3fc}.md-view h4{font-size:14.5px;color:#a7f3d0}
    .md-view p{margin:8px 0}.md-view ul,.md-view ol{margin:8px 0;padding-left:22px}.md-view li{margin:4px 0}
    .md-view blockquote{margin:10px 0;padding:10px 14px;border-left:3px solid #f59e0b;background:rgba(245,158,11,.1);color:#fde68a;border-radius:0 8px 8px 0;font-size:13px}
    .md-view code{background:rgba(138,92,255,.18);color:#e9d5ff;padding:1px 6px;border-radius:5px;font-size:12.5px}
    .md-view pre{margin:10px 0;background:#050610;border:1px solid rgba(125,211,252,.22)}.md-view pre code{background:transparent;color:#bae6fd;padding:0}
    .md-view hr{border:0;border-top:1px solid rgba(255,255,255,.1);margin:14px 0}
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
    .rail-row{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px}
    .rail-btn{padding:7px 6px;border-radius:8px;font-size:12px;font-weight:700;text-align:center;border:1px solid rgba(255,255,255,.16);background:rgba(255,255,255,.06);color:#eef2ff;display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
    .rail-btn:hover{text-decoration:none;border-color:#00d4ff;background:rgba(0,212,255,.14)}
    .rail-btc{border-color:rgba(245,158,11,.45);color:#fde68a}.rail-pp{border-color:rgba(59,130,246,.45);color:#93c5fd}.rail-card{border-color:rgba(16,185,129,.45);color:#6ee7b7}.rail-np{border-color:rgba(138,92,255,.45);color:#ddd6fe}
  </style>
</head>
<body>
  <header>
    <a class="brand" href="/">⚡ ZeusAI</a>
    <nav class="nav">
      <a href="/tools/ai-readiness-audit">Free scan</a>
      <a href="/services">Services</a>
      <a href="/social-network">Social</a>
      <a href="/academy" aria-current="page" style="color:#fff;font-weight:700">Academy</a>
      <a href="/docs">Developers</a>
      <a href="/services/instant-website-audit">Audit $49</a>
      <span id="academyAuthGuest" style="display:inline-flex;gap:6px;align-items:center">
        <a class="btn btn-ghost" style="padding:6px 10px;font-size:12.5px" href="/login">Log in</a>
        <a class="btn btn-green" style="padding:6px 10px;font-size:12.5px" href="/signup">Sign up</a>
      </span>
      <span id="academyAuthUser" style="display:none;gap:6px;align-items:center">
        <span id="academyUserEmail" class="pill" style="background:rgba(16,185,129,.2);color:#6ee7b7"></span>
        <a class="btn btn-ghost" style="padding:6px 10px;font-size:12.5px" href="/account">Account</a>
        <a class="btn btn-ghost" style="padding:6px 10px;font-size:12.5px" href="/dashboard">Dashboard</a>
        <button id="academyLogoutBtn" type="button" class="btn btn-ghost" style="padding:6px 9px;font-size:12px">Log out</button>
      </span>
      <a class="btn" style="padding:6px 12px;font-size:12.5px" href="#pricing">Subscribe →</a>
    </nav>
  </header>

  <main>
    <section class="hero" data-bandit-variant="${esc(activeVar.id)}">
      <span class="pill">${esc(activeVar.badge)}</span>
      <h1>Learn trading and AI business. Every lesson signed. Every result verifiable. No guru, no promises — just proof.</h1>
      <p class="sub">The first education platform where every certificate and every delivery is cryptographically signed with Ed25519. Verify any record live in our <a href="/witness">Public Witness Registry (/witness)</a>. New: the AI-Readiness Certification track for agencies — learn to audit, fix and prove AI-search readiness with signed Proof-of-Fix receipts.</p>
      <div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center">
        <button id="btnSampleLesson" type="button" class="btn btn-green" style="padding:11px 16px;font-size:14px">${esc(activeVar.ctaLabel)}</button>
        <a class="btn" style="padding:11px 15px;font-size:14px" href="#ai-tutor">Ask 24/7 AI Mentor</a>
        <a class="btn btn-ghost" style="padding:11px 15px;font-size:14px" href="#campuses">6 Campuses (45 Lessons)</a>
        <a class="btn btn-ghost" style="padding:11px 15px;font-size:14px" href="#comparison">Compare vs Gurus</a>
      </div>
      <div id="sampleOut" class="modal-box"></div>
    </section>

    <div class="disclaimer" role="note">
      <strong>Risk &amp; Educational Disclaimer:</strong> ${esc(academy.LEGAL_DISCLAIMER)}
    </div>

    <section id="campuses">
      <h2>6 Complete Campuses — 45 Deep Step-by-Step Signed Playbooks</h2>
      <div class="grid-2">${campusCardsHtml}</div>
      <div id="campusDrawer" class="modal-box"></div>
    </section>

    <section id="ai-tutor" style="margin-top:36px">
      <h2>🤖 24/7 Interactive AI Mentor &amp; Curriculum Tutor (Ed25519 Signed)</h2>
      <div class="card">
        <p class="muted" style="margin-top:0">Static guru videos can't answer your exact question at 3 AM. Ask ZeusAI's 24/7 AI Mentor about any of our 6 campuses and receive a structured, Ed25519-signed educational answer in seconds.</p>
        <form id="aiTutorForm" style="display:grid;gap:10px">
          <div style="display:flex;gap:10px;flex-wrap:wrap">
            <select id="tutorCampus" class="inp" style="max-width:300px">
              ${campuses.map((c) => `<option value="${esc(c.id)}">${esc(c.name)}</option>`).join('')}
            </select>
            <input id="tutorQuestion" class="inp" style="flex:1;min-width:240px" required placeholder="Ask anything (e.g. How do I size a 1% risk trade or close an AI agency client?)" />
            <button type="submit" class="btn btn-green">Ask AI Mentor →</button>
          </div>
        </form>
        <div id="aiTutorOut" style="margin-top:14px"></div>
      </div>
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
        <hr style="border:0;border-top:1px solid rgba(255,255,255,.08);margin:20px 0" />
        <h3 style="margin:0 0 8px">Expectancy &amp; Drawdown Recovery Math</h3>
        <div class="grid-4">
          <label>Win Rate (%)<input id="exWin" class="inp" type="number" value="45" min="5" max="95" /></label>
          <label>Avg Payoff (R-Multiple)<input id="exPay" class="inp" type="number" value="2.2" min="0.2" max="10" step="0.1" /></label>
          <label>Simulated Drawdown (%)<input id="exDd" class="inp" type="number" value="25" min="1" max="90" /></label>
          <div style="display:flex;align-items:flex-end"><div id="exOut" class="muted" style="font-size:13.5px;padding:10px;border-radius:9px;background:#0b0a1a;border:1px solid rgba(138,92,255,.3);width:100%"></div></div>
        </div>
      </div>
    </section>

    <section id="thesis-notary" style="margin-top:36px">
      <h2>🔐 World-First: Ed25519 Pre-Trade Thesis Time-Capsule Notary (Free)</h2>
      <div class="card">
        <p class="muted" style="margin-top:0">Fake gurus delete losing calls. Prove your market hypothesis <strong>before</strong> it happens: ZeusAI hashes and signs your setup with Ed25519 and publishes a tamper-proof timestamp at <code>/witness/thesis_…</code>. Educational journaling only — not financial advice.</p>
        <form id="thesisNotaryForm">
          <div class="grid-4">
            <label>Your Handle<input id="tnAuthor" class="inp" required placeholder="alex_quant" value="trader" /></label>
            <label>Asset<input id="tnAsset" class="inp" required placeholder="BTC/USD" value="BTC/USD" /></label>
            <label>Direction<select id="tnDir" class="inp"><option value="LONG">LONG</option><option value="SHORT">SHORT</option><option value="NEUTRAL">NEUTRAL</option></select></label>
            <label>Planned Entry ($)<input id="tnEntry" class="inp" type="number" step="0.01" required value="50000" /></label>
            <label>Invalidation Stop ($)<input id="tnStop" class="inp" type="number" step="0.01" required value="48000" /></label>
            <label>Target Price ($)<input id="tnTarget" class="inp" type="number" step="0.01" value="56000" /></label>
            <label style="grid-column:span 2">Thesis Rationale (SHA-256 hashed)<input id="tnRat" class="inp" placeholder="e.g. Volatility compression + 1% risk limit" /></label>
          </div>
          <div style="margin-top:14px"><button type="submit" class="btn btn-green">Notarize Pre-Trade Thesis with Ed25519 →</button></div>
        </form>
        <div id="thesisNotaryOut" style="margin-top:14px"></div>
      </div>
    </section>

    <section id="proof-challenge" style="margin-top:36px">
      <h2>🏆 Proof-of-Execution Challenge → Public Employer/Client Credential</h2>
      <div class="card">
        <p class="muted" style="margin-top:0">Don't just claim you learned — prove you shipped. Submit a real live URL, GitHub repo, or deployed storefront from any campus and ZeusAI mints a permanent, employer-verifiable Ed25519 Proof-of-Execution credential at <code>/witness/exec_…</code>.</p>
        <form id="execChallengeForm" style="display:grid;gap:10px">
          <div class="grid-4">
            <label>Builder Handle<input id="ecHandle" class="inp" required placeholder="alex_builder" /></label>
            <label>Campus<select id="ecCampus" class="inp">${campuses.map((c) => `<option value="${esc(c.id)}">${esc(c.name)}</option>`).join('')}</select></label>
            <label style="grid-column:span 2">Live Artifact / GitHub URL (https://...)<input id="ecUrl" class="inp" type="url" required placeholder="https://github.com/your-handle/project" /></label>
          </div>
          <div style="display:flex;gap:10px;flex-wrap:wrap">
            <input id="ecSummary" class="inp" style="flex:1;min-width:240px" placeholder="Brief summary of what you built or verified" />
            <button type="submit" class="btn">Mint Proof-of-Execution Credential →</button>
          </div>
        </form>
        <div id="execChallengeOut" style="margin-top:14px"></div>
      </div>
    </section>


    <section id="ai-readiness-certification" style="margin-top:36px">
      <h2>🎓 AI-Readiness Certification — the agency track</h2>
      <div class="card">
        <p class="muted" style="margin-top:0">A practical certification path built on the live ZeusAI audit engine, not guru theory: run the free 12-point AI-search check, read the gaps, apply the fix pack, then prove the repair with a signed Proof-of-Fix receipt anyone can verify.</p>
        <ol style="margin:0;padding-left:20px;display:grid;gap:8px;font-size:15.5px">
          <li><strong>Audit:</strong> score any site for ChatGPT, Claude, Perplexity and Google AI readiness.</li>
          <li><strong>Fix:</strong> llms.txt, AI-crawler robots rules, JSON-LD, security headers and sitemap.</li>
          <li><strong>Prove:</strong> rescan FAIL→PASS and issue a verifiable Ed25519 Proof-of-Fix receipt.</li>
          <li><strong>Sell:</strong> package it for clients with white-label reports and monthly monitoring.</li>
        </ol>
        <div style="display:flex;gap:10px;flex-wrap:wrap;margin-top:14px">
          <a class="btn btn-green" href="/">Run the free AI-search scan →</a>
          <a class="btn" href="/samples">See dated sample deliverables</a>
          <a class="btn btn-ghost" href="https://whop.com/curious-minds-hub-15e8/" rel="noopener">Join on Whop (30% affiliate program)</a>
        </div>
        <p class="muted" style="font-size:12.5px;margin-top:10px">No income is promised or guaranteed. Certification proves skills and shipped work; client results depend on execution and market demand.</p>
      </div>
    </section>

    ${academyViral.challengeSectionHtml()}

    ${academyViral.agencySectionHtml()}

    <section id="share-loop" style="margin-top:36px">
      <h2>Share your proof</h2>
      ${academyViral.shareCardHtml({ url: DOMAIN + '/academy/7-day-challenge', text: 'Free 7-Day AI-Readiness Challenge at ZeusAI Academy — real tasks, Ed25519-signed proof:', heading: 'Invite a peer (referral code preserved)' })}
    </section>

    <section id="academy-faq" style="margin-top:36px">
      <h2>Academy FAQ</h2>
      <div class="card">
        <p><strong>How are certificates verified?</strong><br/><span class="muted">Every certificate is Ed25519-signed with a SHA-256 content hash and publicly inspectable at <a href="/witness">/witness</a>.</span></p>
        <p><strong>Can I start free?</strong><br/><span class="muted">Yes — free demo lessons and the 2-minute risk quiz mint a free signed certificate, no card required.</span></p>
        <p><strong>What does it cost?</strong><br/><span class="muted">Starter $29/mo for one campus, Pro $99/mo for all campuses, Enterprise $299/mo. Cancel anytime; paid deliverables follow the 14-day fix-or-refund policy at <a href="/refund">/refund</a>.</span></p>
        <p><strong>How does affiliation work?</strong><br/><span class="muted">20% recurring commission on zeusai.pro Academy sales, or 30% through the Whop affiliate program. Terms are shown before you share a link; no earnings are guaranteed.</span></p>
      </div>
    </section>

    <section id="pricing">
      <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px;margin-top:36px;margin-bottom:14px">
        <h2 style="margin:0">Transparent Pricing (Live Real-Time BTC Conversion)</h2>
        <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">
          <button type="button" id="billMonthlyBtn" class="btn" style="padding:8px 14px;font-size:13px">Monthly</button>
          <button type="button" id="billAnnualBtn" class="btn btn-ghost" style="padding:8px 14px;font-size:13px">Annual (-25% · Save 3 Months)</button>
          <label style="font-size:13px;color:var(--muted);display:flex;align-items:center;gap:6px">Seats:
            <select id="teamSeatsSel" class="inp" style="width:auto;padding:7px 10px">
              <option value="1">1 seat</option>
              <option value="5">5 seats (Team)</option>
              <option value="10">10 seats (-20%)</option>
              <option value="25">25 seats (-20%)</option>
            </select>
          </label>
        </div>
      </div>
      <div id="refBanner" style="display:none;margin-bottom:14px;padding:10px 14px;border-radius:10px;background:rgba(16,185,129,.14);border:1px solid rgba(16,185,129,.4);color:#a7f3d0;font-size:13.5px"></div>
      <div class="grid-4">${tierCardsHtml}</div>
      <div id="subDrawer" class="modal-box"></div>
      <p class="muted" style="font-size:12.5px;margin-top:10px">Corporate &amp; Enterprise teams: <a href="/legal/dpa">GDPR DPA</a> · <a href="/legal/sla">99.9% SLA</a> · Instant printable B2B tax invoices included.</p>
    </section>

    <section id="proof-quiz" style="margin-top:36px">
      <h2>Pass the 2-Minute Risk Math Quiz → Earn a Free Ed25519 Certificate</h2>
      <div class="card">
        <p class="muted" style="margin-top:0">Experience verifiable proof before paying a single dollar. Score 3/3 on pure quantitative risk math and ZeusAI immediately signs an Ed25519 Proof Badge stored in <code>/witness</code>.</p>
        <form id="proofQuizForm">
          ${quizQuestionsHtml}
          <div style="display:flex;gap:10px;flex-wrap:wrap;margin-top:12px">
            <input id="pqEmail" class="inp" type="email" required placeholder="your@email.com (masked on public ledger)" style="flex:1;min-width:220px" />
            <button type="submit" class="btn btn-green">Grade Quiz &amp; Mint Ed25519 Proof →</button>
          </div>
        </form>
        <div id="proofQuizOut" style="margin-top:14px"></div>
      </div>
    </section>

    <section id="affiliate" style="margin-top:36px">
      <h2>Earn 20% Partner Commission on zeusai.pro (30% on Whop)</h2>
      <div class="card">
        <p class="muted" style="margin-top:0">Share ZeusAI Verifiable Academy with your audience: friends get <strong>10% OFF</strong> and you earn <strong>20% recurring commission</strong> — zero hidden dashboards, deterministic tracking.</p>
        <form id="affForm" style="display:flex;gap:10px;flex-wrap:wrap">
          <input id="affHandle" class="inp" required placeholder="Your handle (e.g. alex_quant)" style="flex:1;min-width:180px" />
          <input id="affBtc" class="inp" placeholder="Optional BTC payout address (bc1...)" style="flex:1;min-width:220px" />
          <button type="submit" class="btn">Generate 20% Partner Link →</button>
        </form>
        <div id="affOut" style="margin-top:12px"></div>
      </div>
    </section>

    <section id="self-evolution" style="margin-top:36px">
      <h2>Autonomous Self-Evolution &amp; Conversion Optimization (AAEE/1.0)</h2>
      <div class="card">
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px">
          <div>
            <span class="pill" style="background:rgba(16,185,129,.2);color:#6ee7b7">🧬 SELF-OPTIMIZING · UCB1 BANDIT ACTIVE</span>
            <p class="muted" style="margin:8px 0 0;font-size:13.5px">This page continuously adapts via a real UCB1 multi-armed conversion bandit, 6-hour live BTC &amp; market-brief refresh cycles, and an Ed25519 hash-chained evolution ledger. Zero fabricated metrics.</p>
          </div>
          <div style="font-size:13px;color:#cbd5f5">
            Active Winner: <code>${esc(activeVar.id)}</code><br/>
            Signed Evolution Cycles: <strong>${Number(evo && evo.evolutionCyclesLogged || 0)}</strong> · Enrolled Partners: <strong>${Number(evo && evo.enrolledAffiliates || 0)}</strong>
          </div>
        </div>
      </div>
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
            <tr><td>Verify results</td><td>No</td><td>No</td><td>No</td><td class="hl-col">Yes, at <a href="/witness" style="color:#a7f3d0;text-decoration:underline">/witness</a></td></tr>
            <tr><td>Refund</td><td>None stated</td><td>7 days</td><td>Varies</td><td class="hl-col">Cancel anytime; 14-day fix-or-refund</td></tr>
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
  <footer style="max-width:1160px;margin:48px auto 0;padding:24px;border-top:1px solid rgba(255,255,255,.08);display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px;color:var(--muted);font-size:13px">
    <div>⚡ <strong>ZeusAI Verifiable Academy</strong> · Every lesson &amp; certificate signed with Ed25519</div>
    <div style="display:flex;gap:14px;flex-wrap:wrap">
      <a href="/">Home</a>
      <a href="/flagship">Flagship</a>
      <a href="/services">Marketplace</a>
      <a href="/index/ai-readiness">World AI Index</a>
      <a href="/witness">Witness Proofs</a>
      <a href="/privacy">Privacy</a>
      <a href="/refund">Refund Guarantee</a>
    </div>
  </footer>

  <script${N}>
  (function(){
    if (window.trustedTypes && typeof window.trustedTypes.createPolicy === 'function') {
      try {
        window.trustedTypes.createPolicy('default', {
          createHTML: function(s){ return String(s == null ? '' : s); },
          createScriptURL: function(s){ return String(s == null ? '' : s); },
          createScript: function(s){ return String(s == null ? '' : s); }
        });
      } catch (_) {}
    }
    function escH(s){ return String(s==null?'':s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;'); }
    function inlineMd(text){
      return escH(text)
        .replace(/\\x60([^\\x60]+)\\x60/g, '<code>$1</code>')
        .replace(/\\*\\*((?:(?!\\*\\*).)+)\\*\\*/g, '<strong>$1</strong>')
        .replace(/(^|[\\s(])\\*([^\\s*][^*]*?[^\\s*])\\*(?=[\\s).,;:!?]|$)/g, '$1<em>$2</em>');
    }
    function renderMarkdownHtml(md){
      var lines = String(md || '').replace(/\\r\\n/g, '\\n').split('\\n');
      var out = [];
      var inCode = false;
      var codeBuf = [];
      var listType = '';
      function closeList(){ if (listType) { out.push('</' + listType + '>'); listType = ''; } }
      for (var i = 0; i < lines.length; i++) {
        var line = lines[i];
        if (/^\\x60\\x60\\x60/.test(line.trim())) {
          closeList();
          if (!inCode) { inCode = true; codeBuf = []; }
          else { out.push('<pre><code>' + escH(codeBuf.join('\\n')) + '</code></pre>'); inCode = false; codeBuf = []; }
          continue;
        }
        if (inCode) { codeBuf.push(line); continue; }
        var trimmed = line.trim();
        if (!trimmed) { closeList(); continue; }
        if (/^---+$/.test(trimmed)) { closeList(); out.push('<hr/>'); continue; }
        var hm = trimmed.match(/^(#{1,4})\\s+(.+)$/);
        if (hm) {
          closeList();
          var lvl = Math.min(4, Math.max(2, hm[1].length + 1));
          out.push('<h' + lvl + '>' + inlineMd(hm[2]) + '</h' + lvl + '>');
          continue;
        }
        if (/^>\\s*/.test(trimmed)) {
          closeList();
          out.push('<blockquote>' + inlineMd(trimmed.replace(/^>\\s*/, '')) + '</blockquote>');
          continue;
        }
        var ul = trimmed.match(/^[-*]\\s+(.+)$/);
        if (ul) {
          if (listType !== 'ul') { closeList(); listType = 'ul'; out.push('<ul>'); }
          out.push('<li>' + inlineMd(ul[1]) + '</li>');
          continue;
        }
        var ol = trimmed.match(/^\\d+\\.\\s+(.+)$/);
        if (ol) {
          if (listType !== 'ol') { closeList(); listType = 'ol'; out.push('<ol>'); }
          out.push('<li>' + inlineMd(ol[1]) + '</li>');
          continue;
        }
        closeList();
        out.push('<p>' + inlineMd(trimmed) + '</p>');
      }
      closeList();
      if (inCode && codeBuf.length) out.push('<pre><code>' + escH(codeBuf.join('\\n')) + '</code></pre>');
      return '<div class="md-view">' + out.join('') + '</div>';
    }

    // 1. Live BTC pricing hydration
    // 0. Unified ZeusAI Personal Account & Session Hydration (same auth system as /account, /login, /signup, /dashboard)
    var signedInEmail = '';
    function applyAccountUi(email) {
      signedInEmail = String(email || '').trim();
      var gEl = document.getElementById('academyAuthGuest');
      var uEl = document.getElementById('academyAuthUser');
      var eEl = document.getElementById('academyUserEmail');
      if (signedInEmail) {
        if (gEl) gEl.style.display = 'none';
        if (uEl) uEl.style.display = 'inline-flex';
        if (eEl) eEl.textContent = '👤 ' + signedInEmail;
        var pqE = document.getElementById('pqEmail');
        if (pqE && !pqE.value) pqE.value = signedInEmail;
      } else {
        if (gEl) gEl.style.display = 'inline-flex';
        if (uEl) uEl.style.display = 'none';
      }
    }
    (function hydrateSiteAccount(){
      var tok = '';
      var remembered = '';
      try {
        tok = localStorage.getItem('u_cust_token') || localStorage.getItem('u_token') || localStorage.getItem('customer_token') || localStorage.getItem('zeus_cryptoauth_token') || '';
        remembered = localStorage.getItem('u_email') || '';
      } catch (_) {}
      if (!tok && document.cookie.indexOf('zeus_') === -1 && document.cookie.indexOf('u_sess') === -1) {
        applyAccountUi('');
      } else {
        var hdrs = tok ? { Authorization: 'Bearer ' + tok } : {};
        fetch('/api/customer/me', { credentials: 'same-origin', headers: hdrs, cache: 'no-store' })
          .then(function(r){ return r.ok ? r.json() : null; })
          .then(function(d){
            var em = (d && ((d.user && d.user.email) || (d.customer && d.customer.email) || d.email)) || '';
            if (em) {
              try { localStorage.setItem('u_email', em); } catch (_) {}
              applyAccountUi(em);
            } else if (remembered && tok) {
              applyAccountUi(remembered);
            } else {
              applyAccountUi('');
            }
          }).catch(function(){
            if (remembered && tok) applyAccountUi(remembered);
          });
      }
      var outBtn = document.getElementById('academyLogoutBtn');
      if (outBtn) {
        outBtn.addEventListener('click', function(){
          fetch('/api/cryptoauth/logout', { method: 'POST', credentials: 'same-origin' }).catch(function(){});
          try {
            localStorage.removeItem('u_cust_token');
            localStorage.removeItem('u_token');
            localStorage.removeItem('customer_token');
            localStorage.removeItem('zeus_cryptoauth_token');
          } catch (_) {}
          applyAccountUi('');
        });
      }
    })();

    var activeVariant = (document.querySelector('[data-bandit-variant]') || {}).getAttribute ? document.querySelector('[data-bandit-variant]').getAttribute('data-bandit-variant') : 'proof_first_sample';
    var urlParams = new URLSearchParams(window.location.search || '');
    var incomingAcademyTok = (urlParams.get('academy_token') || '').trim();
    if (incomingAcademyTok) {
      try {
        localStorage.setItem('zeus_academy_token', incomingAcademyTok);
        if (window.history && window.history.replaceState) {
          urlParams.delete('academy_token');
          var cleanQs = urlParams.toString();
          window.history.replaceState({}, '', window.location.pathname + (cleanQs ? '?' + cleanQs : '') + window.location.hash);
        }
      } catch (_) {}
    }
    var refCode = (urlParams.get('ref') || '').trim();
    if (refCode) {
      var rb = document.getElementById('refBanner');
      if (rb) { rb.style.display = 'block'; rb.textContent = '✓ Partner Referral Applied (' + refCode + '): 10% OFF your subscription at checkout.'; }
    }
    function sendTelemetry(evName){
      try { fetch('/api/academy/telemetry', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ variantId: activeVariant, event: evName }) }); } catch(_) {}
    }
    sendTelemetry('impression');

    // 1. Live BTC pricing + Annual (-25%) + Team Seats (-20% for 10+)
    var pricingData = null;
    var billingMode = 'monthly';
    var teamSeats = 1;
    function renderPricingView(){
      if (!pricingData || !Array.isArray(pricingData.tiers)) return;
      pricingData.tiers.forEach(function(t){
        var pEl = document.querySelector('[data-tier-price="' + t.id + '"]');
        var bEl = document.querySelector('[data-tier-btc="' + t.id + '"]');
        if (t.priceUsd === 0) return;
        var baseUsd = billingMode === 'annual' ? t.annualUsd : t.priceUsd;
        var totalUsd = baseUsd * teamSeats;
        if (teamSeats >= 10) totalUsd = Math.round(totalUsd * 0.80 * 100) / 100;
        if (refCode) totalUsd = Math.round(totalUsd * 0.90 * 100) / 100;
        // BTC estimate is the amount payable: total minus the 10%
        // Bitcoin discount applied at checkout, not the full total.
        var btcEst = pricingData.btcRateUsd > 0 ? ((totalUsd * 0.90) / pricingData.btcRateUsd).toFixed(6) : t.btcAmount;
        if (pEl) pEl.textContent = '$' + totalUsd.toLocaleString('en-US') + (billingMode === 'annual' ? '/yr' : '/mo');
        if (bEl) bEl.textContent = btcEst + ' BTC ' + (billingMode === 'annual' ? '(save 25% · ' + teamSeats + ' seat' + (teamSeats > 1 ? 's' : '') + ')' : '(live BTC $' + Number(pricingData.btcRateUsd).toLocaleString('en-US') + ')');
        var railWrap = document.querySelector('[data-tier-rails="' + t.id + '"]');
        if (railWrap) {
          var dynSku = 'academy:' + t.id + '-' + billingMode + (teamSeats > 1 ? ('-' + teamSeats + 'seats') : '');
          var baseHref = '/checkout/?plan=' + encodeURIComponent(dynSku) + '&amount=' + encodeURIComponent(String(totalUsd)) + (refCode ? ('&ref=' + encodeURIComponent(refCode)) : '');
          railWrap.querySelectorAll('[data-rail-link]').forEach(function(a){
            a.href = baseHref + '&rail=' + encodeURIComponent(a.getAttribute('data-rail-link'));
          });
        }
      });
    }
    var btnM = document.getElementById('billMonthlyBtn');
    var btnA = document.getElementById('billAnnualBtn');
    var seatsSel = document.getElementById('teamSeatsSel');
    if (btnM && btnA) {
      btnM.addEventListener('click', function(){ billingMode = 'monthly'; btnM.className = 'btn'; btnA.className = 'btn btn-ghost'; renderPricingView(); });
      btnA.addEventListener('click', function(){ billingMode = 'annual'; btnA.className = 'btn btn-green'; btnM.className = 'btn btn-ghost'; renderPricingView(); });
    }
    if (seatsSel) {
      seatsSel.addEventListener('change', function(){ teamSeats = Math.max(1, Number(seatsSel.value || 1)); renderPricingView(); });
    }
    fetch('/api/academy/pricing').then(function(r){ return r.json(); }).then(function(d){
      if (!d || !d.ok || !Array.isArray(d.tiers)) return;
      pricingData = d;
      renderPricingView();
    }).catch(function(){});

    // 2. Free signed sample lesson CTA
    var sampleBtn = document.getElementById('btnSampleLesson');
    var sampleOut = document.getElementById('sampleOut');
    if (sampleBtn) {
      sampleBtn.addEventListener('click', function(){
        sendTelemetry('sample_download');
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
              + renderMarkdownHtml(d.markdown);
          }).catch(function(){ sampleOut.textContent = 'Network error — please retry.'; });
      });
    }

    // 3. View campus lessons + Full Signed Lesson Reader
    var drawer = document.getElementById('campusDrawer');
    document.querySelectorAll('[data-view-campus]').forEach(function(btn){
      btn.addEventListener('click', function(){
        var cid = btn.getAttribute('data-view-campus');
        var savedTok = '';
        try { savedTok = localStorage.getItem('zeus_academy_token') || ''; } catch (_) {}
        drawer.style.display = 'block';
        drawer.innerHTML = '<div class="muted">Loading campus syllabus…</div>';
        fetch('/api/academy/lessons/' + encodeURIComponent(cid) + (savedTok ? ('?token=' + encodeURIComponent(savedTok)) : '')).then(function(r){ return r.json(); }).then(function(d){
          if (!d || !d.ok) { drawer.textContent = 'Campus not found.'; return; }
          var rows = (d.lessons || []).map(function(l, idx){
            var readBtn = l.locked
              ? '<span class="pill">Locked (Subscriber)</span> <a class="btn btn-ghost" style="padding:3px 9px;font-size:11.5px;margin-left:6px" href="#pricing">Unlock →</a>'
              : '<span class="pill" style="background:rgba(16,185,129,.2);color:#6ee7b7">' + (l.freePreview ? 'Free Preview' : 'Unlocked') + '</span> <button type="button" class="btn btn-ghost" style="padding:4px 10px;font-size:12px;margin-left:6px" data-read-lesson="' + escH(l.id) + '" data-read-campus="' + escH(d.campus.id) + '">Read Signed Lesson →</button>';
            return '<li style="margin-bottom:10px"><strong>' + (idx + 1) + '. ' + escH(l.title) + '</strong> ' + readBtn
              + '<div class="muted" style="font-size:13px;margin-top:3px">' + escH(l.summary) + '</div></li>';
          }).join('');
          drawer.innerHTML = '<h3 style="margin-top:0">' + escH(d.campus.name) + ' (' + d.campus.lessonCount + ' Lessons)</h3>'
            + '<div class="disclaimer" style="margin:10px 0">' + escH(d.disclaimer) + '</div>'
            + '<ol style="padding-left:18px;margin:10px 0">' + rows + '</ol>'
            + '<div id="lessonReaderBox" style="margin-top:14px"></div>'
            + '<a class="btn btn-green" href="#pricing" style="margin-top:10px">Unlock Full Campus &amp; Ed25519 Certificates →</a>';
          drawer.querySelectorAll('[data-read-lesson]').forEach(function(rb){
            rb.addEventListener('click', function(){
              var lid = rb.getAttribute('data-read-lesson');
              var lcid = rb.getAttribute('data-read-campus');
              var rbox = document.getElementById('lessonReaderBox');
              rbox.innerHTML = '<div class="muted">Loading &amp; signing full lesson with Ed25519…</div>';
              fetch('/api/academy/lesson/' + encodeURIComponent(lcid) + '/' + encodeURIComponent(lid) + (savedTok ? ('?token=' + encodeURIComponent(savedTok)) : ''))
                .then(function(r){ return r.json(); })
                .then(function(ld){
                  if (!ld || !ld.ok) { rbox.textContent = 'Subscription required to read this lesson.'; return; }
                  var blob = new Blob([ld.markdown || ''], { type: 'text/markdown;charset=utf-8' });
                  var dl = URL.createObjectURL(blob);
                  rbox.innerHTML = '<div style="padding:14px;border-radius:12px;background:#0b0a1a;border:1px solid rgba(16,185,129,.4)">'
                    + '<div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:8px">'
                    + '<span class="pill" style="background:rgba(16,185,129,.2);color:#6ee7b7">✓ Ed25519 Lesson Verified: ' + String(ld.witness && ld.witness.verified) + '</span>'
                    + '<a class="btn btn-green" style="padding:6px 12px;font-size:12.5px" href="' + dl + '" download="' + escH(ld.lesson_id) + '-signed.md">Download Signed Lesson (.md) ↓</a>'
                    + '</div>' + renderMarkdownHtml(ld.markdown) + '</div>';
                }).catch(function(){ rbox.textContent = 'Network error loading lesson.'; });
            });
          });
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
        var isFreeTier = tier === 'free';
        subDrawer.innerHTML =
          '<h3 style="margin-top:0">Activate ' + escH(tier.toUpperCase()) + ' Tier' + (isFreeTier ? ' ($0 · Instant Access)' : '') + '</h3>'
          + '<form id="subConfirmForm" style="display:flex;gap:10px;flex-wrap:wrap">'
          + '<input id="subEmail" class="inp" type="email" required value="' + escH(signedInEmail) + '" placeholder="your@email.com (for your signed certificates)" style="flex:1;min-width:220px" />'
          + '<button class="btn btn-green" type="submit">' + (isFreeTier ? 'Activate Free Access &amp; Unlock Signed Lessons →' : 'Continue to Payment (BTC · PayPal · Card · Crypto) →') + '</button>'
          + '</form><div id="subResult" style="margin-top:12px"></div>';
        subDrawer.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        document.getElementById('subConfirmForm').addEventListener('submit', function(ev){
          ev.preventDefault();
          var em = document.getElementById('subEmail').value.trim();
          var resEl = document.getElementById('subResult');
          resEl.innerHTML = '<div class="muted">' + (isFreeTier ? 'Activating Free Tier &amp; unlocking your signed lessons…' : 'Creating subscription &amp; locking live BTC rate…') + '</div>';
          fetch('/api/academy/subscribe', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ tier: tier, email: em, billing: billingMode, seats: teamSeats, refCode: refCode })
          }).then(function(r){ return r.json(); }).then(function(d){
            if (!d || !d.ok) { resEl.textContent = 'Error: ' + (d && d.error || 'failed'); return; }
            try { localStorage.setItem('zeus_academy_token', d.accessToken); localStorage.setItem('u_email', em); } catch (_) {}
            if (d.amountUsd === 0) {
              resEl.innerHTML = '<div class="pill" style="background:rgba(16,185,129,.2);color:#6ee7b7">✓ Free Tier Active — Instant Access Unlocked</div>'
                + '<p style="margin:10px 0">Subscription ID: <code>' + escH(d.subscriptionId) + '</code> · Access Token saved in browser.</p>'
                + '<div style="display:flex;gap:8px;flex-wrap:wrap;margin:10px 0">'
                + '<button type="button" id="freeLoadSampleBtn" class="btn btn-green">1. Open &amp; Download Signed Sample Lesson (.md) ↓</button>'
                + '<button type="button" id="freeMintCertBtn" class="btn">2. Mark Lesson 1 Complete → Mint Ed25519 Certificate</button>'
                + '</div>'
                + '<div id="freeDeliveryOut" style="margin-top:12px"></div>';
              var freeSampleBtn = document.getElementById('freeLoadSampleBtn');
              var freeMintBtn = document.getElementById('freeMintCertBtn');
              var freeOut = document.getElementById('freeDeliveryOut');
              if (freeSampleBtn) {
                freeSampleBtn.addEventListener('click', function(){
                  freeOut.innerHTML = '<div class="muted">Signing sample lesson with Ed25519…</div>';
                  fetch('/api/academy/sample', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' })
                    .then(function(r){ return r.json(); })
                    .then(function(s){
                      if (!s || !s.ok) { freeOut.textContent = 'Could not load signed lesson.'; return; }
                      var blob = new Blob([s.markdown || ''], { type: 'text/markdown;charset=utf-8' });
                      var dl = URL.createObjectURL(blob);
                      freeOut.innerHTML = '<div style="margin-bottom:8px"><a class="btn btn-green" style="padding:8px 14px;font-size:13px" href="' + dl + '" download="zeusai-signed-sample-lesson.md">Download Signed Lesson (.md) ↓</a> '
                        + '<span class="pill" style="background:rgba(16,185,129,.2);color:#6ee7b7">Ed25519 Verified: ' + String(s.witness && s.witness.verified) + '</span></div>'
                        + renderMarkdownHtml(s.markdown);
                    }).catch(function(){ freeOut.textContent = 'Network error loading lesson.'; });
                });
              }
              if (freeMintBtn) {
                freeMintBtn.addEventListener('click', function(){
                  freeOut.innerHTML = '<div class="muted">Signing your Ed25519 certificate &amp; publishing to /witness…</div>';
                  fetch('/api/academy/complete', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ accessToken: d.accessToken, campus: 'crypto-trading-fundamentals', lessonId: 'ctf-01' })
                  }).then(function(r){ return r.json(); }).then(function(c){
                    if (!c || !c.ok) { freeOut.textContent = 'Error minting certificate: ' + (c && c.error || 'failed'); return; }
                    freeOut.innerHTML = '<div class="pill" style="background:rgba(16,185,129,.2);color:#6ee7b7">✓ Ed25519 Certificate Issued &amp; Verified (' + escH(c.id) + ')</div>'
                      + '<p style="margin-top:8px"><a class="btn btn-green" href="' + escH(c.certificate_url) + '">Verify My Public Certificate at ' + escH(c.certificate_url) + ' →</a></p>';
                  }).catch(function(){ freeOut.textContent = 'Network error minting certificate.'; });
                });
              }
              return;
            }
            var disc = (d.discountsApplied && d.discountsApplied.length) ? ('<div class="muted" style="font-size:12.5px;margin-bottom:6px">Discounts applied: ' + escH(d.discountsApplied.join(' + ')) + '</div>') : '';
            resEl.innerHTML = '<div class="pill">Subscription Pending Payment (' + escH(d.subscriptionId) + ')</div>'
              + disc
              + '<p>Total: <strong>$' + d.amountUsd + '</strong> (' + d.amountBtc + ' BTC · ' + escH(d.billing) + ' · ' + d.seats + ' seat' + (d.seats > 1 ? 's' : '') + ' at $' + Number(d.btcRateUsd).toLocaleString('en-US') + '/BTC). Choose any payment method:</p>'
              + '<p style="display:flex;gap:8px;flex-wrap:wrap">'
              + '<a class="btn btn-green" href="' + escH(d.btcCheckoutUrl || d.checkoutUrl) + '">₿ Pay with Bitcoin</a>'
              + '<a class="btn" href="' + escH(d.paypalCheckoutUrl) + '">Pay with PayPal</a>'
              + '<a class="btn" href="' + escH(d.cardCheckoutUrl) + '">💳 Pay with Card</a>'
              + '<a class="btn btn-ghost" href="' + escH(d.nowpaymentsCheckoutUrl) + '">🪙 NOWPayments (300+ Crypto)</a>'
              + '<a class="btn btn-ghost" href="' + escH(d.bitcoinUri) + '">Direct BTC Wallet URI ₿</a></p>'
              + '<pre>' + escH(d.btcAddress) + '</pre>'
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

    // 5b. Expectancy & Drawdown Recovery Math
    function calcExpectancy(){
      var win = Math.min(95, Math.max(1, Number(document.getElementById('exWin').value || 45))) / 100;
      var pay = Math.max(0.1, Number(document.getElementById('exPay').value || 2.2));
      var dd = Math.min(95, Math.max(1, Number(document.getElementById('exDd').value || 25))) / 100;
      var expR = (win * pay) - ((1 - win) * 1);
      var recPct = (dd / (1 - dd)) * 100;
      var el = document.getElementById('exOut');
      if (el) el.innerHTML = '<strong>Expectancy:</strong> ' + (expR >= 0 ? '+' : '') + expR.toFixed(2) + 'R / trade · <strong>Gain needed to recover ' + Math.round(dd * 100) + '% DD:</strong> +' + recPct.toFixed(1) + '%';
    }
    ['exWin','exPay','exDd'].forEach(function(id){ var el = document.getElementById(id); if (el) el.addEventListener('input', calcExpectancy); });
    calcExpectancy();

    // 5c. Ed25519 Pre-Trade Thesis Time-Capsule Notary
    var tnForm = document.getElementById('thesisNotaryForm');
    if (tnForm) {
      tnForm.addEventListener('submit', function(ev){
        ev.preventDefault();
        var out = document.getElementById('thesisNotaryOut');
        out.innerHTML = '<div class="muted">Hashing &amp; signing pre-trade thesis with Ed25519…</div>';
        fetch('/api/academy/thesis/notarize', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            author: document.getElementById('tnAuthor').value.trim(),
            asset: document.getElementById('tnAsset').value.trim(),
            direction: document.getElementById('tnDir').value,
            entry: Number(document.getElementById('tnEntry').value),
            stop: Number(document.getElementById('tnStop').value),
            target: Number(document.getElementById('tnTarget').value || 0),
            rationale: document.getElementById('tnRat').value.trim()
          })
        }).then(function(r){ return r.json(); }).then(function(d){
          if (!d || !d.ok) { out.innerHTML = '<span style="color:#fca5a5">' + escH(d && d.error || 'Enter valid Entry != Stop') + '</span>'; return; }
          var xTxt = 'I just notarized my pre-trade thesis (' + d.payload.asset + ' ' + d.payload.direction + ', R:R ' + (d.payload.reward_to_risk_ratio || '-') + ') with Ed25519 on ZeusAI Academy: https://zeusai.pro' + d.witness_url;
          out.innerHTML = '<div class="pill" style="background:rgba(16,185,129,.2);color:#6ee7b7">✓ Pre-Trade Thesis Notarized &amp; Ed25519 Verified (' + escH(d.id) + ')</div>'
            + '<div class="muted" style="font-size:12.5px;margin:8px 0">Stop Distance: ' + d.payload.stop_distance_pct + '% · Reward/Risk: ' + (d.payload.reward_to_risk_ratio || 'n/a') + 'R · SHA-256: <code>' + escH(d.payload.content_hash.slice(0, 24)) + '…</code></div>'
            + '<p style="display:flex;gap:10px;flex-wrap:wrap"><a class="btn btn-green" href="' + escH(d.witness_url) + '">Open Public Proof at ' + escH(d.witness_url) + ' →</a>'
            + '<a class="btn btn-ghost" target="_blank" rel="noopener noreferrer" href="https://twitter.com/intent/tweet?text=' + encodeURIComponent(xTxt) + '">Share Proof on X →</a></p>';
        }).catch(function(){ out.textContent = 'Network error — retry.'; });
      });
    }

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
    // 8. 2-Minute Quantitative Proof Quiz -> Instant Free Ed25519 Certificate
    var pqForm = document.getElementById('proofQuizForm');
    if (pqForm) {
      pqForm.addEventListener('submit', function(ev){
        ev.preventDefault();
        var em = document.getElementById('pqEmail').value.trim();
        var out = document.getElementById('proofQuizOut');
        var answers = [0, 1, 2].map(function(i){
          var sel = pqForm.querySelector('input[name="pq_' + i + '"]:checked');
          return sel ? Number(sel.value) : -1;
        });
        out.innerHTML = '<div class="muted">Grading &amp; signing Ed25519 proof…</div>';
        fetch('/api/academy/quiz/verify', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: em, answers: answers })
        }).then(function(r){ return r.json(); }).then(function(d){
          if (!d || !d.ok) {
            out.innerHTML = '<div style="color:#fca5a5">' + escH(d && (d.message || d.error) || 'Please check your answers and retry.') + '</div>';
            return;
          }
          var certUrl = d.certificate.certificate_url || '';
          var certAbs = certUrl.indexOf('http') === 0 ? certUrl : (window.location.origin + certUrl);
          var shareTarget = certAbs + (refCode ? ((certAbs.indexOf('?') >= 0 ? '&' : '?') + 'ref=' + encodeURIComponent(refCode)) : '');
          var shareTxt = d.shareText || 'I earned a free Ed25519-signed certificate at ZeusAI Academy. Verify it yourself:';
          var xUrl = 'https://twitter.com/intent/tweet?text=' + encodeURIComponent(shareTxt) + '&url=' + encodeURIComponent(shareTarget);
          var liUrl = 'https://www.linkedin.com/sharing/share-offsite/?url=' + encodeURIComponent(shareTarget);
          var waUrl = 'https://wa.me/?text=' + encodeURIComponent(shareTxt + ' ' + shareTarget);
          out.innerHTML = '<div class="pill" style="background:rgba(16,185,129,.2);color:#6ee7b7">✓ 3/3 PASSED · Ed25519 Certificate Minted (' + escH(d.certificate.id) + ')</div>'
            + '<p style="margin-top:10px;display:flex;gap:10px;flex-wrap:wrap">'
            + '<a class="btn btn-green" href="' + escH(certUrl) + '">Verify My Certificate at /witness →</a>'
            + '<a class="btn btn-ghost" href="' + xUrl + '" target="_blank" rel="noopener noreferrer">Share on X →</a>'
            + '<a class="btn btn-ghost" href="' + liUrl + '" target="_blank" rel="noopener noreferrer">Share on LinkedIn →</a>'
            + '<a class="btn btn-ghost" href="' + waUrl + '" target="_blank" rel="noopener noreferrer">Share on WhatsApp →</a>'
            + '<button type="button" class="btn" id="copyCertShareBtn">Copy certificate link</button>'
            + '<a class="btn" href="#pricing">Upgrade to Full Pro (-25% Annual) →</a></p>'
            + '<p class="muted" id="copyCertShareStatus" style="font-size:12.5px"></p>';
          var copyBtn = document.getElementById('copyCertShareBtn');
          if (copyBtn) copyBtn.addEventListener('click', function(){
            var st = document.getElementById('copyCertShareStatus');
            function done(){ if (st) st.textContent = 'Link copied: ' + shareTarget; }
            if (navigator.clipboard && navigator.clipboard.writeText) {
              navigator.clipboard.writeText(shareTarget).then(done).catch(function(){ if (st) st.textContent = shareTarget; });
            } else if (st) { st.textContent = shareTarget; }
          });
        }).catch(function(){ out.textContent = 'Network error — retry.'; });
      });
    }

    // 9. 20% Partner Affiliate Enrollment
    var affForm = document.getElementById('affForm');
    if (affForm) {
      affForm.addEventListener('submit', function(ev){
        ev.preventDefault();
        var h = document.getElementById('affHandle').value.trim();
        var b = document.getElementById('affBtc').value.trim();
        var out = document.getElementById('affOut');
        out.innerHTML = '<div class="muted">Generating verifiable partner link…</div>';
        fetch('/api/academy/affiliate/enroll', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ handle: h, payoutBtc: b })
        }).then(function(r){ return r.json(); }).then(function(d){
          if (!d || !d.ok) { out.innerHTML = '<span style="color:#fca5a5">' + escH(d && d.error || 'Invalid handle') + '</span>'; return; }
          out.innerHTML = '<div class="pill" style="background:rgba(16,185,129,.2);color:#6ee7b7">✓ Partner Enrolled (' + d.commissionPct + '% commission · ' + d.friendDiscountPct + '% friend discount)</div>'
            + '<pre style="margin-top:8px">' + escH(d.referralUrl) + '</pre>';
        }).catch(function(){ out.textContent = 'Network error.'; });
      });
    }
    // 10. 24/7 Interactive AI Mentor
    var tutorForm = document.getElementById('aiTutorForm');
    if (tutorForm) {
      tutorForm.addEventListener('submit', function(ev){
        ev.preventDefault();
        var q = document.getElementById('tutorQuestion').value.trim();
        var c = document.getElementById('tutorCampus').value;
        var out = document.getElementById('aiTutorOut');
        if (!q) return;
        out.innerHTML = '<div class="muted">Consulting 24/7 AI Mentor &amp; signing response with Ed25519…</div>';
        fetch('/api/academy/tutor', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ question: q, campus: c })
        }).then(function(r){ return r.json(); }).then(function(d){
          if (!d || !d.ok) { out.innerHTML = '<span style="color:#fca5a5">' + escH(d && d.error || 'Could not answer') + '</span>'; return; }
          out.innerHTML = '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:8px">'
            + '<span class="pill" style="background:rgba(16,185,129,.2);color:#6ee7b7">✓ Ed25519 Verified: ' + String(d.witness && d.witness.verified) + '</span>'
            + '<span class="pill">' + escH(d.campusName) + ' · ' + escH(d.engine) + '</span></div>'
            + renderMarkdownHtml(d.answer)
            + '<div class="muted" style="font-size:12px;margin-top:6px">' + escH(d.disclaimer) + '</div>';
        }).catch(function(){ out.textContent = 'Network error — retry.'; });
      });
    }

    // 11. Proof-of-Execution Challenge
    var ecForm = document.getElementById('execChallengeForm');
    if (ecForm) {
      ecForm.addEventListener('submit', function(ev){
        ev.preventDefault();
        var out = document.getElementById('execChallengeOut');
        out.innerHTML = '<div class="muted">Hashing artifact &amp; signing Ed25519 Proof-of-Execution…</div>';
        fetch('/api/academy/challenge/submit', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            handle: document.getElementById('ecHandle').value.trim(),
            campus: document.getElementById('ecCampus').value,
            artifactUrl: document.getElementById('ecUrl').value.trim(),
            summary: document.getElementById('ecSummary').value.trim()
          })
        }).then(function(r){ return r.json(); }).then(function(d){
          if (!d || !d.ok) { out.innerHTML = '<span style="color:#fca5a5">' + escH(d && d.error || 'Provide a valid handle and https:// URL') + '</span>'; return; }
          out.innerHTML = '<div class="pill" style="background:rgba(16,185,129,.2);color:#6ee7b7">✓ Proof-of-Execution Credential Minted (' + escH(d.id) + ')</div>'
            + '<p style="margin-top:8px"><a class="btn btn-green" href="' + escH(d.witness_url) + '">Verify Public Credential at ' + escH(d.witness_url) + ' →</a></p>';
        }).catch(function(){ out.textContent = 'Network error — retry.'; });
      });
    }
  ${academyViral.shareClientJs()}
  })();
  </script>
</body>
</html>`;
}

module.exports = {
  renderAcademyPageHtml,
};
